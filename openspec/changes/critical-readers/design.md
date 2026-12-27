# Design

## Context

See proposal.md for the motivation. Reviews of chapters are registered in `src/review/register.ts` with their inputs and finding kinds. `src/drafting.ts` already finds the notes that belong to a chapter. A plan and a proposal are not chapters, so a review note with `comments_on` cannot hold objections to them.

External rules:

- **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) binds `[[openspec:acquisitions-review#Report of the objections]]`.

## Goals / Non-Goals

**Goals:** a claim that differs from its note is found; the author hears the hard questions before an editor asks them.

**Non-Goals:** proof that a chapter is right, and a forecast whether a book will sell.

## Decisions

### Facts are compared, not looked up

The fact checker gets the notes and sources of the chapter and reports differences and gaps. What a model remembers is only a reason to ask.

- motivated_by: `[[decisions#A stage answers with data]]`

Rejected: web access for the role. It ends the rule that a role reads only what it is given, and a wrong source found by a model is worse than a gap. More inputs for the technical reviewer: it judges code and explanations, and one role with both scopes does each less well.

### The acquisitions editor reads only the offer

It gets the proposal alone, or the plan with the promise and the readers. A fact that stands in a note and not in the proposal is missing for a publisher too.

- motivated_by: `[[decisions#A workflow chooses reviewers, not gates]]`: its verdict closes no gate.

Rejected: a review note in `reviews/`, which belongs to chapters and would enter triage; and the author's notes as inputs, which hide what the proposal does not say.

## Risks / Trade-offs

- [No finding is read as "checked"] → the role, the skill and the guide say what it means, and the command warns when a chapter has no source.
- [Sources that exist only as PDF are not read] → the guide says so; the dry run lists what is read.
- [A verdict by a model sounds like a decision] → the report names it one reading, and nothing depends on it.
- [A changed note does not reopen a fact check, because a review belongs to the text] → the skill and the guide name `--again`.
