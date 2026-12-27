---
type: Decision
openspec: [private-packs]
---
# Private packs

Rules that are not part of the tool, such as those of a publisher, installed on the author's computer and used in books.

## A pack is read and never run

A pack is a folder of YAML and Markdown. It names conditions, reviews and stages the tool has, and brings none of its own.

- motivated_by:: [[decisions#Rules of a publisher come in a pack]]

[[src/packs/packs.ts#readPack]]. Unknown settings and links are refused, so a mistake shows at installation. The definition passes the same rule check as those of the tool, so a pack cannot drop the confirmation of overrides.

## A publisher can wait for the tool

A pack may name a format or condition of a later version. It installs, its publisher is not offered, and the list says what is missing.

- motivated_by:: [[decisions#Rules of a publisher come in a pack]]

Its styles, instructions and forms work before that. The Manning pack is the first case, waiting for the changes `manning-manuscript` and `manning-rounds`.

## Packs are loaded for one command

Each command loads the installed packs, adds their publishers and takes them out at the end. Nothing else in the tool knows where a publisher came from.

- motivated_by:: [[decisions#Book type and publisher are two choices]]

[[src/packs/packs.ts#loadPacks]]. A pack that is missing stops every command that reads the config. Going on with the rules of the tool would review a book by the wrong rules without a word.

## Pack text stays out of the repository

Role files, saved edits and run records hold pack text. The tool adds them to the local exclude file, which Git never shares.

- motivated_by:: [[constraints#Publisher guidance is not redistributed]]

[[src/packs/private.ts#keepPrivate]]. `.gitignore` would do the same for all and tell every reader of the repository about it. Files tracked earlier are only reported, since taking them out changes the author's index.

## A book records the version of its packs

The history holds name, version and fingerprint, never the address. A check compares them with what is installed.

- motivated_by:: [[role-instructions#Changed instructions leave reviews standing]]

[[src/packs/book.ts#recordPacks]]. An address may name a private repository or person, so it stays on the computer.
