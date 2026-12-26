# book-graph Specification

## Purpose

Keeps the thinking, the book and the feedback on it in one typed graph that people and agents query.

## Requirements

### Requirement: Whole book in one graph

The chapters, ideas, sources, thinking notes, papers, reviews and lessons of a book SHALL all be nodes of one graph read by `tg`, from Markdown files outside its docs folder. Drafts and generated files SHALL NOT be part of it.

#### Scenario: Chapter is a node

- **WHEN** a new book is queried for `Chapter`
- **THEN** its first chapter is returned with its title and stage

#### Scenario: Generated files stay out

- **WHEN** the book has been built
- **THEN** no file of the build or output folder is a node

### Requirement: No silent gaps

`book check` SHALL fail when a file listed in `Book.txt` is neither a chapter nor a part in the graph, and SHALL name the file and the likely reason, so an empty graph is never reported as healthy.

#### Scenario: Chapter without a type

- **WHEN** a listed chapter has no type in its front matter
- **THEN** `book check` fails and names that chapter

#### Scenario: Notes setting broken

- **WHEN** the graph settings no longer cover `manuscript/`
- **THEN** `book check` fails instead of reporting ok

#### Scenario: Part file listed

- **WHEN** `Book.txt` lists a file whose type is a part
- **THEN** `book check` accepts it

### Requirement: Book ontology from tg

A book SHALL use the `techbook` ontology of the Typed Graph gallery together with the manuscript, zettelkasten and core ontologies it builds on, unchanged. An author SHALL be able to add types and edge types in separate schema notes that upgrades leave alone.

#### Scenario: Same files as the gallery

- **WHEN** the schema notes of a new book are compared with the gallery files of the pinned `tg` version
- **THEN** they are identical

#### Scenario: Own type kept

- **WHEN** an author adds a schema note with a type and upgrades the tool
- **THEN** the note is unchanged and its type still works

### Requirement: From thought to chapter

A thinking note SHALL be able to record which idea, claim or chapter it grew into, and `book trace <chapter>` SHALL list the notes, sources, claims, examples, listings, figures and lessons behind a chapter.

#### Scenario: Trace a chapter

- **WHEN** a permanent note grew into a claim that appears in chapter 2
- **THEN** `book trace ch02` lists the claim and the note

#### Scenario: Unsupported claim shown

- **WHEN** a claim in the chapter has no source
- **THEN** the trace marks it as unsupported

### Requirement: Graph lines never reach readers

Front matter, typed edge lines, link sections and notes to the author SHALL be removed from every published format, and a build SHALL fail when any of them would remain. Code blocks and inline code SHALL be left exactly as written and SHALL NOT be searched for graph lines.

#### Scenario: Clean output

- **WHEN** a chapter with front matter, a Links section and typed edges is built
- **THEN** none of that text appears in the PDF, the EPUB or the Leanpub copy

#### Scenario: Wiki link in prose

- **WHEN** a sentence contains `[[Idempotent consumer]]`
- **THEN** the published text shows "Idempotent consumer" as plain words

#### Scenario: Brackets in code

- **WHEN** a Bash listing contains `[[ -f x ]]` and a line that looks like a typed edge
- **THEN** both are printed unchanged and the build does not fail
