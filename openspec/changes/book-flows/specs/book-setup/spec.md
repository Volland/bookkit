## MODIFIED Requirements

### Requirement: Setup wizard

`book new <folder>` in an interactive terminal SHALL ask only for the type and publisher where there is a choice, the title, author profile, main reader, style guides, workflow, the start questions of the publisher and, optionally, the promise of the book in one sentence. It SHALL skip each question that an option already answers. Each question SHALL explain its choices in one line and, except the title, SHALL have a default. Files SHALL be written only after the author confirms the summary.

#### Scenario: Answers become the config

- **WHEN** the author answers every question and confirms the summary
- **THEN** the config holds every answer and the new book passes `book check`

#### Scenario: Stopped before the end

- **WHEN** the author stops the wizard before confirming the summary
- **THEN** no file or folder is created

#### Scenario: Answer given as an option

- **WHEN** `book new my-book --title "My Book"` runs in an interactive terminal
- **THEN** the wizard does not ask for the title and shows it in the summary

#### Scenario: Promise left empty

- **WHEN** the author leaves the promise empty
- **THEN** the book is created and the summary shows the promise as open

### Requirement: Workflow choice

A workflow SHALL be a named set of answers in the config: who does each main review and each review the publisher adds. The author SHALL be able to start from one and change single answers. A workflow SHALL NOT remove a review, an approval or any other gate condition. The wizard SHALL offer only workflows that the installed version can run and the publisher offers. `manual`, where people do every review, SHALL always be offered and be the default unless the publisher names another.

#### Scenario: Workflow of a later release

- **WHEN** the installed version has no agent stages and the wizard asks for the workflow
- **THEN** no workflow with agents is offered

#### Scenario: Gates stay

- **WHEN** any workflow is chosen and a chapter has no beta review
- **THEN** `book advance` to editorial fails

### Requirement: Recorded workflow changes

A change of the book type, the publisher, the workflow or early access SHALL need a person at an interactive terminal and SHALL be recorded in the history with the old and new values. `book check` SHALL report one of these settings in the config that differs from the last recorded one. A gate that already passed SHALL stay passed.

#### Scenario: Edited by hand

- **WHEN** someone edits the workflow in the config by hand
- **THEN** `book check` fails and says to confirm it with `book setup`

#### Scenario: Changed halfway

- **WHEN** the workflow changes while a chapter is in beta
- **THEN** the chapter stays in beta and its next gate uses the new workflow

### Requirement: Questions asked when they matter

Every question outside the start SHALL belong to a named group with a moment at which it matters. The tool SHALL have `reviewers`, the names of the people who review, due when the first chapter is drafted. `self` SHALL have `layout`, the page size, interior and paper, due when a chapter is final or a print build exists. `book new --full` SHALL ask every group at the start.

#### Scenario: Everything at the start

- **WHEN** `book new my-book --full` runs in an interactive terminal
- **THEN** every group is asked before the summary and none is open afterwards

### Requirement: Change the setup later

`book setup` SHALL open the summary of an existing book with its current answers, where any answer can be changed and any group opened, and `book setup <group>` SHALL open one group directly. It SHALL show what would change and SHALL write only confirmed changes. Only another publisher SHALL change the stage of the book. It SHALL keep comments and other values of the config, SHALL NOT change a chapter or its stage, and SHALL name each chapter whose next gate now asks for something else.

#### Scenario: Nothing changed

- **WHEN** the author keeps every answer
- **THEN** no file changes

#### Scenario: Comments kept

- **WHEN** the author changes the shops in a config that has comments
- **THEN** only the shops differ and every comment is still there

## ADDED Requirements

### Requirement: Questions about type and publisher

The wizard SHALL settle the book type and the publisher first, because they decide which other questions exist. It SHALL ask for each only when there is more than one to choose, with `technical` and `self` as defaults, SHALL offer only publishers that support the chosen type, and SHALL show both in the summary. `--type` and `--publisher` SHALL answer them. Shops and early access SHALL be start questions of `self` only.

#### Scenario: Only one type to choose

- **WHEN** the installed version has one book type and the wizard runs
- **THEN** it does not ask for the type, and the summary shows `technical`

#### Scenario: Publisher changed in the summary

- **WHEN** the author changes the publisher in the summary
- **THEN** questions the new publisher does not have disappear, and its own start questions are asked

### Requirement: Late changes of type and publisher

`book setup` SHALL refuse another book type once a chapter has reached the milestone drafted. It SHALL accept another publisher at any time when both read the same chapter format and the new one supports the book type, with a recorded reason from the author, and SHALL otherwise refuse it with the reason. A history record without a type or publisher SHALL count as `technical` and `self`.

#### Scenario: Type changed too late

- **WHEN** a chapter is in beta and the author picks another type in `book setup`
- **THEN** the change is refused and the chapter is named

#### Scenario: Publisher with another format

- **WHEN** the author picks a publisher that reads another chapter format
- **THEN** the change is refused, names both formats and changes nothing

#### Scenario: Publisher edited by hand

- **WHEN** someone changes `publisher` in the config of a book whose last record names neither setting
- **THEN** `book check` fails and says to confirm it with `book setup`

### Requirement: State after a change of publisher

Before the author confirms another publisher, `book setup` SHALL show the releases made so far and the conditions that are new. Chapters SHALL keep their stages, passed gates SHALL stay passed and releases SHALL stay in the record. Settings of the former publisher SHALL stay in the config without effect, so they count again when the author goes back. The book SHALL go to the latest stage both publishers have that is not after its present one.

#### Scenario: Publisher with the same format

- **WHEN** a book is in early-access and the author picks a publisher with the same format that has the stages concept and complete, with a reason
- **THEN** the book is in concept, its chapters, releases and shop settings are as before, and the history holds both publishers, both book stages and the reason

### Requirement: Groups follow the publisher

A group of questions SHALL belong to the tool or to a publisher, and SHALL NOT exist in a book with another publisher. A moment that depends on a chapter SHALL be a milestone: where another requirement describes a group with alpha or beta, `drafted` and `readable` SHALL be meant.

#### Scenario: Group of another publisher

- **WHEN** `book setup layout` runs in a book whose publisher does not own that group
- **THEN** it is refused and lists the groups of this book

### Requirement: Answers the flow does not allow

A review the publisher wants from a person SHALL be done by a person in every workflow. When the author changes the type or the publisher, `book new` and `book setup` SHALL ask again for each answer the new one does not allow, such as the workflow or who does a review, before the summary can be confirmed.

#### Scenario: Agent the new publisher does not accept

- **WHEN** an agent does the editorial review and the author picks a publisher that wants it from a person
- **THEN** `book setup` says why, asks for the workflow again and writes nothing before the summary is confirmed
