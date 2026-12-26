import { describe, expect, it } from 'vitest';
import { agentBook, edits, findings, found } from './agent.js';
import { chapter, hashes, ok, writeBody, toStage, BODY } from './helpers.js';
import { setFront } from '../dist/markdown.js';

const CH = '01-introduction';
const QUOTE = 'A queue keeps work until a worker is ready';

async function written(o: Parameters<typeof agentBook>[0] = {}) {
  const b = await agentBook(o);
  writeBody(b, CH);
  return b;
}

const reviewsIn = (dir: Record<string, string>) => Object.keys(dir).filter((f) => f.startsWith('reviews/') && f.endsWith('.md') && !f.startsWith('reviews/reviewers/'));

describe('one definition, two ways to run', () => {
  // @tg: verifies:: [[openspec:agent-stages#One definition, two ways to run#Same stage both ways]]
  it('runs the same command from the skill of the book and from the command line', async () => {
    const b = await written({ replies: { beta: findings(found(CH, QUOTE)) } });
    expect(b.read('.claude/skills/book-review/SKILL.md')).toContain('npx --no-install book review');
    expect(b.read('.claude/agents/book-beta.md')).toContain('You are a beta reader');
    await ok(b.run('review', CH, '--as', 'beta'));
    const [path] = reviewsIn(hashes(b.dir));
    expect(b.data(path!)).toMatchObject({ type: 'BookReview', role: 'beta', model: 'fake-model-1' });
    expect((await b.run('check')).code).toBe(0);
    expect(b.agent.calls()[0]!.args).toEqual(expect.arrayContaining(['-p', '--tools', '']));
  });

  // @tg: verifies:: [[openspec:agent-stages#One definition, two ways to run#No agent program]]
  it('says so and changes nothing without the agent program', async () => {
    const b = await written({ programs: { claude: null } });
    const before = hashes(b.dir);
    const r = await b.run('review', CH, '--as', 'technical');
    expect(r.code).toBe(2);
    expect(r.out).toContain('not installed');
    expect(hashes(b.dir)).toEqual(before);
  });
});

describe('limited rights', () => {
  // @tg: verifies:: [[openspec:agent-stages#Limited rights#Reviewer edits a chapter]]
  it('fails a run in which the reviewer changes a chapter', async () => {
    const b = await written({ replies: { technical: { ...findings(), edit: `${CH}.md` } } });
    const text = b.read(chapter(CH));
    const r = await b.run('review', CH, '--as', 'technical');
    expect(r.code).toBe(2);
    expect(r.out).toContain('changed a file it may only read');
    expect(b.read(chapter(CH))).toBe(text);
    expect(reviewsIn(hashes(b.dir))).toEqual([]);
  });
});

describe('run record', () => {
  // @tg: verifies:: [[openspec:agent-stages#Run record#Which model said this]]
  it('names role and model on the review and keeps the run', async () => {
    const b = await written({ replies: { technical: findings(found(CH, QUOTE, { kind: 'accuracy' })) } });
    await ok(b.run('review', CH, '--as', 'technical'));
    const [path] = reviewsIn(hashes(b.dir));
    const data = b.data(path!);
    expect(data).toMatchObject({ role: 'technical', model: 'fake-model-1' });
    const run = JSON.parse(b.read(`.book/runs/${String(data.run)}.json`));
    expect(run).toMatchObject({ role: 'technical', model: 'fake-model-1', cost_usd: 0.1, status: 'done' });
    expect(run.instructions).toBeTruthy();
    expect(run.chapters[0].fingerprint).toMatch(/^v1:/);
  });
});

describe('interrupted runs', () => {
  // @tg: verifies:: [[openspec:agent-stages#Interrupted runs#Stopped halfway]]
  it('leaves no partial review and can be repeated', async () => {
    const b = await written({ replies: { technical: [{ crash: true }, findings()] } });
    const r = await b.run('review', CH, '--as', 'technical');
    expect(r.code).toBe(2);
    expect(reviewsIn(hashes(b.dir))).toEqual([]);
    expect(b.has('.book/lock')).toBe(false);
    await ok(b.run('review', CH, '--as', 'technical'));
    expect(reviewsIn(hashes(b.dir))).toHaveLength(1);
  });
});

