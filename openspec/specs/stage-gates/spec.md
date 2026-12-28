# stage-gates Specification

## Purpose

Moves chapters and the book from idea to publication through checked, recorded steps.

## Requirements

### Requirement: Chapter stages

A chapter SHALL be in one of the stages idea, outline, draft, alpha, beta, editorial or final. A stage names the work the chapter is ready for, so a chapter in beta is ready for beta readers. `book advance <chapter>` SHALL move it one stage forward only when the gate for the next stage passes, and SHALL list every unmet condition when it does not.

#### Scenario: Gate passes

- **WHEN** a draft meets every alpha condition and `book advance ch01` runs
- **THEN** its stage is alpha and its gate is passed

#### Scenario: Gate fails

- **WHEN** a draft contains a TODO marker and a failing listing
- **THEN** the stage stays draft and both reasons are printed

### Requirement: Gates by role

The gate conditions of a file in `Book.txt` SHALL follow its role. Chapters and introductions SHALL pass every chapter stage. Other front and back matter, such as a glossary, a bibliography or an appendix, SHALL move from draft to final with a passing check and the author's approval, without reviews. Part files SHALL have no stage and SHALL NOT count in any gate.

#### Scenario: Glossary needs no beta review

- **WHEN** a glossary has no TODO marker, its check passes and the author approves it
- **THEN** it moves from draft to final

#### Scenario: Part file

- **WHEN** every chapter and every front and back matter file is final and `Book.txt` also lists three part files
- **THEN** the part files do not keep the book from the complete stage

### Requirement: Chapter gate conditions

Outline SHALL need a promise and an audience; draft SHALL need an approved outline; alpha SHALL need the minimum words, no TODO markers and passing listings; beta SHALL need a technical review; editorial SHALL need a beta review for the primary audience; final SHALL need an editorial review and the author's approval.

#### Scenario: Human review counts

- **WHEN** a person wrote a technical review note and all its major findings are done
- **THEN** the beta condition is met without any agent

### Requirement: Who may review

The author MAY write the technical review of the own book. A beta or editorial review SHALL count only when its reviewer is somebody else. The author SHALL be recognized by the name in the author profile. A chapter without such a reader SHALL move on only with a recorded override.

#### Scenario: Own technical review

- **WHEN** the author wrote and finished the technical review of a chapter in alpha
- **THEN** the beta condition is met

#### Scenario: Own beta review

- **WHEN** the only beta review names the author as reviewer
- **THEN** `book advance` to editorial fails and says that another reader is needed

### Requirement: Review written by a person

`book review <chapter> --as <role> --by <name>` SHALL open a review note for a person, with the role technical, beta or editorial, the chapter and the fingerprint of its current text. A beta review SHALL be for the primary audience unless `--reader` names another. Findings and their decisions SHALL be written in the note. `--finish` SHALL mark the review as finished, and an unfinished review SHALL NOT count in a gate.

#### Scenario: Review opened

- **WHEN** `book review ch01 --as beta --by "Ann"` runs
- **THEN** a note exists that names Ann, the chapter, its fingerprint and the primary audience, and the gate stays closed

#### Scenario: Finished without findings

- **WHEN** a review is finished and holds no finding
- **THEN** it counts for the text it was opened for

#### Scenario: Text changed while reading

- **WHEN** the chapter changes after the review was opened and the review is then finished
- **THEN** the review is reported as stale

### Requirement: Settled findings

A review SHALL count in a gate only when it is current and each of its blocker and major findings is done, or rejected with a reason. Open, accepted and deferred findings of these levels SHALL keep the gate closed.

#### Scenario: Open major finding

- **WHEN** the beta review has an open major finding
- **THEN** `book advance` to editorial fails and names the finding

#### Scenario: Accepted but not fixed

- **WHEN** a major factual finding was accepted and is not marked done
- **THEN** the gate stays closed and names the finding

#### Scenario: Rejected without a reason

- **WHEN** a major finding was rejected and no reason was given
- **THEN** the gate stays closed and asks for the reason

### Requirement: Reviews belong to a version

A review SHALL name each chapter it read with the fingerprint of its text, also when it has no findings. When the published text changes afterwards, the review SHALL be stale and SHALL NOT count in a gate until the chapter is reviewed again or the author confirms, with a reason, that the review still holds. The confirmation SHALL be stored in the history.

#### Scenario: Rewritten after the review

- **WHEN** a chapter is rewritten after its beta review and `book advance` to editorial runs
- **THEN** the gate fails and says that the review is stale

#### Scenario: Findings fixed by hand

- **WHEN** the author fixes the findings of a review by hand and confirms the review with a reason
- **THEN** the review counts for the new text

### Requirement: Book stages

The book SHALL be in one of the stages concept, early-access, complete, production or published. A book set up without early access SHALL move from concept to complete.

