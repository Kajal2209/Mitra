import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { getAuth } from "./auth";
import type { AccountType } from "./auth-options";

/** A message that is safe to show to the person. */
export class Refused extends Error {}

export type Person = { id: string; name: string; email: string; accountType: AccountType };
export type Membership = { memberId: string; organizationId: string; workspace: string; role: "owner" | "admin" | "member" };
type JoinRequest = { workspace: string; status: "waiting" | "approved" | "declined" };

const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
export const isAdmin = (m: Membership | null): m is Membership & { role: "owner" | "admin" } => m !== null && m.role !== "member";

export async function currentPerson(from?: Headers): Promise<Person | null> {
  const session = await (await getAuth()).api.getSession({ headers: from ?? (await headers()) });
  return (session?.user as Person | undefined) ?? null;
}

export function membershipOf(person: Person) {
  return env.DB.prepare(
    `select m.id as memberId, m.organizationId, o.name as workspace, m.role
     from member m join organization o on o.id = m.organizationId where m.userId = ?`,
  ).bind(person.id).first<Membership>();
}

export function latestRequest(person: Person) {
  return env.DB.prepare(
    `select o.name as workspace, r.status from join_request r join organization o on o.id = r.organizationId
     where r.userId = ? order by r.createdAt desc limit 1`,
  ).bind(person.id).first<JoinRequest>();
}

export function newCode(groups = 2) {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I; 32 letters keeps it unbiased
  const picks = [...crypto.getRandomValues(new Uint8Array(groups * 5))].map((n) => letters[n % 32]);
  return picks.join("").match(/.{5}/g)!.join("-");
}

export async function createWorkspace(person: Person, name: unknown) {
  if (person.accountType !== "company") throw new Refused("Only company accounts can create a workspace.");
  const title = typeof name === "string" ? name.trim() : "";
  if (!title || title.length > 80) throw new Refused("Enter a company name of up to 80 characters.");
  if (await membershipOf(person)) throw new Refused("You already have a workspace.");
  const organizationId = id();
  await env.DB.batch([
    env.DB.prepare("insert into organization (id, name, slug, createdAt) values (?, ?, ?, ?)").bind(organizationId, title, organizationId, now()),
    env.DB.prepare("insert into member (id, organizationId, userId, role, createdAt) values (?, ?, ?, 'owner', ?)").bind(id(), organizationId, person.id, now()),
    env.DB.prepare("insert into library (id, organizationId, createdAt) values (?, ?, ?)").bind(id(), organizationId, now()),
    env.DB.prepare("insert into workspace_code (organizationId, code) values (?, ?)").bind(organizationId, newCode()),
  ]);
}

export async function askToJoin(person: Person, code: unknown) {
  if (person.accountType !== "employee") throw new Refused("Only employee accounts can join a workspace.");
  if (await membershipOf(person)) throw new Refused("You're already in a workspace.");
  if ((await latestRequest(person))?.status === "waiting") throw new Refused("Your request is already waiting for the admin.");
  const typed = typeof code === "string" ? code.trim().toUpperCase() : "";
  const found = await env.DB.prepare("select organizationId from workspace_code where code = ?").bind(typed).first<{ organizationId: string }>();
  if (!found) throw new Refused("That code doesn't match a workspace. Check it with your admin.");
  await env.DB.prepare("insert into join_request (id, organizationId, userId, createdAt) values (?, ?, ?, ?)").bind(id(), found.organizationId, person.id, now()).run();
}

export async function adminOf(person: Person) {
  const membership = await membershipOf(person);
  if (!isAdmin(membership)) throw new Refused("Only a workspace admin can do that.");
  return membership;
}

export async function decideRequest(person: Person, requestId: unknown, approve: boolean) {
  const { organizationId } = await adminOf(person);
  // The workspace is part of every condition, so another company's request never matches.
  const decide = env.DB.prepare(
    "update join_request set status = ?, decidedBy = ?, decidedAt = ? where id = ? and organizationId = ? and status = 'waiting'",
  ).bind(approve ? "approved" : "declined", person.id, now(), String(requestId), organizationId);
  const join = env.DB.prepare(
    `insert into member (id, organizationId, userId, role, createdAt)
     select ?, organizationId, userId, 'member', ? from join_request where id = ? and organizationId = ? and status = 'waiting'`,
  ).bind(id(), now(), String(requestId), organizationId);
  const results = await env.DB.batch(approve ? [join, decide] : [decide]);
  if (!results.at(-1)!.meta.changes) throw new Refused("That request is no longer waiting.");
}

export async function removeMember(person: Person, memberId: unknown) {
  const { organizationId } = await adminOf(person);
  const gone = "(select userId from member where id = ?1 and organizationId = ?2 and role = 'member')";
  const run = (text: string) => env.DB.prepare(text).bind(String(memberId), organizationId);
  // Their apps are disconnected too, so they can't follow them into another workspace without being approved again.
  const result = (await env.DB.batch([
    run(`delete from oauthConsent where userId = ${gone}`),
    run(`delete from oauthRefreshToken where userId = ${gone}`),
    run(`delete from slack_link where userId = ${gone}`),
    run(`delete from slack_code where userId = ${gone}`),
    run(`delete from reset_code where kind = 'admin' and userId = ${gone}`),
    run("delete from member where id = ?1 and organizationId = ?2 and role = 'member'"),
  ])).at(-1)!;
  if (!result.meta.changes) throw new Refused("That person isn't an employee in your workspace.");
}

export async function replaceCode(person: Person) {
  const { organizationId } = await adminOf(person);
  await env.DB.prepare("update workspace_code set code = ? where organizationId = ?").bind(newCode(), organizationId).run();
}

export type Row = { id: string; name: string; email: string; role?: string };
export async function peoplePage(person: Person) {
  const { organizationId, workspace } = await adminOf(person);
  const [code, waiting, members] = await env.DB.batch([
    env.DB.prepare("select code from workspace_code where organizationId = ?").bind(organizationId),
    env.DB.prepare("select r.id, u.name, u.email from join_request r join user u on u.id = r.userId where r.organizationId = ? and r.status = 'waiting' order by r.createdAt").bind(organizationId),
    env.DB.prepare("select m.id, u.name, u.email, m.role from member m join user u on u.id = m.userId where m.organizationId = ? order by m.role <> 'owner', u.name").bind(organizationId),
  ]);
  return { workspace, code: (code.results[0] as { code: string }).code, waiting: waiting.results as Row[], members: members.results as Row[] };
}
