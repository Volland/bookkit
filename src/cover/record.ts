// How each cover was made and for which interior, kept with the book.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Config } from '../config.js';
import { readIf, write } from '../project.js';
import type { Format } from './layout.js';

export const RECORD = 'cover/record.json';

export interface Made {
  service: string;
  model: string;
  prompt: string;
  date: string;
}

export interface Entry {
  file: string;
  sha: string;
  made: 'tool' | 'imported';
  date: string;
  concept?: string;
  /** Present when an AI model made the art. */
  ai?: Made;
  /** The author said that no AI tool made this imported cover. */
  noAi?: boolean;
  pages?: number;
  paper?: string;
  interior?: string;
  problems: string[];
}

export type Records = Partial<Record<Format, Entry>>;

export const records = (root: string): Records => JSON.parse(readIf(root, RECORD) ?? '{}') as Records;
export const fileSha = (root: string, rel: string): string | null => (existsSync(join(root, rel)) ? createHash('sha256').update(readFileSync(join(root, rel))).digest('hex').slice(0, 16) : null);

/** The cover the book uses: the one on record, which was checked, else the one the config names. */
// @tg: implements:: [[openspec:covers#Formats]]
export const coverFile = (root: string, config: Pick<Config, 'layout'>, format: Format): string => records(root)[format]?.file ?? config.layout.cover;

export function saveRecord(root: string, format: Format, entry: Entry): void {
  const all = records(root);
  all[format] = entry;
  write(root, RECORD, `${JSON.stringify(all, null, 2)}\n`);
}
