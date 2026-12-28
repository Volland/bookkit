// What a shop needs, in one table that the gate, the cover check and the program list read.
import type { Target } from './build/index.js';
import type { Config } from './config.js';

export interface Need {
  target: Target;
  /** The cover this format needs. */
  cover?: 'wrap' | 'kindle' | 'leanpub';
}

export function formatsFor(config: Pick<Config, 'shops' | 'kdp'>): Need[] {
  const out: Need[] = [];
  if (config.shops.includes('leanpub')) out.push({ target: 'leanpub', cover: 'leanpub' });
  if (config.shops.includes('kdp')) out.push(...editionFormats(config));
  return out;
}

// @tg: implements:: [[openspec:stage-gates#Gates follow the editions]]
function editionFormats(config: Pick<Config, 'kdp'>): Need[] {
  const out: Need[] = [];
  if (config.kdp.editions.includes('paperback')) out.push({ target: 'print', cover: 'wrap' });
  if (config.kdp.editions.includes('kindle')) out.push({ target: 'epub', cover: 'kindle' });
  return out;
}
