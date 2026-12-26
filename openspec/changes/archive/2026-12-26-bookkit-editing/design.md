## Context

See proposal.md for the motivation. The foundation provides stages, gates, styles, audiences, the graph and history. The author's `ai-tells.py` measures wording habits, calibrated on a publisher's report about four chapters. It reads AsciiDoc, while our chapters are Markua. Its patterns are the author's work, but its list of banned words comes from the publisher's style manual and is not ours to ship.

External rules: **Publisher guidance is not redistributed** (`[[constraints#Publisher guidance is not redistributed]]`) binds `[[openspec:wording-gate#Measured habits]]` and every role instruction. **AI-generated text is declared to KDP** (`[[constraints#AI-generated text is declared to KDP]]`) binds `[[openspec:agent-stages#Origin of text]]`.

## Goals / Non-Goals

**Goals:** findings a person can trust, trace and refuse; edits that can be undone one by one.

**Non-Goals:** a verdict on who wrote a text, and evasion of detectors. The aim is prose with the author's substance.

## Decisions

### Roles are agent files, stages are skills

One Markdown file per role in `agents/` and one skill per stage in `skills/`. `book new` and `book upgrade` install them into the book's `.claude/` folder. The command line starts the same skill through Claude Code's non-interactive mode.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

Rejected: separate prompts for each way of running, which would drift.

### Work in a copy, accept by comparison

A stage runs in a temporary copy that holds only what its role may read. The tool then compares the copy with the book, takes over changes in allowed places and rejects the run otherwise. For a beta reader the copy ends at the current chapter, so it cannot read ahead. In a conversation the skill starts the same runner instead of reading the book folder itself, so both ways have the same limits.

- motivated_by: `[[decisions#Edit authority depends on the change]]`

Rejected: trusting instructions such as "do not read chapter 5".

**As built:** the run has no tools at all and returns JSON, so there is no copy to compare: the tool writes the allowed places itself. See `[[decisions#A stage answers with data]]`.

### Findings as checked data

A reviewer returns JSON. The tool checks its shape, finds each quote in the chapter, drops findings without a match and writes the `BookReview` note, with the model, the run and the audience it was read as. The file stores the kinds of the ontology, and one table maps them to mechanical, wording, structure and factual. A finding's identity is a hash of role, kind and normalized quote, which lets a rejected one be recognized until the passage changes.

- motivated_by: `[[decisions#Two-layer graph with feedback memory]]`

### Eddie Doc reads, the tool decides

One adapter in `src/external` calls the `eddie` program and reads its JSON. Nothing else knows about it. Work is divided like this:

| Step | Done by |
|---|---|
| Write the PDF or Word file | the build; Word is a new Pandoc target used only here |
| Read marks and find their place | `eddie open` and `eddie list --json` |
| Findings, triage, gates | the tool, in the `BookReview` note |
| Change the manuscript | `book apply` |
| Put answers on a PDF | `eddie reply` and `eddie stamp` |

`eddie` never sees the manuscript. It gets a copy of the cleaned text that was sent, with anchors off, because its `// eddie:` lines are AsciiDoc comments and would print in Markua. The tool then finds each quote in the current chapter with the code that places agent findings. Matching against the sent text means that edits made while the editor read cannot confuse Eddie Doc, only the second step, which reports what it cannot place.

The `BookReview` note is the only place for decisions. `book reply` writes them into Eddie Doc's record just before it makes the PDF and never reads them back. `eddie apply` is not used, since it would skip triage and the edit rights.

A test on 2026-12-26 with Eddie Doc 1.5.0 and a short Markua sample placed two Word comments and two tracked changes on the right lines and kept bold markup. Marked PDFs and full chapters are not tested yet; task 4.1 does that before anything is built on it.

- motivated_by: `[[decisions#Edit authority depends on the change]]`

Rejected: reading PDF and Word marks in this tool, which would repeat Eddie Doc; using Eddie Doc's own review state for gates, which would give two answers to one question; and a live link to Google Docs, since Google Docs exports Word files with comments.

