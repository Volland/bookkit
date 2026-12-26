// Moving chapters and the book from idea to publication, one checked and recorded step at a time.
import { neededCoverProblems } from './cover/cover.js';
import { permissionProblems } from './publish/permissions.js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { requireConfig, type Config } from './config.js';
import { doneBy, flowOf, flowReviews, FIRST_BOOK_STAGE, LAST_STAGE, milestoneStage, reached, reviewName, type Rule } from './flows/index.js';
import { formatOf } from './formats/index.js';
import { REVIEWS } from './review/register.js';
import { BookError, requireAuthor, today, type Io } from './io.js';
import { setFront } from './markdown.js';
import { BOOK_NOTE, read, requireFile, write, type BookFile } from './project.js';
import { acceptedText, eventsFor, history, readSnapshot, record, snapshot, stillFinal, type Event } from './history.js';
import { isAuthorName, isStaged, nextStageOf, outlinePath, primaryAudience, reviewWords, stagedFiles, stagesOf, todoMarkers, unmet, type Ctx, type Missing, type Unmet } from './gates.js';
import { loadProfile, findAudience } from './profiles.js';
import { allReviews, describeFinding, isCurrent, requireReview, reviewerNote, reviewsOf, unsettled, updateStatus, writeReview } from './reviews.js';
import { bookStage, check } from './check.js';
import { releases } from './releases.js';
import { build, OUT, outputName, validateEpub, type Target } from './build/index.js';

export function context(root: string, io: Io, file: BookFile, config = requireConfig(root)): Ctx {
  return { root, io, config, file, author: loadProfile(io, config.author).name };
}

function setStage(root: string, path: string, stage: string, gate?: string, today_?: string, overrides?: string[]): void {
  write(root, path, setFront(read(root, path), {
    stage,
    ...(gate ? { gate, gate_checked: today_ } : {}),
    ...(overrides ? { overrides } : {}),
  }));
}

const overrideList = (data: Record<string, unknown>): string[] => (Array.isArray(data.overrides) ? data.overrides.map(String) : []);

const nextOverrideId = (root: string): string => `ov-${history(root).filter((e) => e.action === 'override').length + 1}`;

export interface Advanced {
  from: string;
  to: string;
  overridden: string[];
}

/** One stage forward when the gate passes; with --force only for the author, with a reason. */
// @tg: implements:: [[openspec:stage-gates#Recorded overrides]]
export async function advance(root: string, io: Io, ref: string, o: { force?: boolean; reason?: string } = {}): Promise<Advanced> {
  if (o.force && !o.reason?.trim()) throw new BookError('--force needs --reason "why the gate may be passed"');
  const file = requireFile(root, ref);
  const config = requireConfig(root);
  const stages = stagesOf(file, config);
  if (!stages.length) throw new BookError(`${file.path} is a part and has no stage`, 1);
  const at = stages.indexOf(file.stage);
  const recorded = eventsFor(root, file.path).filter((e) => e.to).at(-1)?.to;
  if (recorded === undefined) throw new BookError(`${file.path} has no history; run \`book add ${file.id}\``, 1);
  if (recorded !== file.stage || at < 0) throw new BookError(`${file.path} says stage ${file.stage} and the history says ${recorded}; restore \`stage: ${recorded}\``, 1);
  const to = nextStageOf(file, config);
  if (!to) throw new BookError(`${file.id} is already ${file.stage}`, 1);
  const ctx = context(root, io, file, config);
  const failed = unmet(ctx, to);
  if (failed.length && !o.force) {
    throw new BookError([`${file.id} stays in ${file.stage}; to reach ${to}:`, ...failed.map((f) => `  - ${f.reason}`)].join('\n'), 1);
  }
  const overridden = failed.map((f) => f.reason);
  let overrides = overrideList(file.data);
  // Forcing is the author's act, whether or not anything turns out to be unmet.
  if (o.force) await requireAuthor(io, `Move ${file.id} to ${to} although ${failed.length} condition(s) are unmet?`, `book advance ${file.id} --force --reason "..."`);
  if (failed.length) {
    record(root, io, { action: 'override', target: file.path, id: nextOverrideId(root), stage: to, reason: o.reason, conditions: overridden });
    overrides = [...overrides, `${today(io)} to ${to}: ${o.reason}`];
  }
  const gate = failed.length ? 'overridden' : 'passed';
  setStage(root, file.path, to, gate, today(io), overrides.length ? overrides : undefined);
  record(root, io, { action: 'advance', target: file.path, from: file.stage, to, gate, fingerprint: snapshot(root, read(root, file.path)) });
  return { from: file.stage, to, overridden };
}

