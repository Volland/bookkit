# Design

## Context

See proposal.md for the motivation. `book-flows` made a publisher plain data, except that its book stages are a function, and joins role instructions from layers. The rules every flow keeps are checked by the tests of the tool only.

## Decisions

### A pack holds data, never code

A pack names conditions, formats and reviews the tool registers. It cannot bring its own. Installing one can therefore not run a program, and symbolic links are refused so that it cannot read other files.

- motivated_by: `[[constraints#Publisher guidance is not redistributed]]`
- motivated_by: `[[decisions#Book type and publisher are two choices]]`

Rejected: an npm package per publisher, which runs code, needs a registry and is published by one wrong command. A folder named in each book's config, which puts a private path into the book.

### Rules no flow removes are checked at install

The checks of `src/flows/rules.ts` run on a pack when it is installed and each time it is loaded. A pack that breaks one is refused.

### An unknown name waits, a broken rule is refused

A pack may be ahead of the tool. A name the tool does not register makes its publisher wait, with the names listed. Styles, instructions and forms of the same pack can be used at once.

Rejected: refusing the whole pack, which would hold back rules that work today.

### The book names the pack, not its place

The config holds the name. The history holds version and fingerprint. The address stays in the config folder, because a private address is itself private.

### No text from somewhere else when a pack is missing

The author's own layers are taken from the role files on another computer. A pack's are not: the command stops and names the pack.

Rejected: the same fallback, which works only when the private text travels with the book.

### Files with pack text are excluded locally

Role files, saved edits of them and run records hold the text. The tool writes them to the exclude file of the repository, which is not shared, and `book check` warns when Git tracks one.

Rejected: role files that only point to the pack. An agent in a conversation would have to run a command first, and would work without the rules when it does not.

## Risks / Trade-offs

- [A review quotes a rule of the pack] → Reviews belong to the book and stay in Git. The guide says so.
- [Rules reach the service that runs the agent] → The guide says so and names local models.
- [Run records are no longer in Git] → They hold the cost of the month. The guide names them for a backup.
