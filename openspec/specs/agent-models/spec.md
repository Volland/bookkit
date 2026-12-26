# agent-models Specification

## Purpose

Lets the author choose which model each agent role runs on, Claude or a local Ollama model, and test a model before trusting its reviews.

## Requirements

### Requirement: Model per role

The config SHALL be able to name a model for each agent role and a default for the others: `claude`, `claude/<model>` or `ollama/<model>`. `claude` SHALL mean Claude with the model named in the role's own file. Without the setting every role SHALL run on `claude`. An upgrade of the book SHALL NOT change the setting.

#### Scenario: One role local

- **WHEN** the config sets the copy role to `ollama/qwen4:latest` and nothing else
- **THEN** a copy review runs on that model and a technical review runs on Claude

#### Scenario: Book without the setting

- **WHEN** a book made before this release runs a review
- **THEN** it runs on Claude with the same model as before

#### Scenario: Unknown role or service

- **WHEN** the config names a role that does not exist or a model such as `llama/x`
- **THEN** the command stops, names the line and lists what is valid

### Requirement: Roles on a local model

A role on an Ollama model SHALL get the same instructions, inputs and answer format as on Claude, and its answer SHALL pass the same checks before anything is written. It SHALL NOT need Claude Code to be installed. When the model can think before it answers, thinking SHALL be on.

#### Scenario: Copy review without Claude Code

- **WHEN** Claude Code is not installed and the copy role is set to an installed Ollama model
- **THEN** the copy review runs and writes a review note that passes the same checks

#### Scenario: Invented quote

- **WHEN** a local model returns a finding whose quote is not in the chapter
- **THEN** the finding is dropped and counted, as for Claude

#### Scenario: Model that can think

- **WHEN** the chosen model supports thinking
- **THEN** the run asks for it

### Requirement: Local means local

A model that Ollama runs on a remote service SHALL NOT be offered, and a role set to one SHALL be refused with the reason.

#### Scenario: Cloud model of Ollama

- **WHEN** a role is set to a model that Ollama marks as running remotely
- **THEN** the command stops, says that the text would leave the machine and sends nothing

### Requirement: No silent switch

When the model of a role cannot do the work, the command SHALL stop, say why and what to do, and leave the book unchanged. It SHALL NOT use another model instead. This SHALL hold when Ollama does not answer, the model is not installed, the input is too long, the answer is cut off or the answer does not have the required format.

#### Scenario: Ollama is off

- **WHEN** a copy review starts and Ollama does not answer
- **THEN** the command exits 2, names the address it tried, and no run on Claude starts

#### Scenario: Model not installed

- **WHEN** the configured model is not installed
- **THEN** the command names it and shows `ollama pull <model>`

#### Scenario: Chapter too long

- **WHEN** the input does not fit the context allowed for local models
- **THEN** the command stops, names the setting that allows more, and writes no review

#### Scenario: Answer cut off

- **WHEN** the model stops because it reached its length limit
- **THEN** the run is recorded as failed and no partial review is written

### Requirement: Local runs are recorded

A run on a local model SHALL be recorded like any other, with the model written as `ollama/<model>` and a cost of 0, and it SHALL NOT count as a run of unknown cost. The review SHALL name the same model. Changing the model of a role SHALL NOT make a finished review out of date; `--again` SHALL ask for a new one.

#### Scenario: Who said this

- **WHEN** an author opens a review written by a local model
- **THEN** it names `ollama/<model>` and the reviewer is not recorded as Claude

#### Scenario: Cost limits

- **WHEN** a command runs local roles only
- **THEN** its cost is $0 and the limit on runs of unknown cost does not stop it

#### Scenario: Model changed after a review

- **WHEN** the copy role gets another model and the chapter has a current copy review
- **THEN** that review still stands, and `--again` runs the new model

### Requirement: Overview of roles

`book agents` SHALL list every role with its model and whether it can run now, and if not, why. It SHALL run no model and change nothing.

#### Scenario: One role cannot run

- **WHEN** the copy role is set to a model that is not installed
- **THEN** `book agents` says so for that role and shows the other roles as ready

### Requirement: Planted-error test

`book agents test copy` SHALL run the copy role on a sample shipped with the tool that holds ten known errors. It SHALL show how many were found, which were missed, how many other findings and unplaced quotes came back, and the time. `--model` SHALL test a model without changing the config. Fewer than seven found SHALL exit 1 with a warning. The test SHALL NOT write a review.

#### Scenario: Weak model

- **WHEN** a model finds three of the ten errors
- **THEN** the command shows `3 of 10`, lists the seven missed ones, warns against using it and exits 1

#### Scenario: Try before choosing

- **WHEN** `book agents test copy --model ollama/gemma4:e4b` runs
- **THEN** that model is tested and the config is unchanged

#### Scenario: Role without a sample

- **WHEN** `book agents test technical` runs
- **THEN** the command says that only the copy role has a test, and runs nothing
