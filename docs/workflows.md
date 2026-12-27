# Workflows

New here? Start with [write a book, step by step](write-a-book.md). This page has every option.

A workflow says who does the technical, beta and editorial reviews. No workflow removes a review.

It is one of three choices that make up the way of a book:

| Choice | Decides | Today |
|---|---|---|
| Type | chapter stages, reviews and what each gate asks | `technical` |
| Publisher | format, built files, how the book ends, shop questions | `self`: you sell on Leanpub and KDP |
| Workflow | who does each review | the four below |

There is one type and one publisher so far, so `book new` does not ask for them. `book flow` prints every stage and review of your book and what each gate needs.

## Choose one

| Workflow | Technical | Beta | Editorial | Needs |
|---|---|---|---|---|
| `manual` | a person | a person | a person | nothing extra |
| `assisted` | agent | agent | agents | Claude Code |
| `editor` | a person | a person | outside editor | Eddie Doc |
| `assisted-editor` | agent | agent | outside editor | Claude Code and Eddie Doc |

Pick it in `book new`, or change it later with `book setup`. A single review can also differ from its workflow (`book setup workflow`). Where the workflow names a person, a review by an agent does not count.

## Be interviewed first

```bash
book interview book     # or: reader, style
```

An agent asks one question at a time and turns your answers into the promise, an audience or a style guide. The plan and the proposal read what you said. See [your reader and your style](reader-and-style.md).

## Plan the book

A plan is a list of the parts and chapters before they are written. It is optional: no gate asks for it, and you can write every chapter without one.

```bash
book plan                                          # an agent proposes it, in notes/outlines/book-plan.md
book plan --about "split part 2, it is too long"   # a new plan beside the present one
book plan --take                                   # put the new one in place
book plan --check                                  # missing promises, chapters that build on later ones
book plan --review                                 # objections of an acquisitions editor, in proposal/
book approve --plan                                # yours only
book plan --apply                                  # creates the chapters that do not exist yet
```

You can also write the plan yourself, with or without an agent program:

```markdown
## part1: Foundations

### ch01: Why queues fail

- promise: The reader can name the three ways a queue loses work.
- builds on:
- introduces: at-least-once delivery, dead letter

Opens the book because every later chapter repairs one of these failures.
```

- The agent reads your ideas, claims and book seeds, and every note that links to `[[manuscript/book]]` or a chapter. `book plan --dry-run` lists the files before anything runs.
- Applying a plan never deletes, renames or rewrites a chapter. `Book.txt` stays the reading order. `book plan --apply --order` moves chapters to where the plan has them.
- With an approved plan, `book check` warns where the book differs from it.

## The path of a chapter

```text
idea → outline → draft → alpha → beta → editorial → final
```

| To reach | The chapter needs |
|---|---|
| outline | a `promise` in its front matter and an audience |
| draft | an approved outline note |
| alpha | the minimum words, no TODO marker, passing listings |
| beta | a technical review (yours counts) |
| editorial | a beta review by somebody else, as the main reader |
| final | an editorial review by somebody else (or clarity and copy reviews by agents), the wording limits, sound figures and your approval |

`book advance <chapter>` moves one stage, or lists what is missing. `book next` says who has to act.

## Manual: people review

```bash
book advance queues                        # idea to outline
# write the outline in notes/outlines/queues-outline.md
book approve queues                        # approve the outline
book advance queues                        # to draft, then write
book advance queues                        # to alpha
book review queues --as technical --by "Sam"            # opens a note for findings
book review queues --as technical --by "Sam" --finish
book advance queues                        # to beta
book review queues --as beta --by "Ann"
book review queues --as beta --by "Ann" --finish
book triage queues                         # accept, reject or defer each finding
# change the text yourself, then settle each accepted finding
book triage queues --done <finding>
```

`book apply queues` can make the small changes instead, but it runs an agent.

