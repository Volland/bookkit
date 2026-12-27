import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentBook, type Reply } from './agent.js';
import { chapter, hashes, newBook, ok, sh, toStage, type Book } from './helpers.js';

const CH = '01-introduction';
const FILE = 'proposal/book-proposal.md';
const BESIDE = 'proposal/book-proposal.proposal.md';
const PLAN = 'notes/outlines/book-plan.md';

const part = (heading: string, text = `Words on ${heading.toLowerCase()}.`, more: object = {}) => ({ heading, text, sources: [] as string[], questions: [] as string[], ...more });
const reply = (...sections: object[]): Reply => ({ data: { sections } });

/** A short form: two sections for the agent, two for the tool. */
const FORM = '# Questions\n\n## Pitch\n\n{{promise}}\n\nWhy this book?\n\n## Competing titles\n\nWhich books compare?\n\n## Contents\n\n{{contents}}\n\n## Summaries\n\n{{summaries}}\n';
const both = reply(part('Pitch', 'Queues fail at night.'), part('Competing titles', 'No other book covers this.'));

async function formBook(replies: Reply | Reply[] = both, form = FORM) {
  const b = await agentBook({ replies: { proposal: replies } });
  b.set({ promise: 'Run a queue without fear.' });
  b.write(chapter(CH), b.read(chapter(CH)).replace('promise: ""', 'promise: The reader can start.'));
  b.write('proposal/form.md', form);
  return b;
}
const state = (b: Book) => Object.fromEntries(Object.entries(hashes(b.dir)).filter(([f]) => !f.startsWith('.book/runs/')));
const headings = (text: string) => [...text.matchAll(/^## (.*)$/gm)].map((m) => m[1]);
const planText = (...ids: string[]) => `---\ntype: Outline\n---\n# Plan\n\nplans:: [[manuscript/book]]\n\n${ids.map((id) => `### ${id}: ${id === CH ? 'Introduction' : `About ${id}`}\n\n- promise: The reader can ${id === CH ? 'start' : `use ${id}`}.\n- introduces: ${id}\n`).join('\n')}`;

describe('the form', () => {
  // @tg: verifies:: [[openspec:book-proposal#Proposal after a form#General form]]
  it('is the general one when the book has none', async () => {
    const asked = ['The idea', 'The readers', 'The need', 'Competing titles', 'The author', 'Marketing', 'Schedule'];
    const b = await agentBook({ replies: { proposal: reply(...asked.map((h) => part(h))) } });
    expect((await ok(b.run('proposal'))).out).toContain('the general form of the tool');
    expect(headings(b.read(FILE))).toEqual(['The idea', 'The readers', 'The need', 'Competing titles', 'Contents', 'Chapter summaries', 'The author', 'Marketing', 'Schedule', 'State of the manuscript']);
    expect((await b.run('check')).out).not.toContain('proposal/');
  });

  // @tg: verifies:: [[openspec:book-proposal#Proposal after a form#Form of a publisher]]
  it('gives the headings and their order', async () => {
    const b = await formBook();
    expect((await ok(b.run('proposal'))).out).toContain('after proposal/form.md');
    expect(headings(b.read(FILE))).toEqual(['Pitch', 'Competing titles', 'Contents', 'Summaries']);
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('Which books compare?');
    expect(prompt).toContain('Already in this section, so do not say it again:\n\n> Run a queue without fear.');
  });

  // @tg: verifies:: [[openspec:book-proposal#Proposal after a form#Form without headings]]
  it('needs headings', async () => {
    const b = await formBook(both, 'Why this book?\n');
    const r = await b.run('proposal');
    expect(r.code).toBe(2);
    expect(r.out).toContain('one heading for each section');
    expect(b.agent.calls()).toEqual([]);
  });

  it('comes from the config folder by name and is remembered', async () => {
    const b = await agentBook({ replies: { proposal: reply(part('Only this')) } });
    const dir = join(b.io.env.BOOKKIT_CONFIG_DIR!, 'proposals');
    mkdirSync(dir);
    writeFileSync(join(dir, 'press.md'), '# Only this\n\nWhy?\n');
    expect((await b.run('proposal', '--form', 'other')).out).toContain('it has press');
    await ok(b.run('proposal', '--form', 'press'));
    expect(b.data(FILE).form).toBe('press');
    expect((await ok(b.run('proposal', '--check'))).out).toBe('ok');
  });
});

describe('facts of the tool', () => {
  // @tg: verifies:: [[openspec:book-proposal#Facts filled by the tool#Contents from the plan]]
  it('take the contents from the approved plan', async () => {
    const b = await formBook();
    b.write(PLAN, planText(CH, 'ch02', 'ch03'));
    await ok(b.yes('approve', '--plan'));
    await ok(b.run('proposal'));
    expect(b.read(FILE)).toContain('- Introduction\n- About ch02\n- About ch03');
    expect(b.read(FILE)).toContain('### About ch03\n\nThe reader can use ch03.');
  });

  // @tg: verifies:: [[openspec:book-proposal#Facts filled by the tool#State of the manuscript]]
  it('show the stages and the words', async () => {
    const b = await newBook();
    for (const id of ['ch02', 'ch03']) await ok(b.run('add', id));
    for (const id of [CH, 'ch02']) await toStage(b, id, 'beta');
    await toStage(b, 'ch03', 'draft');
    b.write('proposal/form.md', '## State\n\n{{state}}\n');
    // Nothing is asked, so no agent is needed.
    await ok(b.run('proposal'));
    const text = b.read(FILE);
    expect(text).toContain('- Introduction: beta, 25 words');
    expect(text).toContain('- ch02: beta, 25 words');
    expect(text).toContain('- ch03: draft, 1 word\n');
    expect(text).toContain('51 words in all.');
    expect(b.data(FILE).origin).toBeUndefined();
  });

  // @tg: verifies:: [[openspec:book-proposal#Facts filled by the tool#Empty bio]]
  it('ask for a bio the profile does not hold', async () => {
    const b = await newBook();
    writeFileSync(join(b.io.env.BOOKKIT_CONFIG_DIR!, 'profiles', 'me.md'), '---\nname: Test Author\nlinks: []\n---\n');
    b.write('proposal/form.md', '## The author\n\n{{bio}}\n');
    await ok(b.run('proposal'));
    expect(b.read(FILE)).toMatch(/## The author\n\nTODO\(author\): What should a publisher know about you\?[^\n]*\n$/);
  });

  it('refuse a placeholder nobody knows', async () => {
    const b = await formBook(both, '## Sales\n\n{{sales}}\n');
    const r = await b.run('proposal');
    expect(r.code).toBe(2);
    expect(r.out).toContain('unknown placeholder {{sales}}');
    expect(r.out).toContain('contents');
  });
});

describe('claims', () => {
  // @tg: verifies:: [[openspec:book-proposal#Claims need a source#No note on competing titles]]
  it('become a question where no note holds them', async () => {
    const question = 'Which two books would a reader compare?';
    const b = await formBook(reply(part('Pitch'), part('Competing titles', '', { questions: [question] })));
    expect((await ok(b.run('proposal'))).out).toContain(`question (Competing titles): ${question}`);
    expect(b.read(FILE)).toContain(`## Competing titles\n\nTODO(author): ${question}\n`);
    expect(b.agent.calls()[0]!.prompt).toContain('Never write a number, a title');
  });

  // @tg: verifies:: [[openspec:book-proposal#Claims need a source#Competing title in a note]]
  it('name the note they rest on', async () => {
    const b = await formBook(reply(part('Pitch'), part('Competing titles', 'Queues in Depth stops at theory.', { sources: ['notes/rival.md'] })));
    b.write('notes/rival.md', '# Rival\n\nFor [[manuscript/book]].\n\nQueues in Depth, 2024.\n');
    b.write('notes/other.md', '# Other\n\nUnlinked thought.\n');
    expect((await ok(b.run('proposal'))).out).toContain('Competing titles: used notes/rival.md');
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('Queues in Depth, 2024.');
    expect(prompt).not.toContain('Unlinked thought');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:book-proposal#Claims need a source#Source that was not given]]
  it('fail with a source that was not given', async () => {
    const b = await formBook(reply(part('Pitch', 'Text', { sources: ['notes/dream.md'] }), part('Competing titles')));
    const before = state(b);
    const r = await b.run('proposal');
    expect(r.code).toBe(2);
    expect(r.out).toContain('notes/dream.md');
    expect(state(b)).toEqual(before);
  });
});

describe('a second run', () => {
  // @tg: verifies:: [[openspec:book-proposal#Proposal runs again#Edited proposal]]
  it('leaves the words of the author', async () => {
    const b = await formBook([both, reply(part('Pitch', 'New pitch.'), part('Competing titles'))]);
    await ok(b.run('proposal'));
    b.write(FILE, b.read(FILE).replace('Queues fail at night.', 'I was paged for this.'));
    const mine = b.read(FILE);
    expect((await ok(b.run('proposal'))).out).toContain(BESIDE);
    expect(b.read(FILE)).toBe(mine);
    expect(b.read(BESIDE)).toContain('New pitch.');
  });

  // @tg: verifies:: [[openspec:book-proposal#Proposal runs again#One section after a new note]]
  it('changes one section alone', async () => {
    const b = await formBook([both, reply(part('Competing titles', 'Now with a rival.')), reply(part('Competing titles', 'Once more.'))]);
    await ok(b.run('proposal'));
    const before = b.read(FILE);
    await ok(b.run('proposal', '--section', 'competing titles'));
    expect(b.read(FILE)).toBe(before.replace('No other book covers this.', 'Now with a rival.'));
    expect(b.agent.calls()[1]!.prompt).toContain('Queues fail at night.');
    // The author's change of another section does not stand in the way; a change of this one does.
    b.write(FILE, b.read(FILE).replace('Queues fail at night.', 'Mine.').replace('Now with a rival.', 'My rival.'));
    await ok(b.run('proposal', '--section', 'Competing titles'));
    expect(b.read(FILE)).toContain('My rival.');
    expect(b.read(BESIDE)).toContain('Once more.');
    expect(b.read(BESIDE)).toContain('Mine.');
  });
});

describe('the check of a proposal', () => {
  // @tg: verifies:: [[openspec:book-proposal#Proposal check#Plan changed later]]
  it('names a chapter planned since', async () => {
    const b = await formBook();
    b.write(PLAN, planText(CH, 'ch02'));
    await ok(b.yes('approve', '--plan'));
    await ok(b.run('proposal'));
    expect((await ok(b.run('proposal', '--check'))).out).toBe('ok');
    b.write(PLAN, planText('ch03', CH));
    await ok(b.yes('approve', '--plan'));
    const r = await b.run('proposal', '--check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('"Contents" does not list ch03, "About ch03"');
    expect(r.out).toContain('lists "About ch02", which is no chapter');
  });

  // @tg: verifies:: [[openspec:book-proposal#Proposal check#Book without a proposal]]
  it('is not part of the check of the book', async () => {
    const b = await newBook();
    expect((await ok(b.run('check'))).out).not.toContain('proposal');
  });

  it('names a missing and an empty section', async () => {
    const b = await formBook();
    await ok(b.run('proposal'));
    b.write(FILE, b.read(FILE).replace(/## Competing titles[\s\S]*?(?=## Contents)/, '').replace(/Run a queue without fear\.\n\nQueues fail at night\./, ''));
    const r = await b.run('proposal', '--check');
    expect(r.out).toContain('the section "Competing titles" of the form is missing');
    expect(r.out).toContain('the section "Pitch" is empty');
  });
});

describe('files of a proposal', () => {
  // @tg: verifies:: [[openspec:book-proposal#Proposal files#Open question]]
  it('are not made while a question is open', async () => {
    const b = await formBook(reply(part('Pitch', '', { questions: ['Why you?'] }), part('Competing titles')));
    await ok(b.run('proposal'));
    const r = await b.run('proposal', '--build');
    expect(r.code).toBe(1);
    expect(r.out).toContain('"Pitch" has an open question: Why you?');
    expect(existsSync(join(b.dir, 'dist/proposal'))).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-proposal#Proposal files#Word file]]
  // @tg: verifies:: [[openspec:book-proposal#Origin of a proposal#Generated and edited]]
  it('hold every section, no graph line, and a word on their origin', async () => {
    const b = await formBook();
    await ok(b.run('proposal'));
    b.write(FILE, b.read(FILE).replace('Queues fail at night.', 'My own words, all new.\n\nabout:: [[manuscript/book]]\n\n%% ask Ann'));
    const r = await ok(b.run('proposal', '--build'));
    expect(r.out).toContain('generated by AI');
    expect(b.data(FILE).origin).toBe('ai-generated');
    const text = sh('pandoc', ['-t', 'plain', join(b.dir, 'dist/proposal/book-proposal.docx')]);
    for (const s of ['Pitch', 'Competing titles', 'Contents', 'Summaries', 'My own words, all new.']) expect(text).toContain(s);
    expect(text).not.toMatch(/::|ask Ann|origin/);
    expect(b.data(chapter(CH)).origin).toBeUndefined();
  });

  // @tg: verifies:: [[openspec:book-proposal#Sample chapters#Finished sample]]
  it('include a sample, which stays in its stage', async () => {
    const b = await formBook();
    await toStage(b, CH, 'beta');
    await ok(b.run('proposal'));
    const before = b.read(chapter(CH));
    expect((await ok(b.run('proposal', '--build', '--samples', CH))).out).toContain(`dist/proposal/${CH}.docx`);
    expect(b.has(`dist/proposal/${CH}.docx`)).toBe(true);
    expect(b.read(chapter(CH))).toBe(before);
  });

  // @tg: verifies:: [[openspec:book-proposal#Sample chapters#Chapter in draft]]
  it('are not made with a sample in draft', async () => {
    const b = await formBook();
    await toStage(b, CH, 'draft');
    await ok(b.run('proposal'));
    const r = await b.run('proposal', '--build', '--samples', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('is in draft; a sample has to be in alpha or later');
    expect(existsSync(join(b.dir, 'dist/proposal'))).toBe(false);
  });
});
