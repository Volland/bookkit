---
type: Decision
openspec: [book-project]
---
# Book project

The folder of one book: what `book new` writes, the config, the reading order, and the two commands that report on it.

## One schema for the config

The config is checked against one schema, so an error names its line and suggests the nearest key. Edits keep the comments of the author.

- motivated_by:: [[decisions#Engine in the tool, version pinned per book]]

Implemented in [[src/config.ts#parseConfig]] and [[src/config.ts#editConfig]].

## Book.txt is the reading order

The `Book.txt` of Leanpub is the only list of files. Its matter markers give each file a role, and the role selects the gates.

- motivated_by:: [[decisions#Books are written in Markua]]
- motivated_by:: [[decisions#Gates follow the role of a file]]

Read by [[src/project.ts#bookFiles]].

## Check never edits

`book check` reports every finding with a code, file and line and changes nothing, so it can run in CI.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]
