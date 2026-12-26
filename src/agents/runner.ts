// One way to run an agent: the role sees only what it is given, returns data, and changes nothing.
// The tool checks the data and writes the book.
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Config } from '../config.js';
import { BookError, EXIT, PKG_ROOT, type Io } from '../io.js';
import { parseNote, sha } from '../markdown.js';
import { walk } from '../project.js';
import { checkBudget, writeRun, type Budget, type RunRecord } from '../spend.js';
import { askClaude, requireClaude } from './claude.js';
import { modelFor } from './models.js';
import { askOllama, requireModel } from './ollama.js';

/** A named file the role may read. */
export interface Input {
  name: string;
  text: string;
}

export interface Stage {
  role: string;
  /** What to do this time, after the standing instructions of the role. */
  task: string;
  inputs: Input[];
  schema: object;
  chapters: { path: string; fingerprint: string }[];
}

/** What an adapter gets: the whole prompt, and the inputs once more as files. */
export interface Question {
  role: string;
  prompt: string;
  inputs: Input[];
  schema: object;
  /** Dollars left before a limit, when there is one. */
  left: number | undefined;
  timeout: number;
}

export interface Answer {
  data?: unknown;
  /** Why the run failed, or null. */
  failed: string | null;
  /** Null when the program did not say. */
  cost: number | null;
  /** The model that answered. */
  model: string;
}

/** The instructions of a role: the copy in the book, else the one of the tool. */
export function instructions(root: string, role: string): { text: string; model: string } {
  const own = join(root, '.claude', 'agents', `book-${role}.md`);
  const file = existsSync(own) ? own : join(PKG_ROOT, 'agents', `book-${role}.md`);
  const note = parseNote(readFileSync(file, 'utf8'));
  return { text: note.body.trim(), model: String(note.data.model ?? 'sonnet') };
}

/** Stop before any work when the model of a role cannot run. */
export function requireAgent(io: Io, config: Config, role: string): void {
  const model = modelFor(config, role);
  if (model.service === 'ollama') requireModel(io, model.name!);
  else requireClaude(io);
}

export interface Ran<T> {
  data: T;
  record: RunRecord;
}

/**
 * Run one stage. Nothing of the book changes here: the caller takes over the returned data. A run
 * that fails or is stopped leaves only its cost record.
 */
// @tg: implements:: [[openspec:agent-stages#Run record]]
// @tg: implements:: [[openspec:agent-stages#Interrupted runs]]
// @tg: implements:: [[openspec:agent-models#Local runs are recorded]]
export function runStage<T>(root: string, io: Io, config: Config, budget: Budget, stage: Stage): Ran<T> {
  const model = modelFor(config, stage.role);
  if (model.service === 'claude') requireClaude(io);
  const left = checkBudget(root, io, config, budget);
  const role = instructions(root, stage.role);
  const prompt = [
    role.text,
    `## Task\n\n${stage.task}`,
    'Everything you may read is below. Do not look for anything else. Return only the data the schema asks for.',
    ...stage.inputs.map((i) => `<file name="${i.name}">\n${i.text.trimEnd()}\n</file>`),
  ].join('\n\n');

  const started = Date.now();
  const id = `${io.now().toISOString().replace(/[:.]/g, '-')}-${stage.role}-${process.pid}-${budget.runs + 1}`;
  const question: Question = { role: stage.role, prompt, inputs: stage.inputs, schema: stage.schema, left, timeout: Number(io.env.BOOKKIT_AGENT_TIMEOUT_MS ?? 900_000) };
  const answer = model.service === 'ollama' ? askOllama(io, config, model.name!, question) : askClaude(io, model.name ?? role.model, question);
  budget.runs++;
  if (answer.cost === null) budget.unknown++;
  else budget.usd += answer.cost;

  const record: RunRecord = {
    id,
    role: stage.role,
    model: answer.model,
    instructions: sha(role.text),
    chapters: stage.chapters,
    date: io.now().toISOString(),
    duration_ms: Date.now() - started,
    cost_usd: answer.cost,
    status: answer.failed ? 'failed' : 'done',
    inputs: stage.inputs.map((i) => i.name),
  };
  writeRun(root, record, prompt);
  if (answer.failed) throw new BookError(`the ${stage.role} run failed, the book is unchanged: ${answer.failed}`, EXIT.failed);
  return { data: answer.data as T, record };
}

/** Put the role and skill files into the book, so a conversation in Claude Code uses the same ones. */
// @tg: implements:: [[openspec:agent-stages#One definition, two ways to run]]
export function installStages(root: string): string[] {
  const changed: string[] = [];
  for (const dir of ['agents', 'skills']) {
    for (const file of walk(join(PKG_ROOT, dir), '.')) {
      const from = join(PKG_ROOT, dir, file);
      const to = join(root, '.claude', dir, file);
      if (existsSync(to) && readFileSync(to).equals(readFileSync(from))) continue;
      mkdirSync(dirname(to), { recursive: true });
      cpSync(from, to);
      changed.push(`.claude/${dir}/${file.replace(/^\.\//, '')}`);
    }
  }
  return changed;
}