/** The outline while the chapter is in outline, otherwise its current text. */
// @tg: implements:: [[openspec:stage-gates#What an approval covers]]
export async function approve(root: string, io: Io, ref: string): Promise<string> {
  const file = requireFile(root, ref);
  const config = requireConfig(root);
  if (!stagesOf(file, config).length) throw new BookError(`${file.path} is a part and needs no approval`, 1);
  const outline = file.stage === 'outline';
  const target = outline ? outlinePath(root, file) : file.path;
  if (!target) throw new BookError(`${file.id} has no outline note in notes/outlines/`, 1);
  const what = outline ? 'outline' : nextStageOf(file, config) === LAST_STAGE ? 'final' : 'text';
  await requireAuthor(io, `Approve the ${outline ? 'outline' : 'text'} of ${file.id} as it is now?`, `book approve ${file.id}`);
  record(root, io, { action: 'approve', target, what, stage: file.stage, fingerprint: snapshot(root, read(root, target)) });
  return outline ? 'outline' : 'text';
}

export async function confirmReview(root: string, io: Io, ref: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new BookError('--reason says why the review still holds');
  const review = requireReview(root, ref);
  const targets = review.reviewed.map((r) => r.target).filter((t) => existsSync(join(root, t)));
  await requireAuthor(io, `The text changed since ${review.by} read it. Confirm that ${review.id} still holds?`, `book confirm ${review.id} --reason "..."`);
  for (const target of targets) {
    record(root, io, { action: 'confirm', target, review: review.id, reason, fingerprint: snapshot(root, read(root, target)) });
  }
}

export function pendingOverrides(root: string): Event[] {
  const all = history(root);
  const done = new Set(all.filter((e) => e.action === 'confirm-override').map((e) => e.id));
  return all.filter((e) => e.action === 'override' && !done.has(e.id));
}

export async function confirmOverride(root: string, io: Io, id: string): Promise<void> {
  const found = pendingOverrides(root).find((e) => e.id === id);
  if (!found) throw new BookError(`no unconfirmed override \`${id}\``, 1);
  await requireAuthor(io, `Override ${id} on ${found.target} (${String(found.reason)}). Publish it that way?`, `book confirm --override ${id}`);
  record(root, io, { action: 'confirm-override', target: found.target, id });
}

export function back(root: string, io: Io, ref: string, reason: string, to?: string): { from: string; to: string } {
  if (!reason?.trim()) throw new BookError('--reason says why the chapter goes back');
  const file = requireFile(root, ref);
  const stages = stagesOf(file, requireConfig(root));
  const at = stages.indexOf(file.stage);
  if (at < 1) throw new BookError(`${file.id} is in ${file.stage || 'no stage'} and cannot go back`, 1);
  const target = to ?? stages[at - 1]!;
  const toAt = stages.indexOf(target);
  if (toAt < 0 || toAt >= at) throw new BookError(`--to must be a stage before ${file.stage}: ${stages.slice(0, at).join(', ')}`);
  setStage(root, file.path, target, 'pending', today(io));
  record(root, io, { action: 'back', target: file.path, from: file.stage, to: target, reason });
  return { from: file.stage, to: target };
}

/** The passages that differ, paragraph by paragraph. */
export function changedPassages(before: string, after: string): string[] {
  const split = (s: string) => s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const a = split(before);
  const b = split(after);
  const inA = new Set(a);
  const inB = new Set(b);
  return [...a.filter((p) => !inB.has(p)).map((p) => `- ${p}`), ...b.filter((p) => !inA.has(p)).map((p) => `+ ${p}`)];
}

