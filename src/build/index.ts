// print, screen, epub and leanpub from the same Markdown.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { requireConfig, type Config } from '../config.js';
import { flowOf } from '../flows/index.js';
import { BookError, PKG_ROOT, type Io } from '../io.js';
import { images as imagesIn, sha } from '../markdown.js';
import type { Clean } from '../formats/format.js';
import { markua, joinLines } from '../formats/markua.js';
import { bookFiles, isPart, put, readIf, write, walk, type BookFile } from '../project.js';
import { loadProfile } from '../profiles.js';
import { codeColumns, renderSnippets } from '../listings.js';
import { bibliography, cite, sourceNotes, sources, type Source } from './citations.js';
import { fixDigitApostrophes, MATTER_TYPST, translate, type Problem } from './markua.js';
import { checkPrograms, checkVersions } from './programs.js';
import { copyrightData } from './copyright.js';
import { records } from '../cover/record.js';

export type Target = 'print' | 'screen' | 'epub' | 'leanpub';
export const TARGETS: Target[] = ['print', 'screen', 'epub', 'leanpub'];
export const OUT = 'dist';
const WORK = '.book/build';
const PANDOC_FROM = 'markdown+smart-implicit_header_references-citations';

export interface Result {
  target: Target;
  path: string;
  pages?: number;
  size: number;
  placeholder?: boolean;
  warnings: string[];
}

export const slug = (title: string): string =>
  title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'book';

export function outputName(config: Config, target: Target): string {
  const s = slug(config.title);
  return { print: `${s}-kdp.pdf`, screen: `${s}-screen.pdf`, epub: `${s}.epub`, leanpub: 'leanpub/manuscript' }[target];
}

/** The least inside margin KDP allows for a page count, in inches. */
export function kdpGutter(pages: number): number {
  if (pages <= 150) return 0.375;
  if (pages <= 300) return 0.5;
  if (pages <= 500) return 0.625;
  if (pages <= 700) return 0.75;
  return 0.875;
}

const inches = (v: string): number => (v.endsWith('mm') ? parseFloat(v) / 25.4 : v.endsWith('pt') ? parseFloat(v) / 72 : parseFloat(v));

/** Our default sits a quarter inch above the KDP minimum; a set margin is kept, but never below it. */
// @tg: implements:: [[openspec:book-build#Print interior for KDP]]
export function insideMargin(config: Config, pages: number): string {
  const set = config.layout.margins.inside;
  return set ? `${Math.max(inches(set), kdpGutter(pages))}in` : `${kdpGutter(pages) + 0.25}in`;
}

export function trimSize(trim: string): [number, number] {
  const m = /^([\d.]+)x([\d.]+)in$/.exec(trim);
  if (!m) throw new BookError(`layout.trim must look like 6x9in, not \`${trim}\``);
  return [Number(m[1]), Number(m[2])];
}

// ---------------------------------------------------------------- engine files

/** The folder the layout comes from: the ejected copy, else the tool; single overrides replace one file. */
// @tg: implements:: [[openspec:engine-versioning#Template override]]
function stageEngine(root: string, work: string): { dir: string; fonts: string[] } {
  const ejected = join(root, 'engine');
  const source = existsSync(ejected) ? ejected : join(PKG_ROOT, 'typst');
  const dir = join(work, 'engine');
  rmSync(dir, { recursive: true, force: true });
  cpSync(source, dir, { recursive: true, filter: (p) => !p.startsWith(join(source, 'fonts')) });
  for (const file of walk(root, 'overrides')) {
    const to = join(dir, file.slice('overrides/'.length));
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join(root, file), to);
  }
  const fonts = [join(source, 'fonts'), join(root, 'overrides', 'fonts')].filter((p) => existsSync(p));
  return { dir, fonts: fonts.length ? fonts : [join(PKG_ROOT, 'typst', 'fonts')] };
}

export const overrides = (root: string): string[] => walk(root, 'overrides');

const fontArgs = (fonts: string[]): string[] => [...fonts.flatMap((f) => ['--font-path', f]), '--ignore-system-fonts'];

function run(program: string, args: string[], cwd: string): string {
  try {
    return execFileSync(program, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 });
  } catch (e) {
    const err = e as { stderr?: string; message: string };
    throw new BookError(`${program} failed:\n${(err.stderr || err.message).trim()}`);
  }
}

// ---------------------------------------------------------------- assembling

export interface Prepared {
  file: BookFile;
  /** Current code and resolved citations, graph lines still in. */
  text: string;
}

