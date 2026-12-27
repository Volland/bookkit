// `book proposal`: the text that offers the book to a publisher, after a form. The tool fills in the
// facts, an agent writes the prose from notes, and what neither knows becomes a question.
import { packsIn } from './packs/registry.js';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runStage, type Input } from './agents/runner.js';
import { requireConfig, type Config } from './config.js';
import { givenAs } from './drafting.js';
import { deliveryOf } from './external/delivery.js';
import { flowOf, milestoneStage, reached } from './flows/index.js';
import { formatOf } from './formats/index.js';
import { cleanText, wordCount } from './formats/markua.js';
import { record } from './history.js';
import { BookError, EXIT, PKG_ROOT, type Io } from './io.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { lines, linkedNames, parseNote, setFront, sha } from './markdown.js';
import { nested, sameHeading, sectionsOf } from './outlines.js';
import { approvedPlan, chapterList, isPlannedPart, PLAN } from './plan.js';
import { configDir, loadAudiences, loadProfile } from './profiles.js';
import { bookFiles, isPart, read, readIf, requireFile, STAGED_ROLES, walk, write } from './project.js';
import { proposalOf } from './publish/files.js';
import { newBudget } from './spend.js';

export const PROPOSAL = 'proposal/book-proposal.md';
export const FORM = 'proposal/form.md';
const RECORD = '.book/proposal.json';
const OUT = 'dist/proposal';
const TODO = 'TODO(author):';

// ---------------------------------------------------------------- the form

interface FormSection {
  heading: string;
  /** What the agent answers; empty when the tool fills the section alone. */
  question: string;
  facts: Fact[];
}

interface Form {
  /** Kept in the proposal, so a later check uses the same form. */
  name: string;
  /** What the author is told. */
  where: string;
  sections: FormSection[];
}

const authorForms = (io: Io): string => join(configDir(io), 'proposals');

