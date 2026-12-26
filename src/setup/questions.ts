// The setup questions as data: the wizard, the options of `book new` and `book setup` all read this list.
import { join } from 'node:path';
import type { Config, ReviewKind } from '../config.js';
import { bookFiles, walk } from '../project.js';
import { hasPrintBuild } from '../build/index.js';
import { PKG_ROOT, type Io } from '../io.js';
import { listProfiles } from '../profiles.js';

export interface Workflow {
  description: string;
  reviews: Record<ReviewKind, 'person' | 'agent'>;
  programs: string[];
  /** Capabilities of the tool the workflow needs, such as agent stages. */
  needs?: string[];
}

/** What this version of the tool can run. */
export const CAPABILITIES = new Set<string>();

export const offeredWorkflows = (): string[] => Object.keys(WORKFLOWS).filter((n) => (WORKFLOWS[n]!.needs ?? []).every((c) => CAPABILITIES.has(c)));

/** Only workflows the installed version can run are listed here; none removes a review. */
// @tg: implements:: [[openspec:book-setup#Workflow choice]]
export const WORKFLOWS: Record<string, Workflow> = {
  manual: { description: 'people do every review', reviews: { technical: 'person', beta: 'person', editorial: 'person' }, programs: [] },
};

export type Answers = Record<string, unknown>;

export interface Question {
  key: string;
  group: string;
  text: string;
  help: string;
  /** The option of `book new` and `book setup` that answers it. */
  option: string;
  /** Config path the answer writes. */
  path: string;
  kind: 'text' | 'choice' | 'list' | 'bool';
  choices?: (io: Io, answers: Answers) => string[];
  def?: (answers: Answers) => unknown;
  /** The release that added the question. */
  release: string;
  programs?: string[];
  /** False when the question does not apply to these answers. */
  applies?: (answers: Answers) => boolean;
}

