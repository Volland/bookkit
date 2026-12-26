// Shop rules and royalty rates as dated data. None of them lives in code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_ROOT, type Io } from '../io.js';

export interface ShopRules {
  checked: string;
  kdp: {
    sources: Record<string, string>;
    kindle: {
      royalty_35: { min_by_mb: [number, number][]; max: number };
      royalty_70: { min: number; max: number; delivery_per_mb: number; below_print: number };
    };
    paperback: {
      royalty_low: number;
      royalty_high: number;
      high_from: number;
      max: number;
      large_over_in: [number, number];
      printing: Record<'bw' | 'color', { flat_to: number; flat: [number, number]; fixed: [number, number]; per_page: [number, number] }>;
    };
    pages: { min: number; max: number };
    image_dpi: number;
    file_mb: number;
    outside_margin_in: number;
    description_chars: number;
    keywords: number;
    categories: number;
    title_chars: number;
  };
  leanpub: { sources: Record<string, string>; royalty: number; fee_below: number; fee: number; min_price: number };
}

export const shopRules = (io: Io): ShopRules => JSON.parse(readFileSync(io.env.BOOKKIT_SHOP_RULES || join(PKG_ROOT, 'data', 'shop-rules.json'), 'utf8')) as ShopRules;

/** The date of the rules, with a warning once they are a year old. */
export function rulesNote(io: Io, rules: ShopRules): string[] {
  const age = (io.now().getTime() - Date.parse(rules.checked)) / 86_400_000;
  return [`Shop rules and royalty rates as read on ${rules.checked}.`, ...(age > 365 ? [`Warning: they are older than a year; check them on the shops' help pages before you rely on them.`] : [])];
}
