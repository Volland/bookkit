# Proposal

## Why

Every agent role runs on Claude today, although a small, well-bounded role such as the copy check can run on the author's own machine through Ollama. The author wants a hybrid: Claude where judgment matters, a local model where one is good enough.

A trial on 2026-12-26 ran the shipped copy role once per model on one documentation page with ten planted errors. Claude Haiku found 8. Three of five local models found 9 (one of them only with thinking on), and the others found 3 or 4 without any sign that they had missed something. So local models are worth offering, and the author needs a way to test one.

## What Changes

- Choose the model per role in `book.config.yaml`, with Claude as the default. A book without the setting works as before.
- Run a role on a local Ollama model by calling Ollama directly. Such a role does not need Claude Code.
- Add `book agents`, which lists each role with its model and whether it can run.
- Add `book agents test copy`, which measures a model on a sample with planted errors.
- Add the setup group `models` with one question: what the copy check runs on.
- Say in the setup that Claude Code runs every role by default, and show what is known about each installed local model.
- Name the local model in the run record and in the review, at a cost of $0.

Out of scope: pointing Claude Code at Ollama, switching to another model after a failure, a guarantee that nothing of a book leaves the machine, other model services, planted-error tests for roles other than copy, and local image models.

## Capabilities

### New Capabilities

- `agent-models`: Lets the author choose which model each agent role runs on, Claude or a local Ollama model, and test a model before trusting it.

### Modified Capabilities

- `book-setup`: Adds the group `models` and lists Ollama among the outside programs.

## Impact

- **Code**: `src/agents/runner.ts` splits into a runner and two adapters; `src/config.ts`, `src/setup/questions.ts`, `src/build/programs.ts` and `src/commands.ts` get the setting, the question, the program and the command. `src/review/apply.ts`, `src/publish/leanpub.ts` and `src/review/run.ts` ask about the program of the role instead of always Claude.
- **Dependencies**: Ollama, optional. No new npm package.
- **Data**: a new `agents` part of the config, a sample in `data/`, and model names such as `ollama/qwen4:latest` in run records and reviews.
- **Docs touched**: `[[agent-stages#One runner for every stage]]`, `[[book-setup#One list of questions]]`, `[[unattended-work#Spending limits]]`, `[[decisions#Stages are skills, the tool owns state]]`, `docs/workflows.md`, `docs/guide.md` and `README.md`.
- **Binding decisions and constraints**: `[[decisions#Stages are skills, the tool owns state]]`, `[[decisions#A stage answers with data]]`, `[[decisions#Setup asks when it matters]]`, `[[decisions#The setup covers every release]]`, `[[constraints#Agents write nothing themselves]]`, `[[constraints#AI-generated text is declared to KDP]]`. Local AI is still AI, so the origin of text is recorded as before.
- **External services**: the text of a role on a local model goes only to the author's Ollama. Other roles send their text to Claude as before.

Requirements added:

- `[[openspec:agent-models#Model per role]]`
- `[[openspec:agent-models#Roles on a local model]]`
- `[[openspec:agent-models#Local means local]]`
- `[[openspec:agent-models#No silent switch]]`
- `[[openspec:agent-models#Local runs are recorded]]`
- `[[openspec:agent-models#Overview of roles]]`
- `[[openspec:agent-models#Planted-error test]]`
- `[[openspec:book-setup#Model choice]]`
- `[[openspec:book-setup#Claude Code first]]`
