// Copies the Tesseract worker, WebAssembly core and English model into
// public/ocr so the app serves them itself: no CDN, works offline, and
// screenshots never trigger third-party requests.
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const root = dirname(dirname(new URL(import.meta.url).pathname));
const out = join(root, "public", "ocr");
const pkg = (name) => dirname(require.resolve(`${name}/package.json`));

const files = [
  [join(pkg("tesseract.js"), "dist", "worker.min.js"), "worker.min.js"],
  // OEM 1 (LSTM only) loads one of these, chosen by the browser's SIMD support.
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((variant) => [
    join(pkg("tesseract.js-core"), `tesseract-core-${variant}.wasm.js`),
    join("core", `tesseract-core-${variant}.wasm.js`),
  ]),
  [
    join(pkg("@tesseract.js-data/eng"), "4.0.0_best_int", "eng.traineddata.gz"),
    join("lang", "eng.traineddata.gz"),
  ],
];

let copied = 0;
for (const [from, to] of files) {
  const target = join(out, to);
  if (existsSync(target) && statSync(target).size === statSync(from).size) continue;
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(from, target);
  copied++;
}
console.log(
  `OCR assets ready in public/ocr (${copied} copied, ${files.length - copied} up to date)`,
);