If the text changes after a review, the review is out of date. Read the change and run `book confirm <review> --reason "why it still holds"`, or ask for the review again.

## Assisted: agents review

```bash
book review queues --as technical --dry-run   # what the agent would read; nothing runs
book review queues --as technical             # also beta, development, clarity, copy, wording, facts
book triage queues                            # you decide
book apply queues                             # typos, and the wording changes you accepted
book undo queues <finding>                    # reverses one change
book improve queues                           # review, apply, check, until your turn
```

- The beta reader's input ends at the current chapter, so it cannot use what comes later.
- `book apply` changes typos on its own, wording only once you accept it (or with `--auto wording`), and never structure or facts.
- Spending stops at the limits in `book.config.yaml`; `book status` shows the month's cost.
- `book review --book --as continuity` reads the whole book at once.
- `book review queues --as facts` compares claims with the notes the chapter cites or that link to it. It reads no PDF and no web page, so no finding means that nothing disagrees with your notes, not that the chapter is right. After you change a note, run it with `--again`.

An agent can also help before there is text:

```bash
book outline queues    # proposed in notes/outlines/, then `book approve queues`
book outline queues --about "start with the failure"   # a new outline beside the present one
book outline queues --take                             # put it in place
book draft queues      # the whole chapter, only while it is empty
book draft queues --section "Backpressure"             # one section of the outline without text
book origin queues     # who wrote the text
```

Both read the approved plan and the outlines of the chapters around this one, so they do not repeat them. Each section of an outline names the notes it rests on, or asks you a question.

A draft marks what only you know with `TODO(author):` instead of inventing it, and a chapter with a TODO cannot reach alpha.

Inside Claude Code, in the book folder, the same stages are the skills `/book-interview`, `/book-plan`, `/book-outline`, `/book-draft`, `/book-review`, `/book-fact-check`, `/book-improve`, `/book-proposal`, `/book-acquisitions` and `/book-next`.

### Models: Claude, local or both

