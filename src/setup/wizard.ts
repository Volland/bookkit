// `book new` and `book setup`: a short start, further questions when they matter, one summary.
import { publisherHint } from '../packs/registry.js';
import { join, resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { BookError, PKG_ROOT, requireAuthor, today, type Io } from '../io.js';
import { editConfig, requireConfig, type Config } from '../config.js';
import { listProfiles, markMainReader, saveProfile } from '../profiles.js';
import { history, record } from '../history.js';
import { releases } from '../releases.js';
import { bookStage } from '../check.js';
import { checkFolder, createBook, sync } from '../book.js';
import { programList } from '../build/programs.js';
import { BOOK_NOTE, bookFiles, isPart, read, write } from '../project.js';
import { context } from '../stages.js';
import { gateOf, nextStageOf, unmet } from '../gates.js';
import { bookStages, chapterStages, DEFAULT_PUBLISHER, DEFAULT_TYPE, doneBy, flowOf, mainReviews, reached, reviewOfRule, shopsOf } from '../flows/index.js';
import { describeWorkflow } from '../flows/workflows.js';
import { newConditions } from '../flow.js';
import { setFront } from '../markdown.js';
import { answersOf, conflictIn, flowIn, groupsFor, groupSummary, questionsFor, questionsOf, QUESTIONS, reviewsFor, settled, workflowChanged, writesFor, type Answers, type Question } from './questions.js';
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
  if (q.key === 'workflow') return c.map((n) => `${n} (${describeWorkflow(n, flowIn(answers))})`).join('; ');
  return c.join(', ');
}

