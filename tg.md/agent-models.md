---
type: Decision
openspec: [agent-models]
---
# Agent models

Which model answers for a role: the setting, the two adapters behind the runner, and how a model is tested.

## One runner, two adapters

The runner builds the prompt, checks the budget and keeps the record. An adapter only answers: one starts Claude Code, one asks Ollama.

- motivated_by:: [[decisions#A role can run on a local model]]
- motivated_by:: [[decisions#Ollama is called directly]]

Claude Code may use a small model for side work, so the record names the model that cost the most. Until 0.3.0 it named the first one listed, often the helper.

[[src/agents/models.ts#modelFor]], [[src/agents/claude.ts#askClaude]] and [[src/agents/ollama.ts#askOllama]]. The call to Ollama runs in a child process, so every caller stays synchronous.

A review by a local model has its own reviewer note with `agent: ollama`, so it is never recorded as Claude. Gates count both as agents.

## Local models stay on the machine

A model with `remote_host` in the answers of Ollama runs elsewhere and is refused, and so is the address of Ollama's cloud.

- motivated_by:: [[decisions#A failed model is not replaced]]

[[src/agents/ollama.ts#requireModel]]. The field is in `api/types.go` of Ollama, read on 2026-12-26; no such model was installed for a real trial. An `OLLAMA_HOST` on another machine is the author's own choice, and `book agents` shows it.

## The model gets the whole allowed context

A local run asks for the context in the config and leaves all of it, less the input, for thinking and the answer. Thinking is on when the model has it.

- motivated_by:: [[decisions#A stage answers with data]]

[[src/agents/ollama.ts#roomFor]]. Ollama refuses a prompt that is too long, and the tool never asks it to cut one.

Rejected: asking only for the input plus 8192 tokens. On a text of 4,600 words `qwen4` spent them all on thinking and gave no answer.

## Errors that are known

`book agents test copy` counts how many of ten planted errors a model finds. Most are real words in the wrong place, since plain misspellings did not tell models apart.

- motivated_by:: [[decisions#A role can run on a local model]]

[[src/agents/trial.ts#testRole]]. The first sample had blunt misspellings: `devstral-small-2` found 9 of 10 there and 4 of 10 in this one and in the first trial.

## What was measured

Real runs on 2026-12-26 with Ollama 0.40.25 on an M2 Max with 64 GB. Passing the short test does not mean that a model can read a chapter.

| Model | Short test, found of 10 | Chapter of 4,900 words | Chapter, seconds |
|---|---|---|---|
| Claude Haiku | 10, 10, 10 | 8 | 32 |
| `qwen4` | 10, 10, 10 | 10 | 291 |
| `gemma4:e4b` | 10, 10, 10 | 1 | 46 |
| `muse-glimmer-1.5` | 10 | not run | |
| `devstral-small-2` | 4 | not run | |

The chapter was this project's own documentation with the errors of the sample in the middle, read once per model. `qwen4` held 25 GB with a context of 32768. The threshold of seven stays: it separates the models in the short test. The context of 32768 stays: `qwen4` finished with it.

A test at chapter length would catch a model like `gemma4:e4b`, but takes minutes per run. It is not built.
