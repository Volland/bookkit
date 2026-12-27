// The acquisitions editor: reads the plan or the proposal as a publisher would get it and answers
// with objections. It changes neither, and no gate waits for it.
import { runStage, type Input } from './agents/runner.js';
import { requireConfig } from './config.js';
import { fingerprint, matches, record } from './history.js';
import { BookError, EXIT, type Io } from './io.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { parseNote, setFront } from './markdown.js';
import { PLAN } from './plan.js';
import { loadAudiences } from './profiles.js';
import { readIf } from './project.js';
import { PROPOSAL } from './proposal.js';
import { putGenerated, proposalOf } from './publish/files.js';
import { locate } from './review/findings.js';
import { newBudget } from './spend.js';

const VERDICTS = ['go on', 'ask for changes', 'decline'] as const;
const WEIGHTS = ['decides', 'weakens'] as const;

const SCHEMA = {
  type: 'object',
  required: ['verdict', 'reason', 'objections'],
  properties: {
    verdict: { enum: [...VERDICTS] },
    reason: { type: 'string' },
    objections: {
      type: 'array',
      items: {
        type: 'object',
        required: ['quote', 'weight', 'objection', 'question'],
        properties: { quote: { type: 'string' }, weight: { enum: [...WEIGHTS] }, objection: { type: 'string' }, question: { type: 'string' } },
      },
    },
  },
};

interface Answer {
  verdict: string;
  reason?: string;
  objections: { quote?: string; weight?: string; objection?: string; question?: string }[];
}

export type Offer = 'plan' | 'proposal';

const OFFERS: Record<Offer, { path: string; report: string; none: string }> = {
  plan: { path: PLAN, report: 'proposal/review-of-plan.md', none: '`book plan` proposes one' },
  proposal: { path: PROPOSAL, report: 'proposal/review-of-proposal.md', none: '`book proposal` writes it' },
};

export interface Objections {
  path: string;
  /** True when a review of the same text stands and no agent ran. */
  skipped: boolean;
  /** Set when the author wrote into the last report, so the new one lies beside it. */
  beside: boolean;
  verdict: string;
  reason: string;
  objections: { weight: string; objection: string; question: string }[];
  /** Objections whose quote is not in the text. */
  dropped: number;
}

/** One line of prose; a link the agent made up would fail the check of the book. */
const line = (s: unknown): string => String(s ?? '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim();

// @tg: implements:: [[openspec:acquisitions-review#Objections to an offer]]
// @tg: implements:: [[openspec:acquisitions-review#Only what a publisher sees]]
// @tg: implements:: [[openspec:acquisitions-review#Report of the objections]]
export function reviewOffer(root: string, io: Io, offer: Offer, o: { again?: boolean } = {}): Objections {
  const config = requireConfig(root);
  const { path, report, none } = OFFERS[offer];
  const text = readIf(root, path);
  if (text === null) throw new BookError(`there is no ${path}; ${none}`, EXIT.problem);
  // @tg: implements:: [[openspec:acquisitions-review#Same text is not read twice]]
  if (!o.again) {
    for (const at of [proposalOf(report), report]) {
      const { data } = parseNote(readIf(root, at) ?? '');
      if (matches(root, text, data.fingerprint)) return { path: at, skipped: true, beside: false, verdict: line(data.verdict), reason: '', objections: [], dropped: 0 };
    }
  }

  // A proposal says itself whom the book is for; a plan is read with the promise and the readers.
  const about: Input[] =
    offer === 'plan'
      ? [
          { name: 'promise.md', text: `Book: ${config.title}. ${config.promise}` },
          ...loadAudiences(root, config.audiences).audiences.map((a) => ({ name: `audience-${a.name}.md`, text: a.text })),
        ]
      : [];
  const ran = runStage<Answer>(root, io, config, newBudget(), {
    role: 'acquisitions',
    task: offer === 'plan' ? 'Read the plan of the book in plan.md. There is no proposal yet.' : 'Read the proposal in proposal.md.',
    inputs: [{ name: `${offer}.md`, text }, ...about, ...lessonsInput(root, null, config.audiences[0] ?? null, 'acquisitions')],
    schema: SCHEMA,
    chapters: [],
  });
  const verdict = VERDICTS.find((v) => v === ran.data.verdict);
  if (!verdict) throw new BookError(`the review run returned the unknown verdict "${line(ran.data.verdict)}"; nothing was written`, EXIT.failed);
  const given = ran.data.objections.map((x) => ({ quote: line(x.quote), raw: x.quote ?? '', weight: x.weight === 'decides' ? 'decides' : 'weakens', objection: line(x.objection), question: line(x.question) }));
  const kept = given.filter((x) => x.objection && (!x.quote || locate(text, x.raw)));
  const objections = WEIGHTS.flatMap((w) => kept.filter((x) => x.weight === w));

  return withLock(root, io, `book ${offer} --review`, () => {
    const reason = line(ran.data.reason);
    const front = setFront('', { reads: path, fingerprint: fingerprint(root, text), verdict, run: ran.record.id, origin: 'ai-generated' });
    const body = objections.map((x, i) =>
      [`## ${i + 1}. ${x.weight === 'decides' ? 'Could decide it' : 'Weakens it'}`, ...(x.quote ? [`> ${x.quote}`] : []), x.objection, ...(x.question ? [`**Question:** ${x.question}`] : [])].join('\n\n'),
    );
    const put = putGenerated(root, report, `${front}# Objections to the ${offer}\n\n**${verdict}**${reason ? `: ${reason}` : ''}\n\n${body.length ? body.join('\n\n') : 'No objection.'}\n`);
    const beside = put === 'proposal';
    const at = beside ? proposalOf(report) : report;
    record(root, io, { action: 'acquisitions', target: at, run: ran.record.id });
    return { path: at, skipped: false, beside, verdict, reason, objections, dropped: given.length - kept.length };
  });
}
