// What each chapter needs next, computed from the files every time. It changes nothing.
import { requireConfig, type Config, type ReviewKind } from './config.js';
import type { Io } from './io.js';
import { currentRules, eventsFor, fingerprint, stillFinal } from './history.js';
import { sha } from './markdown.js';
import { isPart, type BookFile } from './project.js';
import { isStaged, stagedFiles, stagesOf, unmet, type Stage } from './gates.js';
import { BOOK_GATES, context, nextBookStage, type BookStage } from './stages.js';
import { bookStage } from './check.js';
import { statusSections } from './status.js';
import { allReviews, isCurrent, reviewsOf } from './reviews.js';
import { answered, lastSent } from './external/exchange.js';
import { openFindings } from './review/triage.js';
import { groupOf } from './review/findings.js';
import { monthCost } from './spend.js';
import { WORKFLOWS } from './setup/questions.js';

export type Actor = 'tool' | 'agent' | 'author' | 'outside editor';

export interface Step {
  id: string;
  chapter: string;
  stage: string;
  actor: Actor;
  command: string;
  reason: string;
  since?: string;
  optional?: boolean;
}

type Plain = Omit<Step, 'id' | 'chapter' | 'stage'>;

const REVIEW_BEFORE: Partial<Record<Stage, ReviewKind>> = { beta: 'technical', editorial: 'beta', final: 'editorial' };

const usesAgents = (config: Config): boolean => Object.values(config.workflow.reviews).includes('agent');

function reviewStep(root: string, config: Config, file: BookFile, kind: ReviewKind, reasons: string[]): Plain {
  const by = config.workflow.reviews[kind];
  const reason = reasons[0]!;
  const reviews = reviewsOf(root, file.path);
  if (by === 'agent') {
    const roles = kind === 'editorial' ? (['clarity', 'copy'] as const) : ([kind] as const);
    const role = roles.find((r) => reasons.some((x) => x.includes(`${r} review`))) ?? roles[0];
    return { actor: 'agent', command: `book review ${file.id} --as ${role}`, reason };
  }
  const open = reviews.find((r) => r.role === kind && r.status === 'in-progress');
  const name = config.reviewers[kind];
  if (kind === 'editorial' && WORKFLOWS[config.workflow.name]?.editor) {
    const sent = lastSent(root, file.path, kind);
    const now = fingerprint(root, file.text, sent?.fingerprint.split(':')[0] ?? currentRules());
    if (sent && !answered(root, sent)) return { actor: 'outside editor', command: `book receive ${file.id} <file>`, reason: `${sent.to} has the ${sent.format} of ${file.id}`, since: sent.date };
    const done = reviews.find((r) => r.role === kind && r.status !== 'in-progress' && !r.agent);
    if (done && !isCurrent(root, done, file)) return { actor: 'author', command: `book confirm ${done.id} --reason "..."`, reason };
    if (!name) return { actor: 'author', command: 'book setup reviewers', reason: 'no editor is named' };
    if (!sent || sent.fingerprint !== now) return { actor: 'tool', command: `book send ${file.id} --to "${name}" --as ${kind} --format ${config.reviewers.editor_format}`, reason };
  }
  if (open) return { actor: 'author', command: `book review ${open.id} --finish`, reason: `the ${kind} review by ${open.by} is not finished`, since: String(open.data.received ?? '') };
  return { actor: 'author', command: `book review ${file.id} --as ${kind} --by "${name || '<name>'}"`, reason };
}

