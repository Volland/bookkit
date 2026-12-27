# Proposal

## Why

With `manning-manuscript` the author's Manning book is checked and reviewed in the tool, but its editors work outside it. Several people at Manning mark chapter PDFs, each mark needs an answer, and copyedits and proofs follow after acceptance. The tool does this work for one outside editor of a self-published book only.

## What Changes

- Make chapter PDFs with the build command the author already has for Manning's theme.
- Keep rounds by person and role: development, technical, beta and editorial, then copyedit and proof.
- Let the development editor read first: a chapter leaves alpha only when the blocker and major marks of that round are settled.
- Close a chapter only when every mark is answered and the reply is written.
- Check the structure Manning asks of a chapter, with limits the author can change in the config.
- Ask for a review of the whole manuscript before the editor accepts the book.
- Follow the book after acceptance, through production to publication, without reopening its chapters.

Depends on the changes `book-flows`, `private-packs` and `manning-manuscript`.

Out of scope: uploading, pushing or sending anything; Manning's early access and its sales; splitting one marked file of the whole book by chapter; comparing with Manning's own copy; an estimated share of AI wording as a gate; and Packt's Word files.

## Capabilities

### New Capabilities

- `manning-rounds`: Takes chapters and the book through rounds with the people at Manning until the book is published.

### Modified Capabilities

- `manning-publisher`: The book goes on from complete to accepted, production and published; a person does the development review; chapters can be built and sent.

## Impact

- **Code**: the definition of `manning` stays in the private Manning pack; new general conditions for closed rounds, chapter structure and the whole manuscript; a delivery adapter with the author's build; `src/external/exchange.ts` for roles and AsciiDoc text; `src/stages.ts` for acceptance, production and `book correct --round`.
- **Dependencies**: a Typed Graph release whose `techbook` has the book stage accepted. Asciidoctor PDF through the author's own command, and Eddie Doc 1.5 or later, both only for Manning books. No new npm package.
- **Data**: `publisher_build`, `chapter_structure` and `reviewers.development` in the config; the confirmed build command in the history.
- **Schema**: the book stage accepted, added to the `techbook` ontology of Typed Graph and taken over with its next pinned release; `template/Types/` is never edited here (`[[decisions#The graph and its ontology come from Typed Graph]]`). Production and published are there already. The reviews copyedit and proof need no new value: each keeps its name in `role` and registers the closest stage the ontology has.
- **Docs touched**: `[[external-review#Eddie Doc stays behind one adapter]]`, `[[decisions#Eddie Doc reads marked files]]`, `[[roadmap]]`, `docs/workflows.md`.
- **Binding decisions and constraints**: `[[constraints#Publisher guidance is not redistributed]]`, `[[decisions#Reviews belong to a version of the text]]`, `[[decisions#Two tracks with recorded overrides]]`, `[[decisions#A workflow chooses reviewers, not gates]]`, `[[decisions#The graph and its ontology come from Typed Graph]]`.

Requirements added:

- `[[openspec:manning-rounds#Chapter PDF from the author's build]]`
- `[[openspec:manning-rounds#Rounds by role]]`
- `[[openspec:manning-rounds#Files of a round]]`
- `[[openspec:manning-rounds#Early round with the development editor]]`
- `[[openspec:manning-rounds#Round is closed]]`
- `[[openspec:manning-rounds#Chapter structure]]`
- `[[openspec:manning-rounds#Structure limits in the config]]`
- `[[openspec:manning-rounds#Whole manuscript is read]]`
- `[[openspec:manning-rounds#Accepted by the editor]]`
- `[[openspec:manning-rounds#Production at Manning]]`
- `[[openspec:manning-rounds#Changes in production]]`

Requirements modified:

- `[[openspec:manning-publisher#Manning flow]]`
- `[[openspec:manning-publisher#Commands in a Manning book]]`
