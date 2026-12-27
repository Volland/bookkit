# private-packs Specification

## Purpose

Installs rules that are not part of the tool and uses them in books.

## ADDED Requirements

### Requirement: Pack is data

A pack SHALL be a folder with `pack.yaml` (name, version, description, and the oldest version of the tool it works with) and any of `publisher.yaml`, `prompts/`, `styles/`, `audiences/` and `proposals/`. The tool SHALL read only these, SHALL run nothing from a pack and SHALL refuse symbolic links, unknown settings and instructions for a role that does not exist. `book pack check <folder>` SHALL list every problem without installing.

#### Scenario: Misspelled setting

- **WHEN** `publisher.yaml` has a key the tool does not know
- **THEN** the pack is refused and the key is named

#### Scenario: Link to another file

- **WHEN** a file of the pack is a symbolic link
- **THEN** the pack is refused

### Requirement: Install a pack

`book pack add <folder or Git address>` SHALL check the pack and copy it into the config folder of the author, or change nothing. `list`, `update` and `remove` SHALL show, fetch again and delete it. An address with a password or token SHALL be refused.

#### Scenario: From a folder

- **WHEN** `book pack add ./my-pack` runs for a valid pack
- **THEN** `book pack list` shows its name, version and source

#### Scenario: From a Git repository

- **WHEN** the address is a Git repository and its pack changes later
- **THEN** `book pack update` installs the new version

#### Scenario: Broken update

- **WHEN** the new version of an installed pack is not valid
- **THEN** the update fails and the installed version stays

#### Scenario: Token in the address

- **WHEN** the address holds a token
- **THEN** it is refused and written nowhere

### Requirement: Publisher from a pack

The publisher of an installed pack SHALL have the name of the pack and SHALL be offered wherever the tool asks for one. A pack that breaks a rule every flow keeps, or takes the name of a publisher of the tool, SHALL be refused. New books SHALL get the styles of the pack after those of the type.

#### Scenario: New book

- **WHEN** a pack `acme` with a publisher is installed and `book new --publisher acme` runs
- **THEN** the book has the stages and conditions of that publisher, and `book check` passes

#### Scenario: Rule removed

- **WHEN** the publisher of a pack never confirms overrides
- **THEN** the pack is refused

### Requirement: Publisher that waits for the tool

When a publisher names a format, condition, review, output, delivery or book stage the tool does not have, the pack SHALL be installed and its publisher SHALL NOT be offered. `book pack list` SHALL name what is missing.

#### Scenario: Format of a later version

- **WHEN** the publisher of a pack uses a format the tool cannot read
- **THEN** the list names the format, `book new --publisher` refuses the publisher, and the styles of the pack can be used

### Requirement: Rules of a pack in a book

A book SHALL use the pack of its publisher and those named in `packs`. `book pack use <name>` and `book pack drop <name>` SHALL change that list. Instructions of a pack SHALL come after those of the tool and before those of the author. A style SHALL be looked for in the book, then in its packs, then in the tool.

#### Scenario: Self-published book with a pack

- **WHEN** `book pack use acme` runs in a self-published book
- **THEN** `book prompt development` shows the instructions of the pack, and its style can be named in `styles`

#### Scenario: Pack not used

- **WHEN** a pack is installed and a book does not use it
- **THEN** nothing in that book changes

### Requirement: Pack missing on this computer

A command that reads the config of a book SHALL stop when a pack of the book is not installed, SHALL name it and SHALL NOT go on with other rules.

#### Scenario: Other computer

- **WHEN** a book uses a pack that is not installed
- **THEN** `book check` fails, names the pack and `book pack add`, and no agent runs

### Requirement: Pack text stays out of Git

In a book with a pack the tool SHALL add role files, saved edits and run records to the local exclude file of the repository. `book check` SHALL warn when Git tracks one of them or would add it. The address of a pack SHALL NOT be written into a book.

#### Scenario: New book in Git

- **WHEN** a book with a pack is made and everything is added to Git
- **THEN** no file in the index holds text of the instructions of the pack

#### Scenario: File already tracked

- **WHEN** a role file was committed before the pack was used
- **THEN** `book check` warns and names the command that stops tracking it

### Requirement: Version of a pack

The history SHALL hold name, version and fingerprint of each pack a book uses. `book check` SHALL warn when the installed one differs, and `book sync` SHALL bring the role files up to date and record it. Finished reviews SHALL stay valid.

#### Scenario: Pack updated

- **WHEN** a pack is updated after a book recorded it
- **THEN** `book check` warns until `book sync` runs
