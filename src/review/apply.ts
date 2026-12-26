// The only way findings change the manuscript: exact replacement, one reversible step each.
import type { Config } from '../config.js';
import { fingerprint, history, record, snapshot, type Event } from '../history.js';
import { BookError, type Io } from '../io.js';
import { formatIn, formatOf } from '../formats/index.js';
import { read, requireFile, write, type BookFile } from '../project.js';
import { addBridge } from '../reviews.js';
import { runStage, requireAgent } from '../agents/runner.js';
import { withLock } from '../lock.js';
import { newBudget, type Budget } from '../spend.js';
import { groupOf, locate } from './findings.js';
import { chapterFindings, chapterText, decide, findItem, raiseOrigin, type Item } from './store.js';

const CONTEXT = 40;

/** Apply and undo steps of one chapter, oldest first. */
export const changes = (root: string, path: string): Event[] => history(root).filter((e) => e.target === path && (e.action === 'apply' || e.action === 'undo'));

/** True when the text went from the first fingerprint to the second by `apply` and `undo` only. */
export function reaches(root: string, path: string, from: string, to: string): boolean {
  const steps = changes(root, path);
  const seen = new Set([from]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of steps) {
      if (seen.has(String(e.before)) && !seen.has(String(e.fingerprint))) {
        seen.add(String(e.fingerprint));
        grew = true;
      }
    }
  }
  return seen.has(to);
}

// @tg: implements:: [[openspec:stage-gates#Applied changes keep a review current]]
addBridge((root, path, text, fp) => fp !== '' && reaches(root, path, fp, fingerprint(root, text, fp.split(':')[0])));

export interface Edit {
  finding: string;
  old: string;
  new: string;
}

interface Placed {
  start: number;
  end: number;
  text: string;
}

/**
 * Where an editor's change goes. Only the words that differ are replaced, so markup around the
 * unchanged words stays.
 */
function placeChange(text: string, quote: string, change: string, context?: string): Placed | null {
  const span = locate(text, quote, context);
  if (!span || span.times > 1) return null;
  const words = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];
  const a = words(quote);
  const b = words(change);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const from = a.slice(head, a.length - tail).join('');
  const into = b.slice(head, b.length - tail).join('');
  // Words added after the quote go there; the quote itself is not rewritten.
  if (!from.trim() && head === a.length) return { start: span.end, end: span.end, text: into };
  if (from.trim()) {
    // Leading and trailing space stays as the manuscript has it.
    const found = locate(text.slice(span.start, span.end), from.trim());
    if (found) {
      let start = span.start + found.start;
      const end = span.start + found.end;
      // A removed word takes one of its two spaces with it.
      if (!into.trim() && /[ \t]/.test(text[start - 1] ?? '') && /^[\s.,;:!?)]|^$/.test(text.slice(end, end + 1))) start--;
      return { start, end, text: into.trim() };
    }
  }
  return { start: span.start, end: span.end, text: change };
}

