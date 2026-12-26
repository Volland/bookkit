// Builds, imports and checks the covers of a book, and shows the candidates side by side.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { build, buildRecords, sourceFingerprint, trimSize } from '../build/index.js';
import { requireConfig, type Config } from '../config.js';
import { BookError, EXIT, PKG_ROOT, today, type Io } from '../io.js';
import { loadProfile } from '../profiles.js';
import { walk, write } from '../project.js';
import { formatsFor } from '../stages.js';
import { artFiles, madeBy } from './art.js';
import { conceptIds, DEFAULT_COLORS, readConcept } from './concepts.js';
import { rules, wrapSize, spineWidth } from './kdp.js';
import { layout, type Colors, type Format, type Item, type Page } from './layout.js';
import { contrast, decodePng, encodeTiff, grayPng, imageSize, luminance } from './png.js';
import { fileSha, records, saveRecord, type Entry, type Made } from './record.js';

const CHECK_PPI = 100;
export const FORMATS: Format[] = ['wrap', 'kindle', 'leanpub'];
export const neededFormats = (config: Config): Format[] => [...new Set(formatsFor(config).flatMap((n) => n.cover ?? []))];

function typst(root: string, io: Io, args: string[]): void {
  if (io.programs.version('typst') === null) throw new BookError('typst is not installed: brew install typst', EXIT.failed);
  try {
    execFileSync('typst', ['compile', '--root', root, '--font-path', join(PKG_ROOT, 'typst', 'fonts'), '--ignore-system-fonts', ...args], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new BookError(`typst failed on the cover: ${String((e as { stderr?: Buffer }).stderr ?? e)}`, EXIT.failed);
  }
}

function render(root: string, io: Io, page: Page, out: string, o: { ppi?: number; notext?: boolean } = {}): void {
  copyFileSync(join(PKG_ROOT, 'typst', 'cover.typ'), prepare(root, '.book/build/cover.typ'));
  prepare(root, out);
  typst(root, io, [
    ...(o.ppi ? ['--format', 'png', '--ppi', String(o.ppi)] : []),
    '--input', `data=${JSON.stringify(page)}`, ...(o.notext ? ['--input', 'notext=1'] : []),
    '.book/build/cover.typ', out,
  ]);
}

function prepare(root: string, rel: string): string {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  return join(root, rel);
}

/** How readable each line of text is on what lies behind it. */
function contrastProblems(root: string, io: Io, page: Page): string[] {
  const out = '.book/build/cover-background.png';
  render(root, io, page, out, { ppi: CHECK_PPI, notext: true });
  const image = decodePng(readFileSync(join(root, out)));
  const worst = new Map<string, { ratio: number; need: number }>();
  for (const item of page.items.filter((i): i is Item & { color: string } => i.kind === 'text')) {
    const rgb = [1, 3, 5].map((i) => parseInt(item.color.slice(i, i + 2), 16)) as [number, number, number];
    const ink = luminance(...rgb);
    const ratios: number[] = [];
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v * CHECK_PPI)));
    for (let y = clamp(item.y, image.height); y < clamp(item.y + item.height, image.height); y += 2) {
      for (let x = clamp(item.x, image.width); x < clamp(item.x + item.width, image.width); x += 2) {
        const at = (y * image.width + x) * 3;
        ratios.push(contrast(ink, luminance(image.rgb[at]!, image.rgb[at + 1]!, image.rgb[at + 2]!)));
      }
    }
    if (!ratios.length) continue;
    // The tenth percentile: a few bright dots do not hide a word, a bright patch does.
    const ratio = ratios.sort((a, b) => a - b)[Math.floor(ratios.length / 10)]!;
    const need = item.size! >= 18 ? 3 : 4.5;
    const had = worst.get(item.part!);
    if (ratio < need && (!had || ratio < had.ratio)) worst.set(item.part!, { ratio, need });
  }
  return [...worst].map(([part, w]) => `the ${part} cannot be read on the art: contrast ${w.ratio.toFixed(1)}:1, at least ${w.need}:1 is needed`);
}

function pageFor(root: string, io: Io, config: Config, format: Format, concept: string | null, art: string | null, pages: number): Page {
  const colors: Colors = concept ? readConcept(root, concept).colors : DEFAULT_COLORS;
  return layout({
    format,
    trim: trimSize(config.layout.trim),
    pages,
    paper: config.layout.paper,
    interior: config.layout.interior,
    art: art ? `/${art}` : null,
    colors,
    words: { title: config.title, subtitle: config.subtitle, author: loadProfile(io, config.author).name, back: config.cover.back || config.promise },
  });
}

