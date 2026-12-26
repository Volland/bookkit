# external-review Specification

## Purpose

Sends chapters to an outside editor and brings the marks in a PDF or Word file back as findings.

## Requirements

### Requirement: Send a chapter out

`book send <chapter>... --to <person> --as <role>` SHALL write one PDF or Word file per chapter for a person to mark, with the role technical, beta or editorial, and SHALL record the person, role, date, format and exact text of each. The file SHALL hold the text as readers see it, without graph lines or author notes. The tool SHALL NOT send the file to anyone and SHALL say where it is.

#### Scenario: Word file for an editor

- **WHEN** `book send ch03 --to "Ann" --as editorial --format docx` runs
- **THEN** a Word file of chapter 3 exists, holds no graph line, and the record names Ann and the text she got

#### Scenario: Format from the setup

- **WHEN** no format is given and the setup names Word
- **THEN** a Word file is written

### Requirement: Receive a marked file

`book receive <chapter> <file>` SHALL turn the comments, highlights, deletions, insertions and tracked changes of a marked PDF or Word file into findings of one finished review, SHALL keep the person as reviewer, and SHALL store the received file with the review. It SHALL NOT change the manuscript. A failed import SHALL leave the book as it was.

#### Scenario: Comments and tracked changes

- **WHEN** a Word file with two comments and two tracked changes is received
- **THEN** the review of that person has four open findings with quote and place, and the chapter file is unchanged

#### Scenario: Eddie Doc missing

- **WHEN** a marked PDF is received and Eddie Doc is not installed
- **THEN** the command says how to install it and changes nothing

#### Scenario: Wrong chapter

- **WHEN** most marks of a file match no text of the named chapter
- **THEN** the command asks for confirmation before it stores the review, and refuses without a terminal

### Requirement: No mark is lost

A mark whose place is not found or is uncertain SHALL become an open finding that is shown as unplaced or uncertain, and the author SHALL be able to set its place in triage. The import SHALL print how many marks were placed, uncertain and unplaced.

#### Scenario: Rewritten passage

- **WHEN** an editor commented on a sentence that no longer exists
- **THEN** the finding is open, unplaced and shows the sentence the editor saw

### Requirement: Kind and severity of a mark

A comment SHALL become a `query` finding of severity major, so that each one is answered. A tracked change, deletion or insertion SHALL become a `wording` finding of severity minor, with the editor's new text as its proposed change when the file holds it. A highlight without a comment SHALL become a minor `query`. The author SHALL be able to change kind and severity in triage, and the original values SHALL be kept.

#### Scenario: Comment holds the gate

- **WHEN** an imported comment has no answer
- **THEN** the gate that needs this review stays closed

#### Scenario: Praise

- **WHEN** the author lowers a comment that only says "nice example" to minor
- **THEN** it no longer holds the gate and the review shows both severities

#### Scenario: Tracked change waits

- **WHEN** a tracked change was imported and not triaged
- **THEN** `book apply` leaves the text alone

### Requirement: Accepted marks go through apply

Accepted changes of an editor SHALL be made by `book apply` with the editor's exact text, as one reversible step each, and markup around the changed words SHALL be kept. Text written by a person SHALL NOT change the recorded origin of the chapter's text.

#### Scenario: Bold word replaced

- **WHEN** an accepted tracked change replaces a word that is bold in the manuscript
- **THEN** the new word is bold and the change can be undone on its own

#### Scenario: Origin unchanged

- **WHEN** only changes of a human editor are applied to a chapter written by the author
- **THEN** the chapter is still recorded as written by the author

### Requirement: Review of the text that was sent

A review from a marked file SHALL carry the fingerprint of the text that was sent. When the chapter changed since, or no record of sending exists, the review SHALL be stale until the author confirms it with a reason.

#### Scenario: Changed while the editor read

- **WHEN** the author rewrites a paragraph after sending and then receives the file
- **THEN** the findings are imported and the review is reported as stale

#### Scenario: Never sent by the tool

- **WHEN** a marked file is received for a chapter without a record of sending
- **THEN** the findings are imported and the author is asked to confirm which text was read

### Requirement: Rounds

Receiving the same file twice SHALL add nothing. A further file from the same person for the same sending SHALL add only its new marks. A new sending SHALL start a new round, with its own review.

#### Scenario: Same file again

- **WHEN** a file is received a second time after triage
- **THEN** no finding is added and every decision is kept

#### Scenario: Second round

- **WHEN** a chapter is sent again and a new file comes back
- **THEN** a second review exists and the first one is unchanged

### Requirement: Answer to the editor

`book reply <chapter> --to <person>` SHALL write a report that lists every mark by the number the editor's file gives it, with the decision, the reason and the text before and after. For a review in a PDF it SHALL also be able to write a new PDF of the chapter with the marks and answers on it. It SHALL NOT include findings of other reviewers.

#### Scenario: Rejected suggestion

- **WHEN** the author rejected one mark with a reason and applied another
- **THEN** the report shows the reason for the first and the new text for the second

#### Scenario: Agent findings stay inside

- **WHEN** the chapter also has findings from agents
- **THEN** the report to the editor does not mention them
