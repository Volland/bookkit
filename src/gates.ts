// The conditions of chapter gates, each registered once and read from files and the graph. Which
// gate has which conditions is said by the book type and the publisher in src/flows/.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Config } from './config.js';
import { listingsOf, listingState, renderSnippets, codeColumns } from './listings.js';
import { EDGE_LINE, lines, noteTypes, parseEdges, parseNote, sha } from './markdown.js';
import { markua } from './formats/markua.js';
import { formatOf } from './formats/index.js';
import { authorMay, chapterGate, chapterStages, doneBy, flowOf, LAST_STAGE, onlyPerson, reviewName, usesAgents, type Placed, type Rule } from './flows/index.js';
import { WORKFLOWS } from './flows/workflows.js';
import { answered, lastSent } from './external/exchange.js';
import { figureGate, figuresOfText, figuresOfTextV2, sourceOf } from './diagrams/figures.js';
import { bookFiles, read, readIf, STAGED_ROLES, isPart, walk, type BookFile } from './project.js';
import { addFingerprintRules, currentRules, eventsFor, fingerprint, matches, stillFinal } from './history.js';
import { isCurrent, reviewsOf, unsettled, describeFinding, type Review } from './reviews.js';
import { findAudience, mergeStyles } from './profiles.js';
import { failures, measure } from './checks/wording.js';
import { changes, reaches } from './review/apply.js';
import type { Io } from './io.js';

export type Actor = 'tool' | 'agent' | 'author' | 'outside editor';

/** What is missing, and what to do about it. */
export interface Unmet {
  id: string;
  reason: string;
  actor: Actor;
  /** Null when it only waits for chapters, whose own steps are listed. */
  command: string | null;
  /** Set when it waits for a person. */
  since?: string;
  /** What the step says where that differs from the reason, such as who has the file. */
  step?: string;
}
export type Missing = Omit<Unmet, 'id'>;

export interface Ctx {
  root: string;
  io: Io;
  config: Config;
  file: BookFile;
  /** The author's name from the profile, to recognize the author as a reviewer. */
  author: string;
}

/** Empty when the condition is met. `given` are the parameters of the rule that names it. */
export type Check = (ctx: Ctx, given: Record<string, unknown>) => Missing[];

export const isStaged = (f: BookFile): boolean => STAGED_ROLES.includes(f.role);

/** The stages of a file. Front and back matter go from draft to final in every type. */
// @tg: implements:: [[openspec:stage-gates#Chapter stages]]
export function stagesOf(f: BookFile, config: Config): readonly string[] {
  if (isPart(f)) return [];
  return isStaged(f) ? chapterStages(flowOf(config).type) : ['draft', LAST_STAGE];
}

export function nextStageOf(f: BookFile, config: Config): string | undefined {
  const stages = stagesOf(f, config);
  return stages[stages.indexOf(f.stage) + 1];
}

