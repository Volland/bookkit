## Context

See proposal.md for the motivation. Three sources exist. The `bookkit` prototype is about 350 lines of TypeScript with `new`, `sync`, `check` and `status`. The build of `l4a` is one Python file of 742 lines that uses only the standard library around Pandoc and Typst, with a Typst template and a Lua filter. The `techbook` ontology is part of the Typed Graph gallery since 0.41.0; the first npm version that has it is 0.42.0.

A test on the prototype showed that `tg` read no Markdown outside its docs folder, so every book query returned nothing while `book check` said ok. Typed Graph 0.41.0 fixes this with its `notes` setting.

External rules this design respects:

- **KDP interior rules** bind page size, fonts and gutter: `[[openspec:book-build#Print interior for KDP]]`.
- **Spine width follows page count** (`[[constraints#Spine width follows page count]]`) binds `[[openspec:engine-versioning#Explicit upgrade]]`.
- **Leanpub books are written in Markua**, its current dialect. This binds `[[openspec:book-build#Markua dialect]]`.
- **Leanpub reads `manuscript/Book.txt`** and would show unknown lines as text. This binds `[[openspec:book-graph#Graph lines never reach readers]]`.
- **Publisher guidance is not redistributed** binds `[[openspec:writing-profiles#Own words only]]`.

## Goals / Non-Goals

**Goals:** one tool for every book; gates that work with human reviews alone, so this release is useful before any agent exists; a port proven against a real book.

**Non-Goals:** a plugin system, other trim sizes than those Typst settings already allow, a graphical interface, a printed index, and migrating existing books.

## Decisions

### One package, engine inside

Layout: `src/{cli,graph,build,checks,stages}`, `typst/` (template, filters, fonts), `template/` (the new book), `styles/`, `tg.md/`, `openspec/`. The package installs per book through npm, and `package.json` of the book pins the exact version. That is the only place for the tool version; `book.config.yaml` holds the Typst and Pandoc versions. `book eject` copies `typst/` into the book's `engine/` folder.

- motivated_by: `[[decisions#Engine in the tool, version pinned per book]]`

Rejected: a global install only, which cannot hold two books on two versions.

### Graph through the tg command

The tool calls the `tg` program from its own dependency and reads JSON. The book's `.tg/config.json` lists `manuscript`, `notes`, `resources`, `material`, `audiences` and `reviews` under `notes`, and leaves out `Book.txt`, drafts and output. `book check` counts chapters from `Book.txt` against `Chapter` and `Part` nodes.

- motivated_by: `[[decisions#Two-layer graph with feedback memory]]`

Rejected: importing the core library, whose interface is not promised to stay stable, and a second graph reader inside the tool.

### Ontology vendored from the gallery

A script copies the `core`, `manuscript`, `zettelkasten` and `techbook` files from the tagged Typed Graph release into `template/Types/` and `template/Templates/`, and a test compares them with that tag. Author types go into other files of `Types/`. The prototype's own `book-types.md` is dropped.

The gates use these parts of the ontology, all in Typed Graph since 0.44.0:

| Where | What | Used by |
|---|---|---|
| `reviews` edge | `fingerprint` of the chapter it read | stale reviews, reviews without findings |
| `BookReview` | `reads_as` an audience, `model`, `run` | beta gate, run record |
| `comments_on` edge | status `deferred`, kinds `code` and `wording` | triage |
| `comments_on` edge | `finding` (stable identity) and `rule` | rejected findings, lessons |
| `BookChapter` | `promise`, `origin` | outline gate, KDP answer |
| `Figure` | `origin` | KDP answer |
| `borrows_from` edge | `permission`, `credit` | production gate |
| `Listing` | `run`, `expected`, `tested_with` | listing checks |
| `Exercise` | `solution` | exercises without an answer |
| `Idea` | `avoid` | copy and continuity editors |

