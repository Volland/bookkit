# Design

## Context

See proposal.md for the motivation. After `manning-manuscript` the author's Manning book is in the tool, with AsciiDoc chapters and a flow that ends at complete. Files for editors are still made and answered outside.

Observed on 2026-12-26 in the author's Manning repository:

- Chapters are `CH05_<name>_<title>.adoc` in `manuscript/`, the ones in work in a subfolder. They start with document attributes, and carry 426 comment lines, most of them Eddie Doc anchors.
- `misc/build-pdf.sh <chapter>` makes the PDF with Asciidoctor PDF, Manning's theme and licensed fonts. Its output is `build/<file name>.pdf`.
- Eddie Doc 1.5.0 is installed and maps marked PDF and Word files onto AsciiDoc.
- The repository's remote is Manning's own Git server. Review reports and prompts are already committed there.

`book-flows` made delivery an adapter. The present one uses Pandoc, whose installed version has no AsciiDoc reader (`src/external/exchange.ts`).

The author's answers of 2026-12-26: the development editor first reads a chapter at the first draft; several people at Manning send marks; the tool should follow the book to its publication.

External rules:

- **Publisher guidance is not redistributed** (`[[constraints#Publisher guidance is not redistributed]]`) binds `[[openspec:manning-rounds#Chapter PDF from the author's build]]` and `[[openspec:manning-rounds#Chapter structure]]`: theme, fonts, guides and prompts made from them stay with the author.
- **A Manning manuscript is a shared repository** (`[[constraints#A Manning manuscript is a shared repository]]`, recorded by `manning-manuscript`) binds `[[openspec:manning-rounds#Rounds by role]]`: records of rounds and reasons are private files.

## Goals / Non-Goals

**Goals:** every mark of every person at Manning gets an answer; structural notes come before the text is polished; the book is followed until it is published.

**Non-Goals:** replacing Eddie Doc or the author's own scripts, sending anything, and splitting one marked file of the whole book.

## Decisions

### The development editor reads first

A round with the role development holds the gate from alpha to beta, before the technical review. Structure is cheapest to change there. It waits for blocker and major marks; minor ones may wait for the closing round, because the text will still change.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`: an override with a reason still lets a chapter go on.

Rejected: the editor only at the end, as the first draft of this change had it, where one structural note undoes two reviews. Every mark answered before beta, which polishes text that is still moving. A suggestion without a gate, which is easy to skip.

### A round belongs to a person and a role

Development editor, technical editor and copyeditor have different questions and may be different people. A gate names the role it waits for. A round of another role is shown and does not hold the gate.

- motivated_by: `[[decisions#A workflow chooses reviewers, not gates]]`

Rejected: one "editor" for all marks, where the last round of one person would hide the open round of another.

### The closing round closes on every mark

For a self-published book only blockers and major findings hold a gate. A publisher's editor expects an answer to each mark, so the gate to final has the condition `round-closed`. A chapter that was never sent and has no marked file fails it.

- motivated_by: `[[decisions#Reviews belong to a version of the text]]`

### The author's build makes the PDF

The config holds `publisher_build.command` and `publisher_build.output` with the placeholders `{chapter}` and `{name}`. The command is split into words and started without a shell, so a file name with spaces or quotes stays one argument. A config can arrive with a repository, so the author confirms the command once and again after each change; the confirmation is stored in the history.

- motivated_by: `[[decisions#Engine in the tool, version pinned per book]]`, which keeps the engine in the tool for layouts the author owns. This layout belongs to the publisher.

Rejected: shipping a Manning-like theme, which the tool may not distribute and which would differ from what editors expect.

### Anchors are kept, not added

The tool keeps every anchor and gives Eddie Doc a copy of the text that was sent, as it does today. It adds none: a finding holds the quote and the version it was read in. The author can go on using Eddie Doc directly in the same chapter.

- amends: `[[decisions#Eddie Doc reads marked files]]`: anchors were off because they would print in Markua. In AsciiDoc they are comments, so existing ones stay in the copy.

Rejected: letting Eddie Doc write anchors into the chapter on each round. It would help after heavy rewriting, but would make two programs write the manuscript.

### Structure rules are defaults in the config

The check is code; numbers and headings are values under `chapter_structure` with defaults. Series and editors differ, and a new release for one number would be out of proportion.

- motivated_by: `[[decisions#Style guides and audiences are configuration]]`

Rejected: fixed values in the tool. A private file for the values, which adds a place to look for facts that every printed Manning book shows.

### The whole manuscript is read before acceptance

Nine chapters can each be final and still repeat or contradict each other. The gate to accepted needs a current continuity review by an agent or by a person other than the author.

- motivated_by: `[[decisions#Reviews belong to a version of the text]]`

Rejected: a person only, which can hold up the book when nobody has time to read it all.

### Production keeps chapters final

After acceptance come copyedits and page proofs, often with many small changes. The chapters stay final; the changes of one round are accepted together with `book correct --round`. Reopening each chapter would ask for reviews of text the publisher is already setting.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: stopping at accepted, which loses the marks of the last two rounds.

## Risks / Trade-offs

- [Structure rules differ between editors] → Three rules block, the rest warn, all values are in the config, and a recorded override passes any gate.
- [An early round goes stale as soon as the author fixes its marks] → As today, applied changes keep it current; after a rewrite the author confirms it with a reason or sends the chapter again.
- [Page proofs come as one PDF of the whole book] → A file is received for one chapter at a time, and marks of other chapters stay unplaced. Splitting is a later idea on the roadmap; the trial shows whether it is needed first.
- [Eddie Doc places marks worse in long chapters] → Marks without a sure place stay open as unplaced, as today.
- [Manning's production works on its own copy] → The author enters accepted changes in the manuscript; the tool compares nothing with Manning's files.

## Migration Plan

After `manning-manuscript`. Books with the publisher `manning` keep their stages and passed gates; a complete book goes on to accepted. A chapter that is beta or later when the book is upgraded or adopted is not asked for an early round. Self-published books are not touched.

## Open Questions

- Does Manning's copyeditor return Word files with tracked changes of the AsciiDoc text, or a file of its own? Ask the editor before task 3.3; it decides how well marks can be placed.
- Should an estimate of AI wording, which the author runs as a prompt today, become a role with a number as its answer? It needs a form of answer the tool does not have. Decide after the first chapter went through the gate.
