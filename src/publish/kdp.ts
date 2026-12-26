// The KDP upload folder: the files of the planned editions from one version of the text, the limit
// checks and the answer to every field of the form.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { build, insideMargin, kdpGutter, OUT, outputName, type Target } from '../build/index.js';
import { requireConfig, type Config } from '../config.js';
import { neededCoverProblems } from '../cover/cover.js';
import { imageSize } from '../cover/png.js';
import { records } from '../cover/record.js';
import { textWidth } from '../diagrams/figures.js';
import { aiImages, aiText, type Answer } from '../disclosure.js';
import { BookError, EXIT, type Io } from '../io.js';
import { withLock } from '../lock.js';
import { loadProfile } from '../profiles.js';
import { bookFiles, readIf, write } from '../project.js';
import { formatsFor } from '../stages.js';
import { exclusivityProblems } from './exclusivity.js';
import { metadata, metadataProblems, metadataText } from './meta.js';
import { pricePlan } from './prices.js';
import { rulesNote, shopRules, type ShopRules } from './rules.js';

export const UPLOAD = `${OUT}/kdp/upload`;

const inches = (v: string): number => (v.endsWith('mm') ? parseFloat(v) / 25.4 : parseFloat(v));

/** What goes into the description field: `kdp/description.md`, or the Leanpub about text. */
function description(root: string): string {
  const text = readIf(root, 'kdp/description.md') ?? readIf(root, 'leanpub/about.md') ?? '';
  return text.replace(/^#.*$/gm, '').trim();
}

/** Pictures that are not drawn from a figure source, at the width the template gives them. */
function lowResolution(root: string, config: Config, rules: ShopRules): string[] {
  const width = textWidth(config) / 72;
  const out = new Set<string>();
  for (const f of bookFiles(root).filter((x) => x.exists)) {
    for (const m of f.text.matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)/g)) {
      const ref = m[1]!;
      if (/^[a-z]+:/.test(ref) || existsSync(join(root, 'figures', 'out', 'print', `${ref.replace(/^.*\//, '').replace(/\.\w+$/, '')}.svg`))) continue;
      const file = [dirname(join(root, f.path)), join(root, 'manuscript'), join(root, 'manuscript', 'resources'), root].map((b) => resolve(b, ref)).find((p) => p.startsWith(root) && existsSync(p));
      const size = file && imageSize(readFileSync(file));
      if (!file || !size) continue;
      const dpi = Math.floor(size.width / width);
      if (dpi < rules.kdp.image_dpi) out.add(`${relative(root, file)} prints at ${dpi} dpi (${size.width} pixels across the text width); KDP asks for ${rules.kdp.image_dpi}`);
    }
  }
  return [...out];
}

// @tg: implements:: [[openspec:kdp-package#KDP limits]]
function limits(root: string, io: Io, config: Config, pages: number | null, files: string[]): string[] {
  const rules = shopRules(io);
  const k = rules.kdp;
  const out: string[] = [];
  if (pages !== null) {
    if (pages < k.pages.min || pages > k.pages.max) out.push(`the interior has ${pages} pages; KDP prints ${k.pages.min} to ${k.pages.max}`);
    const inside = inches(insideMargin(config, pages));
    if (inside < kdpGutter(pages)) out.push(`the inside margin is ${inside} in; ${pages} pages need ${kdpGutter(pages)} in`);
    if (inches(config.layout.margins.outside) < k.outside_margin_in) out.push(`the outside margin is under ${k.outside_margin_in} in`);
    out.push(...lowResolution(root, config, rules));
  }
  for (const f of files) {
    const mb = statSync(join(root, f)).size / 1_000_000;
    if (mb > k.file_mb) out.push(`${f} is ${mb.toFixed(0)} MB; KDP takes ${k.file_mb} MB`);
  }
  const text = description(root);
  if (!text) out.push('there is no description: write kdp/description.md, or run `book leanpub`');
  else if (/\bTODO\b/.test(text)) out.push('the description still has a TODO');
  if (text.length > k.description_chars) out.push(`the description has ${text.length} characters; KDP takes ${k.description_chars}`);
  const { keywords, categories } = config.publication;
  if (keywords.length > k.keywords) out.push(`${keywords.length} keywords; KDP takes ${k.keywords}`);
  if (categories.length > k.categories) out.push(`${categories.length} categories; KDP takes ${k.categories}`);
  const title = `${config.title}${config.subtitle}`.length;
  if (title > k.title_chars) out.push(`title and subtitle have ${title} characters; KDP takes ${k.title_chars}`);
  return out;
}

const said = (a: Answer): string => (a.value === null ? `NO ANSWER: missing ${a.missing.join('; ')}` : a.value === 'yes' ? `Yes (${a.made.join('; ')})` : 'No');

