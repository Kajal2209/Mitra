import { env } from "cloudflare:workers";
import { MAY_OPEN, managerOf, seen, sql, TAG_SHOWN, type Viewer, viewerOf, VISIBLE } from "./access";
import { extension, MAX_FILE, MAX_LIBRARY, MAX_TEXT, MB, PART, size, tagKey, TYPES } from "./limits";
import { type Person, Refused } from "./workspace";

const now = () => new Date().toISOString();
const words = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The words and numbers in a search, safe to give to the search index. */
export const matchable = (text: string) => text.slice(0, 200).match(/[\p{L}\p{N}]+/gu)?.slice(0, 12) ?? [];

function tagNames(value: unknown) {
  if (!Array.isArray(value)) return [];
  const names = new Map(value.map((v) => words(v, 40)).filter(Boolean).map((name) => [tagKey(name), name]));
  if (names.size > 20) throw new Refused("A document can have up to 20 tags.");
  return [...names.values()];
}

// Colours given in order would show an employee gaps where hidden tags are, so workspace tags get any colour.
const colour = (viewer: Viewer, inOrder: string) => (viewer.workspace && !viewer.labels ? "abs(random() % 6)" : inOrder);

/**
 * Makes any new tags, then gives the document exactly these. An employee only ever
 * touches their own private labels. New shared tags start restricted, with nobody added.
 */
function setTags(viewer: Viewer, documentId: string, names: string[]) {
  const mine = `exists (select 1 from document d where d.id = ?4 and ${MAY_OPEN})`, own = "coalesce(labelOwnerId, '') = ?3", list = JSON.stringify(names);
  return [
    // Only labels are capped here. Skipping a shared tag could leave a document open to too many people.
    seen(
      `insert or ignore into tag (id, libraryId, name, colour, labelOwnerId)
       select lower(hex(randomblob(16))), ?1, value, ${colour(viewer, `((select count(*) from tag where libraryId = ?1 and ${own}) + key) % 6`)}, nullif(?3, '') from json_each(?5) where ${mine}
       and not exists (select 1 from tag where libraryId = ?1 and ${own} and name = value collate nocase)
       and (?3 = '' or (select count(*) from tag where libraryId = ?1 and ${own}) < 100)`, viewer, documentId, list),
    seen(`delete from document_tag where documentId = ?4 and tagId in (select id from tag where libraryId = ?1 and ${own}) and ${mine}`, viewer, documentId),
    seen(
      `insert into document_tag (documentId, tagId, addedBy) select ?4, id, ?6 from tag
       where libraryId = ?1 and ${own} and ${mine} and name in (select value collate nocase from json_each(?5))`, viewer, documentId, list, viewer.person.id),
  ];
}

/** Sets who may open a workspace document. Left out, nothing changes. */
function setAudience(viewer: Viewer, documentId: string, input: Record<string, unknown>) {
  if (!viewer.workspace || input.audience === undefined) return [];
  if (input.audience !== "tags" && input.audience !== "named_people") throw new Refused("Choose who can open this document.");
  const people = input.audience === "named_people" && Array.isArray(input.people) ? input.people.map(String).slice(0, 500) : [];
  return [
    sql("update document set audience = ? where id = ? and libraryId = ?", input.audience, documentId, viewer.library),
    sql("delete from document_person where documentId = (select id from document where id = ? and libraryId = ?)", documentId, viewer.library),
    sql(
      `insert into document_person (documentId, memberId) select d.id, m.id from document d join library l on l.id = d.libraryId join member m on m.organizationId = l.organizationId
       where d.id = ? and d.libraryId = ? and m.role = 'member' and m.id in (select value from json_each(?))`, documentId, viewer.library, JSON.stringify(people)),
  ];
}

const log = (viewer: Viewer, action: string, documentId: string | null) =>
  sql("insert into activity (libraryId, userId, documentId, action, via, createdAt) values (?, ?, ?, ?, 'website', ?)", viewer.library, viewer.person.id, documentId, action, now());

