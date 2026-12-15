# Architecture Decision Records

Each record captures one significant decision: the context, the decision and its consequences. Records are never rewritten. A changed decision gets a new record that supersedes the old one.

| ADR                                                         | Title                                                              | Status                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------ |
| [0001](0001-local-first-static-app.md)                      | Local-first: a static app that processes everything in the browser | Accepted (recorded retrospectively)  |
| [0002](0002-self-hosted-tesseract-behind-ocr-provider.md)   | Self-hosted Tesseract.js behind an `OcrProvider` interface         | Accepted (recorded retrospectively)  |
| [0003](0003-pure-comparison-pipeline-with-strategies.md)    | A pure comparison pipeline with swappable strategies               | Accepted (recorded retrospectively)  |
| [0004](0004-sliced-store-with-pure-derivations.md)          | One Zustand store in slices, with pure derivations                 | Accepted (recorded retrospectively)  |
| [0005](0005-node-adapters-behind-shared-interfaces.md)      | Node.js adapters behind the same interfaces as the browser         | Proposed                             |
| [0006](0006-labelled-accuracy-corpus.md)                    | A labelled accuracy corpus as the measure of comparison quality    | Accepted (harness); CI gate proposed |
| [0007](0007-results-declare-completeness.md)                | Every result declares its completeness                             | Accepted (10 Dec 2026)               |
| [0008](0008-reordered-content-matched-by-position.md)       | Reordered content is matched by position                           | Accepted (11 Dec 2026)               |
| [0009](0009-edits-in-place-matched-by-position.md)          | Edits in place are matched by position                             | Accepted (12 Dec 2026)               |
| [0010](0010-text-that-reflows-is-matched-as-a-word-flow.md) | Text that wraps differently is matched as a flow of words          | Accepted (15 Dec 2026)               |

Template: copy any record, take the next number, and set the status to Proposed until it is reviewed.
