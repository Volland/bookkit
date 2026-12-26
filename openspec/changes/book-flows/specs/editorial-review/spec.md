## MODIFIED Requirements

### Requirement: Reviewer roles

`book review <chapter> --as <role>` SHALL offer the main and extra reviews of the book type and those its publisher adds. In a technical book these are technical, beta, editorial, development, clarity, copy, wording and continuity. Each SHALL have its own scope and SHALL leave the scope of others alone. Without `--by` an agent SHALL do the review; with `--by` a note for a person SHALL be opened. A review of the whole book, such as continuity, SHALL run with `book review --book --as <role>`.

#### Scenario: Copy editor stays in scope

- **WHEN** a chapter has a typo and a weak structure
- **THEN** the copy editor reports the typo only

#### Scenario: Continuity over the book

- **WHEN** the continuity review runs on a book whose chapters 2 and 6 define a term differently
- **THEN** one review names both chapters

#### Scenario: Extra review by a person

- **WHEN** `book review ch01 --as development --by "Ann"` runs in a technical book
- **THEN** a note for Ann is opened, as in the release before this one

## ADDED Requirements

### Requirement: Editorial review has no single agent

A main review that several agent reviews stand in for SHALL NOT be run by an agent under its own name. The command SHALL name the agent reviews to run instead.

#### Scenario: Agent asked for the editorial review

- **WHEN** `book review ch01 --as editorial` runs without `--by` in a technical book
- **THEN** no agent starts, and the command names clarity, then copy
