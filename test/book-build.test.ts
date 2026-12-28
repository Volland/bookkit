import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { insideMargin, kdpGutter, sourceFingerprint } from '../dist/build/index.js';
import { translate } from '../dist/build/markua.js';
import { validIsbn } from '../dist/build/copyright.js';
import { requireConfig } from '../dist/config.js';
import { lines } from '../dist/markdown.js';
import { PKG_ROOT } from '../dist/io.js';
import { chapter, epubText, fakeProgram, newBook, ok, pdfText, sh, writeBody } from './helpers.js';

const md = (text: string, part = false) => translate(lines(text), { file: 'manuscript/x.md', part, typst: true, image: (r) => (r.startsWith('missing') ? null : r) });
const kdp = 'dist/test-book-kdp.pdf';
const epub = 'dist/test-book.epub';
const lean = 'dist/leanpub/manuscript/01-introduction.md';
const pages = (file: string) => Number(/Pages:\s+(\d+)/.exec(sh('pdfinfo', [file]))![1]);

describe('outputs', () => {
  // @tg: verifies:: [[openspec:book-build#Output formats#Build everything]]
  it('builds four results and lists them', async () => {
    const b = await newBook();
    const r = await ok(b.run('build', 'all'));
    for (const t of ['print: dist/test-book-kdp.pdf', 'screen: dist/test-book-screen.pdf', 'epub: dist/test-book.epub', 'leanpub: dist/leanpub/manuscript']) expect(r.out).toContain(t);
    expect(r.out).toContain('placeholder cover');
    expect(sh('unzip', ['-l', join(b.dir, epub)])).toMatch(/cover\.png|file0\.png/);
  });

  // @tg: verifies:: [[openspec:book-build#Output formats#Missing program]]
  it('stops before writing when a program is missing', async () => {
    const b = await newBook({ programs: { typst: null } });
    const r = await b.run('build', 'all');
    expect(r.code).toBe(2);
    expect(r.out).toContain('brew install typst');
    expect(b.has('dist')).toBe(false);
  });
});

describe('print interior', () => {
  // @tg: verifies:: [[openspec:book-build#Print interior for KDP#Page size]]
  it('has 6 by 9 inch pages with embedded fonts, an even number of them', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'Some prose with `code` and a table.\n\n| a | b |\n|---|---|\n| 1 | 2 |');
    await ok(b.run('build', 'print'));
    const file = join(b.dir, kdp);
    const info = sh('pdfinfo', ['-f', '1', '-l', String(pages(file)), file]);
    const sizes = [...info.matchAll(/Page\s+\d+ size:\s+([\d.]+ x [\d.]+)/g)].map((m) => m[1]);
    expect(new Set(sizes)).toEqual(new Set(['432 x 648']));
    const fonts = sh('pdffonts', [file]).trim().split('\n').slice(2);
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(f.split(/\s+/).at(-5)).toBe('yes');
    expect(pages(file) % 2).toBe(0);
    expect(b.read('.book/build/main-print.typ')).toContain('inside: 0.625in');
  });

  // @tg: verifies:: [[openspec:book-build#Print interior for KDP#Longer book, wider gutter]]
  it('widens the inside margin past each KDP threshold', async () => {
    const b = await newBook();
    const config = requireConfig(b.dir);
    for (const n of [100, 200, 348, 600, 800]) expect(parseFloat(insideMargin(config, n))).toBeGreaterThanOrEqual(kdpGutter(n));
    expect(parseFloat(insideMargin(config, 700))).toBeGreaterThan(parseFloat(insideMargin(config, 100)));
    expect(insideMargin(config, 348)).toBe('0.875in');
    config.layout.margins.inside = '0.4in';
    expect(insideMargin(config, 800)).toBe('0.875in');
  });
});

describe('the reference book', () => {
  // The reference book is private: point BOOKKIT_REFERENCE at it to run the comparison.
  const reference = process.env.BOOKKIT_REFERENCE;
  let report = '';
  const compare = () => (report ||= sh('node', ['scripts/compare-reference.mjs'], PKG_ROOT));

  // @tg: verifies:: [[openspec:book-build#Same result as the reference book#Reference pages]]
  it.skipIf(!reference)('gives 348 pages of 432 by 648 points', () => {
    expect(compare()).toContain('tool:     348 pages of 432 x 648 points');
  }, 600_000);

  // @tg: verifies:: [[openspec:book-build#Same result as the reference book#Original untouched]]
  it.skipIf(!reference)('leaves the original book as it was', () => {
    expect(compare()).toContain('original book unchanged: true');
  }, 600_000);
});

