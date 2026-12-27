// Reviews by agents: each role gets only what it may read, and its answer is checked before a
// review note is written.
import { readFileSync } from 'node:fs';
import { modelFor } from '../agents/models.js';
import { instructions, runStage, type Input } from '../agents/runner.js';
import type { Config } from '../config.js';
import { fingerprint, snapshot } from '../history.js';
import { BookError, today, type Io } from '../io.js';
import { formatOf } from '../formats/index.js';
import { findAudience, loadAudiences, mergeStyles } from '../profiles.js';
import { bookFiles, isPart, readIf, requireFile, type BookFile } from '../project.js';
import { isCurrent, allReviews, reviewerNote, writeReview, type Finding, type Review } from '../reviews.js';
import { outlinePath, primaryAudience } from '../gates.js';
import { measure } from '../checks/wording.js';
import { material } from '../drafting.js';
import { lessonsInput } from '../lessons.js';
import { withLock } from '../lock.js';
import { runs, type Budget } from '../spend.js';
import { sha } from '../markdown.js';
import { identity, KINDS, locate, SEVERITIES } from './findings.js';
import { REVIEWS, type Material, type ReviewEntry } from './register.js';
import { chaptersUpTo, saveExtras, type Extra } from './store.js';

/** The form of an answer, with the finding kinds a review may give. */
export const findingsSchema = (kinds: readonly string[] = KINDS) => ({
  type: 'object',
  required: ['findings'],
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['chapter', 'kind', 'severity', 'quote', 'note'],
        properties: {
          chapter: { type: 'string' },
          kind: { enum: [...kinds] },
          severity: { enum: [...SEVERITIES] },
          quote: { type: 'string' },
          note: { type: 'string' },
          rule: { type: 'string' },
          suggestion: { type: 'string' },
        },
      },
    },
  },
});

interface Raw {
  chapter: string;
  kind: string;
  severity: Finding['severity'];
  quote: string;
  note: string;
  rule?: string;
  suggestion?: string;
}

const chapterInput = (config: Config) => (f: BookFile) => ({ name: `${f.id}.md`, text: formatOf(config).text(f.text) });

function styleRules(root: string, config: Config) {
  const m = mergeStyles(root, config.styles);
  const banned = m.banned.filter((b) => !m.allow.includes(b.word)).map((b) => b.word);
  return { name: 'style.md', text: [...m.styles.map((s) => s.rules), banned.length ? `Banned words: ${banned.join(', ')}` : ''].join('\n\n').trim() };
}

const audienceInput = (root: string, name: string) => {
  const file = findAudience(root, name);
  return file ? [{ name: `audience-${name}.md`, text: readFileSync(file, 'utf8') }] : [];
};

/** What a role reads besides its instructions. A beta reader's input ends at the current chapter. */
// @tg: implements:: [[openspec:editorial-review#Beta reader reads like a reader]]
function inputsFor(root: string, config: Config, entry: ReviewEntry, file: BookFile, audience: string | null): Input[] {
  const chapter = chapterInput(config);
  const make: Record<Material, () => Input[]> = {
    chapter: () => [chapter(file)],
    'chapters so far': () => chaptersUpTo(root, file.path).map(chapter),
    'all chapters': () => bookFiles(root).filter((f) => f.exists && !isPart(f)).map(chapter),
    readers: () => (audience ? audienceInput(root, audience) : []),
    style: () => [styleRules(root, config)],
    promise: () => [{ name: 'promise.md', text: `Book: ${config.promise || 'not said'}\nChapter: ${String(file.data.promise ?? 'not said')}` }],
    outline: () => {
      const outline = outlinePath(root, file);
      return outline ? [{ name: 'outline.md', text: readIf(root, outline)! }] : [];
    },
    // @tg: implements:: [[openspec:wording-gate#Fix with substance]]
    habits: () => {
      const w = measure(file.text, mergeStyles(root, config.styles), formatOf(config));
      const places = [...w.measures.filter((m) => m.failed), ...w.toRead]
        .flatMap((m) => m.hits.map((h) => `${m.name}, line ${h.line}: ${h.text}`))
        .join('\n');
      return [{ name: 'measured.txt', text: places || 'no habit is over its limit' }];
    },
    // @tg: implements:: [[openspec:fact-check#Sources of a fact check]]
    sources: () => {
      const notes = material(root, file);
      return notes.length ? notes : [{ name: 'sources.txt', text: 'No note or source belongs to this chapter, so no claim can be compared with one.' }];
    },
  };
  return [...entry.reads.flatMap((m) => make[m]()), ...lessonsInput(root, file, audience, entry.name)];
}

export interface Reviewed {
  path: string;
  /** True when an earlier review of the same text stands and no agent ran. */
  skipped: boolean;
  /** Set with `skipped` when the instructions of the role changed since that review. */
  older?: boolean;
  findings: number;
  /** Findings whose quote is not in the chapter. */
  dropped: number;
  /** Findings the author rejected before. */
  rejected: number;
  cost: number | null;
  /** Set when the role compares with sources and the chapter has none. */
  unsourced?: boolean;
  /** For a dry run: what the role would read, without running it. */
  input?: { files: string[]; characters: number };
}

/** A finished review by an agent of this role, audience and text. */
// @tg: implements:: [[openspec:unattended-work#Work is not paid twice]]
export function currentReview(root: string, role: string, files: BookFile[], audience: string | null): Review | undefined {
  return allReviews(root).find(
    (r) => r.role === role && r.agent && r.status !== 'in-progress' && (!audience || r.audience === audience) && files.every((f) => isCurrent(root, r, f)),
  );
}