### Steps are computed, not stored

`book next` is a function of files the tool already has: stages, workflow, reviews, sendings and limits. There is no queue file that could disagree with the book. The identity of a step is a hash of chapter, action and the fingerprints it depends on, so an outside runner can tell a new step from one it has already seen.

The lock is one file in `.book/` with process id, host and time. Agents work in copies, so only taking over a result needs it. Monthly cost is the sum of the run records, which already hold cost and date.

- motivated_by: `[[decisions#Outside runners sit on top of the tool]]`

Rejected: a queue, scheduler and web console in this tool, which Archon already has, and an option that lets scripts approve, which would empty the gates of meaning.

### Clarity, then copy

By agents, the editorial review is two passes. Clarity changes sentences, so copy reads after its changes were applied. Accepted changes never make a review stale, since `book apply` touches only mechanical and wording findings and the author has seen or allowed each one; the order of the two passes is the only exception. Structure must be settled earlier, so development is suggested before beta, and continuity is suggested once for the finished book. Both stay out of the gates, because a workflow chooses reviewers and adds no gate of its own.

- motivated_by: `[[decisions#Clarity then copy is the editorial review]]`

Rejected: copy alone, which lets unclear passages through, and all five roles on every chapter, which costs most and gives the longest triage.

### Marks are weighed by what they ask

Marks carry no severity, so the kind of mark sets it. A comment asks something and must be answered, so it is major. A tracked change is a proposal the author can take or leave, so it is minor. Wording from an editor is never applied without acceptance, `--auto wording` included.

Rejected: guessing the severity with a model, which would make a gate depend on a guess.

### Edits by exact replacement

A rewriter returns the old text and the new text for each finding. The tool applies it only when the old text occurs once and stores the reverse change. An improvement round is measured before and after, and reverted when a measure crosses its limit or moves further over it. Without `--auto wording` the loop is one round that ends at triage, because wording edits belong to the author.

Rejected: letting the agent rewrite the whole chapter, which hides changes nobody asked for.

### Wording measures are plain code

The measures are regular expressions and counts on prose, ported to TypeScript with the same names. Only the counting rules are ported; finding prose in Markua is new code. The author's banned words move to a private style file. Triplets are a new measure without a counterpart in the script. No model decides this gate, so it gives the same result every time.

- motivated_by: `[[decisions#Style guides and audiences are configuration]]`

### Origin of text is recorded, not guessed

The runner sets the chapter's `origin` when it takes over text. A drafting stage sets AI-generated, and an applied wording change sets edited with AI. The value only moves towards AI-generated; the author can correct it with a reason.

- motivated_by: `[[constraints#AI-generated text is declared to KDP]]`

Rejected: asking once before upload, when nobody remembers which chapter was drafted how, and measuring how much of a draft was rewritten, since KDP counts edited AI text as AI-generated.

## Open Questions

- The default spending limits. They ship as provisional values (5 USD a command, 30 a month, 20 runs) and are to be set from the cost of runs on the pilot book, which does not exist yet.

## Risks / Trade-offs

- [A nightly run spends more than expected] → limits per command and per month are set by default, and unchanged text is not reviewed twice.
- [Eddie Doc is made for AsciiDoc] → it gets cleaned text with anchors off; Markdown support is added in Eddie Doc itself when task 4.1 shows a gap.
- [Eddie Doc changes its JSON] → one adapter, a minimum version and recorded sample output in the tests.
- [An editor's file with many comments makes triage long] → comments on one place are grouped, and severity can be lowered in triage.
- [Reviewers praise or nitpick] → severity has written definitions per role, and a fixture chapter with planted defects tests each role before a release.
- [Costs grow with rounds] → three rounds by default, cost shown per run, and a dry run that prints the size of the input.
- [Limits push writers to game numbers] → rhythm only informs, and the wording editor may answer with a question to the author.