describe('Markua', () => {
  it('translates asides, blurbs and exercises, promoting nothing it was not told to', () => {
    const t = md('A> An aside.\n\nT> A tip.\n\nX> **Exercise 1.** Try it.\n\n{blurb, class: warning}\nCareful.\n{/blurb}\n\n{aside}\nBeside.\n{/aside}');
    expect(t.problems).toEqual([]);
    expect(t.text).toContain('::: {.aside .plain label="Note"}');
    expect(t.text).toContain('::: {.aside .deeper label="Tip"}');
    expect(t.text).toContain('::: {.aside .exercise label="Exercise"}');
    expect(t.text).toContain('::: {.aside .trap label="Warning"}');
    expect(t.text).toContain('Beside.');
  });

  it('translates parts, sample markers, anchors, figures, footnotes, tables and cross-references', () => {
    expect(md('# Part I: Basics', true).text).toContain('::: {.part}');
    const t = md('{sample: true}\n{#queues}\n## Queues\n\nSee [the queue](#queues).[^1]\n\n![A queue](images/q.png)\n\n| a |\n|---|\n| 1 |\n\n[^1]: A note.\n\n* * *\n\n{pagebreak}');
    expect(t.problems).toEqual([]);
    expect(t.text).toContain('## Queues {#queues}');
    expect(t.text).toContain('![A queue](images/q.png)');
    expect(t.text).toContain('[^1]: A note.');
    expect(t.text).toContain('#pagebreak()');
    expect(t.text).not.toContain('sample');
  });

  // @tg: verifies:: [[openspec:book-build#Markua dialect#Warning box]]
  it('shows a warning as a warning and keeps the syntax for Leanpub', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'W> Back up before you run this.');
    await ok(b.run('build', 'all'));
    expect(pdfText(join(b.dir, kdp))).toMatch(/WARNING[\s\S]*Back up before/);
    expect(epubText(join(b.dir, epub))).toMatch(/class="aside trap"[\s\S]*Warning[\s\S]*Back up/);
    expect(b.read(lean)).toContain('W> Back up before you run this.');
  });

  // @tg: verifies:: [[openspec:book-build#Markua dialect#Question frame]]
  it('sets a question and its answer as one frame', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'Q> What holds work?\n\nA queue does.\n\n* * *\n\nAfter the frame.');
    await ok(b.run('build', 'all'));
    expect(b.read('.book/build/body-print.typ')).toMatch(/#frame\(wide: false\)\[\s*What holds work\?\s*\]\[\s*A queue does\.\s*\]/);
    expect(epubText(join(b.dir, epub))).toMatch(/class="frame"[\s\S]*class="q"[\s\S]*What holds work[\s\S]*class="a"[\s\S]*A queue does/);
    expect(b.read(lean)).toContain('Q> What holds work?\n\nA queue does.');
  });

  // @tg: verifies:: [[openspec:book-build#Markua dialect#Unknown syntax]]
  it('fails with file and line for a directive it does not know', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'Text.\n\n{index-term: "queue"}\n\nZ> what');
    const r = await b.run('build', 'print');
    expect(r.code).toBe(1);
    const at = b.read(chapter('01-introduction')).split('\n').indexOf('{index-term: "queue"}') + 1;
    expect(r.out).toContain(`manuscript/01-introduction.md:${at}: unknown Markua attribute`);
    expect(r.out).toContain('unknown block `Z>`');
    expect(b.has('dist')).toBe(false);
  });
});

const SOURCE = '---\ntype: Source\nkind: book\nauthors: [Ada Lovelace]\nyear: 1843\ncitekey: lovelace1843\n---\n# Notes on the engine\n';

