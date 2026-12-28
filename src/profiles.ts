// Style guides, audiences and the author profile: files that people, agents and checks all read.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { BookError, PKG_ROOT, type Io } from './io.js';
import { noteTypes, parseEdges, parseNote, setFront } from './markdown.js';
import { readIf, walk, write } from './project.js';
import type { Config } from './config.js';
import { packsIn } from './packs/registry.js';

/** Every limit a check knows, per 1,000 words unless the name says otherwise. */
export const KNOWN_LIMITS = new Set([
  'em_dashes', 'contrast_formulas', 'aphorisms', 'stock_phrases', 'filler_links', 'instant_answers',
  'question_runs', 'repeated_openers', 'mirrored_pairs', 'short_paragraphs', 'triplets',
  'chat_leftovers', 'doubled_sentences', 'banned_words', 'this_openers',
]);

export interface Style {
  name: string;
  file: string;
  limits: Record<string, number>;
  banned: string[];
  allow: string[];
  rules: string;
}

function findStyle(root: string, name: string): string {
  for (const file of [join(root, 'styles', `${name}.md`), ...packsIn(root).map((p) => join(p.dir, 'styles', `${name}.md`)), join(PKG_ROOT, 'styles', `${name}.md`)]) {
    if (existsSync(file)) return file;
  }
  throw new BookError(`style \`${name}\` not found in ${join(root, 'styles')}, in a pack of the book or in the tool`);
}

// @tg: implements:: [[openspec:writing-profiles#Style guides]]
export function loadStyle(root: string, name: string): Style {
  const file = findStyle(root, name);
  const note = parseNote(readFileSync(file, 'utf8'));
  const limits: Record<string, number> = {};
  for (const [k, v] of Object.entries((note.data.limits ?? {}) as Record<string, unknown>)) {
    if (typeof v === 'number') limits[k] = v;
  }
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
  return { name, file, limits, banned: list(note.data.banned), allow: list(note.data.allow), rules: note.body.trim() };
}

export interface Merged {
  limits: Record<string, { value: number; style: string; file: string }>;
  banned: { word: string; style: string; file: string }[];
  allow: string[];
  unknown: { limit: string; style: string; file: string }[];
  styles: Style[];
}

/** A later style overrides the same limit of an earlier one. */
export function mergeStyles(root: string, names: string[]): Merged {
  const out: Merged = { limits: {}, banned: [], allow: [], unknown: [], styles: [] };
  for (const name of names) {
    const s = loadStyle(root, name);
    out.styles.push(s);
    for (const [k, value] of Object.entries(s.limits)) {
      if (!KNOWN_LIMITS.has(k)) out.unknown.push({ limit: k, style: name, file: s.file });
      else out.limits[k] = { value, style: name, file: s.file };
    }
    out.banned.push(...s.banned.map((word) => ({ word, style: name, file: s.file })));
    out.allow.push(...s.allow);
  }
  return out;
}

/** The styles as a role reads them: their rules, and the words the wording check will reject. */
// @tg: implements:: [[openspec:writing-profiles#Style guides]]
export function styleInput(root: string, names: string[]): { name: string; text: string } {
  const m = mergeStyles(root, names);
  const banned = m.banned.filter((b) => !m.allow.includes(b.word)).map((b) => b.word);
  return { name: 'style.md', text: [...m.styles.map((s) => s.rules), banned.length ? `Banned words: ${banned.join(', ')}` : ''].join('\n\n').trim() };
}

export interface Audience {
  name: string;
  file: string;
  priority: 'primary' | 'secondary';
  knows: string[];
  text: string;
}

export function findAudience(root: string, name: string): string | null {
  for (const file of [join(root, 'audiences', `${name}.md`), ...packsIn(root).map((p) => join(p.dir, 'audiences', `${name}.md`)), join(PKG_ROOT, 'audiences', `${name}.md`)]) {
    if (existsSync(file)) return file;
  }
  return null;
}

