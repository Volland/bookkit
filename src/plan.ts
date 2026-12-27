// The plan of a book: its parts and chapters before they are written, in one note the author edits.
// This file reads it and compares it with the book; src/planning.ts changes things.
import { basename } from 'node:path';
import { eventsFor, matches } from './history.js';
import { edgeLine, EDGE_LINE, lines, noteTypes, parseNote, setFront } from './markdown.js';
import { bookFiles, isPart, MATTER_ROLES, read, readIf, STAGED_ROLES, walk, type BookFile } from './project.js';

export const PLAN = 'notes/outlines/book-plan.md';

export interface Planned {
  /** File name without its ending. */
  id: string;
  title: string;
  /** `part`, or the role of a chapter or other matter. */
  role: string;
  promise: string;
  buildsOn: string[];
  introduces: string[];
  words?: number;
  /** Why it stands here. */
  why: string;
  line: number;
}

export interface At {
  line: number;
  text: string;
}

export interface Plan {
  /** Parts and chapters in reading order. */
  files: Planned[];
  questions: At[];
  /** Lines the tool cannot read. */
  unknown: At[];
}

export const isPlannedPart = (p: Planned): boolean => p.role === 'part';
export const plannedChapters = (plan: Plan): Planned[] => plan.files.filter((p) => !isPlannedPart(p));
export const FILE_NAME = /^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u;

