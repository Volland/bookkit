// What each chapter needs next, computed from the files every time. It changes nothing.
import { requireConfig, type Config } from './config.js';
import { flowOf, reviewOfRule, usesAgents } from './flows/index.js';
import type { Io } from './io.js';
import { eventsFor, fingerprint, stillFinal } from './history.js';
import { sha } from './markdown.js';
import { isPart, readIf, type BookFile } from './project.js';
import { gateOf, isStaged, nextStageOf, stagedFiles, unmet, type Actor, type Unmet } from './gates.js';
import { bookGate, bookUnmet, context, nextBookStage } from './stages.js';
import { bookStage } from './check.js';
import { statusSections } from './status.js';
import { allReviews, reviewsOf } from './reviews.js';
import { openFindings } from './review/triage.js';
import { groupOf } from './review/findings.js';
import { monthCost } from './spend.js';
import { approvedPlan, missingFiles, PLAN, planApproval, planErrors, readPlan, written } from './plan.js';

export type { Actor } from './gates.js';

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

/** A step from an unmet condition. */
const stepOf = (u: Unmet & { command: string }): Plain => ({ actor: u.actor, command: u.command, reason: u.step ?? u.reason, ...(u.since ? { since: u.since } : {}) });

// @tg: implements:: [[openspec:unattended-work#Next steps]]
function chapterStep(root: string, io: Io, config: Config, file: BookFile): Plain | null {
  if (stillFinal(root, file)) return null;
  const to = nextStageOf(file, config);
  if (!to) return { actor: 'author', command: `book back ${file.id} --reason "..."`, reason: 'the text changed after it was final' };

  const open = openFindings(root, file.path).filter((i) => i.finding.severity === 'blocker' || i.finding.severity === 'major');
  const waiting = open.filter((i) => i.finding.status === 'open' || i.finding.status === 'deferred');
  if (waiting.length) return { actor: 'author', command: `book triage ${file.id}`, reason: `${waiting.length} finding(s) wait for your decision`, since: String(waiting[0]!.review.data.received ?? '') };
  if (open.some((i) => ['mechanical', 'wording'].includes(groupOf(i.finding.kind)))) return { actor: 'tool', command: `book apply ${file.id}`, reason: 'accepted changes wait to be applied' };
  if (open.length) return { actor: 'author', command: `book triage ${file.id} --done ${open[0]!.finding.finding}`, reason: `${open.length} accepted finding(s) are yours to fix; then mark them done` };

  const failed = unmet(context(root, io, file, config), to);
  if (!failed.length) return { actor: 'tool', command: `book advance ${file.id}`, reason: `ready for ${to}` };
  // The order of the gate is the order of the work.
  const first = failed.find((f): f is Unmet & { command: string } => f.command !== null);
  return first ? stepOf(first) : null;
}

function identified(root: string, file: BookFile | null, step: Plain, more: string[] = []): Step {
  const state = file ? [file.stage, fingerprint(root, file.text), openFindings(root, file.path).map((i) => `${i.finding.finding}:${i.finding.status}`)] : [bookStage(root), ...more];
  const chapter = file?.id ?? 'book';
  const since = step.since || eventsFor(root, file?.path ?? 'book').at(-1)?.date;
  return { id: sha(JSON.stringify([chapter, step.command, state])), chapter, stage: file ? file.stage : bookStage(root), ...step, ...(since ? { since } : {}) };
}

/** Reviews the gate to the next stage already asks for, so they are not suggested as well. */
const needed = (config: Config, file: BookFile, to: string | undefined): (string | undefined)[] =>
  to ? gateOf(file, to, config).map(({ rule }) => reviewOfRule(flowOf(config), rule)) : [];

/** The step of the book, or null while it only waits for chapters. It builds nothing. */
// @tg: implements:: [[openspec:book-flows#Steps of a book gate]]
function bookStep(root: string, io: Io, config: Config, allFinal: boolean): Plain | null {
  const next = nextBookStage(bookStage(root), config);
  if (!next) return null;
  const failed = bookUnmet(root, io, config, next, true)[0];
  if (failed) return failed.command === null ? null : stepOf(failed as Unmet & { command: string });
  const left = bookGate(config, next).some(({ condition }) => condition.onAdvance);
  if (!left) return { actor: 'tool', command: 'book advance --book', reason: `ready for ${next}` };
  return allFinal ? { actor: 'author', command: 'book advance --book', reason: `the book can be checked for ${next}` } : null;
}

/** A plan is offered before the first chapter is outlined, and no gate waits for it. */
// @tg: implements:: [[openspec:book-plan#Plan in the next steps]]
function planStep(root: string, agents: boolean): Plain | null {
  const plan = readPlan(root);
  if (!plan) return agents && !written(root).length ? { actor: 'agent', command: 'book plan', reason: 'a plan of all chapters is cheapest to change before the first is outlined', optional: true } : null;
  const approved = approvedPlan(root);
  if (approved) {
    const missing = missingFiles(root, approved);
    return missing.length ? { actor: 'tool', command: 'book plan --apply', reason: `the approved plan has ${missing.length} file(s) the book does not have` } : null;
  }
  const errors = planErrors(root, plan).length;
  return { actor: 'author', command: 'book approve --plan', reason: `the plan ${planApproval(root) === 'stale' ? 'changed after its approval' : 'waits for your approval'}${errors ? `; \`book plan --check\` names ${errors} problem(s) to settle first` : ''}`, optional: true };
}

// @tg: implements:: [[openspec:unattended-work#Optional reviews]]
export function nextSteps(root: string, io: Io, ref?: string): Step[] {
  const config = requireConfig(root);
  const { type } = flowOf(config);
  const files = stagedFiles(root).filter((f) => f.exists && !isPart(f));
  const agents = usesAgents(config);
  const out: Step[] = [];
  for (const file of files.filter((f) => !ref || f.id === ref)) {
    const step = chapterStep(root, io, config, file);
    if (step) out.push(identified(root, file, step));
    const to = nextStageOf(file, config);
    for (const s of type.suggested.filter((s) => agents && isStaged(file) && s.before === to && !needed(config, file, to).includes(s.review))) {
      if (reviewsOf(root, file.path).some((r) => r.role === s.review)) continue;
      out.push(identified(root, file, { actor: 'agent', command: `book review ${file.id} --as ${s.review}`, reason: s.why, optional: true }));
    }
  }
  if (ref) return out;
  const planned = planStep(root, agents);
  if (planned) out.push(identified(root, null, planned, [readIf(root, PLAN) ?? '']));
  const allFinal = files.every((f) => stillFinal(root, f));
  const step = bookStep(root, io, config, allFinal);
  if (step) out.push(identified(root, null, step));
  const next = nextBookStage(bookStage(root), config);
  const asked = next ? bookGate(config, next).map(({ rule }) => reviewOfRule(flowOf(config), rule)) : [];
  for (const s of type.suggested.filter((s) => agents && allFinal && files.length && s.before === 'book' && !asked.includes(s.review))) {
    if (!allReviews(root).some((r) => r.role === s.review)) out.push(identified(root, null, { actor: 'agent', command: `book review --book --as ${s.review}`, reason: s.why, optional: true }));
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
