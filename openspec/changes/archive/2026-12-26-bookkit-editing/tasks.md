# Tasks

## 1. Agent stages

- [x] 1.1 Build the runner with a role-limited copy, comparison and run records. Verify: tests with a fake agent cover a forbidden edit and a stop halfway
- [x] 1.2 Install skills and agents into a book and keep them current with `book upgrade`. Verify: the same stage runs both ways on the fixture book
- [x] 1.3 Write the outline and draft stages with marked gaps. Verify: a fixture without a personal story yields a marked question and no story
- [x] 1.4 Record the origin of text from runs and from the author's word with `book origin`. Verify: a drafted and then rewritten chapter stays AI-generated
- [x] 1.5 Annotate the code of `agent-stages` with `@tg: implements:: [[openspec:agent-stages#<Requirement>]]` for each of: "One definition, two ways to run", "Limited rights", "Run record", "Interrupted runs", "Drafting help without invention", "Origin of text"; and put `@tg: verifies:: [[openspec:agent-stages#<Requirement>#<Scenario>]]` above the test of each of its 9 scenarios. Verify: `tg trace agent-stages --gaps` reports nothing for them
- [x] 1.6 Describe `agent-stages` in `tg.md/agent-stages.md` with typed sections and `openspec: [agent-stages]` in its front matter. Verify: `tg check` passes

## 2. Wording gate

- [x] 2.1 Port the measures with per-style limits, and write prose extraction for Markua. Verify: counts equal the Python script on plain paragraphs of local reference chapters, and made-up samples cover each measure in public tests
- [x] 2.2 Add `--baseline`, the listing of places and the wording condition of the final gate. Verify: tests for a blocker and for a density over its limit
- [x] 2.3 Annotate the code of `wording-gate` with `@tg: implements:: [[openspec:wording-gate#<Requirement>]]` for each of: "Measured habits", "Habits to read", "Blockers and densities", "Calibrated to the author", "Same counting rules as the original script", "Fix with substance"; and put `@tg: verifies:: [[openspec:wording-gate#<Requirement>#<Scenario>]]` above the test of each of its 8 scenarios. Verify: `tg trace wording-gate --gaps` reports nothing for them
- [x] 2.4 Describe `wording-gate` in `tg.md/wording-gate.md` with typed sections and `openspec: [wording-gate]` in its front matter. Verify: `tg check` passes

## 3. Editorial review

- [x] 3.1 Define the finding format, quote check and identity, and write them as `BookReview` notes. Verify: an invented quote is dropped and counted
- [x] 3.2 Write the technical, beta and copy roles. Verify: each finds the defects planted for it in a fixture chapter and leaves the others
- [x] 3.3 Implement `triage`, `apply` with its rights per group, and `undo`. Verify: tests for all four groups, a deferred major finding and a rejection without a reason
- [x] 3.4 Keep a review current when only `book apply` changed the text. Verify: a change by hand makes it stale, and applied findings of another reviewer do not
- [x] 3.5 Write the development, clarity, wording and continuity roles, and the editorial condition for agents. Verify: as for the first three roles, and a copy review older than an applied clarity finding keeps the gate closed
- [x] 3.6 Implement `improve` with measures before and after each round. Verify: a round over a limit is reverted, a small rise is kept and the default run stops for triage
- [x] 3.7 Implement `report` and the import of human comments. Verify: a CSV with five comments becomes five open findings
- [x] 3.8 Annotate the code of `editorial-review` with `@tg: implements:: [[openspec:editorial-review#<Requirement>]]` for each of: "Reviewer roles", "Beta reader reads like a reader", "Findings", "Triage", "Edit authority", "Reviewer and rewriter are separate", "Improvement loop", "Rounds that make it worse", "Reports", "Human reviews"; and put `@tg: verifies:: [[openspec:editorial-review#<Requirement>#<Scenario>]]` above the test of each of its 16 scenarios. Verify: `tg trace editorial-review --gaps` reports nothing for them
- [x] 3.9 Describe `editorial-review` in `tg.md/editorial-review.md` with typed sections and `openspec: [editorial-review]` in its front matter. Verify: `tg check` passes

## 4. Outside editors and workflows

- [ ] 4.1 Try Eddie Doc on a full Markua chapter with a marked PDF and a Word file from Word and from Google Docs, and add missing Markdown support in the Eddie Doc repository, asking the author before a release. Verify: a table of marks placed, uncertain and unplaced for each file, kept without book text
  - Open: tried only on Word files made by Pandoc. No file from Word or Google Docs and no marked PDF of a chapter was available.
- [x] 4.2 Write the Eddie Doc adapter with version check, anchors off and a working copy. Verify: tests with recorded output cover a missing program, an old version and an unchanged manuscript
- [x] 4.3 Implement `book send` with a Word target and a PDF of one chapter, and the record of the sent text. Verify: both files open and hold no graph line
- [x] 4.4 Implement `book receive` for PDF and Word, with kinds, severities, unplaced marks and rounds. Verify: tests for each mark type, a repeated file, a second round, a changed chapter and a file of another chapter
- [x] 4.5 Let triage set place, kind and severity, and let `apply` use the editor's exact text. Verify: a bold word stays bold, undo works, the origin of the text is unchanged and `--auto wording` leaves the editor's changes waiting
- [x] 4.6 Implement `book reply` with the report and the answered PDF. Verify: it shows every mark of that person and none of an agent
- [ ] 4.7 Add the three workflows, the reviewer condition and the questions for editor, format and spending limits, with defaults measured on the pilot. Verify: a fixture book per workflow goes from draft to final, and only people the workflow needs are asked for
  - Open: everything but the defaults is built and tested. There is no pilot book yet, so the limits are provisional.