/** Accept a small change to a final chapter of a book in a stage its publisher opens for it. */
// @tg: implements:: [[openspec:stage-gates#Corrections to a finished book]]
export async function correct(root: string, io: Io, ref: string, reason: string): Promise<void> {
  if (!reason?.trim()) throw new BookError('--reason says what was corrected');
  const file = requireFile(root, ref);
  const stage = bookStage(root);
  const config = requireConfig(root);
  const open = flowOf(config).publisher.corrections;
  if (!open.includes(stage)) {
    throw new BookError(`corrections are for a book in ${open.join(' or ') || 'no stage of this publisher'}; this one is in ${stage}. Use \`book back ${file.id} --reason "..."\``, 1);
  }
  if (file.stage !== LAST_STAGE) throw new BookError(`${file.id} is not final`, 1);
  const accepted = acceptedText(root, file.path);
  if (stillFinal(root, file)) throw new BookError(`${file.id} has not changed`, 1);
  const bad = check(root, io).filter((f) => f.level === 'error' && f.file === file.path && f.code !== 'final-changed');
  const todo = todoMarkers(file.text);
  if (bad.length || todo.length) {
    throw new BookError(['the check does not pass:', ...bad.map((f) => `  - ${f.message}`), ...(todo.length ? [`  - TODO markers on line ${todo.join(', ')}`] : [])].join('\n'), 1);
  }
  const before = (accepted && readSnapshot(root, accepted)) ?? '';
  for (const p of changedPassages(before, formatOf(config).text(file.text))) io.out(p);
  await requireAuthor(io, `Accept this change to ${file.id} without a new ${flowOf(config).type.outsideEditor} review?`, `book correct ${file.id} --reason "..."`);
  record(root, io, { action: 'correct', target: file.path, reason, fingerprint: snapshot(root, file.text) });
}

export function chapterHistory(root: string, ref: string): Event[] {
  if (ref === 'book') return eventsFor(root, 'book');
  const file = requireFile(root, ref);
  const outline = outlinePath(root, file);
  return history(root).filter((e) => e.target === file.path || e.target === outline);
}

// ---------------------------------------------------------------- reviews by people

const named = (list: string[]): string => list.join(', ') || 'none';

/** The registered entry of a review this book has, or an error that names the ones it has. */
export function requireReviewKind(config: Config, role: string) {
  const flow = flowOf(config);
  const main = flowReviews(flow);
  if (!main.includes(role)) throw new BookError(`--as must be one of ${named(main)}: the reviews of a ${flow.type.name} book with the publisher ${flow.publisher.name}`);
  return REVIEWS[role]!;
}

/** Reviews of this book that read the whole of it, or one chapter. */
export const reviewsWithScope = (config: Config, scope: 'chapter' | 'book'): string[] => flowReviews(flowOf(config)).filter((k) => REVIEWS[k]?.scope === scope);

/**
 * Open a review note for a person: the tool writes what a person cannot, the fingerprint. Without
 * a chapter the note is about every file that has a stage.
 */
// @tg: implements:: [[openspec:stage-gates#Review written by a person]]
// @tg: implements:: [[openspec:stage-gates#Whole book read by a person]]
export function openReview(root: string, io: Io, ref: string | null, o: { role: string; by: string; reader?: string }): string {
  const config = requireConfig(root);
  const kind = requireReviewKind(config, o.role);
  if (!ref && kind.scope !== 'book') throw new BookError(`the ${o.role} review reads one chapter; the whole book is read as ${named(reviewsWithScope(config, 'book'))}`);
  if (ref && kind.scope === 'book') throw new BookError(`${o.role} reads the whole book: book review --book --as ${o.role} --by "${o.by}"`);
  const files = ref ? [requireFile(root, ref)] : stagedFiles(root).filter((f) => f.exists);
  if (!files.length) throw new BookError('the book has no chapter to read', 1);
  const audience = o.reader ?? (kind.audience === 'each' ? (primaryAudience({ root, config }) ?? undefined) : undefined);
  if (audience && !findAudience(root, audience)) throw new BookError(`no audience \`${audience}\` in audiences/`);
  return writeReview(
    root,
    {
      role: o.role,
      by: reviewerNote(root, o.by),
      status: 'in-progress',
      audience,
      chapters: files.map((f) => ({ path: f.path, fingerprint: snapshot(root, f.text) })),
    },
    today(io),
  );
}