describe('bibliography', () => {
  // @tg: verifies:: [[openspec:book-build#Bibliography#Missing source]]
  it('fails and names the chapter and the key', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'As shown [@nobody2020].');
    const r = await b.run('build', 'leanpub');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/manuscript\/01-introduction\.md:\d+: no source note for the citation key `nobody2020`/);
  });

  // @tg: verifies:: [[openspec:book-build#Bibliography#Citation in the Leanpub copy]]
  it('resolves citations and current code in the Leanpub copy and lists cited sources only', async () => {
    const b = await newBook();
    b.write('resources/lovelace1843.md', SOURCE);
    b.write('resources/unused.md', '---\ntype: Source\nkind: web\n---\n# Never cited\n');
    b.write('code/a.py', 'print("new")\n');
    writeBody(b, '01-introduction', 'As shown [@lovelace1843, p. 3].\n\n%% snippet: a.py\n```python\nprint("old")\n```');
    await ok(b.run('build', 'leanpub'));
    const text = b.read(lean);
    expect(text).toContain('(Lovelace 1843, p. 3)');
    expect(text).toContain('print("new")');
    expect(text).not.toContain('[@');
    const list = b.read('dist/leanpub/manuscript/bibliography.md');
    expect(list).toContain('Ada Lovelace. 1843. *Notes on the engine*.');
    expect(list).not.toContain('Never cited');
    expect(b.read('dist/leanpub/manuscript/Book.txt')).toContain('bibliography.md');
  });
});

describe('a build that is current', () => {
  // @tg: verifies:: [[openspec:book-build#Bibliography#Source changed after a build]]
  it('is out of date after a change of a source in any folder that is read, not of a plain note', async () => {
    const b = await newBook();
    b.write('notes/idea.md', '---\ntype: Idea\n---\n# Idea\n');
    const plain = sourceFingerprint(b.dir);
    b.write('notes/idea.md', '---\ntype: Idea\n---\n# A better idea\n');
    expect(sourceFingerprint(b.dir)).toBe(plain);
    for (const dir of ['notes', 'material', 'resources', 'papers']) {
      const before = sourceFingerprint(b.dir);
      b.write(`${dir}/lovelace1843.md`, SOURCE);
      const made = sourceFingerprint(b.dir);
      expect(made, dir).not.toBe(before);
      b.write(`${dir}/lovelace1843.md`, SOURCE.replace('1843\n', '1844\n'));
      expect(sourceFingerprint(b.dir), dir).not.toBe(made);
    }
  });
});

