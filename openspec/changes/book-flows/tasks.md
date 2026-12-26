# Tasks

## 1. Definitions

- [x] 1.1 Before changing code, record the present behavior in tests: `book next --json`, `book status`, every gate message, every role text and the fingerprints of a sample book. Verify: the tests pass on the present code
- [ ] 1.2 Write the types of `src/flows/` and the five definitions `technical`, `self`, `manning`, `nonfiction` and `packt`, the last three as test fixtures. Verify: all compile, no field is a free text for something the types cannot say, and the author has read `manning`
- [x] 1.3 Add `flowOf(config)`, and `type` and `publisher` in the config with errors for unknown names, unsupported pairs, reviews the flow does not have and an agent where the publisher wants a person. Verify: a test for each error and for the defaults
- [x] 1.4 Test every definition against the rules of all flows, and publishers against stage names. Verify: a definition without the approval, one without the wording check, one that does not start with idea, outline and draft, and a publisher that names `beta` each fail and are named
- [x] 1.5 Annotate the code of "Type and publisher", "Technical and self-published by default", "Stages every type has", "Milestones of a chapter", "Rules no flow removes" and both requirements of `book-project` with `@tg: implements::`, and the test of each of their scenarios with `@tg: verifies::`. Verify: `tg trace book-flows --gaps` and `tg trace book-project --gaps` no longer list them

## 2. Adapters

- [x] 2.1 Define the format interface in `src/formats/` and move the reading and changing of Markua chapters behind it; notes keep `src/markdown.ts`. Verify: the fingerprints and tests of 1.1 pass unchanged
- [x] 2.2 Put making and answering files for outside readers behind a delivery interface, with Pandoc as the first. Verify: the tests of `book send`, `receive` and `reply` pass unchanged
- [x] 2.3 Annotate "Chapter format" and `[[openspec:external-review#Send a chapter out]]` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace` no longer lists them

## 3. Stages, reviews and gates

- [x] 3.1 Add rules with parameters, and conditions that return reason, actor, command and waiting time; read chapter stages, gates and who may review from the type and the publisher. Verify: the tests of 1.1 pass, and settled clarity and copy reviews by agents do not open the gate to final in a `manual` book
- [x] 3.2 Build `book next` from the first unmet condition. Leave conditions that build to `book advance --book`. Verify: the recorded steps are the same except for a failing figure, which now comes before the approval; a condition of a test publisher shows its command; no file changes
- [x] 3.3 Register each review with reviewer, inputs, finding kinds, scope and schema stage, and read main and extra reviews from the flow in every file the design names. Verify: `book review --as facts` is refused in a technical book, runs in the fixture and is stored with the role `facts`; `--as development --by` still opens a note
- [x] 3.4 Read book stages, book gates, outputs, release places, corrections, overrides and command groups from the publisher. Verify: the tests of 1.1 pass, and `book leanpub` is refused in a fixture
- [x] 3.5 Let a person review the whole book. Verify: tests for a friend, for the author, for a glossary and for a role that reads one chapter
- [x] 3.6 Compare the stages and reviews of every shipped definition with `template/Types/` in a test, and update the schema files of the tool in `book upgrade`. Verify: a stage missing in the schema fails the test; an author's own schema file and an edited one of the tool are unchanged; the test that compares the files with the gallery still passes
- [x] 3.7 Take a book from idea to its last stage with a small test type and publisher. Verify: no command names a technical stage or review
- [x] 3.8 Add a lint rule against stage and review names outside `src/flows/`, the review register and the conditions. Verify: a name added elsewhere fails `npm run lint`
- [x] 3.9 Add `book flow` and `--json`. Verify: tests with `assisted-editor`, with `assisted` and with a condition of a publisher
- [x] 3.10 Annotate the remaining requirements of `book-flows` and the changed and new ones of `stage-gates`, `unattended-work` and `editorial-review` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace <capability> --gaps` reports nothing for the four

## 4. Setup

- [x] 4.1 Give each question group an owner and a milestone as its moment, and build the list of questions from the flow. Verify: the wizard asks a technical, self-published book the same questions as before, each group is due when it was, and `book setup layout` is refused in a fixture
- [x] 4.2 Add the questions `type` and `publisher`, asked only with more than one choice, the options `--type` and `--publisher`, and both in the summary. Verify: tests with one choice and, through the fixtures, two
- [x] 4.3 Record type and publisher in the history, refuse late changes of the type, and change the publisher with a reason where the format is the same, with the new stage of the book, and ask again for answers that are not allowed. Verify: tests for a hand edit, an agent the publisher does not accept, a publisher changed and changed back with its shop settings, a chapter past draft, another format, a book in early access with a release, and an old record without both
- [x] 4.4 Annotate the five changed and five new requirements of `book-setup` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace book-setup --gaps` reports nothing

## 5. Instructions of roles

- [x] 5.1 Mark the place of layers in the files of `agents/`, with the fixed part of each role after it, and join instructions from the layers in `src/agents/runner.ts`. Verify: without layers every role text equals the one recorded in 1.1
- [x] 5.2 Read `prompts/<role>.md` and `prompts/all.md` of the book and of the author's config folder, take the text of a layer that is missing here from the role file in `book sync` and in runs, and warn about unknown names and long layers in `book check`. Verify: tests for a rule, a rule for two books, another computer with sync and with a run, a misspelled role and a layer that asks for scores
- [x] 5.3 Add `book prompt <role>`. Verify: the output names each file, and no agent starts
- [x] 5.4 Write joined role files in `book new`, `book sync` and `book upgrade`, mark them as generated with a fingerprint, and save edited roles and skills to `prompts/edited/`; know the unmarked files of 0.1.0 and 0.2.0 by their fingerprints. Verify: tests for an untouched old file, an edited role, a changed model, an edited skill, a second edit that keeps the first copy, an edit without sync and a layer changed without sync
- [x] 5.5 Record the instruction fingerprint in runs and reviews, and name `--again` when it differs. Verify: a test in which no agent starts
- [x] 5.6 Add `book lesson teach`. Verify: tests for an adopted lesson, a proposed one, one of a single chapter, no terminal, the rule given once, and the rule deleted from the file
- [x] 5.7 Annotate the requirements of `role-instructions` and the new ones of `feedback-memory` with `@tg: implements::`, and each scenario's test with `@tg: verifies::`. Verify: `tg trace role-instructions --gaps` and `tg trace feedback-memory --gaps` report nothing

## 6. Documentation and release

- [x] 6.1 Record the decisions in `tg.md/decisions.md` as typed sections with `motivated_by`, and `amends:: [[decisions#Personal first, publishable later]]`; add `constrains::` edges for the two constraints. Verify: `tg ontology check` passes
- [x] 6.2 Write `tg.md/book-flows.md` and `tg.md/role-instructions.md` with `openspec:` in the front matter, update the sections named in the proposal, and list both in `tg.md/tg.md`. Verify: `tg check` passes
- [x] 6.3 Explain type, publisher, workflow and own instructions in `docs/workflows.md` and `docs/guide.md`. Verify: each command shown runs as written
- [x] 6.4 Upgrade a copy of a real book made with 0.2.0. (No book of the author uses the tool yet; done with a small book made by the released 0.2.0 code.) Verify: `book check`, `book status` and `book next` give the same output before and after
- [x] 6.5 Run all tests, lint, `tg check`, `tg ontology check` and `tg trace --gaps` for the nine capabilities. Verify: all report nothing
