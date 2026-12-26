// One way to run an agent: the role sees only what it is given, returns data, and changes nothing.
// The tool checks the data and writes the book.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Config } from '../config.js';
import { BookError, EXIT, PKG_ROOT, type Io } from '../io.js';
import { parseNote, sha } from '../markdown.js';
import { walk } from '../project.js';
import { checkBudget, writeRun, type Budget, type RunRecord } from '../spend.js';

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

export const AGENT_PROGRAM = 'claude';

/** The instructions of a role: the copy in the book, else the one of the tool. */
export function instructions(root: string, role: string): { text: string; model: string } {
  const own = join(root, '.claude', 'agents', `book-${role}.md`);
  const file = existsSync(own) ? own : join(PKG_ROOT, 'agents', `book-${role}.md`);
  const note = parseNote(readFileSync(file, 'utf8'));
  return { text: note.body.trim(), model: String(note.data.model ?? 'sonnet') };
}

const digest = (dir: string): string =>
  walk(dir, '.')
    .map((f) => `${f}:${createHash('sha1').update(readFileSync(join(dir, f))).digest('hex')}`)
    .join('\n');

export function requireAgent(io: Io): void {
  if (io.programs.version(AGENT_PROGRAM) === null) {
    throw new BookError(`the agent program \`${AGENT_PROGRAM}\` (Claude Code) is not installed; install it, or have a person do this step`, EXIT.failed);
  }
}

interface Reply {
  is_error?: boolean;
  subtype?: string;
  result?: string;
  structured_output?: unknown;
  total_cost_usd?: number;
  modelUsage?: Record<string, unknown>;
}

export interface Ran<T> {
  data: T;
  record: RunRecord;
}

/**
 * Run one stage. Nothing of the book changes here: the caller takes over the returned data. A run
 * that fails or is stopped leaves only its cost record.
 */
// @tg: implements:: [[openspec:agent-stages#Limited rights]]
// @tg: implements:: [[openspec:agent-stages#Run record]]
// @tg: implements:: [[openspec:agent-stages#Interrupted runs]]
export function runStage<T>(root: string, io: Io, config: Config, budget: Budget, stage: Stage): Ran<T> {
  requireAgent(io);
  const left = checkBudget(root, io, config, budget);
  const role = instructions(root, stage.role);
  const prompt = [
    role.text,
    `## Task\n\n${stage.task}`,
    'Everything you may read is below. Do not look for anything else. Return only the data the schema asks for.',
    ...stage.inputs.map((i) => `<file name="${i.name}">\n${i.text.trimEnd()}\n</file>`),
  ].join('\n\n');

  const work = mkdtempSync(join(tmpdir(), 'book-stage-'));
  try {
    for (const i of stage.inputs) {
      mkdirSync(dirname(join(work, i.name)), { recursive: true });
      writeFileSync(join(work, i.name), i.text);
    }
    const before = digest(work);
    const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(stage.schema), '--tools', '', '--strict-mcp-config', '--setting-sources', 'project', '--no-session-persistence', '--model', role.model, ...(left === undefined ? [] : ['--max-budget-usd', left.toFixed(2)])];
    const env: NodeJS.ProcessEnv = { ...io.env, BOOK_STAGE: stage.role };
    delete env.CLAUDECODE;
    const started = Date.now();
    const id = `${io.now().toISOString().replace(/[:.]/g, '-')}-${stage.role}-${process.pid}-${budget.runs + 1}`;
    const ran = spawnSync(io.env.BOOKKIT_AGENT || AGENT_PROGRAM, args, { cwd: work, input: prompt, env, encoding: 'utf8', timeout: Number(io.env.BOOKKIT_AGENT_TIMEOUT_MS ?? 900_000), maxBuffer: 1 << 26 });

    let reply: Reply | null = null;
    try {
      reply = JSON.parse(ran.stdout) as Reply;
    } catch {
      reply = null;
    }
    const cost = typeof reply?.total_cost_usd === 'number' ? reply.total_cost_usd : null;
    budget.runs++;
    if (cost === null) budget.unknown++;
    else budget.usd += cost;

    let failed: string | null = null;
    if (ran.status !== 0 || !reply || reply.is_error) failed = (ran.stderr || reply?.result || reply?.subtype || String(ran.error ?? 'no answer')).trim().split('\n').slice(-3).join('\n');
    else if (digest(work) !== before) failed = 'the agent changed a file it may only read';
    let data: unknown = reply?.structured_output;
    if (!failed && data === undefined) {
      try {
        data = JSON.parse(reply?.result ?? '');
      } catch {
        failed = 'the answer is not the data the stage asks for';
      }
    }

    const record: RunRecord = {
      id,
      role: stage.role,
      model: Object.keys(reply?.modelUsage ?? {})[0] ?? role.model,
      instructions: sha(role.text),
      chapters: stage.chapters,
      date: io.now().toISOString(),
      duration_ms: Date.now() - started,
      cost_usd: cost,
      status: failed ? 'failed' : 'done',
      inputs: stage.inputs.map((i) => i.name),
    };
    writeRun(root, record, prompt);
    if (failed) throw new BookError(`the ${stage.role} run failed, the book is unchanged: ${failed}`, EXIT.failed);
    return { data: data as T, record };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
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
