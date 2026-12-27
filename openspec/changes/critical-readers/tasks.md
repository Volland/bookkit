# Tasks

## 1. Fact checker

- [x] 1.1 Register the review `facts` with its sources and kinds, add `agents/book-facts.md`, and make it an extra review of a technical book. Verify: tests for the inputs, a chapter without sources and the kinds; reviews of 0.2.0 are told the same as before
- [x] 1.2 Add the skill `skills/book-fact-check`. Verify: each command shown runs as written
- [x] 1.3 Annotate code and tests of `fact-check`. Verify: `tg trace fact-check --gaps` reports nothing

## 2. Acquisitions editor

- [x] 2.1 Add the role, `src/acquisitions.ts`, `book plan --review` and `book proposal --review`. Verify: one test for each scenario
- [x] 2.2 Add the skill `skills/book-acquisitions`. Verify: each command shown runs as written
- [x] 2.3 Annotate code and tests of `acquisitions-review`. Verify: `tg trace acquisitions-review --gaps` reports nothing

## 3. Trial with a real model

- [x] 3.1 Plant ten errors against known notes in a chapter and run the fact check. Verify: it finds at least seven and names no source that does not exist
- [ ] 3.2 Review a real proposal. Verify: the author finds at least one objection worth a change, and no market fact from memory

## 4. Record and final checks

- [x] 4.1 Record the decisions in `tg.md/decisions.md`, the constraint edge in `tg.md/constraints.md`, and update `[[editorial-review]]`, `[[book-proposal]]`, `[[roadmap]]`, `docs/workflows.md` and `docs/proposal.md`. Verify: `tg check` and `tg ontology check` pass
- [x] 4.2 Run all tests and lint. Verify: all pass
