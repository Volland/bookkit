# asciidoc-chapters Specification

## Purpose

Reads, checks and edits AsciiDoc chapters and keeps the tool's data out of them.

## ADDED Requirements

### Requirement: AsciiDoc is read as text and code

In a book whose publisher uses AsciiDoc, every command SHALL read `.adoc` chapters and tell prose, headings, listings, code annotations, tables, captions, comments and document attributes apart. Word counts and wording measures SHALL cover prose only. Agents SHALL receive the chapter without comments, in AsciiDoc. The tool SHALL NOT convert a chapter to another format.

#### Scenario: Words of a chapter

- **WHEN** a chapter holds prose, a listing, a comment block and document attributes
- **THEN** `book status` counts the words of the prose only

#### Scenario: Wording measured

- **WHEN** a paragraph without markup stands once in an AsciiDoc and once in a Markua chapter
- **THEN** both give the same counts in `book wording`

### Requirement: Tool data beside the chapter

Stage, typed edges, overrides and other data of the tool SHALL be kept in a note `notes/chapters/<id>.md` that links to the chapter file. The tool SHALL NOT write front matter, graph lines or comments of its own into an AsciiDoc chapter. The graph SHALL show the note as the chapter. A listed chapter without a note SHALL be an error of `book check` that names the command to add it.

#### Scenario: Stage changes

- **WHEN** `book advance ch05` moves a chapter to beta
- **THEN** the note holds the new stage and the `.adoc` file is the same, byte for byte

#### Scenario: Chapter in a query

- **WHEN** `book status` runs a query for chapters in beta
- **THEN** the AsciiDoc chapter is found through its note

### Requirement: Editor anchors survive

Lines of the form `// eddie:<id>` SHALL stay unchanged, once each and directly above the block they belong to, in every change the tool makes. A change that would break this SHALL NOT be written and SHALL be reported.

#### Scenario: Paragraph rewritten

- **WHEN** `book apply` changes a sentence of a paragraph with two anchors above it
- **THEN** both anchors stand unchanged above the new paragraph

#### Scenario: Change across an anchor

- **WHEN** an accepted change would replace text on both sides of an anchor
- **THEN** the chapter stays as it was and the finding is left for the author

### Requirement: Version of an AsciiDoc chapter

The fingerprint of an AsciiDoc chapter SHALL cover everything a reader sees, including code, code annotations, captions, the values of attributes the text uses, and the content of included files. It SHALL ignore comments, editor anchors and white space in prose. The tool SHALL read included files only inside the book folder and SHALL NOT change them.

#### Scenario: Anchor added

- **WHEN** Eddie Doc adds anchors to a chapter with a current review
- **THEN** the review stays current

#### Scenario: Code annotation changed

- **WHEN** the text of a code annotation changes in a final chapter
- **THEN** `book check` reports the chapter as changed

#### Scenario: Included code changed

- **WHEN** a chapter includes `code/server.py` and that file changes after a review
- **THEN** the review is stale, and `book check` names the included file

### Requirement: AsciiDoc problems

`book check` SHALL report, with file and line, a cross-reference without a target, an anchor used twice, an image or an included file that does not exist or lies outside the book folder, an attribute without a value, and a code annotation without its number in the listing or the other way round. TODO markers in comments SHALL count as open, because they are notes to the author.

#### Scenario: Reference to a renamed section

- **WHEN** a chapter refers to an anchor that no chapter defines
- **THEN** `book check` fails and names the line and the anchor
