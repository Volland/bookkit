## Why

After the foundation, reviews and edits are still manual, and drafts tend to carry the habits that readers recognize as machine-written. This release adds readers and editors as separate roles, applies only what the author accepts and measures the wording. It also brings in the work of outside editors, who mark a PDF or Word file and never see the book folder.

## What Changes

- Add AI stages that run in Claude Code or from the command line: outline and draft help, reviewer roles and a rewriter.
- Let agents do `book review`, and add `triage`, `apply`, `undo`, `improve`, `report`, `origin`, `lesson` and the import of human comments.
- Add `book send`, `receive` and `reply` for outside editors who mark a PDF or Word file, read through the author's Eddie Doc.
- Add workflows with agents, with an outside editor and with both to the setup wizard.
- Add `book next`, clear exit codes, a lock and spending limits, so scripts and schedulers can run every step that needs no person.
- Add `book wording`, ported from the author's earlier script, with limits from the style files.
- Add lessons that carry accepted findings to the next chapter and rejected ones to the style.
- Record whether the text of each chapter came from the author or from AI, which KDP asks for.
- Add the wording check to the final gate, keep a review current when findings are applied, and say which agent reviews make up the editorial review: clarity, then copy.

Out of scope: writing a book without its author, promises about AI detectors, direct model interfaces, sending mail, live comments in Google Docs, a scheduler or web console of our own (see `[[roadmap#Book factory]]`), and one marked file that covers several chapters.

## Capabilities

### New Capabilities

- `agent-stages`: Runs the AI steps of the workflow the same way in a conversation and from the command line.
- `editorial-review`: Finds problems in chapters through separate reader and editor roles and applies the fixes the author accepts.
- `external-review`: Sends chapters to an outside editor and brings the marks in a PDF or Word file back as findings.
- `unattended-work`: Says what each chapter needs next and lets a script or scheduler do the steps that need no person.
- `wording-gate`: Keeps prose from reading as machine-written by measuring habits and asking for human substance.
- `feedback-memory`: Turns repeated review findings into lessons and style rules, so each chapter starts better than the last.

### Modified Capabilities

- `stage-gates`: Adds a wording condition to the final gate and says which applied changes keep a review current, asks for the reviewer the workflow names, and defines the editorial review by agents.
- `book-setup`: Adds workflows with agents and outside editors, the file format for editors and the spending limits.

## Impact

- **Code**: new `skills/`, `agents/`, `src/agents`, `src/review`, `src/external` and `src/checks/wording`.
- **Order**: review and triage with the technical, beta and copy roles come first; outside editors come next; the other roles, the loop and the lessons follow.
- **Dependencies**: `bookkit-foundation`, with its ontology additions; the Claude Code program for AI stages; `@eddie-doc/cli` 1.5 or later (MIT, on npm) for marked PDF and Word files. Both are optional and everything else works without them.
- **Data**: `BookReview`, `AgentReviewer`, `Lesson` and `comments_on` of the `techbook` and manuscript ontologies; run records in `.book/runs/`; sendings, received files and Eddie Doc's records in `reviews/external/`.
- **Docs touched**: `[[decisions#Stages are skills, the tool owns state]]`, `[[decisions#Edit authority depends on the change]]`, `[[decisions#Two-layer graph with feedback memory]]`, `[[decisions#Eddie Doc reads marked files]]`, `[[decisions#A workflow chooses reviewers, not gates]]`, `[[decisions#Outside runners sit on top of the tool]]`, `[[decisions#Clarity then copy is the editorial review]]`.
- **External services**: AI stages send the text their role may read to the model provider behind Claude Code. Eddie Doc runs on the author's machine, and `book send` only writes a file.
- **Binding constraints**: `[[constraints#Publisher guidance is not redistributed]]`, `[[constraints#AI-generated text is declared to KDP]]`.

Requirements added:

- `[[openspec:agent-stages#One definition, two ways to run]]`
- `[[openspec:agent-stages#Limited rights]]`
- `[[openspec:agent-stages#Run record]]`
- `[[openspec:agent-stages#Interrupted runs]]`
- `[[openspec:agent-stages#Drafting help without invention]]`
- `[[openspec:agent-stages#Origin of text]]`
- `[[openspec:editorial-review#Reviewer roles]]`
- `[[openspec:editorial-review#Beta reader reads like a reader]]`
- `[[openspec:editorial-review#Findings]]`
- `[[openspec:editorial-review#Triage]]`
- `[[openspec:editorial-review#Edit authority]]`
- `[[openspec:editorial-review#Reviewer and rewriter are separate]]`
- `[[openspec:editorial-review#Improvement loop]]`
- `[[openspec:editorial-review#Rounds that make it worse]]`
- `[[openspec:editorial-review#Reports]]`
- `[[openspec:editorial-review#Human reviews]]`
- `[[openspec:external-review#Send a chapter out]]`
- `[[openspec:external-review#Receive a marked file]]`
- `[[openspec:external-review#No mark is lost]]`
- `[[openspec:external-review#Kind and severity of a mark]]`
- `[[openspec:external-review#Accepted marks go through apply]]`
- `[[openspec:external-review#Review of the text that was sent]]`
- `[[openspec:external-review#Rounds]]`
- `[[openspec:external-review#Answer to the editor]]`
- `[[openspec:unattended-work#Next steps]]`
- `[[openspec:unattended-work#Optional reviews]]`
- `[[openspec:unattended-work#Next steps as data]]`
- `[[openspec:unattended-work#Commands without a person]]`
- `[[openspec:unattended-work#One writer at a time]]`
- `[[openspec:unattended-work#Work is not paid twice]]`
- `[[openspec:unattended-work#Spending limits]]`
- `[[openspec:wording-gate#Measured habits]]`
- `[[openspec:wording-gate#Habits to read]]`
- `[[openspec:wording-gate#Blockers and densities]]`
- `[[openspec:wording-gate#Calibrated to the author]]`
- `[[openspec:wording-gate#Same counting rules as the original script]]`
- `[[openspec:wording-gate#Fix with substance]]`
- `[[openspec:feedback-memory#Lessons]]`
- `[[openspec:feedback-memory#Lessons reach the next chapter]]`
- `[[openspec:feedback-memory#Rejections teach too]]`
- `[[openspec:stage-gates#Wording condition]]`
- `[[openspec:stage-gates#Applied changes keep a review current]]`
- `[[openspec:stage-gates#Editorial review by agents]]`
- `[[openspec:stage-gates#Reviewer condition]]`
- `[[openspec:book-setup#Workflows with agents and editors]]`
- `[[openspec:book-setup#File format for editors]]`
- `[[openspec:book-setup#Spending choices]]`