describe('EPUB', () => {
  // @tg: verifies:: [[openspec:book-build#Valid EPUB#Figure without text]]
  it('reports a figure without alternative text', async () => {
    const b = await newBook();
    b.write('manuscript/images/q.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    writeBody(b, '01-introduction', '![](images/q.svg)');
    const r = await b.run('build', 'epub');
    expect(r.code).toBe(1);
    expect(r.out).toContain('image images/q.svg has no alternative text');
  });

  it('carries language, author and accessibility metadata and a contents list', async () => {
    const b = await newBook();
    await ok(b.run('build', 'epub'));
    const text = epubText(join(b.dir, epub));
    expect(text).toContain('<dc:language>en-US</dc:language>');
    expect(text).toContain('Test Author');
    expect(text).toContain('schema:accessibilitySummary');
    expect(sh('unzip', ['-l', join(b.dir, epub)])).toContain('nav.xhtml');
  });

  // @tg: verifies:: [[openspec:book-build#Valid EPUB#Validator missing]]
  it('warns without the validator and keeps production closed', async () => {
    const b = await newBook({ args: ['--shops', 'kdp', '--early-access', 'no'] });
    const r = await ok(b.run('build', 'epub'));
    expect(r.out).toContain('epubcheck is not installed');
    const gate = await b.run('advance', '--book');
    expect(gate.code).toBe(1);
    const { bookUnmet } = await import('../dist/stages.js');
    const reasons = bookUnmet(b.dir, b.io, requireConfig(b.dir), 'production').map((u) => u.reason);
    expect(reasons.join('\n')).toContain('epubcheck is not installed');
  });

  it('embeds every font the stylesheet names', async () => {
    const b = await newBook();
    await ok(b.run('build', 'epub'));
    const list = sh('unzip', ['-l', join(b.dir, epub)]);
    const css = sh('unzip', ['-p', join(b.dir, epub), 'EPUB/styles/stylesheet1.css']);
    const named = [...css.matchAll(/url\("\.\.\/fonts\/([^"]+)"/g)].map((m) => m[1]!);
    expect(named).toHaveLength(3);
    for (const f of named) expect(list).toContain(`fonts/${f}`);
  });

  it('fails when the validator rejects the file', async () => {
    const path = `${fakeProgram('epubcheck', 'echo "ERROR(RSC-005): bad" >&2; exit 1')}:${process.env.PATH}`;
    const b = await newBook({ env: { PATH: path }, programs: { epubcheck: '5.1.0' } });
    const r = await b.run('build', 'epub');
    expect(r.code).toBe(1);
    expect(r.out).toContain('RSC-005');
  });
});

describe('covers', () => {
  // @tg: verifies:: [[openspec:book-build#Placeholder cover#New book]]
  it('gives a new book a placeholder cover with title and author', async () => {
    const b = await newBook();
    const r = await ok(b.run('build', 'epub'));
    expect(r.out).toContain('placeholder');
    expect(statSync(join(b.dir, '.book/build/cover.png')).size).toBeGreaterThan(5000);
  });

  // @tg: verifies:: [[openspec:book-build#Placeholder cover#Own cover file]]
  it('uses the cover file the config names', async () => {
    const b = await newBook();
    await ok(b.run('build', 'epub'));
    const own = readFileSync(join(b.dir, '.book/build/cover.png'));
    b.write('resources/.keep', '');
    (await import('node:fs')).writeFileSync(join(b.dir, 'resources/cover.png'), own);
    b.set({ 'layout.cover': 'resources/cover.png' });
    const r = await ok(b.run('build', 'epub'));
    expect(r.out).not.toContain('placeholder');
    b.set({ 'layout.cover': 'resources/none.png' });
    expect((await b.run('build', 'epub')).code).toBe(1);
  });
});

describe('copyright page', () => {
  it('knows a check digit', () => {
    expect(validIsbn('978-3-16-148410-0')).toBe(true);
    expect(validIsbn('978-0-306-40615-7')).toBe(true);
    expect(validIsbn('0-306-40615-2')).toBe(true);
    expect(validIsbn('978-3-16-148410-1')).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-build#Copyright page#ISBN per format]]
  it('shows each format its own ISBN and rejects a wrong one', async () => {
    const b = await newBook();
    b.set({ 'publication.isbn.print': '978-3-16-148410-0', 'publication.isbn.epub': '978-0-306-40615-7', 'publication.holder': 'Holder Ltd', 'publication.year': 2027 });
    await ok(b.run('build', 'all'));
    const print = pdfText(join(b.dir, kdp));
    expect(print).toContain('ISBN 978-3-16-148410-0');
    expect(print).toContain('© 2027 Holder Ltd');
    expect(print).toContain('First edition');
    const e = epubText(join(b.dir, epub));
    expect(e).toContain('ISBN 978-0-306-40615-7');
    expect(e).not.toContain('978-3-16-148410-0');
    b.set({ 'publication.isbn.print': '978-3-16-148410-1' });
    const r = await b.run('build', 'print');
    expect(r.code).toBe(1);
    expect(r.out).toContain('wrong check digit');
  });

  // @tg: verifies:: [[openspec:book-build#Copyright page#No ISBN]]
  it('leaves the ISBN line out when none is set', async () => {
    const b = await newBook();
    await ok(b.run('build', 'all'));
    expect(pdfText(join(b.dir, kdp))).not.toContain('ISBN');
    expect(epubText(join(b.dir, epub))).not.toMatch(/ISBN \d/);
  });
});

describe('repeatable output', () => {
  // @tg: verifies:: [[openspec:book-build#Repeatable output#Built twice, offline]]
  it('gives the same pages and text twice, with no network to reach', async () => {
    const b = await newBook();
    Object.assign(b.io.env, { http_proxy: 'http://127.0.0.1:9', https_proxy: 'http://127.0.0.1:9' });
    await ok(b.run('build', 'all'));
    const first = [pdfText(join(b.dir, kdp)), pages(join(b.dir, kdp)), epubText(join(b.dir, epub)).replace(/<meta property="dcterms:modified">[^<]*<\/meta>/, '')];
    await ok(b.run('build', 'all'));
    const second = [pdfText(join(b.dir, kdp)), pages(join(b.dir, kdp)), epubText(join(b.dir, epub)).replace(/<meta property="dcterms:modified">[^<]*<\/meta>/, '')];
    expect(second).toEqual(first);
    expect(existsSync(join(b.dir, '.book/builds.json'))).toBe(true);
  });
});

