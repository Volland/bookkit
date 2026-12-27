// Which model a role runs on: `claude`, `claude/<model>` or `ollama/<model>`, from the config.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from '../config.js';
import { PKG_ROOT } from '../io.js';
import { agentReviews } from '../review/register.js';

/** Every agent role: the registered reviews, then the roles that write or draw. */
export const roles = (): string[] => [...agentReviews(), 'rewriter', 'plan', 'outline', 'draft', 'figure', 'cover', 'page', 'proposal', 'acquisitions', 'interview'];
/** The roles that come with the tool. */
export const ROLES: readonly string[] = roles();

export interface Model {
  service: 'claude' | 'ollama';
  /** Null for Claude with the model named in the file of the role. */
  name: string | null;
}

export const MODEL_FORMS = '`claude`, `claude/<model>` or `ollama/<model>`';

export function parseModel(text: string): Model | null {
  if (text === 'claude') return { service: 'claude', name: null };
  const m = /^(claude|ollama)\/(\S+)$/.exec(text);
  return m ? { service: m[1] as Model['service'], name: m[2]! } : null;
}

export const modelText = (config: Config, role: string): string => config.agents.roles[role] ?? config.agents.default;

// @tg: implements:: [[openspec:agent-models#Model per role]]
export const modelFor = (config: Config, role: string): Model => parseModel(modelText(config, role)) ?? { service: 'claude', name: null };

export const usesService = (config: Config, service: Model['service']): boolean => roles().some((r) => modelFor(config, r).service === service);

/** The config with another model for one role; the file stays as it is. */
export const withModel = (config: Config, role: string, model: string): Config => ({ ...config, agents: { ...config.agents, roles: { ...config.agents.roles, [role]: model } } });

/** What the agents run on, in one sentence for the author. */
export function whoRuns(config: Config): string {
  const local = roles().filter((r) => modelFor(config, r).service === 'ollama').map((r) => `${r} (${modelText(config, r)})`);
  if (!local.length) return 'Every agent role runs on Claude Code.';
  return local.length === roles().length ? 'Every agent role runs on a local model.' : `Agent roles run on Claude Code, except ${local.join(', ')}.`;
}

/** What is known about a local model as the copy editor of a whole chapter. */
export function triedAs(model: string): string | null {
  const { models, date } = JSON.parse(readFileSync(join(PKG_ROOT, 'data', 'local-models.json'), 'utf8')) as { date: string; models: Record<string, { found: number; seconds: number }> };
  const m = models[model.includes(':') ? model : `${model}:latest`];
  return m ? `found ${m.found} of 10 errors in a long chapter in ${m.seconds} seconds (our trial, ${date})${m.found < 7 ? '; not recommended' : ''}` : null;
}