/** The code in a text: fenced blocks and inline spans. */
const code = (text: string): string => (text.match(/(`{3,}|~{3,})[\s\S]*?\1|`[^`\n]*`/g) ?? []).join('\n');

/** A removed sentence takes the spaces around it that would be left over. */
function tidy(text: string, at: Placed): Placed {
  if (at.text.trim()) return at;
  let { start, end } = at;
  const lineStart = start === 0 || text[start - 1] === '\n';
  if (lineStart) while (/[ \t]/.test(text[end] ?? '')) end++;
  else if (end >= text.length || /[\s]/.test(text[end]!)) while (/[ \t]/.test(text[start - 1] ?? '')) start--;
  return { start, end, text: '' };
}

/** Replace a range and record it with enough context to find it again. */
function step(root: string, io: Io, file: string, item: Item, at: Placed): void {
  const before = read(root, file);
  const after = formatIn(root).replace(before, at);
  const event = {
    action: 'apply',
    target: file,
    finding: item.finding.finding,
    review: item.review.id,
    kind: item.finding.kind,
    role: item.review.role,
    old: before.slice(at.start, at.end),
    new: at.text,
    prefix: before.slice(Math.max(0, at.start - CONTEXT), at.start),
    suffix: before.slice(at.end, at.end + CONTEXT),
    before: snapshot(root, before),
  };
  write(root, file, after);
  record(root, io, { ...event, fingerprint: snapshot(root, after) });
  decide(root, file, item, { status: 'done' });
}

export interface Applied {
  applied: string[];
  /** Findings that could not be applied, with why. */
  skipped: { id: string; why: string }[];
  /** Open findings that wait for a decision of the author. */
  waiting: number;
  /** Accepted findings the author has to carry out. */
  tasks: number;
}

const settledStatus = (s: string): boolean => s === 'done' || s === 'rejected';

/** Which findings `book apply` may make now. */
// @tg: implements:: [[openspec:editorial-review#Edit authority]]
export function selectForApply(root: string, path: string, auto: boolean): { take: Item[]; waiting: number; tasks: number } {
  const open = chapterFindings(root, path).filter((i) => !settledStatus(i.finding.status));
  const take: Item[] = [];
  let waiting = 0;
  let tasks = 0;
  for (const i of open) {
    const group = groupOf(i.finding.kind);
    const { status } = i.finding;
    if (group === 'mechanical' && (status === 'open' || status === 'accepted')) take.push(i);
    else if (group === 'wording' && (status === 'accepted' || (status === 'open' && auto && i.review.agent))) take.push(i);
    else if (status === 'accepted') tasks++;
    else waiting++;
  }
  return { take, waiting, tasks };
}

const REWRITE_SCHEMA = {
  type: 'object',
  required: ['edits'],
  properties: {
    edits: {
      type: 'array',
      items: { type: 'object', required: ['finding'], properties: { finding: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' }, question: { type: 'string' } } },
    },
  },
};

// @tg: implements:: [[openspec:editorial-review#Reviewer and rewriter are separate]]
function rewrite(root: string, io: Io, config: Config, budget: Budget, file: BookFile, items: Item[]): (Edit & { question?: string })[] {
  const list = items.map((i) => ({ finding: i.finding.finding, kind: i.finding.kind, quote: i.finding.quote, problem: i.finding.note, author_says: i.finding.response || undefined, proposal: i.extra.change }));
  const text = formatOf(config).text(file.text);
  return runStage<{ edits: (Edit & { question?: string })[] }>(root, io, config, budget, {
    role: 'rewriter',
    task: 'Fix each finding with the smallest change.',
    inputs: [
      { name: `${file.id}.md`, text },
      { name: 'findings.json', text: JSON.stringify(list, null, 2) },
    ],
    schema: REWRITE_SCHEMA,
    chapters: [{ path: file.path, fingerprint: fingerprint(root, file.text) }],
  }).data.edits;
}

// @tg: implements:: [[openspec:external-review#Accepted marks go through apply]]
export function applyFindings(root: string, io: Io, ref: string, o: { auto?: boolean; config: Config; budget?: Budget }): Applied {
  const file = requireFile(root, ref);
  const chosen = selectForApply(root, file.path, o.auto === true);
  const out: Applied = { applied: [], skipped: [], waiting: chosen.waiting, tasks: chosen.tasks };
  const forRewriter: Item[] = [];

  withLock(root, io, 'book apply', () => {
    for (const item of chosen.take) {
      const { change, seen, place } = item.extra;
      if (change === undefined) {
        forRewriter.push(item);
        continue;
      }
      const at = place === 'unplaced' ? null : placeChange(chapterText(root, file.path), item.finding.quote, change, seen);
      if (!at) {
        out.skipped.push({ id: item.finding.finding, why: 'its place is not clear; set it with `book triage --place`' });
        continue;
      }
      step(root, io, file.path, item, at);
      // A person's own words leave the record of who wrote the text as it is.
      if (item.review.agent) raiseOrigin(root, file.path, 'ai-assisted');
      out.applied.push(item.finding.finding);
    }
  });

  if (forRewriter.length) {
    try {
      requireAgent(io, o.config, 'rewriter');
    } catch (e) {
      for (const i of forRewriter) out.skipped.push({ id: i.finding.finding, why: (e as Error).message });
      return out;
    }
    const edits = rewrite(root, io, o.config, o.budget ?? newBudget(), requireFile(root, ref), forRewriter);
    withLock(root, io, 'book apply', () => {
      for (const item of forRewriter) {
        const id = item.finding.finding;
        const edit = edits.find((e) => e.finding === id);
        if (!edit?.old || edit.new === undefined) {
          out.skipped.push({ id, why: edit?.question ? `question for you: ${edit.question}` : 'no change was proposed' });
          continue;
        }
        const text = chapterText(root, file.path);
        const first = text.indexOf(edit.old);
        const span = first < 0 ? locate(text, edit.old) : null;
        const times = first < 0 ? (span?.times ?? 0) : text.indexOf(edit.old, first + 1) < 0 ? 1 : 2;
        if (times !== 1) {
          out.skipped.push({ id, why: times ? 'the old text occurs more than once' : 'the old text is not in the chapter' });
          continue;
        }
        const at = tidy(text, first >= 0 ? { start: first, end: first + edit.old.length, text: edit.new } : { start: span!.start, end: span!.end, text: edit.new });
        // Code is a matter of fact: nothing changes it that the author did not accept.
        if (item.finding.status === 'open' && code(text) !== code(formatIn(root).replace(text, at))) {
          out.skipped.push({ id, why: 'the change touches code, so it waits for your triage' });
          continue;
        }
        step(root, io, file.path, item, at);
        raiseOrigin(root, file.path, 'ai-assisted');
        out.applied.push(id);
      }
    });
  }
  return out;
}

/** Reverse one applied change and reopen its finding. */
export function undo(root: string, io: Io, ref: string, id: string): void {
  const file = requireFile(root, ref);
  withLock(root, io, 'book undo', () => {
    const steps = changes(root, file.path).filter((e) => e.finding === id);
    const last = steps.at(-1);
    if (!last || last.action === 'undo') throw new BookError(`no applied change of ${id} in ${file.id}`, 1);
    const [prefix, old, neu, suffix] = [last.prefix, last.old, last.new, last.suffix].map(String) as [string, string, string, string];
    const text = read(root, file.path);
    let at = text.indexOf(prefix + neu + suffix);
    if (at >= 0 && text.indexOf(prefix + neu + suffix, at + 1) < 0) at += prefix.length;
    else {
      at = neu ? text.indexOf(neu) : -1;
      if (at < 0 || text.indexOf(neu, at + 1) >= 0) throw new BookError(`the passage of ${id} changed since it was applied; restore it by hand`, 1);
    }
    const after = formatIn(root).replace(text, { start: at, end: at + neu.length, text: old });
    const before = snapshot(root, text);
    write(root, file.path, after);
    record(root, io, { action: 'undo', target: file.path, finding: id, review: last.review, kind: last.kind, role: last.role, before, fingerprint: snapshot(root, after) });
    const item = findItem(root, file.path, id);
    if (item) decide(root, file.path, item, { status: 'open' });
  });
}