/** Every field of the KDP form in the order it asks for them. */
// @tg: implements:: [[openspec:kdp-package#Upload sheet]]
function sheetText(root: string, io: Io, config: Config, pages: number | null, files: Record<string, string>): string {
  const m = metadata(root, io, config);
  const author = loadProfile(io, config.author).name;
  const paper = config.kdp.editions.includes('paperback');
  const kindle = config.kdp.editions.includes('kindle');
  const open = (v: string) => v || 'none';
  const sections: [string, [string, string][]][] = [
    ['Details', [
      ['Language', m.language],
      ['Book title', m.title],
      ['Subtitle', open(m.subtitle)],
      ['Series', open(config.publication.series)],
      ['Edition number', String(m.edition)],
      ['Author', author],
      ['Contributors', open(config.publication.contributors.join(', '))],
      ['Description', description(root) || 'NO ANSWER: write kdp/description.md'],
      ['Publishing rights', 'I own the copyright and I hold the necessary publishing rights'],
      ['Keywords', open(m.keywords.join(', '))],
      ['Categories', open(m.categories.join(', '))],
    ]],
    ['AI-generated content', [
      ['Did you use AI tools to make text?', said(aiText(root))],
      ['Did you use AI tools to make images?', said(aiImages(root, config))],
      ['Did you use AI tools to make translations?', 'No'],
    ]],
    ...(paper
      ? [['Paperback content', [
          ['ISBN', config.publication.isbn.print || 'the free KDP ISBN'],
          ['Ink and paper', `${config.layout.interior === 'bw' ? 'Black and white' : 'Color'} interior with ${config.layout.paper} paper`],
          ['Trim size', config.layout.trim],
          ['Bleed', 'No bleed'],
          ['Cover finish', 'your choice: matte or glossy'],
          ['Manuscript', files.interior ?? 'missing'],
          ['Book cover', files.wrap ?? 'missing'],
          ['Page count', pages === null ? 'missing' : String(pages)],
        ]] as [string, [string, string][]]]
      : []),
    ...(kindle
      ? [['Kindle content', [
          ['ISBN', config.publication.isbn.epub || 'not needed for Kindle'],
          ['Manuscript', files.epub ?? 'missing'],
          ['Kindle cover', files.kindle ?? 'missing'],
        ]] as [string, [string, string][]]]
      : []),
    ['Rights and pricing', [
      ['Territories', 'All territories'],
      ...(kindle ? ([['KDP Select', config.kdp.select ? 'Enrol' : 'Do not enrol'], ['Kindle royalty', `${config.prices.royalty}%`], ['Kindle list price (USD)', config.prices.kindle.toFixed(2)]] as [string, string][]) : []),
      ...(paper ? ([['Paperback list price (USD)', config.prices.paperback.toFixed(2)]] as [string, string][]) : []),
    ]],
  ];
  return `# KDP upload sheet\n\n${rulesNote(io, shopRules(io)).join('\n')}\n\n${sections.map(([name, fields]) => `## ${name}\n\n${fields.map(([field, value]) => `- **${field}:** ${value.includes('\n') ? `\n\n${value.replace(/^/gm, '  ')}\n` : value}`).join('\n')}`).join('\n\n')}\n`;
}

export interface Package {
  files: string[];
  problems: string[];
  notes: string[];
}

// @tg: implements:: [[openspec:kdp-package#Upload folder]]
export function kdpPackage(root: string, io: Io): Package {
  const config = requireConfig(root);
  if (!config.shops.includes('kdp')) throw new BookError('this book is not made for KDP; add it with `book setup`', 1);
  if (!config.kdp.editions.length) throw new BookError('no KDP edition is planned; choose with `book setup kdp`', 1);
  return withLock(root, io, 'book kdp', () => {
    const only = { ...config, shops: ['kdp' as const] };
    const targets: Target[] = formatsFor(only).map((n) => n.target);
    // Everything is built now, so interior and EPUB come from one version of the text.
    const results = build(root, io, targets);
    const stale = neededCoverProblems(root, io, only).flatMap((c) => c.problems.map((p) => `${c.format}: ${p}`));
    if (stale.length) throw new BookError(['the upload folder is not made; rebuild the cover with `book cover build <concept>` first:', ...stale.map((p) => `  - ${p}`)].join('\n'), EXIT.problem);

    rmSync(join(root, UPLOAD), { recursive: true, force: true });
    mkdirSync(join(root, UPLOAD), { recursive: true });
    const files: Record<string, string> = {};
    const take = (key: string, from: string, name: string): void => {
      copyFileSync(join(root, from), join(root, UPLOAD, name));
      files[key] = `${UPLOAD}/${name}`;
    };
    const covers = records(root);
    const coverFile = (format: 'wrap' | 'kindle'): string => covers[format]?.file ?? config.layout.cover;
    if (targets.includes('print')) {
      take('interior', `${OUT}/${outputName(config, 'print')}`, 'interior.pdf');
      take('wrap', coverFile('wrap'), 'wrap.pdf');
    }
    if (targets.includes('epub')) {
      take('epub', `${OUT}/${outputName(config, 'epub')}`, 'book.epub');
      take('kindle', coverFile('kindle'), `kindle-cover${extname(coverFile('kindle'))}`);
    }
    const pages = results.find((r) => r.target === 'print')?.pages ?? null;
    write(root, `${UPLOAD}/metadata.yaml`, metadataText(metadata(root, io, config)));
    write(root, `${UPLOAD}/sheet.md`, sheetText(root, io, config, pages, files));

    const plan = pricePlan(root, io, only, 100);
    const problems = [...exclusivityProblems(config), ...limits(root, io, config, pages, Object.values(files)), ...plan.errors, ...metadataProblems(root, io, config)];
    for (const [label, a] of [['text', aiText(root)], ['images', aiImages(root, config)]] as const) {
      if (a.value === null) problems.push(`the AI question about ${label} has no answer: missing ${a.missing.join('; ')}`);
    }
    return { files: [...Object.values(files), `${UPLOAD}/metadata.yaml`, `${UPLOAD}/sheet.md`], problems, notes: [...rulesNote(io, shopRules(io)), ...plan.warnings] };
  });
}
