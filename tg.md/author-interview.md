---
type: Decision
openspec: [author-interview]
---
# Author interview

How the tool asks the author about the book, the reader and the style, and what becomes of the answers.

## The note is the state

Questions and answers are headings and text in `notes/interviews/`. An empty heading is the question that waits, so an interview can stop anywhere and be edited by hand.

- motivated_by:: [[decisions#The author is interviewed, not surveyed]]

[[src/interview.ts#nextQuestion]] and [[src/interview.ts#answerQuestion]]. The reason and suggestion of the waiting question stand in the front matter and go away with the answer, so nothing an agent proposed is later read as a fact.

After a run the note is loaded again and only the new question or result is added, so edits made during the run stay.

In a real run on 2026-12-27 Sonnet answered "all developers" with a request for one person, and put into the files nothing that was not said. What it lacked went to the open questions.

## Terminal and conversation share the steps

The terminal loop calls the same functions as `--answer`, `--skip` and `--finish`, which a skill uses in Claude Code.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

[[src/interview.ts#holdInterview]]. Whether the words given with `--answer` are the author's cannot be checked; the skill asks for them.

## Offered after the book is made

At a terminal `book new` offers the interviews about the book and the reader last, with no as the default and only when an agent can run.

- motivated_by:: [[decisions#Setup asks when it matters]]

[[src/interview.ts#offerInterview]]. It comes after the files are written, so a failed or stopped interview leaves a whole book.

## A result waits to be taken

Finishing writes a file and never the config. Taking it makes the reader the main one, adds the style after the others, or sets the promise.

- motivated_by:: [[decisions#Style guides and audiences are configuration]]

[[src/interview.ts#takeResult]]. A file the author has stays until then, with the new one beside it.