#### Scenario: Book without early access

- **WHEN** a book is set up without early access and every file with a stage is final
- **THEN** it moves from concept to complete

### Requirement: Book gate conditions

Early access SHALL need three chapters in beta or a later stage unless configured otherwise; complete SHALL need every file that has a stage to be final; production SHALL need valid files and a finished cover for each format the chosen shops need, and SHALL NOT ask for a format they do not need; published SHALL need a recorded release of the complete book in its current edition in at least one shop and the author's confirmation.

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

### Requirement: Author approval

Approving, forcing an advance, finishing a person's review, confirming an override, confirming a stale review, recording a correction, changing the workflow and moving the book to published SHALL be accepted only from a person at an interactive terminal, and SHALL be refused in every stage the tool started. The documentation SHALL say that this prevents accidents and is not a security barrier against a program that imitates a person.

#### Scenario: Agent tries to approve

- **WHEN** an agent stage started by the tool runs `book approve ch01`
- **THEN** the command is refused and nothing is recorded

#### Scenario: Agent tries to force

- **WHEN** `book advance ch01 --force --reason "ok"` runs without an interactive terminal
- **THEN** the command is refused and the stage is unchanged

### Requirement: What an approval covers

`book approve <chapter>` SHALL approve the outline while the chapter is in the outline stage, and otherwise its current text. An approval SHALL store the fingerprint of what was approved and SHALL count for that version only.

#### Scenario: Approval belongs to a version

- **WHEN** an outline is approved and then changed
- **THEN** the approval no longer counts

#### Scenario: Drafting keeps the outline approval

- **WHEN** an outline is approved and only the text of the chapter changes
- **THEN** the approval of the outline still counts

### Requirement: Recorded overrides

`book advance --force` SHALL require `--reason`, SHALL store the reason, date, failed conditions and stage, and SHALL mark the gate as overridden. Overrides SHALL be shown in `book status` and SHALL be confirmed one by one before production.

#### Scenario: Missing reason

- **WHEN** `book advance ch02 --force` runs without a reason
- **THEN** it is refused

#### Scenario: Override comes back

- **WHEN** a chapter was forced to alpha and the book advances to production
- **THEN** the reason is shown and needs confirmation

### Requirement: Finished work stays finished

A final chapter whose published text changed SHALL be reported by `book check` and SHALL NOT count as final in any gate, but the check SHALL NOT change its stage. `book back <chapter> --reason` SHALL return a chapter to an earlier stage. Changes that do not affect published text SHALL NOT reopen a chapter.

#### Scenario: Edit after final

- **WHEN** a sentence of a final chapter changes and `book check` runs
- **THEN** the check reports the change with the `book back` command to run, and no file is changed

#### Scenario: Changed chapter does not count

- **WHEN** a final chapter was changed and `book advance --book` to complete runs
- **THEN** the gate fails and names that chapter

#### Scenario: Link added after final

- **WHEN** only a typed edge is added to a final chapter
- **THEN** it stays final

#### Scenario: Indentation in code

- **WHEN** only the indentation of a printed Python listing changes in a final chapter
- **THEN** the change is reported like any other change of the text

### Requirement: Corrections to a finished book

`book correct <chapter> --reason` SHALL let the author accept a small change to a final chapter of a book in production or published without a new editorial review. It SHALL show the changed passages, SHALL need a passing check, SHALL record the correction and SHALL leave the chapter final and the book in its stage.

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

### Requirement: New conditions start at the next gate

When an upgrade adds a condition to a gate, gates that already passed SHALL stay passed and final chapters SHALL stay final. The condition SHALL apply from the next gate a chapter or the book goes through. A fingerprint SHALL be compared with the rules it was made with, so an upgrade alone SHALL NOT make a chapter or a review count as changed.

#### Scenario: Final before the upgrade

- **WHEN** an upgrade adds a condition to the final gate and a final chapter does not meet it
- **THEN** the chapter still counts as final

#### Scenario: Not final yet

- **WHEN** the same book has a chapter in editorial that does not meet the new condition
- **THEN** `book advance` to final fails and names it

### Requirement: Stage history

Every stage change, approval, confirmation, correction and override SHALL be appended to a history file kept with the book, with date, old and new stage, gate results and a fingerprint of the published text. The fingerprint SHALL ignore graph lines and white space in prose, and SHALL keep white space inside code. Only the tool SHALL write stages, and a stage edited by hand SHALL be reported.

#### Scenario: Stage edited by hand

- **WHEN** someone changes `stage: draft` to `stage: final` in a chapter
- **THEN** `book check` fails and names the chapter and the recorded stage

#### Scenario: History readable

- **WHEN** `book history ch01` runs
- **THEN** it lists the chapter's changes, oldest first

