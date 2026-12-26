import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { CONDITIONS } from '../dist/gates.js';
import { technical } from '../dist/flows/index.js';
import { setFront } from '../dist/markdown.js';
import { chapter, hashes, newBook, ok, review, finding, toStage, writeBody, BODY, type Book } from './helpers.js';

const CH = '01-introduction';
const stage = (b: Book, id = CH) => String(b.data(chapter(id)).stage);
const bookStageOf = (b: Book) => String(b.data('manuscript/book.md').stage);
const edit = (b: Book, rel: string, from: string, to: string) => b.write(rel, b.read(rel).replace(from, to));
const promise = (b: Book, id = CH) => b.write(chapter(id), setFront(b.read(chapter(id)), { promise: 'The reader can use a queue.' }));

const LISTING = (b: Book, command: string) => {
  b.write('code/q.py', 'print(1)\n');
  b.write('notes/listings/q.md', `---\ntype: Listing\nsource: code/q.py\nrun: ${command}\n---\n# Q\n\nappears_in:: [[manuscript/${CH}]]\n`);
};

/** A book without early access whose only chapter is final. */
async function finalBook(args: string[] = ['--shops', 'leanpub', '--early-access', 'no'], extra = {}): Promise<Book> {
  const b = await newBook({ args, ...extra });
  await toStage(b, CH, 'final');
  return b;
}

async function covered(b: Book): Promise<void> {
  await ok(b.run('build', 'epub'));
  const { readFileSync } = await import('node:fs');
  b.write('resources/.keep', '');
  writeFileSync(join(b.dir, 'resources/cover.png'), readFileSync(join(b.dir, '.book/build/cover.png')));
  b.set({ 'layout.cover': 'resources/cover.png' });
}

const validator = { programs: { epubcheck: '5.1.0' }, env: {} as Record<string, string> };
async function withValidator(args?: string[]): Promise<Book> {
  const { fakeProgram } = await import('./helpers.js');
  validator.env = { PATH: `${fakeProgram('epubcheck', 'exit 0')}:${process.env.PATH}` };
  return finalBook(args, validator);
}

async function inStage(b: Book, to: string): Promise<void> {
  for (let i = 0; i < 4 && bookStageOf(b) !== to; i++) await ok(b.yes('advance', '--book'));
  expect(bookStageOf(b)).toBe(to);
}

async function inProduction(): Promise<Book> {
  const b = await withValidator();
  await covered(b);
  await inStage(b, 'production');
  return b;
}

describe('chapter stages', () => {
  // @tg: verifies:: [[openspec:stage-gates#Chapter stages#Gate passes]]
  it('moves a draft to alpha when every condition is met', async () => {
    const b = await newBook();
    await toStage(b, CH, 'draft');
    writeBody(b, CH);
    await ok(b.run('advance', CH));
    expect(stage(b)).toBe('alpha');
    expect(b.data(chapter(CH)).gate).toBe('passed');
  });

  // @tg: verifies:: [[openspec:stage-gates#Chapter stages#Gate fails]]
  it('stays a draft and prints every reason', async () => {
    const b = await newBook();
    await toStage(b, CH, 'draft');
    writeBody(b, CH, `${BODY}\n\nTODO: finish this.`);
    LISTING(b, 'exit 1');
    await b.run('check', '--code');
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('TODO markers');
    expect(r.out).toContain('listing notes/listings/q is failing');
    expect(stage(b)).toBe('draft');
  });
});

describe('gates by role', () => {
  // @tg: verifies:: [[openspec:stage-gates#Gates by role#Glossary needs no beta review]]
  it('takes a glossary from draft to final with an approval', async () => {
    const b = await newBook();
    await ok(b.run('add', 'glossary', '--matter', 'back', '--role', 'glossary'));
    b.write(chapter('glossary'), `${b.read(chapter('glossary'))}\n**Queue:** a line of work.\n`);
    expect(stage(b, 'glossary')).toBe('draft');
    expect((await b.run('advance', 'glossary')).out).toContain('no approval');
    await ok(b.yes('approve', 'glossary'));
    await ok(b.run('advance', 'glossary'));
    expect(stage(b, 'glossary')).toBe('final');
  });

  // @tg: verifies:: [[openspec:stage-gates#Gates by role#Part file]]
  it('does not count part files', async () => {
    const b = await finalBook();
    for (const n of [1, 2, 3]) await ok(b.run('add', `part-${n}`, '--role', 'part', '--title', `Part ${n}`));
    await ok(b.run('advance', '--book'));
    expect(bookStageOf(b)).toBe('complete');
  });
});

