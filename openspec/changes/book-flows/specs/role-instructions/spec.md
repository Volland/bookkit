# role-instructions Specification

## Purpose

Builds what an agent role is told from the tool, the book type, the publisher, the author and the book.

## ADDED Requirements

### Requirement: Instructions in layers

The instructions of an agent role SHALL be joined from up to five layers in this order: the tool, the book type, the publisher, the author, and the book. In each layer the text for all roles SHALL come before that for one role. The layer of the book SHALL be `prompts/all.md` and `prompts/<role>.md`. A missing layer SHALL be skipped. The instructions SHALL say that a later layer wins. A file in `prompts/` that names no role SHALL be a warning of `book check`.

#### Scenario: Rule of the book

- **WHEN** `prompts/development.md` says that a chapter opens with a practical example and a development review runs
- **THEN** the agent receives the role of the tool followed by that rule

#### Scenario: No extra layers

- **WHEN** a technical, self-published book has no `prompts/` folder and the author has no layer for `self`
- **THEN** each role receives the same instructions as in the release before this one

#### Scenario: Misspelled role

- **WHEN** a book has `prompts/developmnt.md`
- **THEN** `book check` warns and suggests `development`

### Requirement: Instructions of the author

The author's layers SHALL be `<role>.md` and `all.md` in `prompts/<publisher>/` of the user's config folder and SHALL reach every book with that publisher. A role file made with such a layer SHALL name it. When a layer named there is missing on this computer, `book sync` and runs from the command line SHALL use its text from the role file, and `book check` SHALL warn. Deleting the role file and running `book sync` SHALL drop that text.

#### Scenario: Rules for every book of a publisher

- **WHEN** the author keeps `prompts/manning/development.md` in the config folder and has two books with the publisher `manning`
- **THEN** the development editor of both receives these rules, and no file of either book holds a copy the author has to maintain

#### Scenario: Other computer

- **WHEN** a book is opened on a computer without the author's layers and `book sync` runs
- **THEN** the role files keep the text of the author's layers, and `book check` names the missing layer

#### Scenario: Review on another computer

- **WHEN** the author's layer is missing, the book has a new rule in `prompts/development.md` and a development review runs from the command line
- **THEN** the agent receives the author's rules from the role file and the new rule of the book

### Requirement: Fixed part of a role

Each role SHALL keep a fixed part after its layers, made of the rules that role already has about the form of its answer, exact quotes, changing no file and inventing nothing. A role SHALL NOT gain or lose such a rule through this change. The instructions SHALL say that no layer overrides the fixed part, but only when there is a layer. The tool SHALL check the form of the answer and the quotes whatever the layers say.

#### Scenario: Layer asks for a score

- **WHEN** a layer asks for a table with scores instead of findings
- **THEN** the answer still has to hold findings in the form the tool reads, and any other answer counts as a failed run

### Requirement: Show the instructions

`book prompt <role>` SHALL print the joined instructions of a role with the file each part comes from. It SHALL start no agent and change no file.

#### Scenario: Origin of a rule

- **WHEN** the book has a layer for the beta reader and `book prompt beta` runs
- **THEN** the part from `prompts/beta.md` is shown under that name after the part of the tool

### Requirement: Same instructions in a conversation

The role files in `.claude/agents/` SHALL hold the joined instructions, so a role used by name in Claude Code is told the same as one started from the command line. `book sync` SHALL write them again after a layer changed, and `book check` SHALL report a role file that is behind its layers.

#### Scenario: Layer changed

- **WHEN** the author changes `prompts/copy.md` and runs `book sync`
- **THEN** the copy editor in `.claude/agents/` holds the new rule

#### Scenario: Sync forgotten

- **WHEN** a layer changed and `book sync` did not run
- **THEN** `book check` warns and names `book sync`, and a review from the command line already uses the new rule

### Requirement: Edited role files are kept

When a role file in `.claude/agents/` or a skill file in `.claude/skills/` was changed by hand, `book sync` and `book upgrade` SHALL NOT overwrite it without a copy. They SHALL save a role as `prompts/edited/<role>.md` and a skill as `prompts/edited/skills/<skill>.md`, which are no layers, without replacing an earlier copy, and SHALL name each saved file.

#### Scenario: Edited before the upgrade

- **WHEN** a book of an earlier release has a beta reader edited by hand and is upgraded
- **THEN** the edited text is in `prompts/edited/beta.md`, the upgrade names it, and the role file holds the joined instructions

#### Scenario: Edited skill

- **WHEN** a skill file was changed by hand and the book is upgraded
- **THEN** the edited text is in `prompts/edited/skills/` and the upgrade names it

### Requirement: Edits move to a layer or the config

When a role file was changed by hand, the tool SHALL say how to move its rules into `prompts/<role>.md`, and SHALL name the setting `agents.roles.<role>` when its model was changed. Until the edit is moved or undone, `book check` SHALL warn that runs from the command line do not use it.

#### Scenario: Model changed in the role file

- **WHEN** the author set `model: opus` in the role file of the technical reviewer and upgrades the book
- **THEN** the edited file is saved, and the upgrade names `agents.roles.technical` with the value `claude/opus`

#### Scenario: Edited after the upgrade

- **WHEN** the author edits a role file and does not run `book sync`
- **THEN** `book check` warns, names the file and says that the command line does not use the edit

### Requirement: Reviews after an instruction changed

Each run SHALL record a fingerprint of the instructions it used. A review SHALL keep counting in its gate when instructions change later. When a review is requested again for the same text and the instructions differ, the command SHALL start no agent, SHALL say that the review used earlier instructions, and SHALL name `--again`.

#### Scenario: New rule, old review

- **WHEN** a chapter has a current development review, a rule is added to `prompts/development.md` and the review is requested again
- **THEN** no agent runs, the earlier review stands, and the message names `--again`
