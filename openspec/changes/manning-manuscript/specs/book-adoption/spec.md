# book-adoption Specification

## Purpose

Takes over a manuscript that was started without the tool.

## ADDED Requirements

### Requirement: Adopt a manuscript

`book adopt [folder]` SHALL take over an existing folder with a `manuscript/`. It SHALL show the chapters found, their order and stages, every file it would add and every question of the setup that is open, and SHALL write only after the author confirms at an interactive terminal. It SHALL NOT change, move or delete a file that exists. A failed adoption SHALL leave the folder as it was.

#### Scenario: Manning book adopted

- **WHEN** `book adopt --publisher manning` runs in a folder with AsciiDoc chapters and the author confirms
- **THEN** every file that existed is the same, byte for byte, and `book status` lists the chapters

#### Scenario: Author declines

- **WHEN** the author declines the plan
- **THEN** no file is added

#### Scenario: Config already there

- **WHEN** the folder already has a `book.config.yaml`
- **THEN** the adoption stops before it writes and says that the folder is already a book

### Requirement: Files that are in the way

Where a file the tool would add exists already, the adoption SHALL keep the author's file and SHALL say in the plan what the tool would have put there. For files the book works without, such as `CLAUDE.md`, `.gitignore` and `package.json`, it SHALL go on, and `book check` SHALL warn until the named lines are added. For a file the tool must own, such as `book.config.yaml` or its history, it SHALL stop and name it.

#### Scenario: Own instructions for Claude

- **WHEN** the folder has its own `CLAUDE.md` and the author confirms the plan
- **THEN** the file is unchanged, the book is adopted, and the plan showed the lines to add

### Requirement: Reading order from file names

The adoption SHALL propose the reading order and short ids from file names such as `PART1_…`, `CH05_…` and `APPB_…`, with chapters in subfolders of `manuscript/` included. The author SHALL be able to change the order and leave files out before confirming.

#### Scenario: Chapter in a subfolder

- **WHEN** `manuscript/chapters in progress/CH10_Name_Title.adoc` exists
- **THEN** it is proposed as `ch10` after `ch09`

### Requirement: Stages the author confirms

The adoption SHALL ask for the stage of each chapter, with draft as the default, and SHALL record it as adopted, with the date and the fingerprint of the text. An adopted stage SHALL NOT count as a passed gate or as a review: `book status` SHALL mark it, and each later gate SHALL ask for everything it needs. A chapter adopted as final SHALL also need the author's approval in the same step.

#### Scenario: Chapter after its editor's round

- **WHEN** a chapter is adopted in the stage editorial
- **THEN** it needs no technical or beta review, and the gate to final needs an editorial review and the author's approval

#### Scenario: Adopted stages stay visible

- **WHEN** `book history ch05` runs after the adoption
- **THEN** the first line says that the stage was adopted and not reached through gates

### Requirement: Shared or private

When the folder is a Git repository, the adoption SHALL name its remote and ask whether the files of the tool may be committed there. By default they SHALL be private: the adoption SHALL list them in the local exclude file of the repository, which is not shared, and SHALL say that they then need a backup of their own. `book check` SHALL warn when a private file is no longer excluded or is already tracked.

#### Scenario: Repository of the publisher

- **WHEN** the repository has a remote at the publisher and the author keeps the default
- **THEN** `git status` shows no new file, and reviews and notes are not part of the next commit

#### Scenario: Fresh clone

- **WHEN** the repository is cloned again and the private files are copied into it
- **THEN** `book check` warns that they are no longer excluded and names `book sync`, which writes the exclude lines again

### Requirement: Earlier reviews

Reviews made before the adoption SHALL stay where they are and SHALL NOT be turned into findings. The plan SHALL list the rounds Eddie Doc knows for each chapter with their open marks, so the author can choose the right stage.

#### Scenario: Open marks of an earlier round

- **WHEN** a chapter has an Eddie Doc round with two open marks
- **THEN** the plan shows the round and the number two next to the chapter

### Requirement: Chapter file moved

When a listed chapter file is gone and a file with the same id is in another folder of `manuscript/`, `book check` SHALL say so, and `book sync` SHALL point the note and the reading order to the new place. Stage, history and reviews SHALL stay with the chapter.

#### Scenario: Chapter finished

- **WHEN** chapter 10 moves from `chapters in progress/` to `manuscript/` and `book sync` runs
- **THEN** its stage and reviews are the same as before
