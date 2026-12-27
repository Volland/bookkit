## MODIFIED Requirements

### Requirement: Manning flow

The publisher `manning` SHALL support technical books, use AsciiDoc chapters and have the book stages concept, complete, accepted, production and published. A development and an editorial review SHALL always be done by a person. The workflows offered SHALL be `manual`, `editor` and `assisted-editor`, with `editor` as the default. The setup SHALL ask for the build command and for the editors, with PDF as the default format, and nothing about shops, early access, prices, covers or page layout.

#### Scenario: Agents first, Manning's editor last

- **WHEN** the author chooses `manning` and `assisted-editor`
- **THEN** a person does the development review, agents do the technical and beta reviews, and a person does the editorial review

#### Scenario: Agent as the editor

- **WHEN** the author sets the editorial review of a Manning book to an agent
- **THEN** the setup refuses it and says that Manning's editor does this review

#### Scenario: Every chapter final

- **WHEN** every file with a stage is final and `book advance --book` runs
- **THEN** the book is complete, and `book next` names the review of the whole manuscript

### Requirement: Commands in a Manning book

In a Manning book the commands for shop pages, KDP, covers, prices, releases and editions SHALL be refused because Manning publishes the book. `book build` SHALL offer chapters only, made with the author's build. Each refusal SHALL say what to do instead.

#### Scenario: Leanpub kit

- **WHEN** `book leanpub` runs in a Manning book
- **THEN** it is refused and says that Manning publishes the book

#### Scenario: Chapter for the editor

- **WHEN** `book send ch05 --to "Ann" --as editorial` runs in a Manning book with a confirmed build command
- **THEN** the PDF of chapter 5 is made and the round is recorded