/** The page count of the print interior, building it when the book changed since. */
function interiorPages(root: string, io: Io): number {
  const last = buildRecords(root).print;
  if (last?.pages && last.sources === sourceFingerprint(root)) return last.pages;
  return build(root, io, ['print'])[0]!.pages!;
}

export interface Built {
  format: Format;
  file: string;
  problems: string[];
}

export function buildCovers(root: string, io: Io, concept: string, o: { art?: string } = {}): Built[] {
  const config = requireConfig(root);
  readConcept(root, concept);
  const art = o.art ?? artFiles(root, concept).at(-1) ?? null;
  if (art && !existsSync(join(root, art))) throw new BookError(`${art} is not in the book folder`, EXIT.problem);
  const ai: Made | undefined = art && art.startsWith('cover/art/') ? madeBy(root, concept, art) : undefined;
  const formats = neededFormats(config);
  const pages = formats.includes('wrap') ? interiorPages(root, io) : 0;
  return formats.map((format) => {
    const page = pageFor(root, io, config, format, concept, art, pages);
    const file = format === 'wrap' ? 'cover/out/wrap.pdf' : `cover/out/${format}.png`;
    const px = format === 'kindle' ? rules().kindle_px : rules().leanpub_px;
    render(root, io, page, file, format === 'wrap' ? {} : { ppi: px[0] / page.width });
    if (format === 'kindle') write(root, 'cover/out/kindle.tif', encodeTiff(decodePng(readFileSync(join(root, file)))));
    const problems = [...page.problems, ...contrastProblems(root, io, page)];
    saveRecord(root, format, {
      file, sha: fileSha(root, file)!, made: 'tool', date: today(io), concept, ...(ai ? { ai } : {}),
      ...(format === 'wrap' ? { pages, paper: config.layout.paper, interior: config.layout.interior } : {}), problems,
    });
    return { format, file, problems };
  });
}

/** The page size of a PDF in inches, when the file says it in plain text. */
function pdfSize(data: Buffer): [number, number] | null {
  const m = /\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(data.toString('latin1'));
  return m ? [(Number(m[3]) - Number(m[1])) / 72, (Number(m[4]) - Number(m[2])) / 72] : null;
}

/** What a finished file must be, whoever made it. */
function fileProblems(root: string, config: Config, format: Format, file: string, pages: number): string[] {
  const data = readFileSync(join(root, file));
  if (format === 'wrap') {
    if (data.toString('latin1', 0, 5) !== '%PDF-') return ['the wrap must be a PDF'];
    const size = pdfSize(data);
    if (!size) return ['the page size of the wrap cannot be read; export it as an uncompressed or standard PDF'];
    const want = wrapSize(trimSize(config.layout.trim), spineWidth(pages, config.layout.paper, config.layout.interior));
    return Math.abs(size[0] - want.width) > 0.02 || Math.abs(size[1] - want.height) > 0.02
      ? [`the wrap is ${size[0].toFixed(3)} x ${size[1].toFixed(3)} in; ${pages} pages need ${want.width.toFixed(3)} x ${want.height.toFixed(3)} in`]
      : [];
  }
  const size = imageSize(data);
  if (!size) return [`the ${format} cover must be a PNG or JPEG image`];
  const min = format === 'kindle' ? [625, 1000] : [800, 1200];
  return size.width < min[0]! || size.height < min[1]! ? [`the ${format} cover is ${size.width} x ${size.height} pixels, at least ${min[0]} x ${min[1]} are needed`] : [];
}

/** Take a finished cover made elsewhere, with the page count it was made for. */
export function importCover(root: string, io: Io, from: string, format: Format, aiService?: string): Built {
  const config = requireConfig(root);
  if (!FORMATS.includes(format)) throw new BookError(`--for is one of ${FORMATS.join(', ')}`);
  if (!existsSync(from)) throw new BookError(`${from} does not exist`, EXIT.problem);
  const pages = format === 'wrap' ? interiorPages(root, io) : 0;
  const file = `cover/out/imported-${format}${extname(from).toLowerCase()}`;
  copyFileSync(from, prepare(root, file));
  const problems = fileProblems(root, config, format, file, pages);
  saveRecord(root, format, {
    file, sha: fileSha(root, file)!, made: 'imported', date: today(io),
    ...(aiService === 'none' ? { noAi: true } : aiService ? { ai: { service: aiService, model: 'not recorded', prompt: '', date: today(io) } } : {}),
    ...(format === 'wrap' ? { pages, paper: config.layout.paper, interior: config.layout.interior } : {}), problems,
  });
  return { format, file, problems };
}