### Requirement: Wording condition

The gate to final SHALL also need a passing wording check of the current text.

#### Scenario: Wording over the limit

- **WHEN** a chapter meets every other condition for final and its wording check fails
- **THEN** `book advance` fails and names each measure over its limit

### Requirement: Applied changes keep a review current

A review SHALL stay current when the text changed only through `book apply`, whichever reviewer raised the findings. Any other change SHALL make it stale.

#### Scenario: Own findings applied

- **WHEN** the accepted wording changes of an editorial review are applied and nothing else changed
- **THEN** the review still counts in the gate

#### Scenario: Wording fixed after the editor

- **WHEN** an outside editor's review is finished and accepted findings of the wording editor are then applied
- **THEN** the editor's review still counts in the gate

#### Scenario: Changed by hand as well

- **WHEN** the author also rewrites a paragraph by hand
- **THEN** the review is stale until the chapter is reviewed again or the author confirms it

### Requirement: Editorial review by agents

Where the workflow names an agent for the editorial review, the gate to final SHALL need a clarity review and a copy review, both current and settled. The copy review SHALL count only when it read the text after the last change from a clarity finding. One editorial review by a person SHALL count instead of both. Development, wording and continuity reviews SHALL NOT be needed by any gate.

#### Scenario: Copy review missing

- **WHEN** a chapter has a settled clarity review by an agent and no copy review
- **THEN** `book advance` to final fails and names the copy review

#### Scenario: Copy review came too early

- **WHEN** a clarity finding is applied after the copy review was written
- **THEN** the gate stays closed and asks for the copy review again

#### Scenario: Person did it all

- **WHEN** a person wrote and finished the editorial review
- **THEN** no clarity or copy review by an agent is needed

### Requirement: Reviewer condition

A gate that needs a review SHALL also need the reviewer the workflow names. Where the workflow names a person, a review by an agent SHALL NOT count. Where it names an agent, a review by a person SHALL count as well.

#### Scenario: Agent instead of the editor

- **WHEN** the workflow names a person for the editorial review and only an agent wrote one
- **THEN** `book advance` to final fails and says that a person's review is missing

#### Scenario: Person instead of an agent

- **WHEN** the workflow names an agent for the beta review and a person wrote it
- **THEN** the condition is met

### Requirement: Figure condition

The gate to final SHALL also need passing figure checks for every figure the chapter embeds, and a changed figure SHALL count as a change of the chapter's published text.

#### Scenario: Broken figure

- **WHEN** a chapter embeds a figure with a label wider than its box
- **THEN** `book advance` to final fails and names the figure

#### Scenario: Figure changed after final

- **WHEN** the source of a figure in a final chapter changes
- **THEN** the chapter no longer counts as final

#### Scenario: Figure the earlier rules missed

- **WHEN** a chapter became final under rules that did not see one of its figures, and the tool is upgraded
- **THEN** the chapter stays final, and the figure counts from the next review or approval on

### Requirement: Cover condition

The production gate SHALL also need the cover of each format the chosen shops need, passing the cover checks. When a KDP paperback is among them, its wrap SHALL have been made for the page count and paper of the latest print build.

#### Scenario: Wrap for another page count

- **WHEN** a book for KDP grew from 348 to 352 pages after the wrap was made
- **THEN** the production gate fails and names both page counts

#### Scenario: No paperback, no wrap

- **WHEN** a book is made for Leanpub only and its Leanpub cover passes the checks
- **THEN** the condition is met without a wrap

### Requirement: Permissions condition

Borrowed text, figures and code SHALL carry a permission state on the link to their source: not needed, requested, granted or refused. The production gate SHALL fail unless every borrowed item is granted or needs no permission.

#### Scenario: Permission outstanding

- **WHEN** a chapter reprints a figure whose permission is requested
- **THEN** the production gate fails and names the figure and its source

### Requirement: Proof condition

A KDP release SHALL need the author's confirmation that a proof of the current files was checked, for each planned edition: `book confirm --proof paperback` for a printed proof and `book confirm --proof kindle` for a preview. It SHALL need a person at an interactive terminal.

#### Scenario: Files changed after the proof

- **WHEN** the interior was rebuilt with other text after the proof was confirmed
- **THEN** `book release kdp` is refused until a new proof is confirmed

#### Scenario: Kindle only

- **WHEN** only the Kindle edition is planned and its preview is confirmed
- **THEN** `book release kdp` needs no printed proof

### Requirement: Gates follow the editions

The formats a gate asks for SHALL follow the planned KDP editions: print files and a wrap for the paperback, an EPUB and a Kindle cover for Kindle.

#### Scenario: Paperback only

- **WHEN** only the paperback is planned
- **THEN** the production gate asks for no EPUB and no Kindle cover
