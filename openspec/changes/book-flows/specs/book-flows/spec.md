# book-flows Specification

## Purpose

Describes how a kind of book is made and how a publisher takes it, as two choices the rest of the tool reads.

## ADDED Requirements

### Requirement: Type and publisher

Every book SHALL have one book type and one publisher, stored in the config as `type` and `publisher`. A publisher SHALL name the book types it supports, and a pair it does not support SHALL be a config error that lists the supported types. The workflow SHALL stay a third choice that says only who does each review. A name the installed version does not know SHALL be a config error that lists the known ones.

#### Scenario: Unknown publisher

- **WHEN** the config names a publisher the installed version does not have
- **THEN** `book check` fails with the line and the publishers it knows, and no command that needs the config runs

#### Scenario: Pair that is not supported

- **WHEN** the config joins a publisher with a book type it does not support
- **THEN** `book check` fails with the line and lists the types this publisher supports

### Requirement: Technical and self-published by default

A book without these settings SHALL be a `technical` book with the publisher `self`. For such a book the stages, reviews, gates, questions, outputs and agent instructions SHALL be those of the release before this one, with one exception: `book next` SHALL name a failing figure check before it asks for the approval.

#### Scenario: Older book

- **WHEN** a book made with an earlier release has neither setting and is upgraded
- **THEN** `book check`, `book status` and `book next` report the same stages, findings and steps as before, and no chapter or review counts as changed

#### Scenario: New book without a choice

- **WHEN** `book new my-book --title "My Book" --profile me --yes` runs
- **THEN** the config holds `type: technical` and `publisher: self`

#### Scenario: Figure fails before the approval

- **WHEN** a chapter in editorial has a failing figure and no approval, and meets every other condition
- **THEN** `book next` names `book figures --check` and not `book approve`

### Requirement: What a book type decides

A book type SHALL name the chapter stages between draft and final, the stage that stands for each milestone, its reviews, the conditions of each chapter gate, the reviews that are only suggested, which review an outside editor does, and the default reader and style. Every command that shows, asks for or checks a stage or a review SHALL take it from the type and the publisher.

#### Scenario: Technical book

- **WHEN** a technical book is created
- **THEN** its chapters go through idea, outline, draft, alpha, beta, editorial and final, with technical, beta and editorial as main reviews and development, clarity, copy, wording and continuity as extra ones

### Requirement: Main and extra reviews

A book type SHALL divide its reviews into main and extra ones. The workflow SHALL give each main review to a person or an agent. The type SHALL say whether the author may write it and which agent reviews stand in for it. An extra review SHALL run only when somebody asks for it, when a gate needs it or as a suggestion.

#### Scenario: Review the type does not have

- **WHEN** `book review ch01 --as facts --by "Ann"` runs in a technical book
- **THEN** it is refused and names the main and extra reviews of a technical book

### Requirement: Stages every type has

The chapter stages of every book type SHALL start with idea, outline and draft and SHALL end with final. A type SHALL choose only the stages between draft and final. Front and back matter SHALL move from draft to final in every type. The first book stage of every publisher SHALL be concept.

#### Scenario: Chapter added in another type

- **WHEN** `book add ch02` runs in a book of a type with its own stages between draft and final
- **THEN** the chapter starts in idea, its outline can be approved in outline, and a glossary added with `--role` starts in draft

#### Scenario: Type without an outline

- **WHEN** a book type is added to the tool whose stages do not start with idea, outline and draft
- **THEN** the tests of the tool fail and name the type

### Requirement: Milestones of a chapter

Every book type SHALL say which stage is `drafted`, the first with a complete draft, and `readable`, the first meant for readers other than the author and reviewers. The milestone `final` SHALL be the stage final. They SHALL be three different stages after draft, in this order. A publisher SHALL refer to chapter stages only by milestones and to the closing review only as that of the outside editor. In a technical book `drafted` SHALL be alpha and `readable` SHALL be beta.

#### Scenario: Early access by milestone

- **WHEN** a self-published book asks how many chapters are ready for early access
- **THEN** it counts the chapters in the readable stage of the book type or later, which is beta in a technical book

#### Scenario: Publisher names a stage

- **WHEN** a publisher is added to the tool whose conditions name the stage `beta`
- **THEN** the tests of the tool fail and name the publisher and the stage

### Requirement: What a publisher decides

A publisher SHALL name the book types it supports, the chapter format, the outputs of `book build`, the book stages with their gates, the stages that allow corrections, the stage before which overrides are confirmed, the places a release can go to, the workflows it offers with their default, its setup questions, and how a file for an outside reader is made. Questions about shops, prices, covers and page layout SHALL belong to `self`.

#### Scenario: Self-published book

- **WHEN** a book has the publisher `self`
- **THEN** its chapters are in Markua, it can be built as print, screen, EPUB and Leanpub copy, and the setup asks for shops and early access

### Requirement: Reviews a publisher adds

A publisher MAY add reviews and conditions to a chapter milestone or a book gate, and MAY ask that a review is done by a person. Its conditions SHALL come before those of the book type, and it SHALL NOT remove one of them.

#### Scenario: Publisher adds a review

- **WHEN** a publisher adds a development review by a person to the milestone readable
- **THEN** the gate to that stage needs it besides the reviews of the book type, and `book flow` shows that the publisher asks for it

