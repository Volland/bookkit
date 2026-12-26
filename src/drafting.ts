// Outline and draft help. A stage uses the author's notes and sources, marks every gap and
// invents nothing; the tool writes what it returns.
import { readFileSync } from 'node:fs';
import { runStage } from './agents/runner.js';
import { requireConfig } from './config.js';
import { BookError, EXIT, type Io } from './io.js';
import { fingerprint, record, snapshot } from './history.js';
import { parseEdges, parseNote, setFront } from './markdown.js';
import { formatOf } from './formats/index.js';
import { findAudience, mergeStyles } from './profiles.js';
import { read, readIf, requireFile, walk, write, type BookFile } from './project.js';
import { outlinePath } from './gates.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { newBudget } from './spend.js';
import { raiseOrigin } from './review/store.js';

/** Notes and sources that say they belong to this chapter, and the sources it cites. */
function material(root: string, file: BookFile): { name: string; text: string }[] {
  const cited = new Set([...file.text.matchAll(/@([\p{L}\p{N}_-]+)/gu)].map((m) => m[1]!));
  return ['notes', 'resources', 'papers']
    .flatMap((dir) => walk(root, dir, '.md'))
    .filter((path) => !path.startsWith('notes/outlines/') && !path.startsWith('notes/lessons/'))
    .filter((path) => {
      const note = read(root, path);
      const id = path.replace(/^.*\//, '').replace(/\.md$/, '');
      return cited.has(id) || cited.has(String(parseNote(note).data.citekey ?? '')) || parseEdges(note).some((e) => e.target.replace(/^.*\//, '') === file.id);
    })
    .map((path) => ({ name: path, text: read(root, path) }));
}

function common(root: string, file: BookFile, role: string) {
  const config = requireConfig(root);
  const audience = config.audiences[0] ?? null;
  const readers = audience && findAudience(root, audience);
  return {
    config,
    inputs: [
      { name: 'promise.md', text: `Book: ${config.title}. ${config.promise}\nChapter ${file.id} "${file.title}": ${String(file.data.promise ?? '')}` },
      ...(readers ? [{ name: `audience-${audience}.md`, text: readFileSync(readers, 'utf8') }] : []),
      ...material(root, file),
      ...lessonsInput(root, file, audience, role),
    ],
  };
}

const TEXT_SCHEMA = (key: string) => ({
  type: 'object',
  required: [key, 'questions'],
  properties: { [key]: { type: 'string' }, questions: { type: 'array', items: { type: 'string' } } },
});

/** Every question of the stage is in the text as a marker the gates see. */
const marked = (text: string, questions: string[]): string => {
  const missing = questions.filter((q) => !text.includes(q));
  return [text.trim(), ...missing.map((q) => `TODO(author): ${q}`)].join('\n\n');
};

export interface Helped {
  path: string;
  questions: string[];
  /** Notes and sources the stage was given. */
  used: string[];
}

// @tg: implements:: [[openspec:agent-stages#Drafting help without invention]]
export function draftStage(root: string, io: Io, stage: 'outline' | 'draft', ref: string): Helped {
  const file = requireFile(root, ref);
  const allowed = stage === 'outline' ? ['idea', 'outline'] : ['draft'];
  if (!allowed.includes(file.stage)) throw new BookError(`${stage} help is for a chapter in ${allowed.join(' or ')}; ${file.id} is in ${file.stage}`, EXIT.problem);
  const { config, inputs } = common(root, file, stage);
  const outline = outlinePath(root, file) ?? `notes/outlines/${file.id}-outline.md`;
  const written = parseNote(file.text).body.replace(/^#.*$/m, '');
  if (stage === 'draft') {
    if (formatOf(config).words(written) > 30) throw new BookError(`${file.id} already has text; the draft stage writes only into an empty chapter`, EXIT.problem);
    inputs.push({ name: 'outline.md', text: readIf(root, outline) ?? '' });
    inputs.push({ name: 'style.md', text: mergeStyles(root, config.styles).styles.map((s) => s.rules).join('\n\n') });
  } else inputs.push({ name: `${file.id}.md`, text: file.text });

  const key = stage === 'outline' ? 'outline' : 'text';
  const ran = runStage<{ outline?: string; text?: string; questions?: string[] }>(root, io, config, newBudget(), {
    role: stage,
    task: stage === 'outline' ? `Propose the outline of chapter ${file.id} as a Markdown list.` : `Write the draft of chapter ${file.id} after its outline, without the chapter title.`,
    inputs,
    schema: TEXT_SCHEMA(key),
    chapters: [{ path: file.path, fingerprint: fingerprint(root, file.text) }],
  });
  const questions = ran.data.questions ?? [];
  const body = String(ran.data[key] ?? '').trim();
  if (!body) throw new BookError(`the ${stage} run returned no ${key}; the book is unchanged`, EXIT.failed);

  return withLock(root, io, `book ${stage}`, () => {
    const path = stage === 'outline' ? outline : file.path;
    const old = readIf(root, path) ?? `${setFront('', { type: 'Outline', status: 'proposed' })}# Outline of ${file.title}\n\nplans:: [[manuscript/${file.id}]]\n`;
    const kept = old.replace(/^- ?\n/m, '').trimEnd();
    write(root, path, `${kept}\n\n${marked(body, questions)}\n`);
    if (stage === 'draft') raiseOrigin(root, file.path, 'ai-generated');
    record(root, io, { action: stage, target: path, run: ran.record.id, fingerprint: snapshot(root, read(root, path)) });
    const used = inputs.map((i) => i.name).filter((n) => /^(notes|resources|papers)\//.test(n) && !n.startsWith('notes/lessons/') && !n.startsWith('notes/outlines/'));
    return { path, questions, used };
  });
}
