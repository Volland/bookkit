// What reviews taught that holds beyond one comment: proposed when a rule repeats, adopted by
// the author, and then part of what every later stage reads.
import { basename } from 'node:path';
import { BookError, requireAuthor, today, type Io } from './io.js';
import { withLock } from './lock.js';
import { edgeLine, noteTypes, parseEdges, parseNote, setFront } from './markdown.js';
import { read, readIf, walk, write, type BookFile } from './project.js';
import { allReviews } from './reviews.js';
import { history, record } from './history.js';

export interface Lesson {
  name: string;
  path: string;
  status: string;
  rule: string;
  applies: string[];
}

export function lessons(root: string): Lesson[] {
  return walk(root, 'notes', '.md').flatMap((path) => {
    const text = read(root, path);
    const { data } = parseNote(text);
    if (!noteTypes(data).includes('Lesson')) return [];
    const applies = parseEdges(text).filter((e) => e.name === 'applies_to').map((e) => basename(e.target, '.md'));
    return [{ name: basename(path, '.md'), path, status: String(data.status ?? 'proposed'), rule: String(data.rule ?? ''), applies }];
  });
}

const promptOf = (role: string): string => `prompts/${role}.md`;

/** Whether a role already has the rule in its instructions, because the author taught it. */
// @tg: implements:: [[openspec:feedback-memory#Taught lesson is given once]]
const taught = (root: string, l: Lesson, role: string): boolean =>
  history(root).some((e) => e.action === 'teach' && e.target === l.path && e.role === role) && (readIf(root, promptOf(role)) ?? '').includes(l.rule);

/** The layers of the book that hold the rule of a lesson. */
export const promptsWith = (root: string, l: Lesson): string[] => (l.rule ? walk(root, 'prompts', '.md').filter((p) => !p.startsWith('prompts/edited/') && read(root, p).includes(l.rule)) : []);

/** Adopted lessons for the book, this chapter or this reader, as one input of a stage. */
// @tg: implements:: [[openspec:feedback-memory#Lessons reach the next chapter]]
export function lessonsInput(root: string, file: BookFile | null, audience: string | null, role: string): { name: string; text: string }[] {
  const mine = lessons(root).filter(
    (l) => l.status === 'adopted' && l.rule && (!l.applies.length || l.applies.some((a) => a === 'book' || a === file?.id || a === audience)) && !taught(root, l, role),
  );
  return mine.length ? [{ name: 'lessons.md', text: `Lessons of earlier reviews. Follow each.\n\n${mine.map((l) => `- ${l.rule}`).join('\n')}` }] : [];
}

const key = (rule: string): string => rule.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const slug = (rule: string): string => key(rule).replace(/ /g, '-').slice(0, 60) || 'lesson';

/** Propose lessons for rules that accepted findings of two chapters name. Returns the new notes. */
// @tg: implements:: [[openspec:feedback-memory#Lessons]]
export function proposeLessons(root: string): string[] {
  const groups = new Map<string, { rule: string; kind: string; reviews: Set<string>; chapters: Set<string> }>();
  for (const r of allReviews(root)) {
    for (const f of r.findings) {
      if (!key(f.rule) || (f.status !== 'accepted' && f.status !== 'done')) continue;
      const g = groups.get(key(f.rule)) ?? { rule: f.rule, kind: f.kind, reviews: new Set<string>(), chapters: new Set<string>() };
      g.reviews.add(r.id);
      g.chapters.add(f.target);
      groups.set(key(f.rule), g);
    }
  }
  const have = new Set(lessons(root).map((l) => key(l.rule)));
  const kinds = ['structure', 'clarity', 'accuracy', 'code', 'missing', 'style', 'wording', 'consistency', 'citation'];
  const out: string[] = [];
  for (const [k, g] of groups) {
    if (g.chapters.size < 2 || have.has(k)) continue;
    const path = `notes/lessons/${slug(g.rule)}.md`;
    const front = setFront('', { type: 'Lesson', kind: kinds.includes(g.kind) ? g.kind : 'clarity', status: 'proposed', rule: g.rule });
    const edges = [...[...g.reviews].map((id) => edgeLine('learned_from', `reviews/${id}`)), edgeLine('applies_to', 'manuscript/book')];
    write(root, path, `${front}# ${g.rule}\n\n${edges.join('\n')}\n`);
    out.push(path);
  }
  return out;
}

/** After three rejections of one rule, say what would allow it; never change a style file. */
// @tg: implements:: [[openspec:feedback-memory#Rejections teach too]]
export function styleSuggestions(root: string): string[] {
  const rejected = new Map<string, { rule: string; ids: Set<string> }>();
  for (const r of allReviews(root)) {
    for (const f of r.findings) {
      if (!key(f.rule) || f.status !== 'rejected') continue;
      const g = rejected.get(key(f.rule)) ?? { rule: f.rule, ids: new Set<string>() };
      g.ids.add(`${f.target}#${f.finding}`);
      rejected.set(key(f.rule), g);
    }
  }
  return [...rejected.values()]
    .filter((g) => g.ids.size >= 3)
    .map((g) => `You rejected "${g.rule}" ${g.ids.size} times. To allow it, add to a style file of the book: "- Allowed: do not report \\"${g.rule}\\"."`);
}

/** Put the rule of an adopted lesson into the instructions of one role. */
// @tg: implements:: [[openspec:feedback-memory#Lesson becomes an instruction]]
export async function teachLesson(root: string, io: Io, ref: string, role: string): Promise<string> {
  const want = basename(ref, '.md');
  const l = lessons(root).find((x) => x.name === want);
  if (!l) throw new BookError(`no lesson \`${ref}\` in notes/lessons/`, 1);
  if (l.status !== 'adopted') throw new BookError(`the lesson ${l.name} is ${l.status}; adopt it first with \`book lesson adopt ${l.name}\``, 1);
  if (l.applies.length && !l.applies.includes('book')) throw new BookError(`the lesson ${l.name} applies only to ${l.applies.join(', ')}, and reaches the reviews of ${l.applies.join(', ')} already`, 1);
  if (taught(root, l, role)) throw new BookError(`${promptOf(role)} holds this rule already`, 1);
  const path = promptOf(role);
  const line = `- ${l.rule}`;
  io.out(`${path} gets this line:`);
  io.out(line);
  await requireAuthor(io, `Teach this to the role ${role}?`, `book lesson teach ${l.name} --role ${role}`);
  return withLock(root, io, 'book lesson teach', () => {
    const before = readIf(root, path) ?? '';
    if (!before.includes(l.rule)) write(root, path, `${before.trim() ? `${before.trimEnd()}\n` : ''}${line}\n`);
    record(root, io, { action: 'teach', target: l.path, lesson: l.name, role });
    return path;
  });
}

export async function decideLesson(root: string, io: Io, ref: string, to: 'adopted' | 'retired'): Promise<Lesson> {
  const want = basename(ref, '.md');
  const found = lessons(root).find((l) => l.name === want);
  if (!found) throw new BookError(`no lesson \`${ref}\` in notes/lessons/`, 1);
  const verb = to === 'adopted' ? 'adopt' : 'discard';
  await requireAuthor(io, `${verb === 'adopt' ? 'Adopt' : 'Discard'} the lesson "${found.rule}"?`, `book lesson ${verb} ${found.name}`);
  withLock(root, io, `book lesson ${verb}`, () => {
    write(root, found.path, setFront(read(root, found.path), { status: to, decided: today(io) }));
    record(root, io, { action: 'lesson', target: found.path, decision: to });
  });
  return { ...found, status: to };
}
