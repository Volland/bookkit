# Design

## Context

See proposal.md for the motivation. The change `book-flows` makes format, book stages, gates and questions part of the publisher, and has `manning` as a test fixture. This change makes the publisher real in a first form and adds the second format.

Observed on 2026-12-26 in the author's Manning repository:

- Chapters are `CH05_<name>_<title>.adoc` in `manuscript/`, the ones in work in a subfolder. They start with document attributes, and carry 426 comment lines, most of them Eddie Doc anchors.
- `misc/build-pdf.sh <chapter>` makes the PDF with Asciidoctor PDF, Manning's theme and licensed fonts. Its output is `build/<file name>.pdf`.
- Eddie Doc 1.5.0 is installed and maps marked PDF and Word files onto AsciiDoc.
- The repository's remote is Manning's own Git server. Review reports and prompts are already committed there.
- In a trial with `tg` 0.45, a note of type `BookChapter` with an edge to a copy of chapter 5 passed `tg check`, and the query found both.

Fixed in the code today: `manuscript/<name>` with front matter in the chapter (`src/project.ts`).

External rules:

- **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) stays as it is.
- **Publisher guidance is not redistributed** (`[[constraints#Publisher guidance is not redistributed]]`) binds `[[openspec:manning-publisher#Manning flow]]`: guides and prompts made from them stay with the author.
- New: **A Manning manuscript is a shared repository.** Everything committed there can be read by the publisher. It binds `[[openspec:asciidoc-chapters#Tool data beside the chapter]]` and `[[openspec:book-adoption#Shared or private]]`.

## Goals / Non-Goals

**Goals:** the author's real Manning book is checked, reviewed and tracked by the tool; the chapter files change only where the author accepted a change.

**Non-Goals:** a complete AsciiDoc parser, and exchanging files with editors.

## Decisions

### The real book comes before the rounds

Adoption and AsciiDoc are released before the rounds with editors. The author can use checks, agent reviews and triage on the real book, and what is learned there shapes the rounds. Until then the author makes the PDF and answers the editor as today, and records the review with `book review --by`.

- motivated_by: `[[decisions#Foundation ships first]]`

Rejected: one release for everything, which would keep the real book waiting for its last part.

### AsciiDoc is the second format adapter

`book-flows` puts the reading of chapters behind one interface. This change adds the second implementation: it splits a chapter into blocks with line numbers and kinds, gives the reader's text and the fingerprint text, and replaces a passage within one block. Attributes and `include::` lines are resolved for the fingerprint and the reader's text, and stay as written in the file.

- motivated_by: `[[decisions#Reviews belong to a version of the text]]`
- amends: `[[decisions#Books are written in Markua]]`, which holds for the publisher `self`.

Rejected: converting to Markua and back, which would lose code annotations, cross-references and anchors. Asciidoctor's own parser as a dependency, which gives a document tree but not the exact source position of every inline passage that `book apply` needs; it is used in tests to compare what counts as a listing.

### A note stands for the chapter

Data of the tool lives in `notes/chapters/<id>.md` with type `BookChapter` and an edge to the `.adoc` file. History and reviews name the chapter by its id's note, so a moved file keeps them.

- motivated_by: `[[decisions#Two-layer graph with feedback memory]]`
- motivated_by the new constraint "A Manning manuscript is a shared repository".

Rejected: `// @tg:` comments in the chapter, which `tg` supports but the publisher would read. Stage in the history only, which queries cannot see.

### Adoption trusts the author and says so

The author names the stage of each chapter. The record says `adopted`, so nobody later takes it for a passed gate.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: reviews made up from old reports to satisfy gates, which would put false records into the history. Starting every chapter at idea, which would ask for work that was done. Forcing each gate, which would ask for about forty reasons.

### Adoption works around the author's files

A repository in use often has its own `CLAUDE.md`, `.gitignore` or `package.json`. The book works without the tool's version of these, so the adoption keeps them and shows the lines to add.

- motivated_by: `[[decisions#Edit authority depends on the change]]`: a file the author wrote is changed by the author.

Rejected: stopping at each such file, which would make most repositories impossible to adopt. Merging the lines in, which would change a file that may be shared with the publisher.

### Tool files are private by default

`book adopt` writes its files to `.git/info/exclude`. Triage notes and reasons for rejecting an editor's mark are written for the author. The price is that Git keeps no versions of them, and the plan says so.

- motivated_by the new constraint "A Manning manuscript is a shared repository".

Rejected: a second folder for the tool's data outside the repository. It separates more cleanly, but every path in the tool starts at one book folder.

## Risks / Trade-offs

- [The adapter misreads an AsciiDoc construct and changes the wrong text] → A change is written only when the passage is found once in one prose block and everything outside it stays the same; all chapters of the real book are read in a test run without writing.
- [Wording counts differ from the author's script] → Both are compared on every real chapter, and differences are listed.
- [Private files are lost with the computer] → The adoption and the guide name the files to back up.
- [Private files are committed after a fresh clone] → `book check` compares them with the exclude file and with what Git tracks.
- [Two releases show different Manning flows] → New stages and conditions start at the next gate, and a test upgrades a complete book.

## Migration Plan

After `book-flows`. Existing books are not touched. The Manning book is adopted first on a copy, then in place. Removing the added files returns the folder to its former state.

## Open Questions

None that hold up the tasks.
