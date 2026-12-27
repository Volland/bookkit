# manning-rounds Specification

## Purpose

Takes chapters and the book through rounds with the people at Manning until the book is published.

## ADDED Requirements

### Requirement: Chapter PDF from the author's build

`book build <chapter>` SHALL run the build command from the config with the chapter file, SHALL check that the named PDF was written by this run, and SHALL record its date, chapter fingerprint and page count. The command SHALL be shown before its first run and SHALL need the author's confirmation at an interactive terminal again whenever it changed. The tool SHALL ship no fonts, theme or guides of the publisher.

#### Scenario: Chapter built

- **WHEN** the config names `misc/build-pdf.sh {chapter}` with the output `build/{name}.pdf` and `book build ch05` runs
- **THEN** the PDF of chapter 5 exists and the record holds its fingerprint

#### Scenario: Build fails

- **WHEN** the command ends with an error or leaves an old PDF in place
- **THEN** `book build` fails with the last lines of its output and records nothing

#### Scenario: Command changed by somebody else

- **WHEN** the build command in the config differs from the confirmed one and a script runs `book build ch05`
- **THEN** the command is not run, and the exit code is 3

### Requirement: Rounds by role

A round SHALL belong to one chapter, one person and one role, with its own marks and answers. The roles SHALL be development, technical, beta and editorial, and copyedit and proof once the book is in production. A gate SHALL name the role it waits for. `book status` SHALL show every open round with its person, role and date.

#### Scenario: Two people at once

- **WHEN** chapter 5 is with Ann as development and with Ben as technical, and only Ben's file came back
- **THEN** Ben's marks are findings of his review, and Ann's round is still shown as open

#### Scenario: Round of another role

- **WHEN** a gate waits for the role editorial and a technical round of the same chapter is open
- **THEN** the technical round is shown and does not hold the gate

### Requirement: Files of a round

`book send <chapter>` SHALL build the PDF with the author's build and record the round. `book receive <chapter> <file>` SHALL read a marked PDF or Word file against the AsciiDoc text that was sent and store its marks as findings of that person. `book reply` SHALL list the answers and SHALL be able to put them on a fresh PDF from the same build. Nothing SHALL be sent to anyone.

#### Scenario: Round for a chapter

- **WHEN** `book send ch05 --to "Ann" --as editorial` runs and a PDF with six marks comes back
- **THEN** the review of Ann has six open findings with their places in the AsciiDoc chapter, and the chapter is unchanged

#### Scenario: Second round

- **WHEN** the author answered every mark, changed the chapter and sends it again
- **THEN** a new round starts, and the first one keeps its marks and answers

### Requirement: Early round with the development editor

The gate to beta SHALL also need a development review by a person other than the author, current and with its blocker and major findings settled. `book next` SHALL name this round before the technical review. Minor marks MAY stay open until the gate to final. A chapter that was in beta or later when the book was adopted or upgraded SHALL NOT need this review.

#### Scenario: Draft is complete

- **WHEN** a chapter reaches alpha in a book with a development editor
- **THEN** its next step is `book send` to that editor as development

#### Scenario: Minor mark left open

- **WHEN** the early round came back, its major marks are settled and one minor mark is open
- **THEN** the gate to beta needs only the technical review

#### Scenario: Technical review came first

- **WHEN** a chapter in alpha has a settled technical review and no development review
- **THEN** `book advance` to beta fails and names the development review

### Requirement: Round is closed

The gate to final SHALL also need that the last editorial round came back, that every mark of the editorial and development rounds has an answer, minor ones included, and that a reply to the editor was written after the last answer. A round counts when the chapter was sent or a marked file was received. One without marks SHALL be recorded by finishing the review and SHALL need no reply.

#### Scenario: One minor mark open

- **WHEN** every major mark is settled and one minor mark has no answer
- **THEN** `book advance` to final fails and names the mark

#### Scenario: Reply missing

- **WHEN** every mark is answered and no reply was written since
- **THEN** the gate names the command `book reply`

