# Tasks

## 1. Package and command line

- [x] 1.1 Create the npm package `bookkit` with the command `book`, strict TypeScript, vitest, lint and a CI workflow. Verify: `npm test` and `npm run typecheck` pass and `book --help` lists the commands
- [x] 1.2 Copy the prototype's source and template into this layout without its ontology, and leave the original folder unchanged. Verify: its commands run from the new package
- [x] 1.3 Add a script that vendors the four ontologies from the Typed Graph 0.44.0 tag, and pin `@typedgraph/cli` to it. Verify: a test finds the vendored files identical to the tag

## 2. Writing profiles

- [x] 2.1 Read, merge and validate style files with prose rules and limits, and add `book style`. Verify: tests cover order, override and unknown limits
- [x] 2.2 Read audience notes and the author profile. Verify: tests cover a missing primary audience and a shared profile
- [x] 2.3 Write one general technical style and two sample audiences in our own words. Verify: a check finds no sentence shared with the publisher files, run locally only
- [x] 2.4 Annotate the code of `writing-profiles` with `@tg: implements:: [[openspec:writing-profiles#<Requirement>]]` for each of: "Style guides", "Audiences", "Author profile", "Show what applies", "Own words only"; and put `@tg: verifies:: [[openspec:writing-profiles#<Requirement>#<Scenario>]]` above the test of each of its 8 scenarios. Verify: `tg trace writing-profiles --gaps` reports nothing for them
- [x] 2.5 Describe `writing-profiles` in `tg.md/writing-profiles.md` with typed sections and `openspec: [writing-profiles]` in its front matter. Verify: `tg check` passes

## 3. Book project

- [x] 3.1 Define the `book.config.yaml` schema with defaults, line numbers in errors and name suggestions. Verify: tests cover each error kind
- [x] 3.2 Implement `book new` with the full folder layout, taking answers from options and defaults. Verify: a test creates a book without a terminal and `book check` passes in it
- [x] 3.3 Implement `book sync` for reading order, dashboard and listings. Verify: a second run changes nothing
- [x] 3.4 Implement `book check` with one finding format, exit codes and `--json`. Verify: a fixture book with one defect per code reports all of them, and no file of it changes
- [x] 3.5 Implement `book status` with words and the author's queries; stages, gates and releases join it in sections 8 and 9. Verify: a snapshot test
- [x] 3.6 Implement `book add` for chapters, other matter and existing files; its history line joins in section 8. Verify: tests for a second chapter, `--after`, a part file and a file written by hand
- [x] 3.7 Annotate the code of `book-project` with `@tg: implements:: [[openspec:book-project#<Requirement>]]` for each of: "New book from the template", "Book config", "Config errors", "Layout and publication data", "Add a chapter", "Reading order from Book.txt", "Book check", "Book status"; and put `@tg: verifies:: [[openspec:book-project#<Requirement>#<Scenario>]]` above the test of each of its 15 scenarios. Verify: `tg trace book-project --gaps` reports nothing for them
- [x] 3.8 Describe `book-project` in `tg.md/book-project.md` with typed sections and `openspec: [book-project]` in its front matter. Verify: `tg check` passes

## 4. Book graph

- [x] 4.1 Write the `tg` adapter and the `.tg/config.json` of the template. Verify: `Chapter` nodes of a new book are returned by a query
- [x] 4.2 Fail `book check` when a listed file is neither a chapter nor a part in the graph. Verify: tests for a missing type, a part file and a broken `notes` setting
- [x] 4.3 Implement the function that removes front matter, edges, link sections and author notes and turns wiki links into words. Verify: tests with every form of graph line, and with `[[ ]]` and edge-like lines inside code
- [x] 4.4 Implement `book trace`. Verify: a fixture chapter lists its note, claim and unsupported claim
- [x] 4.5 Annotate the code of `book-graph` with `@tg: implements:: [[openspec:book-graph#<Requirement>]]` for each of: "Whole book in one graph", "No silent gaps", "Book ontology from tg", "From thought to chapter", "Graph lines never reach readers"; and put `@tg: verifies:: [[openspec:book-graph#<Requirement>#<Scenario>]]` above the test of each of its 12 scenarios. Verify: `tg trace book-graph --gaps` reports nothing for them
- [x] 4.6 Describe `book-graph` in `tg.md/book-graph.md` with typed sections and `openspec: [book-graph]` in its front matter. Verify: `tg check` passes

## 5. Code listings

