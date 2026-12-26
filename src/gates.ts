// Each gate is a list of separate conditions, read from files and the graph. Later releases add
// conditions to a gate; they never replace the list.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Config } from './config.js';
import { listingsOf, listingState, renderSnippets, codeColumns } from './listings.js';
import { EDGE_LINE, lines, normalized, noteTypes, parseEdges, parseNote, sha, wordCount } from './markdown.js';
import { figureGate, figuresOfText, sourceOf } from './diagrams/figures.js';
import { bookFiles, read, readIf, STAGED_ROLES, isPart, walk, type BookFile } from './project.js';
import { addFingerprintRules, eventsFor, matches, stillFinal } from './history.js';
import { isCurrent, reviewsOf, unsettled, describeFinding, type Review } from './reviews.js';
import { findAudience, mergeStyles } from './profiles.js';
import { failures, measure } from './checks/wording.js';
import { changes, reaches } from './review/apply.js';
import type { Io } from './io.js';

export const CHAPTER_STAGES = ['idea', 'outline', 'draft', 'alpha', 'beta', 'editorial', 'final'] as const;
export type Stage = (typeof CHAPTER_STAGES)[number];

export interface Ctx {
  root: string;
  io: Io;
  config: Config;
  file: BookFile;
  /** The author's name from the profile, to recognize the author as a reviewer. */
  author: string;
}

export interface Condition {
  id: string;
  /** Unmet reasons; empty when the condition is met. */
  check(ctx: Ctx): string[];
}

export const isStaged = (f: BookFile): boolean => STAGED_ROLES.includes(f.role);

export function stagesOf(f: BookFile): readonly Stage[] {
  if (isPart(f)) return [];
  return isStaged(f) ? CHAPTER_STAGES : ['draft', 'final'];
}

export function outlinePath(root: string, f: BookFile): string | null {
  const direct = `notes/outlines/${f.id}-outline.md`;
  if (readIf(root, direct) !== null) return direct;
  return (
    walk(root, 'notes', '.md').find((p) => {
      const text = read(root, p);
      return noteTypes(parseNote(text).data).includes('Outline') && parseEdges(text).some((e) => e.name === 'plans' && basename(e.target, '.md') === f.id);
    }) ?? null
  );
}

export function approval(ctx: Ctx, what: 'outline' | 'text'): 'current' | 'stale' | 'none' {
  const target = what === 'outline' ? outlinePath(ctx.root, ctx.file) : ctx.file.path;
  if (!target) return 'none';
  const all = eventsFor(ctx.root, target).filter((e) => e.action === 'approve');
  if (!all.length) return 'none';
  const text = read(ctx.root, target);
  return all.some((e) => matches(ctx.root, text, e.fingerprint)) ? 'current' : 'stale';
}

export function todoMarkers(text: string): number[] {
  return lines(text)
    .filter((l) => !l.code && !EDGE_LINE.test(l.text) && /\b(TODO|FIXME|TK|GAP)\b/.test(l.text.replace(/`[^`]*`/g, '')))
    .map((l) => l.n);
}

const noTodo: Condition = {
  id: 'no-todo',
  check: ({ file }) => {
    const at = todoMarkers(file.text);
    return at.length ? [`TODO markers on line ${at.join(', ')}`] : [];
  },
};

const listingsPass: Condition = {
  id: 'listings',
  check: ({ root, file, config }) => {
    const out: string[] = [];
    for (const l of renderSnippets(root, file.text, codeColumns(config.layout.trim, config.gates.code_columns)).listings) {
      if (l.error) out.push(l.error);
      else if (l.printed !== l.expected) out.push(`listing code/${l.path} is out of date; run \`book sync\``);
    }
    for (const note of listingsOf(root, file)) {
      const state = listingState(root, note);
      if (state !== 'passing') out.push(`listing ${note.id} is ${state}; run \`book check --code\``);
    }
    return out;
  },
};

/** The audiences a chapter is written for: its own `written_for`, else the book's primary one. */
export function primaryAudience(ctx: Pick<Ctx, 'root' | 'config'>): string | null {
  const primary = ctx.config.audiences.find((name) => {
    const file = findAudience(ctx.root, name);
    return file !== null && parseNote(readFileSync(file, 'utf8')).data.priority !== 'secondary';
  });
  return primary ?? null;
}

