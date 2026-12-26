import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentBook, fakeEddie, findings, found, mark } from './agent.js';
import { chapter, hashes, newBook, ok, sh, temp, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\nThe worker takes **one** item and then asks for another.\n\nSlow workers make the queue grow.';
const S1 = 'A queue keeps work until a worker is ready.';
const S2 = 'The worker takes one item and then asks for another.';
const S3 = 'Slow workers make the queue grow.';

const COMMENTS = [
  mark('c1', 1, 'comment', { comment: 'Why only one?', markedText: 'one item', anchoredText: S2 }),
  mark('c2', 2, 'comment', { comment: 'nice example', markedText: 'Slow workers', anchoredText: S3 }),
  mark('r1', 3, 'replace', { markedText: 'ready', suggestedText: 'free', anchoredText: S1, comment: 'Replace with “free”' }),
  mark('d1', 4, 'strikeout', { markedText: 'and then asks for another', anchoredText: S2 }),
];
const BOLD = mark('b1', 1, 'replace', { markedText: 'one', suggestedText: 'a single', anchoredText: S2 });

const HAS = (p: string) => {
  try {
    execFileSync(p, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

async function setupBook(items = COMMENTS, o: { eddie?: string | null; args?: string[] } = {}) {
  const eddie = fakeEddie(items);
  const b = await newBook({ args: ['--workflow', 'editor', '--editorial-reviewer', 'Ann', ...(o.args ?? [])], env: eddie.env, programs: { eddie: o.eddie === undefined ? '1.5.0' : o.eddie } });
  writeBody(b, CH, TEXT);
  return Object.assign(b, { eddie });
}

/** A record of sending without running Pandoc. */
async function sentBook(items = COMMENTS, o: Parameters<typeof setupBook>[1] = {}) {
  const b = await setupBook(items, o);
  await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
  return b;
}

const marked = (b: Book, name = 'marked.docx', content = 'one') => {
  b.write(name, content);
  return name;
};
const reviews = (b: Book) => Object.keys(hashes(b.dir)).filter((f) => /^reviews\/[^/]+-editorial-ann-\d+\.md$/.test(f)).sort();
const text = (b: Book, n = 0) => b.read(reviews(b)[n]!);
const ids = (s: string) => [...s.matchAll(/finding: "([^"]+)"/g)].map((m) => m[1]!);
const triageList = async (b: Book) => (await b.run('triage', CH, '--list')).out;

describe.skipIf(!HAS('pandoc'))('send a chapter out', () => {
  // @tg: verifies:: [[openspec:external-review#Send a chapter out#Word file for an editor]]
  it('writes a Word file without graph lines and records who got what', async () => {
    const b = await setupBook();
    b.write(chapter(CH), `${b.read(chapter(CH))}\nrelies_on:: [[notes/queue]]\n\n%% a note to myself\n`);
    const r = await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial', '--format', 'docx'));
    expect(r.out).toContain('yourself');
    const file = join(b.dir, `dist/send/${CH}-ann-1.docx`);
    const xml = sh('unzip', ['-p', file, 'word/document.xml']);
    expect(xml).toContain('queue');
    expect(xml).not.toMatch(/relies_on|a note to myself/);
    const record = JSON.parse(b.read(`.book/sent/${CH}-ann-1.json`));
    expect(record).toMatchObject({ to: 'Ann', role: 'editorial', format: 'docx' });
    expect(record.text).toContain('Slow workers');
    expect(record.fingerprint).toMatch(/^v1:/);
  });

  // @tg: verifies:: [[openspec:external-review#Send a chapter out#Format from the setup]]
  it('takes the format the setup names, Word by default', async () => {
    const b = await setupBook();
    await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
    expect(b.has(`dist/send/${CH}-ann-1.docx`)).toBe(true);
    if (HAS('typst')) {
      b.set({ 'reviewers.editor_format': 'pdf' });
      await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
      expect(readFileSync(join(b.dir, `dist/send/${CH}-ann-2.pdf`)).subarray(0, 4).toString()).toBe('%PDF');
    }
  });
});

describe.skipIf(!HAS('pandoc'))('receive a marked file', () => {
  // @tg: verifies:: [[openspec:external-review#Receive a marked file#Comments and tracked changes]]
  it('adds four open findings and leaves the chapter alone', async () => {
    const b = await sentBook();
    const before = b.read(chapter(CH));
    const r = await ok(b.run('receive', CH, marked(b)));
    expect(r.out).toContain('4 finding(s) added: 4 placed, 0 uncertain, 0 unplaced');
    expect(text(b).match(/status: "open"/g)).toHaveLength(4);
    expect(text(b)).toContain('quote: "ready"');
    expect(b.read(chapter(CH))).toBe(before);
    expect(Object.keys(hashes(b.dir)).some((f) => f.startsWith('reviews/external/'))).toBe(true);
    expect(b.eddie.calls()[0]).toEqual(expect.arrayContaining(['open', '--no-anchor']));
    expect((await b.run('check')).out).not.toContain('✗ reviews/');
  });

  // @tg: verifies:: [[openspec:external-review#Receive a marked file#Eddie Doc missing]]
  it('says how to install Eddie Doc and changes nothing', async () => {
    for (const version of [null, '1.4.0']) {
      const b = await sentBook(COMMENTS, { eddie: version });
      marked(b, 'marked.pdf');
      const before = hashes(b.dir);
      const r = await b.run('receive', CH, 'marked.pdf');
      expect(r.code).toBe(2);
      expect(r.out).toContain('github.com/Volland/eddie-doc');
      expect(hashes(b.dir)).toEqual(before);
    }
  });

  // @tg: verifies:: [[openspec:external-review#Receive a marked file#Wrong chapter]]
  it('asks before it stores a file whose marks are elsewhere', async () => {
    const b = await sentBook([mark('x', 1, 'comment', { bucket: 'unmatched', comment: 'hm', markedText: 'a stack', anchoredText: 'A stack of plates.' })]);
    marked(b);
    const before = hashes(b.dir);
    const script = await b.run('receive', CH, 'marked.docx');
    expect(script.code).toBe(3);
    expect(hashes(b.dir)).toEqual(before);
    b.io.answers.push('y');
    await ok(b.yes('receive', CH, 'marked.docx'));
    expect(reviews(b)).toHaveLength(1);
  });
});

describe.skipIf(!HAS('pandoc'))('no mark is lost', () => {
  // @tg: verifies:: [[openspec:external-review#No mark is lost#Rewritten passage]]
  it('keeps a comment on a sentence that is gone and shows what the editor saw', async () => {
    const b = await sentBook();
    writeBody(b, CH, TEXT.replace('Slow workers make the queue grow.', 'A queue grows.'));
    const r = await ok(b.run('receive', CH, marked(b)));
    expect(r.out).toContain('3 placed, 0 uncertain, 1 unplaced');
    const list = await triageList(b);
    expect(list).toContain('[unplaced]');
    expect(list).toContain(`they saw: "${S3}"`);
    const unplaced = /(f-\w+)\s+major query, open\s+\[unplaced\]/.exec(list)![1]!;
    await ok(b.yes('triage', CH, '--place', `${unplaced}=A queue grows`));
    expect(await triageList(b)).not.toContain('[unplaced]');
  });
});

describe.skipIf(!HAS('pandoc'))('kind and severity of a mark', () => {
  async function received(extra: object[] = []) {
    const b = await sentBook([...COMMENTS, ...(extra as typeof COMMENTS)]);
    await ok(b.run('receive', CH, marked(b)));
    return b;
  }

  // @tg: verifies:: [[openspec:external-review#Kind and severity of a mark#Comment holds the gate]]
  it('keeps the gate closed until a comment is answered', async () => {
    const b = await received();
    b.write(chapter(CH), b.read(chapter(CH)).replace('stage: idea', 'stage: editorial'));
    b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: chapter(CH), to: 'editorial' })}\n`);
    const gate = await b.run('advance', CH);
    expect(gate.out).toContain('major query: "one item" is open');
    for (const id of ids(text(b)).slice(0, 2)) await ok(b.yes('triage', CH, '--reject', id, '--reason', 'answered'));
    expect((await b.run('advance', CH)).out).not.toContain('major query');
  });

  // @tg: verifies:: [[openspec:external-review#Kind and severity of a mark#Praise]]
  it('lets the author lower praise and keeps both severities', async () => {
    const b = await received();
    const praise = ids(text(b))[1]!;
    await ok(b.yes('triage', CH, '--severity', `${praise}=minor`));
    expect(await triageList(b)).toContain(`${praise}  minor (was major) query`);
  });

  // @tg: verifies:: [[openspec:external-review#Kind and severity of a mark#Tracked change waits]]
  it('leaves the text alone for a tracked change nobody decided, even with --auto wording', async () => {
    const b = await received();
    const before = b.read(chapter(CH));
    await ok(b.run('apply', CH));
    await ok(b.run('apply', CH, '--auto', 'wording'));
    expect(b.read(chapter(CH))).toBe(before);
    expect(text(b).match(/kind: "wording", severity: "minor"/g)).toHaveLength(2);
  });
});

describe.skipIf(!HAS('pandoc'))('accepted marks go through apply', () => {
  // @tg: verifies:: [[openspec:external-review#Accepted marks go through apply#Bold word replaced]]
  it('keeps the bold and undoes on its own', async () => {
    const b = await sentBook([BOLD, COMMENTS[2]!]);
    await ok(b.run('receive', CH, marked(b)));
    const [bold, ready] = ids(text(b));
    await ok(b.yes('triage', CH, '--accept', `${bold},${ready}`));
    await ok(b.run('apply', CH));
    expect(b.read(chapter(CH))).toContain('takes **a single** item');
    expect(b.read(chapter(CH))).toContain('worker is free.');
    await ok(b.run('undo', CH, bold!));
    expect(b.read(chapter(CH))).toContain('takes **one** item');
    expect(b.read(chapter(CH))).toContain('worker is free.');
  });

  // @tg: verifies:: [[openspec:external-review#Accepted marks go through apply#Origin unchanged]]
  it('leaves the record of who wrote the text', async () => {
    const b = await sentBook([COMMENTS[3]!]);
    await ok(b.yes('origin', CH, '--set', 'author', '--reason', 'mine'));
    await ok(b.run('receive', CH, marked(b)));
    await ok(b.yes('triage', CH, '--accept', ids(text(b))[0]!));
    await ok(b.run('apply', CH));
    expect(b.read(chapter(CH))).toContain('takes **one** item.');
    expect(b.data(chapter(CH)).origin).toBe('author');
  });
});

describe.skipIf(!HAS('pandoc'))('review of the text that was sent', () => {
  // @tg: verifies:: [[openspec:external-review#Review of the text that was sent#Changed while the editor read]]
  it('imports the findings and reports the review as stale', async () => {
    const b = await sentBook();
    writeBody(b, CH, `${TEXT}\n\nA new paragraph.`);
    const r = await ok(b.run('receive', CH, marked(b)));
    expect(r.out).toContain('4 finding(s) added');
    expect(r.out).toContain('stale until you confirm it');
    b.write(chapter(CH), b.read(chapter(CH)).replace('stage: idea', 'stage: editorial'));
    b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: chapter(CH), to: 'editorial' })}\n`);
    expect((await b.run('advance', CH)).out).toContain('is stale');
  });

  // @tg: verifies:: [[openspec:external-review#Review of the text that was sent#Never sent by the tool]]
  it('asks the author to confirm which text was read', async () => {
    const b = await setupBook();
    const r = await ok(b.run('receive', CH, marked(b), '--by', 'Ann', '--as', 'editorial'));
    expect(r.out).toContain('the tool did not send this text');
    expect(r.out).toContain('book confirm');
    expect(text(b)).toContain('v1:unsent');
  });
});

