// The setup questions as data: the wizard, the options of `book new` and `book setup` all read this list.
import { join } from 'node:path';
import type { Config } from '../config.js';
import { DEFAULT_PUBLISHER, DEFAULT_TYPE, flowOf, LAST_STAGE, mainReviews, onlyPerson, publishersFor, reached, TYPES, type Flow, type Milestone } from '../flows/index.js';
import { offeredWorkflows, WORKFLOWS, workflowReviews } from '../flows/workflows.js';
import { isStaged } from '../gates.js';
import { REVIEWS } from '../review/register.js';
import { bookFiles, walk } from '../project.js';
import { history } from '../history.js';
import { KEY_VARIABLE } from '../cover/art.js';
import { hasPrintBuild } from '../build/index.js';
import { PKG_ROOT, type Io } from '../io.js';
import { listProfiles } from '../profiles.js';
import { modelText, parseModel, triedAs } from '../agents/models.js';
import { installedModels, requireModel } from '../agents/ollama.js';

export { CAPABILITIES, offeredWorkflows, WORKFLOWS } from '../flows/workflows.js';

/** The flow the answers so far lead to. */
export const flowIn = (a: Answers): Flow => flowOf({ type: a.type as string | undefined, publisher: a.publisher as string | undefined });

export const workflowName = (a: Answers): string => String(a.workflow ?? flowIn(a).publisher.workflows.default);

/** Who does each review: the workflow, then any single answer that differs from it. */
export const reviewsFor = (a: Answers): Record<string, 'person' | 'agent'> =>
  Object.fromEntries(Object.entries(workflowReviews(workflowName(a), flowIn(a))).map(([k, by]) => [k, (a[`${k}_review`] as 'person' | 'agent' | undefined) ?? by]));

export const workflowChanged = (a: Answers): boolean => {
  const own = workflowReviews(workflowName(a), flowIn(a));
  return Object.entries(reviewsFor(a)).some(([k, by]) => own[k] !== by);
};

const anyAgent = (a: Answers) => Object.values(reviewsFor(a)).includes('agent');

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
  /** The group of a publisher a start question belongs to; other groups say it themselves. */
  owner?: string;
  /** False when the question does not apply to these answers. */
  applies?: (answers: Answers) => boolean;
}

