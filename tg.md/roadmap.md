---
type: Change
status: proposed
---
# Roadmap

The order of releases and the ideas that wait. The first six, book planning, critical readers, the author interview and private packs are shipped, two are proposed, and the others wait for their start condition.

## Foundation release

Creates, checks, tracks and builds a book, with gates, reviews by people, a setup wizard and a release record. Shipped in 0.1.0 and archived in `openspec/changes/archive/`.

It has two milestones: a book that builds, then gates, setup and releases. See [[decisions#Foundation ships first]].

## Editing release

Adds agent reviews, triage, the wording gate, outside editors and work that runs without the author. Shipped and archived in `openspec/changes/archive/`.

Order inside the release: technical, beta and copy roles; outside editors through Eddie Doc; `book next` with exit codes, lock and limits; then the other roles, the loop and lessons.

## Figures and covers release

Adds figures from one editable source, covers for every shop and their setup questions. Shipped and archived in `openspec/changes/archive/`.

## Publishing release

Adds the Leanpub kit, the KDP package, editions and the shop questions of the setup. Shipped and archived in `openspec/changes/archive/`.

## Hybrid models release

Lets each agent role run on Claude or on a local Ollama model, with Claude as the default. Shipped in 0.2.0 and archived in `openspec/changes/archive/`.

It rests on [[decisions#A role can run on a local model]].

## Book flows release

Gives each book a type and a publisher as two separate choices, with technical and self-published as defaults that keep today's behavior. Shipped in 0.3.0 from `openspec/changes/book-flows/`.

The type decides stages, reviews, chapter gates and instructions; the publisher decides format, outputs, rounds, book stages and shop questions, and knows chapters only by the milestones drafted, readable and final. Every type shares idea, outline, draft and final and chooses the stages between. Five definitions are written before the interface is fixed, and formats and files for editors move behind adapters. See [[book-flows]], [[role-instructions]] and [[decisions#Book type and publisher are two choices]].

## Private packs release

Adds `book pack`, which installs private rules of a publisher from a folder or Git repository. Shipped in 0.6.0 from `openspec/changes/private-packs/`.

See [[private-packs]] and [[decisions#Rules of a publisher come in a pack]]. The Manning rules live in a private pack; the two Manning releases add what its publisher waits for.

## Manning manuscript release

Opens the author's real Manning book in the tool, with AsciiDoc chapters that stay free of tool data. Not numbered yet, proposed in `openspec/changes/manning-manuscript/`, not built yet.

It comes after the book flows release. `book adopt` is tried on a copy first. Files for editors are still made outside the tool.

## Manning rounds release

Takes a Manning book through rounds with several people until it is published. Not numbered yet, proposed in `openspec/changes/manning-rounds/`, not built yet.

The development editor reads the first draft, the closing round answers every mark, the whole manuscript is read before acceptance, and copyedits and proofs leave chapters final. Its book stage accepted has to be in the `techbook` ontology of Typed Graph first, see [[decisions#The graph and its ontology come from Typed Graph]].

## Book planning release

Plans the chapters of a book before they are written, gives outlines and drafts the plan, and writes a proposal for a publisher. Shipped in 0.4.0 from `openspec/changes/book-planning/`; the trial on a real book is open.

A plan is optional and no gate asks for it. Forms of publishers stay private files of the author, see [[constraints#Publisher guidance is not redistributed]].

## Critical readers release

Adds a fact checker for chapters and an acquisitions editor for the plan and the proposal. Shipped in 0.4.0 from `openspec/changes/critical-readers/`; the review of a real proposal is open.

It builds on the book planning release. See [[decisions#Facts are compared, not looked up]] and [[decisions#The acquisitions editor reads only the offer]].

## Author interview release

Adds `book interview`, which asks the author about the book, its reader and the style, and a guide to both files. Shipped in 0.5.0 from `openspec/changes/author-interview/`.

See [[author-interview]] and [[decisions#The author is interviewed, not surveyed]].

## More book types

Nonfiction and then fiction, each as a new book type. Notes only: each starts when the author has a real book of that kind to try it on.

- **Nonfiction:** close to technical. The fact check, already an extra review, takes the place of the technical review, and claims need sources.
- **Fiction:** characters, world rules, timeline and plot threads as notes; a story edit and a continuity review of the full draft. Its main gates belong to the whole book, which the Manning rounds release tries first.
- **Packt:** a third publisher, with Word files and tracked changes as the format of the round.

## Book factory

An optional Archon workflow pack that moves chapters forward on its own and stops when the author or an editor is needed. It will be the change `bookkit-factory`.

It rests on [[decisions#Outside runners sit on top of the tool]].

**Start when** the pilot book has taken three chapters from draft to final with the editing release, and `book next --json` did not change its format during the last of them.

**Try first**, with the pinned Archon version of that day and a throwaway book:

- A pause, a `book approve` in a terminal and a gate check after it.
- A run in the live checkout, one chapter at a time, with `worktree` switched off.
- A pause of several days for an outside editor, with a restart of the machine in between.

**Tried on 2026-12-27** with Archon 0.20.2, a throwaway book and a stand-in for the agent. Pause, decision in a terminal and check afterwards work, and a false answer does not move the book. A paused run holds the live checkout, so a second chapter waits unless the workflow sets `mutates_checkout: false`. Archon 0.20 replaced approval gates with attention waits. The pause of several days is still untried.

The research in `research/book-factory.md` proposes a command of our own, `book work`, before any Archon pack. Not decided yet.

**Capabilities to specify:**

- `factory-pack`: workflows for a chapter, a nightly review and a build of all formats, each calling only `book` commands.
- `factory-attention`: turns steps of the author and of editors into Archon questions, and checks the result in the tool instead of trusting the answer.
- `factory-queue`: takes steps from `book next`, one writer per book, several books side by side.
- Setup: a question for the factory, the pinned version, and Archon's usage data switched off by default.

**Not planned:** drafting chapters without the author, approving or publishing from Archon, and reaching a gate without a review.

**Open questions:** whether chapters of one book should ever run in parallel, whether a phone is a good place for triage, and whether a simple scheduled script is already enough.

## Later ideas

Ideas without a change. Each needs a real case from a book before it is specified.

- **Several books in one view:** `book next` across books, when two books are in work at the same time.
- **One marked file for the whole book:** split by chapter on receipt, when an editor asks for one file. Manning's page proofs may be the first case.
- **Other languages:** a translated edition linked to its original, when a translation is planned.
- **Printed index:** open in the foundation design until the pilot decides.
