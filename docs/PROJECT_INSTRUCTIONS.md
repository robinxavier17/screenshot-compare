# Project instructions

Rules for anyone, person or AI agent, working on Screenshot Compare. Read at the start of every session, together with [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Project objective

Build an intelligent, privacy-first visual regression testing and UI validation platform.

## Required reading

Before implementing a feature, read the relevant sections of:

- [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [IMPLEMENTATION_ROADMAP.md](IMPLEMENTATION_ROADMAP.md)
- [BACKLOG.md](BACKLOG.md)
- [TEST_STRATEGY.md](TEST_STRATEGY.md)
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md)
- [REQUIREMENTS_TRACEABILITY.md](REQUIREMENTS_TRACEABILITY.md)

Review relevant [Architecture Decision Records](adr/).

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

Use the repository's actual package manager and available scripts (npm; see [TEST_STRATEGY.md](TEST_STRATEGY.md#quality-gates-per-change) for the commands, including `npm run accuracy` for comparison changes).

Do not claim unavailable or unexecuted checks have passed.

## Git rules

- Preserve existing uncommitted user changes.
- Do not push changes remotely without approval.
- Do not deploy without approval.
- Do not modify production secrets.
- Use appropriate feature branches.
- Keep changes focused.
- Commits carry only the owner's identity (Robin Xavier <robinxavier17@gmail.com>); no AI author, committer or co-author lines.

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
3. Record completed work.
4. Record test results.
5. Record blockers and known limitations.
6. Identify the next recommended task.

Do not mark partially implemented features as complete.
