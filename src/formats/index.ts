// Which format the chapters of a book are in: the one its publisher names.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONFIG_FILE, parseConfig } from '../config.js';
import { flowOf } from '../flows/index.js';
import type { Format } from './format.js';
import { markua } from './markua.js';

export type { Format } from './format.js';

export const FORMATS: Record<string, Format> = { markua };

export const formatOf = (config: { type?: string; publisher?: string }): Format => FORMATS[flowOf(config).publisher.format] ?? markua;

const seen = new Map<string, { text: string; format: Format }>();

/** For code that has the book and not its config. The config is parsed again only when it changed. */
export function formatIn(root: string): Format {
  const file = join(root, CONFIG_FILE);
  if (!existsSync(file)) return markua;
  const text = readFileSync(file, 'utf8');
  const known = seen.get(root);
  if (known?.text === text) return known.format;
  const format = formatOf(parseConfig(text).config);
  seen.set(root, { text, format });
  return format;
}
