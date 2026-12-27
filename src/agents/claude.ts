// A role on Claude: Claude Code without tools, in a folder that holds only the inputs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { BookError, EXIT, type Io } from '../io.js';
import { walk } from '../project.js';
import type { Answer, Question } from './runner.js';

const AGENT_PROGRAM = 'claude';

export function requireClaude(io: Io): void {
  if (io.programs.version(AGENT_PROGRAM) === null) {
    throw new BookError(`the agent program \`${AGENT_PROGRAM}\` (Claude Code) is not installed; install it, or have a person do this step`, EXIT.failed);
  }
}

const digest = (dir: string): string =>
  walk(dir, '.')
    .map((f) => `${f}:${createHash('sha1').update(readFileSync(join(dir, f))).digest('hex')}`)
    .join('\n');

interface Reply {
  is_error?: boolean;
  subtype?: string;
  result?: string;
  structured_output?: unknown;
  total_cost_usd?: number;
  modelUsage?: Record<string, { costUSD?: number }>;
}

/** Claude Code also asks a small model for side work; the one that answered cost the most. */
const mainModel = (usage: Reply['modelUsage'] = {}): string | undefined =>
  Object.entries(usage).sort(([, a], [, b]) => (b.costUSD ?? 0) - (a.costUSD ?? 0))[0]?.[0];

// @tg: implements:: [[openspec:agent-stages#Limited rights]]
export function askClaude(io: Io, model: string, q: Question): Answer {
  const work = mkdtempSync(join(tmpdir(), 'book-stage-'));
  try {
    for (const i of q.inputs) {
      mkdirSync(dirname(join(work, i.name)), { recursive: true });
      writeFileSync(join(work, i.name), i.text);
    }
    const before = digest(work);
    const args = ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(q.schema), '--tools', '', '--strict-mcp-config', '--setting-sources', 'project', '--no-session-persistence', '--model', model, ...(q.left === undefined ? [] : ['--max-budget-usd', q.left.toFixed(2)])];
    const env: NodeJS.ProcessEnv = { ...io.env, BOOK_STAGE: q.role };
    delete env.CLAUDECODE;
    const ran = spawnSync(io.env.BOOKKIT_AGENT || AGENT_PROGRAM, args, { cwd: work, input: q.prompt, env, encoding: 'utf8', timeout: q.timeout, maxBuffer: 1 << 26 });

    let reply: Reply | null = null;
    try {
      reply = JSON.parse(ran.stdout) as Reply;
    } catch {
      reply = null;
    }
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
    return { data, failed, cost: typeof reply?.total_cost_usd === 'number' ? reply.total_cost_usd : null, model: mainModel(reply?.modelUsage) ?? model };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
