# author-interview Specification

## Purpose

Asks the author about the book, its reader and the style, and turns the answers into the files the tool works with.

## ADDED Requirements

### Requirement: One question at a time

`book interview <topic>` SHALL ask one question about the book, the reader or the style, with its reason and a suggestion where the agent has one. It SHALL repeat a question that waits without a new run. An interview SHALL end when the agent has nothing more to ask or after fifteen questions; `--again` SHALL go on.

#### Scenario: Question that waits

- **WHEN** the command runs twice without an answer
- **THEN** both show the same question and the agent ran once

#### Scenario: No end in sight

- **WHEN** fifteen questions were asked and answered
- **THEN** no further one is asked, and `--again` asks the sixteenth

### Requirement: Nothing is asked twice

The agent SHALL receive the interviews so far, the promise, the audiences, the plan or the chapters, and the lessons. For the book and the reader it SHALL also receive the notes that belong to the book; for the style, the styles in force and the author's sample.

#### Scenario: Known from a note

- **WHEN** a note linked to the book describes a competing title
- **THEN** the agent has that note when it chooses a question

### Requirement: Answers are the author's words

The tool SHALL keep each answer as it was given in `notes/interviews/<topic>.md`. A suggestion SHALL be kept only when the author takes it. Interviews about the book and the reader SHALL be material for the plan and the proposal.

#### Scenario: Suggestion not taken

- **WHEN** the agent suggests an answer and the author gives another
- **THEN** the note holds the author's answer and not the suggestion

#### Scenario: Note edited during a run

- **WHEN** the author changes an answer in the note while the agent is at work
- **THEN** the change is kept, and a result written from the earlier words is reported as such

#### Scenario: Answers feed the plan

- **WHEN** the author answered questions about the book and plans it
- **THEN** the plan role reads the interview

### Requirement: Result of an interview

`--finish` SHALL write an audience or a style guide from the answers, or a promise, and SHALL name what is still open. It SHALL NOT change the config or replace a file that exists. Without an answer it SHALL fail and run no agent.

#### Scenario: Reader

- **WHEN** an interview about the reader is finished
- **THEN** an audience file holds what was answered, a field without an answer is left out, and `book check` passes

#### Scenario: File the author has

- **WHEN** an audience of that name exists
- **THEN** it stays, and the new one is beside it as `.proposal.md`

#### Scenario: Style with a sample

- **WHEN** the style interview got a sample with `--from`
- **THEN** the agent reads the sample at each question, and words the author bans are found by `book wording` once the style is in force

#### Scenario: No answer

- **WHEN** every question was skipped
- **THEN** `--finish` fails and says so

### Requirement: The author takes the result

`--take` SHALL set the promise, make the reader the main one, or add the style after those in force. It SHALL refuse an interview that is not finished.

#### Scenario: New main reader

- **WHEN** the author takes the result about the reader
- **THEN** it is the first and only primary audience in place of the former main reader

### Requirement: Interview at a terminal

At a terminal the command SHALL hold the whole interview, with ways to skip, take the suggestion, finish and stop, and SHALL ask before it uses the result.

#### Scenario: Whole interview

- **WHEN** the author answers, finishes with `/done` and confirms
- **THEN** the result is in use

#### Scenario: Stopped halfway

- **WHEN** the author stops and starts the command later
- **THEN** the waiting question is shown again and nothing else in the book has changed

### Requirement: Offer in a new book

At a terminal `book new` SHALL offer interviews about the book and its reader once the book is created and an agent can run. The default SHALL be no. A book SHALL stay complete when the interview is declined, stopped or fails.

#### Scenario: Accepted

- **WHEN** the author says yes after `book new`
- **THEN** the interview about the book is held, then the one about the reader

#### Scenario: Declined or not possible

- **WHEN** the author presses Enter, or no agent program is installed
- **THEN** no agent runs and the command ends as before

#### Scenario: Interview that fails

- **WHEN** an agent run fails during the interview
- **THEN** the command says so, succeeds, and `book check` passes
