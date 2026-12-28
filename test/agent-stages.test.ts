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

const part = (heading: string, more: Record<string, unknown> = {}) => ({ heading, purpose: 'The reader sees why.', points: ['a retry needs a limit'], sources: [] as string[], ...more });
const outline = (...sections: object[]) => ({ data: { sections, questions: [] as string[] } });
const OUTLINE = `notes/outlines/${CH}-outline.md`;
const outlined = (id: string, ...rows: string[]) => `---\ntype: Outline\n---\n# Outline of ${id}\n\nplans:: [[manuscript/${id}]]\n\n${rows.join('\n\n')}\n`;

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
  // @tg: verifies:: [[openspec:agent-stages#Drafting help without invention#Words the styles ban]]
  it('tells the draft role which words the styles ban, as every review is told', async () => {
    const b = await agentBook({ replies: { draft: { data: { text: BODY, questions: [] } } } });
    b.write('styles/mine.md', '---\ntype: StyleGuide\nbanned: [zorgleblat, frobnicate]\n---\n# Mine\n\n- Short sentences.\n');
    b.write('styles/later.md', '---\ntype: StyleGuide\nallow: [frobnicate]\n---\n# Later\n\n- One idea in a sentence.\n');
    b.set({ styles: ['mine', 'later'] });
    await toStage(b, CH, 'draft');
    await ok(b.run('draft', CH));
    const { prompt } = b.agent.calls().at(-1)!;
    expect(prompt).toContain('Short sentences.');
    expect(prompt).toContain('Banned words: zorgleblat');
    expect(prompt).not.toContain('frobnicate');
  });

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
    const b = await agentBook({ replies: { outline: outline(part('One point')) } });
    expect((await ok(b.run('outline', CH))).out).toContain('no note or source was used');
    b.write('notes/idea.md', `An idea.\n\nabout:: [[manuscript/${CH}]]\n`);
    expect((await ok(b.run('outline', CH))).out).toContain('used notes/idea.md');
  });
});

describe('drafting help knows the book', () => {
  const PLAN = 'notes/outlines/book-plan.md';
  const row = (id: string, builds = '') => `### ${id}: ${id === CH ? 'Introduction' : id}\n\n- promise: The reader can use ${id}.\n- builds on: ${builds}\n- introduces: idea of ${id}\n`;

  // @tg: verifies:: [[openspec:agent-stages#Drafting help knows the book#Concept of an earlier chapter]]
  it('gives the plan and the outlines around the chapter, and no text of another', async () => {
    const b = await agentBook({ replies: { outline: outline(part('One')) } });
    b.write(PLAN, `---\ntype: Outline\n---\n# Plan\n\nplans:: [[manuscript/book]]\n\n${[row(CH), row('ch02'), row('ch03'), row('ch04', 'ch02'), row('ch05'), row('ch06')].join('\n')}`);
    await ok(b.yes('approve', '--plan'));
    await ok(b.run('plan', '--apply'));
    for (const id of ['ch02', 'ch03', 'ch05', 'ch06']) b.write(`notes/outlines/${id}-outline.md`, outlined(id, `## Told in ${id}`));
    writeBody(b, 'ch02', 'The secret sentence of chapter two.');
    const r = await ok(b.run('outline', 'ch04'));
    expect(r.out).not.toContain('no approved plan');
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('<file name="plan.md">');
    for (const id of ['ch02', 'ch03', 'ch05']) expect(prompt).toContain(`Told in ${id}`);
    expect(prompt).not.toContain('Told in ch06');
    expect(prompt).not.toContain('secret sentence');
  });

  // @tg: verifies:: [[openspec:agent-stages#Drafting help knows the book#Book without an approved plan]]
  it('gives the promises in order without an approved plan', async () => {
    const b = await agentBook({ replies: { outline: outline(part('One')) } });
    await ok(b.run('add', 'ch02', '--title', 'Second'));
    b.write(chapter('ch02'), setFront(b.read(chapter('ch02')), { promise: 'The reader can go on.' }));
    expect((await ok(b.run('outline', CH))).out).toContain('no approved plan was used');
    expect(b.agent.calls()[0]!.prompt).toMatch(/- 01-introduction: Introduction[^\n]*\n- ch02: Second \(chapter, idea\)\. Promise: The reader can go on\./);
  });
});

