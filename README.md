<p align="center">
  <img src="site/kit.svg" width="112" height="112" alt="Kit, a cat whose muzzle is an open book">
</p>

<h1 align="center">BookKit</h1>

<p align="center">Write a technical book like a software project.</p>

`book` creates, checks, tracks and builds a technical book. You write Markua in `manuscript/`. The tool keeps the notes and reviews in one typed graph, moves chapters through gates, and builds the KDP paperback, a screen PDF, an EPUB and the Leanpub manuscript.

Agents can plan the chapters, propose an outline, draft a chapter or a section, and review. They mark what only you know with `TODO(author):` instead of inventing it, and the tool records which chapters hold AI text. It never posts, sends or uploads anything.

Kit, the cat above, is a friend of [Eddie](https://github.com/Volland/eddie-doc), the cat of Eddie Doc.

## Guides

- [Write a book, step by step](docs/write-a-book.md): from an empty folder to the shops, with one example chapter.
- [Your reader and your style](docs/reader-and-style.md): be interviewed, or write an audience and a style guide by hand.
- [A Leanpub book in a minute](docs/leanpub.md): the shortest way to files you can upload.
- [Setup guide](docs/guide.md): install, create a book, answer the questions, write the first chapter.
- [Workflows](docs/workflows.md): manual, assisted and outside editor, figures, covers and selling.
- [Private packs](docs/packs.md): install the rules of your publisher, or write a pack.
- [A book proposal](docs/proposal.md): offer the book to a publisher, after its form or a general one.
- [How it works](docs/how-it-works.md): the graph, gates, approvals, agents and outputs.

## Quick start

You need Node 22 or later, Pandoc and Typst (`brew install pandoc typst`).

```bash
npm install -g @bookkit/cli   # puts `book` on your PATH

book new my-book    # asks a few questions, writes nothing until you confirm
cd my-book
book check          # every problem, with file and line
book build all      # dist/: paperback, screen PDF, EPUB, Leanpub copy
```

## Workflows

| Workflow | Technical and beta reviews | Editorial review | Needs |
|---|---|---|---|
| `manual` | people | a person | nothing extra |
| `assisted` | agents | agents | Claude Code |
| `editor` | people | outside editor | Eddie Doc |
| `assisted-editor` | agents | outside editor | Claude Code and Eddie Doc |

Any agent role can run on a local model in [Ollama](https://ollama.com) instead of Claude; see [models](docs/workflows.md#models-claude-local-or-both).

A chapter goes **idea → outline → draft → alpha → beta → editorial → final**. The book goes **concept → early access → complete → production → published**.

## Commands

| Task | Commands |
|---|---|
| Set up | `new`, `setup`, `upgrade`, `eject` |
| Write | `add`, `sync`, `check`, `build`, `trace`, `style` |
| Move on | `flow`, `status`, `next`, `advance`, `approve`, `back`, `correct`, `confirm`, `history` |
| Review | `review`, `triage`, `apply`, `undo`, `improve`, `report`, `wording`, `lesson` |
| Plan and pitch | `interview`, `plan`, `proposal` |
| Draft with help | `outline`, `draft`, `origin` |
| Choose models and rules | `agents`, `prompt` |
| Outside editor | `send`, `receive`, `reply` |
| Figures and covers | `figure`, `figures`, `cover` |
| Sell | `leanpub`, `kdp`, `release`, `changes`, `edition` |

`book --help` shows every form. Exit codes: 0 done, 1 found a problem, 2 could not run, 3 waits for a person.

## Develop

```bash
npm test
npm run typecheck
npm run lint
node scripts/build-site.mjs   # the website, into _site/ (needs pandoc)
```

Two tests need private material and are skipped without it: `BOOKKIT_REFERENCE` (the reference book, for `npm run compare`, described in `~/.config/bookkit/reference-book.json`) and `BOOKKIT_PUBLISHER_FILES` (publisher guidance the shipped styles must not copy).

The design and its reasons are in [tg.md/](tg.md/). The specs are in [openspec/](openspec/).

## License

MIT. Fonts, themes and syntax files keep their own licenses.
