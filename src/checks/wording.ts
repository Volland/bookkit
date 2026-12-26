// Habits that make prose read as machine-written, counted on prose only. Plain code, no model:
// the same text always gives the same result.
import { cleanChapter, stripInlineCode } from '../markdown.js';
import type { Merged } from '../profiles.js';

export interface ProseLine {
  n: number;
  text: string;
}

/** The lines a reader reads as running text: no code, markup, tables, headings or graph lines. */
export function proseLines(chapter: string): ProseLine[] {
  const out: ProseLine[] = [];
  for (const line of cleanChapter(chapter).lines) {
    if (line.code) continue;
    let s = line.text;
    if (/^\s*(#{1,6}\s|\||\{[^}]*\}\s*$|\*\s?\*\s?\*\s*$|---+\s*$|\[\^[^\]]+\]:|!\[|:::)/.test(s)) continue;
    s = stripInlineCode(s)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[\^[^\]]+\]|\[@[^\]]*\]/g, '')
      .replace(/^\s*(?:[ABDEITWXQ]>|>)\s?/, '')
      .replace(/\*\*|__|(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])/g, '');
    out.push({ n: line.n, text: s });
  }
  return out;
}

interface Pattern {
  re: RegExp;
}

// The regular expressions of the author's earlier script; \b here knows ASCII letters only.
// @tg: implements:: [[openspec:wording-gate#Same counting rules as the original script]]
const PATTERNS: Record<string, Pattern> = {
  chat_leftovers: {
    re: /\bcertainly!|\bin the text you provided\b|\bas an ai\b|\bi hope this helps\b|\bhere(?:'s| is) (?:a|the) (?:revised|rewritten)\b|\blet me know if\b|\bsure[,!] here\b/gi,
  },
  em_dashes: { re: /—/g },
  contrast_formulas: {
    re: /\b(?:is|are|was|were)\s+not\s+[^.;—\n]{1,50}?[;,—]\s*(?:it|they|but|that)\b|, not [a-z][a-z ]{0,25}[.;]|\bnot [a-z][a-z ]{0,25}, but\b|\b[Ii][Tt](?:'[Ss]| [Ii][Ss]) [Nn][Oo][Tt] [^.;\n]{1,60}[,;] [Ii][Tt](?:'[Ss]| [Ii][Ss])\b/g,
  },
  aphorisms: { re: /(?:^|(?<=[.!?] ))[A-Z][^.;!?\n]{8,70}; [^.;!?\n]{8,70}[.!?]/g },
  stock_phrases: {
    re: /\bit(?:'s| is) worth (?:noting|mentioning)\b|\blet(?:'s| us) dive\b|\bplays? (?:a )?(?:crucial|vital|pivotal|key) role\b|\bseamless(?:ly)?\b|\brobust\b|\bdelve\b|\btapestry\b|\bthis shows up as\b|\bthis illustrates something broader\b|\ba more subtle problem arises\b|\bthe deeper (?:issue|problem) is\b|\bthere is nothing exotic\b|\band that changes everything\b|\bin today's (?:fast-paced|rapidly)\b|\bgame[- ]chang/gi,
  },
  instant_answers: { re: /\?\s+(?:Because|The answer|The reason|Simple|Simply|Two reasons|Three reasons)\b/g },
  this_openers: { re: /(?:^|(?<=[.!?] ))This (?:is|means|shows|illustrates|reflects)\b/g },
  filler_links: {
    re: /\bthere is nothing (?:exotic|magic|mysterious) about\b|\bit goes without saying\b|\bneedless to say\b|\bat the end of the day\b/gi,
  },
  triplets: { re: /\b[\w'-]+, [\w'-]+(?: [\w'-]+)?,? and [\w'-]+/g },
};

/** Listed for the author to read; they never fail the check. */
const TO_READ: Record<string, Pattern> = {
  signposts: {
    re: /\bhere is (?:the|how|what|where)\b|\bworth noticing\b|\bit is time to\b|\bwhich brings us\b|\bnow the (?:payoff|complication|hard part|twist)\b|\bone word about\b|\bthe subsections? that follow\b|\bthis section (?:walks|shows|takes|turns)\b|\bthis chapter (?:lays|asks|takes|walks)\b|\bhold that\b|\bin a moment\b|\bmore on (?:this|that) (?:later|soon)\b|\bin \w+ moves\b|\bthe (?:next|following) question is\b|\blet(?:'s| us) (?:take|have) a (?:closer )?look\b|\bbefore we dive\b/gi,
  },
  recaps: {
    re: /\bchapter \d+ (?:argued|showed|handed|left|introduced|gave|promised|built|established)\b|\bdebts? from\b|\bas we saw\b|\brecall (?:that|from)\b|\byou now (?:know|have|understand)\b|\bso far\b|\bas (?:mentioned|discussed) (?:earlier|above)\b/gi,
  },
  verdict_lines: {
    re: /\bthat is the (?:difference|point|whole|real)\b|\bwhich is the (?:real |whole )?point\b|\bthe whole game\b|\bwrites itself\b|\bis a good sign\b|\bthe real point\b|\bthat is what (?:turns|makes)\b|\bthis is what (?:turns|makes)\b|\bthat is why\b[^.]{0,40}\bmatters\b|\bdoes not govern\b|\bcannot govern what\b/gi,
  },
};

type Structural = 'doubled_sentences' | 'repeated_openers' | 'question_runs' | 'mirrored_pairs' | 'short_paragraphs';
export const BLOCKERS = new Set(['chat_leftovers', 'doubled_sentences', 'banned_words']);

export interface Hit {
  line: number;
  text: string;
  /** The style file, for a banned word. */
  from?: string;
}

interface Paragraph {
  line: number;
  text: string;
}

function paragraphs(ls: ProseLine[]): Paragraph[] {
  const out: Paragraph[] = [];
  let buf: string[] = [];
  let start = 0;
  let last = 0;
  const flush = () => {
    if (buf.length) out.push({ line: start, text: buf.join(' ') });
    buf = [];
  };
  for (const { n, text } of ls) {
    const s = text.trim();
    // A gap in line numbers means code or markup stood between, which ends the paragraph.
    if (n !== last + 1) flush();
    last = n;
    if (!s) flush();
    else if (/^\s*(?:\*+|-|\d+\.|\.+)\s+/.test(text) || s.startsWith('|')) flush();
    else {
      if (!buf.length) start = n;
      buf.push(s);
    }
  }
  flush();
  return out;
}

const DOT = '\u2024';

export function sentences(text: string): string[] {
  return text
    .replace(/\b(?:e\.g|i\.e|vs|etc|cf|Fig|Eq|No)\./gi, (m) => m.replace(/\./g, DOT))
    .split(/(?<=[.!?])\s+(?=[A-Z"“(])/)
    .map((s) => s.replaceAll(DOT, '.').trim())
    .filter((s) => s.split(/\s+/).length >= 2);
}

const letters = (s: string): string[] => s.toLowerCase().match(/[a-z']+/g) ?? [];
const firstWords = (s: string): string => letters(s).slice(0, 2).join(' ');
const frame = (s: string): string => {
  const w = letters(s);
  return w.length ? `${w[0]}/${Math.floor(w.length / 3)}` : '';
};
const wordsOf = (s: string): number => s.split(/\s+/).filter(Boolean).length;

function structural(paras: Paragraph[]) {
  const hits: Record<Structural, Hit[]> = { doubled_sentences: [], repeated_openers: [], question_runs: [], mirrored_pairs: [], short_paragraphs: [] };
  const seen = new Set<string>();
  const sentenceLengths: number[] = [];
  const paragraphLengths: number[] = [];
  for (const { line, text } of paras) {
    const list = sentences(text);
    if (!list.length) continue;
    paragraphLengths.push(list.length);
    if (list.length === 1) hits.short_paragraphs.push({ line, text: list[0]!.slice(0, 90) });
    for (const s of list) {
      const n = wordsOf(s);
      sentenceLengths.push(n);
      const key = s.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ').trim();
      if (n >= 8) {
        if (seen.has(key)) hits.doubled_sentences.push({ line, text: s.slice(0, 90) });
        seen.add(key);
      }
    }
    let run = 1;
    let questions = 0;
    list.forEach((b, i) => {
      const a = list[i - 1];
      if (a !== undefined) {
        if (firstWords(a) && firstWords(a) === firstWords(b)) {
          if (++run === 3) hits.repeated_openers.push({ line, text: `${firstWords(a)} ...` });
        } else run = 1;
        if (wordsOf(a) <= 9 && wordsOf(b) <= 9 && frame(a) && frame(a) === frame(b)) {
          hits.mirrored_pairs.push({ line, text: `${a.slice(0, 40)} / ${b.slice(0, 40)}` });
        }
      }
      if (b.endsWith('?')) {
        if (++questions === 3) hits.question_runs.push({ line, text: b.slice(0, 90) });
      } else questions = 0;
    });
  }
  return { hits, sentenceLengths, paragraphLengths };
}

/** Coefficient of variation over the whole population. */
function cv(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return mean ? Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length) / mean : 0;
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A banned entry is a word, or a regular expression written as /.../. */
const bannedRe = (word: string): RegExp =>
  word.length > 2 && word.startsWith('/') && word.endsWith('/') ? new RegExp(word.slice(1, -1), 'gi') : new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, 'giu');

export interface Measure {
  name: string;
  count: number;
  /** Per 1,000 words; a chapter shorter than that counts as 1,000, so one hit cannot fail it. */
  rate: number;
  limit?: number;
  failed: boolean;
  hits: Hit[];
}

export interface Wording {
  words: number;
  ok: boolean;
  measures: Measure[];
  toRead: { name: string; hits: Hit[] }[];
  rhythm: { sentence_cv: number; paragraph_cv: number; paragraphs_of_3_to_5: number };
}

const find = (ls: ProseLine[], re: RegExp): Hit[] => ls.flatMap((l) => [...l.text.matchAll(re)].map((m) => ({ line: l.n, text: m[0].trim().slice(0, 90) })));

// @tg: implements:: [[openspec:wording-gate#Measured habits]]
// @tg: implements:: [[openspec:wording-gate#Blockers and densities]]
export function measure(chapter: string, style: Pick<Merged, 'limits' | 'banned' | 'allow'>): Wording {
  const ls = proseLines(chapter);
  const words = ls.reduce((n, l) => n + wordsOf(l.text), 0);
  const paras = paragraphs(ls);
  const shape = structural(paras);
  const all: Record<string, Hit[]> = {};
  for (const [name, p] of Object.entries(PATTERNS)) all[name] = find(ls, p.re);
  const allowed = new Set(style.allow.map((a) => a.toLowerCase()));
  all.banned_words = style.banned
    .filter((b) => !allowed.has(b.word.toLowerCase()))
    .flatMap((b) => find(ls, bannedRe(b.word)).map((h) => ({ ...h, from: b.file })));
  Object.assign(all, shape.hits);

  const measures = Object.entries(all).map(([name, hits]): Measure => {
    const rate = (hits.length * 1000) / Math.max(words, 1000);
    const limit = style.limits[name]?.value;
    const failed = BLOCKERS.has(name) ? hits.length > 0 : limit !== undefined && rate > limit;
    return { name, count: hits.length, rate: Math.round(rate * 100) / 100, limit, failed, hits };
  });
  return {
    words,
    ok: measures.every((m) => !m.failed),
    measures,
    toRead: Object.entries(TO_READ).map(([name, p]) => ({ name, hits: find(ls, p.re) })),
    rhythm: {
      sentence_cv: Math.round(cv(shape.sentenceLengths) * 100) / 100,
      paragraph_cv: Math.round(cv(shape.paragraphLengths) * 100) / 100,
      paragraphs_of_3_to_5: shape.paragraphLengths.length ? Math.round((shape.paragraphLengths.filter((n) => n >= 3 && n <= 5).length / shape.paragraphLengths.length) * 100) / 100 : 0,
    },
  };
}

export const failures = (w: Wording): string[] =>
  w.measures.filter((m) => m.failed).map((m) => (BLOCKERS.has(m.name) ? `${m.name}: ${m.count}` : `${m.name}: ${m.rate}/1k over ${m.limit}`));

/** A round is worse when a measure crosses its limit, or moves further over it. */
export function worse(before: Wording, after: Wording): string[] {
  return after.measures
    .filter((m) => {
      const b = before.measures.find((x) => x.name === m.name)!;
      return m.failed && (!b.failed || m.rate > b.rate || (BLOCKERS.has(m.name) && m.count > b.count));
    })
    .map((m) => `${m.name}: ${before.measures.find((x) => x.name === m.name)!.rate} -> ${m.rate}/1k`);
}