export function outlinePath(root: string, f: BookFile): string | null {
  const direct = `notes/outlines/${f.id}-outline.md`;
  if (readIf(root, direct) !== null) return direct;
  return (
    walk(root, 'notes', '.md').filter((p) => !p.endsWith('.proposal.md')).find((p) => {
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

/** Something the author has to write or mend; `book check` shows where. */
const toWrite = (reasons: string[]): Missing[] => reasons.map((reason) => ({ reason, actor: 'author', command: 'book check' }));

const noTodo: Check = ({ file }) => {
  const at = todoMarkers(file.text);
  return toWrite(at.length ? [`TODO markers on line ${at.join(', ')}`] : []);
};

const listingsPass: Check = ({ root, file, config }) => {
  const out: string[] = [];
  for (const l of renderSnippets(root, file.text, codeColumns(config.layout.trim, config.gates.code_columns)).listings) {
    if (l.error) out.push(l.error);
    else if (l.printed !== l.expected) out.push(`listing code/${l.path} is out of date; run \`book sync\``);
  }
  for (const note of listingsOf(root, file)) {
    const state = listingState(root, note);
    if (state !== 'passing') out.push(`listing ${note.id} is ${state}; run \`book check --code\``);
  }
  return toWrite(out);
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
  audience?: string;
  /** The review whose changes this one must have read. */
  after?: string;
}

/** Why a finished, current review does not count here, or null. */
// @tg: implements:: [[openspec:stage-gates#Reviewer condition]]
function refused(ctx: Ctx, rule: ReviewRule, r: Review): string | null {
  const flow = flowOf(ctx.config);
  if (!r.agent && !authorMay(flow, rule.role) && isAuthorName(ctx, r.by)) return 'was written by the author; another reader is needed';
  if (rule.audience && r.audience !== rule.audience) return `was read as ${r.audience || 'nobody'}, not as ${rule.audience}`;
  if (r.agent && doneBy(ctx.config, rule.role) === 'person') {
    return onlyPerson(flow, rule.role)
      ? `is by an agent and the publisher ${flow.publisher.name} wants a person, so a person's review is missing`
      : "is by an agent and the workflow names a person, so a person's review is missing";
  }
  return rule.after ? readBefore(ctx, r, rule.after) : null;
}

/** A review must have read the text after the last change that a finding of an earlier one caused. */
function readBefore(ctx: Ctx, r: Review, after: string): string | null {
  const last = changes(ctx.root, ctx.file.path).filter((e) => e.role === after || e.kind === after).at(-1);
  if (!last) return null;
  const read_ = r.reviewed.find((x) => x.target === ctx.file.path)?.fingerprint ?? '';
  return reaches(ctx.root, ctx.file.path, String(last.fingerprint), read_) ? null : `read the text before the last ${after} change; ask for the ${r.role} review again`;
}

/** What a person does next for a review: send and receive a file, or open and finish a note. */
function personStep(ctx: Ctx, kind: string): Omit<Missing, 'reason'> {
  const { root, config, file } = ctx;
  const reviews = reviewsOf(root, file.path).filter((r) => r.role === kind);
  const name = config.reviewers[kind];
  if (kind === flowOf(config).type.outsideEditor && WORKFLOWS[config.workflow.name]?.editor) {
    const sent = lastSent(root, file.path, kind);
    const now = fingerprint(root, file.text, sent?.fingerprint.split(':')[0] ?? currentRules());
    if (sent && !answered(root, sent)) return { actor: 'outside editor', command: `book receive ${file.id} <file>`, step: `${sent.to} has the ${sent.format} of ${file.id}`, since: sent.date };
    const done = reviews.find((r) => r.status !== 'in-progress' && !r.agent);
    if (done && !isCurrent(root, done, file)) return { actor: 'author', command: `book confirm ${done.id} --reason "..."` };
    if (!name) return { actor: 'author', command: 'book setup reviewers', step: 'no editor is named' };
    if (!sent || sent.fingerprint !== now) return { actor: 'tool', command: `book send ${file.id} --to "${name}" --as ${kind} --format ${config.reviewers.editor_format}` };
  }
  const open = reviews.find((r) => r.status === 'in-progress');
  if (open) return { actor: 'author', command: `book review ${open.id} --finish`, step: `the ${kind} review by ${open.by} is not finished`, since: String(open.data.received ?? '') };
  return { actor: 'author', command: `book review ${file.id} --as ${kind} --by "${name || '<name>'}"` };
}

/**
 * A review that counts: by a person always, and by an agent, or by the agent reviews that stand in
 * for it, only where the workflow names an agent and the publisher does not want a person.
 */
// @tg: implements:: [[openspec:stage-gates#Editorial review by agents]]
const review: Check = (ctx, given) => {
  const flow = flowOf(ctx.config);
  const kind = reviewName(flow, String(given.kind));
  const rule: ReviewRule = {
    role: kind,
    ...(given.audience === 'primary' ? { audience: primaryAudience(ctx) ?? undefined } : {}),
    ...(given.after ? { after: String(given.after) } : {}),
  };
  const problems = reviewProblems(ctx, rule);
  if (!problems.length) return [];
  if (doneBy(ctx.config, kind) === 'person') {
    const next = personStep(ctx, kind);
    return problems.map((reason) => ({ reason, ...next }));
  }
  const standIns = flow.type.reviews[kind]?.agent ?? [];
  if (standIns.length) return standIns.flatMap((r) => missing(ctx, r));
  return problems.map((reason) => ({ reason, actor: 'agent', command: `book review ${ctx.file.id} --as ${kind}` }));
};

// @tg: implements:: [[openspec:stage-gates#Wording condition]]
const wording: Check = ({ root, file, config }) => {
  const agent = usesAgents(config);
  const next: Omit<Missing, 'reason'> = { actor: agent ? 'agent' : 'author', command: `book ${agent ? 'improve' : 'wording'} ${file.id}` };
  try {
    return failures(measure(file.text, mergeStyles(root, config.styles), formatOf(config))).map((f) => ({ reason: `wording: ${f} (see \`book wording ${file.id}\`)`, ...next }));
  } catch (e) {
    return [{ reason: (e as Error).message, ...next }];
  }
};

// @tg: implements:: [[openspec:stage-gates#Figure condition]]
const figures: Check = ({ root, file, config }) => figureGate(root, config, file).map((reason) => ({ reason, actor: 'author', command: 'book figures --check' }));

// A changed figure is a change of the chapter's published text. Texts without one keep their rules.
const withFigures = (find: typeof figuresOfText) => (root: string, text: string) =>
  sha([markua.covered(text), ...find(root, text).map((n) => `${n}:${sha(readIf(root, sourceOf(n)) ?? '')}`)].join('\n'));
const sameFigures = (root: string, text: string) => figuresOfText(root, text).join() === figuresOfTextV2(root, text).join();

addFingerprintRules('v2', withFigures(figuresOfTextV2), (root, text) => figuresOfText(root, text).length > 0 && sameFigures(root, text));
// `v2` misses a figure whose caption has brackets and counts one in a code example. Only such texts get new rules.
// @tg: implements:: [[openspec:stage-gates#Figure condition]]
addFingerprintRules('v3', withFigures(figuresOfText), (root, text) => figuresOfText(root, text).length > 0 && !sameFigures(root, text));

/** Why no review of this role counts, or nothing when one does. */
export function reviewProblems(ctx: Ctx, rule: ReviewRule): string[] {
  const role = rule.role;
  const all = reviewsOf(ctx.root, ctx.file.path).filter((r) => r.role === role);
  const flow = flowOf(ctx.config);
  // Where agents could stand in for it, say that a person is meant.
  const person = doneBy(ctx.config, role) === 'person' && (onlyPerson(flow, role) || (flow.type.reviews[role]?.agent.length ?? 0) > 0);
  if (!all.length) return [`no ${role} review${person ? ' by a person' : ''}`];
  const why: string[] = [];
  for (const r of all) {
    const bad =
      r.status === 'in-progress'
        ? 'is not finished'
        : !isCurrent(ctx.root, r, ctx.file)
          ? 'is stale: the text changed since it was read'
          : refused(ctx, rule, r);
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

const approve = (ctx: Ctx, reasons: string[]): Missing[] => reasons.map((reason) => ({ reason, actor: 'author', command: `book approve ${ctx.file.id}` }));

export interface Condition {
  /** What `book flow` prints for it, given the parameters of the rule. */
  says(config: Config, given: Record<string, unknown>): string;
  check: Check;
}

const says = (text: string) => () => text;

/** A review in words: which, by whom, and for whom. */
export function reviewWords(config: Config, given: Record<string, unknown>, what = ''): string {
  const flow = flowOf(config);
  const kind = reviewName(flow, String(given.kind));
  const by = doneBy(config, kind);
  const standIns = by === 'agent' ? (flow.type.reviews[kind]?.agent ?? []).map((r) => reviewName(flow, String(r.with?.kind))) : [];
  return `${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind} review${what} by ${by === 'agent' ? 'an agent' : 'a person'}${standIns.length ? `, done as ${standIns.join(', then ')}` : ''}${given.audience === 'primary' ? ', as the main reader' : ''}`;
}

/** Every condition a chapter gate can name. */
// @tg: implements:: [[openspec:book-flows#Conditions name the next action]]
export const CONDITIONS: Record<string, Condition> = {
  promise: { says: says('a promise'), check: ({ file }) => toWrite(String(file.data.promise ?? '').trim() ? [] : ['no promise: say in `promise` what the reader can do after it']) },
  audience: { says: says('an audience'), check: (ctx) => toWrite(parseEdges(ctx.file.text).some((e) => e.name === 'written_for') || primaryAudience(ctx) ? [] : ['no audience for this chapter']) },
  'outline-approved': {
    says: says("the author's approval of the outline"),
    check(ctx) {
      if (!outlinePath(ctx.root, ctx.file)) return approve(ctx, ['no outline note']);
      const a = approval(ctx, 'outline');
      return approve(ctx, a === 'current' ? [] : [a === 'stale' ? 'the outline changed after its approval; run `book approve` again' : `the outline is not approved; run \`book approve ${ctx.file.id}\``]);
    },
  },
  'min-words': {
    says: (config) => `at least ${config.gates.min_words} words`,
    check({ file, config }) {
      const n = formatOf(config).words(file.text);
      const min = config.gates.min_words;
      return toWrite(n >= min ? [] : [`${n} words, at least ${min} needed`]);
    },
  },
  'no-todo': { says: says('no TODO markers'), check: noTodo },
  listings: { says: says('listings that pass'), check: listingsPass },
  review: { says: (config, given) => reviewWords(config, given), check: review },
  wording: { says: says('a passing wording check'), check: wording },
  figures: { says: says('a passing figure check'), check: figures },
  'author-approval': { says: says("the author's approval of the text"), check: (ctx) => approve(ctx, approval(ctx, 'text') === 'current' ? [] : [`no approval of this text; run \`book approve ${ctx.file.id}\``]) },
};

/** Front and back matter have one gate, the same in every flow. */
const MATTER_GATE: Rule[] = ['no-todo', 'listings', 'wording', 'figures', 'author-approval'].map((use) => ({ use }));

/** The rules of the gate to a stage, and who asks for each. */
// @tg: implements:: [[openspec:stage-gates#Gates by role]]
export function gateOf(file: BookFile, to: string, config: Config): Placed[] {
  if (!isStaged(file)) return to === LAST_STAGE ? MATTER_GATE.map((rule) => ({ rule, by: 'type' })) : [];
  return chapterGate(flowOf(config), to);
}

function missing(ctx: Ctx, rule: Rule): Missing[] {
  const condition = CONDITIONS[rule.use];
  if (!condition) throw new Error(`no condition ${rule.use}`);
  return condition.check(ctx, rule.with ?? {});
}

export const unmet = (ctx: Ctx, to: string): Unmet[] => gateOf(ctx.file, to, ctx.config).flatMap(({ rule }) => missing(ctx, rule).map((m) => ({ id: rule.use, ...m })));

/** Files that have a stage; part files have none and count in no gate. */
export const stagedFiles = (root: string): BookFile[] => bookFiles(root).filter((f) => !isPart(f));

export const finalCount = (root: string): number => stagedFiles(root).filter((f) => stillFinal(root, f)).length;