describe.skipIf(!HAS('pandoc'))('rounds', () => {
  // @tg: verifies:: [[openspec:external-review#Rounds#Same file again]]
  it('adds nothing for a file received before and keeps the decisions', async () => {
    const b = await sentBook();
    await ok(b.run('receive', CH, marked(b)));
    await ok(b.yes('triage', CH, '--reject', ids(text(b))[0]!, '--reason', 'it is one'));
    const before = text(b);
    const r = await ok(b.run('receive', CH, 'marked.docx'));
    expect(r.out).toContain('received before');
    expect(text(b)).toBe(before);
    // A further file for the same sending adds only its new marks.
    b.eddie.set([...COMMENTS, mark('n1', 5, 'comment', { comment: 'and?', markedText: 'queue grow', anchoredText: S3 })]);
    const more = await ok(b.run('receive', CH, marked(b, 'marked2.docx', 'two')));
    expect(more.out).toContain('1 finding(s) added');
    expect(ids(text(b))).toHaveLength(5);
    expect(reviews(b)).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:external-review#Rounds#Second round]]
  it('writes a second review for a second sending', async () => {
    const b = await sentBook();
    await ok(b.run('receive', CH, marked(b)));
    const first = text(b);
    await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
    await ok(b.run('receive', CH, marked(b, 'round2.docx', 'second round')));
    expect(reviews(b)).toHaveLength(2);
    expect(b.read(reviews(b)[0]!)).toBe(first);
  });
});

describe.skipIf(!HAS('pandoc'))('answer to the editor', () => {
  // @tg: verifies:: [[openspec:external-review#Answer to the editor#Rejected suggestion]]
  it('shows the reason for a rejected mark and the new text for an applied one', async () => {
    const b = await sentBook([COMMENTS[2]!, COMMENTS[3]!]);
    await ok(b.run('receive', CH, marked(b, 'marked.pdf')));
    const [ready, cut] = ids(text(b));
    await ok(b.yes('triage', CH, '--reject', cut!, '--reason', 'the reader needs it'));
    await ok(b.yes('triage', CH, '--accept', ready!));
    await ok(b.run('apply', CH));
    await ok(b.run('reply', CH, '--to', 'Ann'));
    const report = b.read(`reports/reply-${CH}-ann.md`);
    expect(report).toContain('## 3. applied');
    expect(report).toContain('After: free');
    expect(report).toContain('## 4. rejected');
    expect(report).toContain('Reason: the reader needs it');
    if (HAS('typst')) {
      await ok(b.run('reply', CH, '--to', 'Ann', '--pdf'));
      expect(b.read(`dist/send/${CH}-ann-answers.pdf`)).toBe('stamped');
      expect(b.eddie.calls().filter((c) => c[0] === 'reply')).toHaveLength(2);
    }
  });

  // @tg: verifies:: [[openspec:external-review#Answer to the editor#Agent findings stay inside]]
  it('does not mention what agents found', async () => {
    const b = await agentBook({ workflow: 'assisted-editor', env: fakeEddie(COMMENTS).env, programs: { eddie: '1.5.0' }, replies: { technical: findings(found(CH, 'keeps work', { note: 'agent says so' })) } });
    writeBody(b, CH, TEXT);
    await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
    await ok(b.run('review', CH, '--as', 'technical'));
    await ok(b.run('receive', CH, marked(b)));
    await ok(b.run('reply', CH, '--to', 'Ann'));
    expect(b.read(`reports/reply-${CH}-ann.md`)).not.toContain('agent says so');
  });
});

/** With the real programs: a Word file Pandoc writes, read by the installed Eddie Doc. */
describe.skipIf(!HAS('eddie') || !HAS('pandoc'))('Eddie Doc itself', () => {
  it('reads comments and tracked changes of a Word file of the sent text', async () => {
    const b = await newBook({ args: ['--workflow', 'editor'] });
    writeBody(b, CH, TEXT);
    await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
    const dir = temp();
    const at = 'author="Ann" date="2026-12-26T10:00:00Z"';
    const sent = (JSON.parse(b.read(`.book/sent/${CH}-ann-1.json`)) as { text: string }).text
      .replace('ready', `[ready]{.deletion ${at}}[free]{.insertion ${at}}`)
      .replace('**one**', `[Why only one?]{.comment-start id="1" ${at}}**one**[]{.comment-end id="1"}`);
    execFileSync('pandoc', ['-f', 'markdown', '-o', join(dir, 'marked.docx')], { input: sent });
    const r = await ok(b.run('receive', CH, join(dir, 'marked.docx')));
    expect(r.out).toContain('2 finding(s) added: 2 placed');
    const [change, question] = [text(b).match(/kind: "wording".*/)![0], text(b).match(/kind: "query".*/)![0]];
    expect(change).toContain('quote: "ready"');
    expect(question).toContain('Why only one?');
    await ok(b.yes('triage', CH, '--accept', ids(text(b))[0]!));
    await ok(b.run('apply', CH));
    expect(b.read(chapter(CH))).toContain('until a worker is free.');
  });
});
