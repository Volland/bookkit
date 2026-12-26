import { describe, expect, it } from 'vitest';
import { listingNotes, listingState, readSnippet, wrapOutput } from '../dist/listings.js';
import { chapter, newBook, ok, toStage, writeBody, type Book } from './helpers.js';

const BODY = 'Words before the listing go here.\n\n%% snippet: q.py#take\n```python\nold\n```';
const CODE = 'import sys\n# ANCHOR: take\n    def take():\n        return 1\n# ANCHOR_END: take\n';

async function listed(command = 'python3 code/q_run.py'): Promise<Book> {
  const b = await newBook();
  b.write('code/q.py', CODE);
  b.write('code/q_run.py', 'print("ok")\n');
  b.write('notes/listings/take.md', `---\ntype: Listing\nsource: code/q_run.py\nrun: ${command}\n---\n# Take\n\nappears_in:: [[manuscript/01-introduction]]\n`);
  writeBody(b, '01-introduction', BODY);
  await ok(b.run('sync'));
  return b;
}

describe('listings from files', () => {
  it('reads a region without its indentation and a region of #region style', async () => {
    const b = await newBook();
    b.write('code/q.py', CODE);
    b.write('code/r.ts', 'a\n// #region x\n  b\n// #endregion x\nc\n');
    expect(readSnippet(b.dir, 'q.py', 'take')).toBe('def take():\n    return 1');
    expect(readSnippet(b.dir, 'r.ts', 'x')).toBe('b');
    expect(() => readSnippet(b.dir, '../book.config.yaml')).toThrow(/leaves the code folder/);
    expect(wrapOutput('error: a very long line here', 12)).toBe('error: a\n  very long\n  line here');
  });

  // @tg: verifies:: [[openspec:code-listings#Listings from real files#Code changed]]
  it('fails the check until the printed code is synced', async () => {
    const b = await listed();
    expect(b.read(chapter('01-introduction'))).toContain('```python\ndef take():\n    return 1\n```');
    b.write('code/q.py', CODE.replace('return 1', 'return 2'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('listing code/q.py differs from its file');
    await ok(b.run('sync'));
    expect((await b.run('check')).out).not.toContain('differs from its file');
  });

  // @tg: verifies:: [[openspec:code-listings#Listings from real files#Region missing]]
  it('names chapter, file and region', async () => {
    const b = await newBook();
    b.write('code/q.py', CODE);
    writeBody(b, '01-introduction', '%% snippet: q.py#nope');
    const r = await b.run('check');
    expect(r.out).toMatch(/manuscript\/01-introduction\.md.*region 'nope' not found in code\/q\.py/);
  });
});

describe('listings are run', () => {
  // @tg: verifies:: [[openspec:code-listings#Listings are run#Failing example]]
  it('marks a failing command and exits 1', async () => {
    const b = await listed('exit 3');
    const r = await b.run('check', '--code');
    expect(r.code).toBe(1);
    expect(r.out).toContain('listing-failing');
    expect(listingState(b.dir, listingNotes(b.dir)[0]!)).toBe('failing');
  });

  it('compares output with the expected file', async () => {
    const b = await listed();
    b.write('notes/listings/take.md', b.read('notes/listings/take.md').replace('---\n# Take', 'expected: code/q.out\n---\n# Take'));
    b.write('code/q.out', 'ok\n');
    expect((await b.run('check', '--code')).code).toBe(0);
    b.write('code/q.out', 'other\n');
    expect((await b.run('check', '--code')).out).toContain('output differs from code/q.out');
  });

  // @tg: verifies:: [[openspec:code-listings#Listings are run#No surprise runs]]
  it('runs nothing on a plain check', async () => {
    const b = await listed('touch ran.txt');
    const r = await ok(b.run('check'));
    expect(b.has('ran.txt')).toBe(false);
    expect(r.out).toContain('listing-unchecked');
  });

  // @tg: verifies:: [[openspec:code-listings#Listings are run#Code changed after the run]]
  it('counts a changed listing as unchecked and keeps the alpha gate closed', async () => {
    const b = await listed();
    b.write('code/q.py', CODE);
    b.write('notes/listings/take.md', b.read('notes/listings/take.md').replace('source: code/q_run.py', 'source: code/q.py'));
    await ok(b.run('check', '--code'));
    expect(listingState(b.dir, listingNotes(b.dir)[0]!)).toBe('passing');
    b.write('code/q.py', CODE.replace('return 1', 'return 9'));
    await ok(b.run('sync'));
    expect(listingState(b.dir, listingNotes(b.dir)[0]!)).toBe('unchecked');
    await toStage(b, '01-introduction', 'draft');
    const r = await b.run('advance', '01-introduction');
    expect(r.code).toBe(1);
    expect(r.out).toContain('is unchecked');
  });
});

describe('line width', () => {
  // @tg: verifies:: [[openspec:code-listings#Listings fit the page#Line too long]]
  it('reports the line and the limit', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', `\`\`\`text\n${'x'.repeat(70)}\n\`\`\``);
    const at = b.read(chapter('01-introduction')).split('\n').findIndex((l) => l.startsWith('xxx')) + 1;
    const r = await ok(b.run('check'));
    expect(r.out).toContain(`manuscript/01-introduction.md:${at}  line-width: code line is 70 columns, the limit for 6x9in is 64`);
  });
});
