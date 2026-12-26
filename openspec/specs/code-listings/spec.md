# code-listings Specification

## Purpose

Prints code that exists in real files and is known to run.

## Requirements

### Requirement: Listings from real files

A chapter SHALL be able to include a whole file or a marked region from `code/`, and `book sync` SHALL refresh the printed code. A listing that differs from its file SHALL fail `book check`.

#### Scenario: Code changed

- **WHEN** a file in `code/` changes and `book sync` did not run
- **THEN** `book check` fails and names the listing

#### Scenario: Region missing

- **WHEN** a chapter names a region its file does not have
- **THEN** the error names chapter, file and region

### Requirement: Listings are run

A listing SHALL be able to name a command that proves it works. `book check --code` SHALL run these commands, record pass or fail with the date and a fingerprint of the code, and compare output with an expected file when there is one. A recorded pass SHALL count only while the code is unchanged. Commands SHALL run only from the book's own folder and only when asked for.

#### Scenario: Failing example

- **WHEN** a listing's command exits with an error
- **THEN** the listing is marked failing and the check exits 1

#### Scenario: No surprise runs

- **WHEN** plain `book check` runs
- **THEN** no listing command is executed

#### Scenario: Code changed after the run

- **WHEN** a listing passed and its file then changed
- **THEN** the listing counts as unchecked and the alpha gate stays closed

### Requirement: Listings fit the page

A code line wider than the limit for the trim size SHALL be reported with file and line.

#### Scenario: Line too long

- **WHEN** a listing has a line longer than the 6 by 9 limit
- **THEN** `book check` reports the line and the limit