export interface Assembled {
  files: Prepared[];
  cited: string[];
  sources: Map<string, Source>;
}

export function prepare(root: string, config: Config): Assembled {
  const all = sources(root);
  const cited: string[] = [];
  const problems: string[] = [];
  const columns = codeColumns(config.layout.trim, config.gates.code_columns);
  const files = bookFiles(root).map((file) => {
    if (!file.exists) throw new BookError(`${file.path} is listed in Book.txt and does not exist`, 1);
    const snippets = renderSnippets(root, file.text, columns);
    for (const l of snippets.listings) if (l.error) problems.push(`${file.path}:${l.line}: ${l.error}`);
    const citing = cite(snippets.text, all);
    for (const m of citing.missing) problems.push(`${file.path}:${m.line}: no source note for the citation key \`${m.key}\``);
    cited.push(...citing.used);
    return { file, text: citing.text };
  });
  if (problems.length) throw new BookError(problems.join('\n'), 1);
  return { files, cited, sources: all };
}

const report = (problems: Problem[]): void => {
  if (problems.length) throw new BookError(problems.map((p) => `${p.file}:${p.line}: ${p.message}`).join('\n'), 1);
};

/** The targets of this file are made from Markua; another format brings its own. */
function cleaned(p: Prepared): Clean {
  const clean = markua.clean(p.text);
  report(clean.leftovers.map((l) => ({ file: p.file.path, line: l.line, message: `${l.what} would reach readers` })));
  return clean;
}

const imageFile = (root: string, chapter: string, ref: string): string | null => {
  if (/^[a-z]+:/.test(ref)) return null;
  const bases = [dirname(join(root, chapter)), join(root, 'manuscript'), join(root, 'manuscript', 'resources'), root];
  for (const base of bases) {
    const file = resolve(base, ref);
    if (file.startsWith(root) && existsSync(file)) return file;
  }
  return null;
};

/** A figure's generated variant wins over the image the chapter names. */
function variant(root: string, file: string, kind: 'print' | 'screen'): string {
  const stem = basename(file, extname(file));
  const made = join(root, 'figures', 'out', kind, `${stem}.svg`);
  return existsSync(made) ? made : file;
}

export function assemble(root: string, config: Config, a: Assembled, target: 'print' | 'screen' | 'epub'): string {
  const typst = target !== 'epub';
  const parts: string[] = [];
  const problems: Problem[] = [];
  let matter = 'front';
  if (typst) parts.push(['```{=typst}', ...MATTER_TYPST.front!, '```'].join('\n'));
  const gray = target === 'print' && config.layout.interior === 'bw';
  for (const p of a.files) {
    if (p.file.matter !== matter) {
      matter = p.file.matter;
      if (typst) parts.push(['```{=typst}', ...MATTER_TYPST[matter]!, '```'].join('\n'));
    }
    const t = translate(cleaned(p).lines, {
      file: p.file.path,
      part: isPart(p.file),
      typst,
      labels: config.build.labels,
      needAlt: target === 'epub',
      image(ref) {
        const found = imageFile(root, p.file.path, ref);
        if (!found) return null;
        const best = variant(root, found, gray ? 'print' : 'screen');
        return typst ? `/${relative(root, best)}` : found;
      },
    });
    problems.push(...t.problems);
    parts.push(t.text);
    if (p.file.role === 'bibliography' && a.cited.length) parts.push(bibliography(a.cited, a.sources));
  }
  report(problems);
  if (a.cited.length && !a.files.some((p) => p.file.role === 'bibliography')) parts.push(`# Bibliography\n\n${bibliography(a.cited, a.sources)}`);
  return `${parts.join('\n\n')}\n`;
}

// ---------------------------------------------------------------- outputs

const typstString = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const typstArray = (items: string[]): string => `(${items.map((i) => `${typstString(i)},`).join('')})`;

function meta(config: Config, author: string, target: 'print' | 'screen', pages: number): string {
  const [w, h] = trimSize(config.layout.trim);
  const c = copyrightData(config, author, target === 'print' ? 'print' : 'screen');
  const m = config.layout.margins;
  const fields: [string, string][] = [
    ['title', typstString(config.title)],
    ['subtitle', typstString(config.subtitle)],
    ['author', typstString(author)],
    ['running', typstString(config.build.running_title || config.title)],
    ['lang', typstString(config.language.split('-')[0]!)],
    ['color', String(config.layout.interior === 'color')],
    ['edition', typstString(c.edition)],
    ['rights', typstString(c.rights)],
    ['isbn', typstString(c.isbn)],
    ['isbn-format', typstString('paperback')],
    ['notes', typstArray(config.publication.notes)],
    ['toc-skip', typstArray(config.build.toc_skip)],
    ['syntaxes', typstArray(config.build.syntaxes.map((s) => `/${s}`))],
    ['width', `${w}in`],
    ['height', `${h}in`],
    ['inside', insideMargin(config, pages)],
    ['outside', m.outside],
    ['top', m.top],
    ['bottom', m.bottom],
  ];
  return `(${fields.map(([k, v]) => `${k}: ${v}`).join(', ')})`;
}

