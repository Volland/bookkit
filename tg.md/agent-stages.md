---
type: Decision
openspec: [agent-stages]
---
# Agent stages

How work by agents runs: one definition per role, only the files the role may read, a record of each run and of who wrote the text.

## One runner for every stage

Each role starts from a file in `agents/`, joined with its layers, and every run goes through the same code, from the command line and from the skills installed into a book.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

[[src/agents/runner.ts#runStage]] and [[src/agents/runner.ts#installStages]]. What a role is told is in [[role-instructions]]. The runner hands the prompt to one of two adapters, see [[agent-models]]. A skill calls `npx --no-install book`, so a book without the tool never fetches an unrelated package.

## A run sees a copy and returns data

A stage runs in a temporary folder that holds only its inputs, with no tools, and answers with JSON that the tool checks and writes itself.

- motivated_by:: [[decisions#Edit authority depends on the change]]

A stopped run leaves the book as it was. Each run is kept in `.book/runs/` with its prompt, model and cost.

Rejected: letting the agent edit a copy of the book and comparing the copies afterwards. An answer as data needs no comparison and cannot touch what it was not asked for.

## Drafting never invents

Outline and draft help use the notes and sources linked to the chapter, mark each gap with a question to the author, and say which notes they used.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

[[src/drafting.ts#draftStage]]. A real run on 2026-12-26 put a story named in a note into the outline as a question and wrote none.

## Origin of text

A chapter records whether its text is the author's, edited with AI, or generated, and the record only moves towards generated unless the author corrects it.

- motivated_by:: [[decisions#Origin of text is recorded]]

[[src/review/store.ts#raiseOrigin]].