const shipped = (dir: string): string[] => walk(join(PKG_ROOT, dir), '.', '.md').map((f) => f.replace(/^.*\//, '').replace(/\.md$/, ''));
const editionsOf = (a: Answers): string[] => (a.editions as string[] | undefined) ?? ['paperback', 'kindle'];
const hasShop = (a: Answers, shop: string): boolean => ((a.shops as string[] | undefined) ?? ['leanpub', 'kdp']).includes(shop);

/** The questions whose text does not follow from the flow; `questionsFor` gives the list of a book. */
export const QUESTIONS: Question[] = [
  // @tg: implements:: [[openspec:book-setup#Questions about type and publisher]]
  { key: 'type', group: 'start', text: 'Book type', help: 'The kind of book: its stages and reviews.', option: 'type', path: 'type', kind: 'choice', choices: () => Object.keys(TYPES), def: () => DEFAULT_TYPE, release: '0.3.0' },
  { key: 'publisher', group: 'start', text: 'Publisher', help: 'Who publishes it: format, outputs and the last stages.', option: 'publisher', path: 'publisher', kind: 'choice', choices: (_io, a) => publishersFor(flowIn(a).type.name), def: (a) => (publishersFor(flowIn(a).type.name).includes(DEFAULT_PUBLISHER) ? DEFAULT_PUBLISHER : publishersFor(flowIn(a).type.name)[0]), release: '0.3.0' },
  { key: 'title', group: 'start', text: 'Title of the book', help: 'You can change it later.', option: 'title', path: 'title', kind: 'text', release: '0.1.0' },
  { key: 'profile', group: 'start', text: 'Author profile', help: 'Your name, bio and links, shared by your books.', option: 'profile', path: 'author', kind: 'choice', choices: (io) => listProfiles(io), release: '0.1.0' },
  { key: 'reader', group: 'start', text: 'Main reader', help: 'Who the book is for; chapters are written and reviewed for them.', option: 'audience', path: 'audiences', kind: 'choice', choices: () => shipped('audiences'), def: (a) => flowIn(a).type.defaults.audience, release: '0.1.0' },
  { key: 'styles', group: 'start', text: 'Style guides', help: 'Rules and limits for the prose, later ones override earlier ones.', option: 'styles', path: 'styles', kind: 'list', choices: (_io, a) => [...shipped('styles'), ...(flowIn(a).publisher.styles ?? [])], def: (a) => [...flowIn(a).type.defaults.styles, ...(flowIn(a).publisher.styles ?? [])], release: '0.1.0' },
  { key: 'shops', group: 'start', text: 'Shops', help: 'leanpub sells early access; kdp sells Kindle and paperback.', option: 'shops', path: 'shops', kind: 'list', choices: () => ['leanpub', 'kdp'], def: () => ['leanpub', 'kdp'], release: '0.1.0', owner: 'shops' },
  // eslint-disable-next-line no-restricted-syntax -- the name of an option, not a stage
  { key: 'early_access', group: 'start', text: 'Early access', help: 'Sell the book while you write it (needs Leanpub).', option: 'early-access', path: 'early_access', kind: 'bool', def: (a) => hasShop(a, 'leanpub'), release: '0.1.0', owner: 'shops' },
  { key: 'workflow', group: 'start', text: 'Workflow', help: 'Who does each review.', option: 'workflow', path: 'workflow', kind: 'choice', choices: (_io, a) => offeredWorkflows(flowIn(a)), def: (a) => flowIn(a).publisher.workflows.default, release: '0.1.0' },
  // @tg: implements:: [[openspec:book-setup#Spending choices]]
  { key: 'cost_command', group: 'start', text: 'Agent cost limit of one command, in dollars', help: 'No further agent run starts once a command spent this much; `none` for no limit.', option: 'cost-per-command', path: 'limits.command_usd', kind: 'money', def: () => 5, release: '0.1.0', applies: anyAgent },
  { key: 'cost_month', group: 'start', text: 'Agent cost limit of one month, in dollars', help: 'Counted from the run records of this book; `none` for no limit.', option: 'cost-per-month', path: 'limits.month_usd', kind: 'money', def: () => 30, release: '0.1.0', applies: anyAgent },
  { key: 'promise', group: 'start', text: 'Promise of the book (optional)', help: 'What the reader can do after the book, in one sentence.', option: 'promise', path: 'promise', kind: 'text', def: () => '', release: '0.1.0' },
  // @tg: implements:: [[openspec:book-setup#File format for editors]]
  { key: 'editor_format', group: 'reviewers', text: 'File for the outside editor', help: 'Word lets the editor comment and track changes; PDF is for marks on the page.', option: 'editor-format', path: 'reviewers.editor_format', kind: 'choice', choices: () => ['docx', 'pdf'], def: () => 'docx', release: '0.1.0', applies: (a) => Boolean(WORKFLOWS[workflowName(a)]?.editor) },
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

const sentence = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? 'closing'));

function reviewerQuestion(flow: Flow, k: string): Question {
  const mine = flow.type.reviews[k]?.authorMay ?? true;
  const person = REVIEWS[k]?.person ?? { title: `${k[0]!.toUpperCase()}${k.slice(1)} reviewer`, help: mine ? `Who does the ${k} review; it may be you.` : `Somebody else who does the ${k} review.` };
  return { key: `${k}_reviewer`, group: 'reviewers', text: person.title, help: person.help, option: `${k}-reviewer`, path: `reviewers.${k}`, kind: 'text', def: () => '', release: '0.1.0', applies: (a) => reviewsFor(a)[k] === 'person' };
}

const reviewQuestion = (k: string): Question => ({
  key: `${k}_review`, group: 'workflow', text: `Who does the ${k} review`, help: 'A person or an agent; this changes one answer of the workflow.', option: `${k}-review`, path: `workflow.reviews.${k}`, kind: 'choice', choices: () => ['person', 'agent'], def: (a) => workflowReviews(workflowName(a), flowIn(a))[k], release: '0.1.0',
});

/** The questions of a book with these answers: those of the tool, of its reviews and of its publisher. */
// @tg: implements:: [[openspec:book-setup#Groups follow the publisher]]
export function questionsFor(a: Answers): Question[] {
  const flow = flowIn(a);
  const kinds = mainReviews(flow);
  const owned = (q: Question): boolean => {
    const owner = q.owner ?? (GROUPS.some((g) => g.name === q.group && !g.tool) ? q.group : undefined);
    return owner === undefined || owner in flow.publisher.groups;
  };
  return QUESTIONS.filter(owned).flatMap((q) => {
    if (q.key === 'workflow') return [{ ...q, help: `Who does the ${sentence(kinds)} review.` }];
    // A review the publisher wants from a person leaves nothing to choose.
    if (q.key === 'editor_format') return [...kinds.map((k) => reviewerQuestion(flow, k)), q, ...kinds.filter((k) => !onlyPerson(flow, k)).map(reviewQuestion)];
    return [q];
  });
}

/** The options of `book new`: those of every flow, since the type may be one of them. */
export const allOptions = (): string[] => [
  ...new Set(Object.keys(TYPES).flatMap((type) => publishersFor(type).flatMap((publisher) => questionsFor({ type, publisher }).map((q) => q.option)))),
];

/** With one choice there is nothing to ask; the summary still shows it. */
export const settled = (q: Question, a: Answers): boolean =>
  (q.key === 'type' && Object.keys(TYPES).length < 2) || (q.key === 'publisher' && publishersFor(flowIn(a).type.name).length < 2);

export interface Conflict {
  why: string;
  /** The question to ask again, and answers that go with it. */
  key: string;
  drop: string[];
}

/** An answer the chosen type or publisher does not allow. */
// @tg: implements:: [[openspec:book-setup#Answers the flow does not allow]]
export function conflictIn(a: Answers): Conflict | null {
  const flow = flowIn(a);
  const publishers = publishersFor(flow.type.name);
  if (a.publisher !== undefined && !publishers.includes(String(a.publisher))) return { why: `The publisher ${String(a.publisher)} does not support a ${flow.type.name} book.`, key: 'publisher', drop: [] };
  const kinds = mainReviews(flow);
  const drop = kinds.map((k) => `${k}_review`);
  if (a.workflow !== undefined && !offeredWorkflows(flow).includes(String(a.workflow))) return { why: `The publisher ${flow.publisher.name} does not offer the workflow ${String(a.workflow)}.`, key: 'workflow', drop };
  const agent = kinds.find((k) => onlyPerson(flow, k) && a[`${k}_review`] === 'agent');
  if (agent) return { why: `The publisher ${flow.publisher.name} wants the ${agent} review from a person, and an agent does it now.`, key: 'workflow', drop };
  return null;
}

export interface Group {
  name: string;
  /** Every book has it; another group belongs to the publishers that name it. */
  tool?: boolean;
  /** Left out of `book new --full`: its answers come from another choice. */
  optional?: boolean;
  /** Whether the moment the group matters has come, computed from stages and files like a gate. */
  due(root: string, config: Config): boolean;
}

/** Whether a chapter has reached a milestone of its type. */
const anyChapter = (root: string, config: Config, m: Milestone): boolean => {
  const { type } = flowOf(config);
  return bookFiles(root).some((f) => isStaged(f) && reached(type, f.stage, m));
};
/** Whether the book has reached one of the stages at which its publisher wants the answers. */
const atBookStage = (name: string) => (root: string, config: Config) => {
  const stages = flowOf(config).publisher.groups[name] ?? [];
  return history(root).some((e) => e.target === 'book' && stages.includes(String(e.to)));
};

// @tg: implements:: [[openspec:book-setup#Questions asked when they matter]]
export const GROUPS: Group[] = [
  { name: 'workflow', tool: true, optional: true, due: () => false },
  { name: 'reviewers', tool: true, due: (root, config) => anyChapter(root, config, 'drafted') },
  { name: 'models', tool: true, due: (root, config) => anyChapter(root, config, 'readable') },
  { name: 'layout', due: (root) => hasPrintBuild(root) || bookFiles(root).some((f) => f.stage === LAST_STAGE) },
  { name: 'palette', tool: true, due: (root) => walk(root, 'figures', '.excalidraw').length > 0 },
  { name: 'cover', due: atBookStage('cover') },
  // Before the first release in the shop concerned.
  { name: 'kdp', due: atBookStage('kdp') },
  { name: 'prices', due: atBookStage('prices') },
];

export const questionsOf = (group: string, a: Answers): Question[] => questionsFor(a).filter((q) => q.group === group);

/** The groups with questions in this flow. */
export const groupsFor = (a: Answers): Group[] => GROUPS.filter((g) => questionsOf(g.name, a).length);

export const groupSummary = (group: string, answers: Answers = {}): string =>
  questionsOf(group, answers)
    .filter((q) => q.applies?.(answers) ?? true)
    .map((q) => `${q.text.toLowerCase()}: ${String(answers[q.key] ?? q.def?.(answers) ?? '') || 'open'}`)
    .join(', ');

const asked = (group: string, answers: Answers): Question[] => questionsOf(group, answers).filter((q) => q.applies?.(answers) ?? true);

export function dueGroups(root: string, config: Config): { name: string; summary: string }[] {
  const answers = answersOf(config);
  return GROUPS.filter((g) => !config.answered.includes(g.name) && asked(g.name, answers).length && g.due(root, config)).map((g) => ({
    name: g.name,
    summary: groupSummary(g.name, answersOf(config)),
  }));
}

/** The answers a config already holds, in the form the questions use. */
export function answersOf(config: Config): Answers {
  const out: Answers = { type: config.type, publisher: config.publisher };
  for (const q of questionsFor(out)) {
    const value = q.path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], config);
    if (q.key === 'workflow') out[q.key] = config.workflow.name;
    else if (q.key === 'reader') out[q.key] = config.audiences[0] ?? '';
    // eslint-disable-next-line no-restricted-syntax -- the question is about the model of this one role
    else if (q.key === 'copy_model') out[q.key] = modelText(config, 'copy');
    else out[q.key] = value;
  }
  for (const [k, by] of Object.entries(config.workflow.reviews)) out[`${k}_review`] = by;
  return out;
}

/** The config values one answer stands for. */
export function writesFor(q: Question, value: unknown, flow: Flow, config?: Config): [string, unknown][] {
  if (q.key === 'workflow') {
    if (!WORKFLOWS[String(value)]) return [];
    return [['workflow.name', value], ...Object.entries(workflowReviews(String(value), flow)).map(([k, v]): [string, unknown] => [`workflow.reviews.${k}`, v])];
  }
  if (q.key === 'reader') return [['audiences', [value, ...(config?.audiences.slice(1) ?? [])]]];
  return [[q.path, value]];
}