function buildPdf(root: string, config: Config, a: Assembled, author: string, target: 'print' | 'screen'): Result {
  const work = join(root, WORK);
  mkdirSync(work, { recursive: true });
  const engine = stageEngine(root, work);
  const md = join(work, `book-${target}.md`);
  writeFileSync(md, assemble(root, config, a, target));
  const body = join(work, `body-${target}.typ`);
  run('pandoc', [md, '-f', PANDOC_FROM, '-t', 'typst', '--top-level-division=chapter', '--lua-filter', join(engine.dir, 'filters', 'book.lua'), '-o', body], root);
  writeFileSync(body, `#import "engine/template.typ": *\n\n${fixDigitApostrophes(readFileSync(body, 'utf8'))}`);
  const main = join(work, `main-${target}.typ`);
  const out = join(root, OUT, outputName(config, target));
  mkdirSync(dirname(out), { recursive: true });

  const writeMain = (pages: number) =>
    writeFileSync(
      main,
      `#import "engine/template.typ": book, even-out\n#show: book.with(mode: "${target}", meta: ${meta(config, author, target, pages)})\n#include "body-${target}.typ"\n${target === 'print' ? '#even-out\n' : ''}#context [#metadata(here().page()) <bk-pages>]\n`,
    );
  const compile = (extra: string[]) => run('typst', ['compile', '--root', root, ...fontArgs(engine.fonts), ...extra, main, out], root);
  const count = (extra: string[]): number =>
    Number(run('typst', ['query', '--root', root, ...fontArgs(engine.fonts), ...extra, main, '<bk-pages>', '--field', 'value', '--one'], root).trim());

  // The gutter depends on the page count, so a count that moves it needs a second layout.
  let assumed = 348;
  writeMain(assumed);
  let pages = count([]);
  if (insideMargin(config, pages) !== insideMargin(config, assumed)) {
    assumed = pages;
    writeMain(assumed);
    pages = count([]);
  }
  const extra = target === 'print' && pages % 2 ? ['--input', 'pad=1'] : [];
  if (extra.length) pages = count(extra);
  compile(extra);
  return { target, path: relative(root, out), pages, size: statSync(out).size, warnings: [] };
}

/** A plain cover made from title and author, until a finished one is named. */
// @tg: implements:: [[openspec:book-build#Placeholder cover]]
export function epubCover(root: string, config: Config, author: string): { path: string; placeholder: boolean } {
  const made = records(root).kindle;
  if (made && existsSync(join(root, made.file))) return { path: join(root, made.file), placeholder: false };
  if (config.layout.cover) {
    const own = join(root, config.layout.cover);
    if (!existsSync(own)) throw new BookError(`layout.cover names ${config.layout.cover}, which does not exist`, 1);
    return { path: own, placeholder: false };
  }
  const out = join(root, WORK, 'cover.png');
  mkdirSync(dirname(out), { recursive: true });
  const engine = stageEngine(root, join(root, WORK));
  run(
    'typst',
    ['compile', '--root', root, ...fontArgs(engine.fonts), '--format', 'png', '--ppi', '266.6667', '--input', 'w=6', '--input', 'h=9.6',
      '--input', `title=${config.title}`, '--input', `subtitle=${config.subtitle}`, '--input', `author=${author}`,
      join(engine.dir, 'placeholder.typ'), out],
    root,
  );
  return { path: out, placeholder: true };
}

/** pandoc writes these as the schema.org accessibility properties of the package. */
export const ACCESSIBILITY = `accessModes: [textual, visual]
accessModeSufficient: [textual]
accessibilityFeatures: [tableOfContents, readingOrder, structuralNavigation, alternativeText]
accessibilityHazards: [none]`;

