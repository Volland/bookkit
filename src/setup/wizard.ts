// `book new` and `book setup`: a short start, further questions when they matter, one summary.
import { join, resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { BookError, PKG_ROOT, requireAuthor, type Io } from '../io.js';
import { editConfig, requireConfig, type Config } from '../config.js';
import { listProfiles, saveProfile } from '../profiles.js';
import { history, record } from '../history.js';
import { releases } from '../releases.js';
import { bookStage } from '../check.js';
import { checkFolder, createBook, sync } from '../book.js';
import { programList } from '../build/programs.js';
import { bookFiles, isPart, read, write } from '../project.js';
import { context } from '../stages.js';
import { stagesOf, unmet, type Stage } from '../gates.js';
import { answersOf, GROUPS, groupSummary, questionsOf, QUESTIONS, reviewsFor, workflowChanged, WORKFLOWS, writesFor, type Answers, type Question } from './questions.js';
import { configText } from './configfile.js';
import { EXCLUSIVITY } from '../publish/exclusivity.js';

interface Made {
  profile?: { id: string; name: string; bio: string; links: string[] };
  audience?: { id: string; knows: string; does: string; wants: string };
}

const slugId = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'me';

const show = (v: unknown): string => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v ?? ''));

function choicesText(q: Question, io: Io, answers: Answers): string {
  const c = q.choices?.(io, answers) ?? [];
  if (q.key === 'workflow') return c.map((n) => `${n} (${WORKFLOWS[n]!.description})`).join('; ');
  return c.join(', ');
}

/** Turn what was typed or passed as an option into a value, or say what is valid. */
export function parseAnswer(q: Question, raw: string, io: Io, answers: Answers): unknown {
  const choices = q.choices?.(io, answers) ?? [];
  const valid = () => new BookError(`\`${raw}\` is not a valid ${q.option}; use ${q.kind === 'bool' ? 'yes or no' : choices.join(', ')}`);
  if (q.kind === 'bool') {
    if (/^(y|yes|true)$/i.test(raw)) return true;
    if (/^(n|no|false)$/i.test(raw)) return false;
    throw valid();
  }
  if (q.kind === 'money') {
    if (/^none$/i.test(raw)) return 0;
    if (Number(raw) > 0) return Number(raw);
    throw new BookError(`\`${raw}\` is not a valid ${q.option}; give an amount above 0, or \`none\``);
  }
  if (q.kind === 'list') {
    const items = raw.split(/[,\s]+/).filter(Boolean);
    if (!items.length || items.some((i) => choices.length && !choices.includes(i))) throw valid();
    return items;
  }
  if (q.kind === 'choice' && !choices.includes(raw) && !q.accepts?.(io, raw)) throw valid();
  return raw;
}

const earlyAccessProblem = (a: Answers): string | null =>
  a.early_access === true && !(a.shops as string[]).includes('leanpub') ? 'Early access needs Leanpub, because KDP sells complete books only.' : null;

async function askProfile(io: Io, made: Made): Promise<string> {
  let name = '';
  while (!name) name = (await io.ask('Your name (required): ')).trim();
  const bio = (await io.ask('Short bio: ')).trim();
  const links = (await io.ask('Links, separated by spaces: ')).split(/\s+/).filter(Boolean);
  made.profile = { id: slugId(name), name, bio, links };
  return made.profile.id;
}

async function askAudience(io: Io, made: Made): Promise<string> {
  let title = '';
  while (!title) title = (await io.ask('Who is the reader, in a few words (required): ')).trim();
  const knows = (await io.ask('What they know already: ')).trim();
  const does = (await io.ask('What they do: ')).trim();
  const wants = (await io.ask('What they want from the book: ')).trim();
  made.audience = { id: slugId(title), knows, does, wants };
  return made.audience.id;
}

// @tg: implements:: [[openspec:book-setup#Profile and reader made on the way]]
async function ask(io: Io, q: Question, answers: Answers, made: Made): Promise<unknown> {
  const first = q.before?.(io);
  if (first) io.out(first);
  const value = await answer(io, q, answers, made);
  const note = q.after?.(io, value);
  if (note) io.out(note);
  return value;
}

