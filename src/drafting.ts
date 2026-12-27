// Outline and draft help. A stage uses the author's notes and sources, marks every gap and
// invents nothing; the tool writes what it returns.
import { readFileSync } from 'node:fs';
import { runStage, type Input } from './agents/runner.js';
import { requireConfig } from './config.js';
import { BookError, EXIT, type Io } from './io.js';
import { fingerprint, record, snapshot } from './history.js';
import { EDGE_LINE, edgeLine, linkedNames, parseEdges, parseNote, setFront } from './markdown.js';
import { formatOf } from './formats/index.js';
import { findAudience, mergeStyles } from './profiles.js';
import { bookFiles, isPart, read, readIf, requireFile, walk, write, type BookFile } from './project.js';
import { hasOutline, nested, outlineSections, sameHeading, sectionsOf } from './outlines.js';
import { approvedPlan, chapterList, plannedChapters, PLAN } from './plan.js';
import { proposalOf, takeProposal } from './publish/files.js';
import { outlinePath } from './gates.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { newBudget } from './spend.js';
import { raiseOrigin } from './review/store.js';

/** Notes and sources that say they belong to this chapter, and the sources it cites. */
export function material(root: string, file: BookFile): { name: string; text: string }[] {
  const cited = new Set([...file.text.matchAll(/@([\p{L}\p{N}_-]+)/gu)].map((m) => m[1]!));
  return ['notes', 'resources', 'papers']
    .flatMap((dir) => walk(root, dir, '.md'))
    .filter((path) => !path.startsWith('notes/outlines/') && !path.startsWith('notes/lessons/'))
    .filter((path) => {
      const note = read(root, path);
      const id = path.replace(/^.*\//, '').replace(/\.md$/, '');
      return cited.has(id) || cited.has(String(parseNote(note).data.citekey ?? '')) || linkedNames(note).has(file.id);
    })
    .map((path) => ({ name: path, text: read(root, path) }));
}

/** What the rest of the book holds: the approved plan or the promises, and the outlines around this chapter. */
// @tg: implements:: [[openspec:agent-stages#Drafting help knows the book]]
function surroundings(root: string, file: BookFile): { planned: boolean; inputs: Input[] } {
  const plan = approvedPlan(root);
  const files = bookFiles(root).filter((f) => f.exists && !isPart(f));
  const order = plan ? plannedChapters(plan).map((p) => p.id) : files.map((f) => f.id);
  const at = order.indexOf(file.id);
  const builds = [
    ...(plan?.files.find((p) => p.id === file.id)?.buildsOn ?? []),
    ...parseEdges(file.text).filter((e) => e.name === 'builds_on').map((e) => e.target.replace(/^.*\//, '')),
  ];
  const near = new Set([...builds, ...(at < 0 ? [] : [order[at - 1], order[at + 1]])]);
  near.delete(file.id);
  const outlines = files.filter((f) => near.has(f.id)).flatMap((f) => {
    const path = outlinePath(root, f);
    const text = path && read(root, path);
    return text && hasOutline(text) ? [{ name: path, text }] : [];
  });
  return { planned: plan !== null, inputs: [plan ? { name: 'plan.md', text: read(root, PLAN) } : { name: 'chapters.md', text: chapterList(root) }, ...outlines] };
}

function common(root: string, file: BookFile, role: string) {
  const config = requireConfig(root);
  const audience = config.audiences[0] ?? null;
  const readers = audience && findAudience(root, audience);
  const notes = material(root, file);
  const around = surroundings(root, file);
  return {
    config,
    notes: notes.map((n) => n.name),
    planned: around.planned,
    inputs: [
      { name: 'promise.md', text: `Book: ${config.title}. ${config.promise}\nChapter ${file.id} "${file.title}": ${String(file.data.promise ?? '')}` },
      ...(readers ? [{ name: `audience-${audience}.md`, text: readFileSync(readers, 'utf8') }] : []),
      ...around.inputs,
      ...notes,
      ...lessonsInput(root, file, audience, role),
    ],
  };
}

const strings = { type: 'array', items: { type: 'string' } };
const DRAFT = { type: 'object', required: ['text', 'questions'], properties: { text: { type: 'string' }, questions: strings } };
const OUTLINE = {
  type: 'object',
  required: ['sections', 'questions'],
  properties: {
    sections: {
      type: 'array',
      items: {
        type: 'object',
        required: ['heading', 'purpose', 'points', 'sources'],
        properties: { heading: { type: 'string' }, purpose: { type: 'string' }, points: strings, sources: strings, shows: strings, question: { type: 'string' } },
      },
    },
    elsewhere: strings,
    questions: strings,
  },
};

interface OutlineAnswer {
  sections: { heading?: string; purpose?: string; points?: string[]; sources?: string[]; shows?: string[]; question?: string }[];
  elsewhere?: string[];
  questions: string[];
}

const TODO = 'TODO(author):';
/** Every question of the stage is in the text as a marker the gates see. */
const marked = (text: string, questions: string[]): string => {
  const missing = questions.filter((q) => !text.includes(q));
  return [text.trim(), ...missing.map((q) => `${TODO} ${q}`)].filter(Boolean).join('\n\n');
};

export interface Helped {
  path: string;
  questions: string[];
  /** Notes and sources the stage was given. */
  used: string[];
  /** Whether it had the approved plan of the book. */
  planned: boolean;
  /** The outline that stays, when the new one lies beside it. */
  kept?: string;
}

export interface Ask {
  /** What the author wants changed in the outline. */
  about?: string;
  /** One section of the outline to draft. */
  section?: string;
}

const line = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();

/** The name an agent gave a source by, as the input it was given; null when it was not given. */
export function givenAs(name: string, given: string[]): string | null {
  const plain = (s: string) => s.replace(/^\[\[|\]\]$/g, '').replace(/^\.\//, '').replace(/\.md$/, '');
  return given.find((g) => plain(g) === plain(name)) ?? given.find((g) => plain(g).endsWith(`/${plain(name)}`)) ?? null;
}

/** The answer as an outline note: a heading for each section, its purpose, its points and what it rests on. */
// @tg: implements:: [[openspec:agent-stages#Content of an outline]]
function outlineText(a: OutlineAnswer, given: string[], notes: string[]): { text: string; questions: string[] } {
  const failed = (why: string) => new BookError(`the outline run ${why}; the book is unchanged`, EXIT.failed);
  const sections = a.sections.filter((s) => line(s.heading));
  if (!sections.length) throw failed('returned no section');
  const questions: string[] = [];
  const parts = sections.map((s) => {
    const sources = (s.sources ?? []).filter((x) => line(x)).map((x) => {
      const known = givenAs(line(x), given);
      if (!known) throw failed(`names ${line(x)}, which it was not given`);
      return known;
    });
    // The plan and the promise say what a section is for, not what it can rest on.
    const rests = [...new Set(sources)].filter((x) => notes.includes(x));
    const heading = line(s.heading).replace(/^#+\s+/, '');
    const question = line(s.question) || (rests.length ? '' : `No note or source covers "${heading}". What do you want to say here, and from what experience or source?`);
    if (question) questions.push(question);
    return [
      `## ${heading}`,
      ...(line(s.purpose) ? [`Purpose: ${line(s.purpose)}`] : []),
      [...(s.points ?? []).map(line).filter(Boolean).map((p) => `- ${p}`), ...(s.shows ?? []).map(line).filter(Boolean).map((p) => `- Shows: ${p}`)].join('\n'),
      ...(rests.length ? [`Rests on: ${rests.map((r) => `\`${r}\``).join(', ')}`] : []),
      ...(question ? [`${TODO} ${question}`] : []),
    ].filter(Boolean).join('\n\n');
  });
  const elsewhere = (a.elsewhere ?? []).map(line).filter(Boolean);
  const more = a.questions.map(line).filter((q) => q && !questions.includes(q));
  const text = [...more.map((q) => `${TODO} ${q}`), ...(elsewhere.length ? [`Left to other chapters: ${elsewhere.join('; ')}`] : []), ...parts].join('\n\n');
  return { text, questions: [...questions, ...more] };
}

/** Title, front matter and links of an outline note, without what is planned below them. */
const outlineHead = (text: string): string => {
  const note = parseNote(text);
  const rows = note.body.split('\n').filter((l) => /^#\s/.test(l) || EDGE_LINE.test(l));
  return `${text.slice(0, text.length - note.body.length)}${rows.filter((l) => /^#\s/.test(l)).join('\n')}\n\n${rows.filter((l) => EDGE_LINE.test(l)).join('\n')}`.trimEnd();
};

const outlineOf = (root: string, file: BookFile): string => outlinePath(root, file) ?? `notes/outlines/${file.id}-outline.md`;

function requireStage(file: BookFile, stage: 'outline' | 'draft'): void {
  const allowed = stage === 'outline' ? ['idea', 'outline'] : ['draft'];
  if (!allowed.includes(file.stage)) throw new BookError(`${stage} help is for a chapter in ${allowed.join(' or ')}; ${file.id} is in ${file.stage}`, EXIT.problem);
}

// @tg: implements:: [[openspec:agent-stages#Outline runs again]]
export function outlineStage(root: string, io: Io, ref: string, o: Ask = {}): Helped {
  const file = requireFile(root, ref);
  requireStage(file, 'outline');
  const { config, inputs, notes, planned } = common(root, file, 'outline');
  const path = outlineOf(root, file);
  const old = readIf(root, path);
  const present = old !== null && hasOutline(old) ? old : null;
  inputs.push({ name: `${file.id}.md`, text: file.text });
  if (present) inputs.push({ name: 'outline.md', text: present });
  const ran = runStage<OutlineAnswer>(root, io, config, newBudget(), {
    role: 'outline',
    task: [
      o.about && present ? `Revise the outline of chapter ${file.id} in outline.md. Keep what the request does not touch.` : `Propose the outline of chapter ${file.id}.`,
      ...(o.about ? [`The author asks: ${o.about}`] : []),
    ].join('\n\n'),
    inputs,
    schema: OUTLINE,
    chapters: [{ path: file.path, fingerprint: fingerprint(root, file.text) }],
  });
  const { text, questions } = outlineText(ran.data, inputs.map((i) => i.name), notes);

  return withLock(root, io, 'book outline', () => {
    const now = readIf(root, path);
    // Read again: the author may have written an outline while the agent was at work.
    const beside = now !== null && hasOutline(now);
    const to = beside ? proposalOf(path) : path;
    const head = now === null ? `${setFront('', { type: 'Outline', status: 'proposed' })}# Outline of ${file.title}\n\n${edgeLine('plans', `manuscript/${file.id}`)}` : outlineHead(now);
    write(root, to, `${head}\n\n${text}\n`);
    record(root, io, { action: 'outline', target: to, run: ran.record.id, ...(o.about ? { reason: o.about } : {}), fingerprint: snapshot(root, read(root, to)) });
    return { path: to, questions, used: notes, planned, ...(beside ? { kept: path } : {}) };
  });
}

export function takeOutline(root: string, io: Io, ref: string): string {
  const file = requireFile(root, ref);
  requireStage(file, 'outline');
  const path = outlineOf(root, file);
  return withLock(root, io, 'book outline --take', () => {
    takeProposal(root, path, `book outline ${file.id} --about "..."`);
    record(root, io, { action: 'take', target: path, fingerprint: snapshot(root, read(root, path)) });
    return path;
  });
}

interface Slot {
  heading: string;
  /** Where the text goes, and the heading when the chapter does not have it yet. */
  at: number;
  add: boolean;
}

/** The place of a section the outline has and the chapter has not written. */
function slotFor(file: BookFile, outline: string, wanted: string, words: (text: string) => number): Slot {
  const planned = outlineSections(outline);
  const have = sectionsOf(file.text);
  const inChapter = (h: string) => have.find((s) => sameHeading(s.heading, h));
  const open = planned.filter((h) => {
    const s = inChapter(h);
    return !s || !words(file.text.slice(s.body, s.end));
  });
  const heading = planned.find((h) => sameHeading(h, wanted));
  const left = open.length ? `Sections without text: ${open.join('; ')}` : 'Every section of the outline has text';
  if (!heading) throw new BookError(`the outline of ${file.id} has no section "${wanted}". ${left}`, EXIT.problem);
  if (!open.includes(heading)) throw new BookError(`the section "${heading}" of ${file.id} already has text and stays as it is. ${left}`, EXIT.problem);
  const there = inChapter(heading);
  if (there) return { heading, at: there.body, add: false };
  const i = planned.indexOf(heading);
  const before = planned.slice(0, i).reverse().flatMap((h) => inChapter(h) ?? [])[0];
  const after = planned.slice(i + 1).flatMap((h) => inChapter(h) ?? [])[0];
  return { heading, at: before?.end ?? after?.start ?? inChapter('Links')?.start ?? file.text.length, add: true };
}

/** Put text at a position with one blank line around it and nothing else changed. */
function splice(text: string, at: number, added: string): string {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const gap = before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  return `${before}${gap}${added}\n${after && !after.startsWith('\n') ? '\n' : ''}${after}`;
}

// @tg: implements:: [[openspec:agent-stages#Drafting help without invention]]
// @tg: implements:: [[openspec:agent-stages#Draft one section]]
export function draftStage(root: string, io: Io, ref: string, o: Ask = {}): Helped {
  const file = requireFile(root, ref);
  requireStage(file, 'draft');
  const { config, inputs, notes, planned } = common(root, file, 'draft');
  const { words } = formatOf(config);
  const outline = readIf(root, outlineOf(root, file)) ?? '';
  const slot = o.section === undefined ? null : slotFor(file, outline, o.section, words);
  if (!slot && words(parseNote(file.text).body.replace(/^#.*$/m, '')) > 30) {
    throw new BookError(`${file.id} already has text; without --section the draft stage writes only into an empty chapter`, EXIT.problem);
  }
  inputs.push({ name: 'outline.md', text: outline });
  if (slot) inputs.push({ name: `${file.id}.md`, text: file.text });
  inputs.push({ name: 'style.md', text: mergeStyles(root, config.styles).styles.map((s) => s.rules).join('\n\n') });

  const ran = runStage<{ text?: string; questions?: string[] }>(root, io, config, newBudget(), {
    role: 'draft',
    task: slot
      ? `Write only the section "${slot.heading}" of chapter ${file.id} after its outline, without its heading. The chapter as it is now is in ${file.id}.md: go on from it, repeat nothing it says and return none of it.`
      : `Write the draft of chapter ${file.id} after its outline, without the chapter title. Give each section of the outline its heading, with ##.`,
    inputs,
    schema: DRAFT,
    chapters: [{ path: file.path, fingerprint: fingerprint(root, file.text) }],
  });
  const questions = (ran.data.questions ?? []).map(line).filter(Boolean);
  const text = String(ran.data.text ?? '').trim();
  if (!text) throw new BookError('the draft run returned no text; the book is unchanged', EXIT.failed);

  return withLock(root, io, 'book draft', () => {
    const now = read(root, file.path);
    if (now !== file.text) throw new BookError(`${file.path} changed while the agent was at work; nothing was written. Run the command again`, EXIT.problem);
    if (slot) write(root, file.path, splice(now, slot.at, `${slot.add ? `## ${slot.heading}\n\n` : ''}${marked(nested(text, slot.heading), questions)}`));
    else write(root, file.path, `${now.trimEnd()}\n\n${marked(text, questions)}\n`);
    raiseOrigin(root, file.path, 'ai-generated');
    record(root, io, { action: 'draft', target: file.path, run: ran.record.id, ...(slot ? { section: slot.heading } : {}), fingerprint: snapshot(root, read(root, file.path)) });
    return { path: file.path, questions, used: notes, planned };
  });
}
