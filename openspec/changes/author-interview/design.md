# Design

## Context

See proposal.md for the motivation. A stage returns data once and has no tools, so an interview is a run for each question. `src/planning.ts` already gives every note that links to the book to the plan.

External rules:

- **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) binds `[[openspec:author-interview#Result of an interview]]`.

## Goals / Non-Goals

**Goals:** a reader and a style precise enough to change what agents write; no answer is lost.

**Non-Goals:** deciding for the author, and a complete questionnaire.

## Decisions

### The author is interviewed, not surveyed

One run for each question, with all answers and notes as input, so the next question can follow up.

- motivated_by: `[[decisions#A stage answers with data]]`
- motivated_by: `[[decisions#Style guides and audiences are configuration]]`

Rejected: a fixed list of questions, which cannot follow up. All questions in one run, which is cheaper and is a survey again.

### The answers are a note

Questions are headings, answers are the text below. Suggestions are not kept unless taken.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

Rejected: a hidden file for the state, which the author cannot correct and the plan does not read.

## Risks / Trade-offs

- [Each question costs a run and some seconds] → at most fifteen, and the limits of the config hold for the whole interview at a terminal.
- [An agent answers in the author's place through the skill] → the skill forbids it; the note shows every answer.
- [A suggestion is taken without thought] → the agent leaves it empty where only the author can know.