describe('content of an outline', () => {
  // @tg: verifies:: [[openspec:agent-stages#Content of an outline#Section without material]]
  it('asks the author where a section rests on nothing', async () => {
    const b = await agentBook({ replies: { outline: outline(part('Known', { sources: ['idea'] }), part('Unknown', { sources: ['promise.md'] })) } });
    b.write('notes/idea.md', `An idea for [[manuscript/${CH}]].\n`);
    expect((await ok(b.run('outline', CH))).out).toContain('question: No note or source covers "Unknown"');
    const [, known, unknown] = b.read(OUTLINE).split(/^## /m);
    expect(known).toContain('Rests on: `notes/idea.md`');
    expect(known).toContain('Purpose: The reader sees why.');
    expect(known).not.toContain('TODO');
    expect(unknown).toContain('TODO(author):');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:agent-stages#Content of an outline#Unknown note]]
  it('fails with a note the agent was not given', async () => {
    const b = await agentBook({ replies: { outline: outline(part('One', { sources: ['notes/dream.md'] })) } });
    const before = b.read(OUTLINE);
    const r = await b.run('outline', CH);
    expect(r.code).toBe(2);
    expect(r.out).toContain('notes/dream.md');
    expect(b.read(OUTLINE)).toBe(before);
  });
});

describe('an outline runs again', () => {
  const BESIDE = `notes/outlines/${CH}-outline.proposal.md`;

  // @tg: verifies:: [[openspec:agent-stages#Outline runs again#Second proposal]]
  it('beside the one the author edited', async () => {
    const b = await agentBook({ replies: { outline: [outline(part('First')), outline(part('Second'))] } });
    await ok(b.run('outline', CH));
    b.write(OUTLINE, b.read(OUTLINE).replace('## First', '## Mine'));
    const mine = b.read(OUTLINE);
    await ok(b.run('outline', CH));
    expect(b.read(OUTLINE)).toBe(mine);
    expect(b.read(BESIDE)).toContain('## Second');
    expect(b.read(BESIDE)).toContain(`plans:: [[manuscript/${CH}]]`);
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:agent-stages#Outline runs again#Revision on request]]
  it('with the present outline and the request', async () => {
    const b = await agentBook({ replies: { outline: outline(part('Failure')) } });
    b.write(OUTLINE, outlined(CH, '## Theory'));
    await ok(b.run('outline', CH, '--about', 'start with the failure, not the theory'));
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('## Theory');
    expect(prompt).toContain('The author asks: start with the failure, not the theory');
    expect(b.has(BESIDE)).toBe(true);
  });

  // @tg: verifies:: [[openspec:agent-stages#Outline runs again#Proposal taken]]
  it('and is taken, which ends the approval', async () => {
    const b = await agentBook({ replies: { outline: outline(part('Better')) } });
    await toStage(b, CH, 'outline');
    b.write(OUTLINE, outlined(CH, '## Old'));
    await ok(b.yes('approve', CH));
    await ok(b.run('outline', CH));
    await ok(b.run('outline', CH, '--take'));
    expect(b.read(OUTLINE)).toContain('## Better');
    expect(b.has(BESIDE)).toBe(false);
    const gate = await b.run('advance', CH);
    expect(gate.code).toBe(1);
    expect(gate.out).toContain('the outline changed after its approval');
  });
});

describe('draft of one section', () => {
  const sections = ['## Why', '## Backpressure', '## Limits'];
  async function half(rows = sections) {
    const b = await agentBook({ replies: { draft: { data: { text: '## Backpressure\n\nThe queue says stop.\n\n## Deeper\n\nAnd more.', questions: ['When?'] } } } });
    await toStage(b, CH, 'outline');
    b.write(OUTLINE, outlined(CH, ...rows));
    await toStage(b, CH, 'draft');
    writeBody(b, CH, 'An opening.\n\n## Why\n\nMy first words.\n\n## Limits\n\nMy third words.');
    return b;
  }

  // @tg: verifies:: [[openspec:agent-stages#Draft one section#Section between written ones]]
  it('stands between the written ones, which stay', async () => {
    const b = await half();
    const before = b.read(chapter(CH));
    await ok(b.run('draft', CH, '--section', 'backpressure'));
    const text = b.read(chapter(CH));
    expect(text.slice(text.indexOf('# Introduction'))).toBe(
      before.slice(before.indexOf('# Introduction')).replace('## Limits', '## Backpressure\n\nThe queue says stop.\n\n### Deeper\n\nAnd more.\n\nTODO(author): When?\n\n## Limits'),
    );
    expect(b.data(chapter(CH)).origin).toBe('ai-generated');
    expect(b.agent.calls()[0]!.prompt).toContain('My first words.');
  });

  it('fills a heading that has no text yet, also after a plain list', async () => {
    const b = await half(['- Why\n- Backpressure\n- Limits']);
    b.write(chapter(CH), b.read(chapter(CH)).replace('## Limits', '## Backpressure\n\n## Limits'));
    await ok(b.run('draft', CH, '--section', 'Backpressure'));
    expect(b.read(chapter(CH))).toMatch(/My first words\.\n\n## Backpressure\n\nThe queue says stop\.[\s\S]*\n\n## Limits\n\nMy third words\.\n$/);
    expect(b.read(chapter(CH)).match(/## Backpressure/g)).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:agent-stages#Draft one section#Section has text]]
  it('is refused where there is text', async () => {
    const b = await half();
    const before = b.read(chapter(CH));
    const r = await b.run('draft', CH, '--section', 'Why');
    expect(r.code).toBe(1);
    expect(r.out).toContain('already has text');
    expect(b.agent.calls()).toEqual([]);
    expect(b.read(chapter(CH))).toBe(before);
  });

  // @tg: verifies:: [[openspec:agent-stages#Draft one section#Heading not in the outline]]
  it('is refused outside the outline, with what is left to write', async () => {
    const b = await half();
    const r = await b.run('draft', CH, '--section', 'Something');
    expect(r.code).toBe(1);
    expect(r.out).toContain('Sections without text: Backpressure');
    expect(b.agent.calls()).toEqual([]);
  });
});