export const isAuthorName = (ctx: Ctx, name: string): boolean => name.trim().toLowerCase() === ctx.author.trim().toLowerCase();

export interface ReviewRule {
  role: string;
  /** Only a person other than the author may write it. */
  otherReader: boolean;
  audience?: string;
  /** Extra reasons a finished, current and settled review does not count. */
  accept?: (ctx: Ctx, r: Review) => string | null;
}

export const reviewRules: ((ctx: Ctx, rule: ReviewRule, r: Review) => string | null)[] = [];

/** Where the workflow names a person, a review by an agent does not count. */
// @tg: implements:: [[openspec:stage-gates#Reviewer condition]]
reviewRules.push((ctx, rule, r) =>
  r.agent && (ctx.config.workflow.reviews as Record<string, string>)[rule.role] === 'person' ? "is by an agent and the workflow names a person, so a person's review is missing" : null,
);

/** Copy must have read the text after the last change a clarity finding caused. */
function copyAfterClarity(ctx: Ctx, r: Review): string | null {
  const last = changes(ctx.root, ctx.file.path).filter((e) => e.role === 'clarity' || e.kind === 'clarity').at(-1);
  if (!last) return null;
  const read_ = r.reviewed.find((x) => x.target === ctx.file.path)?.fingerprint ?? '';
  return reaches(ctx.root, ctx.file.path, String(last.fingerprint), read_) ? null : 'read the text before the last clarity change; ask for the copy review again';
}

// @tg: implements:: [[openspec:stage-gates#Editorial review by agents]]
const editorialReview: Condition = {
  id: 'review',
  check(ctx) {
    const person = reviewProblems(ctx, { role: 'editorial', otherReader: true });
    if (!person.length || ctx.config.workflow.reviews.editorial === 'person') return person;
    return [
      ...reviewProblems(ctx, { role: 'clarity', otherReader: false }),
      ...reviewProblems(ctx, { role: 'copy', otherReader: false, accept: copyAfterClarity }),
    ];
  },
};

// @tg: implements:: [[openspec:stage-gates#Wording condition]]
const wording: Condition = {
  id: 'wording',
  check({ root, file, config }) {
    try {
      return failures(measure(file.text, mergeStyles(root, config.styles))).map((f) => `wording: ${f} (see \`book wording ${file.id}\`)`);
    } catch (e) {
      return [(e as Error).message];
    }
  },
};

// @tg: implements:: [[openspec:stage-gates#Figure condition]]
const figures: Condition = { id: 'figures', check: ({ root, file, config }) => figureGate(root, config, file) };

// A changed figure is a change of the chapter's published text. Texts without one keep their rules.
addFingerprintRules(
  'v2',
  (root, text) => sha([normalized(text), ...figuresOfText(root, text).map((n) => `${n}:${sha(readIf(root, sourceOf(n)) ?? '')}`)].join('\n')),
  (root, text) => figuresOfText(root, text).length > 0,
);

/** Why no review of this role counts, or nothing when one does. */
// @tg: implements:: [[openspec:stage-gates#Who may review]]
export function reviewProblems(ctx: Ctx, rule: ReviewRule): string[] {
  const role = rule.role;
  const all = reviewsOf(ctx.root, ctx.file.path).filter((r) => r.role === role);
  const person = (ctx.config.workflow.reviews as Record<string, string>)[role] === 'person';
  if (!all.length) return [`no ${role} review${person && role === 'editorial' ? ' by a person' : ''}`];
  const why: string[] = [];
  for (const r of all) {
    const bad =
      r.status === 'in-progress'
        ? 'is not finished'
        : !isCurrent(ctx.root, r, ctx.file)
          ? 'is stale: the text changed since it was read'
          : rule.otherReader && !r.agent && isAuthorName(ctx, r.by)
            ? 'was written by the author; another reader is needed'
            : rule.audience && r.audience !== rule.audience
              ? `was read as ${r.audience || 'nobody'}, not as ${rule.audience}`
              : reviewRules.map((f) => f(ctx, rule, r)).find((x) => x !== null) ?? rule.accept?.(ctx, r) ?? null;
    if (bad) {
      why.push(`${role} review ${r.id} ${bad}`);
      continue;
    }
    const open = unsettled(r, ctx.file.path);
    if (!open.length) return [];
    why.push(...open.map((o) => `${role} review ${r.id}: ${describeFinding(o.finding)} is ${o.why === 'rejected without a reason' ? 'rejected without a reason; write the reason in `response`' : `${o.why}, not done`}`));
  }
  return why;
}