/** Whether the role is told something else today than when it wrote this review. */
// @tg: implements:: [[openspec:role-instructions#Reviews after an instruction changed]]
function usedOlder(root: string, io: Io, role: string, r: Review): boolean {
  const then = r.data.instructions ?? runs(root).find((x) => x.id === r.data.run)?.instructions;
  return then !== undefined && then !== sha(instructions(root, role, io).text);
}

export const audiencesFor = (config: Config, role: string, reader?: string): (string | null)[] => {
  if (reader) return [reader];
  const { audience } = REVIEWS[role]!;
  if (audience === 'each') return config.audiences;
  return [audience === 'first' ? (config.audiences[0] ?? null) : null];
};

export interface ReviewOptions {
  config: Config;
  budget: Budget;
  again?: boolean;
  reader?: string;
  dryRun?: boolean;
}

/** Run one review on a chapter, or on the whole book where it reads that. */
// @tg: implements:: [[openspec:editorial-review#Reviewer roles]]
// @tg: implements:: [[openspec:editorial-review#Findings]]
export function agentReview(root: string, io: Io, role: string, ref: string | null, o: ReviewOptions): Reviewed[] {
  const { config } = o;
  const entry = REVIEWS[role]!;
  const whole = entry.scope === 'book';
  if (whole && ref) throw new BookError(`${role} reads the whole book: book review --book --as ${role}`);
  if (!whole && !ref) throw new BookError(`name the chapter the ${role} review is about`);
  const all = bookFiles(root).filter((f) => f.exists && !isPart(f));
  const file = ref ? requireFile(root, ref) : all[0];
  if (!file) throw new BookError('the book has no chapter to read', 1);
  const targets = whole ? all : [file];
  if (o.reader) loadAudiences(root, [o.reader]);
  const unsourced = entry.reads.includes('sources') && !material(root, file).length;

  return audiencesFor(config, role, o.reader).map((audience) => {
    const reader = audience ?? (entry.audience === 'unnamed' ? primaryAudience({ root, config }) : null);
    if (o.dryRun) {
      const inputs = inputsFor(root, config, entry, file, reader);
      const input = { files: inputs.map((i) => i.name), characters: inputs.reduce((n, i) => n + i.text.length, 0) };
      return { path: '', skipped: false, findings: 0, dropped: 0, rejected: 0, cost: null, unsourced, input };
    }
    const found = !o.again && currentReview(root, role, targets, audience);
    if (found) return { path: found.path, skipped: true, older: usedOlder(root, io, role, found), findings: found.findings.length, dropped: 0, rejected: 0, cost: null };

    const chapters = targets.map((f) => ({ path: f.path, fingerprint: fingerprint(root, f.text) }));
    const task =
      whole
        ? 'Read the whole book. Name the chapter of each finding by its file name without `.md`.'
        : `Review the chapter ${file.id}.${entry.reads.includes('chapters so far') ? ' Read the earlier chapters only as what you already read.' : ''} Set \`chapter\` to ${file.id}.`;
    const ran = runStage<{ findings: Raw[] }>(root, io, config, o.budget, { role, task, inputs: inputsFor(root, config, entry, file, reader), schema: findingsSchema(entry.kinds), chapters });

    return withLock(root, io, `book review --as ${role}`, () => {
      const rejectedBefore = new Set<string>(allReviews(root).filter((r) => r.role === role).flatMap((r) => r.findings.filter((f) => f.status === 'rejected').map((f): string => `${f.target}#${f.finding}`)));
      const earlier = new Map<string, Finding>(allReviews(root).flatMap((r) => r.findings.map((f): [string, Finding] => [`${f.target}#${f.finding}`, f])));
      const findings: (Partial<Finding> & { target: string })[] = [];
      const extra: Record<string, Extra> = {};
      let dropped = 0;
      let rejected = 0;
      for (const raw of ran.data.findings ?? []) {
        const id = String(raw.chapter ?? file.id).replace(/^manuscript\//, '').replace(/\.md$/, '');
        const target = targets.find((f) => f.id === id);
        if (!target || !raw.quote || !locate(formatOf(config).text(target.text), raw.quote)) {
          dropped++;
          continue;
        }
        const kind = [raw.kind, 'clarity', entry.kinds[0]!].find((k) => entry.kinds.includes(k))!;
        const finding = identity(role, kind, raw.quote);
        const key: string = `${target.path}#${finding}`;
        if (rejectedBefore.has(key)) {
          rejected++;
          continue;
        }
        if (findings.some((f) => f.finding === finding && f.target === target.path)) continue;
        const was = earlier.get(key);
        const carried = was && (was.status === 'accepted' || was.status === 'deferred') ? was.status : 'open';
        findings.push({
          target: target.path,
          kind,
          severity: (SEVERITIES as readonly string[]).includes(raw.severity) ? raw.severity : 'major',
          status: carried,
          finding,
          rule: raw.rule,
          quote: raw.quote,
          note: raw.suggestion ? `${raw.note} Suggestion: ${raw.suggestion}` : raw.note,
        });
        if (raw.suggestion) extra[finding] = { seen: raw.quote };
      }
      const service = modelFor(config, role).service;
      const by = reviewerNote(root, `${entry.reviewer}-${service === 'claude' ? 'agent' : service}`, 'AgentReviewer', `role: [${entry.reviewer}]\nagent: ${service}\n`);
      const path = writeReview(
        root,
        {
          role,
          by,
          status: 'open',
          audience: audience ?? undefined,
          model: ran.record.model,
          run: ran.record.id,
          data: { instructions: ran.record.instructions },
          chapters: targets.map((f) => ({ path: f.path, fingerprint: snapshot(root, f.text) })),
          findings,
        },
        today(io),
      );
      saveExtras(root, { path }, extra);
      return { path, skipped: false, findings: findings.length, dropped, rejected, cost: ran.record.cost_usd, unsourced };
    });
  });
}
