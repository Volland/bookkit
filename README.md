# bookkit

`book` creates, checks, tracks and builds a technical book. You write Markua in `manuscript/`. The tool keeps the notes and reviews in one typed graph, moves chapters through gates, and builds the KDP paperback, a screen PDF, an EPUB and the Leanpub manuscript.

It writes no text of the book.

## Install

You need Node 22 or later, and these programs:

| Program | Used for | macOS |
|---|---|---|
| Pandoc | Markdown to Typst and EPUB | `brew install pandoc` |
| Typst | PDF layout and placeholder covers | `brew install typst` |
| epubcheck | EPUB validation, needed for production | `brew install epubcheck` |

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

## Sell

```bash
book release leanpub     # checks, builds, records; uploading is yours to do
book release kdp         # only for a complete book in production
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
