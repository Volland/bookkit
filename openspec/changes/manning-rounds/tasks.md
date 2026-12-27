# Tasks

Starts after the change `manning-manuscript` is archived. Task 3.1 also waits for a Typed Graph release with the book stage accepted; ask for it early.

## 1. Files

- [ ] 1.1 Add `publisher_build` and `book build <chapter>`, started without a shell, with the confirmation of a new command. Verify: tests with a stand-in script for success, an error, an old PDF, a path with spaces and an unconfirmed command
- [ ] 1.2 Add the delivery adapter: send, receive and reply with the build of the author and AsciiDoc text. Verify: tests with a marked PDF and a Word file, and a second round
- [ ] 1.3 Annotate "Chapter PDF from the author's build" and "Files of a round" with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace manning-rounds --gaps` no longer lists them

## 2. Rounds of a chapter

- [ ] 2.1 Keep rounds by person and role, take the roles from the flow, and show open rounds in `book status`. Verify: tests for two people at once and for a round of another role
- [ ] 2.2 Add the development review to the milestone readable, before the technical review in `book next`. Verify: tests for a new draft, an open minor mark, a technical review that came first, and a chapter adopted in beta
- [ ] 2.3 Add the condition `round-closed`. Verify: tests for a minor mark, a missing reply, a round without marks, a file received without sending, and a chapter that was never sent
- [ ] 2.4 Add the condition `chapter-structure` with limits from `chapter_structure`. Verify: tests for text after the summary list, seven opening points with both limits, another opening heading, and an appendix
- [ ] 2.5 Annotate "Rounds by role", "Early round with the development editor", "Round is closed", "Chapter structure" and "Structure limits in the config" with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace manning-rounds --gaps` no longer lists them

## 3. The book

- [ ] 3.1 Pin the Typed Graph release whose `techbook` has the book stage accepted and vendor its files into `template/Types/` unchanged. Add the stages accepted, production and published to the publisher, register copyedit and proof with their closest schema stage, and add the questions for build and editors to the setup. Verify: the test that compares `template/Types/` with the gallery and the one that compares stages with the schema pass, and a complete book of 0.4.0 stays complete after the upgrade
- [ ] 3.2 Ask for the review of the whole manuscript and add `--accepted-by`. Verify: tests without a review, with a stale one, with one by the author, and with and without a name
- [ ] 3.3 Add the rounds copyedit and proof and `book correct --round`. Verify: tests with forty tracked changes, a mark without an answer, and a file the tool never sent
- [ ] 3.4 Record handover and publication. Verify: tests with an open proof mark and without a terminal
- [ ] 3.5 Annotate "Whole manuscript is read", "Accepted by the editor", "Production at Manning", "Changes in production" and the two changed requirements of `manning-publisher` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace manning-rounds --gaps` and `tg trace manning-publisher --gaps` report nothing

## 4. Trial on the real book

- [ ] 4.1 On a copy, build one chapter and take one round with a marked PDF from an earlier review to its reply. Verify: only accepted changes are in the chapter, and all anchors are there
- [ ] 4.2 Run the structure check on every chapter of the copy. Verify: the author agrees with each problem, or a limit in the config is changed
- [ ] 4.3 Upgrade the real book, with the author at the terminal, and send one chapter. Verify: `git status` of the manuscript shows no change

## 5. Documentation and release

- [ ] 5.1 Record the decisions in `tg.md/decisions.md` as typed sections with `motivated_by` and `amends:: [[decisions#Eddie Doc reads marked files]]`, and add `constrains::` edges with `{strength: must}` to the two constraints of the design. Verify: `tg ontology check` passes
- [ ] 5.2 Write `tg.md/manning-rounds.md` with `openspec:` in the front matter, update `tg.md/manning-publisher.md`, and list the new file in `tg.md/tg.md`. Verify: `tg check` passes
- [ ] 5.3 Describe a Manning book from the first round to publication in `docs/workflows.md`. Verify: each command shown runs as written
- [ ] 5.4 Run all tests, lint, `tg check`, `tg ontology check` and `tg trace --gaps` for both capabilities. Verify: all report nothing