export async function startUpload(person: Person, input: Record<string, unknown>) {
  const viewer = await managerOf(person), { library } = viewer;
  const title = words(input.title, 200);
  const type = TYPES[extension(title)];
  const bytes = Number(input.size);
  const passages = typeof input.passages === "string" ? input.passages : "[]";
  if (!type) throw new Refused("Mitra can keep PDF, Word (.docx), text, PNG, JPG and WebP files.");
  if (!Number.isInteger(bytes) || bytes < 1) throw new Refused("This file is empty.");
  if (bytes > MAX_FILE) throw new Refused(`Files can be up to ${size(MAX_FILE)}.`);
  if (passages.length > MAX_TEXT) throw new Refused("This document has too much text for Mitra to search.");
  const names = tagNames(input.tags);

  // An upload that stopped halfway is cleared before counting space.
  const [, used] = await env.DB.batch([
    sql("delete from document where libraryId = ? and complete = 0 and createdAt < ?", library, new Date(Date.now() - 3_600_000).toISOString()),
    sql("select coalesce(sum(sizeBytes), 0) as bytes, count(*) as files from document where libraryId = ?", library),
  ]);
  const { bytes: before, files } = used.results[0] as { bytes: number; files: number };
  if (before + bytes > MAX_LIBRARY || files >= 500) throw new Refused(`Your library is full. It holds up to ${size(MAX_LIBRARY)} or 500 files. Delete something first.`);
  if (used.meta.size_after > 450 * MB) throw new Refused("Mitra has run out of space for now. No new files can be added.");

  const id = crypto.randomUUID();
  try {
    await env.DB.batch([
      sql(
        `insert into document (id, libraryId, title, note, fileType, sizeBytes, textStatus, uploadedBy, createdAt, updatedAt)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, library, title, words(input.note, 500), type, bytes, input.textStatus === "failed" ? "failed" : "no_text", person.id, now(), now()),
      sql(
        `insert into passage (documentId, position, page, heading, text)
         select ?1, key, json_extract(value, '$.page'), substr(coalesce(json_extract(value, '$.heading'), ''), 1, 200), substr(json_extract(value, '$.text'), 1, 4000)
         from json_each(?2) where key < 1000 and length(json_extract(value, '$.text')) > 0`, id, passages),
      sql("update document set textStatus = 'ready' where id = ?1 and exists (select 1 from passage where documentId = ?1)", id),
      ...setTags(viewer, id, names),
      ...setAudience(viewer, id, input),
    ]);
  } catch (error) {
    if (String(error).includes("malformed JSON")) throw new Refused("The text of this file couldn't be read.");
    throw error;
  }
  return { id };
}

export async function savePart(person: Person, id: string, position: number, hex: string) {
  const { library } = await managerOf(person);
  if (!Number.isInteger(position) || position < 0 || !hex || hex.length > PART * 2) throw new Refused("This part of the file is not valid.");
  const result = await sql(
    `insert or replace into file_part (documentId, position, data)
     select id, ?2, unhex(?3) from document where id = ?1 and libraryId = ?4 and complete = 0 and ?2 * ?5 < sizeBytes and unhex(?3) is not null`,
    id, position, hex, library, PART).run();
  if (!result.meta.changes) throw new Refused("This part of the file couldn't be saved.");
}

export async function finishUpload(person: Person, id: string) {
  const viewer = await managerOf(person), { library } = viewer;
  const result = await sql(
    `update document set complete = 1 where id = ?1 and libraryId = ?2 and complete = 0
     and sizeBytes = (select sum(length(data)) from file_part where documentId = ?1)`, id, library).run();
  if (!result.meta.changes) throw new Refused("The file didn't arrive in full. Try uploading it again.");
  await log(viewer, "uploaded", id).run();
}

export async function readPart(person: Person, id: string, position: number) {
  const viewer = await viewerOf(person);
  const part = await seen(
    `select hex(p.data) as hex from file_part p join document d on d.id = p.documentId
     where p.documentId = ?4 and p.position = ?5 and ${VISIBLE}`, viewer, id, position).first<{ hex: string }>();
  if (!part) throw new Refused("That document isn't in your library.");
  if (position === 0) await log(viewer, "opened", id).run();
  return part.hex;
}

export async function editDocument(person: Person, id: string, input: Record<string, unknown>) {
  const viewer = await managerOf(person), { library } = viewer;
  const title = words(input.title, 200);
  if (!title) throw new Refused("Give the document a name.");
  const [, updated] = await env.DB.batch([
    // Saving a page opened before someone else's change could undo a restriction. json() fails on this text, which cancels the whole batch.
    sql("select json('changed ' || id) from document where id = ? and libraryId = ? and updatedAt <> ?", id, library, typeof input.updatedAt === "string" ? input.updatedAt : ""),
    sql("update document set title = ?, note = ?, updatedAt = ? where id = ? and libraryId = ? and complete = 1", title, words(input.note, 500), now(), id, library),
    ...setTags(viewer, id, tagNames(input.tags)),
    ...setAudience(viewer, id, input),
  ]).catch((error) => {
    throw String(error).includes("malformed JSON") ? new Refused("This document changed after you opened this page. Reload the page, then edit it again.") : error;
  });
  if (!updated.meta.changes) throw new Refused("That document isn't in your library.");
}

/** An employee's private labels on a document they can open. */
export async function labelDocument(person: Person, id: string, input: Record<string, unknown>) {
  const viewer = await viewerOf(person);
  if (!viewer.labels) throw new Refused("Edit the document to change its tags.");
  const names = tagNames(input.tags);
  if (!(await seen(`select 1 from document d where d.id = ?4 and ${VISIBLE}`, viewer, id).first())) throw new Refused("That document isn't in your library.");
  await env.DB.batch(setTags(viewer, id, names));
}

export async function deleteDocument(person: Person, id: string) {
  const { library } = await managerOf(person);
  const result = await sql("delete from document where id = ? and libraryId = ?", id, library).run();
  if (!result.meta.changes) throw new Refused("That document isn't in your library.");
}

/** Makes, renames or deletes a tag, or a private label when an employee asks. */
export async function changeTag(person: Person, input: Record<string, unknown>) {
  const viewer = await viewerOf(person), { library, labels } = viewer;
  const name = words(input.name, 40), id = String(input.id ?? ""), own = "libraryId = ? and coalesce(labelOwnerId, '') = ?";
  if (input.action === "delete") {
    if (viewer.workspace && !labels) {
      // Taking a restricted tag off a document can open it to more people, so that is never a side effect.
      const used = await sql(`select count(*) as n from document_tag l join tag t on t.id = l.tagId where t.id = ? and t.access <> 'open' and t.${own}`, id, library, labels).first<{ n: number }>();
      if (used?.n) throw new Refused(`${used.n} ${used.n === 1 ? "document uses" : "documents use"} this tag to limit who can open ${used.n === 1 ? "it" : "them"}. Edit ${used.n === 1 ? "it" : "them"} first.`);
    }
    const guard = viewer.workspace && !labels ? " and (access = 'open' or not exists (select 1 from document_tag where tagId = tag.id))" : "";
    const result = await sql(`delete from tag where id = ? and ${own}${guard}`, id, library, labels).run();
    if (!result.meta.changes) throw new Refused("That tag isn't in your library.");
    return;
  }
  if (!name) throw new Refused("Give the tag a name.");
  const taken = await sql(`select id from tag where ${own} and name = ? collate nocase`, library, labels, name).first<{ id: string }>();
  if (taken && taken.id !== id) throw new Refused(`You already have a tag called ${name}.`);
  if (input.action === "rename") {
    const result = await sql(`update tag set name = ? where id = ? and ${own}`, name, id, library, labels).run();
    if (!result.meta.changes) throw new Refused("That tag isn't in your library.");
    return;
  }
  const made = await sql(
    `with now as (select count(*) as n from tag where libraryId = ?2 and coalesce(labelOwnerId, '') = ?4)
     insert into tag (id, libraryId, name, colour, labelOwnerId) select ?1, ?2, ?3, ${colour(viewer, "n % 6")}, nullif(?4, '') from now where n < 100`,
    crypto.randomUUID(), library, name, labels).run();
  if (!made.meta.changes) throw new Refused("You can have up to 100 tags.");
}

// Access details (audience, people, access) are only filled in for whoever manages the library.
export type Tag = { id: string; name: string; colour: number; documents: number; mine: number; access: "open" | "restricted" | null; people: number | null };
export type Doc = { id: string; title: string; note: string; fileType: string; sizeBytes: number; textStatus: string; createdAt: string; updatedAt: string | null; audience: "tags" | "named_people" | null; people: string[]; tags: Pick<Tag, "id" | "name" | "colour" | "mine">[]; found?: { page: number | null; text: string } };

/** Everything the dashboard shows this viewer, optionally narrowed to one tag or a search. */
export async function dashboard(viewer: Viewer, { tag, q }: { tag?: string; q?: string }) {
  // Never order by the index's own rank: it counts words in every library, so the order would hint at what hidden documents say.
  const terms = matchable(q ?? "");
  const [docs, links, tags, named, hits] = await env.DB.batch([
    seen(`select d.id, d.title, d.note, d.fileType, d.sizeBytes, d.textStatus, d.createdAt, case when ?2 = '*' then d.updatedAt end as updatedAt, case when ?2 = '*' then d.audience end as audience from document d where ${VISIBLE} order by d.createdAt desc`, viewer),
    seen(`select l.documentId, t.id, t.name, t.colour, t.labelOwnerId is not null as mine from document_tag l join tag t on t.id = l.tagId join document d on d.id = l.documentId where ${TAG_SHOWN} and ${VISIBLE} order by t.name`, viewer),
    seen(
      `select t.id, t.name, t.colour, t.labelOwnerId is not null as mine, count(d.id) as documents, case when ?2 = '*' then t.access end as access,
         case when ?2 = '*' then (select count(*) from tag_access a where a.tagId = t.id) end as people
       from tag t left join document_tag l on l.tagId = t.id left join document d on d.id = l.documentId and ${VISIBLE}
       where ${TAG_SHOWN} group by t.id having ?2 = '*' or mine or count(d.id) > 0 order by mine, t.name`, viewer),
    seen(`select dp.documentId, dp.memberId from document_person dp join document d on d.id = dp.documentId where ?2 = '*' and ${VISIBLE}`, viewer),
    ...(terms.length ? [seen(
      `select p.documentId, p.page, snippet(passage_search, 1, char(1), char(2), '…', 24) as text
       from passage_search join passage p on p.id = passage_search.rowid join document d on d.id = p.documentId
       where passage_search match ?4 and p.id in (select min(p.id) from passage_search join passage p on p.id = passage_search.rowid join document d on d.id = p.documentId where passage_search match ?4 and ${VISIBLE} group by d.id)
       order by d.createdAt desc`, viewer, terms.map((t) => `"${t}"*`).join(" "))] : []),
  ]);
  const all = docs.results as Doc[];
  const byId = new Map(all.map((d) => [d.id, Object.assign(d, { tags: [] as Doc["tags"], people: [] as string[] })]));
  for (const { documentId, ...t } of links.results as (Doc["tags"][number] & { documentId: string })[]) byId.get(documentId)?.tags.push(t);
  for (const { documentId, memberId } of named.results as { documentId: string; memberId: string }[]) byId.get(documentId)?.people.push(memberId);
  let shown = all;
  if (terms.length) {
    const inside = new Map<string, Doc["found"]>();
    for (const h of hits.results as { documentId: string; page: number | null; text: string }[]) if (!inside.has(h.documentId)) inside.set(h.documentId, { page: h.page, text: h.text });
    const named = all.filter((d) => { const about = [d.title, d.note, ...d.tags.map((t) => t.name)].join(" ").toLowerCase(); return terms.every((t) => about.includes(t.toLowerCase())); });
    const order = [...new Set([...named.map((d) => d.id), ...inside.keys()])];
    shown = order.map((id) => ({ ...byId.get(id)!, found: inside.get(id) }));
  }
  if (tag) shown = shown.filter((d) => d.tags.some((t) => t.id === tag));
  return { shown, tags: tags.results as Tag[], total: all.length, used: all.reduce((sum, d) => sum + d.sizeBytes, 0) };
}
