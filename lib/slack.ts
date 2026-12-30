import { env } from "cloudflare:workers";
import { seen, sql, viewerOf, VISIBLE } from "./access";
import { type Caller, findPassages, open } from "./claude";
import { askAdmin } from "./questions";
import { fingerprint, slow } from "./recovery";
import { newCode, type Person, Refused } from "./workspace";

// The /mitra command in Slack. Mitra runs no AI, so it answers with passages from the person's
// own documents. Slack shows every answer only to the person who typed the command.
const secret = () => (env as { SLACK_SIGNING_SECRET?: string }).SLACK_SIGNING_SECRET ?? "";
export const slackReady = () => secret() !== "";
const TEN_MINUTES = 600_000, FIVE_MINUTES = 300;

/** True only for a request Slack signed in the last five minutes. */
export async function fromSlack(headers: Headers, raw: string) {
  const time = headers.get("x-slack-request-timestamp") ?? "", signature = headers.get("x-slack-signature") ?? "";
  if (!slackReady() || !/^\d{1,12}$/.test(time) || !/^v0=[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(time)) > FIVE_MINUTES) return false;
  const encode = (text: string) => new TextEncoder().encode(text);
  const key = await crypto.subtle.importKey("raw", encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", key, Uint8Array.from(signature.slice(3).match(/../g)!, (h) => parseInt(h, 16)), encode(`v0:${time}:${raw}`));
}

/** A code the person types in Slack. Starting from Mitra means a link sent by someone else can't connect their Slack. */
export async function makeSlackCode(person: Person) {
  if (!slackReady()) throw new Refused("Slack isn't switched on yet.");
  await viewerOf(person);
  const code = newCode(3);
  await sql("insert or replace into slack_code (userId, hash, expiresAt) values (?, ?, ?)", person.id, await fingerprint(code), new Date(Date.now() + TEN_MINUTES).toISOString()).run();
  return { code };
}

export const slackLink = (person: Person) =>
  sql("select createdAt, (select max(createdAt) from activity where userId = ?1 and via = 'slack') as used from slack_link where userId = ?1", person.id).first<{ createdAt: string; used: string | null }>();

export async function disconnectSlack(person: Person) {
  const gone = await sql("delete from slack_link where userId = ?", person.id).run();
  if (!gone.meta.changes) throw new Refused("Slack isn't connected.");
}

async function connect(team: string, user: string, code: string) {
  await slow(`slack|${team}|${user}`, 5);
  const hash = await fingerprint(code), now = new Date().toISOString();
  const found = "from slack_code where hash = ?1 and expiresAt > ?2";
  // Replaces an earlier link on either side, then uses up the code.
  const [, linked] = await env.DB.batch([
    sql(`delete from slack_link where userId = (select userId ${found}) or (teamId = ?3 and slackUserId = ?4 and exists (select 1 ${found}))`, hash, now, team, user),
    sql(`insert into slack_link (teamId, slackUserId, userId, createdAt) select ?3, ?4, userId, ?2 ${found}`, hash, now, team, user),
    sql("delete from slack_code where hash = ?", hash),
  ]);
  if (!linked.meta.changes) throw new Refused("That code isn't right, or it's more than 10 minutes old. Make a new one on Mitra's Connections page.");
  return "Connected. Try `/mitra` followed by a few words from one of your documents.";
}

/** Slack reads these three characters as formatting, links or mentions. */
const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text);
const HELP = "*What you can type*\n`/mitra dental cover` finds those words in your documents\n`/mitra list` shows your newest documents\n`/mitra ask How do I claim travel?` sends a question to your workspace admin\n`/mitra disconnect` disconnects Slack from Mitra\nOnly you see the answers.";

async function search(caller: Caller, words: string) {
  const { passages, named } = await findPassages(caller, words.slice(0, 200), "", 3);
  if (!passages.length && !named.length) return "Nothing in your documents matches. Try fewer or different words.";
  const lines = passages.map((p) => `*${safe(p.title)}*${p.page ? `, page ${p.page}` : ""}\n${safe(short(p.text, 700)).replace(/^/gm, "&gt; ")}`);
  if (named.length) lines.push(`*Documents with a matching name, note or tag*\n${named.slice(0, 5).map((d) => `• ${safe(d.title)}`).join("\n")}`);
  return lines.join("\n\n");
}

async function list(caller: Caller) {
  const { viewer } = await open(caller, "listed");
  const { results } = await seen(`select d.title from document d where ${VISIBLE} order by d.createdAt desc limit 21`, viewer).all<{ title: string }>();
  if (!results.length) return "There are no documents you can open yet.";
  return `*Your newest documents*\n${results.slice(0, 20).map((d) => `• ${safe(d.title)}`).join("\n")}${results.length > 20 ? `\nSee the rest at ${env.BETTER_AUTH_URL}/documents` : ""}`;
}

/** Answers one /mitra command. */
export async function slackCommand(form: URLSearchParams) {
  const team = form.get("team_id") ?? "", user = form.get("user_id") ?? "";
  const typed = (form.get("text") ?? "").trim(), [first = ""] = typed.split(/\s+/), rest = typed.slice(first.length).trim(), word = first.toLowerCase();
  try {
    if (!team || !user) throw new Refused("Slack didn't say who you are. Try again.");
    if (word === "connect" && rest) return await connect(team, user, rest);
    const person = await sql("select u.id, u.name, u.email, u.accountType from slack_link s join user u on u.id = s.userId where s.teamId = ? and s.slackUserId = ?", team, user).first<Person>();
    if (!person) return `Connect Slack to your Mitra account first. Open ${env.BETTER_AUTH_URL}/connections, make a Slack code, then type \`/mitra connect\` and the code here.`;
    const caller: Caller = { ...person, via: "slack" };
    if (!typed || word === "help" || word === "connect") return HELP;
    if (typed.toLowerCase() === "list") return await list(caller);
    if (typed.toLowerCase() === "disconnect") return await disconnectSlack(person).then(() => "Disconnected. Slack can no longer open your documents.");
    if (word === "ask") {
      await open(caller, "questions");
      await askAdmin(person, rest, "slack");
      return "Sent. Your admin will reply on Mitra's Questions page.";
    }
    return await search(caller, word === "search" && rest ? rest : typed);
  } catch (error) {
    if (error instanceof Refused) return safe(error.message);
    console.error(error);
    return "Something went wrong in Mitra. Try again.";
  }
}
