// Three to five cover concepts from the promise, audience and series of the book.
import { readFileSync } from 'node:fs';
import { runStage } from '../agents/runner.js';
import { requireConfig } from '../config.js';
import { BookError, EXIT, type Io } from '../io.js';
import { parseNote, setFront } from '../markdown.js';
import { findAudience, loadProfile } from '../profiles.js';
import { read, readIf, walk, write } from '../project.js';
import { newBudget } from '../spend.js';
import { withLock } from '../lock.js';
import type { Colors } from './layout.js';

export interface Concept {
  id: string;
  idea: string;
  composition: string;
  colors: Colors;
  prompt: string;
}

export const DEFAULT_COLORS: Colors = { background: '#14213d', text: '#ffffff', accent: '#fca311' };
const NO_TEXT = 'No text, letters, numbers or logos anywhere in the image.';

const hex = (v: unknown, d: string): string => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v).toLowerCase() : d);
const colorsOf = (v: Record<string, unknown> = {}): Colors => ({ background: hex(v.background, DEFAULT_COLORS.background), text: hex(v.text, DEFAULT_COLORS.text), accent: hex(v.accent, DEFAULT_COLORS.accent) });

export const conceptPath = (id: string): string => `cover/concepts/${id}.md`;

export const conceptIds = (root: string): string[] => walk(root, 'cover/concepts', '.md').map((p) => p.replace(/^.*\//, '').replace(/\.md$/, ''));

export function readConcept(root: string, id: string): Concept {
  const text = readIf(root, conceptPath(id));
  if (text === null) {
    const have = conceptIds(root);
    throw new BookError(`no concept \`${id}\`${have.length ? `; concepts: ${have.join(', ')}` : '; run `book cover concepts`'}`, EXIT.problem);
  }
  const data = parseNote(text).data;
  return { id, idea: String(data.idea ?? ''), composition: String(data.composition ?? ''), colors: colorsOf(data.colors as Record<string, unknown>), prompt: String(data.prompt ?? '') };
}

const SCHEMA = {
  type: 'object',
  required: ['concepts'],
  properties: {
    concepts: {
      type: 'array', minItems: 3, maxItems: 5,
      items: {
        type: 'object', required: ['name', 'idea', 'composition', 'colors', 'prompt'],
        properties: {
          name: { type: 'string' }, idea: { type: 'string' }, composition: { type: 'string' }, prompt: { type: 'string' },
          colors: { type: 'object', required: ['background', 'text', 'accent'], properties: { background: { type: 'string' }, text: { type: 'string' }, accent: { type: 'string' } } },
        },
      },
    },
  },
};

interface Raw {
  name: string;
  idea: string;
  composition: string;
  colors: Record<string, unknown>;
  prompt: string;
}

// @tg: implements:: [[openspec:covers#Cover concepts]]
export function concepts(root: string, io: Io): string[] {
  const config = requireConfig(root);
  if (!config.promise.trim()) throw new BookError('the book has no promise yet; add it with `book setup` (the "Promise of the book" line)', EXIT.problem);
  const audience = config.audiences[0];
  const file = audience ? findAudience(root, audience) : null;
  const author = loadProfile(io, config.author).name;
  const about = [`Title: ${config.title}`, config.subtitle && `Subtitle: ${config.subtitle}`, `Author: ${author}`, `Promise: ${config.promise}`, config.publication.series && `Series: ${config.publication.series}`].filter(Boolean).join('\n');
  const ran = runStage<{ concepts: Raw[] }>(root, io, config, newBudget(), {
    role: 'cover',
    task: 'Propose three to five distinct cover concepts.',
    inputs: [{ name: 'book.md', text: about }, ...(file ? [{ name: `audience-${audience}.md`, text: readFileSync(file, 'utf8') }] : [])],
    schema: SCHEMA,
    chapters: [],
  });
  const list = ran.data.concepts ?? [];
  if (list.length < 3) throw new BookError(`the run returned ${list.length} concept(s), at least three are needed; nothing was written`, EXIT.failed);
  return withLock(root, io, 'book cover concepts', () => {
    const taken = new Set(conceptIds(root));
    return list.map((c) => {
      const base = String(c.name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'concept';
      let id = base;
      for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
      taken.add(id);
      const prompt = /no text/i.test(c.prompt) ? c.prompt : `${c.prompt.trim().replace(/\.?$/, '.')} ${NO_TEXT}`;
      const front = setFront('', { type: 'CoverConcept', idea: c.idea, composition: c.composition, colors: colorsOf(c.colors), prompt });
      write(root, conceptPath(id), `${front}# ${c.name}\n\n${c.idea}\n`);
      return id;
    });
  });
}

export const conceptText = (root: string, id: string): string => read(root, conceptPath(id));
