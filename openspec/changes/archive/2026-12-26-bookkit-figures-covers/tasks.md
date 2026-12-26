# Tasks

## 1. Figures

- [x] 1.1 Write the Excalidraw reader and SVG writer with palette, fonts and grid. Verify: image comparison tests for every element type
- [x] 1.2 Write print and PNG outputs and the test for stale or edited files. Verify: tests for an edited output and a changed source
- [x] 1.3 Write the checks for overflow, text size, overlap, missing characters and color-only meaning. Verify: one failing fixture per check
- [x] 1.4 Port the SVG import and add Mermaid import. Verify: an imported flowchart keeps boxes, labels and arrows
- [x] 1.5 Connect figures to figure notes and the build. Verify: an unused figure is reported, a figure drawn by an agent is marked, and the fixture book embeds its figure in every format
- [x] 1.6 Add the figure condition to the final gate and figures to the chapter fingerprint. Verify: a broken figure closes the gate and a changed one reopens a final chapter
- [x] 1.7 Annotate the code of `figures` with `@tg: implements:: [[openspec:figures#<Requirement>]]` for each of: "One source per figure", "Polished look", "Print version", "Readable at page size", "Mermaid and SVG as starting points", "Figure notes"; and put `@tg: verifies:: [[openspec:figures#<Requirement>#<Scenario>]]` above the test of each of its 8 scenarios. Verify: `tg trace figures --gaps` reports nothing for them
- [x] 1.8 Describe `figures` in `tg.md/figures.md` with typed sections and `openspec: [figures]` in its front matter. Verify: `tg check` passes

## 2. Covers

- [x] 2.1 Write the cover template for wrap, Kindle and Leanpub with spine and safe areas. Verify: sizes match KDP's published examples for three page counts
- [x] 2.2 Write the concept skill and the paste-in path. Verify: a fixture book gets three concepts and an image dropped in the folder is picked up
- [ ] 2.3 Write the Gemini and ChatGPT adapters after reading their current documentation. Verify: tests with recorded answers, and one manual run when the author provides a key Note: both adapters pass the tests with recorded answers; no key is on this computer, so neither has run against its service.
- [x] 2.4 Write the contrast check, comparison sheet and record of origin. Verify: a low-contrast fixture fails and the sheet shows every candidate twice
- [x] 2.5 Connect the cover checks and the page count to the production gate, for the formats the shops need. Verify: a longer interior closes the gate, and a Leanpub-only book needs no wrap
- [x] 2.6 Annotate the code of `covers` with `@tg: implements:: [[openspec:covers#<Requirement>]]` for each of: "Cover concepts", "Art from Gemini or ChatGPT", "Text set by the tool", "Formats", "Compare", "How the cover was made"; and put `@tg: verifies:: [[openspec:covers#<Requirement>#<Scenario>]]` above the test of each of its 9 scenarios. Verify: `tg trace covers --gaps` reports nothing for them
- [x] 2.7 Describe `covers` in `tg.md/covers.md` with typed sections and `openspec: [covers]` in its front matter. Verify: `tg check` passes

## 3. Integration

- [x] 3.1 Annotate the code of `stage-gates` with `@tg: implements:: [[openspec:stage-gates#<Requirement>]]` for each of: "Figure condition", "Cover condition"; and put `@tg: verifies:: [[openspec:stage-gates#<Requirement>#<Scenario>]]` above the test of each of its 4 scenarios. Verify: `tg trace stage-gates --gaps` reports nothing for them
- [x] 3.2 Add the groups `palette` and `cover` to the setup questions. Verify: a chosen service without a key falls back to prompts, and an upgraded book is asked the new questions
- [x] 3.3 Annotate the code of `book-setup` with `@tg: implements:: [[openspec:book-setup#<Requirement>]]` for each of: "Figure and cover choices"; and put `@tg: verifies:: [[openspec:book-setup#<Requirement>#<Scenario>]]` above the test of each of its 2 scenarios. Verify: `tg trace book-setup --gaps` reports nothing for them
- [x] 3.4 Record this change's decisions and constraints in `tg.md/decisions.md` and `tg.md/constraints.md` as typed sections, with `motivated_by`, `supersedes` and `constrains:: [[openspec:<capability>#<Requirement>]] {strength: must}` edges. Verify: `tg ontology check` passes
- [x] 3.5 Run the whole workflow of this release on a throwaway book made with `book new`, using placeholder text only. Verify: every command in the README works as written
- [x] 3.6 Run `tg check`, `tg ontology check` and `tg trace <capability> --gaps` for `stage-gates`, `book-setup`, `figures`, `covers` and close every gap. Verify: all report nothing