// @tg: implements:: [[openspec:book-build#Valid EPUB]]
function buildEpub(root: string, io: Io, config: Config, a: Assembled, author: string): Result {
  const work = join(root, WORK);
  mkdirSync(work, { recursive: true });
  const engine = stageEngine(root, work);
  const cover = epubCover(root, config, author);
  const md = join(work, 'book-epub.md');
  const c = copyrightData(config, author, 'epub');
  const full = config.subtitle ? `${config.title}: ${config.subtitle}` : config.title;
  const page = ['# Copyright {.unnumbered .unlisted}', full, c.edition, c.rights, ...(c.isbn ? [`ISBN ${c.isbn} (ebook)`] : []), ...config.publication.notes].join('\n\n');
  writeFileSync(md, `${page}\n\n${assemble(root, config, a, 'epub')}`);
  const metadata = join(work, 'metadata.yaml');
  const q = (s: string) => JSON.stringify(s);
  writeFileSync(
    metadata,
    [
      'title:',
      `  - type: main\n    text: ${q(config.title)}`,
      ...(config.subtitle ? [`  - type: subtitle\n    text: ${q(config.subtitle)}`] : []),
      `creator:\n  - role: author\n    text: ${q(author)}`,
      `lang: ${q(config.language === 'en' ? 'en-US' : config.language)}`,
      `rights: ${q(c.rights)}`,
      ...(c.isbn ? [`identifier:\n  - scheme: ISBN-13\n    text: ${q(c.isbn.replace(/-/g, ''))}`] : [`identifier:\n  - scheme: UUID\n    text: ${q(`urn:sha:${sha(full + author)}`)}`]),
      config.promise ? `description: ${q(config.promise)}` : '',
      ACCESSIBILITY,
      `accessibilitySummary: ${q(`${config.title}: text with a table of contents; figures have alternative text.`)}`,
    ].join('\n'),
  );
  const out = join(root, OUT, outputName(config, 'epub'));
  mkdirSync(dirname(out), { recursive: true });
  // Embed exactly the fonts the stylesheet names; epubcheck rejects a name without its file.
  const named = [...readFileSync(join(engine.dir, 'epub.css'), 'utf8').matchAll(/url\("?\.\.\/fonts\/([^")]+)/g)].map((m) => m[1]!);
  const fonts = walk(engine.fonts[0]!, '.', '.ttf').filter((f) => named.includes(basename(f)));
  const epoch = process.env.SOURCE_DATE_EPOCH ?? '0';
  process.env.SOURCE_DATE_EPOCH = epoch;
  run(
    'pandoc',
    [md, '-f', PANDOC_FROM, '-t', 'epub3', '--top-level-division=chapter', '--toc', '--toc-depth=2', '--split-level=1',
      '--lua-filter', join(engine.dir, 'filters', 'book.lua'), '--css', join(engine.dir, 'epub.css'),
      '--metadata-file', metadata, '--epub-cover-image', cover.path,
      ...fonts.flatMap((f) => ['--epub-embed-font', join(engine.fonts[0]!, f)]), '-o', out],
    root,
  );
  const warnings = cover.placeholder ? ['the cover is a placeholder; name a finished one in layout.cover'] : [];
  if (config.layout.cover && cover.path !== join(root, config.layout.cover)) {
    warnings.push(`layout.cover names ${config.layout.cover}, but the book has a Kindle cover on record and uses that: ${relative(root, cover.path)}`);
  }
  const check = validateEpub(io, out);
  // The book stage whose gate needs a valid EPUB, if the publisher has one.
  const needs = Object.entries(flowOf(config).publisher.gates).find(([, rules]) => rules.some((r) => r.use === 'valid-files'))?.[0];
  if (check === null) warnings.push(`epubcheck is not installed, so the EPUB was not validated${needs ? `; ${needs} needs it` : ''} (brew install epubcheck)`);
  else if (check) throw new BookError(`epubcheck rejects ${relative(root, out)}:\n${check}`, 1);
  return { target: 'epub', path: relative(root, out), size: statSync(out).size, placeholder: cover.placeholder, warnings };
}

/** '' when valid, the errors when not, null when the validator is not installed. */
export function validateEpub(io: Io, file: string): string | null {
  if (io.programs.version('epubcheck') === null) return null;
  try {
    execFileSync('epubcheck', [file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: io.env });
    return '';
  } catch (e) {
    const err = e as { stderr?: string; stdout?: string; message: string };
    return (err.stderr || err.stdout || err.message).trim();
  }
}