The fingerprint is on the edge because one review can cover several chapters. A finding without a written status is open, so the tool reads a missing status as open. The chapter's `stage` is the only progress field; the inherited `status` stays empty.

The fingerprint of the code a listing ran with stays in `.book/listings.json`.

The existing `stage` values of `Review` are kept: development and continuity reviews are `developmental`, clarity and wording reviews are `line`, and copy reviews are `copyedit`.

- supersedes: the prototype's separate copy of the ontology

Rejected: a fork of the ontology in this repository, which would drift.

### Stage on the note, history in a file

The chapter's front matter holds the current `stage`, `gate`, `gate_checked` and `overrides`, so queries and Obsidian see them. `.book/history.jsonl`, kept in git, holds one line per change with a fingerprint: a hash of the chapter after graph lines are removed and white space in prose is normalized. White space in code is kept, because indentation has a meaning in Python and YAML. Each fingerprint names the version of its rules, so a later release can count more, such as figures, without reopening finished chapters. A stage without a matching history line was edited by hand. A final chapter whose fingerprint changed no longer counts as final. `book check` only reports this, so a check in CI never edits the book; `book back` or `book correct` moves the stage.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: state only in a hidden file, which the graph cannot query, and state only in the note, which anyone can edit unnoticed.

### Reviews and approvals carry a fingerprint

A review stores the fingerprint of the chapter it read. An outline is its own `Outline` note, and its approval stores the fingerprint of that note, so writing the draft does not cancel it. After fixing findings by hand the author runs `book confirm <review> --reason`.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: reviews without a version, which would let a rewritten chapter pass on an old review, and a limit on how much may change, which no number can set fairly.

### Gates by role

The role of a file (`chapter`, `glossary`, `appendix` and so on) comes from the manuscript ontology and selects its list of conditions. Later changes add conditions to a gate; they do not replace the list. In `l4a` only 13 of 23 files in `Book.txt` are numbered chapters.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: one gate for every file, which would ask for a beta review of a glossary.

### One list of questions, three ways to answer

The setup questions are data: key, text, choices, default, the config path they write, their group and the moment the group matters. The wizard, the options of `book new` and `book setup` all read this list, so a later release adds a question or a workflow in one place. Answers go to the config:

```yaml
workflow:
  name: manual
  reviews: { technical: person, beta: person, editorial: person }
shops: [leanpub, kdp]
early_access: true
```

`name` is where the author started and `reviews` is what counts, so changing one review needs no new workflow. The config is edited in place to keep comments. Changes go through the same guard as approvals and into `.book/history.jsonl`.

Each question also names the release that added it and the programs it needs. That gives existing books the new questions after an upgrade, and gives every release one place for its choices:

| Group | Questions | Asked | Release |
|---|---|---|---|
| start | title, profile, main reader, styles, shops, early access, workflow, promise | by `book new` | foundation |
| start | spending limits, when agents review | by `book new` | editing |
| `reviewers` | names of the people who review; later the file format | first chapter in alpha | foundation, editing |
| `layout` | page size, interior, paper | first final chapter or print build | foundation |
| `palette` | figure palette | first figure | figures and covers |
| `cover` | source of the cover | book is complete | figures and covers |
| `kdp` | editions, KDP Select | before the first KDP release | publishing |
| `prices` | price plan | before the first release in a shop | publishing |

Whether a group is due is computed from stages and files, like a gate. The config stores which groups were answered, since a kept default looks like no answer. The summary screen is the same for `book new` and `book setup`.

The first milestone has `book new` with options and defaults; the wizard and `book setup` join in the second, because they write to the history.

- motivated_by: `[[decisions#A workflow chooses reviewers, not gates]]`

Rejected: all questions at the start, about eighteen by the last release and many of them guesses; a short start without a reminder, which leaves defaults nobody chose; and commands that stop to ask, which would break scripts. Also rejected: free-form workflows with their own stages, which every gate, query and report would have to understand, and a workflow that leaves a review out, which is what a recorded override is for.

### Reviews by people are opened by the tool

