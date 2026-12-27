# acquisitions-review Specification

## Purpose

Raises the objections a publisher could have to the plan or the proposal of a book, while the author can still answer them.

## ADDED Requirements

### Requirement: Objections to an offer

`book plan --review` and `book proposal --review` SHALL have an acquisitions editor read the present plan or proposal and answer with one of the verdicts go on, ask for changes or decline, a reason, and objections with a weight and a question to the author. Plan, proposal and chapters SHALL stay as they are, and no gate SHALL read the verdict.

#### Scenario: Objections to a proposal

- **WHEN** `book proposal --review` runs
- **THEN** the objections are shown and written with those that could decide the offer first, and the proposal is unchanged

#### Scenario: Objections to a plan

- **WHEN** `book plan --review` runs in a book without a proposal
- **THEN** the agent reads the plan, the promise and the readers

#### Scenario: Nothing to read

- **WHEN** the book has no plan or no proposal
- **THEN** the command fails, names the command that writes one, and no agent runs

### Requirement: Only what a publisher sees

For a proposal the agent SHALL receive the proposal and the lessons only. It SHALL NOT receive notes, sources or chapters.

#### Scenario: Fact left in a note

- **WHEN** a note linked to the book holds a fact that the proposal does not
- **THEN** the agent does not receive the note

### Requirement: Report of the objections

The tool SHALL write the answer to `proposal/review-of-plan.md` or `proposal/review-of-proposal.md` with the fingerprint of the text that was read. An objection that quotes words the text does not have SHALL be dropped and counted. A report the author changed SHALL stay, with the new one beside it.

#### Scenario: Quote that is not there

- **WHEN** an objection quotes a sentence the proposal does not have
- **THEN** it is not in the report, and the command says that one was dropped

#### Scenario: Answers in the report

- **WHEN** the author wrote answers into a report and the review runs again
- **THEN** the report is unchanged and the new one is in `proposal/review-of-proposal.proposal.md`

### Requirement: Same text is not read twice

When a report on the same text exists, the command SHALL name it and run no agent. `--again` SHALL run it anyway.

#### Scenario: Second review

- **WHEN** the review runs twice on an unchanged proposal
- **THEN** the agent runs once, and it runs again after the proposal changed
