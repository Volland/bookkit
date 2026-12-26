# Design

## Context

See proposal.md for the motivation. What a technical, self-published book needs is spread over fixed lists: `CHAPTER_STAGES` and `CHAPTER_GATES` in `src/gates.ts`, `BOOK_GATES` and the book ladder in `src/stages.ts`, `ReviewKind` in `src/config.ts` with copies in `src/stages.ts`, `src/external/exchange.ts` and `src/setup/questions.ts`, `REVIEW_BEFORE` in `src/next.ts`, and the shop questions. Gates are already lists of separate conditions with an id, so they can be named from outside.

Reviews are also fixed in `src/agents/models.ts`, `src/review/run.ts` (inputs, reviewer names), `src/review/improve.ts`, `src/setup/wizard.ts` and `src/reviews.ts`, where an unknown review is stored in the graph as `technical`. Stages are also listed in `template/Types/book-types.md` and used in `src/release.ts`, `src/engine.ts` and `src/publish/edition.ts`; `tg ontology check` does not report a stage outside that list.

Role files are copied to `.claude/agents/` and `installStages` overwrites a copy that differs, on every upgrade. Until then a hand-edited copy wins over the shipped role.

External rules:

- **Publisher guidance is not redistributed** (`[[constraints#Publisher guidance is not redistributed]]`) binds `[[openspec:role-instructions#Instructions in layers]]`: a publisher layer shipped with the tool holds only our own words. The author's private rules go into the author's config folder or the book.
- **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) binds `[[openspec:role-instructions#Fixed part of a role]]`.

## Goals / Non-Goals

**Goals:** one place that says how a book is made; no change for existing books; a second publisher or type without edits across the tool.

**Non-Goals:** a language for flows, flows written by the author, and a gate over the whole book for `technical` and `self`. A publisher can have one; `manning-rounds` is the first that does.

## Decisions

### Book type and publisher are two choices