- [x] 5.1 Port snippet reading with regions and the width check from the reference scripts. Verify: tests cover a missing region and a long line
- [x] 5.2 Implement `book check --code` with recorded results and expected output. Verify: tests for pass, fail, "not run by default" and code changed after a pass
- [x] 5.3 Annotate the code of `code-listings` with `@tg: implements:: [[openspec:code-listings#<Requirement>]]` for each of: "Listings from real files", "Listings are run", "Listings fit the page"; and put `@tg: verifies:: [[openspec:code-listings#<Requirement>#<Scenario>]]` above the test of each of its 6 scenarios. Verify: `tg trace code-listings --gaps` reports nothing for them
- [x] 5.4 Describe `code-listings` in `tg.md/code-listings.md` with typed sections and `openspec: [code-listings]` in its front matter. Verify: `tg check` passes

## 6. Book build

- [x] 6.1 Port the Markua translation function by function, each with tests from made-up text. Verify: every construct named in the spec has a test
- [x] 6.2 Port the Typst template and filters for print and screen, with the KDP gutter table. Verify: a PDF test checks page size, fonts and margins
- [x] 6.3 Port the EPUB build with metadata, accessibility data, alternative text checks, placeholder cover and the validator. Verify: the validator accepts the fixture book when installed
- [x] 6.4 Build citations and the bibliography from source notes. Verify: a missing source fails the build
- [x] 6.5 Write the clean Leanpub copy. Verify: no graph line or citation key is left, listings are current and the dialect is unchanged
- [x] 6.6 Write the copyright page with edition and ISBN per format. Verify: tests for two ISBNs, none and a wrong check digit
- [x] 6.7 Write the comparison with a copy of `l4a` at commit `a048ec7`. Verify: 348 pages of 432 by 648 points, equal text, and an unchanged original folder; list accepted differences in `tg.md/book-build.md`
- [x] 6.8 Annotate the code of `book-build` with `@tg: implements:: [[openspec:book-build#<Requirement>]]` for each of: "Output formats", "Print interior for KDP", "Same result as the reference book", "Markua dialect", "Bibliography", "Valid EPUB", "Placeholder cover", "Copyright page", "Repeatable output"; and put `@tg: verifies:: [[openspec:book-build#<Requirement>#<Scenario>]]` above the test of each of its 18 scenarios. Verify: `tg trace book-build --gaps` reports nothing for them
- [x] 6.9 Describe `book-build` in `tg.md/book-build.md` with typed sections and `openspec: [book-build]` in its front matter. Verify: `tg check` passes

## 7. First milestone: a book that builds

- [x] 7.1 Build a throwaway book from `book new` in all formats, and run the comparison with `l4a`. Verify: every result opens, and the comparison lists only accepted differences
- [ ] 7.2 Publish a `0.1.0` package for the author's own use, after asking the author. Verify: `npm install` in an empty folder gives a working `book` command

## 8. Stage gates

- [x] 8.1 Read and write `BookReview` notes with `reviews`, `reads_as` and `comments_on`, and read a missing status as open. Verify: `tg ontology check` accepts a written review with a deferred wording finding, and a review without findings counts for its chapter
- [x] 8.2 Implement the fingerprint and `.book/history.jsonl`. Verify: adding an edge keeps the fingerprint; changing a word or the indentation of code does not
- [x] 8.3 Implement chapter gates as separate conditions, selected by role and read from files and the graph. Verify: one passing and one failing test per condition, and tests for an accepted, a deferred and a stale review
- [x] 8.4 Implement `advance`, `approve`, `confirm`, `back`, `correct`, `history` and the override rules. Verify: tests for a refused approval and a refused force without a terminal, and a force without a reason
- [x] 8.5 Implement book stages, including the confirmation of overrides before production. Verify: a fixture book with its own cover file moves from concept to production, and the placeholder cover closes the gate
- [x] 8.6 Implement `book review --by` with `--finish` and the rule on who may review. Verify: tests for an unfinished review, a review without findings, a text changed while reading, and the author as technical and as beta reviewer
- [x] 8.7 Read the formats a book needs from its shops, and store the rule version in fingerprints and history. Verify: a Leanpub-only fixture reaches production without a wrap, and a test version with a new condition leaves final chapters final
- [x] 8.8 Annotate the code of `stage-gates` with `@tg: implements:: [[openspec:stage-gates#<Requirement>]]` for each of: "Chapter stages", "Gates by role", "Chapter gate conditions", "Who may review", "Review written by a person", "Settled findings", "Reviews belong to a version", "Book stages", "Book gate conditions", "Author approval", "What an approval covers", "Recorded overrides", "Finished work stays finished", "Corrections to a finished book", "New conditions start at the next gate", "Stage history"; and put `@tg: verifies:: [[openspec:stage-gates#<Requirement>#<Scenario>]]` above the test of each of its 39 scenarios. Verify: `tg trace stage-gates --gaps` reports nothing for them
- [x] 8.9 Describe `stage-gates` in `tg.md/stage-gates.md` with typed sections and `openspec: [stage-gates]` in its front matter. Verify: `tg check` passes

