# Tasks

Starts after the change `book-flows` is archived.

## 1. AsciiDoc

- [ ] 1.1 Write the AsciiDoc adapter for the format interface: blocks with kinds and lines, reader's text, fingerprint text. Verify: tests for listings, annotations, tables, comment blocks, attributes, included files, nested blocks and literal text; the listings agree with Asciidoctor on a sample
- [ ] 1.2 Use the adapter for word counts, wording, TODO markers, history and the input of agents. Verify: tests for equal wording counts in both formats, an added anchor, a changed annotation and a changed included file
- [ ] 1.3 Replace a passage inside one prose block and keep anchors. Verify: tests for two anchors, a change across an anchor, a quote found twice and undo
- [ ] 1.4 Keep tool data in `notes/chapters/<id>.md` and show the note as the chapter in the graph. Verify: `book advance` leaves the `.adoc` the same, byte for byte, and a query finds the chapter
- [ ] 1.5 Add the AsciiDoc problems to `book check`. Verify: one test each for a reference, a repeated anchor, an image, an included file outside the book, an attribute and an annotation
- [ ] 1.6 Annotate the five requirements of `asciidoc-chapters` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace asciidoc-chapters --gaps` reports nothing

## 2. Manning flow

- [ ] 2.1 Make the publisher of the private Manning pack one the author can choose, with its first stages, workflows, questions and command groups. Verify: the wizard asks for the publisher and then no shop question; an agent as editor is refused; each shop and file command is refused with its reason
- [ ] 2.2 Test the upgrade to a flow with more stages through a fixture. Verify: a complete book stays complete
- [ ] 2.3 Annotate the three requirements of `manning-publisher` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace manning-publisher --gaps` reports nothing

## 3. Adoption

- [ ] 3.1 Read chapters, order and ids from file names, and list Eddie Doc rounds with open marks. Verify: a test folder with parts, chapters, a subfolder and appendices
- [ ] 3.2 Show the plan, ask for stages, and write everything or nothing. Verify: tests for a decline, a config in the way, an own `CLAUDE.md` and `package.json`, and a failure halfway; a checksum of every earlier file is unchanged
- [ ] 3.3 Record adopted stages and mark them in `book status` and `book history`. Verify: tests for a chapter in editorial and one adopted as final
- [ ] 3.4 Ask whether files are shared, write the local exclude file, and check it later. Verify: `git status` in a test repository is clean by default, and a fresh clone with copied files gives the warning
- [ ] 3.5 Follow a moved chapter file in `book check` and `book sync`. Verify: stage, history and reviews stay
- [ ] 3.6 Annotate the seven requirements of `book-adoption` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace book-adoption --gaps` reports nothing

## 4. Trial on the real book

- [ ] 4.1 Read every chapter of a copy of the Manning book without writing. Verify: word and wording counts are compared with the author's script, and each difference is explained in `tg.md/asciidoc-chapters.md`
- [ ] 4.2 Adopt the copy, and take one chapter through an agent review, triage and `book apply`. Verify: only accepted changes are in the chapter, and all anchors are there
- [ ] 4.3 With the author, move the own rules of the assessment and clarity prompts into `prompts/` of the private Manning pack. Verify: `book prompt development` shows them, and nothing of them is in this repository
- [ ] 4.4 Adopt the book in place, with the author at the terminal. Verify: `git status` of the manuscript shows no change

## 5. Documentation and release

- [ ] 5.1 Record the decisions in `tg.md/decisions.md` as typed sections with `motivated_by` and `amends:: [[decisions#Books are written in Markua]]`, and the constraint "A Manning manuscript is a shared repository" in `tg.md/constraints.md` with `constrains::` edges and `{strength: must}`. Verify: `tg ontology check` passes
- [ ] 5.2 Write `tg.md/asciidoc-chapters.md`, `tg.md/manning-publisher.md` and `tg.md/book-adoption.md` with `openspec:` in the front matter, and list them in `tg.md/tg.md`. Verify: `tg check` passes
- [ ] 5.3 Describe the adoption of a Manning book in `docs/workflows.md`, with the files to back up. Verify: each command shown runs as written
- [ ] 5.4 Run all tests, lint, `tg check`, `tg ontology check` and `tg trace --gaps` for the three capabilities. Verify: all report nothing
