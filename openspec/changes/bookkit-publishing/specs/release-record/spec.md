## ADDED Requirements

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
