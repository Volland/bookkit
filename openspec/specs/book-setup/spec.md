# book-setup Specification

## Purpose

Guides the author through the choices of a new book and lets each book choose its own workflow.

## Requirements

### Requirement: Setup wizard

`book new <folder>` in an interactive terminal SHALL ask only for the title, author profile, main reader, style guides, shops, early access, workflow and, optionally, the promise of the book in one sentence. It SHALL skip each question that an option already answers. Each question SHALL explain its choices in one line and, except the title, SHALL have a default. Files SHALL be written only after the author confirms the summary.

#### Scenario: Answers become the config

- **WHEN** the author answers every question and confirms the summary
- **THEN** the config holds every answer and the new book passes `book check`

#### Scenario: Stopped before the end

- **WHEN** the author stops the wizard before confirming the summary
- **THEN** no file or folder is created

#### Scenario: Answer given as an option

- **WHEN** `book new my-book --title "My Book"` runs in an interactive terminal
- **THEN** the wizard does not ask for the title and shows it in the summary

#### Scenario: Promise left empty

- **WHEN** the author leaves the promise empty
- **THEN** the book is created and the summary shows the promise as open

### Requirement: Summary that can be changed

The summary SHALL show every answer and every group of questions that is asked later, with the defaults of the group. The author SHALL be able to change any answer from the summary and to open any group there, without answering the other questions again. When a changed answer makes another one invalid, the wizard SHALL ask that one again.

#### Scenario: One answer corrected

- **WHEN** the author picks the workflow in the summary and changes it
- **THEN** only the workflow is asked again and the summary shows the new answer

#### Scenario: Going deeper

- **WHEN** the author opens the layout group in the summary and selects cream paper
- **THEN** the config holds cream paper and the layout group counts as answered

#### Scenario: Answers that no longer fit

- **WHEN** the author removes Leanpub in the summary and early access was selected
- **THEN** the wizard says why early access is not possible and asks for it again

### Requirement: Questions asked when they matter

Every question outside the start SHALL belong to a named group with a moment at which it matters. This release SHALL have `reviewers`, the names of the people who review, due when the first chapter reaches alpha, and `layout`, the page size, interior and paper, due when a chapter is final or a print build exists. `book new --full` SHALL ask every group at the start.

#### Scenario: Everything at the start

- **WHEN** `book new my-book --full` runs in an interactive terminal
- **THEN** every group is asked before the summary and none is open afterwards

### Requirement: Reminder of open questions

From its moment on `book status` SHALL name each unanswered group with its defaults and the command `book setup <group>`. No other command SHALL ask these questions or stop because of them. Until a group is answered its defaults SHALL apply, and keeping the defaults SHALL count as an answer.

#### Scenario: Group becomes due

- **WHEN** the first chapter reaches alpha and no reviewer is named
- **THEN** `book status` names the group `reviewers` and the command `book setup reviewers`

#### Scenario: Not due yet

- **WHEN** every chapter is in idea, outline or draft
- **THEN** `book status` does not ask for reviewers

#### Scenario: Build goes on

- **WHEN** `book build print` runs and the layout group is unanswered
- **THEN** the build uses the default layout and asks nothing

### Requirement: Profile and reader made on the way

When no author profile exists, or the author wants another one, the wizard SHALL create it from the name, a short bio and links. When no audience fits, it SHALL create one from what the reader knows, does and wants. Only the name SHALL be required. Neither file SHALL be written before the summary is confirmed.

#### Scenario: First book on a computer

- **WHEN** `book new` runs and no profile exists
- **THEN** the wizard asks for the name, bio and links, and after confirmation the profile is stored and the book uses it

#### Scenario: Own reader

- **WHEN** the author describes a new main reader
- **THEN** the book has an audience note with that description and it is the primary audience

### Requirement: Setup without questions

Every wizard answer SHALL also be available as an option of `book new`. With `--yes`, or without an interactive terminal, the command SHALL ask nothing, SHALL need a title and an existing author profile, and SHALL use the default for every other missing answer. The default main reader SHALL be a sample audience of the tool, and `book check` SHALL warn until the author changes or confirms it. A value that is not a valid choice SHALL be an error that lists the valid ones.

#### Scenario: Script creates a book

- **WHEN** `book new my-book --title "My Book" --profile me --workflow manual` runs without a terminal
- **THEN** the book is created without a question

#### Scenario: Title or profile missing

- **WHEN** `book new my-book --yes` runs without a title or a profile
- **THEN** the command fails, names each missing option and creates nothing

#### Scenario: Sample reader

- **WHEN** a book is created with `--yes` and no audience is given
- **THEN** it uses the sample audience, and `book check` warns and exits 0

