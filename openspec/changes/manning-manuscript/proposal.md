# Proposal

## Why

The author's Manning book has nine chapters, four appendices and several review rounds, all tracked by hand and by separate scripts. The tool cannot open it: it reads chapters only in Markua and starts every book empty. The checks, agent reviews, triage and history would help this book now, before the tool can also exchange files with its editors.

## What Changes

- Read AsciiDoc chapters in every check, review and edit. The tool's own data stays in a note beside each chapter and never enters the chapter file.
- Add the publisher `manning` in a first form: AsciiDoc chapters, an editorial review by a person, and a book that is complete when every chapter is final. It has no shops, prices, covers or page layout.
- Add `book adopt`, which takes over an existing manuscript with the stages the author confirms, without changing a file that exists.

Depends on the changes `book-flows` and `private-packs`: the definition of the publisher lives in a private pack, and this change adds the format it needs. The change `manning-rounds` follows.

Out of scope: building chapter PDFs, rounds with editors, structure rules, and the stages after complete, all of which `manning-rounds` adds; converting between Markua and AsciiDoc; running or syncing listings in AsciiDoc; new books from a Manning template.

## Capabilities

### New Capabilities

- `asciidoc-chapters`: Reads, checks and edits AsciiDoc chapters and keeps the tool's data out of them.
- `book-adoption`: Takes over a manuscript that was started without the tool.
- `manning-publisher`: Describes how Manning takes a book: the format, the stages and who reviews.

### Modified Capabilities

None. The new publisher and format use what `book-flows` makes open.

## Impact

- **Code**: an AsciiDoc adapter in `src/formats/`; what the publisher of the private Manning pack waits for (change `private-packs`), with `manning` still a test fixture here; `src/project.ts` and `src/history.ts` for chapters with a note; new `src/adopt.ts`.
- **Dependencies**: none at run time. Asciidoctor is used in tests only. No new npm package.
- **Data**: one note for each chapter in `notes/chapters/`.
- **Docs touched**: `[[decisions#Books are written in Markua]]`, `[[book-graph#One cleaning step for every format]]`, `[[roadmap]]`, `docs/workflows.md`.
- **Binding decisions and constraints**: `[[constraints#Publisher guidance is not redistributed]]`, `[[constraints#Agents write nothing themselves]]`, `[[decisions#Reviews belong to a version of the text]]`, `[[decisions#Edit authority depends on the change]]`.

Requirements added:

- `[[openspec:asciidoc-chapters#AsciiDoc is read as text and code]]`
- `[[openspec:asciidoc-chapters#Tool data beside the chapter]]`
- `[[openspec:asciidoc-chapters#Editor anchors survive]]`
- `[[openspec:asciidoc-chapters#Version of an AsciiDoc chapter]]`
- `[[openspec:asciidoc-chapters#AsciiDoc problems]]`
- `[[openspec:book-adoption#Adopt a manuscript]]`
- `[[openspec:book-adoption#Files that are in the way]]`
- `[[openspec:book-adoption#Reading order from file names]]`
- `[[openspec:book-adoption#Stages the author confirms]]`
- `[[openspec:book-adoption#Shared or private]]`
- `[[openspec:book-adoption#Earlier reviews]]`
- `[[openspec:book-adoption#Chapter file moved]]`
- `[[openspec:manning-publisher#Manning flow]]`
- `[[openspec:manning-publisher#Commands in a Manning book]]`
- `[[openspec:manning-publisher#Later conditions start at the next gate]]`
