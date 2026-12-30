import { env } from "cloudflare:workers";
import { membershipOf, type Person, Refused } from "./workspace";

/**
 * Who is looking, and at which library.
 * `who` is "*" for someone who may open everything (a personal library's owner, or
 * a workspace admin). Otherwise it is the employee's member id.
 */
export type Viewer = { person: Person; library: string; who: string; labels: string; workspace: string | null };

export const sql = (text: string, ...values: unknown[]) => env.DB.prepare(text).bind(...values);
/** A query using the rules below. They take ?1, ?2 and ?3, so other values start at ?4. */
export const seen = (text: string, v: Viewer, ...values: unknown[]) => sql(text, v.library, v.who, v.labels, ...values);

/**
 * The access rule, used by every page, download and Claude request. An employee may open document d when
 *  - it is for named people and they are named, or
 *  - it goes by tags, has at least one, and they were given every restricted one.
 * Private labels never count.
 */
export const MAY_OPEN = `d.libraryId = ?1 and ?3 is not null and (?2 = '*'
  or (d.audience = 'named_people' and exists (select 1 from document_person dp where dp.documentId = d.id and dp.memberId = ?2))
  or (d.audience = 'tags'
    and exists (select 1 from document_tag dt join tag g on g.id = dt.tagId where dt.documentId = d.id and g.labelOwnerId is null)
    and not exists (select 1 from document_tag dt join tag g on g.id = dt.tagId where dt.documentId = d.id and g.labelOwnerId is null and g.access <> 'open'
      and not exists (select 1 from tag_access ta where ta.tagId = g.id and ta.memberId = ?2))))`;
export const VISIBLE = `d.complete = 1 and ${MAY_OPEN}`;
/** Tag t may be named to this person: a shared tag they have, or their own private label. */
export const TAG_SHOWN = `t.libraryId = ?1 and ((t.labelOwnerId is null and (?2 = '*' or t.access = 'open'
  or exists (select 1 from tag_access ta where ta.tagId = t.id and ta.memberId = ?2))) or t.labelOwnerId = ?3)`;

async function personalLibrary(person: Person) {
  const find = () => sql("select id from library where ownerUserId = ?", person.id).first<{ id: string }>();
  const found = await find();
  if (found) return found.id;
  await sql("insert or ignore into library (id, ownerUserId, createdAt) values (?, ?, ?)", crypto.randomUUID(), person.id, new Date().toISOString()).run();
  return (await find())!.id;
}

export async function viewerOf(person: Person): Promise<Viewer> {
  if (person.accountType === "personal") return { person, library: await personalLibrary(person), who: "*", labels: "", workspace: null };
  const membership = await membershipOf(person);
  const library = membership && (await sql("select id from library where organizationId = ?", membership.organizationId).first<{ id: string }>());
  if (!membership || !library) throw new Refused("You're not in a workspace yet.");
  const who = membership.role === "member" ? membership.memberId : "*";
  return { person, library: library.id, who, labels: who === "*" ? "" : who, workspace: membership.workspace };
}

/** Someone who may change the library's documents, tags and access. */
export async function managerOf(person: Person) {
  const viewer = await viewerOf(person);
  if (viewer.who !== "*") throw new Refused("Only a workspace admin can do that.");
  return viewer;
}

const EMPLOYEE = "select m.id, u.name, u.email from member m join user u on u.id = m.userId join library l on l.organizationId = m.organizationId where l.id = ? and m.role = 'member'";
export type Employee = { id: string; name: string; email: string };
export const employees = async (viewer: Viewer) => (await sql(`${EMPLOYEE} order by u.name`, viewer.library).all<Employee>()).results;

/** What one employee sees, for their admin to check. Their private labels stay private. */
export async function viewAs(viewer: Viewer, memberId: string) {
  if (viewer.who !== "*") throw new Refused("Only a workspace admin can do that.");
  const employee = await sql(`${EMPLOYEE} and m.id = ?`, viewer.library, memberId).first<Employee>();
  if (!employee) throw new Refused("That person isn't an employee in your workspace.");
  return { employee, viewer: { ...viewer, who: employee.id, labels: "" } satisfies Viewer };
}

export type AccessTag = { id: string; name: string; colour: number; access: "open" | "restricted"; documents: number };
export async function accessPage(viewer: Viewer) {
  const [tags, grants] = await env.DB.batch([
    sql(`select t.id, t.name, t.colour, t.access, count(d.id) as documents from tag t left join document_tag l on l.tagId = t.id left join document d on d.id = l.documentId and d.complete = 1
         where t.libraryId = ? and t.labelOwnerId is null group by t.id order by t.name`, viewer.library),
    sql("select a.tagId, a.memberId from tag_access a join tag t on t.id = a.tagId where t.libraryId = ? and t.labelOwnerId is null", viewer.library),
  ]);
  return { tags: tags.results as AccessTag[], grants: (grants.results as { tagId: string; memberId: string }[]).map((g) => `${g.tagId} ${g.memberId}`), people: await employees(viewer) };
}

export async function changeAccess(person: Person, input: Record<string, unknown>) {
  const viewer = await managerOf(person);
  if (!viewer.workspace) throw new Refused("Only a workspace has access settings.");
  const tag = String(input.id ?? "");
  if (input.action === "access") {
    if (input.access !== "open" && input.access !== "restricted") throw new Refused("Choose who can open this tag.");
    const result = await sql("update tag set access = ? where id = ? and libraryId = ? and labelOwnerId is null", input.access, tag, viewer.library).run();
    if (!result.meta.changes) throw new Refused("That tag isn't in your library.");
    return;
  }
  const member = String(input.memberId ?? ""), mine = `exists (select 1 from tag where id = ?1 and libraryId = ?3 and labelOwnerId is null)`;
  if (input.allowed === false) {
    await sql(`delete from tag_access where tagId = ?1 and memberId = ?2 and ${mine}`, tag, member, viewer.library).run();
    return;
  }
  if (input.allowed !== true) throw new Refused("Choose whether to give or take away access.");
  await sql(
    `insert or ignore into tag_access (tagId, memberId, grantedBy, grantedAt)
     select ?1, m.id, ?4, ?5 from member m join library l on l.organizationId = m.organizationId where m.id = ?2 and l.id = ?3 and m.role = 'member' and ${mine}`,
    tag, member, viewer.library, person.id, new Date().toISOString()).run();
  if (!(await sql("select 1 from tag_access a join tag t on t.id = a.tagId where a.tagId = ? and a.memberId = ? and t.libraryId = ?", tag, member, viewer.library).first())) throw new Refused("That person or tag isn't in your workspace.");
}