A person cannot write a fingerprint, so `book review --by` opens the note and fills in chapter, fingerprint, role and audience. The note has the status `in-progress` until `--finish` sets it to `open`; without this an empty new note would count as a review without findings. An editorial review by a person is stored with the ontology stage `copyedit`. The author may do the technical review alone, and three chapters in beta open early access, so a single author can reach the first readers, who then are the beta readers.

- motivated_by: `[[decisions#The author reviews only the technical side]]`

Rejected: the author as every reviewer, which turns a gate into a form to sign, and never the author, which would need a helper before the first chapter moves.

### Formats follow the shops

One table says what a shop needs, and the gate, the cover check and the program list read it:

| Shop | Files | Cover |
|---|---|---|
| Leanpub | clean manuscript | Leanpub cover |
| KDP paperback | print PDF | full wrap |
| KDP Kindle | EPUB that validates | Kindle cover |

Until the publishing release asks for editions, KDP means both of them.

- motivated_by: `[[decisions#Gates ask only for what the shops need]]`

Rejected: every format for every book, which would hold a Leanpub book until it had a paperback cover.

### Approvals need a person at a terminal

`book approve`, `advance --force`, `review --finish`, `confirm`, `correct`, a change of the workflow and the move to published share one guard. It asks a question on an interactive terminal and refuses otherwise. Stages started by the tool set an environment mark that also refuses it. This stops accidents and well-behaved agents. It is not a security barrier against a program that imitates a person, and the documentation says so.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

### One reading of the chapter, four writers

Build steps:

1. Read the chapter and separate code from prose.
2. Remove graph lines from the prose; code is never touched.
3. Resolve listings and citations.
4. Translate Markua to Pandoc's document tree.
5. Write Typst (print and screen) or EPUB.

The Leanpub target stops after step 3 and keeps the dialect, because Leanpub knows neither our citation keys nor the `code/` folder. All steps are plain functions on text, so tests need no Pandoc for most cases.

- motivated_by: `[[decisions#TypeScript, with bookkit merged in]]`

Rejected: letting Leanpub build from the working `manuscript/` folder, since front matter and edges could reach readers. The clean copy goes to `dist/leanpub/manuscript/`.

### Port proven by comparison

The port follows the Python functions one by one. A comparison script copies `l4a` into a temporary folder, builds both ways and compares pages, page size and extracted text. The copy is taken from commit `a048ec7`, since the book still changes. Built from that commit on 2026-12-26 with Typst 0.15.1 and Pandoc 3.7.0.1, the original scripts gave 348 pages and the same text as the author's PDF. The book has no citation keys and a bibliography written by hand, so citations are proven with the made-up book only. The book is private, so the script takes its path from an environment variable, and no text of it enters this repository. Public tests use a small made-up book.

- motivated_by: `[[decisions#Foundation ships first]]`

## Risks / Trade-offs

- [Pandoc or Typst updates change line breaks] → both versions are pinned per book, and a released book does not build with others.
- [The reference build drops unknown `{...}` lines silently, this one reports them] → an accepted difference, listed in `tg.md/book-build.md`.
- [The reference build has features no other book uses, such as answer frames] → port them as an optional style block, and list each difference the author accepts.
- [Hand-editing front matter breaks a stage] → reported with the exact command that restores it.
- [`tg` changes its JSON output] → the dependency is pinned to a minor range and one adapter module reads it.

## Migration Plan

Existing books stay as they are. The prototype folder is not deleted. The first book made with the tool is the pilot. Rollback means installing the former package version, since a book's files stay readable Markdown.

## Open Questions

- Whether Leanpub should read the clean copy from a git branch or from an upload. Both use the same folder; `bookkit-publishing` decides.
- How to fix a typo in the edition on sale while the next edition is being written. A git branch of the released edition is the likely answer; the pilot decides.
- Whether the pilot needs a printed index. Markua has index entries; the build reports them as unknown until this is decided.
