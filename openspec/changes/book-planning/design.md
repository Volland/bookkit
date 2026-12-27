# Design

## Context

See proposal.md for the motivation. Observed in the code of 0.3.0:

- `src/drafting.ts` gives the outline agent the book's promise, the chapter's promise, the first audience, linked notes and lessons. It gives nothing about other chapters.
- The same file adds a second outline to the end of the first, and refuses a draft when the chapter has more than 30 words.
- `add` in `src/book.ts` creates a chapter in idea with an empty promise and an outline note. The gate to outline asks for the promise.
- The `Outline` template of the ontology describes "the book structure at this version", so an outline of the whole book needs no new type.
- `src/publish/files.ts` already keeps a file the author edited and writes the new version beside it as `.proposal.md`.
- `src/external/delivery.ts` makes Word and PDF files from Markdown.
- Each role in `agents/` is known by the list in `src/agents/models.ts` and gets its layers from `src/agents/roles.ts`.

External rules:

- **Publisher guidance is not redistributed** (`[[constraints#Publisher guidance is not redistributed]]`) binds `[[openspec:book-proposal#Proposal after a form]]`: the form a publisher hands out stays a private file of the author.
- **AI-generated text is declared to KDP** (`[[constraints#AI-generated text is declared to KDP]]`) binds `[[openspec:agent-stages#Draft one section]]`: one generated section makes the chapter AI-generated.
- **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) binds `[[openspec:book-plan#Propose a plan]]`, `[[openspec:book-plan#Chapters from the plan]]` and `[[openspec:book-proposal#Claims need a source]]`.

## Goals / Non-Goals

**Goals:** the structure is settled before drafting; each chapter is written with the others in view; the proposal says the same as the plan.

**Non-Goals:** a planning tool with dates and tasks, a judgment whether the book will sell, and a second place for the reading order.

## Decisions

### The plan is one note the author edits

The plan is `notes/outlines/book-plan.md`, an `Outline` with `plans:: [[manuscript/book]]`. The agent answers with data and the tool writes this form, which it also reads back:

```markdown
## part1: Foundations

### ch01: Why queues fail

- promise: The reader can name the three ways a queue loses work.
- builds on:
- introduces: at-least-once delivery, dead letter
- words: 5000

Opens the book because every later chapter repairs one of these failures.
```

Names of chapters are plain text, because a link to a chapter that does not exist fails the graph check. `--apply` turns "builds on" into `builds_on` links in the new chapters. A concept becomes an `introduces` link only where an idea note of that name exists.

- motivated_by: `[[decisions#A stage answers with data]]`
- motivated_by: `[[decisions#The graph and its ontology come from Typed Graph]]`

Rejected: a YAML file, which is precise but unpleasant to think in. Empty chapter files as the plan, which fills the book with chapters that may never exist. A new `BookPlan` type, which needs a Typed Graph release and adds nothing over `Outline`.

### A plan is never a gate

A plan helps, but a book can be written without one, and books in work have none. `book next` suggests it, `book check` warns about differences, and no gate reads it.

- motivated_by: `[[decisions#A workflow chooses reviewers, not gates]]`: gates stay the same for every way of working.

Rejected: a condition on the first outline gate. It would stop every existing book at its next chapter.

### Book.txt stays the reading order

Applying a plan adds what is missing. It moves chapters only with `--order`, and never deletes or renames. An old plan would otherwise undo an order the author has since changed by hand.

- motivated_by: `[[decisions#The graph and its ontology come from Typed Graph]]`: the order in the graph is derived from `Book.txt`, so a second source would drift.

Rejected: keeping plan and book in step in both directions. Each edit would need a rule for which side wins.

### Structure is checked in code and revised on request

Order, promises and repeated concepts are checked by code, at no cost and with the same result each time. For judgment the author asks for a revision with `--about`. After the drafts, the development and continuity reviews exist already.

- motivated_by: `[[decisions#Edit authority depends on the change]]`: structure is never changed by itself, so a proposal lies beside the plan.

Rejected: a review role for the plan. Findings are tied to quotes in chapters, and triage of a one-page plan is slower than editing it.

### Neighbors are given as outlines, not as text

The agent receives the plan and the outlines of the chapters this one builds on, the one before and the one after. That is enough to avoid repetition and costs little.

- motivated_by: `[[decisions#A stage answers with data]]`: each role gets the files it needs and no more.

Rejected: the full text of earlier chapters, whose cost grows with every chapter and which the continuity review reads anyway. All outlines, which hide the important ones in a long book.

### Outline answers have a form

The outline agent returns sections as data: heading, purpose, points, sources, question. The tool can then check that each source exists and that a section without one asks a question, and it can find the sections for `--section`. It writes headings with the points below, so an outline written by hand in the same way works too. An older outline that is a plain list still works for a whole draft. For `--section` its first-level items are the sections.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

Rejected: free Markdown as today, where these rules are only a wish in the prompt.

### The form of a proposal is a file

Publishers ask different questions and change them. A form is Markdown with headings and questions, found in the book, then in the author's config folder as `proposals/<name>.md`, chosen with `--form <name>`, and last in the tool. The proposal remembers a form chosen by name; `proposals/form.md` is used when none was chosen. The general form is written in our own words.

- motivated_by: `[[decisions#Personal first, publishable later]]`
- motivated_by: `[[decisions#Style guides and audiences are configuration]]`

Rejected: the sections as part of a publisher in `src/flows/`. A proposal comes before the publisher is settled, may go to several, and their forms may not be shipped.

### Facts come from the tool, claims from notes

Contents, promises, bio and state are filled in by code, so they cannot be wrong in the proposal and right in the plan. The agent writes only the prose between them and names its sources. The check of named sources is code. Whether a sentence is really backed by that source is left to the author, who is told which notes each section used.

- motivated_by: `[[decisions#Origin of text is recorded]]`

Rejected: web research for competing titles by the agent. Runs have no tools, and a wrong title or number in a proposal harms the author more than a gap. The author keeps such research as notes, which the proposal then uses.

## Risks / Trade-offs

- [An agent proposes a generic table of contents] → The role must give a reason for each place and use the notes; the trial on a real book decides whether the prompt is good enough.
- [A claim without a source gets through] → Named sources are checked in code and the author reads the proposal; the fixed part of the role forbids invented numbers, titles and facts.
- [Longer prompts change results that are good today] → The trial compares outlines of the same chapter before and after. The test that compares instructions with 0.2.0 gets a new baseline for the roles outline and draft only.
- [Drafting by section gives uneven text] → The agent reads the text already there; the clarity and copy reviews follow as for any draft.
- [A note cannot point at the book with a typed edge: the ontology has none for ordinary notes] → A plain `[[manuscript/book]]` link in a sentence counts, for a chapter as well.
- [Large collections of notes] → Only linked notes, ideas, claims and seeds are given, and `--dry-run` shows them before any cost.

## Migration Plan

Nothing to migrate. A book without a plan or a proposal behaves as before, and `book upgrade` installs the new roles and skills. An older version of the tool reads the plan as an ordinary outline note.

## Open Questions

- Which release takes this change: before the Manning changes, or after them? It depends on neither, so the order changes no task.
