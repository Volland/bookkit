# Tasks

## 1. Model per role

- [x] 1.1 Add `agents.default`, `agents.roles` and `agents.ollama.context` to `src/config.ts`, with errors for unknown roles and services that name the line. Verify: config tests for valid values, `llama/x`, an unknown role and an absent part
- [x] 1.2 Split `src/agents/runner.ts` into the shared runner and a Claude adapter without changing behavior, and make `requireAgent` ask about the program of a role; update `src/review/apply.ts` and `src/publish/leanpub.ts`. Verify: all existing tests pass unchanged
- [x] 1.3 Resolve the model of a role from config, then role file. Verify: a test shows `claude`, `claude/opus` and a book without the setting in the arguments of the fake agent
- [x] 1.4 Annotate with `@tg: implements:: [[openspec:agent-models#Model per role]]` and put `@tg: verifies::` above the test of each of its 3 scenarios. Verify: `tg trace agent-models --gaps` no longer lists it

## 2. Ollama adapter

- [x] 2.1 Write a fake Ollama server for tests: `/api/tags`, `/api/show` and `/api/chat`, with answers, delays, errors and a cut-off set by the test. Verify: its own smoke test passes
- [x] 2.2 Write the child script that streams `/api/chat` and returns one JSON reply. Verify: tests for a streamed answer, a refused connection and an error answer
- [x] 2.3 Write the adapter: address, thinking, schema, context size, cost 0 and the model as `ollama/<model>`. Verify: tests check the request sent and the run record
- [x] 2.4 Find out how Ollama marks models that run remotely, from its documentation and source, then refuse them. Verify: the source is noted in `tg.md/agent-models.md`, and a test shows that nothing is sent
- [x] 2.5 Stop with a clear message when Ollama is off, the model is missing, the input is too long, the answer is cut off or malformed. Verify: one test each; exit 2, book unchanged, fake Claude never called
- [x] 2.6 Record the reviewer of a local review as an agent on Ollama and not as Claude, and keep the gates treating it as an agent. Verify: tests for the review note and the final gate
- [x] 2.7 Annotate with `@tg: implements::` for "Roles on a local model", "Local means local", "No silent switch" and "Local runs are recorded", and `@tg: verifies::` above the test of each of their 11 scenarios. Verify: `tg trace agent-models --gaps` no longer lists them
- [x] 2.8 Describe `agent-models` in `tg.md/agent-models.md` with typed sections and `openspec: [agent-models]`. Verify: `tg check` passes

## 3. Overview and test

- [x] 3.1 Add `book agents`. Verify: a test with one missing model shows that role as not ready and the others as ready
- [x] 3.2 Add the sample with ten planted errors and its answer list to `data/`, in our own words. Verify: a test checks that each error occurs exactly once
- [x] 3.3 Add `book agents test copy [--model]` with scoring, the warning below seven and exit 1. Verify: tests with fake answers for ten found, three found, an invented quote and a role without a sample
- [x] 3.4 Annotate "Overview of roles" and "Planted-error test" with `@tg: implements::`, and `@tg: verifies::` above the test of each of their 4 scenarios. Verify: `tg trace agent-models --gaps` reports nothing
- [x] 3.5 Document choosing and testing a model in `docs/workflows.md`, and Ollama as an optional program in `docs/guide.md` and `README.md`. Verify: each command shown runs as written

## 4. Setup

- [x] 4.1 Add the group `models` with the question for the copy check, the option `--copy-model` and Ollama in the program list; count Claude Code as needed only when a role uses it. Verify: setup tests for an installed model, Ollama off, the option and the `manual` workflow
- [x] 4.2 Annotate `[[openspec:book-setup#Model choice]]` with `@tg: implements::`, and `@tg: verifies::` above the test of each of its 4 scenarios; describe the group in `tg.md/book-setup.md`. Verify: `tg trace book-setup --gaps` reports nothing
- [x] 4.3 Say in `book new` and `book setup models` that Claude Code is the default, with trial results per local model from `data/local-models.json`; annotate `[[openspec:book-setup#Claude Code first]]` and its 3 scenarios. Verify: setup tests, and `tg trace book-setup --gaps` reports nothing

## 5. Integration

- [x] 5.1 Record the decisions in `tg.md/decisions.md` as typed sections with `motivated_by`, and `amends:: [[decisions#Stages are skills, the tool owns state]]` on "A role can run on a local model". Verify: `tg ontology check` passes
- [x] 5.2 Run `book agents test copy` three times each with Claude, `qwen4:latest` and `gemma4:e4b` on the real programs. Verify: the results are in `tg.md/agent-models.md`, and the threshold of seven is kept or changed because of them
- [x] 5.3 Run a real copy review on a chapter-length text of placeholder material with a local model. Verify: time, tokens and memory are recorded, and the default context is kept or changed because of them
- [x] 5.4 Run the full test suite, lint, `tg check`, `tg ontology check` and `tg trace` with `--gaps` for `agent-models` and `book-setup`. Verify: all report nothing
