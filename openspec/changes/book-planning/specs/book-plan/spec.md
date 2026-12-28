# book-plan Specification

## Purpose

Plans the parts and chapters of a book before they are written, checks the plan and creates the chapters from it.

## ADDED Requirements

### Requirement: Propose a plan

`book plan` SHALL let an agent propose the parts and chapters of the book and SHALL write the proposal as an outline note that plans the book. It SHALL create no chapter and change no reading order. What the material does not answer SHALL be a marked question to the author in the plan. The command SHALL print the questions and the notes it used.

#### Scenario: First plan

- **WHEN** a new book has a promise, an audience and some ideas, and `book plan` runs
- **THEN** the plan is in `notes/outlines/book-plan.md`, no chapter was added and `book check` passes

#### Scenario: Gap in the material

- **WHEN** the promise needs a topic that no note covers
- **THEN** the plan holds a marked question about it, and the command prints the same question

#### Scenario: Agent fails

- **WHEN** the agent run fails or returns no chapters
- **THEN** the command fails and the book is unchanged

#### Scenario: Plan written during the run

- **WHEN** the author writes a plan while the agent is at work
- **THEN** the author's plan is unchanged and the proposed one is beside it

### Requirement: Content of a plan

A plan SHALL list the chapters in reading order, in parts or without them. Each chapter SHALL have a file name, a title, a promise that says what the reader can do afterwards, the earlier chapters it builds on, the concepts it introduces and the reason for its place. It MAY have a role other than chapter and a target length. The author SHALL be able to write or change all of it by hand.

#### Scenario: Written without an agent

- **WHEN** the author writes a plan by hand in the described form and no agent program is installed
- **THEN** it can be checked, approved and applied like a proposed one

#### Scenario: Line that cannot be read

- **WHEN** a chapter of the plan has a line the tool does not know
- **THEN** `book plan --check` names the line and nothing is dropped from the file

### Requirement: Material of a plan

The agent SHALL receive the promise, the audiences, the adopted lessons for the book, every note and source linked to the book or a chapter, and every idea, claim and note marked as a seed of the book. It SHALL receive no other notes. `--dry-run` SHALL print the list of inputs and start no agent.

#### Scenario: Private note

- **WHEN** a note is neither linked to the book nor marked as an idea, claim or seed
- **THEN** the agent does not receive it

#### Scenario: See the inputs first

- **WHEN** `book plan --dry-run` runs
- **THEN** it lists the files the agent would read, and no agent runs

### Requirement: Plan of a book with chapters

When the book has chapters, the agent SHALL also receive their file names, titles, promises, stages and outlines. The plan SHALL contain every chapter whose stage is later than idea, under its present file name. A proposal without one of them SHALL be a failed run.

#### Scenario: Book in work

- **WHEN** three chapters are drafted and `book plan` runs
- **THEN** the plan holds these three with their file names, and new chapters around them

#### Scenario: Written chapter left out

- **WHEN** the agent returns a plan without a chapter in alpha
- **THEN** the run fails, names the chapter and changes nothing

### Requirement: Revise a plan

`book plan --about "<request>"` SHALL give the agent the present plan and the request of the author. When a plan exists, a new proposal SHALL be written beside it as `book-plan.proposal.md` with a summary of the chapters added, removed, moved and changed. The present plan and its approval SHALL stay. `book plan --take` SHALL put the proposal in its place.

#### Scenario: Split a part

- **WHEN** a plan exists and `book plan --about "split part 2, it is too long"` runs
- **THEN** the present plan is unchanged, the proposal is beside it and the command lists the chapters that moved

#### Scenario: Take the proposal

- **WHEN** the author runs `book plan --take`
- **THEN** the proposal is the plan, the proposal file is gone and the plan has to be approved again

#### Scenario: Nothing to take

- **WHEN** `book plan --take` runs without a proposal
- **THEN** it fails and changes nothing

### Requirement: Plan problems

