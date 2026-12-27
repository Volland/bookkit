# manning-publisher Specification

## Purpose

Describes how Manning takes a book: the format, the stages and who reviews.

## ADDED Requirements

### Requirement: Manning flow

The publisher `manning` SHALL support technical books, use AsciiDoc chapters and have the book stages concept and complete. The editorial review SHALL always be done by a person. The workflows offered SHALL be `manual`, `editor` and `assisted-editor`, with `editor` as the default. The setup SHALL ask for the editor in the group `reviewers`. It SHALL ask nothing about shops, early access, prices, covers or page layout.

#### Scenario: Agents first, Manning's editor last

- **WHEN** the author chooses `manning` and `assisted-editor`
- **THEN** agents do the technical and beta reviews and a person does the editorial review

#### Scenario: Agent as the editor

- **WHEN** the author sets the editorial review of a Manning book to an agent
- **THEN** the setup refuses it and says that Manning's editor does this review

#### Scenario: Every chapter final

- **WHEN** every file with a stage is final and `book advance --book` runs
- **THEN** the book is complete, and `book next` lists no further step for the book

### Requirement: Commands in a Manning book

In a Manning book the commands for shop pages, KDP, covers, prices, releases and editions SHALL be refused because Manning publishes the book. `book build`, `book send`, `book reply` and receiving a PDF or Word file SHALL be refused while the tool cannot make files with the author's build. Each refusal SHALL say what to do instead.

#### Scenario: Leanpub kit

- **WHEN** `book leanpub` runs in a Manning book
- **THEN** it is refused and says that Manning publishes the book

#### Scenario: Chapter for the editor

- **WHEN** `book send ch05 --to "Ann" --as editorial` runs in a Manning book
- **THEN** it is refused, says to make the PDF with the author's own build, and names `book review ch05 --as editorial --by "Ann"` to record the review

### Requirement: Later conditions start at the next gate

When a later release adds stages or conditions to the publisher `manning`, chapters and books SHALL keep their stages and passed gates, and the new ones SHALL apply from the next gate on.

#### Scenario: Complete before the upgrade

- **WHEN** a complete Manning book is upgraded to a release with the stage accepted
- **THEN** it stays complete, and its next gate is the one to accepted
