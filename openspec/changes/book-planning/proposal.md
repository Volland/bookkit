# Proposal

## Why

The tool helps with one chapter at a time. The author decides alone which chapters the book has and in which order, the outline agent does not know the other chapters, and nothing helps to write the proposal a publisher asks for. Mistakes in structure are cheapest to fix before the first draft, and that is where the tool is weakest.

## What Changes

- Add `book plan`: an agent proposes parts and chapters from the promise, the audience and the notes, each chapter with a promise, what it builds on and what it introduces. The author changes the plan, asks for revisions and approves it. The tool then creates the chapters.
- Check a plan in code: missing promises, a chapter that builds on a later one, a concept introduced twice.
- Give the outline and draft agents the approved plan and the outlines of neighboring chapters, so a chapter neither repeats nor skips what others hold.
- Ask for outlines with a purpose, points and material in each section. Revise an outline on request without losing the present one.
- Draft one section at a time, besides the whole empty chapter.
- Add `book proposal`: a book proposal after a form, filled from the plan, the profile and the notes, with questions where only the author knows the answer, and made into Word or PDF files with sample chapters.

Every part is optional. A book without a plan passes the same gates as today.

One behavior changes: a second `book outline` for a chapter that has an outline writes the new one beside it. Today it is added to the end of the first.

Out of scope: a gate that needs a plan, market research on the web, a publisher's own form shipped with the tool, sending a proposal, and plans for nonfiction or fiction.

## Capabilities

### New Capabilities

- `book-plan`: Plans the parts and chapters of a book, checks the plan and creates the chapters from it.
- `book-proposal`: Writes, checks and builds the proposal that offers a book to a publisher.

### Modified Capabilities

- `agent-stages`: Outline and draft help know the plan of the book, outlines have a set content and can be revised, and a draft can be made section by section.

## Impact

- **Code**: new `src/plan.ts` and `src/proposal.ts`; `src/drafting.ts` for the inputs, the revision and the sections; `src/stages.ts` for `book approve --plan`; `src/next.ts` and `src/check.ts` for steps and warnings; `src/agents/models.ts` for two roles; `src/commands.ts`.
- **Agents and skills**: new `agents/book-plan.md` and `agents/book-proposal.md`; a longer `agents/book-outline.md` and `agents/book-draft.md`; new skills `book-plan` and `book-proposal`. Both new roles take instruction layers and a model like the others.
- **Data**: `notes/outlines/book-plan.md`, a folder `proposal/`, and files in `dist/proposal/`.
- **Schema**: none. The plan is an `Outline` note that `plans` the book.
- **Dependencies**: none. Files are made with the delivery adapter of the publisher.
- **Docs touched**: `[[agent-stages#Drafting never invents]]`, `[[decisions]]`, `[[constraints]]`, `[[roadmap]]`, `docs/workflows.md`.
- **Binding decisions and constraints**: `[[constraints#Agents write nothing themselves]]`, `[[constraints#Publisher guidance is not redistributed]]`, `[[decisions#A stage answers with data]]`, `[[decisions#Role instructions have layers]]`, `[[decisions#Origin of text is recorded]]`, `[[decisions#The graph and its ontology come from Typed Graph]]`, `[[decisions#A workflow chooses reviewers, not gates]]`.
- **Other changes**: builds on `book-flows`, shipped in 0.3.0. Independent of `manning-manuscript` and `manning-rounds`.

Requirements added:

- `[[openspec:book-plan#Propose a plan]]`
- `[[openspec:book-plan#Content of a plan]]`
- `[[openspec:book-plan#Material of a plan]]`
- `[[openspec:book-plan#Plan of a book with chapters]]`
- `[[openspec:book-plan#Revise a plan]]`
- `[[openspec:book-plan#Plan problems]]`
- `[[openspec:book-plan#Approve a plan]]`
- `[[openspec:book-plan#Chapters from the plan]]`
- `[[openspec:book-plan#Order from the plan]]`
- `[[openspec:book-plan#Book and plan drift apart]]`
- `[[openspec:book-plan#Plan in the next steps]]`
- `[[openspec:book-proposal#Proposal after a form]]`
- `[[openspec:book-proposal#Facts filled by the tool]]`
- `[[openspec:book-proposal#Claims need a source]]`
- `[[openspec:book-proposal#Proposal runs again]]`
- `[[openspec:book-proposal#Proposal check]]`
- `[[openspec:book-proposal#Proposal files]]`
- `[[openspec:book-proposal#Sample chapters]]`
- `[[openspec:book-proposal#Origin of a proposal]]`
- `[[openspec:agent-stages#Drafting help knows the book]]`
- `[[openspec:agent-stages#Content of an outline]]`
- `[[openspec:agent-stages#Outline runs again]]`
- `[[openspec:agent-stages#Draft one section]]`