A new book runs every role on Claude Code, and you need to change nothing. A role can also run on a local model in [Ollama](https://ollama.com), at no cost and without Claude Code. The copy check is the best one to start with.

```bash
book agents test copy --model ollama/qwen4:latest   # ten planted errors: how many does it find?
book setup models                                 # choose what the copy check runs on
book agents                                       # the model of each role, and whether it can run
```

The choice is in `book.config.yaml`, where you can set any role by hand:

```yaml
agents:
  default: claude              # or claude/<model>, or ollama/<model>
  roles:
    copy: ollama/qwen4:latest
  ollama:
    context: 32768             # tokens; more takes longer chapters and more memory
```

- `book setup models` shows how the models you have did in our trial. Enter keeps the current one, `claude` goes back to Claude Code.
- Test a model first. A weak one does not fail, it just finds little, and the chapter looks clean.
- The test is short. In our trial `gemma4:e4b` found all ten errors in it, but one of ten in a chapter of 4,900 words; `qwen4` found all ten in both. Compare the first real review with one by Claude.
- A local model needs minutes for a long chapter (about five for `qwen4` on an M2 Max). After 15 minutes the run stops; `BOOKKIT_AGENT_TIMEOUT_MS` changes that.
- If Ollama is off, the model is missing or the chapter is too long, the command stops and says why. It never uses Claude instead.
- Only the roles you set are local; the others still send their text to Claude. Models that Ollama runs in its cloud are refused.
- A finished review stays valid when you change the model. `--again` asks the new one.
- `OLLAMA_HOST` is read as Ollama reads it.

## Outside editor

```bash
book send queues --to "Ann" --as editorial          # a Word file in dist/send/; you mail it
book receive queues ann.docx --by "Ann" --as editorial
book triage queues
book apply queues                                   # the editor's own words, one step each
book reply queues --to "Ann"                        # your answers, in reports/
book review <review> --finish                       # the name `receive` printed
```

`--format pdf` sends a PDF, and `reply --pdf` marks your answers on it. `receive` also takes a list of comments as Markdown or CSV. A mark that cannot be placed is kept and listed. The tool never sends anything itself.

## Lessons

When accepted findings of two chapters name the same rule, a lesson is proposed. `book lesson adopt <lesson>` adds it to the input of later agent runs.

If only one role should judge by it, make it a rule of that role:

```bash
book lesson teach <lesson> --role copy    # adds the rule to prompts/copy.md
```

## Your own rules for a role

Write plain Markdown. BookKit adds it to what the role is told, on the command line and in Claude Code.

| File | Applies to |
|---|---|
| `prompts/technical.md` in the book | the technical reviewer of this book |
| `prompts/all.md` in the book | every role of this book |
| `~/.config/bookkit/prompts/self/copy.md` | the copy reviewer of all your books with the publisher `self` |

```bash
book prompt technical    # the whole text, and the file each part comes from
book sync                # update the role files Claude Code reads
```

- Where two rules disagree, the later one wins: BookKit, your rules for all books, then the book's own. The fixed rules of a role, such as quoting exactly, always stay.
- A new rule does not reopen finished reviews. `--again` repeats one with the new rule.
- Do not edit `.claude/agents/`: those files are generated. If you did, your version is saved in `prompts/edited/`, and `book check` says where to put the change.
- Rules you share between computers or get from a publisher go in a [private pack](packs.md), which comes after BookKit and before your own rules.
- Rules for all your books are copied into the role files and run records of each book. Anyone you give the book folder to can read them.

## Wording

```bash
book wording queues             # habits that read as machine-written, with their places
book wording queues --baseline  # your own values, to calibrate the limits
```

Blockers fail the check at any count; densities are per 1000 words against the limit of your style guides. Words you want banned go in the `banned:` list of [a style file of your own](reader-and-style.md#write-a-style-guide-by-hand).

## Figures

Each figure has one source, `figures/<name>.excalidraw`. Use it in a chapter as an image with the same name: `![What it shows](images/queue.png)`.

```bash
book figure import queue.mmd --name queue            # from Mermaid or SVG
book figure draw handoff --about "a task moving from a sender to a worker"
book figures                                         # screen SVG, print SVG and PNG, then the checks
```

The checks report text too small for the page, labels that overflow or overlap, missing characters, things told apart by color only and figures no chapter uses.

## Covers

```bash
book cover concepts            # three to five ideas, from the promise of the book
book cover art <concept>       # the prompt to paste, and the folder for the images
book cover build <concept>     # title, author, back and spine text over the newest image
book cover sheet               # all candidates side by side
book cover import mine.png --for leanpub --ai-art none
```

With `GEMINI_API_KEY` or `OPENAI_API_KEY` set, `cover art` can ask that service for the image. Only the prompt is sent, and the key is never written to the book.

## Sell

For the first upload, see [a Leanpub book in a minute](leanpub.md).

```bash
book advance --book                      # concept, early access, complete, production, published

book leanpub                             # book page, price plan and launch texts
book release leanpub                     # checks, builds, records; you upload

book kdp                                 # dist/kdp/upload/ and KDP's limits
book confirm --proof paperback           # you checked a printed proof
book confirm --proof kindle              # you checked the preview
book release kdp                         # needs a complete book in production, with proofs

book changes --since kdp                 # what changed, and whether the wrap still fits
book edition new --chapters intro,setup  # a new edition of a published book
```

A text you edited is never replaced: a new version lands beside it as `.proposal.md`. `dist/kdp/upload/sheet.md` answers the KDP form in order, including the AI questions, from the recorded origin of each chapter, figure and cover.

## Running unattended

`book next --json` lists the steps for an outside runner, no command waits for input without a terminal, and writes are serialized by a lock. [scripts/nightly-example.sh](https://github.com/Volland/bookkit/blob/main/scripts/nightly-example.sh) runs every step that needs no person.
