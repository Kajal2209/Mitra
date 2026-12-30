// Reads the words in a file, in the person's own browser. Nothing here talks to an outside service.
import { extension } from "./limits";

export type Passage = { page: number | null; heading: string; text: string };
type Say = (message: string) => void;

const LONGEST = 1800;
const OCR_PAGES = 25;

/** Splits text at blank lines or sentences into pieces that are easy to search and quote. */
function split(text: string, page: number | null, heading = ""): Passage[] {
  const out: Passage[] = [];
  let piece = "";
  const keep = () => { if (piece.trim()) out.push({ page, heading, text: piece.trim() }); piece = ""; };
  for (const part of text.replace(/\r/g, "").replace(/[ \t]+/g, " ").split(/\n\s*\n|(?<=[.!?])\s+(?=\S)/)) {
    for (let rest = part; rest; rest = rest.slice(LONGEST)) {
      if (piece.length + rest.length > LONGEST) keep();
      piece += (piece ? " " : "") + rest.slice(0, LONGEST);
    }
  }
  keep();
  return out;
}

function readMarkdown(text: string) {
  const out: Passage[] = [];
  let heading = "", lines: string[] = [];
  const keep = () => { out.push(...split(lines.join("\n"), null, heading)); lines = []; };
  for (const line of text.split("\n")) {
    const title = line.match(/^#{1,6}\s+(.+)/);
    if (title) { keep(); heading = title[1].trim(); } else lines.push(line);
  }
  keep();
  return out;
}

async function readWord(file: File) {
  const mammoth = (await import("mammoth/mammoth.browser.js" as string)).default;
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const page = new DOMParser().parseFromString(value, "text/html"); // never shown, so nothing in it can run
  const out: Passage[] = [];
  let heading = "", lines: string[] = [];
  const keep = () => { out.push(...split(lines.join("\n\n"), null, heading)); lines = []; };
  for (const block of page.body.children) {
    const text = (block.tagName === "TABLE" ? [...block.querySelectorAll("tr")].map((r) => [...r.children].map((c) => c.textContent?.trim()).join(" | ")).join("\n") : block.textContent) ?? "";
    if (/^H[1-6]$/.test(block.tagName)) { keep(); heading = text.trim(); } else lines.push(text);
  }
  keep();
  return out;
}

async function pictureReader() {
  const { createWorker } = await import("tesseract.js");
  const at = `${location.origin}/reader/ocr`;
  const worker = await createWorker("eng", 1, { workerPath: `${at}/worker.min.js`, corePath: at, langPath: at, workerBlobURL: false });
  return {
    async read(picture: Blob | HTMLCanvasElement) {
      const { data } = await worker.recognize(picture);
      return data.confidence >= 45 ? data.text : ""; // a photo without words gives nonsense at low confidence
    },
    stop: () => worker.terminate(),
  };
}

async function readPdf(file: File, say: Say) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/reader/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: "/reader/cmaps/", standardFontDataUrl: "/reader/standard_fonts/", wasmUrl: "/reader/wasm/" });
  const pdf = await task.promise;
  const out: Passage[] = [];
  let reader: Awaited<ReturnType<typeof pictureReader>> | undefined, scanned = 0;
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      say(`Reading page ${n} of ${pdf.numPages}`);
      const page = await pdf.getPage(n);
      let text = (await page.getTextContent()).items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("");
      if (text.trim().length < 15 && scanned < OCR_PAGES) {
        scanned++;
        const viewport = page.getViewport({ scale: 2 });
        const canvas = Object.assign(document.createElement("canvas"), { width: viewport.width, height: viewport.height });
        await page.render({ canvas, viewport }).promise;
        reader ??= await pictureReader();
        text = await reader.read(canvas);
      }
      out.push(...split(text, n));
      page.cleanup();
    }
  } finally {
    await reader?.stop();
    await task.destroy();
  }
  return out;
}

export async function readFile(file: File, say: Say): Promise<Passage[]> {
  const kind = extension(file.name);
  if (kind === "pdf") return readPdf(file, say);
  if (kind === "docx") return readWord(file);
  if (kind === "md") return readMarkdown(await file.text());
  if (kind === "txt") return split(await file.text(), null);
  say("Reading the words in the image");
  const reader = await pictureReader();
  try { return split(await reader.read(file), null); } finally { await reader.stop(); }
}
