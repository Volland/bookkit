---
type: Change
status: proposed
---
# Roadmap

The order of releases and the ideas that wait. The first four are shipped, hybrid models is built but not released, and the others wait for their start condition.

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

Lets each agent role run on Claude or on a local Ollama model, with Claude as the default. Built in `openspec/changes/hybrid-models/`, for version 0.2.0.

It rests on [[decisions#A role can run on a local model]]. The question for the copy check is marked as new in 0.2.0, so the version has to be raised before publishing.

## Book factory

An optional Archon workflow pack that moves chapters forward on its own and stops when the author or an editor is needed. It will be the change `bookkit-factory`.

It rests on [[decisions#Outside runners sit on top of the tool]].

**Start when** the pilot book has taken three chapters from draft to final with the editing release, and `book next --json` did not change its format during the last of them.

**Try first**, with the pinned Archon version of that day and a throwaway book:

- A pause, a `book approve` in a terminal and a gate check after it.
- A run in the live checkout, one chapter at a time, with `worktree` switched off.
- A pause of several days for an outside editor, with a restart of the machine in between.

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
- **One marked file for the whole book:** split by chapter on receipt, when an editor asks for one file.
- **Other languages:** a translated edition linked to its original, when a translation is planned.
- **Printed index:** open in the foundation design until the pilot decides.