`type` decides how the text is made and reviewed; `publisher` decides format, outputs, the rounds it wants and how the book ends. A publisher lists the types it supports, because its structure rules may make no sense for another kind of book. The workflow stays the third choice, who reviews.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`: chapters and the book already move on separate tracks, and each choice owns one.
- amends: `[[decisions#Personal first, publishable later]]`, which put non-technical books out of scope. They are now possible; technical stays the only type until another is specified.

Rejected: a separate tool for each publisher, which would double every fix to reviews, triage and history. One combined list such as `manning-technical`, which grows with every pair. Separate plugin packages, which need a stable public interface before there is a second user.

### Publishers know milestones, not stages

A publisher that waits for `beta` works only with a type that has a beta. Three milestones, drafted, readable and final, are what every kind of book has in common, and each type maps its own stages to them.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`: the book track counts chapters and must do so without knowing their stages.

Rejected: any type with any publisher, which the first draft of this change promised and Manning's own conditions already broke. The same stage names for every type, which would call a fact check a beta.

### Every type shares the first three stages and the last

Idea, outline, draft and final are fixed; a type chooses the stages between draft and final. Adding a chapter, approving an outline, drafting help, front and back matter, a second edition and the history already depend on these four names (`src/book.ts`, `src/drafting.ts`, `src/publish/edition.ts`, `src/history.ts`). A type can be changed until a chapter is drafted, and because the early stages are shared no chapter then has a stage the new type does not know.

- motivated_by: `[[decisions#Gates follow the role of a file]]`: a glossary moves from draft to final in every kind of book.

Rejected: free names for every stage, which would need a milestone for each of these uses and a conversion of stages when the type changes.

### A type has main and extra reviews

The workflow says who does the main reviews; the others run on request or as a suggestion. A technical book has three main reviews and five extra ones, and the tool offers all eight today. One list for both would either ask in the setup who does the wording review or refuse `--as copy`.

- motivated_by: `[[decisions#Clarity then copy is the editorial review]]`

### The schema stays the one of Typed Graph

New stages go into the `techbook` ontology first and reach the tool with a pinned release. `[[openspec:book-graph#Book ontology from tg]]` promises that the schema files equal the gallery, and a test compares them. This change needs no new stage. A review keeps its own name in `role`; `stage` holds the closest value the ontology has, which each review registers.

- motivated_by: `[[decisions#The graph and its ontology come from Typed Graph]]`

Rejected: editing `template/Types/book-types.md`, which breaks that promise and is lost when the files are vendored again.

### A condition says what to do next

A condition returns the reason, the actor and the command. `book next` maps condition ids to commands today, so each new condition would end in the advice to run `book status`.

Two kinds of book conditions stay out of `book next`. One that waits for chapters gives no step, because their steps are listed. One that builds files is left to `book advance --book`, as today: `book next` changes no file. For `self` these are all conditions of production and published, so its steps stay the same.

The order of the gate changes one step of today: a failing figure is named before the approval. Today the author is asked to approve a chapter whose figure then keeps the gate closed.

- motivated_by: `[[decisions#Outside runners sit on top of the tool]]`: a runner needs a command it can run.

### Formats and delivery are adapters from the start

`src/formats/` gets one interface with the Markua adapter, moved from `src/markdown.ts`. Making and answering files for an outside reader becomes an adapter as well, with Pandoc as the first. Both change nothing for present books. They come before the second publisher, so that its change adds code and does not move any.

- motivated_by: `[[decisions#Reviews belong to a version of the text]]`: the fingerprint is part of the format.

### Definitions are typed objects in the tool

`src/flows/types.ts` and `src/flows/publishers.ts` hold plain objects; `flowOf(config)` returns the pair. They name registered conditions with parameters; the code of a condition stays in `gates.ts` and `stages.ts`. Today three conditions share the id `review`, so an id alone could not tell them apart.

```ts
interface BookType {
  name: string;
  stages: string[];                       // between draft and final
  milestones: { drafted: string; readable: string };
  reviews: Record<string, { authorMay: boolean; agent: Rule[] }>; // main reviews; `agent` counts instead where the workflow names one
  extra: string[];                        // reviews on request
  outsideEditor: string;                  // the review an outside editor does
  gates: Record<string, Rule[]>;          // stage → rules
  suggested: { review: string; before: string; why: string }[];
  defaults: { audience: string; styles: string[] };
}
interface Publisher {
  name: string;
  types: string[];                        // book types it supports
  format: string;                         // key of src/formats/
  outputs: string[];
  delivery: string;                       // key of the adapter that makes and answers files
  commands: string[];                     // groups of commands it offers
  stages: (config: Config) => string[];
  gates: Record<string, Rule[]>;
  milestoneGates: Partial<Record<Milestone, Rule[]>>; // only added
  reviews: Record<string, { by?: 'person'; authorMay: boolean }>;
  corrections: string[];                  // book stages that allow `book correct`
  overridesBefore: string;
  releases: { place: string; from: string }[];
  groups: Record<string, string[]>;       // setup groups it owns, each with the book stages at which it is due
  workflows: { offered: string[]; default: string };
}
interface Rule { use: string; with?: Record<string, unknown> } // a registered condition; every rule of a list must hold
interface Unmet { id: string; reason: string; actor: Actor; command: string | null; since?: string; step?: string } // no command: it waits for chapters; step: what `book next` says where it differs from the reason
```

A technical book writes its gate to editorial as `{ use: 'review', with: { kind: 'beta', audience: 'primary' } }` and the review in its gate to final as `{ use: 'review', with: { kind: 'editorial' } }`. For the editorial review `agent` is a clarity review and a copy review with `after: 'clarity'`. The condition `review` first looks for a person's review. It looks at `agent` only where the workflow names an agent and the publisher does not want a person. The gates alone say which review opens which stage.

- motivated_by: `[[decisions#A workflow chooses reviewers, not gates]]`, which rejected free-form workflows with their own stages. That still holds: the author picks a flow and cannot write one.

Rejected: the operators `any` and `all`, which an earlier draft had. Written as "a person's review or clarity and copy", the gate would open in a `manual` book after two agent reviews, because nothing in the rule knows the workflow. YAML files, which would need their own schema and errors while only the tool may write them. A flow the author builds in an interview, which would make every book work differently and could weaken gates unnoticed.

### Five definitions are written before the interface is fixed

`technical`, `self`, `manning`, `nonfiction` and `packt` are written as type-checked definitions first; the last three are test fixtures and cannot be chosen. A toy definition shows only what its author thought of. `manning` needs early rounds by a person, a gate over the whole book and stages after acceptance; `packt` needs Word files; `nonfiction` needs a review with its own role.

The tests also run a book through a small flow. They register a type with other stages between draft and final and a review called `facts`, and a publisher with two book stages. Commands run on such a book from idea to the last stage. A list left fixed in the code fails this test.

- motivated_by: `[[decisions#Foundation ships first]]`: an abstraction with one user needs a second one, even a small one, to be tested.

### Rules of every flow are checked by tests

One test runs over all definitions and checks the rules of `[[openspec:book-flows#Rules no flow removes]]`. A definition is code of the tool, so it is checked before release, not in a book.

- motivated_by: `[[decisions#The author reviews only the technical side]]`
- motivated_by: `[[decisions#Reviews belong to a version of the text]]`

### Role instructions have layers

Layers are Markdown in `flows/types/<type>/`, `flows/publishers/<publisher>/`, `prompts/<publisher>/` of the user's config folder, and the book's `prompts/`. They are joined under a heading that names the file. A marker in each shipped role file shows where layers go; what follows it is the fixed part. The roles do not share one fixed text: a reviewer has rules for quotes, a drafter for invented experience, and the cover role neither. Without layers the marker is removed and the text equals the present one.

The author's layer exists for private rules of a publisher that several books need. Its text ends up in the role files and run records of a book, so a book shared with others shows it; `docs/guide.md` says so. This text is also what another computer works with: when a layer is missing there, its part is taken from the role file, for `book sync` and for runs alike. Otherwise the same review would follow other rules in a conversation than from the command line.

Today a hand-edited role file wins in both ways of running, and its `model` line chooses the model. From this release on the command line reads the layers and the config only. An edit is saved, reported by `book check` and pointed to `prompts/` or `agents.roles`, so it does not lose its effect unnoticed. Skill files have no layers, but the same function overwrites them, so they are saved too.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`
- motivated_by: `[[decisions#A stage answers with data]]`: the answer is checked against a schema, so a layer cannot change what the tool accepts.

Rejected: a whole prompt per publisher, which would drift from the shipped one with every release. Editing `.claude/agents/`, which an upgrade overwrites.

### Lessons are the conversation that adjusts a flow

The wizard sets up the start. Later the book learns from review findings: they become a lesson, the author adopts it, and `book lesson teach` turns it into an instruction of one role. No second interview is added.

- motivated_by: `[[decisions#Two-layer graph with feedback memory]]`
- motivated_by: `[[decisions#Setup asks when it matters]]`

An adopted lesson already reaches every role as input. Teaching makes it part of one role, for rules that only that role should judge.

Rejected: a new `book tune` command that reads all notes and rewrites prompts, which would repeat lessons without their link to the reviews.

### Setup asks only real choices

A question with one possible answer is not asked and is shown in the summary. Type and publisher come first, because the other questions depend on them. A question belongs to the group of its publisher and does not exist elsewhere.

- motivated_by: `[[decisions#Setup asks when it matters]]`

### Another publisher needs the same format

A book may change its publisher late: a shop book finds a publisher, or a contract ends. Chapters and reviews stay valid, so only the format stands in the way. The book goes back to a stage both publishers have.

- motivated_by: `[[decisions#Two tracks with recorded overrides]]`

Rejected: refusing every change after the first stage, which would leave the author to edit the config by hand. Converting between formats, which loses anchors and annotations.

## Risks / Trade-offs

- [A fixed list is overlooked and only shows with the next type] → The five definitions, the small flow, a test that compares the schema with the definitions, and a lint rule against the stage and review names outside `src/flows/`, with the condition code excepted.
- [The interface is designed for books nobody makes yet] → `nonfiction` and `packt` stay fixtures of one page each; what only they need is not built.
- [Rules grow into a language] → A rule is a name with parameters, without operators or config values; a new need becomes a registered condition.
- [A publisher with new stages waits for a Typed Graph release] → `manning-rounds` needs the book stage accepted; it is added to `techbook` before that change starts. Until then the comparison test fails.
- [The joined text of a role differs slightly from today's] → A test compares every role with the text of the last release.
- [Layers contradict each other or make the prompt long] → `book prompt` shows the whole text; a warning above 2,000 words per role in a book's own layer.
- [The type system loses `ReviewKind`] → Review kinds become strings checked when the config is read, with one error message.

## Migration Plan

`type` and `publisher` are optional and default to today's behavior, so no file of a book has to change. `book upgrade` saves role and skill files edited by hand. It names no new question, because this release has one type and one publisher to choose. The format adapter keeps the fingerprint rules of 0.2.0 with their names. An older version reports both keys as unknown, so they have to be removed before a downgrade. This is release 0.3.0.

## Open Questions

None that hold up the tasks.