## 9. Release record

- [x] 9.1 Implement `book release` with one record per shop, and add stages, gates and releases to `book status`. Verify: an early-access fixture book is released on Leanpub and refused for KDP
- [x] 9.2 Allow the move to published only with a recorded release of the complete book. Verify: a fixture book moves from production to published
- [x] 9.3 Annotate the code of `release-record` with `@tg: implements:: [[openspec:release-record#<Requirement>]]` for each of: "Release", "State per shop"; and put `@tg: verifies:: [[openspec:release-record#<Requirement>#<Scenario>]]` above the test of each of its 3 scenarios. Verify: `tg trace release-record --gaps` reports nothing for them
- [x] 9.4 Describe `release-record` in `tg.md/release-record.md` with typed sections and `openspec: [release-record]` in its front matter. Verify: `tg check` passes

## 10. Engine versions

- [x] 10.1 Record and check the Typst and Pandoc versions. Verify: another version warns for a new book and stops a released one
- [x] 10.2 Implement the tool version check, `upgrade` with a before and after build, template overrides and `eject`. Verify: tests with two package versions show the page count change and a clean decline
- [x] 10.3 Annotate the code of `engine-versioning` with `@tg: implements:: [[openspec:engine-versioning#<Requirement>]]` for each of: "Pinned version", "Pinned layout programs", "Explicit upgrade", "Template override", "Eject"; and put `@tg: verifies:: [[openspec:engine-versioning#<Requirement>#<Scenario>]]` above the test of each of its 7 scenarios. Verify: `tg trace engine-versioning --gaps` reports nothing for them
- [x] 10.4 Describe `engine-versioning` in `tg.md/engine-versioning.md` with typed sections and `openspec: [engine-versioning]` in its front matter. Verify: `tg check` passes

## 11. Guided setup

- [x] 11.1 Define the setup questions as data with group and moment, and use them for the options of `book new`. Verify: every question has an option, a config path and, except title and profile, a default; an unknown value lists the valid ones
- [x] 11.2 Build the wizard with the short start, the summary that can be changed, `--full`, and the creation of a profile and an audience. Verify: tests with a simulated terminal cover a full run, a skipped question, a changed answer, an opened group, a first run without a profile and a stop before the summary
- [x] 11.3 Implement `book setup` and `book setup <group>`, and name due groups in `book status`. `book setup` edits the config in place and records workflow changes. Verify: comments survive, unchanged answers write nothing, a change by hand fails `book check`, and a group is named only from its moment on
- [x] 11.4 Read shops and early access in `book status`, `book release` and the book gates. Verify: tests for a book for Leanpub only, a book for KDP only, a move from concept to complete, and the refusal to drop a shop with a release or early access in use
- [x] 11.5 List the programs with `book setup --programs`, and ask new questions with `book setup --new` after an upgrade. Verify: a question added by a test version reaches an existing book, and its default changes nothing
- [x] 11.6 Annotate the code of `book-setup` with `@tg: implements:: [[openspec:book-setup#<Requirement>]]` for each of: "Setup wizard", "Summary that can be changed", "Questions asked when they matter", "Reminder of open questions", "Profile and reader made on the way", "Setup without questions", "Workflow choice", "Shops and early access", "Change the setup later", "Recorded workflow changes", "Programs named at setup", "New questions reach existing books"; and put `@tg: verifies:: [[openspec:book-setup#<Requirement>#<Scenario>]]` above the test of each of its 29 scenarios. Verify: `tg trace book-setup --gaps` reports nothing for them
- [x] 11.7 Describe `book-setup` in `tg.md/book-setup.md` with typed sections and `openspec: [book-setup]` in its front matter. Verify: `tg check` passes

## 12. Integration

- [x] 12.1 Record this change's decisions and constraints in `tg.md/decisions.md` and `tg.md/constraints.md` as typed sections, with `motivated_by`, `supersedes` and `constrains:: [[openspec:<capability>#<Requirement>]] {strength: must}` edges. Verify: `tg ontology check` passes
- [x] 12.2 Run the whole workflow of this release on a throwaway book made with `book new`, using placeholder text only. Verify: every command in the README works as written
- [x] 12.3 Run `tg check`, `tg ontology check` and `tg trace <capability> --gaps` for `book-project`, `book-setup`, `book-graph`, `writing-profiles`, `stage-gates`, `code-listings`, `book-build`, `engine-versioning`, `release-record` and close every gap. Verify: all report nothing
