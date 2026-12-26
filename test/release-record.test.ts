import { describe, expect, it } from 'vitest';
import { releases } from '../dist/releases.js';
import { newBook, ok, toStage, writeBody } from './helpers.js';

async function earlyAccess() {
  const b = await newBook();
  b.set({ 'gates.early_access_chapters': 1 });
  await toStage(b, '01-introduction', 'beta');
  await ok(b.run('advance', '--book'));
  return b;
}

describe('release', () => {
  // @tg: verifies:: [[openspec:release-record#Release#Leanpub release]]
  it('records the chapters and their stages', async () => {
    const b = await earlyAccess();
    const r = await ok(b.run('release', 'leanpub'));
    expect(r.out).toContain('manuscript/01-introduction.md beta');
    const [record] = releases(b.dir);
    expect(record).toMatchObject({ shop: 'leanpub', edition: 1, complete: false, tool: b.io.version, chapters: [{ stage: 'beta' }] });
    expect(record!.typst).toBeTruthy();
    expect(b.has('dist/leanpub/manuscript/Book.txt')).toBe(true);
  });

  // @tg: verifies:: [[openspec:release-record#Release#Too early for KDP]]
  it('refuses KDP on an early-access book and records nothing', async () => {
    const b = await earlyAccess();
    const r = await b.run('release', 'kdp');
    expect(r.code).toBe(1);
    expect(r.out).toContain('production');
    expect(releases(b.dir)).toEqual([]);
  });

  // @tg: verifies:: [[openspec:release-record#State per shop#Live in one shop only]]
  it('shows the Leanpub release and KDP as not released', async () => {
    const b = await earlyAccess();
    await ok(b.run('release', 'leanpub'));
    let r = await ok(b.run('status'));
    expect(r.out).toMatch(/leanpub: released \d{4}-\d\d-\d\d, edition 1; no change since/);
    expect(r.out).toContain('kdp: not released');
    writeBody(b, '01-introduction', 'Entirely different words for this chapter now.');
    r = await ok(b.run('status'));
    expect(r.out).toContain('the text changed since');
  });
});
