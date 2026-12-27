# Tasks

## 1. The plan

- [x] 1.1 Read and write the plan note in `src/plan.ts`, with parts, chapters, unknown lines and questions. Verify: tests that a plan survives reading and writing unchanged, and that an unknown line is named and kept
- [x] 1.2 Add `book plan --check` with the errors and warnings of the spec. Verify: one test for each error and warning, all without an agent program
- [x] 1.3 Add `agents/book-plan.md` with a layers marker and a fixed part, register the role, and add `book plan`, `--dry-run`, `--about` and `--take`. Verify: tests with the stand-in agent for a first plan, a book with chapters, a chapter left out, a failed run and a proposal beside an existing plan
- [x] 1.4 Add `book approve --plan`. Verify: tests for errors in the plan, no terminal, a change after the approval, and gates of a book without a plan
- [x] 1.5 Add `book plan --apply` and `--order`. Verify: tests for a new book, a second run, a file without a history, an unplanned chapter and an order changed by hand; `book check` passes after each
- [x] 1.6 Add the warnings to `book check` and the steps to `book next`. Verify: tests for the three cases of the spec, and that the output of a book in work without a plan does not change
- [x] 1.7 Add the skill `skills/book-plan/SKILL.md` and a section on planning in `docs/workflows.md`. Verify: `book upgrade` installs the skill, and each command shown runs as written
- [x] 1.8 Annotate the code of each requirement of `book-plan` with `@tg: implements:: [[openspec:book-plan#<Requirement>]]` and the test of each scenario with `@tg: verifies:: [[openspec:book-plan#<Requirement>#<Scenario>]]`. Verify: `tg trace book-plan --gaps` reports nothing

## 2. Outline and draft

- [x] 2.1 Give both stages the plan and the outlines of neighbors, or the titles and promises without an approved plan. Verify: tests that read the inputs of the stand-in agent, and that no text of another chapter is among them
- [x] 2.2 Return outlines as sections with data, check their sources, and rewrite `agents/book-outline.md` for it. Verify: tests for a section without material and an unknown note; the instruction baseline changes for the roles outline and draft only
- [x] 2.3 Write a second outline beside the first, and add `--about` and `--take`. Verify: tests that an edited outline and its approval stay, and that a taken proposal needs a new approval
- [x] 2.4 Add `book draft --section` and extend `agents/book-draft.md`. Verify: tests for a section between two written ones, a section with text, an unknown heading and an older outline that is a plain list
- [x] 2.5 Update the skills `book-outline` and `book-draft` and their part of `docs/workflows.md`. Verify: each command shown runs as written
- [x] 2.6 Annotate the four requirements added to `agent-stages` with `@tg: implements::` and the test of each scenario with `@tg: verifies::`. Verify: `tg trace agent-stages --gaps` reports nothing

## 3. The proposal

- [x] 3.1 Read a form from the book, the config folder or the tool, with `--form`, and fill the placeholders. Write the general form in our own words. Verify: tests for the order of the three places, an unknown placeholder, a form without headings and an empty bio
- [x] 3.2 Add `agents/book-proposal.md`, register the role, and add `book proposal` and `--section`. Verify: tests with the stand-in agent for a missing competing title, a source that was not given, an edited proposal and one section
- [x] 3.3 Record the origin in the front matter. Verify: a test that it stays after edits and that no chapter changes its origin
- [x] 3.4 Add `book proposal --check`. Verify: tests for an open question, a missing section, and a plan that changed later
- [x] 3.5 Add `--build`, `--pdf` and `--samples` through the delivery adapter. Verify: tests for an open question, a sample in draft, and a Word file whose text holds no front matter and no graph line
- [x] 3.6 Add the skill `skills/book-proposal/SKILL.md` and `docs/proposal.md`, with how to write a private form. Verify: each command shown runs as written, and the site builds with the new page
- [x] 3.7 Annotate the code of each requirement of `book-proposal` with `@tg: implements::` and the test of each scenario with `@tg: verifies::`. Verify: `tg trace book-proposal --gaps` reports nothing

## 4. Trial on a real book

- [ ] 4.1 On a copy of a book with notes, run a plan, one revision, the approval and `--apply`. Verify: the author would keep most of the chapters; otherwise change the prompt and repeat
- [ ] 4.2 Outline one chapter with the old and the new prompt and draft one section. Verify: the author prefers the new outline, and no experience, number or source is invented
- [ ] 4.3 Write a proposal with the general form and with one private form. Verify: the author finds no claim without a note, and the private form is not in this repository

## 5. Record and final checks

- [x] 5.1 Record the decisions of the design in `tg.md/decisions.md` as typed sections with `motivated_by`, and add `constrains::` edges with `{strength: must}` from the three constraints to the requirements the design names. Verify: `tg ontology check` passes
- [x] 5.2 Write `tg.md/book-plan.md` and `tg.md/book-proposal.md` with `openspec:` in the front matter, update `tg.md/agent-stages.md`, and list the new files in `tg.md/tg.md`. Verify: `tg check` passes
- [x] 5.3 Run all tests, lint, `tg check`, `tg ontology check` and `tg trace --gaps` for the three capabilities. Verify: all report nothing
