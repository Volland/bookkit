# Proposal

## Why

Agents and checks go by the promise, the audience and the style guide, and these are the files authors find hardest to write. The setup asks three short questions about the reader and accepts any answer. Nothing helps with the style, and no guide shows a whole file.

## What Changes

- Add `book interview <book|reader|style>`: an agent asks one question at a time, follows up, and writes the promise, an audience or a style guide from the answers.
- Offer it at the end of `book new`.
- Keep the answers as a note that the plan and the proposal read.
- Add the skill `book-interview` and the guide `docs/reader-and-style.md`.

Out of scope: interviews about single chapters, limits proposed by the agent (`book wording --baseline` measures them), interviews by voice, and an interview the tool asks for at a gate.

## Capabilities

### New Capabilities

- `author-interview`: Asks the author about the book, its reader and the style, and writes the result.

### Modified Capabilities

None.

## Impact

- **Code**: new `src/interview.ts`; `src/commands.ts`, `src/cli.ts`, `src/agents/models.ts`, `src/planning.ts`, `src/check.ts`.
- **Agents and skills**: `agents/book-interview.md`, `skills/book-interview`.
- **Data**: `notes/interviews/<topic>.md`.
- **Schema and dependencies**: none.
- **Docs touched**: `[[author-interview]]`, `[[decisions]]`, `[[constraints]]`, `[[roadmap]]`, and the guides.
- **Binding decisions and constraints**: `[[constraints#Agents write nothing themselves]]`, `[[decisions#A stage answers with data]]`, `[[decisions#Style guides and audiences are configuration]]`, `[[decisions#Stages are skills, the tool owns state]]`.

Requirements added:

- `[[openspec:author-interview#One question at a time]]`
- `[[openspec:author-interview#Nothing is asked twice]]`
- `[[openspec:author-interview#Answers are the author's words]]`
- `[[openspec:author-interview#Result of an interview]]`
- `[[openspec:author-interview#The author takes the result]]`
- `[[openspec:author-interview#Interview at a terminal]]`
- `[[openspec:author-interview#Offer in a new book]]`
