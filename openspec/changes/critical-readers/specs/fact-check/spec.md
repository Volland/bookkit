# fact-check Specification

## Purpose

Compares the claims of a chapter with the notes and sources it rests on.

## ADDED Requirements

### Requirement: Claims against sources

`book review <chapter> --as facts` SHALL report claims that differ from a source, claims no source supports, and doubts the sources do not settle, as findings of the kinds accuracy, citation and query only. The tool SHALL NOT change the chapter for such a finding.

#### Scenario: Claim without support

- **WHEN** a chapter gives a number that none of its sources holds
- **THEN** the review can report it as a citation finding, and `book apply` leaves the text as it is

### Requirement: Sources of a fact check

The fact checker SHALL receive the chapter, the notes and sources the chapter cites or that link to it, and the lessons, and nothing else. When the chapter has no note or source, the command SHALL say so.

#### Scenario: Notes of the chapter

- **WHEN** a chapter cites one note, a second links to it and a third does neither
- **THEN** the fact checker receives the first two

#### Scenario: Chapter without sources

- **WHEN** no note or source belongs to the chapter
- **THEN** the review runs, and the command says that no claim could be compared

### Requirement: Fact check on request

The fact check SHALL be an extra review of a technical book. No gate SHALL need it and `book next` SHALL NOT suggest it.

#### Scenario: Gate without a fact check

- **WHEN** a technical chapter has no fact check
- **THEN** no gate and no next step names it