/** Turn what was typed or passed as an option into a value, or say what is valid. */
export function parseAnswer(q: Question, raw: string, io: Io, answers: Answers): unknown {
  const choices = q.choices?.(io, answers) ?? [];
  if (q.key === 'profile' && !choices.length) throw new BookError('there is no author profile yet; run `book new` once at a terminal without --profile and --yes, and it asks for your name and makes one');
  const valid = () => new BookError(`\`${raw}\` is not a valid ${q.option}; use ${q.kind === 'bool' ? 'yes or no' : choices.join(', ')}${q.key === 'publisher' ? publisherHint(raw) : ''}`);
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

const ownShops = (a: Answers): boolean => 'shops' in flowIn(a).publisher.groups;

const earlyAccessProblem = (a: Answers): string | null =>
  ownShops(a) && a.early_access === true && !(a.shops as string[]).includes('leanpub') ? 'Early access needs Leanpub, because KDP sells complete books only.' : null;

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
  return ownShops(a) && a.kdp_select === true && shops.includes('leanpub') && shops.includes('kdp') && ((a.editions as string[] | undefined) ?? ['kindle']).includes('kindle');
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

/** The start questions nobody answered yet; the list changes with the type and the publisher. */
async function askStart(io: Io, answers: Answers, opened: Set<string>, made: Made): Promise<void> {
  for (;;) {
    const q = questionsOf('start', answers).find((q) => answers[q.key] === undefined && (q.applies?.(answers) ?? true));
    if (!q) break;
    if (settled(q, answers)) answers[q.key] = q.def?.(answers);
    else if (q.key === 'early_access' && !(answers.shops as string[]).includes('leanpub')) answers[q.key] = false;
    else answers[q.key] = await ask(io, q, answers, made);
    if (q.key === 'reader') opened.add('reader');
    if (q.key === 'type' || q.key === 'publisher') await askConflicts(io, answers, made);
  }
  await askEarlyAccess(io, answers, made);
}

// @tg: implements:: [[openspec:book-setup#Answers the flow does not allow]]
async function askConflicts(io: Io, answers: Answers, made: Made): Promise<void> {
  for (let c = conflictIn(answers); c; c = conflictIn(answers)) {
    io.out(c.why);
    for (const k of [...c.drop, c.key]) delete answers[k];
    answers[c.key] = await ask(io, questionsOf('start', answers).find((q) => q.key === c!.key)!, answers, made);
  }
}

async function askGroup(io: Io, group: string, answers: Answers, made: Made): Promise<void> {
  for (const q of questionsOf(group, answers)) if (q.applies?.(answers) ?? true) answers[q.key] = await ask(io, q, answers, made);
  if (group === 'kdp') await askExclusivity(io, answers);
}

function listPrograms(io: Io, config: Config): void {
  io.out('Programs:');
  for (const line of programList(io, config).text) io.out(`  ${line}`);
}

const previewConfig = (answers: Answers): Config =>
  ({
    type: answers.type,
    publisher: answers.publisher,
    shops: answers.shops ?? ['leanpub', 'kdp'],
    kdp: { editions: answers.editions ?? ['paperback', 'kindle'], select: answers.kdp_select === true },
    workflow: { name: answers.workflow ?? flowIn(answers).publisher.workflows.default, reviews: reviewsFor(answers) },
    agents: { default: 'claude', roles: answers.copy_model ? { copy: answers.copy_model } : {} },
  }) as Config;

/** The summary with every answer and every later group; returns false when the author stops. */
// @tg: implements:: [[openspec:book-setup#Summary that can be changed]]
async function summary(io: Io, answers: Answers, opened: Set<string>, made: Made, onFlow: (answers: Answers) => void = () => {}): Promise<boolean> {
  for (;;) {
    const all = questionsOf('start', answers).filter((q) => q.applies?.(answers) ?? true);
    for (const q of all) answers[q.key] ??= q.def?.(answers);
    const start = all.filter((q) => !settled(q, answers));
    io.out('');
    for (const q of all.filter((q) => settled(q, answers))) io.out(`  ${q.text}: ${show(answers[q.key])}`);
    start.forEach((q, i) => io.out(`  ${i + 1}. ${q.text}: ${show(answers[q.key]) || 'open'}${q.key === 'workflow' && workflowChanged(answers) ? ' (changed)' : ''}`));
    for (const g of groupsFor(answers).filter((g) => questionsOf(g.name, answers).some((q) => q.applies?.(answers) ?? true) && (!g.optional || opened.has(g.name)))) {
      io.out(`  ${g.name} (${opened.has(g.name) ? 'answered' : 'asked later'}): ${groupSummary(g.name, answers)}`);
    }
    const raw = (await io.ask('A number changes an answer, a group name opens it, `yes` writes, `no` stops: ')).trim().toLowerCase();
    if (raw === 'yes' || raw === 'y') return true;
    if (raw === 'no' || raw === 'n' || raw === 'quit') return false;
    const q = start[Number(raw) - 1];
    if (q) {
      const was = answers[q.key];
      answers[q.key] = await ask(io, q, answers, made);
      if (q.key === 'reader') opened.add('reader');
      if ((q.key === 'type' || q.key === 'publisher') && answers[q.key] !== was) {
        await askConflicts(io, answers, made);
        onFlow(answers);
        await askConflicts(io, answers, made);
        await askStart(io, answers, opened, made);
      }
      // A newly chosen workflow takes its own answers again.
      if (q.key === 'workflow') for (const k of mainReviews(flowIn(answers))) delete answers[`${k}_review`];
      await askEarlyAccess(io, answers, made);
      await askExclusivity(io, answers);
    } else if (groupsFor(answers).some((g) => g.name === raw)) {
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
  for (const q of questionsFor(answers)) {
    if (answers[q.key] === undefined) continue;
    for (const [path, value] of writesFor(q, answers[q.key], flowIn(answers))) config[path] = value;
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

  // The type and the publisher come first in the list and decide which other options there are.
  for (const key of ['type', 'publisher', null]) for (const q of questionsFor(answers).filter((q) => (key ? q.key === key : q.key !== 'type' && q.key !== 'publisher'))) {
    const raw = o.given[q.option];
    if (raw === undefined) continue;
    // A new profile or reader can only come from the wizard.
    answers[q.key] = q.key === 'title' || q.key === 'promise' ? raw : parseAnswer(q, raw, io, answers);
    if (q.group !== 'start') opened.add(q.group);
    if (q.key === 'reader') opened.add('reader');
    const note = q.after?.(io, answers[q.key]);
    if (note) io.out(note);
  }

  const options = questionsFor(answers).map((q) => q.option);
  const foreign = Object.keys(o.given).filter((k) => !options.includes(k));
  if (foreign.length) throw new BookError(`${foreign.map((k) => `--${k}`).join(', ')}: a ${flowIn(answers).type.name} book with the publisher ${flowIn(answers).publisher.name} has no such question; nothing was created`);

  if (silent) {
    const missing = ['title', 'profile'].filter((k) => !answers[k]).map((k) => `--${k}`);
    if (missing.length) throw new BookError(`without questions the command needs ${missing.join(' and ')}; nothing was created`);
    for (const q of questionsOf('start', answers)) if (answers[q.key] === undefined) answers[q.key] = q.def?.(answers);
    const conflict = conflictIn(answers);
    if (conflict) throw new BookError(`${conflict.why} Nothing was created`);
    const problem = earlyAccessProblem(answers) ?? (selectOnLeanpub(answers) ? `${EXCLUSIVITY}; give up one of the two` : null);
    if (problem) throw new BookError(problem);
  } else {
    await askConflicts(io, answers, made);
    await askStart(io, answers, opened, made);
    if (o.full) {
      for (const g of groupsFor(answers).filter((g) => !g.optional)) {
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
    const next = nextStageOf(f, config);
    if (!next) continue;
    const kinds = gateOf(f, next, config).flatMap(({ rule }) => reviewOfRule(flowOf(config), rule) ?? []);
    out.set(f.id, JSON.stringify([next, unmet(context(root, io, f, config), next).map((u) => u.reason), kinds.map((k) => [k, doneBy(config, k)])]));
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
  return questionsFor(answers).filter((q) => newer(q.release, since) && !settled(q, answers) && (q.applies?.(answers) ?? true));
}

/** Why a book cannot take another type or publisher now. */
// @tg: implements:: [[openspec:book-setup#Late changes of type and publisher]]
function requireFlowChange(root: string, from: { type: string; publisher: string }, to: { type: string; publisher: string }): void {
  const [old, next] = [flowOf(from), flowOf(to)];
  if (old.type !== next.type) {
    const late = bookFiles(root).filter((f) => chapterStages(old.type).includes(f.stage) && reached(old.type, f.stage, 'drafted') && !isPart(f));
    if (late.length) throw new BookError(`the type cannot change from ${old.type.name} to ${next.type.name}: ${late.map((f) => `${f.id} is in ${f.stage}`).join(', ')}. Nothing changed`, 1);
  }
  if (old.publisher.format !== next.publisher.format) {
    throw new BookError(`the publisher cannot change from ${old.publisher.name} to ${next.publisher.name}: one reads chapters in ${old.publisher.format}, the other in ${next.publisher.format}. Nothing changed`, 1);
  }
}

/** The last stage both publishers have that is not after the present one. */
function stageWith(root: string, before: Config, after: Config): string {
  const old = bookStages(flowOf(before).publisher);
  const next = flowOf(after).publisher.stages(after);
  const stage = bookStage(root);
  return old.slice(0, old.indexOf(stage) + 1).filter((s) => next.includes(s)).at(-1) ?? next[0]!;
}

/** Releases stay as they are; what is new is said before the author confirms. */
// @tg: implements:: [[openspec:book-setup#State after a change of publisher]]
function sayPublisherChange(root: string, io: Io, before: Config, after: Config): void {
  const done = releases(root);
  io.out(done.length ? 'Releases so far, which stay in the record:' : 'No release so far.');
  for (const r of done) io.out(`  ${r.shop}, edition ${r.edition}, ${r.date.slice(0, 10)}`);
  const added = newConditions(before, after);
  io.out(added.length ? 'New conditions:' : 'No new conditions.');
  for (const c of added) io.out(`  ${c}`);
  const [stage, to] = [bookStage(root), stageWith(root, before, after)];
  io.out(`The book ${stage === to ? `stays in ${stage}` : `goes from ${stage} to ${to}`}; chapters keep their stages.`);
}

async function askReason(io: Io): Promise<string> {
  const reason = (await io.ask('Why does the publisher change? ')).trim();
  if (!reason) throw new BookError('a change of the publisher needs a reason; nothing changed', 1);
  return reason;
}

function movePublisher(root: string, io: Io, from: string, publisher: string, to: string, reason: string): void {
  const stage = bookStage(root);
  if (to !== stage) write(root, BOOK_NOTE, setFront(read(root, BOOK_NOTE), { stage: to, gate: 'pending', gate_checked: today(io) }));
  record(root, io, { action: 'publisher', target: 'book', from: stage, to, from_value: from, publisher, reason });
}

/** Take back who did the reviews of a publisher the book had before; their keys left the config with it. */
function restoreReviews(root: string, answers: Answers): void {
  const flow = flowIn(answers);
  const former = history(root)
    .filter((e) => e.action === 'workflow')
    .map((e) => e.from_value as { type?: string; publisher?: string; workflow?: Config['workflow']; reviewers?: Record<string, string> } | undefined)
    .filter((v) => (v?.type ?? DEFAULT_TYPE) === flow.type.name && (v?.publisher ?? DEFAULT_PUBLISHER) === flow.publisher.name && v?.reviewers)
    .at(-1);
  for (const k of mainReviews(flow)) {
    if (answers[`${k}_review`] === undefined && former?.workflow?.reviews[k]) answers[`${k}_review`] = former.workflow.reviews[k];
    if (answers[`${k}_reviewer`] === undefined && former?.reviewers?.[k]) answers[`${k}_reviewer`] = former.reviewers[k];
  }
}

/** Settings of a publisher stay in the config while another one has the book, so they count again. */
function restoreSettings(root: string, config: Config, before: Answers, answers: Answers): void {
  const { type, publisher } = { type: String(answers.type), publisher: String(answers.publisher) };
  const had = history(root).some((e) => e.action === 'workflow' && [e, e.from_value as Record<string, unknown> | undefined].some((v) => v && (v.publisher ?? DEFAULT_PUBLISHER) === publisher));
  const kept = answersOf({ ...config, type, publisher });
  // A publisher the book never had asks its own start questions.
  for (const q of questionsFor(answers).filter((q) => q.owner !== undefined || !(q.key in before))) {
    if (answers[q.key] !== undefined || kept[q.key] === undefined || (q.group === 'start' && !had)) continue;
    answers[q.key] = before[q.key] = kept[q.key];
  }
}

/** Every change from one set of answers to another, as config values; undefined removes a key. */
function changesOf(config: Config, before: Answers, answers: Answers): [string, unknown][] {
  const [old, next] = [flowIn(before), flowIn(answers)];
  const out: [string, unknown][] = [];
  // Keep a value that did not change exactly as the config has it, a workflow's single answers included.
  for (const q of questionsFor(answers)) {
    if (same(answers[q.key], before[q.key]) || answers[q.key] === undefined) continue;
    out.push(...writesFor(q, answers[q.key], next, config));
  }
  if (old.type === next.type && old.publisher === next.publisher) return out;
  const kinds = mainReviews(next);
  for (const k of mainReviews(old).filter((k) => !kinds.includes(k))) out.push([`workflow.reviews.${k}`, undefined], [`reviewers.${k}`, undefined]);
  const who = reviewsFor(answers);
  return [...out.filter(([p]) => !kinds.some((k) => p === `workflow.reviews.${k}`)), ...kinds.filter((k) => who[k] !== config.workflow.reviews[k]).map((k): [string, unknown] => [`workflow.reviews.${k}`, who[k]])];
}

function withChanges(config: Config, changes: [string, unknown][]): Config {
  const after = structuredClone(config) as unknown as Record<string, unknown>;
  for (const [path, value] of changes) {
    const keys = path.split('.');
    let at = after;
    for (const k of keys.slice(0, -1)) at = (at[k] ??= {}) as Record<string, unknown>;
    if (value === undefined) delete at[keys.at(-1)!];
    else at[keys.at(-1)!] = value;
  }
  return after as unknown as Config;
}

/** The summary of an existing book. Only confirmed changes are written; no chapter or stage changes. */
// @tg: implements:: [[openspec:book-setup#Change the setup later]]
// @tg: implements:: [[openspec:book-setup#New questions reach existing books]]
export async function setup(root: string, io: Io, o: SetupOptions = {}): Promise<string[]> {
  const config = requireConfig(root);
  const before = answersOf(config);
  const given = questionsOf(o.group ?? '', before).filter((q) => o.given?.[q.option] !== undefined);
  if (Object.keys(o.given ?? {}).length && !given.length) throw new BookError(`name the group of the option: ${BY_OPTION.map((g) => `book setup ${g}`).join(', ')}`);
  const silent = given.length > 0 && o.yes === true;
  if ((!io.interactive && !silent) || io.env.BOOK_STAGE) throw new BookError('`book setup` asks questions; run it at an interactive terminal', 3);
  const answers = { ...before };
  const opened = new Set<string>();
  const made: Made = {};

  if (o.group) {
    if (!groupsFor(answers).some((g) => g.name === o.group)) throw new BookError(`no group \`${o.group}\`; groups: ${groupsFor(answers).map((g) => g.name).join(', ')}`);
    if (!questionsOf(o.group, answers).some((q) => q.applies?.(answers) ?? true)) return [`the current choices ask nothing in \`${o.group}\``];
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
    const onFlow = (a: Answers): void => {
      const to = { type: String(a.type), publisher: String(a.publisher) };
      requireFlowChange(root, config, to);
      restoreReviews(root, a);
      restoreSettings(root, config, before, a);
      if (to.publisher !== config.publisher) sayPublisherChange(root, io, config, withChanges(config, changesOf(config, before, a)));
    };
    if (!(await summary(io, answers, opened, made, onFlow))) return ['nothing changed'];
  }

  const changes = changesOf(config, before, answers);
  const next = withChanges(config, changes);

  // @tg: implements:: [[openspec:book-setup#Shops and early access]]
  for (const shop of config.shops.filter((s) => !next.shops.includes(s))) {
    const released = releases(root).filter((r) => r.shop === shop).at(-1);
    if (released) throw new BookError(`${shop} cannot be removed: edition ${released.edition} was released there on ${released.date.slice(0, 10)}`, 1);
  }
  const stage = bookStage(root);
  if (config.early_access && !next.early_access && config.publisher === next.publisher && !flowOf(next).publisher.stages(next).includes(stage)) {
    throw new BookError(`early access cannot be switched off while the book is in the ${stage} stage`, 1);
  }
  if (next.early_access && shopsOf(next).length && !next.shops.includes('leanpub')) throw new BookError('early access needs Leanpub; change both together', 1);

  const answered = [...new Set([...config.answered, ...opened])].sort();
  if (!same(answered, config.answered)) changes.push(['answered', answered]);
  if (o.onlyNew) changes.push(['setup_version', io.version]);
  if (!changes.length) return ['nothing changed'];

  const publisherChanged = config.publisher !== next.publisher;
  const flowChanged = publisherChanged || config.type !== next.type;
  const recorded = flowChanged || !same(config.workflow, next.workflow) || config.early_access !== next.early_access;
  if (recorded) await requireAuthor(io, publisherChanged ? `Change the publisher of this book from ${config.publisher} to ${next.publisher}?` : `Change the ${flowChanged ? 'type' : 'workflow'} of this book?`, 'book setup');
  const reason = publisherChanged ? await askReason(io) : '';
  const to = stageWith(root, config, next);
  const gates = gateSnapshot(root, io);
  saveMade(io, root, made);
  for (const a of next.audiences) {
    const shipped = join(PKG_ROOT, 'audiences', `${a}.md`);
    if (!existsSync(join(root, 'audiences', `${a}.md`)) && existsSync(shipped)) write(root, `audiences/${a}.md`, read(PKG_ROOT, `audiences/${a}.md`));
  }
  if (config.audiences[0] !== next.audiences[0]) markMainReader(root, next.audiences);
  editConfig(root, changes);
  if (recorded) recordFlow(root, io, config, next, flowChanged ? { reviewers: config.reviewers } : {});
  if (publisherChanged) movePublisher(root, io, config.publisher, next.publisher, to, reason);
  const now = gateSnapshot(root, io);
  const moved = [...now].filter(([id, v]) => gates.get(id) !== v).map(([id]) => id);
  return [`changed: ${changes.map(([p]) => p).join(', ')}`, ...(moved.length ? [`the next gate now asks for something else: ${moved.join(', ')}`] : [])];
}

type Recorded = Pick<Config, 'type' | 'publisher' | 'workflow' | 'early_access'>;
const settings = (c: Recorded): Recorded => ({ type: c.type, publisher: c.publisher, workflow: c.workflow, early_access: c.early_access });

// @tg: implements:: [[openspec:book-setup#Recorded workflow changes]]
function recordFlow(root: string, io: Io, from: Recorded, to: Recorded, more: Record<string, unknown> = {}): void {
  record(root, io, { action: 'workflow', target: 'book', to: 'recorded', from_value: { ...settings(from), ...more }, ...settings(to) });
}

/** Confirm a type, publisher, workflow or early access value that was changed in the config by hand. */
export async function confirmByHand(root: string, io: Io): Promise<boolean> {
  const config = requireConfig(root);
  const event = history(root).filter((e) => e.action === 'workflow').at(-1);
  if (!event) return false;
  // A record of a release before 0.3.0 names neither type nor publisher.
  const last = { type: DEFAULT_TYPE, publisher: DEFAULT_PUBLISHER, ...event } as unknown as Recorded;
  if (same(settings(last), settings(config))) return false;
  requireFlowChange(root, last, config);
  const before = { ...config, ...settings(last) } as Config;
  const publisherChanged = last.publisher !== config.publisher;
  if (publisherChanged && io.interactive) sayPublisherChange(root, io, before, config);
  await requireAuthor(io, `The ${publisherChanged ? 'publisher' : last.type !== config.type ? 'type' : 'workflow or early access'} in the config differs from the recorded one. Record what the config says?`, 'book setup');
  const reason = publisherChanged ? await askReason(io) : '';
  const to = stageWith(root, before, config);
  recordFlow(root, io, last, config);
  if (publisherChanged) movePublisher(root, io, last.publisher, config.publisher, to, reason);
  return true;
}
