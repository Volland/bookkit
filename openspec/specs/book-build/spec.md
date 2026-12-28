# book-build Specification

## Purpose

Produces the print PDF, screen PDF, EPUB and Leanpub manuscript of a book from the same Markdown.

## Requirements

### Requirement: Output formats

`book build <target>` SHALL build `print` (PDF for KDP paperback), `screen` (color PDF), `epub` (EPUB 3 for Kindle and shops), `leanpub` (cleaned manuscript) or `all`, into one output folder, and SHALL print path, page count and size of each result.

#### Scenario: Build everything

- **WHEN** `book build all` runs on a new book
- **THEN** four results exist and are listed, with a placeholder cover in the EPUB

#### Scenario: Missing program

- **WHEN** a program the build needs is not installed
- **THEN** the build stops before writing files and says how to install it

### Requirement: Print interior for KDP

The print PDF SHALL have a 6 by 9 inch page by default, embedded fonts, mirrored margins with a gutter that grows with the page count as KDP requires, and no content outside the margins. It SHALL use black and gray only, unless the config selects a color interior.

#### Scenario: Page size

- **WHEN** a book is built for print
- **THEN** every page is 432 by 648 points and every font is embedded

#### Scenario: Longer book, wider gutter

- **WHEN** the page count passes a KDP threshold
- **THEN** the inside margin is at least the KDP minimum for that count

### Requirement: Same result as the reference book

Building a copy of the reference book `l4a` at commit `a048ec7` SHALL give the page count, page size, chapter order and text that its original scripts give, except for differences listed and accepted by the author.

#### Scenario: Reference pages

- **WHEN** a copy of `l4a` at commit `a048ec7` is built for print
- **THEN** the PDF has 348 pages of 432 by 648 points

#### Scenario: Original untouched

- **WHEN** the comparison has run
- **THEN** no file of the original book has changed

### Requirement: Markua dialect

Chapters SHALL be written in Markua, Leanpub's current dialect. Parts, front and back matter, asides, warnings, tips, exercises, question frames, sample markers, figures with captions, footnotes, tables, cross-references and citations SHALL appear in every format with the same content. Syntax the build does not know SHALL be reported with file and line, not printed as text.

#### Scenario: Warning box

- **WHEN** a chapter contains a warning block
- **THEN** PDF and EPUB show it as a warning and the Leanpub copy keeps the source syntax

#### Scenario: Question frame

- **WHEN** a chapter has a `Q>` question followed by its answer
- **THEN** PDF and EPUB show question and answer as one frame and the Leanpub copy keeps the source syntax

#### Scenario: Unknown syntax

- **WHEN** a chapter uses an unsupported directive
- **THEN** the build fails and names file and line

### Requirement: Bibliography

A citation SHALL be written as `[@citekey]` in the text. Citations SHALL be resolved from the source notes of the graph in every format, the Leanpub copy included, and the bibliography SHALL list the cited sources only. A citation without a source note SHALL fail the build. A change of a source note SHALL make earlier builds out of date, whichever folder it is in.

#### Scenario: Missing source

- **WHEN** a chapter cites a key that has no source note
- **THEN** the build fails and names the chapter and the key

#### Scenario: Citation in the Leanpub copy

- **WHEN** a chapter with a citation and a listing is built for Leanpub
- **THEN** the copy shows the resolved citation and the current code, and no citation key

#### Scenario: Source changed after a build

- **WHEN** a source note in `notes/` changes after the print interior was built
- **THEN** the interior counts as out of date, and a change of a note that is no source does not have this effect

### Requirement: Valid EPUB

An EPUB SHALL have a cover, a table of contents, language and author metadata, accessibility metadata and alternative text for every figure. It SHALL be checked with the standard EPUB validator when installed; without it the build SHALL warn, and the production gate of a book that needs an EPUB SHALL NOT pass.

#### Scenario: Figure without text

- **WHEN** a figure has no alternative text
- **THEN** the EPUB build reports it as an error

#### Scenario: Validator missing

- **WHEN** the validator is not installed and the book is made for KDP
- **THEN** the build warns and production stays closed

### Requirement: Placeholder cover

A book without a finished cover SHALL be built with a plain cover made from its title and author, and the build SHALL say that it is a placeholder. The author SHALL be able to supply a finished cover file instead.

#### Scenario: New book

- **WHEN** an EPUB is built from a new book
- **THEN** it has a placeholder cover with the title and the author

#### Scenario: Own cover file

- **WHEN** the config names a finished cover file
- **THEN** the EPUB uses that file

### Requirement: Copyright page

Every PDF and EPUB SHALL have a copyright page with the title, edition, copyright holder and year from the config, and the ISBN of that format when one is set. An ISBN with a wrong check digit SHALL be an error.

#### Scenario: ISBN per format

- **WHEN** the config holds one ISBN for print and another for the EPUB
- **THEN** each file shows its own ISBN

#### Scenario: No ISBN

- **WHEN** no ISBN is set for a format
- **THEN** its copyright page has no ISBN line and the build does not fail

### Requirement: Repeatable output

Building the same sources with the same versions of the tool, Typst and Pandoc twice SHALL give the same pages and text, and SHALL NOT need network access.

#### Scenario: Built twice, offline

- **WHEN** a book is built twice without a network
- **THEN** both results have equal text and page count
