# Spec Delta

## ADDED Requirements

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