`book plan --check` SHALL report problems without an agent. Errors SHALL be a missing or repeated file name, a missing promise, a chapter that builds on an unknown or later one, a written chapter that the plan leaves out, an open question and a line it cannot read. Warnings SHALL be a concept introduced by two chapters, a chapter that introduces nothing and a part with one chapter.

#### Scenario: Builds on a later chapter

- **WHEN** chapter 3 builds on chapter 5
- **THEN** the check fails and names both chapters

#### Scenario: Concept introduced twice

- **WHEN** two chapters introduce the same concept
- **THEN** the check warns, names both and still passes

### Requirement: Approve a plan

`book approve --plan` SHALL record the author's approval of the plan as it is, from an interactive terminal only. It SHALL be refused while the plan has errors. After a change to the plan the approval SHALL be out of date. No chapter gate and no book gate SHALL ask for a plan or its approval.

#### Scenario: Approved from a script

- **WHEN** an agent or a script runs `book approve --plan`
- **THEN** it is refused and names the command for the author

#### Scenario: Changed after the approval

- **WHEN** the author approved the plan and then changes a promise in it
- **THEN** the approval counts as out of date, and applying the plan is refused

#### Scenario: Book without a plan

- **WHEN** a book has no plan
- **THEN** its chapters and the book pass the same gates as before

### Requirement: Chapters from the plan

`book plan --apply` SHALL create each part and chapter of an approved plan that the book does not have, with its title, promise and links to the chapters it builds on, in the place the plan gives it. New chapters SHALL start in idea, like those of `book add`. It SHALL NOT delete a file or change a title, a promise or a text that exists, and SHALL list such differences. Running it twice SHALL change nothing the second time.

#### Scenario: New book

- **WHEN** an approved plan has two parts and nine chapters and `book plan --apply` runs in a book with none of them
- **THEN** the reading order holds them as planned, each chapter is in idea with its promise, and `book check` passes

#### Scenario: Chapter left out

- **WHEN** a chapter in idea is no longer in the approved plan
- **THEN** its file and its place in the reading order stay, and the command names it as not planned

#### Scenario: File without a history

- **WHEN** the plan names a new chapter and a file of that name exists without a history
- **THEN** the command stops before it writes anything and names `book add` for that file

### Requirement: Order from the plan

The reading order in `Book.txt` SHALL stay the one that counts. `book plan --apply` SHALL report chapters that stand in another order than in the plan and SHALL NOT move them. With `--order` it SHALL put the planned files into the order of the plan and SHALL keep every file that is not planned after the file it followed.

#### Scenario: Order changed by hand

- **WHEN** the author swapped two chapters in `Book.txt` after the plan was applied and runs `book plan --apply` again
- **THEN** both keep their place and the command names the difference

#### Scenario: Move as planned

- **WHEN** the approved plan moves chapter 5 before chapter 3 and `book plan --apply --order` runs
- **THEN** the reading order follows the plan and a glossary that is not planned is still after the file it followed

### Requirement: Book and plan drift apart

When the book has an approved plan, `book check` SHALL warn about chapters that are not planned, planned chapters that do not exist, and an order or a promise that differs. It SHALL NOT fail for them. Without an approved plan it SHALL say nothing about plans.

#### Scenario: Promise rewritten

- **WHEN** the author changes the promise in a chapter after the plan was applied
- **THEN** `book check` passes with a warning that shows both promises

### Requirement: Plan in the next steps

`book next` SHALL name `book plan` as an optional step while the book has no plan, no chapter is past idea and the workflow uses agents. It SHALL name the approval as an optional step of the author while a plan is not approved, and `book plan --apply` while an approved plan has chapters the book does not have.

#### Scenario: New assisted book

- **WHEN** `book next` runs in a new book with the workflow `assisted`
- **THEN** it lists `book plan` as optional besides the step of the first chapter

#### Scenario: Approved and not applied

- **WHEN** the plan is approved and four of its chapters do not exist
- **THEN** `book next` names `book plan --apply` as a step of the tool

#### Scenario: Book in progress without a plan

- **WHEN** a chapter is in draft and the book has no plan
- **THEN** `book next` does not mention a plan