describe('reviews', () => {
  async function at(target: string): Promise<Book> {
    const b = await newBook();
    await toStage(b, CH, target);
    return b;
  }

  // @tg: verifies:: [[openspec:stage-gates#Chapter gate conditions#Human review counts]]
  it('counts a review by a person whose major findings are done', async () => {
    const b = await at('alpha');
    await review(b, CH, 'technical', 'Tess', [finding(CH, 'kind: factual, severity: major, status: done, note: "wrong"')]);
    await ok(b.run('advance', CH));
    expect(stage(b)).toBe('beta');
  });

  // @tg: verifies:: [[openspec:stage-gates#Who may review#Own technical review]]
  it('accepts the author as technical reviewer', async () => {
    const b = await at('alpha');
    await review(b, CH, 'technical', 'Test Author');
    await ok(b.run('advance', CH));
    expect(stage(b)).toBe('beta');
  });

  // @tg: verifies:: [[openspec:stage-gates#Who may review#Own beta review]]
  it('needs another reader for beta', async () => {
    const b = await at('beta');
    await review(b, CH, 'beta', 'Test Author');
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('another reader is needed');
  });

  // @tg: verifies:: [[openspec:stage-gates#Review written by a person#Review opened]]
  it('opens a note that keeps the gate closed', async () => {
    const b = await at('beta');
    const r = await ok(b.run('review', CH, '--as', 'beta', '--by', 'Ann'));
    const note = b.read(/opened (\S+)/.exec(r.out)![1]!);
    expect(note).toContain('reviewed_by:: [[reviews/reviewers/Ann]]');
    expect(note).toMatch(/reviews:: \[\[manuscript\/01-introduction\]\] \{fingerprint: "?v1:/);
    expect(note).toContain('reads_as:: [[audiences/software-engineers]]');
    expect((await b.run('advance', CH)).out).toContain('is not finished');
  });

  // @tg: verifies:: [[openspec:stage-gates#Review written by a person#Finished without findings]]
  it('counts a finished review without findings', async () => {
    const b = await at('beta');
    await review(b, CH, 'beta', 'Ann');
    await ok(b.run('advance', CH));
    expect(stage(b)).toBe('editorial');
  });

  // @tg: verifies:: [[openspec:stage-gates#Review written by a person#Text changed while reading]]
  it('reports a review of older text as stale', async () => {
    const b = await at('beta');
    const r = await ok(b.run('review', CH, '--as', 'beta', '--by', 'Ann'));
    writeBody(b, CH, `${BODY} More.`);
    const id = /opened reviews\/(\S+)\.md/.exec(r.out)![1]!;
    await ok(b.yes('review', id, '--finish'));
    expect((await b.run('advance', CH)).out).toContain('is stale');
  });

  const major = (status: string, response = '') => finding(CH, `kind: factual, severity: major, status: ${status}, note: "the queue is wrong"${response}`);

  // @tg: verifies:: [[openspec:stage-gates#Settled findings#Open major finding]]
  it('names an open major finding', async () => {
    const b = await at('beta');
    await review(b, CH, 'beta', 'Ann', [major('open')]);
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('the queue is wrong');
    expect(r.out).toContain('is open');
  });

  // @tg: verifies:: [[openspec:stage-gates#Settled findings#Accepted but not fixed]]
  it('stays closed for an accepted finding', async () => {
    const b = await at('beta');
    await review(b, CH, 'beta', 'Ann', [major('accepted')]);
    expect((await b.run('advance', CH)).out).toContain('is accepted, not done');
  });

  // @tg: verifies:: [[openspec:stage-gates#Settled findings#Rejected without a reason]]
  it('asks for the reason of a rejection', async () => {
    const b = await at('beta');
    const path = await review(b, CH, 'beta', 'Ann', [major('rejected')]);
    expect((await b.run('advance', CH)).out).toContain('rejected without a reason');
    edit(b, path, 'status: rejected', 'status: rejected, response: "the source says otherwise"');
    await ok(b.run('advance', CH));
  });

  // @tg: verifies:: [[openspec:stage-gates#Reviews belong to a version#Rewritten after the review]]
  it('says that a review of rewritten text is stale', async () => {
    const b = await at('beta');
    await review(b, CH, 'beta', 'Ann');
    writeBody(b, CH, 'A completely different chapter about other things.');
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('is stale');
  });

  // @tg: verifies:: [[openspec:stage-gates#Reviews belong to a version#Findings fixed by hand]]
  it('counts a review the author confirmed with a reason', async () => {
    const b = await at('beta');
    const path = await review(b, CH, 'beta', 'Ann', [major('done')]);
    writeBody(b, CH, `${BODY} Fixed.`);
    const id = path.replace(/^reviews\//, '').replace(/\.md$/, '');
    expect((await b.run('confirm', id, '--reason', 'fixed by hand')).code).toBe(3);
    await ok(b.yes('confirm', id, '--reason', 'fixed by hand'));
    await ok(b.run('advance', CH));
    expect(b.read('.book/history.jsonl')).toContain('fixed by hand');
  });
});

describe('book stages', () => {
  // @tg: verifies:: [[openspec:stage-gates#Book stages#Book without early access]]
  it('goes from concept to complete', async () => {
    const b = await finalBook();
    await ok(b.run('advance', '--book'));
    expect(bookStageOf(b)).toBe('complete');
  });

  async function chapters(n: number, inBeta: number): Promise<Book> {
    const b = await newBook();
    for (let i = 2; i <= n; i++) await ok(b.run('add', `ch${i}`, '--title', `Chapter ${i}`));
    const ids = [CH, ...Array.from({ length: n - 1 }, (_, i) => `ch${i + 2}`)];
    for (const [i, id] of ids.entries()) await toStage(b, id, i < inBeta ? 'beta' : 'draft');
    return b;
  }

  // @tg: verifies:: [[openspec:stage-gates#Book gate conditions#Too early]]
  it('shows 2 of 3 chapters', async () => {
    const b = await chapters(3, 2);
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('2 of 3');
  });

  // @tg: verifies:: [[openspec:stage-gates#Book gate conditions#Early readers are beta readers]]
  it('opens early access without a beta review', async () => {
    const b = await chapters(3, 3);
    await ok(b.run('advance', '--book'));
    expect(bookStageOf(b)).toBe('early-access');
  });

  // @tg: verifies:: [[openspec:stage-gates#Book gate conditions#Production ready]]
  it('advances to production with covers and valid files', async () => {
    const b = await withValidator(['--shops', 'leanpub', '--early-access', 'no']);
    await covered(b);
    await inStage(b, 'production');
  });

  // @tg: verifies:: [[openspec:stage-gates#Book gate conditions#Leanpub only]]
  it('asks for no print cover in a Leanpub book', async () => {
    const b = await inProduction();
    const { requireConfig } = await import('../dist/config.js');
    expect(requireConfig(b.dir).layout.wrap).toBeFalsy();
    expect(b.has('dist/test-book-kdp.pdf')).toBe(false);
  });

  // @tg: verifies:: [[openspec:stage-gates#Book gate conditions#Placeholder cover]]
  it('says that the cover is still the placeholder', async () => {
    const b = await withValidator();
    await inStage(b, 'complete');
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('placeholder');
  });
});

describe('author approval', () => {
  // @tg: verifies:: [[openspec:stage-gates#Author approval#Agent tries to approve]]
  it('refuses a stage the tool started', async () => {
    const b = await newBook();
    b.io.env.BOOK_STAGE = 'edit';
    const before = hashes(b.dir);
    const r = await b.yes('approve', CH);
    expect(r.code).toBe(3);
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:stage-gates#Author approval#Agent tries to force]]
  it('refuses to force without a terminal', async () => {
    const b = await newBook();
    promise(b);
    const r = await b.run('advance', CH, '--force', '--reason', 'ok');
    expect(r.code).toBe(3);
    expect(stage(b)).toBe('idea');
  });

  // @tg: verifies:: [[openspec:stage-gates#What an approval covers#Approval belongs to a version]]
  it('drops an approval when the outline changes', async () => {
    const b = await newBook();
    await toStage(b, CH, 'outline');
    await ok(b.yes('approve', CH));
    const outline = 'notes/outlines/01-introduction-outline.md';
    b.write(outline, `${b.read(outline)}\nAnother point.\n`);
    expect((await b.run('advance', CH)).out).toContain('changed after its approval');
  });

  // @tg: verifies:: [[openspec:stage-gates#What an approval covers#Drafting keeps the outline approval]]
  it('keeps the outline approval while the chapter is drafted', async () => {
    const b = await newBook();
    await toStage(b, CH, 'outline');
    await ok(b.yes('approve', CH));
    writeBody(b, CH);
    await ok(b.run('advance', CH));
    expect(stage(b)).toBe('draft');
  });
});

describe('overrides', () => {
  // @tg: verifies:: [[openspec:stage-gates#Recorded overrides#Missing reason]]
  it('refuses --force without a reason', async () => {
    const b = await newBook();
    const r = await b.yes('advance', CH, '--force');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('--reason');
    expect(stage(b)).toBe('idea');
  });

  // @tg: verifies:: [[openspec:stage-gates#Recorded overrides#Override comes back]]
  it('asks to confirm an override before production', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub', '--early-access', 'no'] });
    await toStage(b, CH, 'draft');
    await ok(b.yes('advance', CH, '--force', '--reason', 'short on purpose'));
    expect((await b.run('status')).out).toContain('short on purpose');
    await toStage(b, CH, 'final');
    await covered(b);
    await inStage(b, 'complete');
    let r = await b.run('advance', '--book');
    expect(r.out).toContain('short on purpose');
    expect(r.out).toContain('book confirm --override ov-1');
    await ok(b.yes('confirm', '--override', 'ov-1'));
    r = await b.run('advance', '--book');
    expect(r.out).not.toContain('ov-1');
  });
});

describe('finished work', () => {
  // @tg: verifies:: [[openspec:stage-gates#Finished work stays finished#Edit after final]]
  it('reports a changed final chapter and changes no file', async () => {
    const b = await finalBook();
    edit(b, chapter(CH), 'A queue keeps work', 'A queue holds work');
    const before = hashes(b.dir);
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book back 01-introduction');
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:stage-gates#Finished work stays finished#Changed chapter does not count]]
  it('does not count the changed chapter', async () => {
    const b = await finalBook();
    edit(b, chapter(CH), 'A queue keeps work', 'A queue holds work');
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('01-introduction changed after it was final');
  });

  // @tg: verifies:: [[openspec:stage-gates#Finished work stays finished#Link added after final]]
  it('stays final after a typed edge is added', async () => {
    const b = await finalBook();
    b.write(chapter(CH), `${b.read(chapter(CH))}\nwritten_for:: [[audiences/software-engineers]]\n`);
    expect((await b.run('check')).out).not.toContain('changed after');
    await ok(b.run('advance', '--book'));
  });

  // @tg: verifies:: [[openspec:stage-gates#Finished work stays finished#Indentation in code]]
  it('reports changed indentation in code', async () => {
    const b = await newBook();
    writeBody(b, CH, `${BODY}\n\n\`\`\`python\nif x:\n    y()\n\`\`\``);
    await toStage(b, CH, 'final');
    edit(b, chapter(CH), '    y()', '  y()');
    expect((await b.run('check')).out).toContain('book back 01-introduction');
  });
});

describe('corrections', () => {
  // @tg: verifies:: [[openspec:stage-gates#Corrections to a finished book#Typo in a published book]]
  it('records a correction to a published book', async () => {
    const b = await inProduction();
    await ok(b.yes('release', 'leanpub'));
    await ok(b.yes('advance', '--book'));
    expect(bookStageOf(b)).toBe('published');
    edit(b, chapter(CH), 'next one', 'next item');
    const r = await ok(b.yes('correct', CH, '--reason', 'typo'));
    expect(r.out).toContain('+ The worker takes one item');
    expect(stage(b)).toBe('final');
    expect(bookStageOf(b)).toBe('published');
    expect(b.read('.book/history.jsonl')).toContain('"correct"');
    expect((await b.run('check')).out).not.toContain('changed after');
  });

  // @tg: verifies:: [[openspec:stage-gates#Corrections to a finished book#Typo found in the proof]]
  it('records a correction in production', async () => {
    const b = await inProduction();
    edit(b, chapter(CH), 'next one', 'next item');
    expect((await b.run('correct', CH, '--reason', 'typo')).code).toBe(3);
    await ok(b.yes('correct', CH, '--reason', 'typo'));
    expect(stage(b)).toBe('final');
    expect(bookStageOf(b)).toBe('production');
  });

  // @tg: verifies:: [[openspec:stage-gates#Corrections to a finished book#Too early for a correction]]
  it('refuses a correction in early access', async () => {
    const b = await newBook();
    b.set({ 'gates.early_access_chapters': 1 });
    await toStage(b, CH, 'final');
    await ok(b.run('advance', '--book'));
    const r = await b.yes('correct', CH, '--reason', 'typo');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book back 01-introduction');
  });

  // @tg: verifies:: [[openspec:stage-gates#Corrections to a finished book#Check fails]]
  it('refuses a correction while a listing fails', async () => {
    const b = await inProduction();
    writeBody(b, CH, `${BODY} More.\n\n%% snippet: missing.py`);
    const r = await b.yes('correct', CH, '--reason', 'typo');
    expect(r.code).toBe(1);
    expect(r.out).toContain('missing.py');
  });
});

describe('new conditions', () => {
  const add = () => {
    CONDITIONS['new-rule'] = { says: () => 'the new rule', check: () => [{ reason: 'the new rule is not met', actor: 'author', command: 'book check' }] };
    technical.gates.final!.push({ use: 'new-rule' });
    return () => {
      technical.gates.final!.pop();
      delete CONDITIONS['new-rule'];
    };
  };

  // @tg: verifies:: [[openspec:stage-gates#New conditions start at the next gate#Final before the upgrade]]
  it('leaves a final chapter final', async () => {
    const b = await finalBook();
    const undo = add();
    try {
      expect((await b.run('check')).out).not.toContain('new rule');
      await ok(b.run('advance', '--book'));
    } finally {
      undo();
    }
  });

  // @tg: verifies:: [[openspec:stage-gates#New conditions start at the next gate#Not final yet]]
  it('applies to a chapter in editorial', async () => {
    const b = await newBook();
    await toStage(b, CH, 'editorial');
    const undo = add();
    try {
      await review(b, CH, 'editorial', 'Ed');
      await ok(b.yes('approve', CH));
      const r = await b.run('advance', CH);
      expect(r.code).toBe(1);
      expect(r.out).toContain('the new rule is not met');
    } finally {
      undo();
    }
  });
});

describe('history', () => {
  // @tg: verifies:: [[openspec:stage-gates#Stage history#Stage edited by hand]]
  it('reports a stage edited by hand', async () => {
    const b = await newBook();
    await toStage(b, CH, 'draft');
    edit(b, chapter(CH), 'stage: draft', 'stage: final');
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain(CH);
    expect(r.out).toContain('draft');
  });

  // @tg: verifies:: [[openspec:stage-gates#Stage history#History readable]]
  it('lists the changes oldest first', async () => {
    const b = await newBook();
    await toStage(b, CH, 'draft');
    const r = await ok(b.run('history', CH));
    expect(r.out.indexOf('idea -> outline')).toBeGreaterThan(-1);
    expect(r.out.indexOf('idea -> outline')).toBeLessThan(r.out.indexOf('outline -> draft'));
  });
});
