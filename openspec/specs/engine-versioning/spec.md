# engine-versioning Specification

## Purpose

Keeps the layout of a published book fixed while the tool moves on.

## Requirements

### Requirement: Pinned version

Each book SHALL record the exact tool version that builds it in one place, its `package.json`. When another version runs, commands that write output or stages SHALL stop and say how to run the pinned one or upgrade.

#### Scenario: Other version

- **WHEN** a book pins 0.2.0 and version 0.3.0 runs `book build print`
- **THEN** nothing is built and both choices are shown

### Requirement: Pinned layout programs

Each book SHALL record the Typst and Pandoc versions it is built with, because they decide line breaks and page count. When an installed version differs, a build SHALL warn, and SHALL stop when the book already has a release. The message SHALL name both versions and how to install the recorded one or upgrade.

#### Scenario: Draft with a newer Typst

- **WHEN** a book without a release is built with another Typst version
- **THEN** the build finishes with a warning that names both versions

#### Scenario: Released book with a newer Typst

- **WHEN** a released book is built with another Typst version
- **THEN** nothing is built and both choices are shown

### Requirement: Explicit upgrade

`book upgrade` SHALL cover the tool, Typst and Pandoc, show what changes, build the book before and after, and report a different page count, before it changes a pinned version. A published book SHALL need an extra confirmation, because its cover depends on the page count.

#### Scenario: Page count changes

- **WHEN** an upgrade changes a published book from 348 to 350 pages
- **THEN** the author sees both numbers and the effect on the cover before confirming

#### Scenario: Upgrade declined

- **WHEN** the author declines
- **THEN** every file is as before

### Requirement: Template override

A book SHALL be able to replace a single template file or setting without copying the engine, and `book status` SHALL list the overrides.

#### Scenario: Own chapter opening

- **WHEN** a book provides its own chapter opening template
- **THEN** only that part of the layout changes

### Requirement: Eject

`book eject` SHALL copy the engine's templates and filters into the book, build with them from then on, and say that upgrades no longer change the layout.

#### Scenario: Ejected book builds the same

- **WHEN** a book is ejected and built again
- **THEN** page count and text are unchanged
