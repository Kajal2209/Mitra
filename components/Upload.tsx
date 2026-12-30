"use client";
import { useEffect, useRef, useState } from "react";
import { MAX_FILE, size } from "@/lib/limits";
import { problem, upload } from "@/lib/transfer";
import Audience, { type Choice } from "./Audience";
import type { Employee } from "@/lib/access";
import type { Tag } from "@/lib/documents";
import TagPicker from "./TagPicker";

type Item = { file: File; state: "ready" | "busy" | "done" | "failed"; message: string };

export default function Upload({ tags, start, people }: { tags: Tag[]; start: string[]; people?: Employee[] }) {
  const [items, setItems] = useState<Item[]>([]);
  const [chosen, setChosen] = useState(start);
  const [who, setWho] = useState<Choice>({ audience: "tags", people: [] });
  const [over, setOver] = useState(false);
  const [running, setRunning] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  function add(files: Iterable<File>) {
    const next = [...files].map((file): Item => { const wrong = problem(file); return { file, state: wrong ? "failed" : "ready", message: wrong ?? size(file.size) }; });
    if (!next.length) return;
    setItems((now) => [...now, ...next]);
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  // Files can be dropped anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const files = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => { if (files(e)) { depth++; setOver(true); } };
    const leave = (e: DragEvent) => { if (files(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const hover = (e: DragEvent) => { if (files(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); depth = 0; setOver(false); add(e.dataTransfer!.files); };
    const events = [["dragenter", enter], ["dragleave", leave], ["dragover", hover], ["drop", drop]] as const;
    for (const [name, run] of events) addEventListener(name, run);
    return () => { for (const [name, run] of events) removeEventListener(name, run); };
  }, []);

  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [running]);

  async function send() {
    setRunning(true);
    const set = (file: File, change: Partial<Item>) => setItems((now) => now.map((i) => (i.file === file ? { ...i, ...change } : i)));
    // One at a time: reading a scan already keeps the computer busy.
    for (const { file } of items.filter((i) => i.state === "ready")) {
      set(file, { state: "busy" });
      try {
        await upload(file, chosen, people ? who : {}, (message) => set(file, { message }));
        set(file, { state: "done", message: "Added" });
      } catch (error) {
        set(file, { state: "failed", message: (error as Error).message });
      }
    }
    setRunning(false);
  }

  const ready = items.filter((i) => i.state === "ready").length, done = items.some((i) => i.state === "done");
  const close = () => (done ? location.reload() : (dialog.current?.close(), setItems([])));
  return (
    <>
      <div className={over ? "drop over" : "drop"}>
        <b>{over ? "Drop to add" : "Drop files here"}</b>
        <p>PDF, Word (.docx), text or images, up to {size(MAX_FILE)} each.</p>
        <button className="go" type="button" onClick={() => picker.current?.click()}>Choose files</button>
        <input ref={picker} type="file" multiple hidden aria-label="Files to add" accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp" onChange={(e) => { add([...e.target.files!]); e.target.value = ""; }} />
      </div>
      <dialog ref={dialog} aria-labelledby="add-title" onCancel={(e) => { e.preventDefault(); if (!running) close(); }}>
        <h2 id="add-title">Add documents</h2>
        <ul className="files" aria-live="polite">{items.map((i, n) => <li key={n} className={i.state}><b>{i.file.name}</b><span>{i.message}</span></li>)}</ul>
        {ready > 0 && !running && <TagPicker all={tags.map((t) => t.name)} chosen={chosen} change={setChosen} />}
        {ready > 0 && !running && people && <Audience choice={who} change={setWho} chosen={chosen} tags={tags} people={people} />}
        <div className="inline">
          {ready > 0 && <button className="go" type="button" disabled={running} onClick={send}>Add {ready} {ready === 1 ? "document" : "documents"}</button>}
          <button type="button" className={ready ? "" : "go"} disabled={running} onClick={close}>{done ? "Done" : ready ? "Cancel" : "Close"}</button>
        </div>
        {running && <p><small>Keep this page open. Scans and photos take a little longer.</small></p>}
      </dialog>
    </>
  );
}