export async function finishReview(root: string, io: Io, ref: string, o: { role?: string; by?: string } = {}): Promise<string> {
  let id = ref;
  if (o.role) {
    const file = requireFile(root, ref);
    const open = reviewsOf(root, file.path).filter((r) => r.role === o.role && r.status === 'in-progress' && (!o.by || r.by === o.by));
    if (open.length !== 1) throw new BookError(open.length ? 'several open reviews; name one by its id' : `no open ${o.role} review of ${file.id}`, 1);
    id = open[0]!.id;
  }
  const review = requireReview(root, id);
  await requireAuthor(io, `Mark the ${review.role} review ${review.id} by ${review.by} as finished?`, `book review ${review.id} --finish`);
  updateStatus(root, review, 'open');
  for (const r of review.reviewed) record(root, io, { action: 'review-finished', target: r.target, review: review.id, by: review.by });
  return review.path;
}

// ---------------------------------------------------------------- the book

export interface Need {
  target: Target;
  /** The cover this format needs. */
  cover?: 'wrap' | 'kindle' | 'leanpub';
}

/** What a shop needs, in one table that the gate, the cover check and the program list read. */
export function formatsFor(config: Config): Need[] {
  const out: Need[] = [];
  if (config.shops.includes('leanpub')) out.push({ target: 'leanpub', cover: 'leanpub' });
  if (config.shops.includes('kdp')) out.push(...editionFormats(config));
  return out;
}

// @tg: implements:: [[openspec:stage-gates#Gates follow the editions]]
function editionFormats(config: Config): Need[] {
  const out: Need[] = [];
  if (config.kdp.editions.includes('paperback')) out.push({ target: 'print', cover: 'wrap' });
  if (config.kdp.editions.includes('kindle')) out.push({ target: 'epub', cover: 'kindle' });
  return out;
}

export interface BookCondition {
  /** Left to `book advance --book`: it builds files, or its answer comes from there. */
  onAdvance?: boolean;
  /** A question the author answers after every check passed. */
  confirm?: (to: string) => string;
  /** What `book flow` prints for it. */
  says(config: Config, given: Record<string, unknown>): string;
  check(root: string, io: Io, config: Config, given: Record<string, unknown>): Missing[];
}

/** Reasons that go away with the steps of the chapters. */
const waits = (reasons: string[]): Missing[] => reasons.map((reason) => ({ reason, actor: 'author', command: null }));
const byAuthor = (reasons: string[], command: string): Missing[] => reasons.map((reason) => ({ reason, actor: 'author', command }));

const finalFiles: BookCondition = {
  says: () => 'every file final and unchanged',
  check: (root) =>
    waits(
      stagedFiles(root)
        .filter((f) => !stillFinal(root, f))
        .map((f) => (f.stage === LAST_STAGE ? `${f.id} changed after it was final` : `${f.id} is in ${f.stage}`)),
    ),
};

/** How many chapters early readers need, counted by the milestone of the book type. */
const earlyChapters: BookCondition = {
  says: (config) => `${config.gates.early_access_chapters} chapter${config.gates.early_access_chapters === 1 ? '' : 's'} in ${milestoneStage(flowOf(config).type, 'readable')} or later`,
  check(root, _io, config) {
    const { type } = flowOf(config);
    const ready = stagedFiles(root).filter((f) => isStaged(f) && reached(type, f.stage, 'readable') && (f.stage !== LAST_STAGE || stillFinal(root, f))).length;
    const need = config.gates.early_access_chapters;
    return waits(ready >= need ? [] : [`${ready} of ${need} chapters are in ${milestoneStage(type, 'readable')} or later`]);
  },
};