function findForm(root: string, io: Io, name?: string): { name: string; where: string; text: string } {
  const authors = (n: string) => join(authorForms(io), `${n}.md`);
  // The author's own form wins over one of a pack.
  const mine = (n: string) => [authors(n), ...packsIn(root).map((p) => join(p.dir, 'proposals', `${n}.md`))].find((f) => existsSync(f)) ?? authors(n);
  const from = (n: string) => ({ name: n, where: mine(n), text: readFileSync(mine(n), 'utf8') });
  if (name) {
    if (/^[\w-]+$/.test(name) && existsSync(mine(name))) return from(name);
    const have = existsSync(authorForms(io)) ? readdirSync(authorForms(io)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : [];
    throw new BookError(`no form \`${name}\` in ${authorForms(io)}; ${have.length ? `it has ${have.join(', ')}` : 'save the questions of the publisher there'}`);
  }
  const own = readIf(root, FORM);
  if (own !== null) return { name: FORM, where: FORM, text: own };
  const used = String(parseNote(readIf(root, PROPOSAL) ?? '').data.form ?? '');
  if (used && used !== GENERAL && used !== FORM) {
    if (existsSync(mine(used))) return from(used);
    throw new BookError(`the proposal was written after the form \`${used}\`, which is not in ${authorForms(io)}; name another with --form`);
  }
  if (!used && existsSync(mine('form'))) return from('form');
  return { name: GENERAL, where: 'the general form of the tool', text: readFileSync(join(PKG_ROOT, 'data', 'proposal-form.md'), 'utf8') };
}
const GENERAL = 'general';

// @tg: implements:: [[openspec:book-proposal#Proposal after a form]]
function readForm(root: string, io: Io, name?: string): Form {
  const form = findForm(root, io, name);
  const { body } = parseNote(form.text);
  const rows = lines(body).filter((l) => !/^\s*%%/.test(l.text));
  const heading = (l: { code: boolean; text: string }) => (l.code ? null : /^(#{1,2})\s+(\S.*?)\s*$/.exec(l.text));
  // A single title above second-level headings is the name of the form.
  const level = rows.some((l) => heading(l)?.[1] === '##') ? '##' : '#';
  const sections: { heading: string; text: string[] }[] = [];
  for (const l of rows) {
    const h = heading(l);
    if (h && h[1] === level) sections.push({ heading: h[2]!, text: [] });
    else if (!h) sections.at(-1)?.text.push(l.text);
  }
  if (!sections.length) throw new BookError(`${form.where} has no heading. A form is Markdown with one heading for each section and the question of the publisher under it`);
  const twice = sections.find((s, i) => sections.findIndex((t) => sameHeading(t.heading, s.heading)) !== i);
  if (twice) throw new BookError(`${form.where} has the heading "${twice.heading}" twice`);
  return {
    name: form.name,
    where: form.where,
    sections: sections.map((s) => {
      const text = s.text.join('\n');
      const facts = [...text.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1]!);
      const wrong = facts.find((f) => !(f in FACTS));
      if (wrong !== undefined) throw new BookError(`${form.where}: unknown placeholder {{${wrong}}} under "${s.heading}"; the known ones are ${Object.keys(FACTS).join(', ')}`);
      return { heading: s.heading, question: text.replace(/\{\{[^}]*\}\}/g, '').replace(/\n{3,}/g, '\n\n').trim(), facts: facts as Fact[] };
    }),
  };
}

// ---------------------------------------------------------------- the facts

interface Listed {
  id: string;
  title: string;
  promise: string;
  part: boolean;
}

/** The planned chapters, or without an approved plan those of the book. */
function contentsOf(root: string): Listed[] {
  const plan = approvedPlan(root);
  if (plan) return plan.files.map((p) => ({ id: p.id, title: p.title, promise: p.promise, part: isPlannedPart(p) }));
  return bookFiles(root).filter((f) => f.exists).map((f) => ({ id: f.id, title: f.title, promise: String(f.data.promise ?? '').trim(), part: isPart(f) }));
}

interface About {
  root: string;
  io: Io;
  config: Config;
  chapters: Listed[];
}

const count = (n: number): string => `${n} word${n === 1 ? '' : 's'}`;

type Fact = 'title' | 'promise' | 'readers' | 'contents' | 'summaries' | 'bio' | 'state';

// @tg: implements:: [[openspec:book-proposal#Facts filled by the tool]]
const FACTS: Record<Fact, (a: About) => string> = {
  title: ({ config }) => `**${config.title}**`,
  promise: ({ config }) => config.promise.trim() || `${TODO} What can the reader do after the book? Set \`promise\` in book.config.yaml.`,
  readers: ({ root, config }) =>
    loadAudiences(root, config.audiences)
      .audiences.map((a) => nested(cleanText(a.text)))
      .join('\n\n'),
  contents: ({ chapters }) => {
    const parts = chapters.some((c) => c.part);
    let inside = false;
    return chapters
      .map((c) => {
        if (c.part) inside = true;
        return `${parts && inside && !c.part ? '    ' : ''}- ${c.title}`;
      })
      .join('\n');
  },
  summaries: ({ chapters }) =>
    chapters
      .filter((c) => !c.part)
      .map((c) => `### ${c.title}\n\n${c.promise || `${TODO} What can the reader do after "${c.title}"?`}`)
      .join('\n\n'),
  bio: ({ io, config }) => loadProfile(io, config.author).bio || `${TODO} What should a publisher know about you? Your author profile has no bio.`,
  state: ({ root, config }) => {
    const files = bookFiles(root).filter((f) => f.exists && !isPart(f));
    const words = files.map((f) => formatOf(config).words(f.text));
    return [...files.map((f, i) => `- ${f.title}: ${f.stage}, ${count(words[i]!)}`), '', `${count(words.reduce((a, b) => a + b, 0))} in all.`].join('\n');
  },
};

// ---------------------------------------------------------------- writing it

const strings = { type: 'array', items: { type: 'string' } };
const SCHEMA = {
  type: 'object',
  required: ['sections'],
  properties: {
    sections: {
      type: 'array',
      items: { type: 'object', required: ['heading', 'text', 'sources', 'questions'], properties: { heading: { type: 'string' }, text: { type: 'string' }, sources: strings, questions: strings } },
    },
  },
};

interface Answer {
  sections: { heading?: string; text?: string; sources?: string[]; questions?: string[] }[];
}

const linkedNotes = (root: string): Input[] =>
  ['notes', 'resources', 'papers']
    .flatMap((dir) => walk(root, dir, '.md'))
    .filter((path) => !path.startsWith('notes/outlines/') && !path.startsWith('notes/lessons/'))
    .map((name) => ({ name, text: read(root, name) }))
    .filter(({ text }) => linkedNames(text).has('book'));

interface Part {
  heading: string;
  text: string;
}

const partsOf = (text: string): Part[] => sectionsOf(text).map((s) => ({ heading: s.heading, text: text.slice(s.body, s.end).trim() }));
const hash = (p: Part): string => sha(p.text);
const recorded = (root: string): Record<string, string> => JSON.parse(readIf(root, RECORD) ?? '{}') as Record<string, string>;

export interface Written {
  path: string;
  form: string;
  /** Set when the author's text stays and the new one lies beside it. */
  beside: boolean;
  sections: { heading: string; sources: string[] }[];
  questions: { heading: string; text: string }[];
}

// @tg: implements:: [[openspec:book-proposal#Claims need a source]]
// @tg: implements:: [[openspec:book-proposal#Proposal runs again]]
// @tg: implements:: [[openspec:book-proposal#Origin of a proposal]]
export function writeProposal(root: string, io: Io, o: { form?: string; section?: string } = {}): Written {
  const config = requireConfig(root);
  const form = readForm(root, io, o.form);
  const wanted = o.section === undefined ? form.sections : form.sections.filter((s) => sameHeading(s.heading, o.section!));
  if (!wanted.length) throw new BookError(`the form has no section "${o.section}"; it has ${form.sections.map((s) => s.heading).join('; ')}`, EXIT.problem);
  const start = readIf(root, PROPOSAL);
  if (o.section !== undefined && start === null) throw new BookError('there is no proposal yet; run `book proposal` without --section first', EXIT.problem);

  const about: About = { root, io, config, chapters: contentsOf(root) };
  const facts = new Map(wanted.map((s) => [s.heading, s.facts.map((f) => FACTS[f](about))]));
  const asked = wanted.filter((s) => s.question);
  const answers = new Map<string, { text: string; sources: string[]; questions: string[] }>();
  let run: string | undefined;
  if (asked.length) {
    const profile = loadProfile(io, config.author);
    const inputs: Input[] = [
      { name: 'form.md', text: asked.map((s) => [`## ${s.heading}`, s.question, ...(s.facts.length ? [`Already in this section, so do not say it again:\n\n${facts.get(s.heading)!.join('\n\n').replace(/^/gm, '> ')}`] : [])].join('\n\n')).join('\n\n') },
      { name: 'promise.md', text: `Book: ${config.title}. ${config.promise}` },
      ...loadAudiences(root, config.audiences).audiences.map((a) => ({ name: `audience-${a.name}.md`, text: a.text })),
      approvedPlan(root) ? { name: 'plan.md', text: read(root, PLAN) } : { name: 'chapters.md', text: chapterList(root) },
      { name: 'author.md', text: [profile.name, profile.bio, ...profile.links].filter(Boolean).join('\n\n') },
      ...(o.section !== undefined ? [{ name: 'proposal.md', text: start! }] : []),
      ...linkedNotes(root),
      ...lessonsInput(root, null, config.audiences[0] ?? null, 'proposal'),
    ];
    const given = inputs.map((i) => i.name);
    const ran = runStage<Answer>(root, io, config, newBudget(), {
      role: 'proposal',
      task: o.section === undefined ? 'Write every section of form.md.' : `Write the section of form.md again. The other sections are in proposal.md: agree with them and do not repeat them.`,
      inputs,
      schema: SCHEMA,
      chapters: [],
    });
    run = ran.record.id;
    const failed = (why: string) => new BookError(`the proposal run ${why}; nothing was changed`, EXIT.failed);
    for (const s of asked) {
      const a = ran.data.sections.find((x) => sameHeading(String(x.heading ?? ''), s.heading));
      if (!a) throw failed(`left out the section "${s.heading}"`);
      const sources = (a.sources ?? []).filter((x) => x.trim()).map((x) => {
        const known = givenAs(x.trim(), given);
        if (!known) throw failed(`names ${x.trim()} as a source of "${s.heading}", which it was not given`);
        return known;
      });
      const text = nested(String(a.text ?? ''), s.heading);
      const questions = (a.questions ?? []).map((q) => q.replace(/\s+/g, ' ').trim()).filter(Boolean);
      answers.set(s.heading, { text, sources: [...new Set(sources)], questions: text || questions.length || s.facts.length ? questions : [`The agent wrote nothing here. ${s.question.replace(/\s+/g, ' ')}`] });
    }
  }

  const made: Part[] = wanted.map((s) => {
    const a = answers.get(s.heading);
    // The title and the promise of the book open a section; longer facts follow what is said about them.
    const opens = (f: Fact) => f === 'title' || f === 'promise';
    const filled = facts.get(s.heading)!;
    const first = filled.filter((_x, i) => opens(s.facts[i]!));
    const rest = filled.filter((_x, i) => !opens(s.facts[i]!));
    const questions = (a?.questions ?? []).filter((q) => !a!.text.includes(q)).map((q) => `${TODO} ${q}`);
    return { heading: s.heading, text: [...first, a?.text ?? '', ...questions, ...rest].filter(Boolean).join('\n\n').trim() };
  });

  return withLock(root, io, 'book proposal', () => {
    const now = readIf(root, PROPOSAL);
    const present = now === null ? [] : partsOf(now);
    const known = recorded(root);
    const mine = (heading: string) => {
      const p = present.find((x) => x.heading === heading);
      return p ? known[heading] !== hash(p) : heading in known;
    };
    const touched = o.section === undefined ? present.some((p) => mine(p.heading)) || (now !== null && Object.keys(known).some(mine)) : mine(wanted[0]!.heading);
    // With --section every other part stays as it is, in the order of the form.
    const next: Part[] = o.section === undefined ? made : [...present];
    if (o.section !== undefined) {
      const at = next.findIndex((p) => p.heading === made[0]!.heading);
      if (at >= 0) next[at] = made[0]!;
      else {
        const order = form.sections.map((s) => s.heading);
        const behind = next.findLastIndex((p) => order.includes(p.heading) && order.indexOf(p.heading) < order.indexOf(made[0]!.heading));
        next.splice(behind + 1, 0, made[0]!);
      }
    }
    const generated = answers.size > 0 || parseNote(now ?? '').data.origin === 'ai-generated';
    const front = setFront('', { form: form.name, ...(generated ? { origin: 'ai-generated' } : {}) });
    const path = touched ? proposalOf(PROPOSAL) : PROPOSAL;
    write(root, path, `${front}# Proposal: ${config.title}\n\n${next.map((p) => `## ${p.heading}\n\n${p.text}`).join('\n\n')}\n`);
    if (!touched) {
      const saved = o.section === undefined ? Object.fromEntries(next.map((p) => [p.heading, hash(p)])) : { ...known, [made[0]!.heading]: hash(made[0]!) };
      write(root, RECORD, `${JSON.stringify(saved, null, 2)}\n`);
    }
    record(root, io, { action: 'proposal', target: path, ...(run ? { run } : {}), ...(o.section === undefined ? {} : { section: made[0]!.heading }) });
    return {
      path,
      form: form.where,
      beside: touched,
      sections: [...answers].map(([heading, a]) => ({ heading, sources: a.sources })),
      questions: made.flatMap((p) => questionsIn(p.text).map((text) => ({ heading: p.heading, text }))),
    };
  });
}

const questionsIn = (text: string): string[] => lines(text).flatMap((l) => (l.code ? [] : (/\bTODO(?:\(author\))?:?\s*(.*)$/.exec(l.text)?.[1] ?? [])));

// ---------------------------------------------------------------- checking and building it

const plain = (s: string): string => s.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

/** What an editor would stumble over, found without an agent. */
// @tg: implements:: [[openspec:book-proposal#Proposal check]]
export function proposalProblems(root: string, io: Io, formName?: string): string[] {
  const text = readIf(root, PROPOSAL);
  if (text === null) return [`there is no ${PROPOSAL}; \`book proposal\` writes it`];
  const config = requireConfig(root);
  const form = readForm(root, io, formName);
  const parts = partsOf(text);
  const chapters = contentsOf(root);
  const out: string[] = [];
  for (const p of parts) for (const q of questionsIn(p.text)) out.push(`"${p.heading}" has an open question: ${q}`);
  for (const s of form.sections) {
    const p = parts.find((x) => sameHeading(x.heading, s.heading));
    if (!p) {
      out.push(`the section "${s.heading}" of the form is missing`);
      continue;
    }
    if (!wordCount(p.text)) {
      out.push(`the section "${s.heading}" is empty`);
      continue;
    }
    const said = plain(p.text);
    if (s.facts.includes('title') && !said.includes(plain(config.title))) out.push(`"${s.heading}" does not name the title ${config.title}`);
    if (s.facts.includes('promise') && config.promise.trim() && !said.includes(plain(config.promise))) out.push(`"${s.heading}" does not hold the promise of the book as it is now`);
    if (s.facts.includes('contents')) out.push(...contentsProblems(s.heading, p.text, chapters));
    if (s.facts.includes('summaries')) {
      for (const c of chapters.filter((x) => !x.part)) {
        if (!said.includes(plain(c.title))) out.push(`"${s.heading}" has no summary of ${c.id}, "${c.title}"`);
        else if (c.promise && !said.includes(plain(c.promise))) out.push(`"${s.heading}" differs from the promise of ${c.id}: "${c.promise}"`);
      }
    }
  }
  return out;
}

function contentsProblems(heading: string, text: string, chapters: Listed[]): string[] {
  const deepest = chapters.some((c) => c.part) ? 4 : 0;
  // Items further in are notes of the author below a chapter.
  const items = lines(text).flatMap((l) => {
    const m = l.code ? null : /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(l.text);
    return m && m[1]!.length <= deepest ? [plain(m[2]!)] : [];
  });
  const at = chapters.map((c) => items.indexOf(plain(c.title)));
  const out = chapters.filter((_c, i) => at[i]! < 0).map((c) => `"${heading}" does not list ${c.id}, "${c.title}"`);
  for (const i of items) if (!chapters.some((c) => plain(c.title) === i)) out.push(`"${heading}" lists "${i}", which is no chapter of the book or its plan`);
  const found = at.filter((i) => i >= 0);
  if (found.some((n, i) => i > 0 && n < found[i - 1]!)) out.push(`"${heading}" has another order than the book or its plan`);
  return out;
}

export interface BuiltProposal {
  files: string[];
  generated: boolean;
}

// @tg: implements:: [[openspec:book-proposal#Proposal files]]
// @tg: implements:: [[openspec:book-proposal#Sample chapters]]
export function buildProposal(root: string, io: Io, o: { pdf?: boolean; samples?: string[]; form?: string } = {}): BuiltProposal {
  const config = requireConfig(root);
  const { type } = flowOf(config);
  const kind = o.pdf ? 'pdf' : 'docx';
  const delivery = deliveryOf(config);
  if (!delivery.kinds.includes(kind)) throw new BookError(`this publisher's files cannot be ${kind}; it makes ${delivery.kinds.join(', ')}`, EXIT.problem);
  const problems = proposalProblems(root, io, o.form);
  const samples = [...new Set(o.samples ?? [])].map((s) => requireFile(root, s));
  for (const f of samples) {
    const need = milestoneStage(type, 'drafted');
    if (!STAGED_ROLES.includes(f.role)) problems.push(`${f.id} is not a chapter, so it is no sample`);
    else if (!reached(type, f.stage, 'drafted')) problems.push(`${f.id} is in ${f.stage}; a sample has to be in ${need} or later`);
  }
  if (problems.length) throw new BookError(['no file was made:', ...problems.map((p) => `  - ${p}`)].join('\n'), EXIT.problem);

  const text = read(root, PROPOSAL);
  const title = /^#\s+(.*)$/m.exec(parseNote(text).body)?.[1] ?? config.title;
  const doc = `# ${title}\n\n${partsOf(text).map((p) => `## ${p.heading}\n\n${cleanText(p.text)}`).join('\n\n')}\n`;
  const files: [string, string][] = [[`${OUT}/book-proposal.${kind}`, doc], ...samples.map((f): [string, string] => [`${OUT}/${f.id}.${kind}`, formatOf(config).reader(f.text)])];
  for (const [path, body] of files) delivery.make(root, io, body, join(root, path));
  return { files: files.map(([path]) => path), generated: parseNote(text).data.origin === 'ai-generated' };
}
