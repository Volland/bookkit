// `book plan`: an agent proposes the plan, the author approves it, and the tool creates the chapters.
import { readFileSync } from 'node:fs';
import { runStage, type Input } from './agents/runner.js';
import { add, reorder } from './book.js';
import { requireConfig } from './config.js';
import { fingerprint, history, record, snapshot } from './history.js';
import { BookError, EXIT, requireAuthor, type Io } from './io.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { edgeLine, linkedNames, noteTypes, parseNote } from './markdown.js';
import { outlinePath } from './gates.js';
import { hasOutline } from './outlines.js';
import {
  approvedPlan, chapterList, differences, FILE_NAME, ideaNotes, isPlannedPart, missingFiles, PLAN, planApproval, planChanges, planErrors, planProblems, readPlan, renderPlan, written,
  type Difference, type Plan, type Planned, type PlanProblem,
} from './plan.js';
import { findAudience } from './profiles.js';
import { BOOK_TXT, bookEntries, bookFiles, isPart, read, readIf, STAGED_ROLES, walk, write, type Matter } from './project.js';
import { proposalOf, takeProposal } from './publish/files.js';
import { newBudget } from './spend.js';

const strings = { type: 'array', items: { type: 'string' } };
const SCHEMA = {
  type: 'object',
  required: ['parts', 'chapters', 'questions'],
  properties: {
    parts: { type: 'array', items: { type: 'object', required: ['id', 'title'], properties: { id: { type: 'string' }, title: { type: 'string' } } } },
    chapters: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'title', 'promise', 'builds_on', 'introduces', 'why'],
        properties: {
          id: { type: 'string' }, title: { type: 'string' }, part: { type: 'string' }, role: { type: 'string' }, promise: { type: 'string' },
          builds_on: strings, introduces: strings, words: { type: 'integer' }, why: { type: 'string' },
        },
      },
    },
    questions: strings,
  },
};

interface Answer {
  parts: { id?: string; title?: string }[];
  chapters: { id?: string; title?: string; part?: string; role?: string; promise?: string; builds_on?: string[]; introduces?: string[]; words?: number; why?: string }[];
  questions: string[];
}

const SEEDS = ['Idea', 'Claim', 'BookSeed'];

/** Notes that belong to the book: linked to it or a chapter, or marked as something it grows from. */
// @tg: implements:: [[openspec:book-plan#Material of a plan]]
export function material(root: string): Input[] {
  const targets = new Set(['book', ...bookFiles(root).map((f) => f.id)]);
  return ['notes', 'resources', 'papers']
    .flatMap((dir) => walk(root, dir, '.md'))
    .filter((path) => !path.startsWith('notes/outlines/') && !path.startsWith('notes/lessons/'))
    .map((name) => ({ name, text: read(root, name) }))
    .filter(({ text }) => noteTypes(parseNote(text).data).some((t) => SEEDS.includes(t)) || [...linkedNames(text)].some((n) => targets.has(n)));
}

function inputsOf(root: string): Input[] {
  const config = requireConfig(root);
  const files = bookFiles(root).filter((f) => f.exists);
  const plan = readIf(root, PLAN);
  return [
    { name: 'promise.md', text: `Book: ${config.title}. ${config.promise}` },
    ...config.audiences.flatMap((a) => {
      const file = findAudience(root, a);
      return file ? [{ name: `audience-${a}.md`, text: readFileSync(file, 'utf8') }] : [];
    }),
    ...(files.length ? [{ name: 'chapters.md', text: chapterList(root) }] : []),
    ...files.filter((f) => !isPart(f)).flatMap((f) => {
      const path = outlinePath(root, f);
      const text = path && read(root, path);
      return text && hasOutline(text) ? [{ name: path, text }] : [];
    }),
    ...(plan === null ? [] : [{ name: 'plan.md', text: plan }]),
    ...material(root),
    ...lessonsInput(root, null, config.audiences[0] ?? null, 'plan'),
  ];
}

export const planInputs = (root: string): string[] => inputsOf(root).map((i) => i.name);

