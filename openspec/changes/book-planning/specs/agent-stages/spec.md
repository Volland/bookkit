# agent-stages Specification

## ADDED Requirements

### Requirement: Drafting help knows the book

Outline and draft help SHALL receive the approved plan of the book and the outlines of the chapters this one builds on, of the one before it and of the one after it. Without an approved plan they SHALL receive the titles and promises of all chapters in reading order instead, and the command SHALL say so. They SHALL NOT receive the text of another chapter.

#### Scenario: Concept of an earlier chapter

- **WHEN** chapter 4 builds on chapter 2, whose outline explains retries, and `book outline ch04` runs
- **THEN** the agent has the plan and the outline of chapter 2 among its inputs

#### Scenario: Book without an approved plan

- **WHEN** `book outline ch04` runs in a book without an approved plan
- **THEN** the agent receives the titles and promises in reading order, and the command says that no approved plan was used

### Requirement: Content of an outline

A proposed outline SHALL list the sections of the chapter in order. Each section SHALL have a heading, its purpose for the reader, its points and the notes or sources it rests on. A section that rests on none SHALL hold a marked question to the author. An answer that names a note or source the agent was not given SHALL be a failed run. The outline MAY name figures, listings and exercises, and what it leaves to another chapter.

#### Scenario: Section without material

- **WHEN** no note or source covers a proposed section
- **THEN** that section holds a marked question to the author

#### Scenario: Unknown note

- **WHEN** the agent names a note it was not given
- **THEN** the run fails, names the note and leaves the outline unchanged

### Requirement: Outline runs again

When the outline of a chapter already has content, `book outline` SHALL write a new proposal beside it and SHALL leave the present outline and its approval as they are. `--about "<request>"` SHALL give the agent the present outline and the request. `--take` SHALL put the proposal in place of the outline.

#### Scenario: Second proposal

- **WHEN** the author edited the proposed outline and `book outline ch02` runs again
- **THEN** the edited outline is unchanged and the new one is in `notes/outlines/ch02-outline.proposal.md`

#### Scenario: Revision on request

- **WHEN** `book outline ch02 --about "start with the failure, not the theory"` runs
- **THEN** the agent receives the present outline and this request, and the proposal is written beside it

#### Scenario: Proposal taken

- **WHEN** a proposal exists and `book outline ch02 --take` runs
- **THEN** it replaces the outline, the proposal file is gone and an earlier approval is out of date

### Requirement: Draft one section

`book draft <chapter> --section "<heading>"` SHALL draft one section of the outline into a chapter in draft, in the place the outline gives it. The agent SHALL receive the text the chapter already has. The command SHALL refuse a section that has text and SHALL change no other section. The chapter SHALL then be recorded as AI-generated. Without `--section` a draft SHALL still need an empty chapter.

#### Scenario: Section between written ones

- **WHEN** the author wrote the first and third section and `book draft ch02 --section "Backpressure"` runs for the second
- **THEN** the draft stands between them, both are unchanged and the chapter is recorded as AI-generated

#### Scenario: Section has text

- **WHEN** the named section already holds prose
- **THEN** the command is refused, no agent runs and the text is unchanged

#### Scenario: Heading not in the outline

- **WHEN** the heading is not in the outline
- **THEN** the command is refused and lists the sections of the outline that have no text yet
