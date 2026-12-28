# Setup guide

From nothing to a book that builds. In a hurry and selling on Leanpub? See [a Leanpub book in a minute](leanpub.md). Then follow [write a book, step by step](write-a-book.md), use [workflows](workflows.md) to look up each step and [how it works](how-it-works.md) for the ideas behind it.

## 1. Install the programs

You need Node 22 or later, plus the programs your choices call for.

| Program | Needed for | macOS |
|---|---|---|
| Pandoc | every build | `brew install pandoc` |
| Typst | PDF layout and placeholder covers | `brew install typst` |
| epubcheck | EPUB validation; a Kindle edition needs it for production | `brew install epubcheck` |
| Claude Code (`claude`) | reviews and drafting by agents; optional | [Claude Code](https://claude.com/claude-code) |
| [Ollama](https://ollama.com/download) | agent roles on a local model instead of Claude; optional | `brew install ollama` |
| [Eddie Doc](https://github.com/Volland/eddie-doc) 1.5.0 or later | reading an editor's marked PDF or Word file; optional | from its repository |

## 2. Install BookKit

```bash
npm install -g @bookkit/cli   # puts `book` on your PATH
```

`book setup --programs`, run inside a book, lists what is installed and what your current choices need.

## 3. Create a book

```bash
book new my-book
cd my-book
```

`book new` asks a few questions and writes nothing until you confirm the summary.

| Question | What it decides |
|---|---|
| Title | the title page, the cover and the shop pages |
| Author profile | your name and palette, shared by all your books |
| Main reader | who the beta review reads as |
| Style guides | the limits the checks apply |
| Shops | `leanpub`, `kdp` or both |
| Early access | whether you sell while writing (needs Leanpub) |
| Workflow | who does each review; see [workflows](workflows.md) |
| Agent cost limits | per command and per month, asked only if agents take part |
| Promise | what the reader can do after the book |

Your profile is created by the first `book new` and kept in `~/.config/bookkit/profiles/`. Set `BOOKKIT_CONFIG_DIR` to keep it elsewhere.

For scripts, pass the answers as options:

```bash
book new my-book --title "My Book" --profile me --yes
```

`--full` asks every question up front. `--type technical --publisher self` names the kind of book and who publishes it; these are the defaults and the only ones so far.

### Questions that come later

The rest are asked when they start to matter. You can answer any group at any time with `book setup <group>`.

| Group | Asked when |
|---|---|
| `reviewers` | a chapter is past alpha |
| `models` | a chapter is in beta and agents review |
| `layout` | there is a print build or a final chapter |
| `palette` | the first figure exists |
| `cover`, `kdp` | the book is complete |
| `prices` | the book is in early access or complete |

`book setup` alone shows the summary of the book and lets you change any answer.

## 4. Look around

```text
my-book/
  book.config.yaml   every choice you made
  manuscript/        book.md, Book.txt and one file per chapter
  notes/             ideas, the plan and outlines
  resources/         source notes, for citations
  code/              the files your listings come from
  figures/           one Excalidraw source per figure
  cover/             concepts, art and finished covers
  reviews/           findings, one note per review
  prompts/           your own rules for agent roles, if you add any
  leanpub/  kdp/     what goes to each shop
  proposal/          the proposal for a publisher, if you write one
  dist/              built files
  .book/             history, snapshots and agent runs
```

## 5. Write the first chapter

```bash
book add queues --title "Queues"   # manuscript/queues.md
book sync                          # reading order, dashboard, listings
book check                         # every problem, with file and line
book build all                     # paperback, screen PDF, EPUB, Leanpub copy
book status                        # where each chapter is
book next                          # what each chapter needs, and who acts
book flow                          # every stage of the book and what its gate needs
```

You write Markua, the Leanpub flavor of Markdown.

**Listings** come from real files. Mark a region in a file under `code/` with `ANCHOR: name` and `ANCHOR_END: name`, write `%% snippet: path#anchor` above a code block in the chapter, and run `book sync`. `book check --code` also runs the listings.

**Citations** are written `[@key]`, where `key` is the `citekey` of a source note in `resources/`.

## When something is wrong

| You see | What to do |
|---|---|
| `sample-reader` warning | the main reader is still the sample; describe yours with `book interview reader`, or confirm it with `book setup` |
| `program: ... is not installed` | install it, or change the choice that needs it with `book setup` |
| `no promise` | fill in `promise` in the chapter's front matter |
| a command waits for a person | run it yourself in a terminal; approvals are never accepted from a script |
| `role-edited` or a role file saved in `prompts/edited/` | move your change to `prompts/<role>.md`; see [your own rules](workflows.md#your-own-rules-for-a-role) |
| a command refuses to write stages or files | the book records another BookKit version; run `book upgrade` |

Exit codes: `0` done, `1` found a problem, `2` could not run, `3` waits for a person.
