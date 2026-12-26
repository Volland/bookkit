---
type: Decision
openspec: [book-setup]
---
# Guided setup

The setup questions as data, asked by the wizard, taken as options and changed later.

## One list of questions

Each question has a key, text, default, config path, group and release. The wizard, the options of `book new` and `book setup` read this one list.

- motivated_by:: [[decisions#The setup covers every release]]
- motivated_by:: [[decisions#Setup asks when it matters]]

[[src/setup/questions.ts]]. Whether a group is due is computed from stages and files; the config stores which groups were answered, since a kept default looks like no answer.

The list depends on earlier answers: [[src/setup/questions.ts#questionsFor]] drops a question with one possible answer, so type and publisher are not asked while one of each ships, and a group a publisher owns does not exist elsewhere.

Rejected: all questions at the start, a short start without a reminder, and commands that stop to ask.

## Workflows declare what they need

A workflow names who does each review and which abilities of the tool it needs, so only workflows the installed version can run are offered.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]]

[[src/flows/workflows.ts#offeredWorkflows]]. A publisher can narrow the list and ask for a person.

The editing release offers `manual`, `assisted`, `editor` and `assisted-editor`. Only workflows with an editor ask for the file format, and spending questions default to 5 USD a command, 30 a month and 20 runs.

## The model question waits for beta

The group `models` asks what the copy check runs on, once a chapter reaches beta and agents review. It offers Claude and the local models Ollama has.

- motivated_by:: [[decisions#Setup asks when it matters]]
- motivated_by:: [[decisions#A role can run on a local model]]

[[src/setup/questions.ts]]. It is the only group `book setup` also takes as an option, `--copy-model`, because it changes no gate. A model named while Ollama is off is stored with a warning.

Claude Code runs every role of a new book, and `book new` says so. Before the question the group shows how each installed model did in our trial, from `data/local-models.json`, because a list of names does not help to choose.

## Nothing is written before the yes

The wizard keeps a new profile and reader in memory until the summary is confirmed, and a later change is written only when confirmed and recorded.

- motivated_by:: [[decisions#Setup asks when it matters]]

[[src/setup/wizard.ts#newBook]] and [[src/setup/wizard.ts#setup]].

## A change of publisher keeps the text

Chapters and reviews stay valid when the publisher changes. The book returns to a stage both publishers have, and the former shop settings come back from the history if the change is undone.

- motivated_by:: [[decisions#Book type and publisher are two choices]]

[[src/setup/wizard.ts#setup]]. It needs a reason and the same chapter format. A type or publisher edited by hand in the config is reported by `book check`.