#### Scenario: Unknown workflow

- **WHEN** `--workflow fast` is given
- **THEN** the command fails, lists the workflows of the installed version and creates nothing

### Requirement: Workflow choice

A workflow SHALL be a named set of answers stored in the config: who does the technical, beta and editorial review. The author SHALL be able to start from a named workflow and change single answers. A workflow SHALL NOT remove a review, an approval or any other gate condition. The wizard SHALL offer only workflows that the installed version can run. `manual`, where people do every review, SHALL always be offered and SHALL be the default.

#### Scenario: Workflow of a later release

- **WHEN** the installed version has no agent stages and the wizard asks for the workflow
- **THEN** no workflow with agents is offered

#### Scenario: Gates stay

- **WHEN** any workflow is chosen and a chapter has no beta review
- **THEN** `book advance` to editorial fails

### Requirement: Shops and early access

The config SHALL name the shops the book is made for, one or more of Leanpub and KDP, and whether the book has an early access stage. Early access SHALL need Leanpub, because KDP sells complete books only. `book status` SHALL show only the chosen shops, and `book release` for another shop SHALL be refused with the command that adds it. A shop that already has a release SHALL NOT be removed, and early access SHALL NOT be switched off while the book is in that stage.

#### Scenario: Early access without Leanpub

- **WHEN** the config selects only KDP and early access
- **THEN** `book check` fails and names both settings

#### Scenario: Shop not chosen

- **WHEN** a book is made for Leanpub only and `book release kdp` runs
- **THEN** it is refused and names `book setup`

#### Scenario: Shop with a release

- **WHEN** a book was released on Leanpub and the author removes Leanpub in `book setup`
- **THEN** the change is refused and the release is named

#### Scenario: Early access in use

- **WHEN** the book is in early-access and the author switches early access off
- **THEN** the change is refused and the stage is named

### Requirement: Change the setup later

`book setup` SHALL open the summary of an existing book with its current answers, where any answer can be changed and any group opened, and `book setup <group>` SHALL open one group directly. It SHALL show what would change and SHALL write only confirmed changes. It SHALL keep comments and other values of the config, SHALL NOT change a manuscript file or a stage, and SHALL name each chapter whose next gate now asks for something else.

#### Scenario: Nothing changed

- **WHEN** the author keeps every answer
- **THEN** no file changes

#### Scenario: Comments kept

- **WHEN** the author changes the shops in a config that has comments
- **THEN** only the shops differ and every comment is still there

### Requirement: Recorded workflow changes

A change of the workflow or of early access SHALL need a person at an interactive terminal and SHALL be recorded in the history with the old and new values. `book check` SHALL report a workflow or early access setting in the config that differs from the last recorded one. A gate that already passed SHALL stay passed.

#### Scenario: Edited by hand

- **WHEN** someone edits the workflow in the config by hand
- **THEN** `book check` fails and says to confirm it with `book setup`

#### Scenario: Changed halfway

- **WHEN** the workflow changes while a chapter is in beta
- **THEN** the chapter stays in beta and its next gate uses the new workflow

### Requirement: Programs named at setup

The wizard SHALL list each outside program the installed version can use, with its purpose, whether the current choices need it, and whether it is installed. A missing program SHALL NOT stop the setup, and `book check` SHALL warn about one that the current choices need until it is installed. `book setup --programs` SHALL print the same list for an existing book without asking anything.

#### Scenario: Validator missing

- **WHEN** the EPUB validator is not installed and a Kindle edition is planned
- **THEN** the list says that production needs it and how to install it, the book is created and `book check` warns

#### Scenario: No Kindle edition

- **WHEN** the only KDP edition is the paperback
- **THEN** the validator is listed as not needed and `book check` does not mention it

### Requirement: New questions reach existing books

When an upgrade brings setup questions that a book has not answered, `book upgrade` SHALL name them and `book setup --new` SHALL ask only those. Until they are answered their defaults SHALL apply, and a default SHALL NOT change how the book worked before.

#### Scenario: Upgrade of an older book

- **WHEN** a book made with an earlier release is upgraded to one with agent workflows
- **THEN** the upgrade names the new questions and the book keeps the `manual` workflow

### Requirement: Workflows with agents and editors

The setup wizard SHALL also offer three workflows. In `assisted`, agents do every review. In `editor`, people do every review and an outside editor does the editorial one. In `assisted-editor`, agents do the technical and beta reviews and an outside editor does the editorial one. The default SHALL stay `manual`. The program list SHALL name the agent program and Eddie Doc for the workflows that need them.

#### Scenario: Agents first, editor last

