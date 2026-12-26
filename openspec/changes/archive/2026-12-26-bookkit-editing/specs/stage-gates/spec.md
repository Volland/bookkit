## ADDED Requirements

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