const shipped = (dir: string): string[] => walk(join(PKG_ROOT, dir), '.', '.md').map((f) => f.replace(/^.*\//, '').replace(/\.md$/, ''));
const hasShop = (a: Answers, shop: string): boolean => ((a.shops as string[] | undefined) ?? ['leanpub', 'kdp']).includes(shop);

export const QUESTIONS: Question[] = [
  { key: 'title', group: 'start', text: 'Title of the book', help: 'You can change it later.', option: 'title', path: 'title', kind: 'text', release: '0.1.0' },
  { key: 'profile', group: 'start', text: 'Author profile', help: 'Your name, bio and links, shared by your books.', option: 'profile', path: 'author', kind: 'choice', choices: (io) => listProfiles(io), release: '0.1.0' },
  { key: 'reader', group: 'start', text: 'Main reader', help: 'Who the book is for; chapters are written and reviewed for them.', option: 'audience', path: 'audiences', kind: 'choice', choices: () => shipped('audiences'), def: () => 'software-engineers', release: '0.1.0' },
  { key: 'styles', group: 'start', text: 'Style guides', help: 'Rules and limits for the prose, later ones override earlier ones.', option: 'styles', path: 'styles', kind: 'list', choices: () => shipped('styles'), def: () => ['technical'], release: '0.1.0' },
  { key: 'shops', group: 'start', text: 'Shops', help: 'leanpub sells early access; kdp sells Kindle and paperback.', option: 'shops', path: 'shops', kind: 'list', choices: () => ['leanpub', 'kdp'], def: () => ['leanpub', 'kdp'], release: '0.1.0' },
  { key: 'early_access', group: 'start', text: 'Early access', help: 'Sell the book while you write it (needs Leanpub).', option: 'early-access', path: 'early_access', kind: 'bool', def: (a) => hasShop(a, 'leanpub'), release: '0.1.0' },
  { key: 'workflow', group: 'start', text: 'Workflow', help: 'Who does the technical, beta and editorial review.', option: 'workflow', path: 'workflow', kind: 'choice', choices: () => offeredWorkflows(), def: () => 'manual', release: '0.1.0' },
  { key: 'promise', group: 'start', text: 'Promise of the book (optional)', help: 'What the reader can do after the book, in one sentence.', option: 'promise', path: 'promise', kind: 'text', def: () => '', release: '0.1.0' },
  { key: 'technical_reviewer', group: 'reviewers', text: 'Technical reviewer', help: 'Who checks that the content is right; it may be you.', option: 'technical-reviewer', path: 'reviewers.technical', kind: 'text', def: () => '', release: '0.1.0' },
  { key: 'beta_reviewer', group: 'reviewers', text: 'Beta reader', help: 'Somebody else who reads as the main reader.', option: 'beta-reviewer', path: 'reviewers.beta', kind: 'text', def: () => '', release: '0.1.0' },
  { key: 'editorial_reviewer', group: 'reviewers', text: 'Editor', help: 'Somebody else who does the editorial review.', option: 'editorial-reviewer', path: 'reviewers.editorial', kind: 'text', def: () => '', release: '0.1.0' },
  { key: 'trim', group: 'layout', text: 'Page size', help: 'The KDP paperback trim size.', option: 'trim', path: 'layout.trim', kind: 'choice', choices: () => ['6x9in', '7x10in', '7.5x9.25in', '8.5x11in', '5.5x8.5in', '5x8in'], def: () => '6x9in', release: '0.1.0' },
  { key: 'interior', group: 'layout', text: 'Interior', help: 'bw is cheaper to print; color keeps color in the paperback.', option: 'interior', path: 'layout.interior', kind: 'choice', choices: () => ['bw', 'color'], def: () => 'bw', release: '0.1.0' },
  { key: 'paper', group: 'layout', text: 'Paper', help: 'white for technical books; cream is thicker.', option: 'paper', path: 'layout.paper', kind: 'choice', choices: () => ['white', 'cream'], def: () => 'white', release: '0.1.0' },
];

export interface Group {
  name: string;
  /** Whether the moment the group matters has come, computed from stages and files like a gate. */
  due(root: string, config: Config): boolean;
}

const PAST_ALPHA = ['alpha', 'beta', 'editorial', 'final'];

// @tg: implements:: [[openspec:book-setup#Questions asked when they matter]]
export const GROUPS: Group[] = [
  { name: 'reviewers', due: (root) => bookFiles(root).some((f) => (f.role === 'chapter' || f.role === 'introduction') && PAST_ALPHA.includes(f.stage)) },
  { name: 'layout', due: (root) => hasPrintBuild(root) || bookFiles(root).some((f) => f.stage === 'final') },
];

export const questionsOf = (group: string): Question[] => QUESTIONS.filter((q) => q.group === group);

export const groupSummary = (group: string, answers: Answers = {}): string =>
  questionsOf(group)
    .filter((q) => q.applies?.(answers) ?? true)
    .map((q) => `${q.text.toLowerCase()}: ${String(answers[q.key] ?? q.def?.(answers) ?? '') || 'open'}`)
    .join(', ');

export function dueGroups(root: string, config: Config): { name: string; summary: string }[] {
  return GROUPS.filter((g) => !config.answered.includes(g.name) && questionsOf(g.name).length && g.due(root, config)).map((g) => ({
    name: g.name,
    summary: groupSummary(g.name, answersOf(config)),
  }));
}

/** The answers a config already holds, in the form the questions use. */
export function answersOf(config: Config): Answers {
  const out: Answers = {};
  for (const q of QUESTIONS) {
    const value = q.path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], config);
    if (q.key === 'workflow') out[q.key] = config.workflow.name;
    else if (q.key === 'reader') out[q.key] = config.audiences[0] ?? '';
    else out[q.key] = value;
  }
  return out;
}

/** The config values one answer stands for. */
export function writesFor(q: Question, value: unknown, config?: Config): [string, unknown][] {
  if (q.key === 'workflow') {
    const w = WORKFLOWS[String(value)];
    return w ? [['workflow.name', value], ...Object.entries(w.reviews).map(([k, v]): [string, unknown] => [`workflow.reviews.${k}`, v])] : [];
  }
  if (q.key === 'reader') return [['audiences', [value, ...(config?.audiences.slice(1) ?? [])]]];
  return [[q.path, value]];
}
