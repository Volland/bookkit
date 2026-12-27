# Book factory and Archon: research

27 December 2026. BookKit 0.3.0, Archon 0.20.2.

## Recommendation

**Build the factory's core into BookKit as one command, `book work`. Do not build an Archon pack now.**

- The slow part of a book is the author's decisions, not the starting of jobs. In the trial, Archon and a plain script stopped at the same decisions.
- BookKit already has the hard parts: it computes the next step, limits spending, locks the book and refuses approval from a script. What is missing is a loop that keeps going until a person is needed.
- Archon works with BookKit without any change to BookKit. It can be added later for its question inbox and its web console, once a real book shows the need.
- Archon changes fast. Its approval step, which our roadmap was written around, was removed in 0.20.

## The problem worth solving

An author who works on a book in the evening wants two things: the agent work done before they sit down, and one short list of what only they can decide.

Today neither is quite there. The script `scripts/nightly-example.sh` reads the list of steps once and runs one step for each chapter. In the trial, three chapters without any findings needed **six passes** to get from alpha to the author's approval. Run once a night, that is six nights for work that needs no person.

`book improve` does not close the gap either: it stopped after the technical review, with each chapter ready to advance.

## What was tried

A throwaway book with three short chapters, and a stand-in program instead of a real model, so nothing was spent. Archon ran in its own folder with usage data switched off. One workflow of about 25 lines ran the steps of a chapter, asked the author, and checked the book again after each answer.

| Question | Result |
|---|---|
| Can Archon drive BookKit? | Yes. A chapter went from alpha to waiting for the author's approval, with one pause for a decision. |
| What if the author answers "done" without doing it? | Archon asks again. The book does not move, because BookKit is asked and not the answer. |
| Can a workflow approve a chapter? | No. `book approve` refused with exit code 3. |
| Can chapters run side by side? | Not by default: **a paused chapter holds the whole book**, and the next one queues behind it. With `mutates_checkout: false` two chapters ran together, and BookKit's own lock kept the history in order. |
| What if the author decides in the terminal and never answers Archon? | The old question stays in Archon's list. There are then two lists, and one is wrong. |
| What if the same chapter is started twice? | Two questions for one decision. A pack has to prevent this itself. |
| What after a crash? | Killed in the middle of a run, it continued with `archon workflow resume`, and BookKit had no lock left behind. |
| What about Archon's default separate copy (worktree)? | Wrong for a book. It sees only committed files and puts its results on another branch. |

**Not tried:** real models, a full-length chapter, a pause of several days, a restart of the computer, Archon's schedules, and its notifications.

## What Archon would add

| Need | BookKit today | With `book work` | With Archon |
|---|---|---|---|
| Decide the next step | yes | yes | asks BookKit |
| Run until a person is needed | no, one step per pass | **yes** | yes |
| Limit spending | yes | yes | BookKit's limits still count; Archon's run budget does not allow loops |
| Start at night | by hand or cron | cron or launchd | built-in schedules, which use the same system timers |
| List what waits for the author | `book next --for author` | the same, printed at the end | an inbox in a web console |
| Notify a phone or Slack | no | no | yes, with a server running |
| Several books in one view | no | no | yes |
| Another program to install and update | no | no | yes |

Only three rows favor Archon: the inbox, notifications and several books. The first two help an author who is away from the desk. The third needs a second book.

An answer in Archon also cannot finish the job. Triage and approval still happen in a terminal, so a notification says "go to your desk", not "tap to approve".

## The risk of Archon now

- **Speed of change.** Eight releases between 27 November and 19 December. Release 0.20 removed approval gates, and a workflow that still has one does not load. Release 0.21 already has an upgrade page with more breaking changes.
- **Size.** Its scheduling guide alone is about 250 KB of text. An author would have to learn a system made for software teams to run a few commands.
- **Upkeep.** Each change on its side becomes our bug report. For one maintainer that competes with the Manning releases.

In its favor: the MIT license, about 24,000 stars on GitHub, and an active team that closed nearly as many issues as were opened in the last month (968 of 985).

Other runners, such as n8n, GitHub Actions or a scheduled Claude Code session, were not tried. They could start `book work` in the same way, which is one more reason to put the loop into BookKit.

## Proposal

### Step 1: `book work`

```text
book work [chapter] [--dry-run]
```

- Runs every step that needs no person, chapter by chapter, until only the author or an editor can go on.
- Asks for the next step again after each one, and never runs the same step twice for an unchanged text.
- Stops at the spending limits that exist today. Never drafts, approves, sends or publishes.
- Leaves optional reviews out unless the author asks for them.
- Ends with the decisions that wait, shortest first, and exit code 3 when there are any.

The nightly script then becomes one line, and the guide gets a page on running it at night.

### Step 2: use it on a real book

Three chapters from draft to final. Write down:

| Measure | Good sign |
|---|---|
| Evenings that start with finished reviews | most of them |
| Author time per chapter for triage | goes down from chapter one to three |
| Share of findings accepted | above half; below that, better prompts matter more than more runs |
| Cost per chapter | known, and inside the monthly limit |
| Days a decision waited because nobody noticed | this alone decides step 3 |

### Step 3: Archon, only if the book asks for it

Start when decisions wait for days unnoticed, or when two books are in work. Then ship an example with a pinned Archon version, not a supported pack: one workflow that calls `book work`, asks, and checks again. It runs in the live folder, once per book instead of once per chapter, so no question blocks another chapter and none appears twice.

## What stays out

Drafting without the author, approving from a phone, and skipping a review. More text does not help while the author's reading is the limit, and Amazon asks authors to declare AI-generated text.

## Decision needed

Build `book work` as release 0.3.1 before the Manning releases, or after them? Before is better: it is small, every later release gains from it, and the Manning book could be the real book of step 2.

## Appendix: the workflow that was tried

`book-step.js` is a script of about 20 lines that runs the `book next` steps of one chapter and prints what the author has to do.

```yaml
name: book-chapter
description: Moves one chapter until the author is needed, asks, and checks the book again.
mutates_checkout: false      # BookKit has its own lock; without this a pause blocks the book
worktree:
  enabled: false             # work in the real folder
inputs:
  chapter: { required: true }
nodes:
  - id: work
    loop_group:
      max_iterations: 3
      until_bash: 'd=$step.output.done; [ "$d" = yes ]'
      nodes:
        - id: step
          bash: book-step.js "$INPUTS_CHAPTER"
          output_format:
            type: object
            required: [done, ask]
            properties: { done: { type: string }, ask: { type: string } }
        - id: author
          depends_on: [step]
          when: "$step.output.done == 'no'"
          wait:
            attention: "$step.output.ask"
```

## Sources

- Archon's source and documentation at commit `4b8f349` (23 December 2026): [asking for an answer](https://github.com/coleam00/Archon/blob/4b8f349/packages/docs-web/src/content/docs/guides/approval-nodes.md), [triggers and schedules](https://github.com/coleam00/Archon/blob/4b8f349/packages/docs-web/src/content/docs/guides/workflow-triggers.md), [workflow language](https://github.com/coleam00/Archon/blob/4b8f349/packages/docs-web/src/content/docs/reference/workflow-language.md), [upgrading to 0.20](https://github.com/coleam00/Archon/blob/4b8f349/packages/docs-web/src/content/docs/upgrading/0-20.md)
- [Archon releases](https://github.com/coleam00/Archon/releases) and issue counts from GitHub, 27 December 2026
- BookKit: `openspec/specs/unattended-work/spec.md`, `tg.md/roadmap.md`, `scripts/nightly-example.sh`
