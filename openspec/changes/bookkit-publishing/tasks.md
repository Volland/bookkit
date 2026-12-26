# Tasks

## 1. Leanpub kit

- [ ] 1.1 Read the current Leanpub fields and royalty rates from its help pages into dated data files. Verify: each value has a source and a date
- [ ] 1.2 Fill metadata from config and stages and compare it across shops. Verify: a differing subtitle is reported
- [ ] 1.3 Write the skills for page texts with references, and protect edited files. Verify: an unbacked selling point fails and an edited teaser survives
- [ ] 1.4 Write the price plan with income per sale and the Kindle price rules. Verify: calculated examples, a Kindle price too close to print and a lower Leanpub price
- [ ] 1.5 Write release notes and launch texts from the history. Verify: two chapters made final since the last release are named
- [ ] 1.6 Annotate the code of `leanpub-kit` with `@tg: implements:: [[openspec:leanpub-kit#<Requirement>]]` for each of: "Book page texts", "Honest selling points", "Metadata", "Price plan", "Launch texts"; and put `@tg: verifies:: [[openspec:leanpub-kit#<Requirement>#<Scenario>]]` above the test of each of its 8 scenarios. Verify: `tg trace leanpub-kit --gaps` reports nothing for them
- [ ] 1.7 Describe `leanpub-kit` in `tg.md/leanpub-kit.md` with typed sections and `openspec: [leanpub-kit]` in its front matter. Verify: `tg check` passes

## 2. KDP package

- [ ] 2.1 Read the current KDP limits into dated data files. Verify: each value has a source and a date
- [ ] 2.2 Write the upload folder with its version check, the limit checks and the sheet. Verify: tests for an old wrap, a low-resolution image, a drafted chapter, an unknown origin and both AI answers
- [ ] 2.3 Add the permissions condition to the production gate and the proof condition to `book release kdp`, and let the gates follow the planned editions. Verify: a Kindle-only book needs no print files, a requested permission closes the gate and a rebuilt interior needs a new proof
- [ ] 2.4 Annotate the code of `kdp-package` with `@tg: implements:: [[openspec:kdp-package#<Requirement>]]` for each of: "Upload folder", "KDP limits", "Upload sheet", "Exclusivity warning"; and put `@tg: verifies:: [[openspec:kdp-package#<Requirement>#<Scenario>]]` above the test of each of its 6 scenarios. Verify: `tg trace kdp-package --gaps` reports nothing for them
- [ ] 2.5 Describe `kdp-package` in `tg.md/kdp-package.md` with typed sections and `openspec: [kdp-package]` in its front matter. Verify: `tg check` passes

## 3. Release record

- [ ] 3.1 Implement `changes` and `edition new` on the existing release record. Verify: a fixture book is released, changed in one chapter and compared
- [ ] 3.2 Annotate the code of `release-record` with `@tg: implements:: [[openspec:release-record#<Requirement>]]` for each of: "What changed since", "Second edition"; and put `@tg: verifies:: [[openspec:release-record#<Requirement>#<Scenario>]]` above the test of each of its 3 scenarios. Verify: `tg trace release-record --gaps` reports nothing for them
- [ ] 3.3 Describe `release-record` in `tg.md/release-record.md` with typed sections and `openspec: [release-record]` in its front matter. Verify: `tg check` passes

## 4. Integration

- [ ] 4.1 Annotate the code of `stage-gates` with `@tg: implements:: [[openspec:stage-gates#<Requirement>]]` for each of: "Permissions condition", "Proof condition", "Gates follow the editions"; and put `@tg: verifies:: [[openspec:stage-gates#<Requirement>#<Scenario>]]` above the test of each of its 4 scenarios. Verify: `tg trace stage-gates --gaps` reports nothing for them
- [ ] 4.2 Add the groups `kdp` and `prices` to the setup questions. Verify: Select with Leanpub is refused and a book for Leanpub only gets no KDP question
- [ ] 4.3 Annotate the code of `book-setup` with `@tg: implements:: [[openspec:book-setup#<Requirement>]]` for each of: "Shop choices"; and put `@tg: verifies:: [[openspec:book-setup#<Requirement>#<Scenario>]]` above the test of each of its 2 scenarios. Verify: `tg trace book-setup --gaps` reports nothing for them
- [ ] 4.4 Record this change's decisions and constraints in `tg.md/decisions.md` and `tg.md/constraints.md` as typed sections, with `motivated_by`, `supersedes` and `constrains:: [[openspec:<capability>#<Requirement>]] {strength: must}` edges. Verify: `tg ontology check` passes
- [ ] 4.5 Run the whole workflow of this release on a throwaway book made with `book new`, using placeholder text only. Verify: every command in the README works as written
- [ ] 4.6 Run `tg check`, `tg ontology check` and `tg trace <capability> --gaps` for `stage-gates`, `book-setup`, `leanpub-kit`, `kdp-package`, `release-record` and close every gap. Verify: all report nothing
