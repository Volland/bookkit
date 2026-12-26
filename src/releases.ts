import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { readIf } from './project.js';
import type { Shop } from './config.js';

export interface Release {
  date: string;
  shop: Shop;
  edition: number;
  pages: number | null;
  /** True when every file with a stage was final. */
  complete: boolean;
  chapters: { path: string; stage: string; fingerprint: string }[];
  tool: string;
  typst: string | null;
  pandoc: string | null;
  [extra: string]: unknown;
}

const FILE = '.book/releases.jsonl';

export const releases = (root: string): Release[] =>
  (readIf(root, FILE) ?? '')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Release);

export const lastRelease = (root: string, shop: Shop): Release | undefined => releases(root).filter((r) => r.shop === shop).at(-1);

export function addRelease(root: string, release: Release): void {
  mkdirSync(join(root, '.book'), { recursive: true });
  appendFileSync(join(root, FILE), `${JSON.stringify(release)}\n`);
}