async function answer(io: Io, q: Question, answers: Answers, made: Made): Promise<unknown> {
  if (q.key === 'profile' && !listProfiles(io).length && !made.profile) {
    io.out('No author profile yet; making one.');
    return askProfile(io, made);
  }
  const current = answers[q.key] ?? q.def?.(answers);
  const extra = q.key === 'profile' || q.key === 'reader' ? ', new' : '';
  const choices = q.choices ? ` [${choicesText(q, io, answers)}${extra}]` : q.kind === 'bool' ? ' [yes, no]' : '';
  for (;;) {
    io.out(`${q.text}: ${q.help}`);
    const raw = (await io.ask(`${q.text}${choices}${current !== undefined && show(current) !== '' ? ` (${show(current)})` : ''}: `)).trim();
    if (raw === '') {
      if (current !== undefined) return current;
      if (q.key === 'title') continue;
      if (q.key === 'profile') return listProfiles(io)[0];
    }
    if (raw === 'new' && q.key === 'profile') return askProfile(io, made);
    if (raw === 'new' && q.key === 'reader') return askAudience(io, made);
    try {
      return parseAnswer(q, raw, io, answers);
    } catch (e) {
      io.out((e as Error).message);
    }
  }
}

async function askEarlyAccess(io: Io, answers: Answers, made: Made): Promise<void> {
  for (let problem = earlyAccessProblem(answers); problem; problem = earlyAccessProblem(answers)) {
    io.out(problem);
    delete answers.early_access;
    answers.early_access = await ask(io, QUESTIONS.find((q) => q.key === 'early_access')!, { ...answers, early_access: false }, made);
  }
}

const selectOnLeanpub = (a: Answers): boolean => {
  const shops = (a.shops as string[] | undefined) ?? ['leanpub', 'kdp'];
  return a.kdp_select === true && shops.includes('leanpub') && shops.includes('kdp') && ((a.editions as string[] | undefined) ?? ['kindle']).includes('kindle');
};

// @tg: implements:: [[openspec:book-setup#Shop choices]]
async function askExclusivity(io: Io, answers: Answers): Promise<void> {
  while (selectOnLeanpub(answers)) {
    io.out(`${EXCLUSIVITY}.`);
    const keep = (await io.ask('Keep KDP Select or Leanpub? [select, leanpub] ')).trim().toLowerCase();
    if (keep === 'leanpub') answers.kdp_select = false;
    if (keep === 'select') Object.assign(answers, { shops: ['kdp'], early_access: false });
  }
}

async function askGroup(io: Io, group: string, answers: Answers, made: Made): Promise<void> {
  for (const q of questionsOf(group)) if (q.applies?.(answers) ?? true) answers[q.key] = await ask(io, q, answers, made);
  if (group === 'kdp') await askExclusivity(io, answers);
}

function listPrograms(io: Io, config: Config): void {
  io.out('Programs:');
  for (const line of programList(io, config).text) io.out(`  ${line}`);
}

const previewConfig = (answers: Answers): Config =>
  ({
    shops: answers.shops ?? ['leanpub', 'kdp'],
    workflow: { name: answers.workflow ?? 'manual', reviews: reviewsFor(answers) },
    agents: { default: 'claude', roles: answers.copy_model ? { copy: answers.copy_model } : {} },
  }) as Config;

