// The setup questions as data: the wizard, the options of `book new` and `book setup` all read this list.
import { join } from 'node:path';
import type { Config, ReviewKind } from '../config.js';
import { bookFiles, walk } from '../project.js';
import { history } from '../history.js';
import { KEY_VARIABLE } from '../cover/art.js';
import { hasPrintBuild } from '../build/index.js';
import { PKG_ROOT, type Io } from '../io.js';
import { listProfiles } from '../profiles.js';
import { modelText, parseModel, triedAs } from '../agents/models.js';
import { installedModels, requireModel } from '../agents/ollama.js';

export interface Workflow {
  description: string;
  reviews: Record<ReviewKind, 'person' | 'agent'>;
  programs: string[];
  /** An outside editor does the editorial review on a PDF or Word file. */
  editor?: boolean;
  /** Capabilities of the tool the workflow needs, such as agent stages. */
  needs?: string[];
}

/** What this version of the tool can run. */
export const CAPABILITIES = new Set<string>(['agent-stages', 'outside-editor']);

export const offeredWorkflows = (): string[] => Object.keys(WORKFLOWS).filter((n) => (WORKFLOWS[n]!.needs ?? []).every((c) => CAPABILITIES.has(c)));

/** Only workflows the installed version can run are listed here; none removes a review. */
// @tg: implements:: [[openspec:book-setup#Workflow choice]]
export const WORKFLOWS: Record<string, Workflow> = {
  manual: { description: 'people do every review', reviews: { technical: 'person', beta: 'person', editorial: 'person' }, programs: [] },
  // @tg: implements:: [[openspec:book-setup#Workflows with agents and editors]]
  assisted: { description: 'agents do every review', reviews: { technical: 'agent', beta: 'agent', editorial: 'agent' }, programs: ['claude'], needs: ['agent-stages'] },
  editor: { description: 'people do every review, an outside editor the editorial one', reviews: { technical: 'person', beta: 'person', editorial: 'person' }, programs: ['eddie'], editor: true, needs: ['outside-editor'] },
  'assisted-editor': { description: 'agents do the technical and beta reviews, an outside editor the editorial one', reviews: { technical: 'agent', beta: 'agent', editorial: 'person' }, programs: ['claude', 'eddie'], editor: true, needs: ['agent-stages', 'outside-editor'] },
};

const REVIEWS: ReviewKind[] = ['technical', 'beta', 'editorial'];

export const workflowOf = (answers: Answers): Workflow => WORKFLOWS[String(answers.workflow ?? 'manual')] ?? WORKFLOWS.manual!;

/** Who does each review: the workflow, then any single answer that differs from it. */
export const reviewsFor = (answers: Answers): Record<ReviewKind, 'person' | 'agent'> =>
  Object.fromEntries(REVIEWS.map((k) => [k, answers[`${k}_review`] ?? workflowOf(answers).reviews[k]])) as Record<ReviewKind, 'person' | 'agent'>;

export const workflowChanged = (answers: Answers): boolean => REVIEWS.some((k) => reviewsFor(answers)[k] !== workflowOf(answers).reviews[k]);

const byPerson = (k: ReviewKind) => (a: Answers) => reviewsFor(a)[k] === 'person';
const anyAgent = (a: Answers) => Object.values(reviewsFor(a)).includes('agent');

const reviewQuestion = (k: ReviewKind): Question => ({
  key: `${k}_review`, group: 'workflow', text: `Who does the ${k} review`, help: 'A person or an agent; this changes one answer of the workflow.', option: `${k}-review`, path: `workflow.reviews.${k}`, kind: 'choice', choices: () => ['person', 'agent'], def: (a) => workflowOf(a).reviews[k], release: '0.1.0',
});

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
  /** `money` is a number, or `none` for no limit, which is stored as 0. */
  kind: 'text' | 'choice' | 'list' | 'bool' | 'money';
  choices?: (io: Io, answers: Answers) => string[];
  def?: (answers: Answers) => unknown;
  /** The release that added the question. */
  release: string;
  programs?: string[];
  /** Takes an answer the choices do not list, or stops with the reason. */
  accepts?(io: Io, raw: string): boolean;
  /** A word before the question. */
  before?(io: Io): string | null;
  /** A word about the answer just given. */
  after?(io: Io, value: unknown): string | null;
  /** False when the question does not apply to these answers. */
  applies?: (answers: Answers) => boolean;
}