function planOf(a: Answer): Plan {
  const text = (v: unknown): string => String(v ?? '').replace(/\s+/g, ' ').trim();
  const name = (v: unknown): string => text(v).replace(/^manuscript\//, '').replace(/\.md$/, '');
  const names = (v?: string[]) => (v ?? []).map((x) => text(x).replace(/,/g, ' ')).filter(Boolean);
  const chapter = (c: Answer['chapters'][number]): Planned => ({
    id: name(c.id), title: text(c.title), role: text(c.role) || 'chapter', promise: text(c.promise), buildsOn: (c.builds_on ?? []).map(name).filter(Boolean), introduces: names(c.introduces),
    ...(c.words ? { words: Math.round(c.words) } : {}),
    // A reason is prose; a line that looks like a list or a heading would be read as something else.
    why: text(c.why).replace(/^[-*+#]+\s+/, ''), line: 0,
  });
  const parts = a.parts.map((p) => ({ id: name(p.id), title: text(p.title) }));
  const files: Planned[] = [];
  let at = '';
  for (const c of a.chapters) {
    const part = parts.find((p) => p.id === name(c.part));
    if (part && part.id !== at) {
      files.push({ ...part, role: 'part', promise: '', buildsOn: [], introduces: [], why: '', line: 0 });
      at = part.id;
    }
    files.push(chapter(c));
  }
  return { files, questions: a.questions.map((q) => ({ line: 0, text: text(q) })).filter((q) => q.text), unknown: [] };
}

export interface Proposed {
  path: string;
  /** Set when a plan existed: what the new one changes. */
  changes: string[] | null;
  questions: string[];
  used: string[];
  problems: PlanProblem[];
}

// @tg: implements:: [[openspec:book-plan#Propose a plan]]
// @tg: implements:: [[openspec:book-plan#Plan of a book with chapters]]
// @tg: implements:: [[openspec:book-plan#Revise a plan]]
export function proposePlan(root: string, io: Io, about?: string): Proposed {
  const config = requireConfig(root);
  const inputs = inputsOf(root);
  const present = readPlan(root);
  const ran = runStage<Answer>(root, io, config, newBudget(), {
    role: 'plan',
    task: [
      present ? 'Revise the plan of the book in plan.md. Keep what the request does not touch.' : 'Propose the plan of the book.',
      ...(about ? [`The author asks: ${about}`] : []),
      ...(written(root).length ? [`These chapters are being written and must stay, under these names: ${written(root).map((f) => f.id).join(', ')}.`] : []),
    ].join('\n\n'),
    inputs,
    schema: SCHEMA,
    chapters: bookFiles(root).filter((f) => f.exists && !isPart(f)).map((f) => ({ path: f.path, fingerprint: fingerprint(root, f.text) })),
  });
  const plan = planOf(ran.data);
  const failed = (why: string) => new BookError(`the plan run ${why}; the book is unchanged`, EXIT.failed);
  if (plan.files.every(isPlannedPart)) throw failed('returned no chapters');
  const nameless = plan.files.find((p) => !FILE_NAME.test(p.id));
  if (nameless) throw failed(`returned the unusable file name \`${nameless.id}\``);
  const lost = written(root).filter((f) => !plan.files.some((p) => p.id === f.id && !isPlannedPart(p)));
  if (lost.length) throw failed(`left out ${lost.map((f) => `${f.id}, which is in ${f.stage}`).join(' and ')}`);

  return withLock(root, io, 'book plan', () => {
    // Read again: the author may have written a plan while the agent was at work.
    const now = readPlan(root);
    const path = now ? proposalOf(PLAN) : PLAN;
    const text = renderPlan(plan, config.title);
    write(root, path, text);
    record(root, io, { action: 'plan', target: path, run: ran.record.id, ...(about ? { reason: about } : {}), fingerprint: snapshot(root, text) });
    return {
      path,
      changes: now ? planChanges(now, plan) : null,
      questions: plan.questions.map((q) => q.text),
      used: material(root).map((m) => m.name),
      problems: planProblems(root, plan).filter((p) => !p.message.startsWith('open question')),
    };
  });
}

export function takePlan(root: string, io: Io): void {
  withLock(root, io, 'book plan --take', () => {
    takeProposal(root, PLAN, 'book plan --about "..."');
    record(root, io, { action: 'take', target: PLAN, fingerprint: snapshot(root, read(root, PLAN)) });
  });
}

const requirePlan = (root: string): Plan => {
  const plan = readPlan(root);
  if (!plan) throw new BookError(`no plan in ${PLAN}; \`book plan\` proposes one, or write it by hand`, EXIT.problem);
  return plan;
};

export const problemLine = (p: PlanProblem): string => `${p.level === 'error' ? '✗' : '!'} ${PLAN}${p.line ? `:${p.line}` : ''}  ${p.message}`;

export const checkPlan = (root: string): PlanProblem[] => planProblems(root, requirePlan(root));

// @tg: implements:: [[openspec:book-plan#Approve a plan]]
export async function approvePlan(root: string, io: Io): Promise<void> {
  const errors = planErrors(root, requirePlan(root));
  if (errors.length) throw new BookError(['the plan cannot be approved yet:', ...errors.map(problemLine)].join('\n'), EXIT.problem);
  await requireAuthor(io, 'Approve the plan of the book as it is now?', 'book approve --plan');
  record(root, io, { action: 'approve', target: PLAN, what: 'plan', fingerprint: snapshot(root, read(root, PLAN)) });
}

const FRONT = ['dedication', 'foreword', 'preface', 'acknowledgments'];
const BACK = ['afterword', 'appendix', 'glossary', 'bibliography', 'index', 'colophon'];
const matterOf = (p: Planned): Matter => (FRONT.includes(p.role) ? 'front' : BACK.includes(p.role) ? 'back' : 'main');

export interface Applied {
  created: string[];
  differences: Difference[];
}

/** Create what the approved plan has and the book has not. It deletes, renames and rewrites nothing. */
// @tg: implements:: [[openspec:book-plan#Chapters from the plan]]
// @tg: implements:: [[openspec:book-plan#Order from the plan]]
export function applyPlan(root: string, io: Io, o: { order?: boolean } = {}): Applied {
  requirePlan(root);
  return withLock(root, io, 'book plan --apply', () => {
    const plan = approvedPlan(root);
    if (!plan) throw new BookError(`the plan ${planApproval(root) === 'stale' ? 'changed after its approval' : 'is not approved'}; run \`book approve --plan\``, EXIT.problem);
    const events = history(root);
    const listed = new Set(bookEntries(root).map((e) => e.name));
    // Everything that could stop halfway is found before the first file is written.
    for (const p of plan.files) {
      const path = `manuscript/${p.id}.md`;
      const known = events.some((e) => e.target === path);
      const there = readIf(root, path) !== null;
      if (there && (isPlannedPart(p) ? !listed.has(`${p.id}.md`) : !known || !listed.has(`${p.id}.md`))) {
        throw new BookError(`${path} exists and ${known ? `is not listed in ${BOOK_TXT}` : 'has no history'}; ${known ? 'list it there' : `run \`book add ${p.id}${isPlannedPart(p) ? ' --role part' : ''}\``} first. Nothing was created`, EXIT.problem);
      }
      if (!there && known) throw new BookError(`${path} was removed and still has a history; choose another file name in the plan. Nothing was created`, EXIT.problem);
    }
    const ideas = ideaNotes(root);
    const created = missingFiles(root, plan).map((p) => {
      const at = plan.files.indexOf(p);
      return add(root, io, p.id, {
        title: p.title,
        role: p.role,
        matter: matterOf(p),
        before: plan.files.slice(at + 1).map((q) => `${q.id}.md`),
        behind: plan.files.slice(0, at).reverse().map((q) => `${q.id}.md`),
        promise: STAGED_ROLES.includes(p.role) ? p.promise : undefined,
        edges: [
          ...p.buildsOn.map((b) => edgeLine('builds_on', `manuscript/${b}`)),
          ...p.introduces.flatMap((c) => (ideas.has(c.toLowerCase()) ? [edgeLine('introduces', ideas.get(c.toLowerCase())!)] : [])),
        ],
      });
    });
    if (o.order) reorder(root, plan.files.map((p) => `${p.id}.md`));
    if (created.length || o.order) record(root, io, { action: 'apply-plan', target: PLAN, created: created.length, fingerprint: fingerprint(root, read(root, PLAN)) });
    return { created, differences: differences(root, plan) };
  });
}
