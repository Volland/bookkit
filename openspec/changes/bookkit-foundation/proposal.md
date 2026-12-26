## Why

Each of the author's books carries its own copy of a build script, and four copies have drifted apart. The `bookkit` prototype keeps a book as a graph but builds nothing and knows no stages. One tool that creates, checks, tracks and builds a book is the base every later writing, editing, cover and publishing feature needs.

## What Changes

- Add the package `bookkit` with the command `book`: `new`, `setup`, `add`, `sync`, `check`, `status`, `trace`, `style`, `review`, `advance`, `approve`, `confirm`, `back`, `correct`, `history`, `build`, `release`, `upgrade` and `eject`.
- Merge the `bookkit` prototype and port the Python build of `l4a` to TypeScript. The original folders stay untouched.
- Create books whose chapters, thinking notes, sources and reviews form one graph, using the `techbook` ontology of Typed Graph.
- Add style, audience and author profile files that a book selects in its config.
- Add a setup wizard with a short start, further questions when they matter, and a summary where any choice can be changed or opened early.
- Add chapters and reviews by people with a command, so the `manual` workflow works from the first chapter to the last.
- Add chapter and book stages with gates, approvals, recorded overrides and a history.
- Build a KDP print PDF, a screen PDF, an EPUB and a cleaned Leanpub manuscript.
- Pin the tool, Typst and Pandoc versions per book, with an explicit upgrade and an eject.
- Record each release per shop, so the first book can go to early access after this change.
- Deliver in two milestones: first a book that builds, then gates and releases.

Out of scope: AI reviewers and editors, wording measures, drawing figures, designed covers, and Leanpub and KDP kits. They follow in `bookkit-editing`, `bookkit-figures-covers` and `bookkit-publishing`. The tool never writes the text of a book by itself.

## Capabilities

### New Capabilities

- `book-project`: Creates a technical book as one folder, describes it in one config file and keeps the reading order in step everywhere.
- `book-setup`: Guides the author through the choices of a new book and lets each book choose its own workflow.
- `book-graph`: Keeps the thinking, the book and the feedback on it in one typed graph that people and agents query.
- `writing-profiles`: Describes how a book sounds, who it is for and who writes it as files that people, agents and checks all read.
- `stage-gates`: Moves chapters and the book from idea to publication through checked, recorded steps.
- `code-listings`: Prints code that exists in real files and is known to run.
- `book-build`: Produces the print PDF, screen PDF, EPUB and Leanpub manuscript of a book from the same Markdown.
- `engine-versioning`: Keeps the layout of a published book fixed while the tool moves on.
- `release-record`: Remembers what was published where, so later changes are made on purpose.

### Modified Capabilities

None.

## Impact

- **Code**: new TypeScript package at the repository root; nothing exists here yet.
- **Dependencies**: Node 22 or later; `@typedgraph/cli` 0.44 or later as a package dependency; Pandoc and Typst as installed programs; the standard EPUB validator (`epubcheck`) only for the production gate.
- **Blocked by**: `@typedgraph/cli` 0.44.0 on npm. It is released on GitHub with everything both milestones need.
- **Docs touched**: `[[decisions#Engine in the tool, version pinned per book]]`, `[[decisions#TypeScript, with bookkit merged in]]`, `[[decisions#Two tracks with recorded overrides]]`, `[[decisions#Two-layer graph with feedback memory]]`, `[[decisions#Style guides and audiences are configuration]]`, `[[decisions#Personal first, publishable later]]`, `[[decisions#Foundation ships first]]`, `[[decisions#A workflow chooses reviewers, not gates]]`, `[[decisions#Setup asks when it matters]]`, `[[decisions#The author reviews only the technical side]]`, `[[decisions#Gates ask only for what the shops need]]`.
- **Binding constraints**: `[[constraints#Spine width follows page count]]`, `[[constraints#Publisher guidance is not redistributed]]`.

