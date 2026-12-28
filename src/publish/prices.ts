// The price plan: a price for each step, the author's income per sale and Amazon's price rules.
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildRecords, currentPages, outputName, OUT, trimSize } from '../build/index.js';
import type { Config } from '../config.js';
import type { Io } from '../io.js';
import { rulesNote, shopRules, type ShopRules } from './rules.js';

const usd = (n: number): string => `$${n.toFixed(2)}`;
const cents = (n: number): number => Math.floor(n * 100 + 1e-6) / 100;

export const leanpubIncome = (r: ShopRules, price: number): number => Math.max(0, price * r.leanpub.royalty - (price > 0 && price < r.leanpub.fee_below ? r.leanpub.fee : 0));

export function kindleIncome(r: ShopRules, price: number, royalty: '35' | '70', mb: number): number {
  return royalty === '35' ? price * 0.35 : Math.max(0, (price - mb * r.kdp.kindle.royalty_70.delivery_per_mb) * 0.7);
}

export function printingCost(r: ShopRules, config: Config, pages: number): number {
  const p = r.kdp.paperback.printing[config.layout.interior];
  const [w, h] = trimSize(config.layout.trim);
  const large = w > r.kdp.paperback.large_over_in[0] || h > r.kdp.paperback.large_over_in[1] ? 1 : 0;
  return pages <= p.flat_to ? p.flat[large] : p.fixed[large] + pages * p.per_page[large];
}

export const paperbackRate = (r: ShopRules, price: number): number => (price >= r.kdp.paperback.high_from ? r.kdp.paperback.royalty_high : r.kdp.paperback.royalty_low);

export interface Plan {
  text: string;
  errors: string[];
  warnings: string[];
}

/** The size of the Kindle file in MB, which Amazon charges for delivery and prices by. */
function ebookMb(root: string, config: Config): number {
  const file = join(root, OUT, outputName(config, 'epub'));
  return existsSync(file) ? statSync(file).size / 1_000_000 : 1;
}

// @tg: implements:: [[openspec:leanpub-kit#Price plan]]
export function pricePlan(root: string, io: Io, config: Config, progress: number): Plan {
  const r = shopRules(io);
  const p = config.prices;
  const errors: string[] = [];
  const warnings: string[] = [...rulesNote(io, r).slice(1)];
  const out = ['# Price plan', '', ...rulesNote(io, r), ''];
  const kdp = config.shops.includes('kdp');
  const paper = kdp && config.kdp.editions.includes('paperback');
  const kindle = kdp && config.kdp.editions.includes('kindle');
  const mb = ebookMb(root, config);

  if (config.shops.includes('leanpub')) {
    const steps: [string, number, string][] = [
      ...(config.early_access
        ? ([
            ['early access, 40% written', 0.5, 'readers take the risk of an unfinished book'],
            ['early access, 70% written', 0.75, 'most of the value is there'],
          ] as [string, number, string][])
        : []),
      ['complete, 100%', 1, 'the whole book'],
    ];
    out.push(`## Leanpub (the book is ${progress}% final)`, '', '| step | minimum | you get | suggested | you get | why |', '|---|---|---|---|---|---|');
    for (const [name, share, why] of steps) {
      const step = (full: number) => (share === 1 ? full : Math.max(r.leanpub.min_price, Math.round(full * share) - 0.01));
      const [min, suggested] = [step(p.minimum), step(p.suggested)];
      out.push(`| ${name} | ${usd(min)} | ${usd(leanpubIncome(r, min))} | ${usd(suggested)} | ${usd(leanpubIncome(r, suggested))} | ${why} |`);
    }
    if (p.minimum < r.leanpub.min_price && p.minimum > 0) errors.push(`Leanpub's lowest paid price is ${usd(r.leanpub.min_price)}`);
    out.push('', 'Ideas: a coupon at each step for readers of your own channels (it rewards early readers); a bundle with a related book of yours (it raises the sale without lowering this price).', '');
  }

  if (kindle) {
    const k = r.kdp.kindle;
    let min: number;
    let max: number;
    if (p.royalty === '70') {
      ({ min, max } = k.royalty_70);
      if (paper) {
        const limit = cents(p.paperback * (1 - k.royalty_70.below_print));
        max = Math.min(max, limit);
        if (p.kindle > limit) errors.push(`with the 70% royalty the Kindle price must be at least ${k.royalty_70.below_print * 100}% below the print price of ${usd(p.paperback)}; the highest allowed is ${usd(max)}`);
      }
      if (p.kindle > k.royalty_70.max) errors.push(`the 70% royalty ends at ${usd(k.royalty_70.max)}; the highest Kindle price allowed is ${usd(max)}`);
    } else {
      min = [...k.royalty_35.min_by_mb].reverse().find(([from]) => mb >= from)![1];
      max = k.royalty_35.max;
      if (p.kindle > max) errors.push(`the highest Kindle price is ${usd(max)}`);
    }
    if (p.kindle < min) errors.push(`the lowest Kindle price for the ${p.royalty}% royalty is ${usd(min)}`);
    out.push('## Kindle', '', `${usd(p.kindle)} with the ${p.royalty}% royalty: you get ${usd(kindleIncome(r, p.kindle, p.royalty, mb))} per sale (file of ${mb.toFixed(1)} MB).`, `Why: allowed from ${usd(min)} to ${usd(max)}.`, '');
    if (config.shops.includes('leanpub') && p.minimum < p.kindle) {
      warnings.push(`the Leanpub minimum ${usd(p.minimum)} is below the Kindle price ${usd(p.kindle)}; Amazon may match it, and you would get ${usd(kindleIncome(r, p.minimum, p.royalty, mb))} per sale`);
    }
  }

  if (paper) {
    const pages = buildRecords(root).print?.pages;
    if (pages && currentPages(root) === null) warnings.push(`the book changed since the print interior of ${pages} pages was built, so the printing cost may differ; run \`book build print\``);
    out.push('## Paperback', '');
    if (p.paperback > r.kdp.paperback.max) errors.push(`the highest paperback price is ${usd(r.kdp.paperback.max)}`);
    if (!pages) out.push(`${usd(p.paperback)}. Build the print interior to see the printing cost and your income.`, '');
    else {
      const cost = printingCost(r, config, pages);
      const rate = paperbackRate(r, p.paperback);
      const income = p.paperback * rate - cost;
      if (income < 0) errors.push(`a paperback at ${usd(p.paperback)} does not cover its printing cost; the lowest price is about ${usd(Math.ceil((cost / r.kdp.paperback.royalty_low) * 100) / 100)}`);
      out.push(`${usd(p.paperback)}: ${rate * 100}% royalty, ${pages} pages cost ${usd(cost)} to print, you get ${usd(Math.max(0, income))} per sale.`, `Why: ${p.paperback >= r.kdp.paperback.high_from ? 'at or above' : 'below'} ${usd(r.kdp.paperback.high_from)}, where the higher royalty starts.`, '');
    }
  }

  if (errors.length) out.push('## Not allowed', '', ...errors.map((e) => `- ${e}`), '');
  if (warnings.length) out.push('## Warnings', '', ...warnings.map((w) => `- ${w}`), '');
  return { text: `${out.join('\n').trimEnd()}\n`, errors, warnings };
}
