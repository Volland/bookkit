---
type: Decision
openspec: [book-graph]
---
# Book graph

The whole book folder as one typed graph, read through `tg`, and the cleaning that keeps graph lines away from readers.

## The tool calls tg

Queries go through the `tg` program of the tool and read its JSON. One module knows its output.

- motivated_by:: [[decisions#The graph and its ontology come from Typed Graph]]

[[src/tg.ts#cypher]] is the adapter. The `notes` list in `.tg/config.json` of a book decides what the graph sees, and `book check` fails when a listed file is missing from it.

Rejected: importing the core library, whose interface is not promised to stay stable, and a second graph reader inside the tool.

## The ontology is vendored

Four gallery ontologies are copied into each new book from the tagged Typed Graph release, and a lock file records their hashes.

- motivated_by:: [[decisions#The graph and its ontology come from Typed Graph]]
- supersedes:: [[decisions#A private copy of the ontology in the prototype]]

`scripts/vendor-ontologies.mjs` writes the copy. Types of the author go into other files of `Types/`.

The tool depends on `~0.45.0` from npm. The files are the same as in 0.44.0, which first had what the gates need but was never published there.

## One cleaning step for every format

Front matter, typed edges, link sections and author notes are removed from prose before any format is written. Code is never touched.

- motivated_by:: [[decisions#Books are written in Markua]]

[[src/formats/markua.ts#cleanText]]. A build fails when graph syntax would remain.