/** One settled reading of the whole book as it is now, by somebody else or by an agent where that is allowed. */
// @tg: implements:: [[openspec:stage-gates#Whole book read by a person]]
const bookReview: BookCondition = {
  says: (config, given) => reviewWords(config, given, ' of the whole book'),
  check(root, io, config, given) {
    const flow = flowOf(config);
    const kind = reviewName(flow, String(given.kind));
    const files = stagedFiles(root).filter((f) => f.exists);
    const person = doneBy(config, kind) === 'person';
    const ctx = { ...context(root, io, files[0]!, config) };
    const all = allReviews(root).filter((r) => r.role === kind);
    const open = all.find((r) => r.status === 'in-progress');
    const next: Omit<Missing, 'reason'> = open
      ? { actor: 'author', command: `book review ${open.id} --finish`, since: String(open.data.received ?? '') }
      : person
        ? { actor: 'author', command: `book review --book --as ${kind} --by "${config.reviewers[kind] || '<name>'}"` }
        : { actor: 'agent', command: `book review --book --as ${kind}` };
    const why: string[] = [];
    for (const r of all) {
      const stale = files.filter((f) => !isCurrent(root, r, f)).map((f) => f.id);
      const bad =
        r.status === 'in-progress' ? 'is not finished'
        : stale.length ? `has not read ${stale.join(', ')} as it is now`
        // A reading of the whole book is there for other eyes, so the author's own never counts.
        : !r.agent && isAuthorName(ctx, r.by) ? 'was written by the author; another reader is needed'
        : r.agent && person ? "is by an agent, so a person's review is missing"
        : null;
      if (bad) why.push(`${kind} review ${r.id} ${bad}`);
      else {
        const left = unsettled(r);
        if (!left.length) return [];
        return left.map((o) => ({ reason: `${kind} review ${r.id}: ${describeFinding(o.finding)} is ${o.why}`, actor: 'author', command: `book triage ${files.find((f) => f.path === o.finding.target)?.id ?? '<chapter>'}` }));
      }
    }
    return (why.length ? why : [`no ${kind} review of the whole book`]).map((reason) => ({ reason, ...next }));
  },
};

const covers: BookCondition = {
  says: () => 'the covers the files need',
  onAdvance: true,
  check: (root, io, config) => byAuthor(neededCoverProblems(root, io, config).flatMap((c) => c.problems), 'book cover check'),
};

/** Every file the shops need, built and validated. */
const validFiles: BookCondition = {
  says: () => 'every file built and valid',
  onAdvance: true,
  check: (root, io, config) => byAuthor(fileProblems(root, io, config), 'book build all'),
};

function fileProblems(root: string, io: Io, config: Config): string[] {
  const targets = formatsFor(config).map((n) => n.target);
  if (targets.includes('epub') && io.programs.version('epubcheck') === null) {
    return ['epubcheck is not installed, so the EPUB cannot be validated (brew install epubcheck)'];
  }
  try {
    build(root, io, targets);
  } catch (e) {
    return [(e as Error).message];
  }
  if (targets.includes('epub')) {
    const bad = validateEpub(io, join(root, OUT, outputName(config, 'epub')));
    if (bad) return [`the EPUB does not validate: ${bad}`];
  }
  return [];
}

// @tg: implements:: [[openspec:stage-gates#Permissions condition]]
const permissions: BookCondition = { says: () => 'permission for quoted material', onAdvance: true, check: (root) => byAuthor(permissionProblems(root), 'book check') };

const confirmedOverrides: BookCondition = {
  says: () => 'every override confirmed',
  onAdvance: true,
  check: (root) =>
    pendingOverrides(root).map((e) => ({
      reason: `override ${e.id} on ${e.target} needs confirmation: "${String(e.reason)}" (book confirm --override ${e.id})`,
      actor: 'author',
      command: `book confirm --override ${e.id}`,
      since: e.date,
    })),
};