- [x] 4.8 Annotate the code of `external-review` with `@tg: implements:: [[openspec:external-review#<Requirement>]]` for each of: "Send a chapter out", "Receive a marked file", "No mark is lost", "Kind and severity of a mark", "Accepted marks go through apply", "Review of the text that was sent", "Rounds", "Answer to the editor"; and put `@tg: verifies:: [[openspec:external-review#<Requirement>#<Scenario>]]` above the test of each of its 17 scenarios. Verify: `tg trace external-review --gaps` reports nothing for them
- [x] 4.9 Annotate the code of `book-setup` with `@tg: implements:: [[openspec:book-setup#<Requirement>]]` for each of: "Workflows with agents and editors", "File format for editors", "Spending choices"; and put `@tg: verifies:: [[openspec:book-setup#<Requirement>#<Scenario>]]` above the test of each of its 5 scenarios. Verify: `tg trace book-setup --gaps` reports nothing for them
- [x] 4.10 Describe `external-review` in `tg.md/external-review.md` with typed sections and `openspec: [external-review]` in its front matter, and add the new workflows to `tg.md/book-setup.md`. Verify: `tg check` passes

## 5. Work without the author

- [x] 5.1 Compute steps from stages, workflow, reviews and sendings, and show them in `book next` and `book status`. Verify: tests for each actor and for a stable identity
- [x] 5.2 Give every stage command the four exit codes and no question without a terminal. Verify: a test runs each command without a terminal and none waits
- [x] 5.3 Add the lock around writes. Verify: two reviews at once are both stored, and a lock left behind is removed
- [x] 5.4 Skip a review that already exists for the same text, and stop at the spending limits. Verify: tests for `--again`, a limit reached in a loop, a monthly limit and an unknown cost
- [x] 5.5 Annotate the code of `unattended-work` with `@tg: implements:: [[openspec:unattended-work#<Requirement>]]` for each of: "Next steps", "Optional reviews", "Next steps as data", "Commands without a person", "One writer at a time", "Work is not paid twice", "Spending limits"; and put `@tg: verifies:: [[openspec:unattended-work#<Requirement>#<Scenario>]]` above the test of each of its 13 scenarios. Verify: `tg trace unattended-work --gaps` reports nothing for them
- [x] 5.6 Describe `unattended-work` in `tg.md/unattended-work.md` with typed sections and `openspec: [unattended-work]` in its front matter, with one example script for a nightly run. Verify: `tg check` passes, and the script runs on a fixture book with a fake agent

## 6. Feedback memory

- [x] 6.1 Add `book lesson`, and propose lessons from repeated findings and style rules from repeated rejections. Verify: tests with two and three repeats of one rule, and none for a shared kind
- [x] 6.2 Add adopted lessons to the input of stages. Verify: the recorded input of a run holds the rule
- [x] 6.3 Annotate the code of `feedback-memory` with `@tg: implements:: [[openspec:feedback-memory#<Requirement>]]` for each of: "Lessons", "Lessons reach the next chapter", "Rejections teach too"; and put `@tg: verifies:: [[openspec:feedback-memory#<Requirement>#<Scenario>]]` above the test of each of its 4 scenarios. Verify: `tg trace feedback-memory --gaps` reports nothing for them
- [x] 6.4 Describe `feedback-memory` in `tg.md/feedback-memory.md` with typed sections and `openspec: [feedback-memory]` in its front matter. Verify: `tg check` passes

## 7. Integration

- [x] 7.1 Annotate the code of `stage-gates` with `@tg: implements:: [[openspec:stage-gates#<Requirement>]]` for each of: "Wording condition", "Applied changes keep a review current", "Editorial review by agents", "Reviewer condition"; and put `@tg: verifies:: [[openspec:stage-gates#<Requirement>#<Scenario>]]` above the test of each of its 9 scenarios. Verify: `tg trace stage-gates --gaps` reports nothing for them
- [x] 7.2 Record this change's decisions and constraints in `tg.md/decisions.md` and `tg.md/constraints.md` as typed sections, with `motivated_by`, `supersedes` and `constrains:: [[openspec:<capability>#<Requirement>]] {strength: must}` edges. Verify: `tg ontology check` passes
- [x] 7.3 Run the whole workflow of this release on a throwaway book made with `book new`, using placeholder text only. Verify: every command in the README works as written
- [x] 7.4 Run `tg check`, `tg ontology check` and `tg trace <capability> --gaps` for `stage-gates`, `agent-stages`, `editorial-review`, `external-review`, `unattended-work`, `book-setup`, `wording-gate`, `feedback-memory` and close every gap. Verify: all report nothing
