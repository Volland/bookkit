// What a finding is, where its quote stands in the chapter, and how to recognize it again.
import { sha } from '../markdown.js';
import type { Finding } from '../reviews.js';

export const KINDS = ['structure', 'clarity', 'accuracy', 'code', 'missing', 'style', 'wording', 'consistency', 'citation', 'query', 'typo', 'permission'] as const;
export type Kind = (typeof KINDS)[number];
export const SEVERITIES = ['blocker', 'major', 'minor', 'nit'] as const;

export type Group = 'mechanical' | 'wording' | 'structure' | 'factual';

const GROUPS: Record<Kind, Group> = {
  typo: 'mechanical',
  style: 'wording', wording: 'wording', clarity: 'wording', consistency: 'wording',
  structure: 'structure', missing: 'structure',
  accuracy: 'factual', code: 'factual', citation: 'factual', query: 'factual', permission: 'factual',
};

export const groupOf = (kind: string): Group => GROUPS[kind as Kind] ?? 'factual';

/** Typography that editors and models change on their own, so a quote still matches. */
const plainChar = (c: string): string => (c === '“' || c === '”' ? '"' : c === '‘' || c === '’' ? "'" : c);

/** The text without emphasis marks and with single spaces, and where each character came from. */
function flatten(text: string): { flat: string; at: number[] } {
  let flat = '';
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = plainChar(text[i]!);
    if (c === '*' || c === '`' || (c === '_' && !(/\w/.test(text[i - 1] ?? '') && /\w/.test(text[i + 1] ?? '')))) continue;
    if (/\s/.test(c)) {
      if (flat.endsWith(' ')) continue;
      c = ' ';
    }
    flat += c;
    at.push(i);
  }
  return { flat, at };
}

export interface Span {
  start: number;
  end: number;
  line: number;
  /** How often the quote stands in the searched region. */
  times: number;
}

/**
 * Where a quote stands in the text, ignoring markup and line breaks. A `context` sentence narrows
 * the search, so a single marked word is found in the right place.
 */
export function locate(text: string, quote: string, context?: string): Span | null {
  const { flat, at } = flatten(text);
  const want = flatten(quote).flat.trim();
  if (!want) return null;
  let from = 0;
  let to = flat.length;
  if (context) {
    const c = flatten(context).flat.trim();
    const i = c ? flat.indexOf(c) : -1;
    if (i >= 0 && c.includes(want)) [from, to] = [i, i + c.length];
  }
  const region = flat.slice(from, to);
  const first = region.indexOf(want);
  if (first < 0) return null;
  let times = 0;
  for (let i = first; i >= 0; i = region.indexOf(want, i + 1)) times++;
  const start = at[from + first]!;
  const end = at[from + first + want.length - 1]! + 1;
  return { start, end, line: text.slice(0, start).split('\n').length, times };
}

export const normalQuote = (quote: string): string => flatten(quote).flat.trim().toLowerCase();

/** Stable across reviews until the passage itself changes. */
export const identity = (role: string, kind: string, quote: string): string => `f-${sha(`${role}\0${kind}\0${normalQuote(quote)}`).slice(0, 10)}`;

/** Findings of several roles about the same place, so triage can show them together. */
export function groupByPlace<T extends { finding: Finding }>(list: T[]): T[][] {
  const groups: T[][] = [];
  for (const item of list) {
    const q = normalQuote(item.finding.quote);
    const found = q && groups.find((g) => g.some((o) => { const p = normalQuote(o.finding.quote); return p && (p.includes(q) || q.includes(p)); }));
    if (found) found.push(item);
    else groups.push([item]);
  }
  return groups;
}
