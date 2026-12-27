---
type: Decision
---
# Decisions

Choices made in the design interviews of 2026-12-26, before any code was written. Each lists what was rejected and why.

## Personal first, publishable later

The tool serves the author first but stays generic and covers technical books only. Voice, bio, palette and pricing habits live in an author profile.

- motivated_by:: [[constraints#Publisher guidance is not redistributed]]

Rejected: hardcoding one author's setup, and a public product from day one. Children's and other non-technical books are out of scope.

## Book type and publisher are two choices

A book has a type, which decides stages, reviews and instructions, and a publisher, which decides format, outputs and how the book ends. The workflow stays the third choice.

- motivated_by:: [[decisions#Two tracks with recorded overrides]] {weight: primary}
- amends:: [[decisions#Personal first, publishable later]] {since: "0.3.0", note: "non-technical books become possible; technical stays the only type for now"}

A publisher lists the types it supports and knows chapters only by three milestones: drafted, readable and final. Every type shares idea, outline, draft and final, and chooses the stages between. A type can change until a chapter is drafted; a publisher can change later, with a reason, when the format is the same.

Rejected: a tool for each publisher, one combined list that grows with every pair, separate plugin packages before there is a second user, and flows the author writes, which could weaken a gate unnoticed.

## Rules of a publisher come in a pack

A publisher whose rules are private is a pack: a folder or private Git repository with data only, installed on the author's computer. The public tool does not name its rules.

- motivated_by:: [[constraints#Publisher guidance is not redistributed]] {weight: primary}
- amends:: [[decisions#Book type and publisher are two choices]] {since: "0.6.0", note: "publishers can also come from outside the tool"}
- amends:: [[decisions#Role instructions have layers]] {since: "0.6.0", note: "packs are a layer between the tool and the author"}

Rejected: private npm packages and plugins with code, which would run on every command and could weaken a gate; loose files in the config folder, which have no version; and a private fork of the tool, which has to be merged forever.

## Role instructions have layers

The rules of a role are joined from the tool, the type, the publisher, the author and the book. A new rule is a short file beside the others, never a copy of the whole prompt.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]] {weight: primary}
- motivated_by:: [[decisions#Two-layer graph with feedback memory]] {weight: secondary}

See [[role-instructions]]. An adopted lesson becomes such a rule with `book lesson teach`.

Rejected: a whole prompt per publisher, which drifts from the shipped one with each release; edits in `.claude/agents/`, which an upgrade overwrote; and a command that rewrites prompts from all notes, which loses the link to the reviews.

## Style guides and audiences are configuration

Style guides live in `styles/`, audiences in `audiences/`, and each book selects them in its config. Later style files override earlier ones.

A style guide holds prose rules for agents and measurable limits for checks, so writer and checker share one source. An audience file is what the beta reader plays and what the book page and pricing refer to.

## Engine in the tool, version pinned per book

The build engine lives in the installed tool. Each book records the versions of the tool, Typst and Pandoc, upgrades explicitly, and can override the template or eject the engine.

- motivated_by:: [[constraints#Spine width follows page count]] {weight: primary}

Typst and Pandoc decide line breaks, so a released book does not build with other versions of them. The tool version is kept in `package.json` only.

Rejected: copying the engine into each book, which left four diverging `book.py` files, and an unpinned shared engine, which could change a published layout.

## TypeScript, with bookkit merged in

The tool is written in TypeScript in this repository. The earlier `bookkit` prototype moves in, and the Python build and check scripts are ported.

- motivated_by:: [[decisions#Engine in the tool, version pinned per book]]

The package is `@bookkit/cli` in the project's own npm organization, the command `book`: npm refused the plain name `bookkit` as too close to the existing `book-kit`. The Python scripts use only the standard library around Pandoc and Typst, so the result needs no Python. The original folder and existing books stay untouched. Rejected: porting bookkit to Python, and keeping two runtimes.

## Stages are skills, the tool owns state

Each AI stage is defined once as a skill or agent, and runs interactively in Claude Code or headless from the command line.

Only the tool records stages and decides gates; a skill cannot pass its own work. Approving, forcing, confirming and publishing need a person at a terminal, which stops accidents but is not a security barrier. Rejected: Claude Code only, which cannot be scripted, and direct model APIs, which would mean rebuilding file editing and permissions.

## A role can run on a local model

The config names the model of an agent role, Claude by default. The setup offers a local model for the copy check, which is narrow and can be measured.

- motivated_by:: [[decisions#A stage answers with data]]
- amends:: [[decisions#Stages are skills, the tool owns state]]

The amended decision rejected direct model interfaces, because they would mean rebuilding file editing and permissions. A stage that only answers with data needs neither.

Rejected: the model in the role file, which an upgrade overwrites; one model for the whole book, since roles differ in difficulty; and a named `hybrid` preset, which would hide one choice behind a second question.

## Ollama is called directly

A local role asks Ollama itself, with the schema of the stage as the format. It does not go through Claude Code.

- motivated_by:: [[decisions#A stage answers with data]]

Rejected by the author: Claude Code pointed at Ollama. In a trial on 2026-12-26 `qwen4` worked that way, but `gemma4:e4b` did not finish in 100 seconds, and a free run was reported as $0.026, which would count against the spending limits.

## A failed model is not replaced

When the model of a role cannot do the work, the command stops with exit 2 and says what to change.

- motivated_by:: [[decisions#Outside runners sit on top of the tool]]

Rejected: falling back to Claude, which would cost money and send text the author meant to keep local.

## Two tracks with recorded overrides

Chapters and the book move through separate stages behind strict gates. A forced advance needs a reason, which is stored and shown again before production.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

Chapter: idea, outline, draft, alpha, beta, editorial, final. Book: concept, early-access, complete, production, published. The author approves outline and editorial.

Early access needs three chapters in beta or later by default, because its first readers are the beta readers. An edited final chapter no longer counts as final; the check reports it and never changes a stage. Small fixes in a published book are recorded as corrections. What each shop sells is read from release records, not from the book stage.

## A workflow chooses reviewers, not gates

Each book picks a named workflow in a setup wizard. It says who does the technical, beta and editorial review: a person or an agent. It never removes a gate.

- motivated_by:: [[decisions#Two tracks with recorded overrides]] {weight: primary}
- motivated_by:: [[decisions#Personal first, publishable later]] {weight: secondary}

The workflows are `manual`, `assisted`, `editor` and `assisted-editor`; the first is the default and the only one before the editing release. The setup also asks for shops and early access; see [[decisions#Setup asks when it matters]]. `book setup` changes the answers later, and workflow changes are kept in the history. A person's review counts where an agent is named, but not the other way round.

Rejected: free-form workflows with their own stages, and workflows that skip a review, which is what a recorded override is for.

## The author reviews only the technical side

The author may write the technical review of the own book. Beta and editorial reviews need another person, or an agent where the workflow says so. Otherwise a recorded override is needed.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]] {weight: primary}

A single author still reaches early access, which needs three chapters in beta, and its first readers become the beta readers. `book review --by` opens the note, because nobody can write a fingerprint by hand, and the review counts once it is finished.

Rejected: the author as every reviewer, which turns the gates into a form to sign, and never the author, which needs a helper before the first chapter moves.

## Clarity then copy is the editorial review

When agents do the editorial review, a clarity pass comes first and a copy pass reads the text after its changes. One review by a person replaces both.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]] {weight: primary}
- motivated_by:: [[decisions#Edit authority depends on the change]] {weight: secondary}

Development is suggested before beta and continuity once for the finished book; no gate waits for them. Wording keeps its own measured check. Rejected: copy alone, which lets unclear passages through, and all five roles on every chapter, which costs most and gives the longest triage.

## Gates ask only for what the shops need

The production gate checks the files and covers of the chosen shops and editions, and nothing else. A book for Leanpub only needs no print cover, no proof and no EPUB validator.

- motivated_by:: [[decisions#The setup covers every release]]

Conditions that an upgrade adds start at the next gate, so final chapters stay final. In production and after publication a small fix goes through `book correct`. A new edition moves the book back to concept and reopens only the chapters the author names. Rejected: every format for every book.

## Gates follow the role of a file

Chapters pass every stage; other front and back matter goes from draft to final with a check and an approval; part files have no stage.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]

Rejected: one gate for every file in `Book.txt`, which would ask for a beta review of a glossary.

## Reviews belong to a version of the text

A review stores the fingerprint of the text it read and goes stale when that text changes. It counts only when every blocker and major finding is done, or rejected with a reason.

- motivated_by:: [[decisions#Two tracks with recorded overrides]]

Changes made by `book apply` keep it current, whoever raised them, and the author can confirm it with a reason. White space inside code counts as a change. Rejected: blocking on open findings only, which let an accepted but unfixed error through.

## Origin of text is recorded

Each chapter records whether its text came from the author, was edited with AI, or was generated by AI. The answers for KDP follow from this record.

- motivated_by:: [[constraints#AI-generated text is declared to KDP]] {weight: primary}

A drafting stage makes a chapter AI-generated, and later edits do not change that. Rejected: asking once before upload.

## Books are written in Markua

Chapters use Markua, Leanpub's current dialect, plus citation keys and listing markers that the build resolves for every format, the Leanpub copy included.

- motivated_by:: [[decisions#Engine in the tool, version pinned per book]] {weight: secondary}

Graph lines are removed from prose only; code is printed as written. Rejected: the older Leanpub Flavoured Markdown.

## Two-layer graph with feedback memory

The whole book folder is one typed graph: a thinking layer on the Zettelkasten ontology, a book layer on the Manuscript ontology, and memory from reviews.

- Thinking: fleeting, literature, permanent and structure notes, highlights and papers.
- Book: existing types plus `Audience`, `Example` and `Listing`, all in the `techbook` ontology of Typed Graph.
- Feedback: `BookReview`, `Reviewer` for people, `AgentReviewer` for agents, and a new `Lesson`, which can become a style rule.

Bridge edges link a permanent note to the idea, claim or chapter it became. Progress is stored on chapters. The build strips graph lines before publishing. Sections and single findings are not nodes, because they change too often.

## The graph and its ontology come from Typed Graph

The tool reads a book through `tg` 0.44 or later and uses the `techbook` ontology from its gallery unchanged. Both were added to Typed Graph for this tool.

- motivated_by:: [[decisions#Two-layer graph with feedback memory]] {weight: primary}

Before 0.41 `tg` skipped Markdown outside its docs folder, so book queries found no chapters while the check passed. A book now lists its folders under `notes` in `.tg/config.json`. What the gates need, such as deferred findings, the fingerprint of each chapter a review read and permissions for borrowed material, is in the ontology since 0.44. Rejected: a second graph reader in the tool, and a private copy of the ontology.

## Excalidraw is the figure source

Every figure has one editable source, an Excalidraw file. Polished SVG, print SVG and PNG are generated from it and never edited by hand.

Mermaid and SVG are accepted as starting points and converted once. Rejected: SVG as the source, where edits made in Excalidraw were lost, and a choice of format per figure.

## Typst sets cover text over AI art

Gemini or ChatGPT makes the cover art and Typst adds title, spine and back text for every format. A finished cover can be imported instead.

- motivated_by:: [[constraints#AI-generated images are declared to KDP]] {weight: secondary}

Without API keys the tool writes prompts to paste and imports the saved images.

## Edit authority depends on the change

Mechanical edits apply automatically, wording edits wait for the author's triage, and structure or factual findings are report only.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]]

Review, triage and apply are separate steps, and reviewer and rewriter are separate agents. The improve loop stops for triage by default. With automatic wording edits it ends when the gate passes, when nothing new above minor appears, or after three rounds. A round that pushes a measure over its limit is reverted, and rejected findings are not raised again. Agents never invent personal experience.

## A stage answers with data

An agent gets the files of its role in an empty folder and no tools. It returns JSON, and the tool checks it and writes what may change.

- motivated_by:: [[decisions#Edit authority depends on the change]] {weight: primary}

This replaces the first design, in which the agent edited a copy of the book and the tool compared the two. Rejected: that comparison, which has to judge every file afterwards, and instructions that ask an agent not to read ahead.

## Eddie Doc reads marked files

Outside editors mark a PDF or Word file. The author's Eddie Doc finds the place of each mark, and the marks become findings in the same triage as those of agents.

- motivated_by:: [[decisions#Edit authority depends on the change]] {weight: primary}
- motivated_by:: [[decisions#Reviews belong to a version of the text]] {weight: secondary}

The tool calls the `eddie` program and keeps every decision in its own review note; only `book apply` changes text. Comments count as major, so each needs an answer; tracked changes count as minor. Eddie Doc works on a copy with anchors off, because its marker lines would print in Markua.

Rejected: reading PDF and Word marks here a second time, `eddie apply`, which would skip triage, and a live link to Google Docs, which can export Word files with comments.

## Outside runners sit on top of the tool

A scheduler such as Archon may decide when a step runs and call the author when needed. The tool alone decides what the next step is, whether a gate passes and who may approve.

- motivated_by:: [[decisions#Stages are skills, the tool owns state]] {weight: primary}
- motivated_by:: [[decisions#Edit authority depends on the change]] {weight: secondary}

The editing release adds what any runner needs and what helps without one: `book next`, exit codes, a lock, no repeated reviews and spending limits. Archon itself waits for [[roadmap#Book factory]].

Archon was read on 2026-12-26 and tried on 2026-12-27, see [[roadmap#Book factory]]. It fits queues, pauses, schedules and logs. Its approval cannot replace `book approve`, which needs a terminal. Its worktree per run would make parallel chapters collide in the shared history, and its run budget excludes loops and fan-out.

Rejected: Archon as a required part, which would tie each book to a fast-changing program; a scheduler and console of our own; and a factory that drafts chapters, since the author's reading is the limit and KDP asks for such text to be declared.

## The setup covers every release

Every choice a release adds becomes a question in the same setup wizard, with a default that changes nothing for existing books.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]]

The questions come at different times; see [[decisions#Setup asks when it matters]]. After an upgrade a book is asked only the new questions. The setup also lists the outside programs, what each is for and whether it is installed. Rejected: a separate setup command per feature, and settings that only the documentation mentions.

## Setup asks when it matters

The wizard starts with what shapes the first chapters. Other questions wait in named groups until the book needs them, and the author can open any group earlier.

- motivated_by:: [[decisions#The setup covers every release]]

`book status` names a group once it is due; no other command asks or stops, so scripts keep working. The summary lets the author change one answer or go deeper, `book new --full` asks everything at once, and a missing profile or reader is made on the way. Without questions, a title and a profile are required.

Rejected: about eighteen questions before the first file, many of them guesses, and a short start without a reminder.

## Foundation ships first

Releases go in order: foundation, writing and editing, figures and covers, publishing. The `l4a` book at commit `a048ec7` is the reference for the ported build.

- motivated_by:: [[decisions#TypeScript, with bookkit merged in]]

The foundation has two milestones: a book that builds, then gates and a release record, so the pilot can reach early access before the later releases. Editing starts with the technical, beta and copy roles.

The pilot for the full workflow is a new Clarity Series book on engineers becoming product managers of their agents.

Rejected: starting with editing or with publishing, since neither could be tested on a book that builds.

## A private copy of the ontology in the prototype

The earlier prototype carried its own `book-types.md` beside the gallery types. It was dropped, because a second copy drifts.

## One source for the guides

The guides are Markdown in `docs/`, read on GitHub and rendered into the website by pandoc, so the two cannot disagree.

`docs/write-a-book.md` is the way in: one example chapter from an empty folder to the shops, by hand first and with an agent as an option. It links to the other guides for options and does not repeat them.

Only the home page in `site/` is written by hand. The README stays short and links to the guides. Hand-written HTML guides were rejected as a second copy to keep true, and a site generator as a dependency the tool does not need: pandoc is already required. The mascot is Kit, a friend of Eddie Doc's cat, with an open book as its muzzle.

## A plan is never a gate

The plan of a book is optional: `book next` offers it, `book check` warns about differences, and no gate reads it. A book can be written without one.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]]

Rejected: a condition on the first outline gate, which would stop every existing book at its next chapter.

## The plan is one note the author edits

The plan is an outline note that plans the book, in Markdown the author can write by hand. The tool reads it back and creates chapters from it.

- motivated_by:: [[decisions#A stage answers with data]]
- motivated_by:: [[decisions#The graph and its ontology come from Typed Graph]]

Rejected: a YAML file, which is unpleasant to think in; empty chapter files as the plan; and a new type in the ontology, which adds nothing over `Outline`.

## Book.txt outranks the plan

Applying a plan adds what is missing. It moves chapters only when asked and never deletes, renames or rewrites one.

- motivated_by:: [[decisions#The graph and its ontology come from Typed Graph]]

Rejected: keeping plan and book in step in both directions, where each edit needs a rule for which side wins.

## Proposal facts come from the tool

Contents, promises, bio and state of a book proposal are filled in by code. The agent writes the prose, names its sources and asks for what no note holds.

- motivated_by:: [[decisions#Origin of text is recorded]]

Rejected: web research for competing titles by the agent. A wrong title or number harms the author more than a gap.

## Facts are compared, not looked up

The fact checker gets the notes and sources of a chapter and reports what differs from them or has none. What a model remembers is only a reason to ask.

- motivated_by:: [[decisions#A stage answers with data]]

It is an extra review: no gate needs it. Rejected: web access for the role, which ends the rule that a role reads only what it is given; and more inputs for the technical reviewer, which judges code and explanations.

## The acquisitions editor reads only the offer

It gets the proposal alone, or the plan with the promise and the readers, and answers with a verdict and objections. No gate reads the verdict.

- motivated_by:: [[decisions#A workflow chooses reviewers, not gates]]

A fact that stands in a note and not in the proposal is missing for a publisher too. Rejected: a note in `reviews/`, which belongs to chapters and would enter triage.

## The author is interviewed, not surveyed

An agent asks one question at a time and chooses the next from the answers and notes. The answers stay as a note in the author's words, and results are made from them.

- motivated_by:: [[decisions#Style guides and audiences are configuration]]
- motivated_by:: [[decisions#A stage answers with data]]

A suggestion is kept only when the author takes it. Rejected: a fixed list of questions, which the setup has and which accepts vague answers; and an interview that lives only in a conversation, whose answers are lost to the plan and the proposal.

## The form of a proposal is a file

A form is Markdown with headings and questions, from the book, the author's config folder or the tool. The tool ships a general one only.

- motivated_by:: [[decisions#Personal first, publishable later]]
- motivated_by:: [[decisions#Style guides and audiences are configuration]]

Rejected: the sections as part of a publisher in the flows. A proposal comes before the publisher is settled and may go to several.