// @tg: implements:: [[openspec:writing-profiles#Audiences]]
export function loadAudiences(root: string, names: string[]): { audiences: Audience[]; errors: string[] } {
  const audiences: Audience[] = [];
  const errors: string[] = [];
  for (const name of names) {
    const file = findAudience(root, name);
    if (!file) {
      errors.push(`audience \`${name}\` not found in audiences/`);
      continue;
    }
    const text = readFileSync(file, 'utf8');
    const note = parseNote(text);
    if (!noteTypes(note.data).includes('Audience')) errors.push(`audiences/${name}.md has no \`type: Audience\``);
    audiences.push({
      name,
      file,
      priority: note.data.priority === 'secondary' ? 'secondary' : 'primary',
      knows: parseEdges(text).filter((e) => e.name === 'already_knows').map((e) => basename(e.target)),
      text: note.body.trim(),
    });
  }
  const primary = audiences.filter((a) => a.priority === 'primary');
  if (primary.length !== 1) errors.push(`the book needs exactly one primary audience and names ${primary.length}; set \`priority: primary\` in audiences/${names[0] ?? '<name>'}.md and \`secondary\` in the others`);
  return { audiences, errors };
}

/** The main reader of the setup is the first audience, and the notes have to say the same. */
export function markMainReader(root: string, names: string[]): void {
  names.forEach((name, i) => {
    const path = `audiences/${name}.md`;
    const text = readIf(root, path);
    const priority = i === 0 ? 'primary' : 'secondary';
    if (text !== null && (parseNote(text).data.priority ?? 'primary') !== priority) write(root, path, setFront(text, { priority }));
  });
}

/** Ideas a chapter relies on that neither the reader knows nor this or an earlier chapter introduces. */
export function unintroducedIdeas(chapters: string[], upTo: number, audience: Audience): string[] {
  const introduced = new Set(audience.knows);
  for (let i = 0; i <= upTo; i++) {
    for (const e of parseEdges(chapters[i]!)) if (e.name === 'introduces') introduced.add(basename(e.target));
  }
  return parseEdges(chapters[upTo]!)
    .filter((e) => e.name === 'relies_on')
    .map((e) => basename(e.target))
    .filter((idea) => !introduced.has(idea));
}

export interface Profile {
  id: string;
  file: string;
  name: string;
  bio: string;
  links: string[];
  data: Record<string, unknown>;
}

export function configDir(io: Pick<Io, 'env'>): string {
  return io.env.BOOKKIT_CONFIG_DIR ?? join(io.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'bookkit');
}

export const profileFile = (io: Io, id: string): string => join(configDir(io), 'profiles', `${id}.md`);

export function listProfiles(io: Io): string[] {
  const dir = join(configDir(io), 'profiles');
  return walk(dir, '.', '.md').map((f) => basename(f, '.md'));
}

// The profile is outside the package, so no author's data ships with the tool.
// @tg: implements:: [[openspec:writing-profiles#Own words only]]
// @tg: implements:: [[openspec:writing-profiles#Author profile]]
export function loadProfile(io: Io, id: string): Profile {
  const file = profileFile(io, id);
  if (!existsSync(file)) throw new BookError(`author profile \`${id}\` not found: searched ${join(configDir(io), 'profiles')}`);
  const note = parseNote(readFileSync(file, 'utf8'));
  return {
    id,
    file,
    name: String(note.data.name ?? id),
    bio: note.body.trim(),
    links: Array.isArray(note.data.links) ? note.data.links.map(String) : [],
    data: note.data,
  };
}

export function saveProfile(io: Io, id: string, name: string, bio: string, links: string[]): string {
  const file = profileFile(io, id);
  mkdirSync(join(configDir(io), 'profiles'), { recursive: true });
  const front = [`name: ${JSON.stringify(name)}`, `links: ${JSON.stringify(links)}`].join('\n');
  writeFileSync(file, `---\n${front}\n---\n${bio}\n`, { flag: 'wx' });
  return file;
}

// @tg: implements:: [[openspec:writing-profiles#Show what applies]]
export function describeStyles(root: string, config: Config): string[] {
  const m = mergeStyles(root, config.styles);
  const out = [`Styles in order: ${config.styles.join(', ')}`, '', 'Limits (per 1,000 words):'];
  for (const [k, v] of Object.entries(m.limits).sort()) out.push(`  ${k}: ${v.value}  (${v.style}: ${v.file})`);
  if (m.banned.length) out.push('', 'Banned words:', ...m.banned.map((b) => `  ${b.word}  (${b.style}: ${b.file})`));
  for (const u of m.unknown) out.push('', `Unknown limit \`${u.limit}\` in ${u.style}; no check reads it.`);
  for (const s of m.styles) out.push('', `Rules from ${s.name} (${s.file}):`, s.rules);
  return out;
}
