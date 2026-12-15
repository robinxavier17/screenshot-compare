# CLAUDE.md: Screenshot Compare

Rules for anyone, person or AI agent, working in this repository. The repository is the source of truth: read these files, not earlier conversations, to know the project's state.

## Start here

1. [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md): active phase, active feature, last test results, next task.
2. `git status` and `git log --oneline -5`.
3. The backlog item you are working on in [docs/BACKLOG.md](docs/BACKLOG.md).

## Repository map

| Path                                 | Contents                                                                                                                                                        |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`, `features/`, `components/`   | Next.js app and React UI                                                                                                                                        |
| `lib/core`, `lib/export`, `lib/view` | Runtime-neutral logic (no DOM, React or Node imports)                                                                                                           |
| `lib/image`, `lib/ocr`, `workers/`   | Browser adapters (image decoding, Tesseract, pixel worker)                                                                                                      |
| `store/`                             | Zustand store (slices) and pure derivations                                                                                                                     |
| `tests/unit`, `tests/e2e`            | Vitest and Playwright suites                                                                                                                                    |
| `benchmarks/`                        | Matching benchmark and the accuracy harness                                                                                                                     |
| `fixtures/`                          | Committed inputs for benchmarks (rendered screenshot pairs)                                                                                                     |
| `docs/`                              | Requirements, architecture, roadmap, backlog, status, traceability, test strategy, performance, security and privacy, changelog, ADRs, phase reports, baselines |

## Project objective

Build an intelligent, privacy-first visual regression testing and UI validation platform.

## Required reading

Before implementing a feature, read the relevant sections of:

- [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md)
- [docs/BACKLOG.md](docs/BACKLOG.md)
- [docs/TEST_STRATEGY.md](docs/TEST_STRATEGY.md)
- [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md)
- [docs/REQUIREMENTS_TRACEABILITY.md](docs/REQUIREMENTS_TRACEABILITY.md)
- [docs/PERFORMANCE_BASELINE.md](docs/PERFORMANCE_BASELINE.md) and [docs/SECURITY_PRIVACY.md](docs/SECURITY_PRIVACY.md), when a change affects speed, data handling or network use

Review relevant [Architecture Decision Records](docs/adr/).

## Engineering rules

- Preserve existing functionality.
- Follow strict TypeScript practices.
- Prefer modular, reusable and testable code.
- Keep comparison logic independent of UI.
- Keep browser and Node.js adapters separate.
- Maintain local-first processing.
- Do not introduce unnecessary dependencies.
- Do not transmit screenshots externally without approval.
- Never silently treat incomplete comparisons as successful.
- Deterministic results take precedence over AI interpretations.
- Maintain backward compatibility where practical.
- Do not make unrelated code changes.

## Implementation rules

- Work on one feature or small related feature group at a time.
- Reference the feature ID from BACKLOG.md.
- Define acceptance criteria before implementation.
- Review existing code before creating new modules.
- Add tests for all new functionality.
- Run relevant automated tests.
- Report actual test results.
- Update documentation and implementation status.
- Stop at phase boundaries for review.

## Quality gates

Before declaring a feature complete, verify:

- Type checking
- Linting
- Unit testing
- Integration testing where applicable
- E2E testing where applicable
- Production build
- Regression impact
- Security and privacy
- Performance impact
- Documentation

Use the repository's actual package manager and available scripts (npm; see [TEST_STRATEGY.md](docs/TEST_STRATEGY.md#quality-gates-per-change) for the commands, including `npm run accuracy` for comparison changes).

Do not claim unavailable or unexecuted checks have passed.

## Git rules

- Preserve existing uncommitted user changes.
- Do not push changes remotely without approval.
- Do not deploy without approval.
- Do not modify production secrets.
- Use appropriate feature branches.
- Keep changes focused.
- Commits use the owner's identity as author and committer (Robin Xavier <robinxavier17@gmail.com>). A `Co-Authored-By: Claude <noreply@anthropic.com>` trailer is allowed (owner decision, 12 Dec 2026).

## Session continuity

At the beginning of each session:

1. Read IMPLEMENTATION_STATUS.md.
2. Review the current Git status.
3. Identify the active phase and feature.
4. Review outstanding issues and test failures.
5. Continue only the authorised scope.

At the end of each session:

1. Update IMPLEMENTATION_STATUS.md.
2. Update the backlog.
3. Add user-visible changes to docs/CHANGELOG.md.
4. Record completed work.
5. Record test results.
6. Record blockers and known limitations.
7. Identify the next recommended task.

At the end of each phase, write a report in docs/phase-reports/ and stop for review.

Do not mark partially implemented features as complete.
