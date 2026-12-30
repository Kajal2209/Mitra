import { MAX_FILE, MAX_TEXT, PART, size, TYPES, extension } from "./limits";
import { post } from "./post";
import { type Passage, readFile } from "./read-file";

const HEX = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, "0"));
const toHex = (bytes: Uint8Array) => { let out = ""; for (const b of bytes) out += HEX[b]; return out; };
const fromHex = (hex: string) => Uint8Array.from({ length: hex.length / 2 }, (_, n) => parseInt(hex.substr(n * 2, 2), 16));

/** Checks that need no server. Returns what's wrong, or null. */
export function problem(file: File) {
  if (!TYPES[extension(file.name)]) return "This type isn't supported.";
  if (file.size > MAX_FILE) return `Larger than ${size(MAX_FILE)}.`;
  return file.size ? null : "This file is empty.";
}

export async function upload(file: File, tags: string[], who: object, say: (message: string) => void) {
  say("Reading");
  let passages: Passage[] = [], textStatus = "no_text";
  try { passages = await readFile(file, say); } catch (error) { console.warn("Couldn't read the text", error); textStatus = "failed"; }
  let text = JSON.stringify(passages);
  while (text.length > MAX_TEXT || passages.length > 1000) {
    passages = passages.slice(0, Math.min(1000, Math.floor(passages.length * 0.9)));
    text = JSON.stringify(passages);
  }
  say("Uploading");
  const started = await post("/api/documents", { ...who, title: file.name, size: file.size, tags, textStatus, passages: text });
  if (started.error) throw new Error(started.error);
  const at = `/api/documents/${started.data.id}`;
  try {
    const parts = Math.ceil(file.size / PART);
    for (let n = 0; n < parts; n++) {
      say(`Uploading ${Math.round((n / parts) * 100)}%`);
      const hex = toHex(new Uint8Array(await file.slice(n * PART, (n + 1) * PART).arrayBuffer()));
      const saved = await post(`${at}/parts/${n}`, hex, "PUT");
      if (saved.error) throw new Error(saved.error);
    }
    const finished = await post(at, { action: "finish" });
    if (finished.error) throw new Error(finished.error);
  } catch (error) {
    await post(at, { action: "delete" });
    throw error;
  }
}

/** Fetches a stored file. The type comes from Mitra's own list, so a stored file can't pose as a web page. */
export async function download(doc: { id: string; sizeBytes: number; fileType: string }) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let n = 0; n * PART < doc.sizeBytes; n++) {
    const response = await fetch(`/api/documents/${doc.id}/parts/${n}`);
    if (!response.ok) throw new Error("Couldn't open this file. Try again.");
    parts.push(fromHex(await response.text()));
  }
  return URL.createObjectURL(new Blob(parts, { type: doc.fileType === "text/plain" ? "text/plain;charset=utf-8" : doc.fileType }));
}
