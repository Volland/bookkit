## MODIFIED Requirements

### Requirement: Chapter stages

A chapter SHALL be in one of the stages its book type names. In a technical book these are idea, outline, draft, alpha, beta, editorial and final. A stage names the work the chapter is ready for, so a chapter in beta is ready for beta readers. `book advance <chapter>` SHALL move it one stage forward only when the gate for the next stage passes, and SHALL list every unmet condition when it does not.

#### Scenario: Gate passes

- **WHEN** a draft meets every alpha condition and `book advance ch01` runs
- **THEN** its stage is alpha and its gate is passed

#### Scenario: Gate fails

- **WHEN** a draft contains a TODO marker and a failing listing
- **THEN** the stage stays draft and both reasons are printed

### Requirement: Chapter gate conditions

The conditions of each chapter gate SHALL be those the book type names. A publisher MAY add conditions to the gate of a milestone and SHALL NOT remove one. In a technical book the gates SHALL need:

- outline: a promise and an audience
- draft: an approved outline
- alpha: the minimum words, no TODO markers and passing listings
- beta: a technical review
- editorial: a beta review for the primary audience
- final: an editorial review, passing wording and figure checks, and the author's approval

#### Scenario: Human review counts

- **WHEN** a person wrote a technical review note and all its major findings are done
- **THEN** the beta condition is met without any agent

### Requirement: Book stages

The book SHALL be in one of the stages its publisher names. For a self-published book these are concept, early-access, complete, production and published. A self-published book set up without early access SHALL move from concept to complete.

#### Scenario: Book without early access

- **WHEN** a book is set up without early access and every file with a stage is final
- **THEN** it moves from concept to complete

### Requirement: Book gate conditions

The conditions of each book gate SHALL be those the publisher names. For a self-published book they SHALL be:

- early-access: three chapters in the readable stage or later, unless configured otherwise
- complete: every file that has a stage is final
- production: valid files and a finished cover for each format the chosen shops need, and for no other
- published: a recorded release of the complete book in its current edition in one shop, and the author's confirmation

#### Scenario: Too early

- **WHEN** two chapters are in beta, the others are drafts and the limit is three
- **THEN** `book advance --book` to early-access fails and shows 2 of 3

#### Scenario: Early readers are beta readers

- **WHEN** three chapters are in beta and none has a beta review yet
- **THEN** the book can advance to early-access

#### Scenario: Production ready

- **WHEN** every file with a stage is final, the cover is finished and every format the chosen shops need validates
- **THEN** the book can advance to production

#### Scenario: Leanpub only

- **WHEN** a book is made for Leanpub only, has a finished Leanpub cover and no print cover, and every other condition is met
- **THEN** it can advance to production

#### Scenario: Placeholder cover

- **WHEN** the book still uses the placeholder cover
- **THEN** the production gate fails and says so

### Requirement: Who may review

A review by the author SHALL count only where the book type lets the author write it. In a technical book this is the technical review; a beta or editorial review SHALL count only when its reviewer is somebody else. A review that a publisher wants from a person SHALL need somebody other than the author, unless the publisher says otherwise. The author SHALL be recognized by the name in the author profile. A chapter without such a reader SHALL move on only with a recorded override.

#### Scenario: Own technical review

- **WHEN** the author wrote and finished the technical review of a chapter in alpha
- **THEN** the beta condition is met

#### Scenario: Own beta review

- **WHEN** the only beta review names the author as reviewer
- **THEN** `book advance` to editorial fails and says that another reader is needed

#### Scenario: Own review for a publisher

- **WHEN** a publisher wants a development review by a person and only the author wrote one
- **THEN** the gate stays closed and says that another reader is needed

### Requirement: Reviewer condition

A gate that needs a review SHALL also need the reviewer the workflow names. Where the workflow or the publisher names a person, a review by an agent SHALL NOT count, and neither SHALL agent reviews that stand in for it. Where it names an agent, a review by a person SHALL count as well.

#### Scenario: Agent instead of the editor

- **WHEN** the workflow names a person for the editorial review and only an agent wrote one
- **THEN** `book advance` to final fails and says that a person's review is missing

#### Scenario: Person instead of an agent

- **WHEN** the workflow names an agent for the beta review and a person wrote it
- **THEN** the condition is met

#### Scenario: Agent reviews in a manual book

