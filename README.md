# bookkit

`book` creates, checks, tracks and builds a technical book. You write Markua in `manuscript/`. The tool keeps the notes and reviews in one typed graph, moves chapters through gates, and builds the KDP paperback, a screen PDF, an EPUB and the Leanpub manuscript.

Agents review, and can propose an outline or draft an empty chapter. They mark what only you know with `TODO(author):` instead of inventing it, and the tool records which chapters hold AI text.

## Install

You need Node 22 or later, and these programs:

| Program | Used for | macOS |
|---|---|---|
| Pandoc | Markdown to Typst and EPUB | `brew install pandoc` |
| Typst | PDF layout and placeholder covers | `brew install typst` |
| epubcheck | EPUB validation, needed for production | `brew install epubcheck` |
| Claude Code (`claude`) | reviews and drafting by agents; optional | see its own site |
| [Eddie Doc](https://github.com/Volland/eddie-doc) 1.5.0 or later (`eddie`) | reading an editor's marked PDF or Word file; optional | from its repository |

The package is not on npm yet. Build it from this repository:

```bash
npm install
npm run build
npm link        # puts `book` on your PATH
```

`book new` writes `"bookkit": "<version>"` into the `package.json` of a book, and the commands that write stages or files run only with that version.

## Start a book

```bash
book new my-book
cd my-book
book check
book status
```

`book new` asks for the title, your author profile, the main reader, style guides, shops, early access, the workflow and a one-sentence promise. It writes nothing until you confirm the summary. For a script, pass the answers as options:

```bash
book new my-book --title "My Book" --profile me --yes
```

Your profile is made by the first `book new` and shared by all your books (`~/.config/bookkit/profiles/`, or `BOOKKIT_CONFIG_DIR`).

## Write

```bash
book add queues --title "Queues"          # a new chapter
book add glossary --matter back --role glossary
book sync                                 # reading order, dashboard, listings
book check                                # every problem, with file and line
book check --code                         # also run the listings
book build all                            # dist/: paperback, screen PDF, EPUB, Leanpub copy
book trace queues                         # the notes, claims and sources behind a chapter
book style                                # the rules and limits in force
```

A listing comes from a file in `code/`: write `%% snippet: path#anchor` above a code block, mark the region with `ANCHOR: name` and `ANCHOR_END: name`, and run `book sync`.

A citation is `[@key]`, where `key` is the `citekey` of a source note in `resources/`.

## Move chapters and the book

A chapter goes through idea, outline, draft, alpha, beta, editorial and final. The book goes through concept, early access, complete, production and published.

| To reach | A chapter needs |
|---|---|
| outline | a `promise` in its front matter and an audience |
| draft | an approved outline note |
| alpha | the minimum words, no TODO marker, passing listings |
| beta | a technical review (yours counts) |
| editorial | a beta review by somebody else, as the main reader |
| final | an editorial review by somebody else, and your approval |

```bash
book advance queues                       # one stage, or the list of what is missing
book approve queues                       # the outline, later the text
book review queues --as beta --by "Ann"   # opens a note for Ann's findings
book review queues --as beta --by "Ann" --finish
book confirm <review> --reason "why it still holds"
book back queues --reason "rewrite the start"
book correct queues --reason "typo"       # a final chapter of a book in production
book history queues
book advance --book
```

A gate can be passed with `book advance <chapter> --force --reason "..."`. The override is recorded, shown by `book status`, and needs `book confirm --override <id>` before production.

### What the approval guard is, and is not

`book approve`, `--force`, `review --finish`, `confirm`, `correct`, a workflow change and the move to published are accepted only from a person at an interactive terminal, and are refused in any stage the tool started. This prevents accidents. **It is not a security barrier**: a program that imitates a terminal and edits files can get past it.

## Review with agents

A book set up with the `assisted` workflow (`book setup`, or `book new --workflow assisted`) has its reviews done by agents. Each role reads only what it needs: the beta reader's input ends at the current chapter.

```bash
book review queues --as technical      # also beta, development, clarity, copy, wording
book review --book --as continuity     # one reading over the whole book
book review queues --as copy --dry-run # what it would read; nothing runs
book triage queues                     # you decide: accept, reject, defer
book apply queues                      # typos, and the wording changes you accepted
book undo queues <finding>             # reverses one change
book improve queues                    # review, apply, check, until your turn
book report queues                     # findings and measures in reports/
book next                              # what each chapter needs, and who acts
```

`book apply` changes typos on its own, wording only after you accept it (or with `--auto wording`), and never structure or facts. Triage needs an interactive terminal; `book triage queues --list` only shows the findings. A review of unchanged text is not run again without `--again`. Spending stops at the limits in `book.config.yaml` (`limits: command_usd`, `month_usd`, `runs`), and `book status` shows the cost of the month. Each run is kept in `.book/runs/`.

The same stages work inside Claude Code in the book folder, through the installed skills (`/book-review`, `/book-improve`, `/book-outline`, `/book-draft`, `/book-next`).

### Outline and draft

```bash
book outline queues    # proposed in notes/outlines/, then `book approve queues`
book draft queues      # only into an empty chapter in draft
book origin queues     # who wrote the text; setting it is yours
```

A note or source is used when it links to the chapter, for example with `about:: [[manuscript/queues]]`, or when the chapter cites it. The command says what it used.

### Lessons

When accepted findings of two chapters name the same rule, a lesson is proposed. `book lesson adopt <lesson>` adds it to the input of later runs.

## Work with an outside editor

Choose the `editor` or `assisted-editor` workflow.

```bash
book send queues --to "Ann" --as editorial          # a Word file in dist/send/; you mail it
book receive queues ann.docx --by "Ann" --as editorial
book triage queues
book apply queues                                   # the editor's own words, one step each
book reply queues --to "Ann"                        # your answers, in reports/
book review <review> --finish                       # the name `receive` printed
```

`--format pdf` sends a PDF instead, and `reply --pdf` marks your answers on it. `receive` also takes a list of comments as Markdown or CSV. Marks that cannot be placed are kept and listed, never dropped.

## Wording

```bash
book wording queues             # habits that read as machine-written, with their places
book wording queues --baseline  # your own values, to calibrate the limits
```

Blockers fail the check at any count; densities are per 1000 words against the limit of your style guides. Words you want banned go in the `banned:` list of a style file of your own.

The measures follow an earlier script of the author and count the same way, with these differences: measures have other names, `this_openers` has a limit, word boundaries treat only ASCII letters as letters, short texts are counted as if they had 1000 words, and code and markup are not prose.

## Figures

Each figure has one source, `figures/<name>.excalidraw`, which you edit in Excalidraw. Put it in a chapter as an image with the same name: `![What it shows](images/queue.png)`.

```bash
book figure import queue.mmd --name queue            # from a Mermaid flowchart or sequence diagram, or an SVG
book figure draw handoff --about "a task moving from a sender to a worker"   # an agent proposes boxes and arrows
book figures                                         # screen SVG, print SVG and PNG, then the checks
book figures --check                                 # the checks only
```

The import is a starting point: move things by hand afterwards. Generated files are never edited. The checks report text under 7 pt on the page, labels larger than their boxes, overlapping labels, characters the font lacks, things told apart by color only, and figures no chapter uses. A chapter with a broken figure cannot become final. The accent color comes from your profile, or from `figures.palette`.

## Covers

```bash
book cover concepts                  # three to five ideas, needs the promise of the book in the config
book cover art <concept>             # prints the prompt to paste, and the folder for the images
book cover build <concept>           # sets title, author, back and spine text over the newest image
book cover sheet                     # all candidates, full size and thumbnail, color and gray
book cover check                     # what the production gate will ask, and what to declare to KDP
book cover import mine.png --for leanpub --ai-art none   # or take a finished cover; say which AI service made it, or none
```

`<concept>` is the name of a file in `cover/concepts/`, without `.md`. With `GEMINI_API_KEY` or `OPENAI_API_KEY` set and `cover.source` chosen with `book setup cover` (or `--service`), `cover art` asks that service for the image. Only the prompt is sent, and the key is never written to the book. A cover is made for each shop the book has: a print wrap and a Kindle image for KDP, an image for Leanpub. The wrap is made for one page count and paper, so build it again when the book grows. Covers you build or import are listed in `cover/record.json`.

## Work without you

`book next --json` lists the steps for an outside runner, and no command waits for input without a terminal. Exit codes: 0 done, 1 found a problem, 2 could not run, 3 waits for a person (the command is named). Writes are serialized by a lock. [scripts/nightly-example.sh](scripts/nightly-example.sh) runs every step that needs no person.

## Sell

```bash
book leanpub                 # book page, price plan and launch texts into leanpub/
book leanpub --facts         # without an agent: the facts, and TODO where you write
book leanpub --check         # the checks only
book release leanpub         # checks, builds, records; uploading is yours to do
```

Facts (title, progress, chapters, metadata, prices) are filled in by code; an agent drafts the persuasive texts. A text you edited is never replaced: the new version lands beside it as `.proposal.md`. Each selling point names the chapter, claim or example that backs it, and reader numbers, awards and quotes fail the check. The tool posts and sends nothing.

```bash
book kdp                                 # build, collect dist/kdp/upload/ and check KDP's limits
book confirm --proof paperback           # you checked a printed proof of these files
book confirm --proof kindle              # you checked the preview
book release kdp                         # only for a complete book in production, with its proofs
```

`book kdp` needs the covers (see above) and a description in `kdp/description.md` or `leanpub/about.md`. `dist/kdp/upload/sheet.md` answers the KDP form in its order, including the AI questions, from the recorded origin of each chapter (`book origin <chapter> --set author`), figure and cover. A KDP release needs a confirmed proof of each planned edition; a change of text, layout or cover voids it.

`book setup kdp` chooses the editions and KDP Select (not together with Leanpub), and `book setup prices` the price plan. Shop rules and royalty rates are in a data file with the date they were read, and the tool warns when they are a year old. Text, code or pictures taken from a source carry `borrows_from:: [[source]] {permission: granted}`; the production gate asks for `granted` or `not-needed`.

After a release:

```bash
book changes --since kdp                 # changed chapters, and whether the wrap still fits
book edition new --chapters intro,setup  # a new edition of a published book
```

## Change the choices

```bash
book setup               # the summary of the book; change any answer
book setup reviewers     # one group of later questions
book setup layout
book setup --programs    # what is installed and what needs it
```

## Keep a published layout fixed

A book records its versions of bookkit, Typst and Pandoc.

```bash
book upgrade             # shows the page count before and after, then asks
book eject               # copies the layout engine into the book
```

A file in `overrides/` replaces the file of the same name in the engine.

## Develop

```bash
npm test
npm run typecheck
npm run lint
```

Two tests need private material and are skipped without it: `BOOKKIT_REFERENCE` (the reference book, for `npm run compare`, described in `~/.config/bookkit/reference-book.json`) and `BOOKKIT_PUBLISHER_FILES` (publisher guidance the shipped styles must not copy).

The design and its reasons are in [tg.md/](tg.md/). The specs are in [openspec/](openspec/).

## License

MIT. Fonts, themes and syntax files keep their own licenses.