/** The summary with every answer and every later group; returns false when the author stops. */
// @tg: implements:: [[openspec:book-setup#Summary that can be changed]]
async function summary(io: Io, answers: Answers, opened: Set<string>, made: Made): Promise<boolean> {
  for (;;) {
    const start = questionsOf('start').filter((q) => q.applies?.(answers) ?? true);
    for (const q of start) answers[q.key] ??= q.def?.(answers);
    io.out('');
    start.forEach((q, i) => io.out(`  ${i + 1}. ${q.text}: ${show(answers[q.key]) || 'open'}${q.key === 'workflow' && workflowChanged(answers) ? ' (changed)' : ''}`));
    for (const g of GROUPS.filter((g) => questionsOf(g.name).some((q) => q.applies?.(answers) ?? true) && (!g.optional || opened.has(g.name)))) {
      io.out(`  ${g.name} (${opened.has(g.name) ? 'answered' : 'asked later'}): ${groupSummary(g.name, answers)}`);
    }
    const raw = (await io.ask('A number changes an answer, a group name opens it, `yes` writes, `no` stops: ')).trim().toLowerCase();
    if (raw === 'yes' || raw === 'y') return true;
    if (raw === 'no' || raw === 'n' || raw === 'quit') return false;
    const q = start[Number(raw) - 1];
    if (q) {
      answers[q.key] = await ask(io, q, answers, made);
      if (q.key === 'reader') opened.add('reader');
      // A newly chosen workflow takes its own answers again.
      if (q.key === 'workflow') for (const k of ['technical', 'beta', 'editorial']) delete answers[`${k}_review`];
      await askEarlyAccess(io, answers, made);
      await askExclusivity(io, answers);
    } else if (questionsOf(raw).length && GROUPS.some((g) => g.name === raw)) {
      await askGroup(io, raw, answers, made);
      opened.add(raw);
    } else io.out(`\`${raw}\` is neither a number of the list nor a group.`);
  }
}

function saveMade(io: Io, dir: string, made: Made): void {
  if (made.profile && !listProfiles(io).includes(made.profile.id)) saveProfile(io, made.profile.id, made.profile.name, made.profile.bio, made.profile.links);
  const a = made.audience;
  if (a) {
    mkdirSync(join(dir, 'audiences'), { recursive: true });
    write(dir, `audiences/${a.id}.md`, `---\ntype: Audience\nlevel: intermediate\npriority: primary\n---\n# ${a.id}\n\n**Knows:** ${a.knows}\n\n**Does:** ${a.does}\n\n**Wants:** ${a.wants}\n`);
  }
}

export interface NewOptions {
  folder: string;
  /** Answers given as options, raw. */
  given: Record<string, string>;
  yes?: boolean;
  full?: boolean;
}

function values(answers: Answers, opened: Set<string>, io: Io): Record<string, unknown> {
  const config: Record<string, unknown> = {};
  for (const q of QUESTIONS) {
    if (answers[q.key] === undefined) continue;
    for (const [path, value] of writesFor(q, answers[q.key])) config[path] = value;
  }
  config.answered = [...opened].sort();
  config.setup_version = io.version;
  return config;
}