#### Scenario: Never sent

- **WHEN** a chapter has a finished editorial review, was never sent as editorial and no marked file was received
- **THEN** `book advance` to final fails and names `book send`

### Requirement: Chapter structure

The gate to final SHALL also need that a chapter opens with the opening heading and a list, has an introduction without a heading before its first section, and ends with a summary section that holds only a list. Too few or too many opening points, an opening list that is too long, and a figure, table or listing that the text never mentions SHALL be warnings. `book check` SHALL report all of these from the milestone drafted on. Appendices and part files SHALL be left out.

#### Scenario: Text after the summary list

- **WHEN** a paragraph follows the list in the summary section
- **THEN** `book advance` to final fails and names its line

#### Scenario: Seven opening points

- **WHEN** the opening list has seven points and the limit is the default
- **THEN** `book check` warns and the gate stays open

### Requirement: Structure limits in the config

`chapter_structure` in the config SHALL hold the opening heading, the smallest and largest number of opening points, the longest opening list and the summary heading. The defaults SHALL be "This chapter covers", three, six, 360 characters and "Summary".

#### Scenario: Editor allows eight points

- **WHEN** the config sets the largest number of opening points to eight and a chapter has seven
- **THEN** `book check` gives no warning about them

### Requirement: Whole manuscript is read

The gate from complete to accepted SHALL need a continuity review of the whole book by an agent or by a person other than the author. It SHALL be current for every chapter, with its blocker and major findings settled.

#### Scenario: No review of the whole book

- **WHEN** every chapter is final and nobody read the whole manuscript
- **THEN** `book advance --book` to accepted fails and names `book review --book --as continuity`

#### Scenario: Chapter changed afterwards

- **WHEN** a chapter goes back and becomes final again after the continuity review
- **THEN** the gate fails until the review is done again or the author confirms it with a reason

### Requirement: Accepted by the editor

The book SHALL move from complete to accepted when the author records who accepted it and on which date with `book advance --book --accepted-by <name>` at an interactive terminal. Every override SHALL be confirmed before that. The history SHALL hold the version of every chapter that was accepted.

#### Scenario: Book accepted

- **WHEN** a complete book meets the gate and the author records that Ann accepted it
- **THEN** the book is accepted and the history holds the name, the date and the version of every chapter

#### Scenario: Name missing

- **WHEN** `book advance --book` runs for a complete Manning book without a name
- **THEN** it is refused and names the option

### Requirement: Production at Manning

The book SHALL move from accepted to production when the author records that the manuscript was handed over, and from production to published when every copyedit and proof round is closed and the author records the date of publication. Both SHALL need the author at an interactive terminal. The tool SHALL NOT ask for a release in a shop.

#### Scenario: Manuscript handed over

- **WHEN** the author runs `book advance --book` for an accepted book and confirms
- **THEN** the book is in production, and chapters can be sent and received as copyedit and proof

#### Scenario: Proof marks open

- **WHEN** a proof round has a mark without an answer
- **THEN** `book advance --book` to published fails and names the chapter and the mark

### Requirement: Changes in production

From accepted on, a final chapter SHALL stay final when the author accepts its changes with `book correct`. `book correct <chapter> --round <id>` SHALL show all changes made for a copyedit or proof round, SHALL take that round as the reason, and SHALL need an answer to each of its marks. A copyedit or proof SHALL be received also when Manning made the file and the tool never sent it.

#### Scenario: Copyedit of a chapter

- **WHEN** a Word file with forty tracked changes was received as copyedit, every mark is answered and the accepted ones are applied
- **THEN** one `book correct` with that round leaves the chapter final, and the history names the round

#### Scenario: Mark without an answer

- **WHEN** one mark of the round has no answer
- **THEN** `book correct` with that round is refused and names the mark

#### Scenario: File made by Manning

- **WHEN** `book receive ch05 proof.pdf --by "Eve" --as proof` runs for a book in production without a record of sending
- **THEN** the marks are findings of Eve, and the author is asked to confirm which text was read
