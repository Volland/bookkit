// Review, apply and check again, until the gate passes, nothing new comes up or the author is needed.
import { requireConfig, type Config } from '../config.js';
import { BookError, EXIT, type Io } from '../io.js';
import { mergeStyles } from '../profiles.js';
import { formatOf } from '../formats/index.js';
import { requireFile, type BookFile } from '../project.js';
import { flowOf, doneBy, reviewOfRule } from '../flows/index.js';
import { gateOf, nextStageOf, unmet } from '../gates.js';
import { context } from '../stages.js';
import { record } from '../history.js';
import { withLock } from '../lock.js';
import { measure, worse, type Wording } from '../checks/wording.js';
import { newBudget, type Budget } from '../spend.js';
import { agentReview } from './run.js';
import { applyFindings, undo } from './apply.js';
import { openFindings } from './triage.js';
import { groupOf } from './findings.js';

/** The agent reviews the next gate of a chapter needs, in their order. */
function rolesFor(config: Config, file: BookFile, to: string | undefined, wordingFails: boolean): string[] {
  const flow = flowOf(config);
  const kinds = to ? gateOf(file, to, config).flatMap(({ rule }) => reviewOfRule(flow, rule) ?? []) : [];
  const out = kinds.filter((k) => doneBy(config, k) === 'agent').flatMap((k) => {
    const standIns = flow.type.reviews[k]?.agent.flatMap((r) => reviewOfRule(flow, r) ?? []) ?? [];
    return standIns.length ? standIns : [k];
  });
  return [...new Set([...out, ...(wordingFails ? ['wording'] : [])])];
}

const measures = (w: Wording): string => w.measures.filter((m) => m.count).map((m) => `${m.name} ${m.rate}`).join(', ') || 'nothing';

export interface ImproveOptions {
  auto?: boolean;
  rounds?: number;
  budget?: Budget;
}

const waitsForAuthor = (root: string, path: string, auto: boolean): number =>
  openFindings(root, path).filter((i) => i.finding.status === 'open' && groupOf(i.finding.kind) !== 'mechanical' && !(auto && groupOf(i.finding.kind) === 'wording' && i.review.agent)).length;

// @tg: implements:: [[openspec:editorial-review#Improvement loop]]
// @tg: implements:: [[openspec:editorial-review#Rounds that make it worse]]
export function improve(root: string, io: Io, ref: string, o: ImproveOptions = {}): { code: number; lines: string[] } {
  const config = requireConfig(root);
  const budget = o.budget ?? newBudget();
  const style = mergeStyles(root, config.styles);
  const out: string[] = [];
  const max = o.auto ? (o.rounds ?? 3) : 1;
  const id = requireFile(root, ref).id;
  const path = requireFile(root, ref).path;
  const triageLine = (n: number) => `${n} finding(s) wait for you: run \`book triage ${id}\``;

  for (let round = 1; round <= max; round++) {
    const file = requireFile(root, ref);
    const to = nextStageOf(file, config);
    const before = measure(file.text, style, formatOf(config));
    const roles = rolesFor(config, file, to, !before.ok);
    const made: string[] = [];
    let fresh = 0;

    const applyRound = (auto: boolean) => {
      const r = applyFindings(root, io, ref, { auto, config, budget });
      made.push(...r.applied);
      for (const s of r.skipped) out.push(`not applied ${s.id}: ${s.why}`);
    };
    // Decisions of an earlier triage come first.
    applyRound(o.auto === true);
    for (const role of roles) {
      for (const r of agentReview(root, io, role, ref, { config, budget })) {
        if (r.skipped) continue;
        out.push(`${role}: ${r.findings} finding(s), ${r.path}`);
        fresh += openFindings(root, path).filter((i) => i.review.path === r.path && i.finding.severity !== 'minor' && i.finding.severity !== 'nit').length;
      }
      applyRound(o.auto === true);
      // Copy reads after the clarity changes; stop before it while clarity waits for the author.
      if (waitsForAuthor(root, path, o.auto === true)) break;
    }

    const after = measure(requireFile(root, ref).text, style, formatOf(config));
    const bad = made.length ? worse(before, after) : [];
    if (bad.length) {
      withLock(root, io, 'book improve', () => {
        for (const finding of [...made].reverse()) undo(root, io, ref, finding);
        record(root, io, { action: 'round', target: path, reverted: true, measures_before: measures(before), measures_after: measures(after) });
      });
      out.push(`round ${round} made it worse and was reverted: ${bad.join('; ')}`);
      return { code: EXIT.problem, lines: out };
    }
    if (made.length) {
      out.push(`round ${round}: applied ${made.length}; per 1,000 words before: ${measures(before)}; after: ${measures(after)}`);
      withLock(root, io, 'book improve', () => record(root, io, { action: 'round', target: path, applied: made, measures_before: measures(before), measures_after: measures(after) }));
    }

    const waiting = waitsForAuthor(root, path, o.auto === true);
    if (waiting) return { code: EXIT.person, lines: [...out, triageLine(waiting)] };
    const now = requireFile(root, ref);
    const failed = to ? unmet(context(root, io, now, config), to).filter((f) => f.id === 'review' || f.id === 'wording') : [];
    if (!failed.length) return { code: EXIT.ok, lines: [...out, to ? `the reviews and wording of ${id} are ready for ${to}` : `${id} is ${now.stage}`] };
    if (!fresh && !made.length) {
      return { code: EXIT.person, lines: [...out, 'nothing above minor is new; still open:', ...failed.map((f) => `  - ${f.reason}`)] };
    }
  }
  return { code: EXIT.person, lines: [...out, `stopped after ${max} round(s): run \`book status\` to see what is left`] };
}

export function requireRounds(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new BookError('--rounds needs a whole number above 0');
  return n;
}
