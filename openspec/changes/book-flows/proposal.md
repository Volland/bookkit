# Proposal

## Why

The tool knows one way to make a book: a technical book, written in Markua and sold on Leanpub and KDP. Its stages, its three reviews and its shops are fixed in the code. The author also writes for a publisher that does production itself, and wants nonfiction and fiction later. Each needs other steps, gates and instructions for agents, while reviews, triage, history and figures stay the same.

## What Changes

- Give every book two independent choices: its **book type**, which decides stages, reviews, chapter gates and instructions, and its **publisher**, which decides chapter format, outputs, rounds with outside readers, book stages, book gates and the setup questions about selling. A publisher names the types it supports and knows chapters only by three milestones.
- Ship one of each: `technical` and `self`. They are the defaults and describe exactly what the tool does today. Existing books change nothing.
- Read stages, reviews, gates, commands and questions from these two definitions instead of fixed lists. Conditions take parameters and say what to do next. Every type shares the stages idea, outline, draft and final and chooses those between.
- Read chapters and make files for editors through adapters, with today's Markua and Pandoc as the first ones.
- Build the instructions of an agent role in layers: the tool, the book type, the publisher, the author, the book. `book prompt <role>` shows the result and where each part comes from.
- Let the author turn an adopted lesson into an instruction of one role for this book.
- Protect role and skill files edited by hand, which an upgrade overwrites today.

Out of scope: a second type or publisher the author can choose, definitions written by the author, extra gate conditions for a single book, and converting between formats. The changes `manning-manuscript` and `manning-rounds` add the second publisher; nonfiction and fiction are on the roadmap.

## Capabilities

### New Capabilities

- `book-flows`: Describes how a kind of book is made and how a publisher takes it, as two choices the rest of the tool reads.
- `role-instructions`: Builds what an agent role is told from the tool, the book type, the publisher, the author and the book.

### Modified Capabilities

- `book-setup`: Asks for type and publisher when there is a choice, and records a change of either.
- `stage-gates`: Chapter stages and gates follow the book type, book stages, corrections and overrides follow the publisher, and a person can review the whole book.
- `unattended-work`: A suggested review is listed as needed where a type or publisher asks for it.
- `editorial-review`: The reviews on offer come from the flow.
- `external-review`: Roles come from the flow, and the publisher decides how the file is made.
- `book-project`: The config holds `type` and `publisher`.
- `feedback-memory`: An adopted lesson can become an instruction of one role.

## Impact

- **Code**: new `src/flows/`, and `src/formats/` with the code of `src/markdown.ts` that reads chapters. `src/gates.ts`, `src/stages.ts`, `src/next.ts`, `src/check.ts`, `src/config.ts`, `src/setup/questions.ts`, `src/setup/wizard.ts`, `src/review/`, `src/reviews.ts`, `src/release.ts`, `src/engine.ts`, `src/publish/edition.ts`, `src/agents/models.ts` and `src/external/exchange.ts` read stages and reviews from the flow. `src/agents/runner.ts` composes instructions; `src/lessons.ts` and `src/commands.ts` get the new commands.
- **Dependencies**: none new.
- **Schema**: unchanged. The `techbook` ontology already lists every stage of `technical` and `self`; a test compares it with the definitions, and `book upgrade` updates the schema files of a book. A later type or publisher with new stages needs a Typed Graph release first.
- **Data**: `type` and `publisher` in the config, an optional `prompts/` folder in a book and in the user's config folder, and the instruction layers in each run record.
- **Docs touched**: `[[decisions#Personal first, publishable later]]`, `[[decisions#A workflow chooses reviewers, not gates]]`, `[[stage-gates#A gate is a list of conditions]]`, `[[book-setup#One list of questions]]`, `[[agent-stages#One runner for every stage]]`, `[[roadmap]]`, `docs/workflows.md`, `docs/guide.md`.
- **Binding decisions and constraints**: `[[decisions#Two tracks with recorded overrides]]`, `[[decisions#The author reviews only the technical side]]`, `[[decisions#Reviews belong to a version of the text]]`, `[[decisions#The graph and its ontology come from Typed Graph]]`, `[[decisions#Setup asks when it matters]]`, `[[decisions#The setup covers every release]]`, `[[constraints#Agents write nothing themselves]]`, `[[constraints#Publisher guidance is not redistributed]]`.

