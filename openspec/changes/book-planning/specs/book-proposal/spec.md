# book-proposal Specification

## Purpose

Writes, checks and builds the proposal an author sends to a publisher to offer a book, without inventing a fact about the market or the author.

## ADDED Requirements

### Requirement: Proposal after a form

`book proposal` SHALL write `proposal/book-proposal.md` with the sections of a form, in its order. The form SHALL be `proposal/form.md` of the book, else the one in the author's config folder, else the general form of the tool. A form SHALL be Markdown with one heading for each section and the question under it. The command SHALL name the form it used. The tool SHALL ship no form of a publisher.

#### Scenario: General form

- **WHEN** a book has no form of its own and `book proposal` runs
- **THEN** the proposal has sections for the idea, the readers, the need, competing titles, contents, chapter summaries, the author, marketing, the schedule and the state of the manuscript

#### Scenario: Form of a publisher

- **WHEN** the author saved the questions of a publisher as `proposal/form.md`
- **THEN** the proposal has exactly these headings in this order, and each section answers its question

#### Scenario: Form without headings

- **WHEN** the form has no heading
- **THEN** the command fails, says how a form is written, and no agent runs

### Requirement: Facts filled by the tool

A form MAY hold placeholders for the title, the promise, the readers, the contents, the chapter summaries, the author's bio and the state of the manuscript. The tool SHALL fill them from the config, the approved plan or else the chapters, and the author profile, without an agent. An unknown placeholder SHALL be an error that lists the known ones.

#### Scenario: Contents from the plan

- **WHEN** the plan is approved and has chapters that do not exist yet
- **THEN** the contents list all planned parts and chapters in the order of the plan

#### Scenario: State of the manuscript

- **WHEN** two chapters are in beta and one is a draft
- **THEN** the proposal shows these stages and the present number of words

#### Scenario: Empty bio

- **WHEN** the author profile has no bio
- **THEN** the section holds a marked question to the author and no text about the author

### Requirement: Claims need a source

For the remaining sections the agent SHALL receive the promise, the readers, the plan, the author profile, the lessons, and the notes and sources linked to the book. It SHALL name the notes and sources each section rests on. Competing titles, market numbers, sales, dates and facts about the author SHALL come only from them. Otherwise the section SHALL hold a marked question. A named source the agent was not given SHALL be a failed run.

#### Scenario: No note on competing titles

- **WHEN** no note or source names a competing book
- **THEN** the section asks the author for the titles and names none

#### Scenario: Competing title in a note

- **WHEN** a note linked to the book describes a competing title
- **THEN** the section may use it, and the command lists that note as used for the section

#### Scenario: Source that was not given

- **WHEN** the agent names a source that was not among its inputs
- **THEN** the run fails, names it and changes nothing

### Requirement: Proposal runs again

When the proposal exists and the author changed it, a new run SHALL write its text beside it as `book-proposal.proposal.md` and leave the author's text as it is. `--section "<heading>"` SHALL limit a run to one section and SHALL give the agent the present text of the others. A section named this way that the author changed SHALL also be written beside the proposal.

#### Scenario: Edited proposal

- **WHEN** the author rewrote the pitch and `book proposal` runs again
- **THEN** the proposal is unchanged and the new text is beside it

#### Scenario: One section after a new note

- **WHEN** the author did not change the proposal, added a note about a competing title and runs `book proposal --section "Competing titles"`
- **THEN** only this section changes

### Requirement: Proposal check

`book proposal --check` SHALL report, without an agent, open questions, sections of the form that are missing or empty, and contents, titles or promises that differ from the plan or the chapters. It SHALL exit with an error while one of these is left. `book check` SHALL NOT ask for a proposal.

#### Scenario: Plan changed later

- **WHEN** a chapter was added to the approved plan after the proposal was written
- **THEN** the check fails and names the chapter that is missing in the contents

#### Scenario: Book without a proposal

- **WHEN** a book has no `proposal/` folder and `book check` runs
- **THEN** nothing is reported about proposals

### Requirement: Proposal files

`book proposal --build` SHALL make the proposal as a Word file in `dist/proposal/`, or as a PDF with `--pdf`. It SHALL be refused while the check reports problems. The file SHALL hold no front matter, no graph lines and no notes of the tool. The command SHALL send nothing.

#### Scenario: Open question

- **WHEN** the proposal still holds a question to the author
- **THEN** the build is refused, names the section and makes no file

#### Scenario: Word file

- **WHEN** the check passes and `book proposal --build` runs
- **THEN** `dist/proposal/book-proposal.docx` holds every section and no graph line

### Requirement: Sample chapters

`book proposal --build --samples <chapter>,<chapter>` SHALL add each named chapter as a file of its own in the same format. A chapter that has not reached the milestone drafted SHALL be refused. No chapter SHALL change its stage by being a sample.

#### Scenario: Finished sample

- **WHEN** chapter 3 is in beta and is named as a sample
- **THEN** `dist/proposal/` holds it as its own file and the chapter is still in beta

#### Scenario: Chapter in draft

- **WHEN** a sample is still in draft
- **THEN** the build is refused, says which stage the chapter needs and makes no file

### Requirement: Origin of a proposal

The front matter of the proposal SHALL record that its text was generated by AI once an agent wrote a section. Later edits SHALL NOT change that. `book proposal --build` SHALL say so before the author sends the files, because a publisher may ask. The origin of chapters SHALL NOT change through a proposal.

#### Scenario: Generated and edited

- **WHEN** an agent wrote the proposal, the author edited it and builds it
- **THEN** the front matter still says that it was generated by AI, and the command reminds the author of it
