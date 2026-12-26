# Design

## Context

See proposal.md for the motivation. Every stage goes through `runStage` in `src/agents/runner.ts`. It starts `claude` with a prompt, no tools and a JSON schema, waits for the answer, and the tool writes the book. All callers are synchronous. The model comes from the role file, and `installStages` overwrites changed role files on upgrade, so a model set there does not last.

External rules: **Agents write nothing themselves** (`[[constraints#Agents write nothing themselves]]`) binds `[[openspec:agent-models#Roles on a local model]]`. **AI-generated text is declared to KDP** (`[[constraints#AI-generated text is declared to KDP]]`) applies to local models too.

Measured on 2026-12-26 with Ollama 0.40.25 on an Apple M2 Max with 64 GB, one run each, on `docs/how-it-works.md` with ten planted errors:

| Model | Thinking | Found | Seconds |
|---|---|---|---|
| Claude Haiku | as shipped | 8 | 4 |
| `qwen4:latest` | off / on | 9 / 9 | 29 / 59 |
| `gemma4:e4b` | off / on | 3 / 9 | 7 / 33 |
| `muse-glimmer-1.5` | off | 9 | 44 |
| `devstral-small-2` | none | 4 | 33 |
| `nemotron-labs-cascade-3-30b-a3b` | off | 3 | 12 |

Every quote was found in the text. This is one short page and one role; it says nothing about full chapters or other roles.

## Goals / Non-Goals

**Goals:** one runner with two adapters; callers do not know which model answers.

**Non-Goals:** a general model layer, agents with tools on local models, parallel local runs, and a private mode that forbids Claude for a book.

## Decisions

### A role can run on a local model

The config names the model of a role, and Claude stays the default. The first role offered in the setup is copy: it is narrow, its result can be measured, and it reads one chapter. Any other role can be set by hand.

```yaml
agents:
  default: claude
  roles:
    copy: ollama/qwen4:latest
  ollama:
    context: 32768
```

- motivated_by: `[[decisions#A stage answers with data]]`
- amends: `[[decisions#Stages are skills, the tool owns state]]`, which rejected direct model interfaces because they would mean rebuilding file editing and permissions. A stage that only answers with data needs neither.

Rejected: the model in the role file, which an upgrade overwrites; one model for the whole book, since roles differ in difficulty; and a named `hybrid` preset, which would hide a single choice behind a second question.

### Ollama is called directly

The adapter sends the prompt to Ollama's `/api/chat` with the stage's schema as `format`, `think` on when the model reports that capability, temperature 0 and `truncate: false`.

- motivated_by: `[[decisions#A stage answers with data]]`

Rejected by the author: Claude Code pointed at Ollama. In the trial it worked with `qwen4`, but `gemma4:e4b` did not finish in 100 seconds, and it reported $0.026 for a free run, which would count against the spending limits. It would also need Claude Code for a local role.

### The call runs in a child process

`runStage` stays synchronous. The Ollama adapter starts a small script of the tool with Node, passes the request on standard input and reads one JSON reply, just as the Claude adapter starts `claude`. The timeout and the handling of failed runs stay shared. The script uses `node:http`, because Node's `fetch` gives up when response headers take longer than five minutes.

- motivated_by: `[[decisions#Stages are skills, the tool owns state]]`

Rejected: making `runStage` and all its callers asynchronous, a wide change without a benefit to the author.

### The model gets the whole allowed context

Ollama's default context may be smaller than a chapter. The adapter asks for `agents.ollama.context`, or the limit of the model when that is lower. It estimates the input at three characters per token and leaves the rest for thinking and the answer. If less than 8192 tokens are left, nothing is sent. With `truncate: false` Ollama also refused a prompt that was too long in a trial on 2026-12-26, so a wrong estimate fails and is never cut. The default of 32768 was measured on a chapter-length text, see `[[agent-models#What was measured]]`.

- motivated_by: `[[decisions#A stage answers with data]]`

Rejected after a real run: asking only for the input plus 8192 tokens. On a text of 4,600 words `qwen4` used them all for thinking and gave no answer. Also rejected: always asking for the model's full context, up to a million tokens, which could exhaust the memory.

### A failure stops, it does not switch

A run on Claude instead would cost money and send text the author meant to keep local. The command stops with exit 2, as it does today when Claude Code is missing.

- motivated_by: `[[decisions#Outside runners sit on top of the tool]]`

### The question comes with the first beta chapter

The copy check is part of the editorial review, so the question waits in the group `models` until a chapter reaches beta. `book setup models` opens it earlier.

- motivated_by: `[[decisions#Setup asks when it matters]]`
- motivated_by: `[[decisions#The setup covers every release]]`

### The address comes from Ollama's own variable

`OLLAMA_HOST` is read as Ollama reads it, with `http://127.0.0.1:11434` as default; a value without a scheme gets `http://`, and `0.0.0.0` becomes `127.0.0.1`. An address on another machine is the author's own choice, and `book agents` shows it.

Rejected: an address in the book config, since the folder is shared and the address belongs to a machine.

## Risks / Trade-offs

- [A weak model returns few findings and the chapter looks clean] → `book agents test copy`, a warning below seven of ten, and the model named in every review.
- [A model passes the short test and fails on a chapter, as `gemma4:e4b` did with 10 and then 1 of 10] → The command and the guide say so; a test at chapter length is left for later.
- [Seven of ten comes from one trial] → It only warns; the test prints the full numbers. Repeat runs are part of the tasks.
- [Thinking doubles the time of models that do not need it] → Accepted: one model fell from nine to three without it, and a local run costs only time.
- [A long chapter needs more memory than the machine has] → The context limit is a setting, and a chapter over it is refused.
- [No model that runs remotely was installed for a real trial] → The rule follows the field `remote_host` in Ollama's source and is tested with a stand-in.

## Migration Plan

The new config part is optional and its defaults keep the current behavior. Removing `agents` from the config returns a book to Claude. An older version of the tool reports `agents` as an unknown key, so the part has to be removed before a downgrade.
