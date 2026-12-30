"use client";
import { useState } from "react";
import type { Doc } from "@/lib/documents";
import { size, TAG_COLOURS } from "@/lib/limits";
import { post } from "@/lib/post";
import { download } from "@/lib/transfer";
import type { Employee } from "@/lib/access";
import type { Tag } from "@/lib/documents";
import Audience, { type Choice, whoByTags } from "./Audience";
import TagPicker from "./TagPicker";

const TEXT: Record<string, string> = { no_text: "No text found. Search finds it by name, tag and note", failed: "Its text couldn't be read. Search finds it by name, tag and note" };

/** `people` is given to workspace admins. `mode` is what this person may change: everything, their own labels, or nothing. */
export default function DocumentRow({ doc, tags, mode, people, link }: { doc: Doc; tags: Tag[]; mode: "edit" | "label" | "view"; people?: Employee[]; link: string }) {
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [chosen, setChosen] = useState(doc.tags.filter((t) => mode !== "label" || t.mine).map((t) => t.name));
  const [who, setWho] = useState<Choice>({ audience: doc.audience ?? "tags", people: doc.people });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState(doc.title);
  const [note, setNote] = useState(doc.note);

  async function send(body: object) {
    setBusy(true);
    const result = await post(`/api/documents/${doc.id}`, body);
    if (!result.error) return location.reload();
    setError(result.error);
    setBusy(false);
  }
  async function open() {
    setError("");
    const word = !/^(application\/pdf|text\/plain|image\/)/.test(doc.fileType);
    const tab = word ? null : window.open("", "_blank"); // opened now, or the browser blocks it later
    setBusy(true);
    try {
      const url = await download(doc);
      if (tab) tab.location.href = url;
      else Object.assign(document.createElement("a"), { href: url, download: doc.title }).click();
      setTimeout(() => URL.revokeObjectURL(url), 600_000);
    } catch (e) {
      tab?.close();
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const added = new Date(doc.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const names = tags.filter((t) => mode !== "label" || t.mine).map((t) => t.name);
  const named = people?.filter((p) => doc.people.includes(p.id)).map((p) => p.name) ?? [];
  const opens = !people ? "" : doc.audience === "named_people" ? (named.length ? `Only ${new Intl.ListFormat("en-GB").format(named)} and admins` : "Only admins. No one is named yet") : !doc.tags.length ? "No tag yet, so only admins can see it" : whoByTags(doc.tags.map((t) => t.name), tags).replace(/\.$/, "");
  const closed = doc.audience === "named_people" ? !named.length : /^(No tag|Only admins)/.test(opens);
  return (
    <li>
      <div className="doc">
        <span><button type="button" className="name" onClick={open} disabled={busy}>{doc.title}</button><small>{doc.note || `Added ${added}, ${size(doc.sizeBytes)}`}</small>{opens && <small className={closed ? "closed" : ""}>{opens}</small>}{TEXT[doc.textStatus] && <small>{TEXT[doc.textStatus]}</small>}</span>
        {doc.tags.map((t) => <a key={t.id} className="tag" href={`/documents?tag=${t.id}${link}`} style={{ background: TAG_COLOURS[t.colour] }}>{t.name}</a>)}
        {mode !== "view" && <button type="button" aria-expanded={editing} aria-label={`${mode === "edit" ? "Edit" : "Label"} ${doc.title}`} onClick={() => setEditing(!editing)}>{mode === "edit" ? "Edit" : "Label"}</button>}
      </div>
      {doc.found && <blockquote>{doc.found.text.split(/\u0001|\u0002/).map((part, n) => (n % 2 ? <mark key={n}>{part}</mark> : part))}{doc.found.page && <small>Page {doc.found.page}</small>}</blockquote>}
      {editing && mode === "label" && (
        <form className="edit" onSubmit={(e) => { e.preventDefault(); send({ action: "label", tags: chosen }); }}>
          <TagPicker legend="Your private labels. Only you see them, and they don't change who can open the document." all={names} chosen={chosen} change={setChosen} />
          <div className="inline"><button className="go" disabled={busy}>Save</button><button type="button" onClick={() => setEditing(false)}>Cancel</button></div>
        </form>
      )}
      {editing && mode === "edit" && (
        <form className="edit" onSubmit={(e) => { e.preventDefault(); send({ action: "edit", updatedAt: doc.updatedAt, title, note, tags: chosen, ...(people && who) }); }}>
          <label>Name<input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label>Note{people && <small>Everyone who can open the document sees this.</small>}<input maxLength={500} value={note} placeholder="Such as: renews 1 April" onChange={(e) => setNote(e.target.value)} /></label>
          <TagPicker all={names} chosen={chosen} change={setChosen} />
          {people && <Audience choice={who} change={setWho} chosen={chosen} tags={tags} people={people} />}
          <div className="inline">
            <button className="go" disabled={busy}>Save</button><button type="button" onClick={() => setEditing(false)}>Cancel</button>
            <button type="button" className="danger" disabled={busy} onClick={() => (sure ? send({ action: "delete" }) : setSure(true))}>{sure ? "Yes, delete it for good" : "Delete"}</button>
          </div>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </li>
  );
}