#### Scenario: Agent where the publisher asks for a person

- **WHEN** the config names an agent for a review the publisher wants from a person
- **THEN** `book check` fails with the line and names the publisher

### Requirement: Commands a publisher offers

A publisher SHALL name the groups of commands that make sense for it, such as shops, covers, prices and editions. A command outside these groups SHALL be refused with the reason, SHALL change nothing, and SHALL NOT be suggested by `book next` or `book status`.

#### Scenario: Command of another publisher

- **WHEN** `book leanpub` runs in a book whose publisher does not offer shops
- **THEN** it is refused, says that this publisher sells the book, and no file changes

### Requirement: Conditions name the next action

Every gate condition SHALL say, when it is not met, the reason, who acts, the command that helps and, when it waits for a person, since when. For a chapter without findings that wait for triage or a fix, `book next` SHALL take its step from the first unmet condition in the order of the gate, so a condition added by a type or a publisher needs no change in `book next`.

#### Scenario: Condition of a publisher

- **WHEN** a condition that only one publisher has is the first unmet one
- **THEN** `book next` shows its reason, actor and command

#### Scenario: Findings come first

- **WHEN** a chapter has an open major finding and an unmet condition
- **THEN** its next step is `book triage`

### Requirement: Steps of a book gate

A condition of a book gate that only waits for chapters SHALL give no step, because the steps of the chapters are listed. A condition MAY be left to `book advance --book`, and one that builds files SHALL be. `book next` SHALL NOT run such a condition. It SHALL name `book advance --book` when every other condition of the gate is met and, where one was left out, every chapter is final.

#### Scenario: Waiting for chapters

- **WHEN** two of three chapters needed for early access are readable
- **THEN** `book next` lists the steps of the chapters and none for the book

#### Scenario: Ready for early access

- **WHEN** three chapters are readable, others are drafts and the limit is three
- **THEN** `book next` names `book advance --book`

#### Scenario: Production gate is not built

- **WHEN** a self-published book is complete, every chapter is final and `book next` runs
- **THEN** it names `book advance --book`, builds nothing and changes no file

### Requirement: Reviews register their role

A review SHALL be registered once with its name, its reviewer, what an agent reads for it, which of the finding kinds of the tool it may give, whether it reads a chapter or the whole book, and the review stage of the schema closest to it. A type or a publisher SHALL be able to use a registered review and SHALL NOT need another list to be changed. The review note SHALL hold the name of the review in `role` and that schema stage in `stage`, and the tool SHALL go by `role`.

#### Scenario: Review of a new type

- **WHEN** a type uses a registered review `facts` and an agent does it
- **THEN** the review runs with the inputs and finding kinds registered for it, and a graph query for the role `facts` finds it

### Requirement: Stages known to the graph

The schema that comes with the tool SHALL list every chapter stage, book stage and schema stage of a review that the types and publishers of the installed version use. It SHALL stay the unchanged ontology of the pinned Typed Graph release, so a new stage SHALL be added there first. `book check` SHALL report a stage that the flow of the book does not have.

#### Scenario: Schema behind the flow

- **WHEN** a type or a publisher with a new stage is added and the schema does not list it
- **THEN** the tests of the tool fail and name the stage

### Requirement: Schema files in an upgrade

`book upgrade` SHALL bring the schema files of the tool in a book up to date. It SHALL NOT change schema files the author added, and SHALL keep and name a file of the tool that was edited by hand.

#### Scenario: Schema file edited by hand

- **WHEN** the author edited `Types/book-types.md` and upgrades the book
- **THEN** the file is unchanged and the upgrade names it

### Requirement: Chapter format

Every command SHALL read and change chapters through the format of the publisher, which gives blocks with their kind and lines, the text a reader sees and the text a fingerprint covers, and replaces a passage inside one block. Notes SHALL stay Markdown. For Markua the counts, fingerprints and changes SHALL be those of the release before this one.

#### Scenario: Fingerprints stay

- **WHEN** a book with reviews and final chapters is opened with this release
- **THEN** every review and every final chapter counts as before

### Requirement: Rules no flow removes

No type or publisher SHALL change these rules, and tests SHALL check every shipped pair against them:

- Final needs the author's approval of the current text and passing wording and figure checks.
- One review before final is by another reader, or by an agent where the workflow says so.
- A review counts only for the text it read, with blocker and major findings settled.
- An override needs the author's reason, confirmed again before the book is published or accepted.

#### Scenario: Weak definition

- **WHEN** a book type is added to the tool whose final gate does not ask for the author's approval
- **THEN** the tests of the tool fail and name the type and the missing rule

### Requirement: Show the flow

`book flow` SHALL print, for the current book, its type, publisher and workflow, the chapter stages with the conditions of each gate and whether the type or the publisher asks for them, who does each review, and the book stages with their conditions. Where no person other than the author reads a chapter before final, it SHALL say so. It SHALL change no file. `--json` SHALL print the same as data.

#### Scenario: Flow at a glance

- **WHEN** `book flow` runs in a technical book with the workflow `assisted-editor`
- **THEN** it shows that the beta gate needs a technical review by an agent and the final gate an editorial review by a person

#### Scenario: Only agents read

- **WHEN** `book flow` runs in a technical, self-published book with the workflow `assisted`
- **THEN** it says that no other person reads the chapters before they are final
