# book-project Specification

## Purpose

Creates a technical book as one folder, describes it in one config file and keeps the reading order in step everywhere.

## Requirements

### Requirement: New book from the template

`book new <folder>` SHALL create a book folder with a manuscript, resources, papers, notes, figures, code, reviews, styles, audiences, schema and Leanpub folders, a config file and a first chapter, and the new book SHALL pass `book check` without edits. It SHALL refuse a folder that is not empty.

#### Scenario: Fresh book is valid

- **WHEN** `book new my-book --title "My Book" --profile me` runs without a terminal and then `book check` runs in it
- **THEN** both exit 0 and the config holds the title "My Book"

#### Scenario: Folder in use

- **WHEN** `book new` names a folder that already holds files
- **THEN** it exits with an error naming the folder and changes no file

### Requirement: Book config

`book.config.yaml` SHALL hold the title, subtitle, author profile, language, layout and publication data, selected styles in order, selected audiences, workflow, reviewers, shops, early access, gate limits and the Typst and Pandoc versions. Every setup question of the installed version SHALL have a key with a default. The tool version SHALL be kept in `package.json` only.
#### Scenario: Defaults

- **WHEN** the config holds only a title and an author
- **THEN** the book uses English, a 6 by 9 inch page, a black and white interior on white paper, the `manual` workflow, both shops with early access and the default gate limits

### Requirement: Config errors

An unknown key, a missing required value or a value of the wrong kind in the config SHALL be reported with its line, and commands that need the config SHALL then stop.

#### Scenario: Misspelled key

- **WHEN** the config contains `audiance: engineers`
- **THEN** `book check` fails, names the line and suggests `audiences`

### Requirement: Layout and publication data

The config SHALL be able to hold trim size, interior (black and white or color), paper and cover file, and edition, series, copyright holder and year, and one ISBN per format. Each fact SHALL be written there only, and the build, the cover and the shop files SHALL read it from there.

#### Scenario: Paper for the spine

- **WHEN** the config selects cream paper
- **THEN** the print build and the spine width use cream paper

### Requirement: Add a chapter

`book add <name>` SHALL create a chapter in the stage idea with its outline note, SHALL add it to `Book.txt` at the end or after the file named with `--after`, SHALL bring the reading order in step and SHALL write its first history line. `--role` SHALL create other front and back matter in the stage draft, or a part file without a stage. For a file that exists and has no history, the command SHALL register it without changing its text.

#### Scenario: Second chapter

- **WHEN** `book add ch02 --title "Second"` runs in a new book
- **THEN** the chapter follows the first one in the reading order, its stage is idea and `book check` passes

#### Scenario: Written by hand

- **WHEN** a chapter file without history is listed in `Book.txt`
- **THEN** `book check` names `book add` as the fix, and after that command the text is unchanged and the chapter starts in idea

#### Scenario: Name in use

- **WHEN** the chapter already has a history
- **THEN** the command is refused and changes nothing

### Requirement: Reading order from Book.txt

`manuscript/Book.txt` SHALL be the only place where the reading order is edited. `book sync` SHALL write that order to the book note as numbered `includes` edges, and running it twice SHALL change nothing the second time.

#### Scenario: Chapter moved

- **WHEN** two lines of `Book.txt` are swapped and `book sync` runs
- **THEN** the `order` of both chapters in the graph is swapped

#### Scenario: Order out of step

- **WHEN** `Book.txt` changed and `book sync` did not run
- **THEN** `book check` fails and says to run `book sync`

### Requirement: Book check

`book check` SHALL report missing, repeated and unlisted chapters, config errors, broken links, ontology violations and failing listings in one run, each with file, line where known and a level. It SHALL exit 1 when there is an error, 0 with warnings only, and 2 when it could not run. It SHALL change no file, except for the listing results that `--code` records.

#### Scenario: Several problems

- **WHEN** a book has a missing chapter and a broken link
- **THEN** one run reports both and exits 1

#### Scenario: Machine output

- **WHEN** `book check --json` runs
- **THEN** it prints one JSON document with every finding

#### Scenario: Check changes nothing

- **WHEN** `book check` runs on a book with a changed final chapter and an outdated listing
- **THEN** every file is as before

### Requirement: Book status

`book status` SHALL show the stage of the book and of each chapter in reading order, words against target, the last gate result, blocker and major findings that are not settled, and overrides in force, and SHALL run the queries in the book's `queries/` folder.

#### Scenario: Progress at a glance

- **WHEN** a book has chapters in draft, beta and final
- **THEN** the table lists them in reading order with their stage and words

#### Scenario: Author query

- **WHEN** a `.cypher` file is added to `queries/`
- **THEN** its result appears in `book status` without other setup
