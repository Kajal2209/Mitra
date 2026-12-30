"use client";
import { useState } from "react";
import type { AccessTag, Employee } from "@/lib/access";
import { TAG_COLOURS } from "@/lib/limits";
import { post } from "@/lib/post";

/** Which tags are open to everyone, and who has each of the others. Every click saves by itself. */
export default function AccessGrid({ tags: first, people, grants }: { tags: AccessTag[]; people: Employee[]; grants: string[] }) {
  const [tags, setTags] = useState(first);
  const [given, setGiven] = useState(new Set(grants));
  const [opening, setOpening] = useState("");
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState({ text: "", bad: false });
  const closed = tags.filter((t) => t.access !== "open");

  async function save(key: string, body: object, done: () => void, text: string) {
    setBusy(key);
    const { error } = await post("/api/tags", body);
    if (!error) done();
    setStatus({ text: error ?? text, bad: !!error });
    setBusy("");
  }
  const setAccess = (tag: AccessTag, access: AccessTag["access"]) => {
    setOpening("");
    return save(tag.id, { action: "access", id: tag.id, access }, () => setTags((now) => now.map((t) => (t.id === tag.id ? { ...t, access } : t))), access === "open" ? `${tag.name} is now open to everyone.` : `${tag.name} is now only for people you choose.`);
  };
  function allow(tag: AccessTag, person: Employee, allowed: boolean) {
    const key = `${tag.id} ${person.id}`;
    return save(key, { action: "allow", id: tag.id, memberId: person.id, allowed }, () => setGiven((now) => { const next = new Set(now); if (allowed) next.add(key); else next.delete(key); return next; }), allowed ? `${person.name} now has ${tag.name}.` : `${person.name} no longer has ${tag.name}.`);
  }
  return (
    <>
      <p className={status.bad ? "error status" : "status"} role="status">{status.text}</p>
      <h2>Tags</h2>
      {!tags.length && <p className="empty">No tags yet. Add one below, or while uploading a document.</p>}
      <ul className="list">{tags.map((t) => (
        <li key={t.id}>
          <span><b className="tag" style={{ background: TAG_COLOURS[t.colour] }}>{t.name}</b><small>{t.documents} {t.documents === 1 ? "document" : "documents"}</small></span>
          {opening === t.id ? (
            <div className="inline"><span>Everyone could open documents whose only restricted tag is {t.name}.</span><button type="button" className="go" onClick={() => setAccess(t, "open")}>Yes, open to everyone</button><button type="button" onClick={() => setOpening("")}>Cancel</button></div>
          ) : (
            <div className="inline" role="group" aria-label={`Who can open ${t.name}`}>
              <button type="button" aria-pressed={t.access !== "open"} disabled={!!busy} onClick={() => t.access === "open" && setAccess(t, "restricted")}>{t.access !== "open" && "✓ "}People I choose</button>
              <button type="button" aria-pressed={t.access === "open"} disabled={!!busy} onClick={() => t.access !== "open" && setOpening(t.id)}>{t.access === "open" && "✓ "}Everyone</button>
            </div>
          )}
        </li>
      ))}</ul>
      <h2>Who has each tag</h2>
      {!people.length && <p className="empty">No employees yet. <a href="/people">Invite your team</a> first.</p>}
      {people.length > 0 && !closed.length && <p className="empty">Every tag is open to everyone.</p>}
      {people.length > 0 && closed.length > 0 && (
        <div className="grid" tabIndex={0} role="region" aria-label="Who has each tag">
          <table>
            <thead><tr><th scope="col">Employee</th>{closed.map((t) => <th key={t.id} scope="col"><span className="tag" style={{ background: TAG_COLOURS[t.colour] }}>{t.name}</span></th>)}</tr></thead>
            <tbody>{people.map((p) => (
              <tr key={p.id}><th scope="row">{p.name}<small>{p.email}</small><a href={`/documents?as=${p.id}`}>See as {p.name}</a></th>{closed.map((t) => { const key = `${t.id} ${p.id}`; return <td key={t.id}><label><input type="checkbox" aria-label={`${p.name}, ${t.name}`} checked={given.has(key)} disabled={busy === key} onChange={(e) => allow(t, p, e.target.checked)} /></label></td>; })}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
