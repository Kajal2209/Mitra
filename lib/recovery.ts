import { env } from "cloudflare:workers";
import { sql } from "./access";
import { getAuth } from "./auth";
import { adminOf, newCode, type Person, Refused } from "./workspace";

// Mitra sends no email, so a forgotten password is replaced with a code: one the person
// kept, or one their workspace admin made. Codes are 20 random letters, too many to guess.
const HOUR = 3_600_000;
const now = () => new Date().toISOString();

export async function fingerprint(code: unknown) {
  const letters = typeof code === "string" ? code.slice(0, 100).toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(letters)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Allows a few tries a minute, counted in Better Auth's own table. */
export async function slow(key: string, most: number) {
  const time = Date.now();
  const row = await sql(
    `insert into rateLimit (id, key, count, lastRequest) values (?1, ?2, 1, ?3) on conflict (key) do update set
     count = case when lastRequest < ?4 then 1 else count + 1 end, lastRequest = case when lastRequest < ?4 then ?3 else lastRequest end returning count`,
    crypto.randomUUID(), key, time, time - 60_000).first<{ count: number }>();
  if (row!.count > most) throw new Refused("Too many tries. Wait a minute, then try again.");
}

export const hasCode = async (person: Person) => (await sql("select 1 from reset_code where userId = ? and kind = 'own'", person.id).first()) !== null;

/** Makes the person's own recovery code. The old one stops working. */
export async function makeCode(person: Person, password: unknown) {
  await slow(`recovery|${person.id}`, 5);
  const account = await sql("select password from account where userId = ? and providerId = 'credential'", person.id).first<{ password: string }>();
  // Asked again, so someone at an unlocked computer can't make themselves a way back in.
  const { password: check } = await (await getAuth()).$context;
  if (!account || typeof password !== "string" || password.length > 128 || !(await check.verify({ hash: account.password, password }))) throw new Refused("That password isn't right.");
  const code = newCode(4);
  await sql("insert or replace into reset_code (userId, kind, hash, createdAt) values (?, 'own', ?, ?)", person.id, await fingerprint(code), now()).run();
  return { code };
}

/** An admin's one-hour code for an employee of their own workspace. */
export async function makeEmployeeCode(person: Person, memberId: unknown) {
  const { organizationId } = await adminOf(person);
  const code = newCode(4), hash = await fingerprint(code);
  const [made] = await env.DB.batch([
    sql(
      `insert or replace into reset_code (userId, kind, hash, expiresAt, createdAt)
       select userId, 'admin', ?, ?, ? from member where id = ? and organizationId = ? and role = 'member'`,
      hash, new Date(Date.now() + HOUR).toISOString(), now(), String(memberId ?? ""), organizationId),
    sql("insert into activity (libraryId, userId, action, via, createdAt) select id, ?, 'reset-code', 'website', ? from library where organizationId = ? and exists (select 1 from reset_code where hash = ?)", person.id, now(), organizationId, hash),
  ]);
  if (!made.meta.changes) throw new Refused("That person isn't an employee in your workspace.");
  return { code };
}

/** Uses a code to set a new password. Every device and connected app is signed out. */
export async function resetPassword(input: Record<string, unknown>, address: string) {
  await slow(`reset|${address}`, 10);
  const { email, code, password } = input;
  if (typeof password !== "string" || password.length < 10 || password.length > 128) throw new Refused("Choose a password of 10 to 128 characters.");
  const hash = await fingerprint(code);
  const found = await sql(
    "select r.userId from reset_code r join user u on u.id = r.userId where u.email = ? and r.hash = ? and (r.expiresAt is null or r.expiresAt > ?)",
    String(email ?? "").trim().toLowerCase(), hash, now()).first<{ userId: string }>();
  if (!found) throw new Refused("That email and code don't match, or the code has run out.");
  const stored = await (await (await getAuth()).$context).password.hash(password);
  // Every step needs the code to still be there, and the last one removes it, so it works once.
  const user = "(select userId from reset_code where userId = ?1 and hash = ?2)";
  const run = (text: string, ...more: unknown[]) => sql(text, found.userId, hash, ...more);
  const [changed] = await env.DB.batch([
    run(`update account set password = ?3, updatedAt = ?4 where providerId = 'credential' and userId = ${user}`, stored, now()),
    ...["session", "oauthConsent", "oauthRefreshToken", "oauthAccessToken", "slack_link", "slack_code"].map((table) => run(`delete from ${table} where userId = ${user}`)),
    run(
      `insert into activity (libraryId, userId, action, via, createdAt) select l.id, ?1, 'reset', 'website', ?3 from library l
       where (l.ownerUserId = ?1 or l.organizationId = (select organizationId from member where userId = ?1)) and ${user} is not null`, now()),
    run(`delete from reset_code where userId = ${user}`),
  ]);
  if (!changed.meta.changes) throw new Refused("That email and code don't match, or the code has run out.");
}
