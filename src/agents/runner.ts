// One way to run an agent: the role sees only what it is given, returns data, and changes nothing.
// The tool checks the data and writes the book.
import { requireConfig, type Config } from '../config.js';
import { BookError, EXIT, type Io } from '../io.js';
import { sha } from '../markdown.js';
import { checkBudget, writeRun, type Budget, type RunRecord } from '../spend.js';
import { askClaude, requireClaude } from './claude.js';
import { modelFor } from './models.js';
import { askOllama, fits, requireModel } from './ollama.js';
import { keepPrivate } from '../packs/private.js';
import { instructions, syncRoles, syncSkills, type Installed } from './roles.js';

export { instructions } from './roles.js';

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
  const role = instructions(root, stage.role, io);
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
  // The program is asked for this form as well; the tool does not rely on it.
  if (!answer.failed && !fits(answer.data, stage.schema)) answer.failed = 'the answer is not the data the stage asks for';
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
  // The prompt may hold text of a pack, and a fresh clone has no exclude lines yet.
  keepPrivate(root);
  writeRun(root, record, prompt);
  if (answer.failed) throw new BookError(`the ${stage.role} run failed, the book is unchanged: ${answer.failed}`, EXIT.failed);
  return { data: answer.data as T, record };
}

/** Put the role and skill files into the book, so a conversation in Claude Code uses the same ones. */
// @tg: implements:: [[openspec:agent-stages#One definition, two ways to run]]
export function installStages(root: string, io: Io): Installed {
  const [agents, skills] = [syncRoles(root, io, requireConfig(root)), syncSkills(root)];
  return { changed: [...agents.changed, ...skills.changed], saved: [...agents.saved, ...skills.saved] };
}