- **WHEN** the author chooses `assisted-editor`
- **THEN** the config asks an agent for the technical and beta reviews and a person for the editorial review

#### Scenario: One answer changed

- **WHEN** the author starts from `assisted` and sets the beta review to a person
- **THEN** the config keeps agents for the other reviews and the summary shows the workflow as changed

#### Scenario: Eddie Doc missing

- **WHEN** the author chooses `editor` and Eddie Doc is not installed
- **THEN** the wizard shows how to install it, the book is created and `book check` warns

### Requirement: File format for editors

The group `reviewers` SHALL also ask in which format each outside editor gets the text, PDF or Word, with Word as the default. Only people the workflow needs SHALL be asked for.

#### Scenario: Editor named later

- **WHEN** the first chapter of a book with the workflow `assisted-editor` reaches alpha
- **THEN** `book status` names `book setup reviewers`, which asks for the editor's name and format and for no technical or beta reviewer

### Requirement: Spending choices

When a workflow with agents is chosen, the wizard SHALL ask at the start for the cost limits of one command and of one month. Both SHALL have a default, and choosing no limit SHALL need a clear answer.

#### Scenario: Agents without an answer

- **WHEN** a book is created with a title, a profile and `--yes --workflow assisted`
- **THEN** the config holds the default limits

### Requirement: Figure and cover choices

The setup SHALL have the group `palette`, the figure palette with the author profile as default, due with the first figure, and the group `cover`, due when the book is complete. The source of the cover SHALL be art from Gemini, art from ChatGPT, prompts to paste, or a finished file. It SHALL say whether the key of the chosen service is set, SHALL never ask for the key itself, and SHALL default to prompts to paste.

#### Scenario: Cover question comes late

- **WHEN** a book reaches complete and the cover group is unanswered
- **THEN** `book status` names `book setup cover`, and before that stage it did not

#### Scenario: Service without a key

- **WHEN** the author chooses Gemini and no key is in the environment
- **THEN** the wizard names the variable to set, and until then `book cover art` writes prompts to paste

### Requirement: Shop choices

The setup SHALL have the group `kdp`, with the planned editions, paperback or Kindle or both, and KDP Select, and the group `prices`, with the price plan to start from. Both SHALL be due before the first release in a shop they concern, and `kdp` SHALL exist only when KDP is chosen. The default SHALL be both editions without KDP Select. It SHALL refuse KDP Select together with Leanpub and SHALL say why.

#### Scenario: Select and Leanpub in the wizard

- **WHEN** Leanpub is chosen and the author selects KDP Select
- **THEN** the wizard explains the exclusivity and asks for one of the two

#### Scenario: Leanpub only

- **WHEN** only Leanpub is chosen
- **THEN** no KDP question is asked

### Requirement: Model choice

The setup SHALL have the group `models`, asked only when the workflow has agent reviews, and due when the first chapter reaches beta. It SHALL ask what the copy check runs on, offer Claude and the local models installed in Ollama, and default to Claude. After a local choice it SHALL name `book agents test copy`. The program list SHALL include Ollama and say whether a role needs it.

#### Scenario: Choose a local copy editor

- **WHEN** the author runs `book setup models` and picks `ollama/qwen4:latest`
- **THEN** the config sets only the copy role to it, and the setup names the test command

#### Scenario: Ollama absent

- **WHEN** Ollama is not running during the setup
- **THEN** only Claude is offered, the setup says why, and it finishes

#### Scenario: Model named as an option

- **WHEN** `book setup models --copy-model ollama/qwen4:latest --yes` runs while Ollama is off
- **THEN** the value is stored, with a warning that it could not be checked

#### Scenario: People do every review

- **WHEN** the workflow is `manual`
- **THEN** the group `models` is never due

### Requirement: Claude Code first

A new book SHALL run every agent role on Claude Code. When its workflow has agent reviews, `book new` SHALL say so and name `book setup models`. That group SHALL explain the choice before it asks, keep the current model on an empty answer, say for each installed local model how it did in the tool's own trial or that it was not tried, and take `claude` as the way back.

#### Scenario: New book with agents

- **WHEN** a book is created with the workflow `assisted` and no model is named
- **THEN** every role is on Claude Code, and the command says so and names `book setup models`

#### Scenario: Help with the choice

- **WHEN** `book setup models` runs with `qwen4:latest`, `gemma4:e4b` and an unknown model installed
- **THEN** the results of the first two and "not tried" for the third are shown, and an empty answer keeps Claude Code

#### Scenario: Back to Claude Code

- **WHEN** the copy role is on a local model and the author answers `claude`
- **THEN** every role runs on Claude Code again