/** Every needed cover checked against the interior as the book is now, not as it was last built. */
export function neededCoverProblems(root: string, io: Io, config: Config): { format: Format; problems: string[] }[] {
  const needed = neededFormats(config);
  let stale: string | null = null;
  if (needed.includes('wrap') && records(root).wrap) {
    try {
      interiorPages(root, io);
    } catch (e) {
      stale = `the page count of the interior is unknown: ${(e as Error).message}`;
    }
  }
  return needed.map((format) => ({ format, problems: [...(format === 'wrap' && stale ? [stale] : []), ...coverProblems(root, config, format)] }));
}

const missing: Record<Format, string> = {
  wrap: 'no print wrap: run `book cover build <concept>` or `book cover import <file> --for wrap` (a file only named in layout.wrap has no page count on record)',
  kindle: 'the Kindle cover is still the placeholder: run `book cover build <concept>` or `book cover import <file> --for kindle`',
  leanpub: 'the Leanpub cover is still the placeholder: run `book cover build <concept>` or `book cover import <file> --for leanpub`',
};

// @tg: implements:: [[openspec:stage-gates#Cover condition]]
export function coverProblems(root: string, config: Config, format: Format): string[] {
  const entry: Entry | undefined = records(root)[format];
  if (!entry) {
    // A finished image named in the config, as before covers had records, is checked as it is.
    const own = config.layout.cover;
    if (format === 'wrap' || !own) return [missing[format]];
    return existsSync(join(root, own)) ? fileProblems(root, config, format, own, 0) : [`layout.cover names ${own}, which does not exist`];
  }
  const sha = fileSha(root, entry.file);
  if (sha === null) return [`${entry.file} is missing`];
  const out = sha === entry.sha ? [...entry.problems] : [`${entry.file} changed after it was checked; import or build it again`];
  if (format === 'wrap') {
    const print = buildRecords(root).print?.pages;
    // @tg: implements:: [[openspec:covers#Formats]]
    if (print && entry.pages !== print) out.push(`the wrap was made for ${entry.pages} pages and the interior has ${print}; make it again`);
    if (entry.paper !== config.layout.paper || entry.interior !== config.layout.interior) out.push(`the wrap was made for ${entry.paper} paper and a ${entry.interior} interior, the book now says ${config.layout.paper} and ${config.layout.interior}`);
  }
  return out;
}

/** Every candidate at full size and as a shop thumbnail, in color and gray. */
// @tg: implements:: [[openspec:covers#Compare]]
export function sheet(root: string, io: Io): { file: string; candidates: string[] } {
  const config = requireConfig(root);
  const list: { name: string; png: string }[] = [];
  for (const id of conceptIds(root)) {
    for (const art of artFiles(root, id).length ? artFiles(root, id) : [null]) {
      const name = art ? `${id}: ${art.replace(/^.*\//, '')}` : id;
      const png = `.book/build/sheet/${list.length + 1}.png`;
      render(root, io, pageFor(root, io, config, 'kindle', id, art, 0), png, { ppi: 100 });
      list.push({ name, png });
    }
  }
  for (const f of walk(root, 'cover/out').filter((p) => /imported-(kindle|leanpub)\.(png|jpe?g)$/.test(p))) list.push({ name: f.replace(/^.*\//, ''), png: f });
  if (!list.length) throw new BookError('no candidate yet: run `book cover concepts`, or import a cover', EXIT.problem);
  const cells = list.map((c, i) => {
    let gray = c.png;
    if (imageSize(readFileSync(join(root, c.png)))?.type === 'png') {
      gray = `.book/build/sheet/${i + 1}-gray.png`;
      write(root, gray, grayPng(join(root, c.png)));
    }
    const img = (p: string, w: string) => `image("/${p}", width: ${w})`;
    return `block(breakable: false)[#text(size: 9pt, ${JSON.stringify(c.name)})\\\n#grid(columns: 4, gutter: 10pt, ${img(c.png, '2.2in')}, ${img(gray, '2.2in')}, ${img(c.png, '0.6in')}, ${img(gray, '0.6in')})]`;
  });
  write(root, '.book/build/sheet.typ', `#set page(width: 8.5in, height: 11in, margin: 0.6in)\n#set text(font: "Source Sans 3")\n${cells.map((c) => `#${c}`).join('\n#v(14pt)\n')}\n`);
  prepare(root, 'cover/sheet.pdf');
  typst(root, io, ['.book/build/sheet.typ', 'cover/sheet.pdf']);
  return { file: 'cover/sheet.pdf', candidates: list.map((c) => c.name) };
}
