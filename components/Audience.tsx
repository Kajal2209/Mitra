"use client";
import type { Employee } from "@/lib/access";
import type { Tag } from "@/lib/documents";
import { tagKey } from "@/lib/limits";

export type Choice = { audience: "tags" | "named_people"; people: string[] };
const list = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** Says in words who a document's tags let in. */
export function whoByTags(chosen: string[], tags: Tag[]) {
  if (!chosen.length) return "Only admins, until you add a tag.";
  const closed = chosen.filter((name) => tags.find((t) => tagKey(t.name) === tagKey(name))?.access !== "open");
  if (!closed.length) return "Everyone in the workspace.";
  const empty = closed.filter((name) => !tags.find((t) => tagKey(t.name) === tagKey(name))?.people);
  if (empty.length) return `Only admins, until you give someone ${list(empty)} on the Access page.`;
  return closed.length === 1 ? `People you gave ${closed[0]}.` : `Only people you gave ${list(closed)} together.`;
}

export default function Audience({ choice, change, chosen, tags, people }: { choice: Choice; change: (c: Choice) => void; chosen: string[]; tags: Tag[]; people: Employee[] }) {
  const named = choice.audience === "named_people";
  const toggle = (id: string) => change({ ...choice, people: choice.people.includes(id) ? choice.people.filter((p) => p !== id) : [...choice.people, id] });
  return (
    <fieldset className="picker">
      <legend>Who can open it</legend>
      <button type="button" aria-pressed={!named} onClick={() => change({ ...choice, audience: "tags" })}>{!named && "✓ "}People with its tags</button>
      <button type="button" aria-pressed={named} onClick={() => change({ ...choice, audience: "named_people" })}>{named && "✓ "}Only people I name</button>
      {named && <div className="people">{people.map((p) => <label key={p.id}><input type="checkbox" checked={choice.people.includes(p.id)} onChange={() => toggle(p.id)} /><span>{p.name}<small>{p.email}</small></span></label>)}{!people.length && "No employees have joined yet."}</div>}
      <p className="outcome">{named ? (choice.people.length ? "Only the people you ticked, and admins. Tags don't matter." : "Only admins, until you tick someone.") : whoByTags(chosen, tags)}</p>
    </fieldset>
  );
}
