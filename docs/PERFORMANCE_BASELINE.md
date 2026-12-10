# Performance baseline

|          |                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Measured | 10 December 2026, app commit `9da1a75`                                                                                        |
| Machine  | Cloud Linux container, 2 vCPU, no GPU, Node 22.23.5, headless Chromium (Playwright)                                           |
| Budgets  | [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md#5-non-functional-requirements): NFR-06 (speed) and NFR-07 (first-load size) |

Timings from a 2-vCPU container compare a run with the next one on the same machine. They're not what a user's laptop will show. Re-measure on the same setup before comparing.

## End-to-end comparison time

From choosing the After file (Before already loaded) to the finished result, on the production build with real OCR. Measured by `npm run accuracy` (field `ms` per case in [`baselines/accuracy-2026-12-10.json`](baselines/accuracy-2026-12-10.json)), in two runs.

| Input                         | Cases | Result                                                                                            |
| ----------------------------- | ----- | ------------------------------------------------------------------------------------------------- |
| 1280 × 800, 1×                | 24    | median **2.6 s**, range 2.3–3.4 s (the 3.4 s is the first, cold run: worker start and model load) |
| 2560 × 1600 (2× HiDPI render) | 1     | 3.4 s and 2.9 s                                                                                   |
| 1280 × 3200 (tall page)       | 1     | 7.9 s and 7.4 s                                                                                   |

The tall page takes about 3× as long for 4× the area of a 1280 × 800 page. Images narrower than 1,800 px are upscaled 2× before OCR (`ocrScale`), so the 2560 px HiDPI image (not upscaled) costs about the same as a 1280 px one (upscaled to 2560). See ENG-08 for the tall-page budget.

## Matching speed

`npm run bench` (`benchmarks/matching.ts`) compares the banded, early-exit Levenshtein used in the app with the textbook full-matrix version, on random item sets. Both produce the same matches.

| Items (Before × After) | Textbook | Banded | Speed-up |
| ---------------------- | -------- | ------ | -------- |
| 300 × 300              | 266 ms   | 28 ms  | 9.5×     |
| 800 × 800              | 2,024 ms | 193 ms | 10.5×    |

A repeat run on the same machine gave 9.7× and 11.1×, so expect about ±10 % between runs.

## Download size

From `npm run build` (static export in `out/`), gzip level 9.

| Asset                                         | When it loads                                                                          | Size                               |
| --------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------- |
| JavaScript referenced by `index.html`         | First visit                                                                            | **215 KB** gzipped (budget 250 KB) |
| CSS                                           | First visit                                                                            | 8 KB gzipped                       |
| OCR wrapper chunk                             | First comparison                                                                       | 7 KB gzipped                       |
| Tesseract worker (`ocr/worker.min.js`)        | First comparison                                                                       | 111 KB                             |
| WebAssembly core (`ocr/core/*.wasm.js`)       | First comparison: one of 3 variants (plain, SIMD, relaxed SIMD), picked by the browser | about 3.9 MB                       |
| English model (`ocr/lang/eng.traineddata.gz`) | First comparison, then cached by the browser                                           | 2.95 MB                            |
| Example screenshots                           | Only when the example is chosen                                                        | 252 KB                             |

## How to re-measure

```bash
npm run build
npm run accuracy -- --repeat 2   # end-to-end times and determinism → benchmarks/accuracy/results/latest.json
npm run bench                    # matching speed
du -sh out out/ocr               # export size
```

Copy accepted results into a new `docs/baselines/` file, and update this document and [CHANGELOG.md](CHANGELOG.md) when a change moves a number.

## Not measured yet

- main-thread responsiveness during OCR (long tasks)
- memory use per comparison and over a long session
- timings on a typical laptop, and in Firefox and Safari (ENG-04)
- batch throughput (ENG-08)
