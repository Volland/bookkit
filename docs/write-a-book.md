# Write a book, step by step

This guide takes one book from an empty folder to the shops. The example is a book about message queues with a chapter called `queues`; use your own names.

You need no agent for any of it. Where one can help, the step says so. Agents need [Claude Code](https://claude.com/claude-code).

| Part | Steps |
|---|---|
| Start | [1. Create the book](#1-create-the-book) · [2. Describe the reader](#2-describe-the-reader) · [3. Collect notes](#3-collect-notes) · [4. Plan the chapters](#4-plan-the-chapters) |
| Each chapter | [5. Outline](#5-outline-the-chapter) · [6. Write](#6-write-the-chapter) · [7. Review](#7-get-it-reviewed) · [8. Finish](#8-finish-the-chapter) |
| The whole book | [9. Sell early](#9-sell-early-if-you-want) · [10. Complete and publish](#10-complete-and-publish) |

**Lost at any point?** Run `book next`. It names the next step of every chapter, who acts and the command to type.

## 1. Create the book

Install Node 22 or later and the programs, then BookKit. On macOS:

```bash
brew install pandoc typst
npm install -g @bookkit/cli
```

Create the book in a terminal:

```bash
book new my-book
cd my-book
```

It asks for a title, your name, the main reader, the shops and who reviews. Press Enter to keep a default, and type `yes` at the end to write the files. You can change every answer later with `book setup`. With Claude Code installed, it then offers to [interview you](reader-and-style.md) about the book and its reader; Enter leaves that for later.

The question about the workflow decides who reviews:

- `manual`: people do every review. This is the default.
- `assisted`: agents do every review, and you decide on what they find.

Two more workflows send the text to an [outside editor](workflows.md#outside-editor).

Now build the empty book, to see that everything works:

```bash
book check
book build all     # PDF, EPUB and the Leanpub copy, in dist/
```

The folder is already a git repository. Commit now, and again after each step you are happy with.

## 2. Describe the reader

Open `audiences/software-engineers.md`, or the file of the reader you chose. Say what this person knows, does and wants. The beta review is done as this reader, so a precise description gives you better findings.

Hard to say? `book interview reader` asks you one question at a time and writes the file from your answers. `book interview book` does the same for the promise, and `book interview style` for a style guide. [Your reader and your style](reader-and-style.md) has examples and every field.

Then write one sentence that says what the reader can do after the book, and enter it as the promise in `book setup`.

## 3. Collect notes

Put one idea in each file in `notes/`:

```markdown
---
type: Idea
---
# At-least-once delivery

A queue may hand over the same message twice, so a consumer has to cope with repeats.

For [[manuscript/book]].
```

The link in the last line says where the note belongs. Link to `[[manuscript/book]]` for now. Once a chapter exists, point its notes to it, such as `[[manuscript/queues]]`: an agent that outlines or drafts the chapter reads the notes linked to it. A link to a chapter that does not exist yet fails `book check`.

A source you want to cite goes in `resources/`, with a `citekey`:

```markdown
---
type: Source
citekey: example2024
title: Queues in Practice
authors: [Ann Example]
year: 2024
---
# Queues in Practice

What a queue promises, and what it does not.
```

## 4. Plan the chapters

A plan is optional, but moving a chapter is cheapest before you write it. Write `notes/outlines/book-plan.md`:

```markdown
# Plan of the book

## part1: Foundations

### 01-introduction: Introduction

- promise: The reader can say when a queue is worth its cost.

Opens with the failure the book repairs.

### queues: Why queues fail

- promise: The reader can name the three ways a queue loses work.
- builds on: 01-introduction
- introduces: At-least-once delivery

Every later chapter repairs one of these failures.
```

`##` is a part and `###` a chapter. The word before the colon is the file name.

**With an agent:** `book plan` proposes the plan from your notes. Edit it as you like.

Then check it, approve it and create the chapters:

```bash
book plan --check
book approve --plan
book plan --apply
```

`--apply` creates only the files that are missing. It never changes a chapter you already have, such as the introduction that came with the book. Copy the promise into that one yourself.

**Without a plan,** add chapters one at a time:

```bash
book add queues --title "Why queues fail"
```

`manuscript/Book.txt` holds the reading order. To move a chapter, move its line and run `book sync`.

Offering the book to a publisher? This is a good moment to write [a proposal](proposal.md).

## 5. Outline the chapter

From here on, you repeat steps 5 to 8 for each chapter. A chapter moves through these stages, and `book advance` moves it one stage when it is ready or tells you what is missing:

```text
idea → outline → draft → alpha → beta → editorial → final
```

First make sure the chapter has a promise at the top of its file:

```yaml
promise: "The reader can name the three ways a queue loses work."
```

Then move it to the outline stage:

```bash
book advance queues                  # idea → outline
```

Fill in `notes/outlines/queues-outline.md`: the sections in order, and what each one has to show.

**With an agent:** `book outline queues` proposes the outline from your notes. Each section names the note it rests on, or asks you a question.

When the outline is right, approve it:

```bash
book approve queues
book advance queues                  # outline → draft
```

## 6. Write the chapter

Write in `manuscript/queues.md`, below the title. The text is Markua, Leanpub's flavor of Markdown.

**With an agent:** `book draft queues` drafts an empty chapter from the approved outline, and `book draft queues --section "Delivered twice"` drafts one section. It writes `TODO(author):` where only you know the answer.

**Code** comes from real files, so it can be run. Mark the lines you want in `code/worker.py`:

```python
# ANCHOR: take
def take(queue):
    return queue.pop(0)
# ANCHOR_END: take
```

Ask for them in the chapter, above an empty code block. The path starts inside `code/`:

````markdown
%% snippet: worker.py#take
```python
```
````

`book sync` fills the block, and fills it again whenever the code changes.

**Citations** use the key of the source note: `[@example2024]`.

**Figures** have one source each in `figures/`; see [figures](workflows.md#figures).

While you write, run these as often as you like:

```bash
book sync                # fill in listings, refresh the dashboard
book check --code        # every problem with file and line; also runs the listings
book build screen        # a PDF to read
```

When the chapter is written, move it on:

```bash
book advance queues                  # draft → alpha
```

That needs 1,500 words with the default style guide, no TODO left and listings that run.

## 7. Get it reviewed

A chapter gets three reviews, in this order:

| Review | Asks | Who, when people review |
|---|---|---|
| `technical` | Is it right? | anybody, you included |
| `beta` | Can the main reader follow it? | somebody else |
| `editorial` | Is it well written? | somebody else |

**When people review,** open a note for the reviewer:

```bash
book review queues --as technical --by "Sam"
```

It creates a file in `reviews/`. Write one line there for each finding, below the example in the file:

```text
comments_on:: [[manuscript/queues]] {kind: "clarity", severity: "major", status: "open", quote: "the exact words", note: "what is wrong"}
```

Close the review when it is complete:

```bash
book review queues --as technical --by "Sam" --finish
```

**When agents review,** one command does both:

```bash
book review queues --as technical
```

**Then decide on the findings.** This part is always yours:

```bash
book triage queues                   # accept, reject or defer each one
```

Now fix what you accepted, in one of two ways:

- **By hand:** change the text, then run `book triage queues --done <finding>`. `book triage queues --list` shows the names.
- **With an agent:** `book apply queues` makes the small changes of accepted findings. `book undo queues <finding>` takes one back.

Move on, and do the same for the next review:

```bash
book advance queues                  # alpha → beta, then beta → editorial
```

**If the text changes after a review,** BookKit says that the review is out of date. When your change does not affect it, confirm it. Otherwise ask for the review again.

```bash
book confirm <review> --reason "only a typo"
```

## 8. Finish the chapter

After the editorial review, check your wording, read the chapter once more and approve the text:

```bash
book wording queues                  # habits that read as machine-written
book approve queues
book advance queues                  # editorial → final
```

A final chapter is meant to stay as it is. To change it, reopen it first:

```bash
book back queues --reason "new example"
```

Go back to [step 5](#5-outline-the-chapter) for the next chapter. You can have several chapters under way at once; `book status` shows them all.

## 9. Sell early, if you want

With three chapters in beta or later, you can sell the unfinished book on Leanpub:

```bash
book advance --book                  # concept → early access
book leanpub --facts                 # price plan, contents and author text, in leanpub/
book release leanpub                 # checks, builds and records the release
```

BookKit uploads nothing. [A Leanpub book in a minute](leanpub.md#put-it-on-leanpub) shows where each file goes.

Without `--facts`, an agent also drafts the selling texts.

## 10. Complete and publish

When every chapter is final:

1. Make the covers; see [covers](workflows.md#covers).
2. For a Kindle edition, install the EPUB checker with `brew install epubcheck`.
3. Run `book advance --book` to reach *complete*, and again to reach *production*. Each time it lists what is missing.
4. For KDP, run `book kdp`. It collects the files to upload and the answers for KDP's form.
5. Order a printed proof and look at the Kindle preview. Then record that you checked them:

   ```bash
   book confirm --proof paperback
   book confirm --proof kindle
   ```

6. Record the release with `book release leanpub` or `book release kdp`, and upload the files.
7. Run `book advance --book` once more to mark the book as published.

After that, `book correct <chapter> --reason "..."` accepts a small fix, and `book changes --since kdp` shows what differs from the book people bought.

## The commands you will use most

| Command | Use it to |
|---|---|
| `book next` | see what to do now |
| `book status` | see every chapter at a glance |
| `book check` | find problems, with file and line |
| `book sync` | refresh listings and reading order |
| `book advance <chapter>` | move to the next stage, or see what is missing |
| `book build all` | make the files |

## When you are stuck

| You see | Do this |
|---|---|
| `no promise` | fill in `promise` at the top of the chapter |
| `the outline is not approved` | read the outline, then `book approve <chapter>` |
| `run ... at an interactive terminal` | the decision is yours; type the command in a terminal yourself |
| `the text changed after it was final` | `book back <chapter> --reason "..."`, then finish it again |
| `code/... does not exist` in a listing | write the path without `code/` in front |
| `claude ... is not installed` | install Claude Code, or do the step by hand |

Next: [workflows](workflows.md) has every option of each step, the [setup guide](guide.md) explains the settings, and [how it works](how-it-works.md) gives the ideas behind them.