// @tg: implements:: [[openspec:unattended-work#Next steps]]
function chapterStep(root: string, io: Io, config: Config, file: BookFile): Plain | null {
  if (file.stage === 'final' && stillFinal(root, file)) return null;
  const stages = stagesOf(file);
  const to = stages[stages.indexOf(file.stage as Stage) + 1];
  if (!to) return { actor: 'author', command: `book back ${file.id} --reason "..."`, reason: 'the text changed after it was final' };

  const open = openFindings(root, file.path).filter((i) => i.finding.severity === 'blocker' || i.finding.severity === 'major');
  const waiting = open.filter((i) => i.finding.status === 'open' || i.finding.status === 'deferred');
  if (waiting.length) return { actor: 'author', command: `book triage ${file.id}`, reason: `${waiting.length} finding(s) wait for your decision`, since: String(waiting[0]!.review.data.received ?? '') };
  if (open.some((i) => ['mechanical', 'wording'].includes(groupOf(i.finding.kind)))) return { actor: 'tool', command: `book apply ${file.id}`, reason: 'accepted changes wait to be applied' };
  if (open.length) return { actor: 'author', command: `book triage ${file.id} --done ${open[0]!.finding.finding}`, reason: `${open.length} accepted finding(s) are yours to fix; then mark them done` };

  const failed = unmet(context(root, io, file, config), to);
  if (!failed.length) return { actor: 'tool', command: `book advance ${file.id}`, reason: `ready for ${to}` };
  const of = (id: string) => failed.filter((f) => f.id === id).map((f) => f.reason);
  if (of('promise').length || of('audience').length) return { actor: 'author', command: `book check`, reason: [...of('promise'), ...of('audience')][0]! };
  if (of('outline-approved').length) return { actor: 'author', command: `book approve ${file.id}`, reason: of('outline-approved')[0]! };
  const writing = [...of('min-words'), ...of('no-todo'), ...of('listings')];
  if (writing.length) return { actor: 'author', command: `book check`, reason: writing[0]! };
  const kind = REVIEW_BEFORE[to];
  if (of('review').length && kind) return reviewStep(root, config, file, kind, of('review'));
  if (of('wording').length) return { actor: usesAgents(config) ? 'agent' : 'author', command: `book ${usesAgents(config) ? 'improve' : 'wording'} ${file.id}`, reason: of('wording')[0]! };
  if (of('author-approval').length) return { actor: 'author', command: `book approve ${file.id}`, reason: of('author-approval')[0]! };
  return { actor: 'author', command: 'book status', reason: failed[0]!.reason };
}

function identified(root: string, file: BookFile | null, step: Plain): Step {
  const state = file ? [file.stage, fingerprint(root, file.text), openFindings(root, file.path).map((i) => `${i.finding.finding}:${i.finding.status}`)] : [bookStage(root)];
  const chapter = file?.id ?? 'book';
  const since = step.since || eventsFor(root, file?.path ?? 'book').at(-1)?.date;
  return { id: sha(JSON.stringify([chapter, step.command, state])), chapter, stage: file ? file.stage : bookStage(root), ...step, ...(since ? { since } : {}) };
}

// @tg: implements:: [[openspec:unattended-work#Optional reviews]]
export function nextSteps(root: string, io: Io, ref?: string): Step[] {
  const config = requireConfig(root);
  const files = stagedFiles(root).filter((f) => f.exists && !isPart(f));
  const out: Step[] = [];
  for (const file of files.filter((f) => !ref || f.id === ref)) {
    const step = chapterStep(root, io, config, file);
    if (step) out.push(identified(root, file, step));
    if (usesAgents(config) && isStaged(file) && file.stage === 'alpha' && !reviewsOf(root, file.path).some((r) => r.role === 'development')) {
      out.push(identified(root, file, { actor: 'agent', command: `book review ${file.id} --as development`, reason: 'structure is cheapest to change before beta', optional: true }));
    }
  }
  if (ref) return out;
  const stage = bookStage(root);
  const allFinal = files.every((f) => stillFinal(root, f));
  const next = nextBookStage(stage, config) as Exclude<BookStage, 'concept'> | undefined;
  // Production builds the book to check it, so only the stages that are cheap to check are computed.
  if (next === 'early-access' || next === 'complete') {
    if (BOOK_GATES[next].every((c) => !c.check(root, io, config).length)) out.push(identified(root, null, { actor: 'tool', command: 'book advance --book', reason: `ready for ${next}` }));
  } else if (next && allFinal) out.push(identified(root, null, { actor: 'author', command: 'book advance --book', reason: `the book can be checked for ${next}` }));
  if (usesAgents(config) && allFinal && files.length && !allReviews(root).some((r) => r.role === 'continuity')) {
    out.push(identified(root, null, { actor: 'agent', command: 'book review --book --as continuity', reason: 'every chapter is final; one reading over the whole book', optional: true }));
  }
  return out;
}

export function renderSteps(steps: Step[]): string[] {
  if (!steps.length) return ['nothing to do'];
  return steps.map((s) => `  ${s.chapter}  ${s.actor}${s.optional ? ' (optional)' : ''}: ${s.command}  — ${s.reason}${s.since && s.actor !== 'tool' && s.actor !== 'agent' ? `, since ${s.since.slice(0, 10)}` : ''}`);
}

statusSections.push((root, io) => {
  const spent = monthCost(root, io.now());
  return [
    '',
    'Next steps:',
    ...renderSteps(nextSteps(root, io)),
    ...(spent.usd || spent.unknown ? ['', `Agent cost this month: $${spent.usd.toFixed(2)}${spent.unknown ? `, and ${spent.unknown} run(s) of unknown cost` : ''}`] : []),
  ];
});
