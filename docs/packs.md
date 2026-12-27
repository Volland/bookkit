# Private packs

A pack holds rules that BookKit does not ship, such as the house rules of your publisher. You keep it in a folder or a private Git repository and install it on each computer you write on.

## Use a pack

```bash
book pack add ./acme-pack                          # from a folder
book pack add git@github.com:you/acme-pack.git     # or from Git, with the access you already have
book pack list                                     # version, source, and what it brings
```

If the pack describes a publisher, a new book can take it: `book new my-book --publisher acme`. To add its rules to a book you already have:

```bash
cd my-book
book pack use acme
book prompt development    # the rules of the pack, and the file each comes from
```

A style of the pack counts once you add its name to `styles` in `book.config.yaml`. `book pack drop acme` takes the pack out of the book again.

## Update a pack

```bash
book pack update acme      # fetch it again from where it came
cd my-book && book sync    # update the role files of each book that uses it
```

`book check` warns until a book is synced. Finished reviews stay valid. An update that has a mistake is refused, and the installed version stays.

`book pack remove acme` deletes it from the computer. Books that use it stop with a message until it is installed again.

## Write a pack

```
acme-pack/
  pack.yaml                 needed
  publisher.yaml            how a book for this publisher runs
  prompts/all.md            rules for every role
  prompts/development.md    rules for one role
  styles/acme.md            a style guide with limits and banned words
  audiences/<name>.md       a reader
  proposals/<name>.md       a proposal form
```

`pack.yaml`:

```yaml
name: acme              # lower case; also the name of the publisher
version: "1.0.0"
description: House rules of Acme
tool: "0.5.0"           # the oldest BookKit it works with; may be left out
```

`publisher.yaml` names stages, conditions and reviews that BookKit has:

```yaml
types: [technical]
format: markua
outputs: [epub]
gates:                             # book stages in order, and what each asks for
  complete: [final-files]
  published: [overrides, author-confirms]
reviews:
  development: {by: person, author_may: false}
corrections: [published]           # stages in which final chapters may still be corrected
overrides_before: published
workflows: {offered: [manual, assisted], default: manual}
```

`chapter_gates` adds conditions to the milestones `drafted`, `readable` and `final`. A condition with a setting is written `{use: review, with: {kind: development}}`. `delivery`, `commands` and `groups` can be left out.

Check it before you install it:

```bash
book pack check ./acme-pack
```

A pack is only data. BookKit runs nothing from it and refuses links to other files and settings it does not know. A publisher cannot remove the rules every book keeps, such as confirming overrides before the end.

If a publisher needs something your version of BookKit does not have, the pack installs and `book pack list` says what is missing. The publisher is offered once BookKit has it. Prompts, styles and forms work right away.

## What stays private

The text of a pack is copied into the role files and run records of a book. BookKit excludes `.claude/agents/`, `prompts/edited/` and `.book/runs/` from Git on your computer, and `book check` warns when Git already tracks one of them. This has limits:

- Someone who gets the folder itself, not the repository, gets those files too.
- Reviews are part of the book, and a reviewer may quote a rule.
- The rules are sent to the model that runs the role. With Claude they leave your computer; with [a local model](workflows.md#models-claude-local-or-both) they do not.
- Run records are no longer in the repository, so back them up another way if you need them.

Check what your publisher allows before you put its documents in a pack. Rules in your own words are safer and work better as prompts.