const list = (s: string): string[] => s.split(',').map((x) => x.trim()).filter(Boolean);
const chapterName = (s: string): string => s.replace(/^\[\[|\]\]$/g, '').replace(/^manuscript\//, '').replace(/\.md$/, '');
const oneLine = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();

// @tg: implements:: [[openspec:book-plan#Content of a plan]]
export function parsePlan(text: string): Plan {
  const plan: Plan = { files: [], questions: [], unknown: [] };
  const note = parseNote(text);
  let at: Planned | null = null;
  for (const l of lines(note.body, note.offset)) {
    const s = l.text.trim();
    if (l.code || !s || /^#\s/.test(s) || EDGE_LINE.test(s) || s.startsWith('%%')) continue;
    const bad = () => void plan.unknown.push({ line: l.n, text: s });
    const question = /\bTODO(?:\(author\))?:?\s*(.*)$/.exec(s);
    if (question) {
      plan.questions.push({ line: l.n, text: question[1]! });
      continue;
    }
    const heading = /^(#{2,6})\s+(.*)$/.exec(s);
    if (heading) {
      const name = /^([^\s:]+):\s*(.*)$/.exec(heading[2]!);
      if (heading[1]!.length > 3 || !name) {
        bad();
        continue;
      }
      at = { id: chapterName(name[1]!), title: name[2]!.trim(), role: heading[1] === '##' ? 'part' : 'chapter', promise: '', buildsOn: [], introduces: [], why: '', line: l.n };
      plan.files.push(at);
      continue;
    }
    const item = /^[-*+]\s+(.*)$/.exec(s);
    if (!item) {
      // Prose under a heading is the reason for the place; above the first one it is a remark.
      if (at) at.why = [at.why, s].filter(Boolean).join('\n');
      continue;
    }
    const field = /^([a-z][a-z ]*):\s*(.*)$/i.exec(item[1]!);
    const value = field?.[2]?.trim() ?? '';
    const key = field?.[1]?.toLowerCase();
    if (!at || isPlannedPart(at) || !key) bad();
    else if (key === 'promise') at.promise = value;
    else if (key === 'builds on') at.buildsOn = list(value).map(chapterName);
    else if (key === 'introduces') at.introduces = list(value);
    else if (key === 'role') at.role = value || at.role;
    else if (key === 'words' && /^\d*$/.test(value)) at.words = value ? Number(value) : undefined;
    else bad();
  }
  return plan;
}

export function renderPlan(plan: Plan, title: string): string {
  const files = plan.files.flatMap((p) => {
    const why = p.why ? ['', p.why] : [];
    if (isPlannedPart(p)) return ['', `## ${p.id}: ${oneLine(p.title)}`, ...why];
    return [
      '',
      `### ${p.id}: ${oneLine(p.title)}`,
      '',
      ...(p.role === 'chapter' ? [] : [`- role: ${p.role}`]),
      `- promise: ${oneLine(p.promise)}`,
      `- builds on: ${p.buildsOn.join(', ')}`.trimEnd(),
      `- introduces: ${p.introduces.map(oneLine).join(', ')}`.trimEnd(),
      ...(p.words ? [`- words: ${p.words}`] : []),
      ...why,
    ];
  });
  const questions = plan.questions.length ? ['', ...plan.questions.flatMap((q, i) => [...(i ? [''] : []), `TODO(author): ${oneLine(q.text)}`])] : [];
  return `${setFront('', { type: 'Outline', status: 'proposed' })}# Plan of ${title}\n\n${edgeLine('plans', 'manuscript/book')}\n${[...questions, ...files].join('\n')}\n`;
}

export const readPlan = (root: string): Plan | null => {
  const text = readIf(root, PLAN);
  return text === null ? null : parsePlan(text);
};

export interface PlanProblem {
  level: 'error' | 'warn';
  line?: number;
  message: string;
}

const isStaged = (f: BookFile): boolean => STAGED_ROLES.includes(f.role);

/** Chapters somebody worked on; a plan may not lose one. */
export const written = (root: string): BookFile[] => bookFiles(root).filter((f) => f.exists && isStaged(f) && f.stage !== '' && f.stage !== 'idea');

// @tg: implements:: [[openspec:book-plan#Plan problems]]
export function planProblems(root: string, plan: Plan): PlanProblem[] {
  const out: PlanProblem[] = [];
  const error = (message: string, line?: number) => out.push({ level: 'error', message, line });
  const warn = (message: string, line?: number) => out.push({ level: 'warn', message, line });
  const order = plan.files.map((p) => p.id);
  const introduced = new Map<string, string>();

  if (!plannedChapters(plan).length) error('the plan has no chapter');
  for (const u of plan.unknown) error(`cannot read \`${u.text}\``, u.line);
  for (const q of plan.questions) error(`open question: ${q.text}`, q.line);
  plan.files.forEach((p, i) => {
    if (!FILE_NAME.test(p.id)) error(`\`${p.id}\` is not a usable file name`, p.line);
    if (order.indexOf(p.id) !== i) error(`the file name ${p.id} is used twice`, p.line);
    if (!p.title) error(`${p.id} has no title`, p.line);
    if (isPlannedPart(p)) {
      const next = plan.files.findIndex((q, j) => j > i && isPlannedPart(q));
      const count = (next < 0 ? plan.files.length : next) - i - 1;
      if (count < 2) warn(`the part ${p.id} has ${count === 1 ? 'one chapter' : 'no chapter'}`, p.line);
      return;
    }
    if (p.role === 'part' || !MATTER_ROLES.includes(p.role)) error(`${p.id} has the unknown role ${p.role}`, p.line);
    if (STAGED_ROLES.includes(p.role) && !p.promise) error(`${p.id} has no promise`, p.line);
    for (const b of p.buildsOn) {
      const at = plan.files.findIndex((q) => q.id === b && !isPlannedPart(q));
      if (at < 0) error(`${p.id} builds on ${b}, which is not a chapter of the plan`, p.line);
      else if (at >= i) error(`${p.id} builds on ${b}, which ${at === i ? 'is the same chapter' : 'comes later'}`, p.line);
    }
    if (p.role === 'chapter' && !p.introduces.length) warn(`${p.id} introduces nothing`, p.line);
    for (const c of p.introduces) {
      const first = introduced.get(c.toLowerCase());
      if (first && first !== p.id) warn(`${p.id} introduces "${c}", which ${first} introduces already`, p.line);
      else introduced.set(c.toLowerCase(), p.id);
    }
  });
  for (const f of written(root)) if (!order.includes(f.id)) error(`the plan leaves out ${f.id}, which is in ${f.stage}`);
  return out;
}

export const planErrors = (root: string, plan: Plan): PlanProblem[] => planProblems(root, plan).filter((p) => p.level === 'error');

export function planApproval(root: string): 'current' | 'stale' | 'none' {
  const text = readIf(root, PLAN);
  const all = eventsFor(root, PLAN).filter((e) => e.action === 'approve');
  if (text === null || !all.length) return 'none';
  return matches(root, text, all.at(-1)!.fingerprint) ? 'current' : 'stale';
}

export const approvedPlan = (root: string): Plan | null => (planApproval(root) === 'current' ? readPlan(root) : null);

/** Planned parts and chapters the book does not have. */
export const missingFiles = (root: string, plan: Plan): Planned[] => {
  const have = new Set(bookFiles(root).filter((f) => f.exists).map((f) => f.id));
  return plan.files.filter((p) => !have.has(p.id));
};

export interface Difference {
  file: string;
  message: string;
}

/** Where the book differs from the plan. Nothing here is wrong, the author only has to know. */
export function differences(root: string, plan: Plan): Difference[] {
  const files = bookFiles(root).filter((f) => f.exists);
  const planned = new Map(plan.files.map((p) => [p.id, p]));
  const out: Difference[] = missingFiles(root, plan).map((p) => ({ file: PLAN, message: `${p.id} is planned and does not exist` }));
  for (const f of files) {
    const p = planned.get(f.id);
    if (!p) {
      if (isStaged(f) || isPart(f)) out.push({ file: f.path, message: `${f.id} is not planned` });
      continue;
    }
    if (p.title !== f.title) out.push({ file: f.path, message: `the title is "${f.title}", the plan says "${p.title}"` });
    const promise = oneLine(f.data.promise);
    if (!isPart(f) && p.promise && promise !== p.promise) out.push({ file: f.path, message: `the promise is "${promise}", the plan says "${p.promise}"` });
  }
  const now = files.map((f) => f.id).filter((id) => planned.has(id));
  const want = plan.files.map((p) => p.id).filter((id) => now.includes(id));
  if (now.join() !== want.join()) {
    const stay = longestInOrder(now.map((id) => want.indexOf(id))).map((i) => want[i]!);
    out.push({ file: 'manuscript/Book.txt', message: `the order differs from the plan: ${now.filter((id) => !stay.includes(id)).join(', ')}` });
  }
  return out;
}

/** The longest run of rising numbers; what is not in it was moved. */
export function longestInOrder(numbers: number[]): number[] {
  const best: number[][] = [];
  numbers.forEach((n, i) => {
    const before = best.filter((b) => b.at(-1)! < n).sort((a, b) => b.length - a.length)[0] ?? [];
    best[i] = [...before, n];
  });
  return best.sort((a, b) => b.length - a.length)[0] ?? [];
}

/** What a new plan changes, in words. */
export function planChanges(from: Plan, to: Plan): string[] {
  const ids = (p: Plan) => p.files.map((f) => f.id);
  const partOf = (p: Plan, id: string) => p.files.slice(0, ids(p).indexOf(id)).filter(isPlannedPart).at(-1)?.id;
  const find = (p: Plan, id: string) => p.files.find((f) => f.id === id)!;
  const both = ids(to).filter((id) => ids(from).includes(id));
  const stay = longestInOrder(both.map((id) => ids(from).indexOf(id))).map((i) => ids(from)[i]!);
  const moved = both.filter((id) => !stay.includes(id) || (!isPlannedPart(find(to, id)) && partOf(from, id) !== partOf(to, id)));
  const told = (p: Planned) => JSON.stringify([p.title, p.role, p.promise, p.buildsOn, p.introduces]);
  const rows: [string, string[]][] = [
    ['added', ids(to).filter((id) => !ids(from).includes(id))],
    ['removed', ids(from).filter((id) => !ids(to).includes(id))],
    ['moved', moved],
    ['changed', both.filter((id) => told(find(from, id)) !== told(find(to, id)))],
  ];
  return rows.filter(([, x]) => x.length).map(([what, x]) => `${what}: ${x.join(', ')}`);
}

/** Titles and promises in reading order, for a role that has no approved plan to read. */
export const chapterList = (root: string): string =>
  bookFiles(root)
    .filter((f) => f.exists)
    .map((f) => (isPart(f) ? `\n## ${f.title}\n` : `- ${f.id}: ${f.title} (${f.role}, ${f.stage}). ${f.data.promise ? `Promise: ${oneLine(f.data.promise)}` : 'No promise yet.'}`))
    .join('\n')
    .trim();

/** Idea notes by the words they are known by, so a planned concept can become a link. */
export function ideaNotes(root: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const path of walk(root, 'notes', '.md')) {
    const note = parseNote(read(root, path));
    if (!noteTypes(note.data).includes('Idea')) continue;
    const target = path.replace(/\.md$/, '');
    const title = /^#\s+(.*)$/m.exec(note.body)?.[1]?.trim();
    for (const name of [basename(target), basename(target).replace(/-/g, ' '), title ?? '']) if (name) out.set(name.toLowerCase(), target);
  }
  return out;
}
