## ADDED Requirements

### Requirement: Workflows with agents and editors

The setup wizard SHALL also offer three workflows. In `assisted`, agents do every review. In `editor`, people do every review and an outside editor does the editorial one. In `assisted-editor`, agents do the technical and beta reviews and an outside editor does the editorial one. The default SHALL stay `manual`. The program list SHALL name the agent program and Eddie Doc for the workflows that need them.

#### Scenario: Agents first, editor last

- **WHEN** the author chooses `assisted-editor`
- **THEN** the config asks an agent for the technical and beta reviews and a person for the editorial review

#### Scenario: One answer changed

- **WHEN** the author starts from `assisted` and sets the beta review to a person
- **THEN** the config keeps agents for the other reviews and the summary shows the workflow as changed

#### Scenario: Eddie Doc missing

- **WHEN** the author chooses `editor` and Eddie Doc is not installed
- **THEN** the wizard shows how to install it, the book is created and `book check` warns

### Requirement: File format for editors

The group `reviewers` SHALL also ask in which format each outside editor gets the text, PDF or Word, with Word as the default. Only people the workflow needs SHALL be asked for.

#### Scenario: Editor named later

- **WHEN** the first chapter of a book with the workflow `assisted-editor` reaches alpha
- **THEN** `book status` names `book setup reviewers`, which asks for the editor's name and format and for no technical or beta reviewer

### Requirement: Spending choices

When a workflow with agents is chosen, the wizard SHALL ask at the start for the cost limits of one command and of one month. Both SHALL have a default, and choosing no limit SHALL need a clear answer.

#### Scenario: Agents without an answer

- **WHEN** a book is created with a title, a profile and `--yes --workflow assisted`
- **THEN** the config holds the default limits
