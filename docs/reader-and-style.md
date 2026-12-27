# Your reader and your style

Two small files decide what agents and checks go by: an audience says who reads the book, a style guide says how you write. Write them by hand, or let `book interview` ask you.

## Let the tool interview you

```bash
book interview book      # problem, promise, competition, why you
book interview reader    # one reader, what they know and need
book interview style --from my-best-post.md   # how you want to sound
```

`book new` offers the first two once the book is made. An agent asks one question at a time, follows up on vague answers and recommends one where it can give a reason. It reads your notes first and does not ask what they answer.

| You type | What happens |
|---|---|
| an answer | it is saved in your words, and the next question follows |
| Enter | the question is skipped |
| `=` | the suggestion becomes your answer |
| `/done` | the result is written from the answers so far |
| `/stop` | everything is kept; the same command goes on later |

At the end you see the result and what is still open, and decide whether to use it:

| Topic | Result |
|---|---|
| `book` | the promise in `book.config.yaml` |
| `reader` | a file in `audiences/`, as the main reader |
| `style` | `styles/my-voice.md`, after your other styles |

A file you already have is never replaced without your yes. Your answers stay in `notes/interviews/`, where you can edit them. `book plan` and `book proposal` read those about the book and the reader, so an answer about a competing title or about you is not lost.

Each question is one agent run and needs [Claude Code](https://claude.com/claude-code) or a [local model](workflows.md#models-claude-local-or-both). Inside Claude Code, use the skill `/book-interview`.

## Describe a reader by hand

Save this as `audiences/platform-engineers.md`:

```markdown
---
type: Audience
level: intermediate
priority: primary
goal: Run a queue in production without losing work.
---
# Platform engineers

**Knows:** Linux, one cloud provider, how to read logs and metrics.

**Does not know:** how a broker decides that a job is lost.

**Does:** keeps services running for other teams and is on call.

**Wants:** settings that are safe to copy, and what breaks when they are wrong.
```

| Field | What it holds |
|---|---|
| `type` | always `Audience` |
| `level` | `beginner`, `intermediate`, `advanced` or `mixed` |
| `priority` | `primary` for the main reader, `secondary` for every other |
| `goal` | what this reader wants to be able to do |

The text below is free. "Knows" and "Does not know" matter most: they tell an agent what to skip and what to explain.

Then name the file in `book.config.yaml`, the main reader first:

```yaml
audiences: [platform-engineers, newcomers]
```

Exactly one audience is `primary`. Plan, outlines, drafts and the proposal are written for your readers, and the beta review by an agent reads as one of them.

## Write a style guide by hand

Save this as `styles/my-voice.md`:

```markdown
---
type: StyleGuide
banned: [leverage, seamless]
limits:
  em_dashes: 1
---
# My voice

- Open with a problem from real work, not with a definition.
- Address the reader as "you".
```

- **The rules** are for agents that draft and review. Write one instruction per line that somebody could check.
- **`banned`** lists words the wording check never lets pass.
- **`limits`** says how often a habit may occur in 1,000 words. A chapter over a limit cannot become final.
- **`allow`** lists words another of your styles bans and this one permits.

Name it after the styles it builds on. A later one overrides the same limit of an earlier one:

```yaml
styles: [technical, my-voice]
```

### The limits

| Limit | What it counts |
|---|---|
| `em_dashes` | em dashes |
| `contrast_formulas` | "it is not X, it is Y" |
| `aphorisms` | short sentences in two halves around a semicolon |
| `stock_phrases` | "it is worth noting", "robust", "plays a key role" |
| `filler_links` | "needless to say", "at the end of the day" |
| `instant_answers` | a question answered in the next words |
| `question_runs` | three questions in a row |
| `repeated_openers` | three sentences in a row that begin with the same two words |
| `mirrored_pairs` | two short sentences in a row, built alike |
| `short_paragraphs` | paragraphs of one sentence |
| `triplets` | lists of three |
| `this_openers` | sentences that begin with "This is" or "This shows" |

You need not guess the numbers. Take a chapter that sounds like you:

```bash
book wording queues --baseline
```

It writes `styles/baseline-queues.md` with the values of that chapter. Copy those you want into your own style.

## See what they do

```bash
book check              # a missing file, or two primary readers
book wording queues     # banned words and limits, with their lines
book style              # the rules in force, and where each limit comes from
```
