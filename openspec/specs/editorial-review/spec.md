# editorial-review Specification

## Purpose

Finds problems in chapters through separate reader and editor roles and applies the fixes the author accepts.

## Requirements

### Requirement: Reviewer roles

`book review <chapter> --as <role>` SHALL offer a technical reviewer, a beta reader and development, clarity, copy, wording and continuity editors. Each SHALL have its own scope and SHALL leave the scope of others alone. Without `--by` an agent SHALL do the review; with `--by` a note for a person SHALL be opened. Continuity SHALL read the whole book with `book review --book --as continuity`.

#### Scenario: Copy editor stays in scope

- **WHEN** a chapter has a typo and a weak structure
- **THEN** the copy editor reports the typo only

#### Scenario: Continuity over the book

- **WHEN** the continuity review runs on a book whose chapters 2 and 6 define a term differently
- **THEN** one review names both chapters

### Requirement: Beta reader reads like a reader

A beta reader SHALL play one selected audience, SHALL see only the chapters up to the current one in reading order, and SHALL report where that reader is lost, bored or in doubt.

#### Scenario: Later explanation

- **WHEN** chapter 2 uses a term that chapter 5 explains
- **THEN** the reader of chapter 2 reports the term as unknown

#### Scenario: Two audiences

- **WHEN** two audiences are selected
- **THEN** each has its own review

### Requirement: Findings

A finding SHALL name the place, quote the text, give kind, severity and reason, MAY name the style rule or lesson it is about, and MAY propose a change. Findings SHALL be stored on the review as comments with a status. A finding of an agent whose quote is not in the chapter SHALL be dropped; a finding of a person SHALL be kept.

#### Scenario: Invented quote

- **WHEN** an agent quotes a sentence the chapter does not have
- **THEN** the finding is not stored and the count of dropped findings is shown

### Requirement: Triage

`book triage <chapter>` SHALL let the author accept, reject or defer each open finding, and mark an accepted one as done. It SHALL treat findings of agents and of people the same way and SHALL show who raised each one. A reason SHALL be required to reject a blocker or major finding and MAY be given otherwise. Deferred and accepted findings SHALL stay unsettled until they are done or rejected. Triage SHALL group findings that several roles raised about the same place.

#### Scenario: Rejected stays rejected

- **WHEN** a finding was rejected and the same role reviews the unchanged passage again
- **THEN** it is not raised again

#### Scenario: Deferred major finding

- **WHEN** the author defers a major finding
- **THEN** it is listed as unsettled and the gate stays closed

### Requirement: Edit authority

Each kind of finding SHALL belong to one group: typo is mechanical; style, wording, clarity and consistency are wording; structure and missing are structure; accuracy, code, citation, query and permission are factual. `book apply` SHALL apply mechanical findings without asking, wording findings only after acceptance, and structure and factual findings never. With `--auto wording`, wording findings of agents SHALL be applied without triage; those of people SHALL still wait.

#### Scenario: Factual finding

- **WHEN** a factual finding is accepted
- **THEN** it becomes a task for the author, stays unsettled until the author marks it done, and the text is unchanged

#### Scenario: Wording waits

- **WHEN** an open wording finding was not triaged
- **THEN** `book apply` leaves it alone

### Requirement: Reviewer and rewriter are separate

The agent that rewrites a passage SHALL NOT be the one that judges it. Each applied change SHALL be one reversible step linked to its finding, and `book undo <chapter> <finding>` SHALL reverse it and reopen the finding.

#### Scenario: Undo one change

- **WHEN** the author runs `book undo` for one applied finding
- **THEN** only that passage returns to its former text

### Requirement: Improvement loop

`book improve <chapter>` SHALL run the reviews the chapter's next gate needs, in their order, apply what it may and check again, then stop for triage when findings wait for the author. Running it again after triage SHALL continue with the accepted ones. With `--auto wording` it SHALL repeat without stopping, up to `--rounds N`, three by default. It SHALL end when the gate passes or nothing above minor is new.

#### Scenario: Waits for the author

- **WHEN** a round without `--auto wording` leaves open wording findings
- **THEN** the loop stops and says how many findings wait for triage

#### Scenario: Nothing new

- **WHEN** a round finds only minor findings
- **THEN** the loop stops

### Requirement: Rounds that make it worse

`book improve` SHALL revert a round that pushes a measure over its limit, or further over it. A rise that stays within the limit SHALL only be reported.

#### Scenario: Worse round

- **WHEN** a round raises the em dash density from below its limit to above it
- **THEN** the round is reverted and the loop reports it

#### Scenario: Small rise within the limit

- **WHEN** a round raises the em dash density and it stays below its limit
- **THEN** the round is kept and the report shows both values

### Requirement: Reports

`book report [chapter]` SHALL write a readable report of findings by role and severity, what was applied, what waits for the author and how the measures changed. It SHALL change no manuscript file.

#### Scenario: Report only

- **WHEN** a report is written after a review
- **THEN** the manuscript is unchanged and the report lists every open finding

### Requirement: Human reviews

Comments from people SHALL be importable with `book receive <chapter> <file> --by <name> --as <role>` as a finished review from a Markdown or CSV file, SHALL keep the person as reviewer, and SHALL go through the same triage.

#### Scenario: Reader feedback file

- **WHEN** a file with five comments from a beta reader is imported
- **THEN** five open findings name that person as reviewer