- **WHEN** the workflow is `manual` and a chapter has a settled clarity and copy review by agents and no editorial review by a person
- **THEN** `book advance` to final fails and says that a person's review is missing

### Requirement: Review written by a person

`book review <chapter> --as <role> --by <name>` SHALL open a review note for a person, with a review of the book type or its publisher as the role, the chapter and the fingerprint of its text. A beta review SHALL be for the primary audience unless `--reader` names another. Findings and their decisions SHALL be written in the note. `--finish` SHALL mark the review as finished, and an unfinished review SHALL NOT count in a gate.

#### Scenario: Review opened

- **WHEN** `book review ch01 --as beta --by "Ann"` runs
- **THEN** a note exists that names Ann, the chapter, its fingerprint and the primary audience, and the gate stays closed

#### Scenario: Finished without findings

- **WHEN** a review is finished and holds no finding
- **THEN** it counts for the text it was opened for

#### Scenario: Text changed while reading

- **WHEN** the chapter changes after the review was opened and the review is then finished
- **THEN** the review is reported as stale

### Requirement: Recorded overrides

`book advance --force` SHALL require `--reason`, SHALL store the reason, date, failed conditions and stage, and SHALL mark the gate as overridden. Overrides SHALL be shown in `book status` and SHALL be confirmed one by one before the book stage the publisher names, which is production for a self-published book.

#### Scenario: Missing reason

- **WHEN** `book advance ch02 --force` runs without a reason
- **THEN** it is refused

#### Scenario: Override comes back

- **WHEN** a chapter was forced to alpha and the book advances to production
- **THEN** the reason is shown and needs confirmation

### Requirement: Corrections to a finished book

`book correct <chapter> --reason` SHALL let the author accept a small change to a final chapter without a new editorial review once the book is in a stage the publisher opens for corrections, which are production and published for a self-published book. It SHALL show the changed passages, SHALL need a passing check, SHALL record the correction and SHALL leave the chapter final and the book in its stage.

#### Scenario: Typo in a published book

- **WHEN** a typo is fixed in a published book and the author accepts the shown change
- **THEN** the chapter is final, the book stays published and the history holds the correction

#### Scenario: Typo found in the proof

- **WHEN** the book is in production and the author accepts the fix of a typo in a final chapter
- **THEN** the chapter stays final and the book stays in production

#### Scenario: Too early for a correction

- **WHEN** `book correct` runs and the book is in early-access
- **THEN** it is refused and names `book back`

#### Scenario: Check fails

- **WHEN** the corrected chapter has a failing listing
- **THEN** the correction is refused and the reason is printed

### Requirement: Editorial review by agents

Where the workflow names an agent for the editorial review, the gate to final SHALL need a clarity review and a copy review, both current and settled. The copy review SHALL count only when it read the text after the last change from a clarity finding. One editorial review by a person SHALL count instead of both. In a technical, self-published book, development, wording and continuity reviews SHALL NOT be needed by any gate; a publisher MAY ask for them.

#### Scenario: Copy review missing

- **WHEN** a chapter has a settled clarity review by an agent and no copy review
- **THEN** `book advance` to final fails and names the copy review

#### Scenario: Copy review came too early

- **WHEN** a clarity finding is applied after the copy review was written
- **THEN** the gate stays closed and asks for the copy review again

#### Scenario: Person did it all

- **WHEN** a person wrote and finished the editorial review
- **THEN** no clarity or copy review by an agent is needed

## ADDED Requirements

### Requirement: Whole book read by a person

`book review --book --as <role> --by <name>` SHALL open a note for a review that reads the whole book, with every file that has a stage and its fingerprint. A role that reads one chapter SHALL be refused. `--finish` SHALL mark it as finished like any other review by a person. It SHALL count in a book gate like a review by an agent, and only when its reader is not the author.

#### Scenario: Friend reads the manuscript

- **WHEN** `book review --book --as continuity --by "Ann"` runs in a book with nine chapters and a glossary
- **THEN** the note names Ann, the nine chapters and the glossary with their fingerprints

#### Scenario: Role for one chapter

- **WHEN** `book review --book --as beta --by "Ann"` runs
- **THEN** it is refused and names the reviews that read the whole book

#### Scenario: Author reads the manuscript

- **WHEN** the only review of the whole book was written by the author and a gate needs one
- **THEN** the gate stays closed and says that another reader is needed
