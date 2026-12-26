// Cover sizes from KDP's rules, which are kept in a dated data file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_ROOT } from '../io.js';

export interface Rules {
  bleed_in: number;
  inches_per_page: { white: number; cream: number; color: number };
  spine_text_min_pages: number;
  spine_text_margin_in: number;
  safe_in: number;
  barcode_in: { width: number; height: number };
  kindle_px: [number, number];
  leanpub_px: [number, number];
}

export const rules = (): Rules => JSON.parse(readFileSync(join(PKG_ROOT, 'data', 'kdp-cover.json'), 'utf8')) as Rules;

// @tg: implements:: [[openspec:covers#Formats]]
export function spineWidth(pages: number, paper: 'white' | 'cream', interior: 'bw' | 'color'): number {
  const per = rules().inches_per_page;
  return pages * (interior === 'color' ? per.color : per[paper]);
}

export function wrapSize(trim: [number, number], spine: number): { width: number; height: number } {
  const { bleed_in: bleed } = rules();
  return { width: 2 * bleed + 2 * trim[0] + spine, height: 2 * bleed + trim[1] };
}

export const spineHasText = (pages: number): boolean => pages >= rules().spine_text_min_pages;