Requirements added:

- `[[openspec:book-flows#Type and publisher]]`
- `[[openspec:book-flows#Technical and self-published by default]]`
- `[[openspec:book-flows#What a book type decides]]`
- `[[openspec:book-flows#Main and extra reviews]]`
- `[[openspec:book-flows#Stages every type has]]`
- `[[openspec:book-flows#What a publisher decides]]`
- `[[openspec:book-flows#Milestones of a chapter]]`
- `[[openspec:book-flows#Reviews a publisher adds]]`
- `[[openspec:book-flows#Commands a publisher offers]]`
- `[[openspec:book-flows#Conditions name the next action]]`
- `[[openspec:book-flows#Steps of a book gate]]`
- `[[openspec:book-flows#Reviews register their role]]`
- `[[openspec:book-flows#Stages known to the graph]]`
- `[[openspec:book-flows#Schema files in an upgrade]]`
- `[[openspec:book-flows#Chapter format]]`
- `[[openspec:book-flows#Rules no flow removes]]`
- `[[openspec:book-flows#Show the flow]]`
- `[[openspec:role-instructions#Instructions in layers]]`
- `[[openspec:role-instructions#Instructions of the author]]`
- `[[openspec:role-instructions#Fixed part of a role]]`
- `[[openspec:role-instructions#Show the instructions]]`
- `[[openspec:role-instructions#Same instructions in a conversation]]`
- `[[openspec:role-instructions#Edited role files are kept]]`
- `[[openspec:role-instructions#Edits move to a layer or the config]]`
- `[[openspec:role-instructions#Reviews after an instruction changed]]`
- `[[openspec:feedback-memory#Lesson becomes an instruction]]`
- `[[openspec:feedback-memory#Taught lesson is given once]]`
- `[[openspec:book-project#Review keys in the config]]`
- `[[openspec:editorial-review#Editorial review has no single agent]]`
- `[[openspec:book-setup#Questions about type and publisher]]`
- `[[openspec:book-setup#Late changes of type and publisher]]`
- `[[openspec:book-setup#State after a change of publisher]]`
- `[[openspec:book-setup#Groups follow the publisher]]`
- `[[openspec:book-setup#Answers the flow does not allow]]`
- `[[openspec:stage-gates#Whole book read by a person]]`

Requirements modified:

- `[[openspec:book-setup#Setup wizard]]`
- `[[openspec:book-setup#Questions asked when they matter]]`
- `[[openspec:book-setup#Change the setup later]]`
- `[[openspec:book-setup#Workflow choice]]`
- `[[openspec:book-setup#Recorded workflow changes]]`
- `[[openspec:stage-gates#Chapter stages]]`
- `[[openspec:stage-gates#Chapter gate conditions]]`
- `[[openspec:stage-gates#Book stages]]`
- `[[openspec:stage-gates#Book gate conditions]]`
- `[[openspec:stage-gates#Who may review]]`
- `[[openspec:stage-gates#Reviewer condition]]`
- `[[openspec:stage-gates#Review written by a person]]`
- `[[openspec:stage-gates#Recorded overrides]]`
- `[[openspec:stage-gates#Corrections to a finished book]]`
- `[[openspec:stage-gates#Editorial review by agents]]`
- `[[openspec:unattended-work#Optional reviews]]`
- `[[openspec:editorial-review#Reviewer roles]]`
- `[[openspec:external-review#Send a chapter out]]`
- `[[openspec:book-project#Book config]]`