/** The clean copy Leanpub reads: current code, resolved citations, the dialect unchanged. */
function buildLeanpub(root: string, a: Assembled): Result {
  const out = join(root, OUT, 'leanpub', 'manuscript');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const list: string[] = [];
  let matter = 'main';
  let bytes = 0;
  const warnings: string[] = [];
  // Leanpub looks for local files only in resources/, which is no part of the path in the text.
  const images = join(out, 'resources');
  const emit = (name: string, text: string) => {
    write(out, name, text);
    bytes += Buffer.byteLength(text);
    list.push(name);
  };
  for (const p of a.files) {
    if (p.file.matter !== matter) {
      matter = p.file.matter;
      list.push(`${matter}matter:`);
    }
    const clean = cleaned(p);
    let text = joinLines(clean.lines);
    if (p.file.role === 'bibliography' && a.cited.length) text += `\n\n${bibliography(a.cited, a.sources)}`;
    for (const { ref } of imagesIn(text)) {
      const found = imageFile(root, p.file.path, ref);
      if (!found) continue;
      const to = resolve(images, ref.replace(/^resources\//, ''));
      if (to.startsWith(images + sep)) cpSync(found, to, { recursive: true });
      else warnings.push(`${p.file.path}: Leanpub does not read the image ${ref}; keep it in manuscript/images/ and write images/<name>`);
    }
    emit(p.file.path.replace(/^manuscript\//, ''), `${text.replace(/\n+$/, '')}\n`);
  }
  if (a.cited.length && !a.files.some((p) => p.file.role === 'bibliography')) emit('bibliography.md', `# Bibliography\n\n${bibliography(a.cited, a.sources)}\n`);
  write(out, 'Book.txt', `${list.join('\n')}\n`);
  return { target: 'leanpub', path: relative(root, out), size: bytes, warnings };
}

const READ_WHOLE = ['manuscript', 'code', 'figures', 'resources', 'papers', 'overrides', 'engine'];

/** The files of the book a build reads. Of the author's notes only the sources are printed. */
// @tg: implements:: [[openspec:book-build#Bibliography]]
export function builtFrom(root: string): string[] {
  const whole = READ_WHOLE.flatMap((p) => walk(root, p)).filter((f) => f !== 'manuscript/book.md');
  return [...whole, ...sourceNotes(root).filter((f) => !whole.includes(f))];
}

/** A fingerprint of everything a build reads, to tell whether a file in dist/ is current. */
export function sourceFingerprint(root: string): string {
  return sha(['book.config.yaml', ...builtFrom(root)].filter((f) => existsSync(join(root, f))).map((f) => `${f}\0${sha(readFileSync(join(root, f)).toString('base64'))}`).join('\n'));
}

export interface BuildRecord {
  date: string;
  tool: string;
  typst: string | null;
  pandoc: string | null;
  pages?: number;
  sources: string;
  title?: string;
  subtitle?: string;
}

export const buildRecords = (root: string): Partial<Record<Target, BuildRecord>> =>
  JSON.parse(readIf(root, '.book/builds.json') ?? '{}') as Partial<Record<Target, BuildRecord>>;

// @tg: implements:: [[openspec:book-build#Output formats]]
// @tg: implements:: [[openspec:book-build#Repeatable output]]
export function build(root: string, io: Io, which: Target[]): Result[] {
  const config = requireConfig(root);
  checkPrograms(io, which);
  const versionWarnings = checkVersions(root, io, config);
  const author = loadProfile(io, config.author).name;
  const a = prepare(root, config);
  // Every translation error is found before the first file is written.
  for (const t of which) if (t !== 'leanpub') assemble(root, config, a, t);
  for (const p of a.files) cleaned(p);
  const results = which.map((t) =>
    t === 'leanpub' ? buildLeanpub(root, a) : t === 'epub' ? buildEpub(root, io, config, a, author) : buildPdf(root, config, a, author, t),
  );
  const records = buildRecords(root);
  for (const r of results) {
    records[r.target] = {
      date: io.now().toISOString(),
      tool: io.version,
      typst: io.programs.version('typst'),
      pandoc: io.programs.version('pandoc'),
      pages: r.pages,
      title: config.title,
      subtitle: config.subtitle,
      sources: sourceFingerprint(root),
    };
  }
  put(root, '.book/builds.json', `${JSON.stringify(records, null, 2)}\n`);
  if (results[0]) results[0].warnings.unshift(...versionWarnings);
  return results;
}

/** The page count of the print interior, or null when the book changed since it was built. */
export function currentPages(root: string): number | null {
  const last = buildRecords(root).print;
  return last?.pages && last.sources === sourceFingerprint(root) ? last.pages : null;
}

/** The page count of the print interior, building it when the book changed since. */
export const interiorPages = (root: string, io: Io): number => currentPages(root) ?? build(root, io, ['print'])[0]!.pages!;

export const hasPrintBuild = (root: string): boolean => buildRecords(root).print !== undefined;