const shipped = (dir: string): string[] => walk(join(PKG_ROOT, dir), '.', '.md').map((f) => f.replace(/^.*\//, '').replace(/\.md$/, ''));
const editionsOf = (a: Answers): string[] => (a.editions as string[] | undefined) ?? ['paperback', 'kindle'];
const hasShop = (a: Answers, shop: string): boolean => ((a.shops as string[] | undefined) ?? ['leanpub', 'kdp']).includes(shop);

export const QUESTIONS: Question[] = [
  { key: 'title', group: 'start', text: 'Title of the book', help: 'You can change it later.', option: 'title', path: 'title', kind: 'text', release: '0.1.0' },
  { key: 'profile', group: 'start', text: 'Author profile', help: 'Your name, bio and links, shared by your books.', option: 'profile', path: 'author', kind: 'choice', choices: (io) => listProfiles(io), release: '0.1.0' },
  { key: 'reader', group: 'start', text: 'Main reader', help: 'Who the book is for; chapters are written and reviewed for them.', option: 'audience', path: 'audiences', kind: 'choice', choices: () => shipped('audiences'), def: () => 'software-engineers', release: '0.1.0' },
  { key: 'styles', group: 'start', text: 'Style guides', help: 'Rules and limits for the prose, later ones override earlier ones.', option: 'styles', path: 'styles', kind: 'list', choices: () => shipped('styles'), def: () => ['technical'], release: '0.1.0' },
  { key: 'shops', group: 'start', text: 'Shops', help: 'leanpub sells early access; kdp sells Kindle and paperback.', option: 'shops', path: 'shops', kind: 'list', choices: () => ['leanpub', 'kdp'], def: () => ['leanpub', 'kdp'], release: '0.1.0' },
  { key: 'early_access', group: 'start', text: 'Early access', help: 'Sell the book while you write it (needs Leanpub).', option: 'early-access', path: 'early_access', kind: 'bool', def: (a) => hasShop(a, 'leanpub'), release: '0.1.0' },
  { key: 'workflow', group: 'start', text: 'Workflow', help: 'Who does the technical, beta and editorial review.', option: 'workflow', path: 'workflow', kind: 'choice', choices: () => offeredWorkflows(), def: () => 'manual', release: '0.1.0' },
  // @tg: implements:: [[openspec:book-setup#Spending choices]]
  { key: 'cost_command', group: 'start', text: 'Agent cost limit of one command, in dollars', help: 'No further agent run starts once a command spent this much; `none` for no limit.', option: 'cost-per-command', path: 'limits.command_usd', kind: 'money', def: () => 5, release: '0.1.0', applies: anyAgent },
  { key: 'cost_month', group: 'start', text: 'Agent cost limit of one month, in dollars', help: 'Counted from the run records of this book; `none` for no limit.', option: 'cost-per-month', path: 'limits.month_usd', kind: 'money', def: () => 30, release: '0.1.0', applies: anyAgent },
  { key: 'promise', group: 'start', text: 'Promise of the book (optional)', help: 'What the reader can do after the book, in one sentence.', option: 'promise', path: 'promise', kind: 'text', def: () => '', release: '0.1.0' },
  { key: 'technical_reviewer', group: 'reviewers', text: 'Technical reviewer', help: 'Who checks that the content is right; it may be you.', option: 'technical-reviewer', path: 'reviewers.technical', kind: 'text', def: () => '', release: '0.1.0', applies: byPerson('technical') },
  { key: 'beta_reviewer', group: 'reviewers', text: 'Beta reader', help: 'Somebody else who reads as the main reader.', option: 'beta-reviewer', path: 'reviewers.beta', kind: 'text', def: () => '', release: '0.1.0', applies: byPerson('beta') },
  { key: 'editorial_reviewer', group: 'reviewers', text: 'Editor', help: 'Somebody else who does the editorial review.', option: 'editorial-reviewer', path: 'reviewers.editorial', kind: 'text', def: () => '', release: '0.1.0', applies: byPerson('editorial') },
  // @tg: implements:: [[openspec:book-setup#File format for editors]]
  { key: 'editor_format', group: 'reviewers', text: 'File for the outside editor', help: 'Word lets the editor comment and track changes; PDF is for marks on the page.', option: 'editor-format', path: 'reviewers.editor_format', kind: 'choice', choices: () => ['docx', 'pdf'], def: () => 'docx', release: '0.1.0', applies: (a) => Boolean(workflowOf(a).editor) },
  reviewQuestion('technical'),
  reviewQuestion('beta'),
  reviewQuestion('editorial'),
  // @tg: implements:: [[openspec:book-setup#Figure and cover choices]]
  { key: 'palette', group: 'palette', text: 'Figure palette', help: 'The accent color of figures; `profile` takes the one of your author profile.', option: 'palette', path: 'figures.palette', kind: 'choice', choices: () => ['profile', 'blue', 'teal', 'green', 'plum', 'slate'], def: () => 'profile', release: '0.1.0' },
  {
    key: 'cover_source', group: 'cover', text: 'Cover art comes from', help: 'Art from Gemini or ChatGPT with your own key, prompts you paste, or a finished file.', option: 'cover-source', path: 'cover.source', kind: 'choice', choices: () => ['prompts', 'gemini', 'openai', 'file'], def: () => 'prompts', release: '0.1.0',
    after(io, value) {
      const variable = KEY_VARIABLE[String(value)];
      if (!variable) return null;
      return io.env[variable] ? `${variable} is set.` : `${variable} is not set. Set it in your environment; until then \`book cover art\` writes prompts to paste. The key is never stored in the book.`;
    },
  },
  // @tg: implements:: [[openspec:book-setup#Model choice]]
  {
    key: 'copy_model', group: 'models', text: 'The copy check runs on', help: 'Claude, or a local model in Ollama that costs nothing and keeps the text of this check on your machine.', option: 'copy-model', path: 'agents.roles.copy', kind: 'choice', choices: (io) => ['claude', ...installedModels(io).models.map((m) => `ollama/${m}`)], def: () => 'claude', release: '0.2.0', applies: anyAgent,
    accepts(io, raw) {
      const m = parseModel(raw);
      if (m?.service !== 'ollama') return m !== null;
      // Without an answer from Ollama the name is taken as given, and `after` says so.
      if (!installedModels(io).models.length) return true;
      requireModel(io, m.name!);
      return true;
    },
    // @tg: implements:: [[openspec:book-setup#Claude Code first]]
    before(io) {
      const { models, why } = installedModels(io);
      return [
        'Agents run on Claude Code unless you choose otherwise, and Enter keeps what is set. A local model suits the copy check best: it is free and private, but slower.',
        ...(why ? [`Only Claude is offered: ${why}.`] : ['Local models on this machine:', ...models.map((m) => `  ollama/${m}: ${triedAs(m) ?? 'not tried by us'}`)]),
        'To move another role, set it under `agents` in book.config.yaml. To go back, answer `claude`.',
      ].join('\n');
    },
    after(io, value) {
      if (parseModel(String(value))?.service !== 'ollama') return null;
      const { why } = installedModels(io);
      return `${why ? `${String(value)} could not be checked: ${why}. ` : ''}Try it with \`book agents test copy\` before you rely on it.`;
    },
  },
  // @tg: implements:: [[openspec:book-setup#Shop choices]]
  { key: 'editions', group: 'kdp', text: 'KDP editions', help: 'paperback, kindle or both.', option: 'editions', path: 'kdp.editions', kind: 'list', choices: () => ['paperback', 'kindle'], def: () => ['paperback', 'kindle'], release: '0.1.0', applies: (a) => hasShop(a, 'kdp') },
  { key: 'kdp_select', group: 'kdp', text: 'KDP Select', help: 'Kindle Unlimited and promotions, in exchange for selling the ebook only on Amazon.', option: 'kdp-select', path: 'kdp.select', kind: 'bool', def: () => false, release: '0.1.0', applies: (a) => hasShop(a, 'kdp') && editionsOf(a).includes('kindle') },
  { key: 'price_minimum', group: 'prices', text: 'Leanpub minimum price of the complete book, in dollars', help: 'Early-access steps are shares of it.', option: 'price-minimum', path: 'prices.minimum', kind: 'money', def: () => 19.99, release: '0.1.0', applies: (a) => hasShop(a, 'leanpub') },
  { key: 'price_suggested', group: 'prices', text: 'Leanpub suggested price, in dollars', help: 'What readers are asked for.', option: 'price-suggested', path: 'prices.suggested', kind: 'money', def: () => 29.99, release: '0.1.0', applies: (a) => hasShop(a, 'leanpub') },
  { key: 'price_kindle', group: 'prices', text: 'Kindle price, in dollars', help: 'The 70% royalty needs $2.99 to $12.99 and 20% below the print price.', option: 'price-kindle', path: 'prices.kindle', kind: 'money', def: () => 9.99, release: '0.1.0', applies: (a) => hasShop(a, 'kdp') && editionsOf(a).includes('kindle') },
  { key: 'royalty', group: 'prices', text: 'Kindle royalty', help: '70 has a price band and a delivery fee; 35 has neither.', option: 'royalty', path: 'prices.royalty', kind: 'choice', choices: () => ['70', '35'], def: () => '70', release: '0.1.0', applies: (a) => hasShop(a, 'kdp') && editionsOf(a).includes('kindle') },
  { key: 'price_paperback', group: 'prices', text: 'Paperback price, in dollars', help: 'The printing cost is taken from the royalty.', option: 'price-paperback', path: 'prices.paperback', kind: 'money', def: () => 34.99, release: '0.1.0', applies: (a) => hasShop(a, 'kdp') && editionsOf(a).includes('paperback') },
  { key: 'trim', group: 'layout', text: 'Page size', help: 'The KDP paperback trim size.', option: 'trim', path: 'layout.trim', kind: 'choice', choices: () => ['6x9in', '7x10in', '7.5x9.25in', '8.5x11in', '5.5x8.5in', '5x8in'], def: () => '6x9in', release: '0.1.0' },
  { key: 'interior', group: 'layout', text: 'Interior', help: 'bw is cheaper to print; color keeps color in the paperback.', option: 'interior', path: 'layout.interior', kind: 'choice', choices: () => ['bw', 'color'], def: () => 'bw', release: '0.1.0' },
  { key: 'paper', group: 'layout', text: 'Paper', help: 'white for technical books; cream is thicker.', option: 'paper', path: 'layout.paper', kind: 'choice', choices: () => ['white', 'cream'], def: () => 'white', release: '0.1.0' },
];

export interface Group {
  name: string;
  /** Left out of `book new --full`: its answers come from another choice. */
  optional?: boolean;
  /** Whether the moment the group matters has come, computed from stages and files like a gate. */
  due(root: string, config: Config): boolean;
}

const PAST_ALPHA = ['alpha', 'beta', 'editorial', 'final'];

// @tg: implements:: [[openspec:book-setup#Questions asked when they matter]]
export const GROUPS: Group[] = [
  { name: 'workflow', optional: true, due: () => false },
  { name: 'reviewers', due: (root) => bookFiles(root).some((f) => (f.role === 'chapter' || f.role === 'introduction') && PAST_ALPHA.includes(f.stage)) },
  { name: 'models', due: (root) => bookFiles(root).some((f) => (f.role === 'chapter' || f.role === 'introduction') && PAST_ALPHA.slice(1).includes(f.stage)) },
  { name: 'layout', due: (root) => hasPrintBuild(root) || bookFiles(root).some((f) => f.stage === 'final') },
  { name: 'palette', due: (root) => walk(root, 'figures', '.excalidraw').length > 0 },
  { name: 'cover', due: (root) => history(root).some((e) => e.target === 'book' && e.to === 'complete') },
  // Before the first release in the shop concerned.
  { name: 'kdp', due: (root) => history(root).some((e) => e.target === 'book' && e.to === 'complete') },
  { name: 'prices', due: (root) => history(root).some((e) => e.target === 'book' && (e.to === 'early-access' || e.to === 'complete')) },
];

export const questionsOf = (group: string): Question[] => QUESTIONS.filter((q) => q.group === group);

export const groupSummary = (group: string, answers: Answers = {}): string =>
  questionsOf(group)
    .filter((q) => q.applies?.(answers) ?? true)
    .map((q) => `${q.text.toLowerCase()}: ${String(answers[q.key] ?? q.def?.(answers) ?? '') || 'open'}`)
    .join(', ');

const asked = (group: string, answers: Answers): Question[] => questionsOf(group).filter((q) => q.applies?.(answers) ?? true);

export function dueGroups(root: string, config: Config): { name: string; summary: string }[] {
  const answers = answersOf(config);
  return GROUPS.filter((g) => !config.answered.includes(g.name) && asked(g.name, answers).length && g.due(root, config)).map((g) => ({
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
    else if (q.key === 'copy_model') out[q.key] = modelText(config, 'copy');
    else out[q.key] = value;
  }
  for (const k of REVIEWS) out[`${k}_review`] = config.workflow.reviews[k];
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