const released: BookCondition = {
  says: () => 'a release of the complete book',
  onAdvance: true,
  check(root, _io, config) {
    const done = releases(root).some((r) => r.complete && r.edition === config.publication.edition);
    return byAuthor(done ? [] : [`no shop has a release of the complete book in edition ${config.publication.edition}; run \`book release <shop>\``], 'book release <shop>');
  },
};

/** Every condition a book gate can name. */
// @tg: implements:: [[openspec:book-flows#Steps of a book gate]]
export const BOOK_CONDITIONS: Record<string, BookCondition> = {
  'early-chapters': earlyChapters,
  'final-files': finalFiles,
  'book-review': bookReview,
  covers,
  overrides: confirmedOverrides,
  permissions,
  'valid-files': validFiles,
  release: released,
  'author-confirms': { says: () => "the author's confirmation", onAdvance: true, confirm: (to) => `Mark the book as ${to}?`, check: () => [] },
};

export const bookGate = (config: Config, to: string): { rule: Rule; condition: BookCondition }[] =>
  (flowOf(config).publisher.gates[to] ?? []).map((rule) => {
    const condition = BOOK_CONDITIONS[rule.use];
    if (!condition) throw new Error(`no condition ${rule.use}`);
    return { rule, condition };
  });

/** What the gate to a book stage misses; `now` leaves out what only `book advance --book` checks. */
export const bookUnmet = (root: string, io: Io, config: Config, to: string, now = false): Unmet[] =>
  bookGate(config, to)
    .filter(({ condition }) => !(now && condition.onAdvance))
    .flatMap(({ rule, condition }) => condition.check(root, io, config, rule.with ?? {}).map((m) => ({ id: rule.use, ...m })));

export function nextBookStage(stage: string, config: Config): string | undefined {
  const ladder = flowOf(config).publisher.stages(config);
  return ladder[ladder.indexOf(stage) + 1];
}

export async function advanceBook(root: string, io: Io, o: { force?: boolean; reason?: string; to?: string } = {}): Promise<Advanced> {
  if (o.force && !o.reason?.trim()) throw new BookError('--force needs --reason "why the gate may be passed"');
  const config = requireConfig(root);
  const stage = bookStage(root);
  const recorded = eventsFor(root, 'book').filter((e) => e.to && e.action !== 'workflow').at(-1)?.to ?? FIRST_BOOK_STAGE;
  if (recorded !== stage) throw new BookError(`book.md says ${stage} and the history says ${recorded}; restore \`stage: ${recorded}\``, 1);
  const to = nextBookStage(stage, config);
  if (!to) throw new BookError(`the book is already ${stage}`, 1);
  if (o.to && o.to !== to) throw new BookError(`from ${stage} the next stage is ${to}`, 1);
  const failed = bookUnmet(root, io, config, to);
  if (failed.length && !o.force) throw new BookError([`the book stays in ${stage}; to reach ${to}:`, ...failed.map((f) => `  - ${f.reason}`)].join('\n'), 1);
  const overridden = failed.map((f) => f.reason);
  const questions = bookGate(config, to).flatMap(({ condition }) => condition.confirm?.(to) ?? []);
  for (const q of questions) await requireAuthor(io, q, 'book advance --book');
  if (o.force && !questions.length) await requireAuthor(io, `Move the book to ${to} although ${failed.length} condition(s) are unmet?`, 'book advance --book --force --reason "..."');
  const data: Record<string, unknown> = { stage: to, gate: failed.length ? 'overridden' : 'passed', gate_checked: today(io) };
  if (failed.length) {
    record(root, io, { action: 'override', target: 'book', id: nextOverrideId(root), stage: to, reason: o.reason, conditions: overridden });
  }
  write(root, BOOK_NOTE, setFront(read(root, BOOK_NOTE), data));
  record(root, io, { action: 'advance', target: 'book', from: stage, to, gate: failed.length ? 'overridden' : 'passed' });
  return { from: stage, to, overridden };
}
