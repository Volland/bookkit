// One editable source per figure. SVG, print SVG and PNG are generated from it and never edited.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { insideMargin, trimSize } from '../build/index.js';
import type { Config } from '../config.js';
import { BookError, EXIT, PKG_ROOT, type Io } from '../io.js';
import { images, parseEdges, parseNote, setFront } from '../markdown.js';
import { loadProfile } from '../profiles.js';
import { bookFiles, read, readIf, walk, write, type BookFile } from '../project.js';
import { checkScene } from './checks.js';
import { readScene, sceneFile } from './excalidraw.js';
import { fromSvg, type Imported } from './importsvg.js';
import { fromMermaid } from './mermaid.js';
import { ACCENTS, DEFAULT_ACCENT } from './palette.js';
import { toSvg } from './svg.js';

const MANIFEST = 'figures/out/manifest.json';
export const sourceOf = (name: string): string => `figures/${name}.excalidraw`;
export const noteOf = (name: string): string => `figures/${name}.md`;
export const outputsOf = (name: string): { screen: string; print: string; png: string } => ({
  screen: `figures/out/screen/${name}.svg`,
  print: `figures/out/print/${name}.svg`,
  png: `manuscript/images/${name}.png`,
});

export const figureNames = (root: string): string[] =>
  walk(root, 'figures', '.excalidraw').filter((p) => p.split('/').length === 2).map((p) => basename(p, '.excalidraw'));

const hash = (data: Buffer | string): string => createHash('sha256').update(data).digest('hex').slice(0, 16);
const hashFile = (root: string, rel: string): string | null => (existsSync(join(root, rel)) ? hash(readFileSync(join(root, rel))) : null);

export interface Use {
  chapter: string;
  alt: string;
}

const nameIn = (ref: string): string => basename(ref).replace(/\.\w+$/, '');

/** The figures a text embeds: an image whose name is the name of a figure source. */
export function embedded(text: string, names: string[]): { name: string; alt: string }[] {
  return images(text)
    .map(({ ref, alt }) => ({ name: nameIn(ref), alt }))
    .filter((e) => names.includes(e.name));
}

const uses = (root: string, name: string): Use[] =>
  bookFiles(root)
    .filter((f) => f.exists)
    .flatMap((f) => embedded(f.text, [name]).map((e) => ({ chapter: f.id, alt: e.alt })));

