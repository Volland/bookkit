import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { releases } from '../dist/releases.js';
import { chapter, hashes, newBook, ok, pdfText, sh, writeBody, type Book } from './helpers.js';

const kdp = (b: Book) => join(b.dir, 'dist/test-book-kdp.pdf');
const pin = (b: Book, v: string) => b.write('package.json', b.read('package.json').replace(/"@vpavlyshyn\/bookkit": "[^"]+"/, `"@vpavlyshyn/bookkit": "${v}"`));

/** An installed older version of the tool, which reports a page count of its own. */
function oldTool(b: Book, pages: number): void {
  pin(b, '0.0.1');
  b.write('node_modules/@vpavlyshyn/bookkit/dist/cli.js', `require('fs').mkdirSync('.book',{recursive:true});require('fs').writeFileSync('.book/builds.json',JSON.stringify({print:{pages:${pages}}}));\n`);
}

describe('pinned version', () => {
  // @tg: verifies:: [[openspec:engine-versioning#Pinned version#Other version]]
  it('builds nothing with another version and shows both choices', async () => {
    const b = await newBook();
    pin(b, '0.2.0');
    const r = await b.run('build', 'print');
    expect(r.code).toBe(1);
    expect(r.out).toContain('npx @vpavlyshyn/bookkit@0.2.0');
    expect(r.out).toContain('book upgrade');
    expect(b.has('dist')).toBe(false);
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('pinned layout programs', () => {
  // @tg: verifies:: [[openspec:engine-versioning#Pinned layout programs#Draft with a newer Typst]]
  it('warns for a book without a release', async () => {
    const b = await newBook();
    const installed = b.io.programs.version('typst')!;
    b.set({ 'versions.typst': '0.1.0' });
    const r = await ok(b.run('build', 'print'));
    expect(r.out).toContain(`typst 0.1.0 and typst ${installed} is installed`);
  });

  // @tg: verifies:: [[openspec:engine-versioning#Pinned layout programs#Released book with a newer Typst]]
  it('stops for a released book', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub', '--early-access', 'no'] });
    b.write('.book/releases.jsonl', `${JSON.stringify({ shop: 'leanpub', chapters: [], edition: 1, date: '2026-01-01' })}\n`);
    expect(releases(b.dir)).toHaveLength(1);
    b.set({ 'versions.typst': '0.1.0' });
    const r = await b.run('build', 'print');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book upgrade');
    expect(b.has('dist')).toBe(false);
  });
});

describe('upgrade', () => {
  // @tg: verifies:: [[openspec:engine-versioning#Explicit upgrade#Page count changes]]
  it('shows both page counts and the effect on the cover before asking', async () => {
    const b = await newBook();
    oldTool(b, 348);
    b.write('.book/releases.jsonl', `${JSON.stringify({ shop: 'kdp', pages: 348, chapters: [], edition: 1, date: '2026-01-01' })}\n`);
    const r = await ok(b.yes('upgrade'));
    expect(r.out).toContain('bookkit: 0.0.1 -> ');
    expect(r.out).toMatch(/pages: 348 before, \d+ after/);
    expect(r.out).toContain('spine width of the cover changes');
    expect(b.io.asked.at(-1)).toContain('cover depends on the page count');
    expect(b.read('package.json')).toContain(`"@vpavlyshyn/bookkit": "${b.io.version}"`);
    expect(b.has('dist')).toBe(false);
  });

  // @tg: verifies:: [[openspec:engine-versioning#Explicit upgrade#Upgrade declined]]
  it('changes nothing when the author declines', async () => {
    const b = await newBook();
    oldTool(b, 2);
    b.set({ 'versions.typst': '0.1.0' });
    const before = hashes(b.dir);
    b.io.answers = ['n'];
    const r = await b.yes('upgrade');
    expect(r.code).toBe(1);
    expect(hashes(b.dir)).toEqual(before);
  });
});

describe('template override and eject', () => {
  // @tg: verifies:: [[openspec:engine-versioning#Template override#Own chapter opening]]
  it('changes only the overridden part and lists it', async () => {
    const b = await newBook();
    await ok(b.run('build', 'print'));
    const before = pdfText(kdp(b));
    b.write('overrides/chapter-opening.typ', '#let chapter-opening(it, main: false, accent: black) = {\n  [OWN OPENING]\n  block(it.body)\n}\n');
    await ok(b.run('build', 'print'));
    const after = pdfText(kdp(b));
    expect(after).toContain('OWN OPENING');
    expect(after.split('\f')[0]).toBe(before.split('\f')[0]);
    expect((await b.run('status')).out).toContain('overrides/chapter-opening.typ');
  });

  // @tg: verifies:: [[openspec:engine-versioning#Eject#Ejected book builds the same]]
  it('builds the same after eject', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction');
    await ok(b.run('build', 'print'));
    const before = pdfText(kdp(b));
    const r = await ok(b.run('eject'));
    expect(r.out).toContain('no longer change the layout');
    expect(b.has('engine/template.typ')).toBe(true);
    await ok(b.run('build', 'print'));
    expect(pdfText(kdp(b))).toBe(before);
    expect(sh('pdfinfo', [kdp(b)])).toContain('Pages:');
    expect(chapter('x')).toBe('manuscript/x.md');
  });
});
