// The packs on this computer, and which of them a book uses. It imports no other part of the tool
// that reads rules, so styles, roles and the config can ask it.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { Publisher } from '../flows/publishers.js';

export interface Pack {
  name: string;
  version: string;
  description: string;
  /** The copy in the config folder, or the folder that is being checked. */
  dir: string;
  /** Changes with any file of the pack. */
  fingerprint: string;
  /** Null without `publisher.yaml`. */
  publisher: Publisher | null;
  /** What the publisher names and this version of the tool does not have; until then nobody can choose it. */
  waits: string[];
  styles: string[];
  audiences: string[];
  /** Why it cannot be used at all; empty for a sound pack. */
  problems: string[];
}

/** Filled for the time of one command by `loadPacks`. */
export const INSTALLED = new Map<string, Pack>();

/** The pack of the publisher comes first, so a pack the author adds wins over it. */
// @tg: implements:: [[openspec:private-packs#Rules of a pack in a book]]
export function packNames(config: { publisher?: unknown; packs?: unknown }): string[] {
  const own = typeof config.publisher === 'string' && INSTALLED.get(config.publisher)?.publisher ? [config.publisher] : [];
  const named = Array.isArray(config.packs) ? config.packs.map(String) : [];
  return [...new Set([...own, ...named])];
}

const seen = new Map<string, { text: string; config: { publisher?: unknown; packs?: unknown } }>();

/** The installed packs of a book. A missing one is an error of the config, reported there. */
export function packsIn(root: string): Pack[] {
  const file = join(root, 'book.config.yaml');
  if (!INSTALLED.size || !existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  let known = seen.get(root);
  if (known?.text !== text) {
    let config: unknown = null;
    try {
      config = parse(text);
    } catch {
      // The config check names the line.
    }
    known = { text, config: config && typeof config === 'object' ? config : {} };
    seen.set(root, known);
  }
  return packNames(known.config).flatMap((n) => {
    const pack = INSTALLED.get(n);
    return pack && !pack.problems.length ? [pack] : [];
  });
}

/** Why the packs a config names cannot be used here. */
// @tg: implements:: [[openspec:private-packs#Pack missing on this computer]]
export function packErrors(config: { packs: string[] }): string[] {
  return config.packs.flatMap((name) => {
    const pack = INSTALLED.get(name);
    if (!pack) return [`the pack \`${name}\` is not on this computer; install it with \`book pack add <folder or Git address>\`, or take it out with \`book pack drop ${name}\``];
    return pack.problems.length ? [`the pack \`${name}\` cannot be used: ${pack.problems.join('; ')}`] : [];
  });
}

/** Why a publisher nobody knows is not there, as far as packs can tell. */
export function publisherHint(name: string): string {
  const pack = INSTALLED.get(name);
  if (pack?.problems.length) return `; the pack \`${name}\` cannot be used: ${pack.problems.join('; ')}`;
  if (pack?.waits.length) return `; the pack \`${name}\` has it, and it waits for a version of the tool with ${pack.waits.join(', ')}`;
  return '; a private publisher comes with a pack: `book pack add <folder or Git address>`';
}