Requirements added:

- `[[openspec:book-project#New book from the template]]`
- `[[openspec:book-project#Book config]]`
- `[[openspec:book-project#Config errors]]`
- `[[openspec:book-project#Layout and publication data]]`
- `[[openspec:book-project#Add a chapter]]`
- `[[openspec:book-project#Reading order from Book.txt]]`
- `[[openspec:book-project#Book check]]`
- `[[openspec:book-project#Book status]]`
- `[[openspec:book-setup#Setup wizard]]`
- `[[openspec:book-setup#Summary that can be changed]]`
- `[[openspec:book-setup#Questions asked when they matter]]`
- `[[openspec:book-setup#Reminder of open questions]]`
- `[[openspec:book-setup#Profile and reader made on the way]]`
- `[[openspec:book-setup#Setup without questions]]`
- `[[openspec:book-setup#Workflow choice]]`
- `[[openspec:book-setup#Shops and early access]]`
- `[[openspec:book-setup#Change the setup later]]`
- `[[openspec:book-setup#Recorded workflow changes]]`
- `[[openspec:book-setup#Programs named at setup]]`
- `[[openspec:book-setup#New questions reach existing books]]`
- `[[openspec:book-graph#Whole book in one graph]]`
- `[[openspec:book-graph#No silent gaps]]`
- `[[openspec:book-graph#Book ontology from tg]]`
- `[[openspec:book-graph#From thought to chapter]]`
- `[[openspec:book-graph#Graph lines never reach readers]]`
- `[[openspec:writing-profiles#Style guides]]`
- `[[openspec:writing-profiles#Audiences]]`
- `[[openspec:writing-profiles#Author profile]]`
- `[[openspec:writing-profiles#Show what applies]]`
- `[[openspec:writing-profiles#Own words only]]`
- `[[openspec:stage-gates#Chapter stages]]`
- `[[openspec:stage-gates#Gates by role]]`
- `[[openspec:stage-gates#Chapter gate conditions]]`
- `[[openspec:stage-gates#Who may review]]`
- `[[openspec:stage-gates#Review written by a person]]`
- `[[openspec:stage-gates#Settled findings]]`
- `[[openspec:stage-gates#Reviews belong to a version]]`
- `[[openspec:stage-gates#Book stages]]`
- `[[openspec:stage-gates#Book gate conditions]]`
- `[[openspec:stage-gates#Author approval]]`
- `[[openspec:stage-gates#What an approval covers]]`
- `[[openspec:stage-gates#Recorded overrides]]`
- `[[openspec:stage-gates#Finished work stays finished]]`
- `[[openspec:stage-gates#Corrections to a finished book]]`
- `[[openspec:stage-gates#New conditions start at the next gate]]`
- `[[openspec:stage-gates#Stage history]]`
- `[[openspec:code-listings#Listings from real files]]`
- `[[openspec:code-listings#Listings are run]]`
- `[[openspec:code-listings#Listings fit the page]]`
- `[[openspec:book-build#Output formats]]`
- `[[openspec:book-build#Print interior for KDP]]`
- `[[openspec:book-build#Same result as the reference book]]`
- `[[openspec:book-build#Markua dialect]]`
- `[[openspec:book-build#Bibliography]]`
- `[[openspec:book-build#Valid EPUB]]`
- `[[openspec:book-build#Placeholder cover]]`
- `[[openspec:book-build#Copyright page]]`
- `[[openspec:book-build#Repeatable output]]`
- `[[openspec:engine-versioning#Pinned version]]`
- `[[openspec:engine-versioning#Pinned layout programs]]`
- `[[openspec:engine-versioning#Explicit upgrade]]`
- `[[openspec:engine-versioning#Template override]]`
- `[[openspec:engine-versioning#Eject]]`
- `[[openspec:release-record#Release]]`
- `[[openspec:release-record#State per shop]]`
