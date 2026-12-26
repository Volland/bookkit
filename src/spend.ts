// What agent runs cost, from the run records, and the limits that stop further runs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from './config.js';
import { BookError, EXIT, type Io } from './io.js';
import { walk } from './project.js';

export interface RunRecord {
  id: string;
  role: string;
  model: string;
  /** Fingerprint of the instructions the agent got. */
  instructions: string;
  chapters: { path: string; fingerprint: string }[];
  date: string;
  duration_ms: number;
  cost_usd: number | null;
  status: 'done' | 'failed';
  inputs: string[];
}

export const RUNS = '.book/runs';

export function writeRun(root: string, run: RunRecord, prompt: string): void {
  mkdirSync(join(root, RUNS), { recursive: true });
  writeFileSync(join(root, RUNS, `${run.id}.json`), `${JSON.stringify(run, null, 2)}\n`);
  writeFileSync(join(root, RUNS, `${run.id}.prompt.md`), prompt);
}

export const runs = (root: string): RunRecord[] => walk(root, RUNS, '.json').map((f) => JSON.parse(readFileSync(join(root, f), 'utf8')) as RunRecord);

export function monthCost(root: string, now: Date): { usd: number; unknown: number } {
  const month = now.toISOString().slice(0, 7);
  const list = runs(root).filter((r) => r.date.startsWith(month));
  return { usd: list.reduce((a, r) => a + (r.cost_usd ?? 0), 0), unknown: list.filter((r) => r.cost_usd === null).length };
}

const money = (n: number): string => `$${n.toFixed(2)}`;

/** What one command has used; shared by every run it starts. */
export interface Budget {
  usd: number;
  runs: number;
  unknown: number;
}

export const newBudget = (): Budget => ({ usd: 0, runs: 0, unknown: 0 });

/** Start no further agent run once a limit is reached; finished work is kept. A limit of 0 is none. */
// @tg: implements:: [[openspec:unattended-work#Spending limits]]
export function checkBudget(root: string, io: Io, config: Config, budget: Budget): number | undefined {
  const { command_usd, month_usd, runs: maxRuns } = config.limits;
  const month = monthCost(root, io.now()).usd;
  const stop = (why: string) => {
    throw new BookError(`${why}; no further agent run was started. Finished work is kept. Change \`limits\` in book.config.yaml to go on`, EXIT.person);
  };
  if (command_usd && budget.usd >= command_usd) stop(`this command spent ${money(budget.usd)}, the limit is ${money(command_usd)}`);
  if (month_usd && month >= month_usd) stop(`this month cost ${money(month)}, the limit is ${money(month_usd)}`);
  if (maxRuns && budget.unknown && budget.runs >= maxRuns) stop(`${budget.runs} runs without a known cost, the limit is ${maxRuns}`);
  const left = [command_usd ? command_usd - budget.usd : Infinity, month_usd ? month_usd - month : Infinity];
  const least = Math.min(...left);
  return Number.isFinite(least) ? least : undefined;
}
