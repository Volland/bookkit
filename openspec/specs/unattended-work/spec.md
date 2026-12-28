# unattended-work Specification

## Purpose

Says what each chapter needs next and lets a script or scheduler do the steps that need no person.

## Requirements

### Requirement: Next steps

`book next [chapter]` SHALL list the next step of each chapter and of the book in reading order, following the chosen workflow: the command to run, the reason, and who acts, one of tool, agent, author or outside editor. A step that waits for a person SHALL show since when. `book status` SHALL show the same steps. The command SHALL change no file.

#### Scenario: Ready for the editor

- **WHEN** a chapter reaches the editorial stage in a book with an outside editor
- **THEN** its next step is the `book send` command with that editor and format

#### Scenario: Waiting for the editor

- **WHEN** a chapter was sent and no file came back
- **THEN** its next step shows who has it and since when

#### Scenario: Waiting for triage

- **WHEN** a review left open major findings
- **THEN** the next step is `book triage`, the actor is the author and the number of findings is shown

### Requirement: Optional reviews

In a workflow with agents `book next` SHALL also suggest a development review before beta and a continuity review of the book once every chapter is final, marked as optional. No gate SHALL wait for them.

#### Scenario: Continuity suggested

- **WHEN** every chapter is final and no continuity review of the book exists
- **THEN** the review is listed as optional and `book advance --book` to complete does not need it

### Requirement: Next steps as data

`book next --json` SHALL print one JSON document with a version number and, for each step, a stable identity, chapter, stage, actor, command, reason and waiting time. `--for <actor>` SHALL keep only the steps of that actor. The identity SHALL stay the same until the chapter's text, stage or findings change.

#### Scenario: Steps for a script

- **WHEN** `book next --json --for agent` runs
- **THEN** only steps an agent can do are listed, each with a command that runs without a question

#### Scenario: Same step, same identity

- **WHEN** the command runs twice and nothing changed
- **THEN** both results hold the same identities

### Requirement: Commands without a person

Without an interactive terminal no command SHALL wait for input. Stage commands SHALL exit 0 when the step is done, 1 when it found a problem, 2 when it could not run and 3 when it waits for a person, and SHALL name the command that person has to run. No option SHALL let a script approve, force or confirm.

#### Scenario: Improvement stops for triage

- **WHEN** `book improve ch03` runs from a script and wording findings wait for the author
- **THEN** it exits 3 and names `book triage ch03`

#### Scenario: Approval from a script

- **WHEN** a script runs `book approve ch03`
- **THEN** it exits 3, names the command and records nothing

### Requirement: One writer at a time

Commands that change a book SHALL hold a lock on it while they write. A second one SHALL wait for a short time and then exit 2 with the name and start time of the first. Agent work in separate copies MAY run at the same time, and only taking over the results SHALL need the lock. A lock left by a stopped program SHALL be recognized and removed. A command that asks the author SHALL NOT hold the lock while it waits for the answer.

#### Scenario: Two reviews at once

- **WHEN** reviews of two chapters run at the same time
- **THEN** both reviews are stored and the history holds both in order

#### Scenario: Lock left behind

- **WHEN** a program was stopped while it held the lock
- **THEN** the next command removes the lock, says so and runs

#### Scenario: Another command is writing

- **WHEN** the author finishes a review, decides on or teaches a lesson, asks for cover art or upgrades the book while another command holds the lock
- **THEN** the command waits, then exits 2 with the name of the other one, and has written nothing

### Requirement: Work is not paid twice

A review step SHALL NOT start an agent again when a current review of the same role, audience and text exists. It SHALL say so and exit 0. `--again` SHALL run it anyway.

#### Scenario: Nightly run on an unchanged chapter

- **WHEN** the technical review of an unchanged chapter is requested a second time
- **THEN** no agent starts and the existing review is named

### Requirement: Spending limits

The config SHALL be able to hold a limit on agent cost for one command and for one calendar month. A command SHALL start no further agent run once a limit is reached, SHALL keep finished work and SHALL exit 3 with the amount. When the cost of a run is not known, a limit on the number of runs SHALL apply instead. `book status` SHALL show the cost of the month.

#### Scenario: Limit reached in a loop

- **WHEN** the second round of `book improve` reaches the limit for one command
- **THEN** no third round starts, the two finished rounds are kept and the amount is shown

#### Scenario: Cost unknown

- **WHEN** the agent program reports no cost
- **THEN** the limit on the number of runs stops the command
