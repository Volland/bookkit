// What each role runs on, and a test of a model with errors that are known.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from '../config.js';
import { BookError, PKG_ROOT, type Io } from '../io.js';
import { newBudget } from '../spend.js';
import { findingsSchema } from '../review/run.js';
import { locate } from '../review/findings.js';
import { MODEL_FORMS, modelFor, parseModel, roles, usesService, withModel } from './models.js';
import { address } from './ollama.js';
import { instructions, requireAgent, runStage } from './runner.js';

export interface RoleState {
  role: string;
  model: string;
  /** Why it cannot run now, or null. */
  problem: string | null;
}

/** Runs no model and changes nothing. */
// @tg: implements:: [[openspec:agent-models#Overview of roles]]
export function roleStates(root: string, io: Io, config: Config): { roles: RoleState[]; ollama: string | null } {
  const known = new Map<string, string | null>();
  const states = roles().map((role) => {
    const m = modelFor(config, role);
    const model = `${m.service}/${m.name ?? instructions(root, role, io).model}`;
    const key = m.service === 'claude' ? 'claude' : model;
    if (!known.has(key)) {
      try {
        requireAgent(io, config, role);
        known.set(key, null);
      } catch (e) {
        known.set(key, (e as Error).message);
      }
    }
    return { role, model, problem: known.get(key)! };
  });
  return { roles: states, ollama: usesService(config, 'ollama') ? address(io.env) : null };
}

export interface Planted {
  text: string;
  errors: { wrong: string; right: string }[];
}

export const planted = (): Planted => JSON.parse(readFileSync(join(PKG_ROOT, 'data', 'copy-test.json'), 'utf8')) as Planted;

/** Fewer than this many of the ten is a weak copy editor. */
export const ENOUGH = 7;

export interface Score {
  found: number;
  missed: Planted['errors'];
  /** Findings about something else. */
  other: number;
  /** Findings whose quote is not in the text. */
  unplaced: number;
}

/** Where the wrong text first differs from the right one. */
function place(text: string, e: Planted['errors'][number]): number {
  let k = 0;
  while (e.wrong[k] === e.right[k]) k++;
  return text.indexOf(e.wrong) + k;
}

export function score(sample: Planted, quotes: string[]): Score {
  const spans = quotes.map((q) => locate(sample.text, q));
  const about = new Set<number>();
  const missed = sample.errors.filter((e) => {
    const at = place(sample.text, e);
    const hits = spans.flatMap((s, i) => (s && s.start - 1 <= at && at <= s.end + 1 ? [i] : []));
    for (const i of hits) about.add(i);
    return !hits.length;
  });
  const unplaced = spans.filter((s) => !s).length;
  return { found: sample.errors.length - missed.length, missed, other: spans.length - unplaced - about.size, unplaced };
}

export interface Trial extends Score {
  model: string;
  of: number;
  seconds: number;
  cost: number | null;
}

// @tg: implements:: [[openspec:agent-models#Planted-error test]]
export function testRole(root: string, io: Io, config: Config, role: string, model?: string): Trial {
  // eslint-disable-next-line no-restricted-syntax -- the copy role is the one with a test chapter
  if (role !== 'copy') throw new BookError(`only the copy role has a test; \`${role}\` was not run`);
  if (model !== undefined && !parseModel(model)) throw new BookError(`\`${model}\` is not a model; use ${MODEL_FORMS}`);
  const sample = planted();
  const ran = runStage<{ findings: { quote?: string }[] }>(root, io, model === undefined ? config : withModel(config, role, model), newBudget(), {
    role,
    task: 'Review the chapter sample. Set `chapter` to sample.',
    inputs: [{ name: 'sample.md', text: sample.text }],
    schema: findingsSchema(),
    chapters: [],
  });
  const s = score(sample, (ran.data.findings ?? []).map((f) => String(f.quote ?? '')));
  return { ...s, model: ran.record.model, of: sample.errors.length, seconds: Math.round(ran.record.duration_ms / 1000), cost: ran.record.cost_usd };
}
