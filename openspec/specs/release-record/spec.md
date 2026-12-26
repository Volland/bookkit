# release-record Specification

## Purpose

Remembers what was published where, so later changes are made on purpose.

## Requirements

### Requirement: Release

`book release <shop>` SHALL check the gate for that kind of release, build the files the shop needs, and record version, date, shop, edition, page count, included chapters with their stages, fingerprints, and the versions of the tool, Typst and Pandoc. A Leanpub release SHALL be possible from early access on; a KDP release SHALL need the production stage. Uploading SHALL stay with the author.

#### Scenario: Leanpub release

- **WHEN** an early-access book is released
- **THEN** the record names the chapters included and their stage

#### Scenario: Too early for KDP

- **WHEN** `book release kdp` runs on an early-access book
- **THEN** it is refused, names the missing stage and records nothing

### Requirement: State per shop

`book status` SHALL show for each shop the last release, its date and whether the text has changed since. The book stage SHALL describe the text only; what a shop sells SHALL be read from its last release.

#### Scenario: Live in one shop only

- **WHEN** a book was released on Leanpub and never on KDP
- **THEN** the status shows the Leanpub release and shows KDP as not released

### Requirement: What changed since

`book changes --since <release>` SHALL list the chapters whose published text changed and whether the cover still fits.

#### Scenario: Typo fixed

- **WHEN** one chapter changed and the page count did not
- **THEN** that chapter is listed and the cover is reported as valid

### Requirement: Second edition

`book edition new --chapters <chapter>...` SHALL start the next edition of a published book. It SHALL raise the edition in the config, move the book to concept, return only the named chapters to draft and keep every record of the former edition. What a shop sells SHALL still be read from its last release. It SHALL need a person at an interactive terminal and SHALL be recorded in the history.

#### Scenario: New edition

- **WHEN** the author starts edition 2 with chapters 3 and 4
- **THEN** only these return to draft, the book is in concept and the shops still show edition 1

#### Scenario: Not published yet

- **WHEN** the command runs on a book in production
- **THEN** it is refused and names `book back`