export function accentOf(io: Io, config: Config): string {
  const set = config.figures.palette;
  if (set !== 'profile') return ACCENTS[set] ?? DEFAULT_ACCENT;
  try {
    const own = String(loadProfile(io, config.author).data.accent ?? '');
    return /^#[0-9a-f]{6}$/i.test(own) ? own.toLowerCase() : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

/** Width of the text block of a printed page, in points. */
export function textWidth(config: Config): number {
  const [width] = trimSize(config.layout.trim);
  const inches = (v: string) => (v.endsWith('mm') ? parseFloat(v) / 25.4 : parseFloat(v));
  return (width - inches(insideMargin(config, 300)) - inches(config.layout.margins.outside)) * 72;
}

type Manifest = Record<string, { source: string; outputs: Record<string, string> }>;
const manifest = (root: string): Manifest => JSON.parse(readIf(root, MANIFEST) ?? '{}') as Manifest;

/** A generated file that was edited, or is older than its source. */
// @tg: implements:: [[openspec:figures#One source per figure]]
export function staleness(root: string, name: string): string[] {
  const made = manifest(root)[name];
  const redo = `run \`book figures\``;
  if (!made) return [`${sourceOf(name)} has no generated files yet; ${redo}`];
  const out: string[] = [];
  if (made.source !== hashFile(root, sourceOf(name))) out.push(`${sourceOf(name)} changed after its files were generated; ${redo}`);
  for (const [path, was] of Object.entries(made.outputs)) {
    const now = hashFile(root, path);
    if (now === null) out.push(`${path} is missing; ${redo}`);
    else if (now !== was) out.push(`${path} was edited; edit ${sourceOf(name)} instead and ${redo}`);
  }
  return out;
}

/** Everything wrong with one figure as it stands. */
export function figureProblems(root: string, config: Config, name: string): string[] {
  try {
    const scene = readScene(read(root, sourceOf(name)), sourceOf(name));
    return [...staleness(root, name), ...checkScene(scene, { textWidth: textWidth(config) }).map((p) => `${sourceOf(name)}: ${p}`)];
  } catch (e) {
    return [(e as Error).message];
  }
}

export interface Note {
  alt: string;
  origin: string;
  appearsIn: string[];
}

export function figureNote(root: string, name: string): Note | null {
  const text = readIf(root, noteOf(name));
  if (text === null) return null;
  const data = parseNote(text).data;
  return {
    alt: String(data.alt ?? ''),
    origin: String(data.origin ?? ''),
    appearsIn: parseEdges(text).filter((e) => e.name === 'appears_in').map((e) => e.target.replace(/^.*\//, '')),
  };
}

function writeNote(root: string, name: string, origin: string): void {
  const used = uses(root, name);
  const old = readIf(root, noteOf(name));
  const links = [...new Set(used.map((u) => u.chapter))].map((c) => `appears_in:: [[manuscript/${c}]]`);
  if (old === null) {
    const alt = used.find((u) => u.alt)?.alt ?? '';
    const front = setFront('', { type: 'Figure', kind: 'excalidraw', source: sourceOf(name), output: outputsOf(name).png, alt, origin });
    write(root, noteOf(name), `${front}# ${name}\n\n${links.join('\n')}\n`);
    return;
  }
  const have = figureNote(root, name)!.appearsIn;
  const add = [...new Set(used.map((u) => u.chapter))].filter((c) => !have.includes(c)).map((c) => `appears_in:: [[manuscript/${c}]]`);
  if (add.length) write(root, noteOf(name), `${old.trimEnd()}\n${add.join('\n')}\n`);
}

function png(root: string, io: Io, svg: string, out: string): void {
  if (io.programs.version('typst') === null) throw new BookError('typst is not installed: brew install typst', EXIT.failed);
  const wrapper = '.book/build/figure.typ';
  write(root, wrapper, `#set page(width: auto, height: auto, margin: 0pt, fill: white)\n#image("/${svg}")\n`);
  write(root, out, '');
  try {
    execFileSync('typst', ['compile', '--root', root, '--font-path', join(PKG_ROOT, 'typst', 'fonts'), '--ignore-system-fonts', '--format', 'png', '--ppi', '192', wrapper, out], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new BookError(`typst failed on ${svg}: ${String((e as { stderr?: Buffer }).stderr ?? e)}`, EXIT.failed);
  }
}

/** Generate every output of one figure or all of them. */
// @tg: implements:: [[openspec:figures#Polished look]]
export function generate(root: string, io: Io, config: Config, only?: string): string[] {
  const names = figureNames(root);
  if (only && !names.includes(only)) throw new BookError(`no figure \`${only}\` in figures/`, EXIT.problem);
  const accent = accentOf(io, config);
  const made = manifest(root);
  const done: string[] = [];
  for (const name of only ? [only] : names) {
    const scene = readScene(read(root, sourceOf(name)), sourceOf(name));
    const files = outputsOf(name);
    write(root, files.screen, toSvg(scene, { variant: 'screen', accent }));
    write(root, files.print, toSvg(scene, { variant: 'print' }));
    png(root, io, files.screen, files.png);
    made[name] = { source: hashFile(root, sourceOf(name))!, outputs: Object.fromEntries(Object.values(files).map((p) => [p, hashFile(root, p)!])) };
    write(root, MANIFEST, `${JSON.stringify(made, null, 2)}\n`);
    writeNote(root, name, 'author');
    done.push(name);
  }
  return done;
}

export interface FigureFinding {
  level: 'error' | 'warn';
  file: string;
  message: string;
}

// @tg: implements:: [[openspec:figures#Figure notes]]
export function figureFindings(root: string, config: Config): FigureFinding[] {
  const out: FigureFinding[] = [];
  const names = figureNames(root);
  for (const name of names) {
    const file = sourceOf(name);
    for (const problem of figureProblems(root, config, name)) out.push({ level: 'error', file, message: problem.replace(`${file}: `, '') });
    const note = figureNote(root, name);
    const used = uses(root, name).map((u) => u.chapter);
    if (!used.length) out.push({ level: 'warn', file, message: `no chapter embeds this figure; add ![…](images/${name}.png)` });
    if (!note) continue;
    if (!note.alt) out.push({ level: 'warn', file: noteOf(name), message: 'no alternative text: say in `alt` what a reader who cannot see it needs' });
    for (const chapter of note.appearsIn) {
      if (!used.includes(chapter)) out.push({ level: 'warn', file: noteOf(name), message: `says it appears in ${chapter}, which does not embed it` });
    }
  }
  return out;
}

/** What fingerprints of the rules `v2` took for the figures of a text. Never change it: they are compared with it. */
export function figuresOfTextV2(root: string, text: string): string[] {
  const names = figureNames(root);
  return [...new Set([...text.matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)/g)].map((m) => nameIn(m[1]!)).filter((n) => names.includes(n)))].sort();
}

/** The figure sources a chapter's published text includes, for its fingerprint and its gate. */
export const figuresOfText = (root: string, text: string): string[] => [...new Set(embedded(text, figureNames(root)).map((e) => e.name))].sort();

export function figureGate(root: string, config: Config, file: BookFile): string[] {
  return figuresOfText(root, file.text).flatMap((name) => figureProblems(root, config, name).map((p) => `figure: ${p}`));
}

/** Convert a Mermaid or SVG file into an Excalidraw source, once. */
// @tg: implements:: [[openspec:figures#Mermaid and SVG as starting points]]
export function importFigure(root: string, from: string, o: { name?: string; force?: boolean }): { path: string; left: string[] } {
  if (!existsSync(from)) throw new BookError(`${from} does not exist`, EXIT.problem);
  const ext = from.toLowerCase().replace(/^.*\./, '');
  const source = readFileSync(from, 'utf8');
  const label = basename(from);
  let imported: Imported;
  if (ext === 'svg') imported = fromSvg(source, label);
  else if (ext === 'mmd' || ext === 'mermaid' || ext === 'md') imported = fromMermaid(source, label);
  else throw new BookError(`import takes an .svg or a Mermaid .mmd file, not ${label}`);
  return saveSource(root, o.name ?? basename(from).replace(/\.\w+$/, ''), imported.elements, `imported from ${label}`, o.force, imported.left);
}

export function saveSource(root: string, name: string, elements: Record<string, unknown>[], source: string, force?: boolean, left: string[] = []): { path: string; left: string[] } {
  if (!/^[\p{L}\p{N}_-]+$/u.test(name)) throw new BookError(`a figure name holds letters, digits, - and _, not \`${name}\``);
  const path = sourceOf(name);
  if (existsSync(join(root, path)) && !force) throw new BookError(`${path} exists; --force replaces it, losing any edit made there`, EXIT.problem);
  if (!elements.length) throw new BookError('nothing to draw was found', EXIT.problem);
  write(root, path, sceneFile(elements, source));
  return { path, left };
}

export function setFigureOrigin(root: string, name: string, origin: string): void {
  writeNote(root, name, origin);
  write(root, noteOf(name), setFront(read(root, noteOf(name)), { origin }));
}
