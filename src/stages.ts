// Moving chapters and the book from idea to publication, one checked and recorded step at a time.
import { neededCoverProblems } from './cover/cover.js';
import { permissionProblems } from './publish/permissions.js';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { requireConfig, type Config, type ReviewKind } from './config.js';
import { BookError, requireAuthor, today, type Io } from './io.js';
import { cleanText, setFront } from './markdown.js';
import { BOOK_NOTE, read, requireFile, write, type BookFile } from './project.js';
import { acceptedText, eventsFor, history, readSnapshot, record, snapshot, stillFinal, type Event } from './history.js';
import { isStaged, outlinePath, stagedFiles, stagesOf, todoMarkers, unmet, type Ctx, type Stage } from './gates.js';
import { loadProfile, findAudience } from './profiles.js';
import { requireReview, reviewerNote, reviewsOf, updateStatus, writeReview } from './reviews.js';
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
// @tg: implements:: [[openspec:stage-gates#Chapter stages]]
// @tg: implements:: [[openspec:stage-gates#Recorded overrides]]
export async function advance(root: string, io: Io, ref: string, o: { force?: boolean; reason?: string } = {}): Promise<Advanced> {
  if (o.force && !o.reason?.trim()) throw new BookError('--force needs --reason "why the gate may be passed"');
  const file = requireFile(root, ref);
  const stages = stagesOf(file);
  if (!stages.length) throw new BookError(`${file.path} is a part and has no stage`, 1);
  const at = stages.indexOf(file.stage as Stage);
  const recorded = eventsFor(root, file.path).filter((e) => e.to).at(-1)?.to;
  if (recorded === undefined) throw new BookError(`${file.path} has no history; run \`book add ${file.id}\``, 1);
  if (recorded !== file.stage || at < 0) throw new BookError(`${file.path} says stage ${file.stage} and the history says ${recorded}; restore \`stage: ${recorded}\``, 1);
  const to = stages[at + 1];
  if (!to) throw new BookError(`${file.id} is already ${file.stage}`, 1);
  const ctx = context(root, io, file);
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
  if (!stagesOf(file).length) throw new BookError(`${file.path} is a part and needs no approval`, 1);
  const outline = file.stage === 'outline';
  const target = outline ? outlinePath(root, file) : file.path;
  if (!target) throw new BookError(`${file.id} has no outline note in notes/outlines/`, 1);
  const what = outline ? 'outline' : file.stage === 'editorial' || (!isStaged(file) && file.stage === 'draft') ? 'final' : 'text';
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
  const stages = stagesOf(file);
  const at = stages.indexOf(file.stage as Stage);
  if (at < 1) throw new BookError(`${file.id} is in ${file.stage || 'no stage'} and cannot go back`, 1);
  const target = (to ?? stages[at - 1]!) as Stage;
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

/** Accept a small change to a final chapter of a book in production or published. */
// @tg: implements:: [[openspec:stage-gates#Corrections to a finished book]]
export async function correct(root: string, io: Io, ref: string, reason: string): Promise<void> {
  if (!reason?.trim()) throw new BookError('--reason says what was corrected');
  const file = requireFile(root, ref);
  const stage = bookStage(root);
  if (stage !== 'production' && stage !== 'published') {
    throw new BookError(`corrections are for a book in production or published; this one is in ${stage}. Use \`book back ${file.id} --reason "..."\``, 1);
  }
  if (file.stage !== 'final') throw new BookError(`${file.id} is not final`, 1);
  const accepted = acceptedText(root, file.path);
  if (stillFinal(root, file)) throw new BookError(`${file.id} has not changed`, 1);
  const bad = check(root, io).filter((f) => f.level === 'error' && f.file === file.path && f.code !== 'final-changed');
  const todo = todoMarkers(file.text);
  if (bad.length || todo.length) {
    throw new BookError(['the check does not pass:', ...bad.map((f) => `  - ${f.message}`), ...(todo.length ? [`  - TODO markers on line ${todo.join(', ')}`] : [])].join('\n'), 1);
  }
  const before = (accepted && readSnapshot(root, accepted)) ?? '';
  for (const p of changedPassages(before, cleanText(file.text))) io.out(p);
  await requireAuthor(io, `Accept this change to ${file.id} without a new editorial review?`, `book correct ${file.id} --reason "..."`);
  record(root, io, { action: 'correct', target: file.path, reason, fingerprint: snapshot(root, file.text) });
}

export function chapterHistory(root: string, ref: string): Event[] {
  if (ref === 'book') return eventsFor(root, 'book');
  const file = requireFile(root, ref);
  const outline = outlinePath(root, file);
  return history(root).filter((e) => e.target === file.path || e.target === outline);
}

// ---------------------------------------------------------------- reviews by people

export const PERSON_ROLES: ReviewKind[] = ['technical', 'beta', 'editorial'];

/** Open a review note for a person: the tool writes what a person cannot, the fingerprint. */
// @tg: implements:: [[openspec:stage-gates#Review written by a person]]
export function openReview(root: string, io: Io, ref: string, o: { role: string; by: string; reader?: string; extraRoles?: string[] }): string {
  const roles = [...PERSON_ROLES, ...(o.extraRoles ?? [])];
  if (!roles.includes(o.role as ReviewKind)) throw new BookError(`--as must be one of ${roles.join(', ')}`);
  const config = requireConfig(root);
  const file = requireFile(root, ref);
  let audience = o.reader;
  if (!audience && o.role === 'beta') {
    audience = config.audiences.find((a) => {
      const f = findAudience(root, a);
      return f !== null && !/^priority:\s*secondary/m.test(readFileSync(f, 'utf8'));
    });
  }
  if (audience && !findAudience(root, audience)) throw new BookError(`no audience \`${audience}\` in audiences/`);
  return writeReview(
    root,
    {
      role: o.role,
      by: reviewerNote(root, o.by),
      status: 'in-progress',
      audience,
      chapters: [{ path: file.path, fingerprint: snapshot(root, file.text) }],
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

export type BookStage = 'concept' | 'early-access' | 'complete' | 'production' | 'published';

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
  id: string;
  check(root: string, io: Io, config: Config): string[];
}

const finalFiles: BookCondition = {
  id: 'final-files',
  check: (root) =>
    stagedFiles(root)
      .filter((f) => !stillFinal(root, f))
      .map((f) => (f.stage === 'final' ? `${f.id} changed after it was final` : `${f.id} is in ${f.stage}`)),
};

const covers: BookCondition = {
  id: 'covers',
  check: (root, io, config) => neededCoverProblems(root, io, config).flatMap((c) => c.problems),
};

const validFiles: BookCondition = {
  id: 'valid-files',
  check(root, io, config) {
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
  },
};

// @tg: implements:: [[openspec:stage-gates#Permissions condition]]
const permissions: BookCondition = { id: 'permissions', check: (root) => permissionProblems(root) };

const confirmedOverrides: BookCondition = {
  id: 'overrides',
  check: (root) => pendingOverrides(root).map((e) => `override ${e.id} on ${e.target} needs confirmation: "${String(e.reason)}" (book confirm --override ${e.id})`),
};

// @tg: implements:: [[openspec:stage-gates#Book gate conditions]]
export const BOOK_GATES: Record<Exclude<BookStage, 'concept'>, BookCondition[]> = {
  'early-access': [
    {
      id: 'early-chapters',
      check(root, _io, config) {
        const ready = stagedFiles(root).filter((f) => isStaged(f) && (f.stage === 'beta' || f.stage === 'editorial' || stillFinal(root, f))).length;
        const need = config.gates.early_access_chapters;
        return ready >= need ? [] : [`${ready} of ${need} chapters are in beta or later`];
      },
    },
  ],
  complete: [finalFiles],
  production: [finalFiles, covers, confirmedOverrides, permissions, validFiles],
  published: [
    {
      id: 'release',
      check(root, _io, config) {
        const done = releases(root).some((r) => r.complete && r.edition === config.publication.edition);
        return done ? [] : [`no shop has a release of the complete book in edition ${config.publication.edition}; run \`book release <shop>\``];
      },
    },
  ],
};

// @tg: implements:: [[openspec:stage-gates#Book stages]]
export function nextBookStage(stage: string, config: Config): BookStage | undefined {
  const ladder: BookStage[] = config.early_access ? ['concept', 'early-access', 'complete', 'production', 'published'] : ['concept', 'complete', 'production', 'published'];
  return ladder[ladder.indexOf(stage as BookStage) + 1];
}

export async function advanceBook(root: string, io: Io, o: { force?: boolean; reason?: string; to?: string } = {}): Promise<Advanced> {
  if (o.force && !o.reason?.trim()) throw new BookError('--force needs --reason "why the gate may be passed"');
  const config = requireConfig(root);
  const stage = bookStage(root);
  const recorded = eventsFor(root, 'book').filter((e) => e.to && e.action !== 'workflow').at(-1)?.to ?? 'concept';
  if (recorded !== stage) throw new BookError(`book.md says ${stage} and the history says ${recorded}; restore \`stage: ${recorded}\``, 1);
  const to = nextBookStage(stage, config);
  if (!to) throw new BookError(`the book is already ${stage}`, 1);
  if (o.to && o.to !== to) throw new BookError(`from ${stage} the next stage is ${to}`, 1);
  const failed = BOOK_GATES[to as Exclude<BookStage, 'concept'>].flatMap((c) => c.check(root, io, config).map((reason) => ({ id: c.id, reason })));
  if (failed.length && !o.force) throw new BookError([`the book stays in ${stage}; to reach ${to}:`, ...failed.map((f) => `  - ${f.reason}`)].join('\n'), 1);
  const overridden = failed.map((f) => f.reason);
  if (to === 'published') await requireAuthor(io, 'Mark the book as published?', 'book advance --book');
  else if (o.force) await requireAuthor(io, `Move the book to ${to} although ${failed.length} condition(s) are unmet?`, 'book advance --book --force --reason "..."');
  const data: Record<string, unknown> = { stage: to, gate: failed.length ? 'overridden' : 'passed', gate_checked: today(io) };
  if (failed.length) {
    record(root, io, { action: 'override', target: 'book', id: nextOverrideId(root), stage: to, reason: o.reason, conditions: overridden });
  }
  write(root, BOOK_NOTE, setFront(read(root, BOOK_NOTE), data));
  record(root, io, { action: 'advance', target: 'book', from: stage, to, gate: failed.length ? 'overridden' : 'passed' });
  return { from: stage, to, overridden };
}