describe('drafting help without invention', () => {
  // @tg: verifies:: [[openspec:agent-stages#Drafting help without invention#Missing experience]]
  it('writes a marked question where the notes hold no story', async () => {
    const question = 'When did a queue of yours first overflow?';
    const b = await agentBook({ replies: { draft: { data: { text: 'A queue keeps work until a worker is ready.', questions: [question] } } } });
    await toStage(b, CH, 'draft');
    const r = await ok(b.run('draft', CH));
    expect(r.out).toContain(question);
    expect(b.read(chapter(CH))).toContain(`TODO(author): ${question}`);
    expect(b.agent.calls()[0]!.prompt).toContain('never invent an experience');
    const gate = await b.run('advance', CH);
    expect(gate.code).toBe(1);
    expect(gate.out).toContain('TODO markers');
  });
});

describe('origin of text', () => {
  const origin = (b: { data(p: string): Record<string, unknown> }) => b.data(chapter(CH)).origin;

  // @tg: verifies:: [[openspec:agent-stages#Origin of text#Draft edited heavily]]
  it('stays AI-generated after the author rewrites a draft', async () => {
    const b = await agentBook({ replies: { draft: { data: { text: BODY, questions: [] } }, rewriter: edits({ old: 'ready', new: 'free' }) } });
    await toStage(b, CH, 'draft');
    await ok(b.run('draft', CH));
    expect(origin(b)).toBe('ai-generated');
    writeBody(b, CH, 'Words of my own, every one of them new.\n\nAnd a second paragraph that I wrote.');
    b.agent.set({ copy: findings(found(CH, 'Words of my own', { kind: 'typo' })), rewriter: edits({ old: 'Words of my own', new: 'Words of mine' }) });
    await ok(b.run('review', CH, '--as', 'copy'));
    await ok(b.run('apply', CH));
    expect(origin(b)).toBe('ai-generated');
  });

  // @tg: verifies:: [[openspec:agent-stages#Origin of text#Own text, edited with AI]]
  it('records own text with accepted agent changes as edited with AI', async () => {
    const b = await written({ replies: { wording: findings(found(CH, QUOTE, { kind: 'wording' })), rewriter: edits({ old: QUOTE, new: 'A queue holds work until a worker is free' }) } });
    await ok(b.run('review', CH, '--as', 'wording'));
    await ok(b.run('apply', CH, '--auto', 'wording'));
    expect(origin(b)).toBe('ai-assisted');
  });

  // @tg: verifies:: [[openspec:agent-stages#Origin of text#Pasted text]]
  it('takes the word of the author, at a terminal only', async () => {
    const b = await written();
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { origin: 'author' }));
    const script = await b.run('origin', CH, '--set', 'ai-generated', '--reason', 'drafted in a chat program');
    expect(script.code).toBe(3);
    expect(origin(b)).toBe('author');
    await ok(b.yes('origin', CH, '--set', 'ai-generated', '--reason', 'drafted in a chat program'));
    expect(origin(b)).toBe('ai-generated');
    expect(b.read('.book/history.jsonl')).toContain('drafted in a chat program');
  });
});


describe('notes of a stage', () => {
  it('says which notes it used, or that none is linked', async () => {
    const b = await agentBook({ replies: { outline: { data: { outline: '- one point', questions: [] } } } });
    expect((await ok(b.run('outline', CH))).out).toContain('no note or source was used');
    b.write('notes/idea.md', `An idea.\n\nabout:: [[manuscript/${CH}]]\n`);
    expect((await ok(b.run('outline', CH))).out).toContain('used notes/idea.md');
  });
});
