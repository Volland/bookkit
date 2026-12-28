import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentBook, fakeAgent, type Reply } from './agent.js';
import { main } from '../dist/cli.js';
import { book, fakeIo, hashes, ok, type Book } from './helpers.js';

const ask = (question: string, more: object = {}): Reply => ({ data: { done: false, question, why: 'It decides the rest.', suggestion: '', ...more } });
const DONE: Reply = { data: { done: true, question: '', why: '', suggestion: '' } };
const READER = { name: 'platform engineers', level: 'advanced', goal: 'Run a queue.', knows: 'Linux', lacks: 'the broker', does: 'is on call', wants: 'safe settings', not_for: '', open: ['Which cloud?'] };
const noteOf = (topic: string) => `notes/interviews/${topic}.md`;
const interview = (...replies: Reply[]) => agentBook({ replies: { interview: replies } });
const outside = (b: Book) => Object.fromEntries(Object.entries(hashes(b.dir)).filter(([f]) => !/^(\.book\/|notes\/interviews\/)/.test(f)));

describe('an interview step by step', () => {
  // @tg: verifies:: [[openspec:author-interview#One question at a time#Question that waits]]
  it('asks one question and repeats it until it is answered', async () => {
    const b = await interview(ask('Who was paged last?', { suggestion: 'Start with the outage.' }), ask('And then?'));
    const first = await ok(b.run('interview', 'book'));
    expect(first.out).toBe('1. Who was paged last?\n   Why: It decides the rest.\n   Suggestion: Start with the outage.');
    expect((await ok(b.run('interview', 'book'))).out).toBe(first.out);
    expect(b.agent.calls()).toHaveLength(1);
    expect((await ok(b.run('interview', 'book', '--answer', 'I was.'))).out).toContain('2. And then?');
  });

  // @tg: verifies:: [[openspec:author-interview#Answers are the author's words#Suggestion not taken]]
  it('keeps the words of the author and no suggestion', async () => {
    const b = await interview(ask('Who?', { suggestion: 'Everyone.' }), ask('Why?'), DONE);
    await ok(b.run('interview', 'book'));
    await ok(b.run('interview', 'book', '--answer', '## Me\n\nOn a Sunday, twice.'));
    const r = await ok(b.run('interview', 'book', '--skip'));
    expect(r.out).toContain('no more questions');
    const note = b.read(noteOf('book'));
    expect(note).toContain('## 1. Who?\n\n### Me\n\nOn a Sunday, twice.');
    expect(note).toContain('## 2. Why?\n\n(skipped)');
    expect(note).not.toContain('Everyone.');
    expect((await b.run('check')).code).toBe(0);
    expect((await b.run('interview', 'book', '--answer', 'late')).out).toContain('no question about the book waits');
  });

  // @tg: verifies:: [[openspec:author-interview#Nothing is asked twice#Known from a note]]
  it('gives the agent the notes, the other interviews and the config', async () => {
    const b = await interview(ask('Who?'), ask('What do they know?'));
    b.write('notes/rival.md', '# Rival\n\nStrong on theory, for [[manuscript/book]].\n');
    await ok(b.run('interview', 'book'));
    b.write(noteOf('book'), `${b.read(noteOf('book'))}\nTeams on call.\n`);
    await ok(b.run('interview', 'reader'));
    const { prompt } = b.agent.calls()[1]!;
    expect(prompt).toContain('Strong on theory');
    expect(prompt).toContain('<file name="interview-book.md">');
    expect(prompt).toContain('Teams on call.');
    expect(prompt).toContain('<file name="promise.md">');
    expect(prompt.match(/Teams on call\./g)).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:author-interview#Answers are the author's words#Answers feed the plan]]
  it('gives the style interview the words that are banned already', async () => {
    const b = await interview(ask('What do you hate to read?'));
    b.write('styles/mine.md', '---\ntype: StyleGuide\nbanned: [zorgleblat]\n---\n# Mine\n\n- Short sentences.\n');
    b.set({ styles: ['mine'] });
    await ok(b.run('interview', 'style'));
    expect(b.agent.calls()[0]!.prompt).toContain('Banned words: zorgleblat');
  });

  it('is material for the plan', async () => {
    const b = await interview(ask('Who?'), DONE);
    await ok(b.run('interview', 'book'));
    await ok(b.run('interview', 'book', '--answer', 'Me.'));
    expect((await ok(b.run('plan', '--dry-run'))).out).toContain(noteOf('book'));
  });

  // @tg: verifies:: [[openspec:author-interview#One question at a time#No end in sight]]
  it('ends after fifteen questions and goes on with --again', async () => {
    const b = await interview(...Array.from({ length: 17 }, (_, i) => ask(`Question ${i + 1}?`)));
    await ok(b.run('interview', 'book'));
    let out = '';
    for (let i = 0; i < 15; i++) out = (await ok(b.run('interview', 'book', '--answer', 'So.'))).out;
    expect(out).toContain('no more questions');
    expect(b.agent.calls()).toHaveLength(15);
    expect((await ok(b.run('interview', 'book', '--again'))).out).toContain('16. ');
    expect((await ok(b.run('interview', 'book', '--answer', 'So.'))).out).toContain('17. ');
  }, 60_000);
});

describe('the result', () => {
  // @tg: verifies:: [[openspec:author-interview#Result of an interview#Reader]]
  // @tg: verifies:: [[openspec:author-interview#The author takes the result#New main reader]]
  it('describes the reader and takes effect only when taken', async () => {
    const b = await interview(ask('Who?'), DONE, { data: READER });
    await ok(b.run('interview', 'reader'));
    await ok(b.run('interview', 'reader', '--answer', 'People on call.'));
    const config = b.read('book.config.yaml');
    const r = await ok(b.run('interview', 'reader', '--finish'));
    expect(r.out).toContain('still open: Which cloud?');
    expect(b.read('book.config.yaml')).toBe(config);
    const file = 'audiences/platform-engineers.md';
    expect(b.read(file)).toContain('**Knows:** Linux');
    expect(b.read(file)).toContain('**Does not know:** the broker');
    expect(b.read(file)).not.toContain('Not for');
    expect((await b.run('check')).code).toBe(0);
    await ok(b.run('interview', 'reader', '--take'));
    expect(b.read('book.config.yaml')).toContain('audiences: [platform-engineers]');
    expect(b.data(file)).toMatchObject({ type: 'Audience', level: 'advanced', priority: 'primary' });
    const check = await b.run('check');
    expect(check.code).toBe(0);
    expect(check.out).not.toContain('sample-reader');
  });

  // @tg: verifies:: [[openspec:author-interview#Result of an interview#File the author has]]
  it('never replaces a file the author has', async () => {
    const b = await interview(ask('Who?'), DONE, { data: READER });
    b.write('audiences/platform-engineers.md', '---\ntype: Audience\npriority: secondary\n---\n# Mine\n');
    await ok(b.run('interview', 'reader'));
    await ok(b.run('interview', 'reader', '--answer', 'People on call.'));
    expect((await ok(b.run('interview', 'reader', '--finish'))).out).toContain('audiences/platform-engineers.proposal.md');
    expect(b.read('audiences/platform-engineers.md')).toContain('# Mine');
    await ok(b.run('interview', 'reader', '--take'));
    expect(b.read('audiences/platform-engineers.md')).toContain('**Knows:** Linux');
    expect(b.has('audiences/platform-engineers.proposal.md')).toBe(false);
  });

  // @tg: verifies:: [[openspec:author-interview#Result of an interview#Style with a sample]]
  it('writes a style guide whose words are banned in the wording check', async () => {
    const b = await interview(ask('Keep the long sentences?'), DONE, { data: { rules: ['Open with a failure.'], banned: ['leverage'], open: [] } });
    b.write('notes/post.md', '# A post\n\nIt broke on a Sunday.\n');
    await ok(b.run('interview', 'style', '--from', 'notes/post.md'));
    await ok(b.run('interview', 'style', '--answer', 'Drop them.'));
    await ok(b.run('interview', 'style', '--finish'));
    expect(b.agent.calls().every((c) => c.prompt.includes('It broke on a Sunday.'))).toBe(true);
    await ok(b.run('interview', 'style', '--take'));
    expect(b.read('book.config.yaml')).toContain('styles: [technical, my-voice]');
    b.write('manuscript/01-introduction.md', `${b.read('manuscript/01-introduction.md')}\nYou can leverage a queue.\n`);
    expect((await b.run('wording', '01-introduction')).out).toContain('✗ banned_words: 1');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:author-interview#Result of an interview#No answer]]
  it('needs an answer', async () => {
    const b = await interview(ask('Who?'), DONE);
    await ok(b.run('interview', 'book'));
    await ok(b.run('interview', 'book', '--skip'));
    expect((await b.run('interview', 'book', '--finish')).out).toContain('there is no answer about the book yet');
    expect((await b.run('interview', 'book', '--take')).out).toContain('is not finished');
    expect(b.agent.calls()).toHaveLength(2);
  });

  // @tg: verifies:: [[openspec:author-interview#Answers are the author's words#Note edited during a run]]
  it('keeps what the author wrote into the note while the agent was at work', async () => {
    const b = await interview(ask('Who?'));
    await ok(b.run('interview', 'book'));
    const path = noteOf('book');
    const answered = b.read(path).replace('## 1. Who?\n', '## 1. Who?\n\nMe, and later my team.\n');
    b.agent.set({ interview: [{ ...ask('And then?'), edit: join(b.dir, path), with: answered.replace('my team', 'the whole team') }] });
    b.write(path, answered);
    expect((await ok(b.run('interview', 'book'))).out).toContain('2. And then?');
    expect(b.read(path)).toContain('Me, and later the whole team.');
    expect(b.read(path)).toContain('## 2. And then?');

    const last = b.read(path).replace('the whole team', 'everyone');
    b.agent.set({ interview: [{ data: { promise: 'The reader can run a queue.', open: [] }, edit: join(b.dir, path), with: last }] });
    const r = await ok(b.run('interview', 'book', '--finish'));
    expect(b.read(path)).toContain('Me, and later everyone.');
    expect(b.read(path)).toContain('status: done');
    expect(r.out).toContain('changed while the result was written');
  });

  it('refuses modes that do not go together', async () => {
    const b = await interview();
    for (const args of [['cover'], ['book', '--skip', '--finish'], ['book', '--again', '--take']]) expect((await b.run('interview', ...args)).out).toContain('usage:');
    expect((await b.run('interview', 'book', '--from', 'x.md')).out).toContain('style interview');
    expect((await b.run('interview', 'style', '--from', 'x.md')).out).toContain('no file x.md');
    expect(b.agent.calls()).toEqual([]);
  });
});

describe('at a terminal', () => {
  // @tg: verifies:: [[openspec:author-interview#Interview at a terminal#Whole interview]]
  it('asks, takes a suggestion on =, and uses the result after a yes', async () => {
    const b = await interview(ask('Who?'), ask('Why now?', { suggestion: 'Because of the outage.' }), ask('What else?'), { data: { promise: 'The reader can run a queue.', open: [] } });
    b.io.answers.push('=', 'Me.', '=', '/done', 'y');
    const r = await ok(b.yes('interview', 'book'));
    expect(r.out).toContain('Enter skips a question');
    expect(b.io.asked.some((q) => q.includes('only you can know'))).toBe(true);
    expect(b.read(noteOf('book'))).toContain('Because of the outage.');
    expect(b.read(noteOf('book'))).toContain('## 3. What else?\n\n(skipped)');
    expect(b.read('book.config.yaml')).toContain('promise: The reader can run a queue.');
  });

  // @tg: verifies:: [[openspec:author-interview#Interview at a terminal#Stopped halfway]]
  it('keeps everything on /stop and goes on later', async () => {
    const b = await interview(ask('Who?'), ask('Why now?'));
    const before = outside(b);
    b.io.answers.push('Me.', '/stop');
    expect((await ok(b.yes('interview', 'book'))).out).toContain('goes on');
    expect(outside(b)).toEqual(before);
    expect((await ok(b.run('interview', 'book'))).out).toContain('2. Why now?');
    expect(b.agent.calls()).toHaveLength(2);
  });
});

describe('after a new book', () => {
  const START = ['', '', '', '', '', '', '', 'yes'];
  async function made(answers: string[], replies: Reply[], claude: string | null = '2.1.0') {
    const agent = fakeAgent({ interview: replies });
    const io = fakeIo({ interactive: true, answers: [...START, ...answers], env: agent.env, programs: { claude } });
    const code = await main(['new', 'b', '--title', 'T', '--profile', 'me'], io);
    return { code, agent, io, b: book(join(io.cwd, 'b'), io) };
  }

  // @tg: verifies:: [[openspec:author-interview#Offer in a new book#Accepted]]
  it('interviews about the book and then the reader on a yes', async () => {
    const { code, b, io } = await made(['yes', 'Me.', 'y', 'People on call.', 'y'], [ask('Who?'), DONE, { data: { promise: 'The reader can run a queue.', open: [] } }, ask('Which reader?'), DONE, { data: READER }]);
    expect(code, io.lines.join('\n')).toBe(0);
    expect(b.read('book.config.yaml')).toContain('promise: The reader can run a queue.');
    expect(b.read('book.config.yaml')).toContain('audiences: [platform-engineers]');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:author-interview#Offer in a new book#Declined or not possible]]
  it('runs nothing on Enter and is not offered without an agent program', async () => {
    const no = await made([''], []);
    expect(no.code).toBe(0);
    expect(no.agent.calls()).toEqual([]);
    const none = await made([], [], null);
    expect(none.code).toBe(0);
    expect(none.io.asked.some((q) => q.startsWith('Be interviewed'))).toBe(false);
  });

  // @tg: verifies:: [[openspec:author-interview#Offer in a new book#Interview that fails]]
  it('leaves a whole book when the interview fails or stops', async () => {
    const failed = await made(['yes'], [{ crash: true }]);
    expect(failed.code).toBe(0);
    expect(failed.io.lines.join('\n')).toContain('the interview ended');
    expect((await failed.b.run('check')).code).toBe(0);
    const stopped = await made(['yes', '/stop'], [ask('Who?')]);
    expect(stopped.code).toBe(0);
    expect(stopped.agent.calls()).toHaveLength(1);
  });
});
