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