// @tg: implements:: [[openspec:book-setup#Setup wizard]]
// @tg: implements:: [[openspec:book-setup#Setup without questions]]
export async function newBook(io: Io, o: NewOptions): Promise<string> {
  const dir = resolve(io.cwd, o.folder);
  checkFolder(dir);
  const answers: Answers = {};
  const made: Made = {};
  const opened = new Set<string>();
  const silent = o.yes === true || !io.interactive;

  for (const q of QUESTIONS) {
    const raw = o.given[q.option];
    if (raw === undefined) continue;
    // A new profile or reader can only come from the wizard.
    answers[q.key] = q.key === 'title' || q.key === 'promise' ? raw : parseAnswer(q, raw, io, answers);
    if (q.group !== 'start') opened.add(q.group);
    if (q.key === 'reader') opened.add('reader');
    const note = q.after?.(io, answers[q.key]);
    if (note) io.out(note);
  }

  if (silent) {
    const missing = ['title', 'profile'].filter((k) => !answers[k]).map((k) => `--${k}`);
    if (missing.length) throw new BookError(`without questions the command needs ${missing.join(' and ')}; nothing was created`);
    for (const q of questionsOf('start')) if (answers[q.key] === undefined) answers[q.key] = q.def?.(answers);
    const problem = earlyAccessProblem(answers) ?? (selectOnLeanpub(answers) ? `${EXCLUSIVITY}; give up one of the two` : null);
    if (problem) throw new BookError(problem);
  } else {
    for (const q of questionsOf('start')) {
      if (answers[q.key] !== undefined || !(q.applies?.(answers) ?? true)) continue;
      if (q.key === 'early_access' && !(answers.shops as string[]).includes('leanpub')) answers[q.key] = false;
      else answers[q.key] = await ask(io, q, answers, made);
      if (q.key === 'reader') opened.add('reader');
    }
    await askEarlyAccess(io, answers, made);
    if (o.full) {
      for (const g of GROUPS.filter((g) => !g.optional && questionsOf(g.name).length)) {
        await askGroup(io, g.name, answers, made);
        opened.add(g.name);
      }
    }
    listPrograms(io, previewConfig(answers));
    if (!(await summary(io, answers, opened, made))) throw new BookError('stopped; nothing was created', 1);
  }

  // The profile lives outside the book and must exist first; the reader note goes into the new book.
  saveMade(io, dir, { profile: made.profile });
  const created = createBook(io, { folder: o.folder, config: values(answers, opened, io) }, configText);
  if (made.audience) {
    saveMade(io, created, { audience: made.audience });
    sync(created);
  }
  return created;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function gateSnapshot(root: string, io: Io): Map<string, string> {
  const config = requireConfig(root);
  const out = new Map<string, string>();
  for (const f of bookFiles(root)) {
    if (!f.exists || isPart(f)) continue;
    const stages = stagesOf(f);
    const next = stages[stages.indexOf(f.stage as Stage) + 1];
    if (next) {
      const w = config.workflow.reviews;
      out.set(f.id, JSON.stringify([unmet(context(root, io, f, config), next), next === 'beta' ? w.technical : next === 'editorial' ? w.beta : next === 'final' ? w.editorial : '']));
    }
  }
  return out;
}

export interface SetupOptions {
  group?: string;
  /** Only the questions a newer release added. */
  onlyNew?: boolean;
  given?: Record<string, string>;
  yes?: boolean;
}

/** Groups `book setup` takes as options, without questions: none of them changes a gate. */
const BY_OPTION = ['models'];
export const SETUP_OPTIONS = QUESTIONS.filter((q) => BY_OPTION.includes(q.group)).map((q) => q.option);

const newer = (release: string, than: string): boolean => release.localeCompare(than, undefined, { numeric: true }) > 0;

export function newQuestions(config: Config): Question[] {
  const since = String(config.setup_version ?? '0.1.0');
  const answers = answersOf(config);
  return QUESTIONS.filter((q) => newer(q.release, since) && (q.applies?.(answers) ?? true));
}

/** The summary of an existing book. Only confirmed changes are written; no chapter or stage changes. */
// @tg: implements:: [[openspec:book-setup#Change the setup later]]
// @tg: implements:: [[openspec:book-setup#New questions reach existing books]]
export async function setup(root: string, io: Io, o: SetupOptions = {}): Promise<string[]> {
  const config = requireConfig(root);
  const given = questionsOf(o.group ?? '').filter((q) => o.given?.[q.option] !== undefined);
  if (Object.keys(o.given ?? {}).length && !given.length) throw new BookError(`name the group of the option: ${BY_OPTION.map((g) => `book setup ${g}`).join(', ')}`);
  const silent = given.length > 0 && o.yes === true;
  if ((!io.interactive && !silent) || io.env.BOOK_STAGE) throw new BookError('`book setup` asks questions; run it at an interactive terminal', 3);
  const before = answersOf(config);
  const answers = { ...before };
  const opened = new Set<string>();
  const made: Made = {};

  if (o.group) {
    if (!questionsOf(o.group).length || o.group === 'start') throw new BookError(`no group \`${o.group}\`; groups: ${GROUPS.map((g) => g.name).join(', ')}`);
    if (!questionsOf(o.group).some((q) => q.applies?.(answers) ?? true)) return [`the current choices ask nothing in \`${o.group}\``];
    if (given.length) {
      for (const q of given) {
        answers[q.key] = parseAnswer(q, o.given![q.option]!, io, answers);
        const note = q.after?.(io, answers[q.key]);
        if (note) io.out(note);
      }
    } else await askGroup(io, o.group, answers, made);
    opened.add(o.group);
    if (!silent && (await io.ask(`Write ${groupSummary(o.group, answers)}? [yes/no] `)).trim().toLowerCase() !== 'yes') return ['nothing changed'];
  } else if (o.onlyNew) {
    const list = newQuestions(config);
    if (!list.length) return ['no new questions'];
    for (const q of list) {
      answers[q.key] = await ask(io, q, answers, made);
      if (q.group !== 'start') opened.add(q.group);
    }
    if ((await io.ask('Write these answers? [yes/no] ')).trim().toLowerCase() !== 'yes') return ['nothing changed'];
  } else {
    listPrograms(io, config);
    if (!(await summary(io, answers, opened, made))) return ['nothing changed'];
  }

  // Keep a value that did not change exactly as the config has it, a workflow's single answers included.
  const changes: [string, unknown][] = [];
  for (const q of QUESTIONS) {
    if (same(answers[q.key], before[q.key]) || answers[q.key] === undefined) continue;
    changes.push(...writesFor(q, answers[q.key], config));
  }
  const after = structuredClone(config) as unknown as Record<string, unknown>;
  for (const [path, value] of changes) {
    const keys = path.split('.');
    let at = after;
    for (const k of keys.slice(0, -1)) at = (at[k] ??= {}) as Record<string, unknown>;
    at[keys.at(-1)!] = value;
  }
  const next = after as unknown as Config;

  // @tg: implements:: [[openspec:book-setup#Shops and early access]]
  for (const shop of config.shops.filter((s) => !next.shops.includes(s))) {
    const released = releases(root).filter((r) => r.shop === shop).at(-1);
    if (released) throw new BookError(`${shop} cannot be removed: edition ${released.edition} was released there on ${released.date.slice(0, 10)}`, 1);
  }
  if (config.early_access && !next.early_access && bookStage(root) === 'early-access') {
    throw new BookError('early access cannot be switched off while the book is in the early-access stage', 1);
  }
  if (next.early_access && !next.shops.includes('leanpub')) throw new BookError('early access needs Leanpub; change both together', 1);

  const answered = [...new Set([...config.answered, ...opened])].sort();
  if (!same(answered, config.answered)) changes.push(['answered', answered]);
  if (o.onlyNew) changes.push(['setup_version', io.version]);
  if (!changes.length) return ['nothing changed'];

  const workflowChanged = !same(config.workflow, next.workflow) || config.early_access !== next.early_access;
  if (workflowChanged) await requireAuthor(io, 'Change the workflow of this book?', 'book setup');
  const gates = gateSnapshot(root, io);
  saveMade(io, root, made);
  for (const a of next.audiences) {
    const shipped = join(PKG_ROOT, 'audiences', `${a}.md`);
    if (!existsSync(join(root, 'audiences', `${a}.md`)) && existsSync(shipped)) write(root, `audiences/${a}.md`, read(PKG_ROOT, `audiences/${a}.md`));
  }
  editConfig(root, changes);
  if (workflowChanged) {
    record(root, io, { action: 'workflow', target: 'book', to: 'recorded', from_value: { workflow: config.workflow, early_access: config.early_access }, workflow: next.workflow, early_access: next.early_access });
  }
  const now = gateSnapshot(root, io);
  const moved = [...now].filter(([id, v]) => gates.get(id) !== v).map(([id]) => id);
  return [`changed: ${changes.map(([p]) => p).join(', ')}`, ...(moved.length ? [`the next gate now asks for something else: ${moved.join(', ')}`] : [])];
}

/** Confirm a workflow or early access value that was changed in the config by hand. */
export async function confirmByHand(root: string, io: Io): Promise<boolean> {
  const config = requireConfig(root);
  const last = history(root).filter((e) => e.action === 'workflow').at(-1);
  if (!last || (same(last.workflow, config.workflow) && last.early_access === config.early_access)) return false;
  await requireAuthor(io, 'The workflow or early access in the config differs from the recorded one. Record what the config says?', 'book setup');
  record(root, io, { action: 'workflow', target: 'book', to: 'recorded', from_value: { workflow: last.workflow, early_access: last.early_access }, workflow: config.workflow, early_access: config.early_access });
  return true;
}
