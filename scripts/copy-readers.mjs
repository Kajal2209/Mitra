// Puts the document readers in public/reader, so they load from Mitra and not another site.
import { cpSync, mkdirSync, rmSync } from "node:fs";
const to = "public/reader";
rmSync(to, { recursive: true, force: true });
mkdirSync(`${to}/ocr`, { recursive: true });
cpSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `${to}/pdf.worker.min.mjs`);
for (const folder of ["cmaps", "wasm", "standard_fonts"]) cpSync(`node_modules/pdfjs-dist/${folder}`, `${to}/${folder}`, { recursive: true });
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${to}/ocr/worker.min.js`);
for (const kind of ["", "-simd", "-relaxedsimd"]) cpSync(`node_modules/tesseract.js-core/tesseract-core${kind}-lstm.wasm.js`, `${to}/ocr/tesseract-core${kind}-lstm.wasm.js`);
cpSync("node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", `${to}/ocr/eng.traineddata.gz`);