export const reviewCondition = (rule: (ctx: Ctx) => ReviewRule): Condition => ({
  id: `review`,
  check: (ctx) => reviewProblems(ctx, rule(ctx)),
});

// @tg: implements:: [[openspec:stage-gates#Chapter gate conditions]]
const CHAPTER_GATES: Record<Exclude<Stage, 'idea'>, Condition[]> = {
  outline: [
    { id: 'promise', check: ({ file }) => (String(file.data.promise ?? '').trim() ? [] : ['no promise: say in `promise` what the reader can do after it']) },
    {
      id: 'audience',
      check: (ctx) => (parseEdges(ctx.file.text).some((e) => e.name === 'written_for') || primaryAudience(ctx) ? [] : ['no audience for this chapter']),
    },
  ],
  draft: [
    {
      id: 'outline-approved',
      check: (ctx) => {
        if (!outlinePath(ctx.root, ctx.file)) return ['no outline note'];
        const a = approval(ctx, 'outline');
        return a === 'current' ? [] : [a === 'stale' ? 'the outline changed after its approval; run `book approve` again' : `the outline is not approved; run \`book approve ${ctx.file.id}\``];
      },
    },
  ],
  alpha: [
    {
      id: 'min-words',
      check: ({ file, config }) => {
        const n = wordCount(file.text);
        const min = config.gates.min_words;
        return n >= min ? [] : [`${n} words, at least ${min} needed`];
      },
    },
    noTodo,
    listingsPass,
  ],
  beta: [reviewCondition(() => ({ role: 'technical', otherReader: false }))],
  editorial: [reviewCondition((ctx) => ({ role: 'beta', otherReader: true, audience: primaryAudience(ctx) ?? undefined }))],
  final: [
    editorialReview,
    wording,
    figures,
    { id: 'author-approval', check: (ctx) => (approval(ctx, 'text') === 'current' ? [] : [`no approval of this text; run \`book approve ${ctx.file.id}\``]) },
  ],
};

const MATTER_GATE: Condition[] = [
  noTodo,
  listingsPass,
  wording,
  figures,
  { id: 'author-approval', check: (ctx) => (approval(ctx, 'text') === 'current' ? [] : [`no approval of this text; run \`book approve ${ctx.file.id}\``]) },
];

/** Put a condition of a later release into a chapter gate, or replace the one with the same id. */
export function addCondition(to: Exclude<Stage, 'idea'>, condition: Condition, replaces?: string): () => void {
  const list = CHAPTER_GATES[to];
  const before = [...list];
  const at = replaces ? list.findIndex((c) => c.id === replaces) : -1;
  if (at >= 0) list.splice(at, 1, condition);
  else list.push(condition);
  return () => void list.splice(0, list.length, ...before);
}

// @tg: implements:: [[openspec:stage-gates#Gates by role]]
export function conditionsFor(file: BookFile, to: Stage): Condition[] {
  if (to === 'idea') return [];
  return isStaged(file) ? CHAPTER_GATES[to] : to === 'final' ? MATTER_GATE : [];
}

export function unmet(ctx: Ctx, to: Stage): { id: string; reason: string }[] {
  return conditionsFor(ctx.file, to).flatMap((c) => c.check(ctx).map((reason) => ({ id: c.id, reason })));
}

/** Files that have a stage; part files have none and count in no gate. */
export const stagedFiles = (root: string): BookFile[] => bookFiles(root).filter((f) => !isPart(f));

export const finalCount = (root: string): number => stagedFiles(root).filter((f) => stillFinal(root, f)).length;
