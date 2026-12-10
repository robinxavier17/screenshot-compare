# Security and privacy

|                      |                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reviewed             | 10 December 2026, app commit `9da1a75`                                                                                                              |
| Principle            | Local-first: screenshots are processed on the user's device and never transmitted without approval ([ADR-0001](adr/0001-local-first-static-app.md)) |
| Related requirements | NFR-01, NFR-02, NFR-03 in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)                                                                        |

## 1. Data inventory

| Data                                | Where it lives                                          | Leaves the device?                 | Retention                                   |
| ----------------------------------- | ------------------------------------------------------- | ---------------------------------- | ------------------------------------------- |
| Screenshots                         | Memory (`ImageBitmap`, blob URLs)                       | No                                 | Until replaced, reset, or the tab is closed |
| OCR results, comparison rows        | Memory (store)                                          | No                                 | Same as screenshots                         |
| Review marks (Expected or Bug)      | Memory (store)                                          | No                                 | Same as screenshots                         |
| Exports (HTML, CSV, JSON, Markdown) | Downloaded file or clipboard, on the user's action      | Only where the user puts them      | User-controlled                             |
| Theme choice                        | `localStorage` key `theme`                              | No                                 | Until cleared                               |
| OCR language model                  | Browser cache and IndexedDB (Tesseract's default cache) | No (it's downloaded, not uploaded) | Until the browser evicts it                 |

Verified by searching the source: `localStorage` is used only for the theme (`store/slices/ui.ts`, `app/layout.tsx`, `ScreenshotCompare.tsx`). There is no `sessionStorage`, no direct IndexedDB use in app code, and no `sendBeacon`, `WebSocket` or `EventSource`. The only `fetch` in app code loads the bundled example screenshots (`store/slices/session.ts`).

## 2. Network surface

| Request                                           | To                                                  | When                                     | Contains user data?                                                                                   |
| ------------------------------------------------- | --------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| App files (HTML, JS, CSS, fonts)                  | App origin (GitHub Pages)                           | Page load                                | No                                                                                                    |
| Tesseract worker, WebAssembly core, English model | App origin (`/ocr/`)                                | First comparison                         | No                                                                                                    |
| Example screenshots                               | App origin (`/samples/`)                            | Only when the example is chosen          | No                                                                                                    |
| Non-English language model                        | `cdn.jsdelivr.net` (Tesseract's default `langPath`) | Only when the user chooses that language | No. jsDelivr sees the IP address and which language was chosen. Disclosed in Settings and the README. |

**Verification:** `tests/e2e/privacy.spec.ts` records every request during a full session (load, compare, upload, all exports) and fails on any non-GET request, any request with a body, or any request to another origin. It passed on 10 December 2026.

## 3. Threats and controls

| Threat                                                                | Control today                                                                                                             | Status                                                                                                                                                                                 |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screenshots exfiltrated by app code (a bug or a malicious dependency) | No backend; the privacy E2E test                                                                                          | Partly mitigated. Nothing in the browser enforces it. **Gap: no Content-Security-Policy** ([SEC-01](BACKLOG.md#sec-01)).                                                               |
| Cross-site scripting through OCR text or file names                   | React escapes text; the HTML report escapes `& < > " '` (`lib/export`, unit-tested)                                       | Mitigated. The only `dangerouslySetInnerHTML` is a constant theme script in `app/layout.tsx`, with no user input.                                                                      |
| Spreadsheet formula injection through CSV export                      | Cells starting with `= + - @`, tab or carriage return are prefixed with `'` (`lib/export`, unit-tested)                   | Mitigated                                                                                                                                                                              |
| Resource exhaustion from huge images                                  | 20 MB file limit, 50 Mpx after OCR scaling, 16,384 px width; at most 1,000,000 candidate pairs                            | Mitigated. The limits have no automated tests ([ENG-01](BACKLOG.md#eng-01)).                                                                                                           |
| Tampered language model from the CDN                                  | HTTPS only                                                                                                                | Accepted risk for non-English languages. The model is data for the WebAssembly engine, not script. Self-hosting more languages would remove it.                                        |
| Vulnerable dependencies                                               | `npm audit`                                                                                                               | 0 vulnerabilities on 10 December 2026                                                                                                                                                  |
| Compromised CI or deploy workflow                                     | Deploy workflow limits its token to `contents: read`, `pages: write`, `id-token: write`. No secrets used by any workflow. | **Gap:** `ci.yml` declares no `permissions:`, so it gets the repository's default token permissions. Actions are pinned by major tag, not by commit SHA. ([SEC-02](BACKLOG.md#sec-02)) |
| Secrets committed to the repository                                   | None found (search for key, secret, token and password assignments)                                                       | OK                                                                                                                                                                                     |

## 4. Rules for changes

From [CLAUDE.md](../CLAUDE.md):

- Never transmit screenshots, OCR text or results externally without explicit approval. Any new network request needs a backlog item, an update to §2 above, and an updated privacy test.
- Never treat an incomplete comparison as successful ([ADR-0007](adr/0007-results-declare-completeness.md)).
- Don't add dependencies without need. Each new runtime dependency is noted here with its purpose.
- Don't modify production secrets. (There are none today.)

## 5. Runtime dependencies

| Package                                                             | Purpose                                                    | Network at runtime                     |
| ------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------- |
| `next`, `react`, `react-dom`                                        | App framework (static export)                              | No                                     |
| `tesseract.js`, `@tesseract.js-data/eng`                            | OCR engine and English model, served from the app's origin | Only for non-English models (jsDelivr) |
| `zustand`                                                           | State                                                      | No                                     |
| `@tanstack/react-virtual`                                           | Virtualised changes list                                   | No                                     |
| `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono` | Self-hosted fonts                                          | No                                     |

## 6. Open items

| ID     | Item                                                                                                                                                                                                                                  | Priority        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| SEC-01 | Content-Security-Policy via `<meta>`: `connect-src 'self' https://cdn.jsdelivr.net`, `worker-src 'self' blob:`, `script-src 'self' 'wasm-unsafe-eval'` plus the theme script's hash. A test proves a cross-origin request is blocked. | P1              |
| SEC-02 | Add `permissions: contents: read` to `ci.yml`; pin actions to commit SHAs (with Dependabot to update them).                                                                                                                           | P1              |
| —      | Re-run the privacy test's mutation check: inject an upload and confirm the test fails (claimed in the README, not re-verified in Phase 0).                                                                                            | P1, with SEC-01 |
