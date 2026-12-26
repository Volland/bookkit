import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { main } from '../dist/cli.js';
import { requireConfig } from '../dist/config.js';
import { groupsFor, questionsFor } from '../dist/setup/questions.js';
import { essay, manning, packt, press, withFlows } from './flows.js';
import { chapter, fakeIo, hashes, newBook, ok, toStage, writeBody, type Book, type Fake, type FakeOptions } from './helpers.js';

const CH = '01-introduction';
let stop = () => {};
afterEach(() => stop());
const flows = (more: Parameters<typeof withFlows>[0] = {}) => {
  stop();
  const undo = withFlows(more);
  stop = () => {
    undo();
    stop = () => {};
  };
};

async function wizard(answers: string[], args: string[] = [], o: FakeOptions = {}): Promise<{ io: Fake; code: number; dir: string }> {
  const io = fakeIo({ interactive: true, answers, ...o });
  const code = await main(['new', 'my-book', ...args], io);
  return { io, code, dir: join(io.cwd, 'my-book') };
}
async function talk(b: Book, answers: string[], ...argv: string[]) {
  b.io.answers = [...answers];
  b.io.asked.length = 0;
  return b.yes(...argv);
}
const output = (io: Fake) => io.lines.join('\n');
const events = (b: Book) => b.read('.book/history.jsonl').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);

describe('type and publisher in the wizard', () => {
  // @tg: verifies:: [[openspec:book-setup#Questions about type and publisher#Only one type to choose]]
  it('are not asked with one choice, and shown', async () => {
    const { io, code, dir } = await wizard(['My Book', 'me', '', '', '', '', '', '', 'yes']);
    expect(code, output(io)).toBe(0);
    expect(io.asked.join('\n')).not.toMatch(/Book type|Publisher/);
    expect(output(io)).toMatch(/Book type: technical\n +Publisher: self/);
    expect(requireConfig(dir)).toMatchObject({ type: 'technical', publisher: 'self' });
  });

  it('come first with more choices, and only publishers of the type are offered', async () => {
    flows();
    // type, title, profile, reader, styles, workflow, promise; one publisher takes essays
    const { io, code, dir } = await wizard(['essay', 'My Book', 'me', '', '', '', '', 'yes']);
    expect(code, output(io)).toBe(0);
    expect(io.asked[0]).toMatch(/^Book type \[technical, essay\]/);
    expect(io.asked.join('\n')).not.toMatch(/^Publisher|Shops|Early access/m);
    expect(output(io)).toContain('Publisher: press');
    expect(requireConfig(dir)).toMatchObject({ type: 'essay', publisher: 'press', workflow: { name: 'manual', reviews: { facts: 'person', closing: 'person' } } });
  });

  // @tg: verifies:: [[openspec:book-setup#Questions about type and publisher#Publisher changed in the summary]]
  it('change the questions when the publisher changes in the summary', async () => {
    flows();
    // technical, press, title, profile, reader, styles, workflow, promise; then the publisher, shops, early access
    const { io, code, dir } = await wizard(['technical', 'press', 'My Book', 'me', '', '', '', '', '2', 'self', 'leanpub', '', 'yes']);
    expect(code, output(io)).toBe(0);
    const [first, second] = output(io).split(/(?=\n  1\. Book type)/).slice(1);
    expect(first).not.toMatch(/\d\. Shops/);
    expect(second).toContain('Shops: leanpub');
    expect(requireConfig(dir)).toMatchObject({ publisher: 'self', shops: ['leanpub'] });

    const back = await wizard(['technical', 'self', 'My Book', 'me', '', '', '', '', '', '', '2', 'press', 'yes']);
    expect(back.code, output(back.io)).toBe(0);
    expect(output(back.io).split(/(?=\n  1\. Book type)/).at(-1)).not.toMatch(/\d\. Shops/);
  });

  it('are options, and an option of another publisher is refused', async () => {
    flows();
    const io = fakeIo();
    expect(await main(['new', 'a', '--type', 'essay', '--publisher', 'press', '--title', 'T', '--profile', 'me', '--yes'], io)).toBe(0);
    expect(await main(['new', 'b', '--publisher', 'press', '--shops', 'kdp', '--title', 'T', '--profile', 'me', '--yes'], io)).not.toBe(0);
    expect(output(io)).toContain('--shops: a technical book with the publisher press has no such question');
    expect(await main(['new', 'c', '--type', 'essay', '--publisher', 'self', '--title', 'T', '--profile', 'me', '--yes'], io)).not.toBe(0);
    expect(existsSync(join(io.cwd, 'b'))).toBe(false);
    expect(existsSync(join(io.cwd, 'c'))).toBe(false);
  });
});

describe('groups', () => {
  it('of a technical, self-published book are the ones it had', () => {
    expect(groupsFor({}).map((g) => g.name)).toEqual(['workflow', 'reviewers', 'models', 'layout', 'palette', 'cover', 'kdp', 'prices']);
    expect(questionsFor({}).map((q) => q.key)).toEqual([
      'type', 'publisher', 'title', 'profile', 'reader', 'styles', 'shops', 'early_access', 'workflow', 'cost_command', 'cost_month', 'promise',
      'technical_reviewer', 'beta_reviewer', 'editorial_reviewer', 'editor_format', 'technical_review', 'beta_review', 'editorial_review',
      'palette', 'cover_source', 'copy_model', 'editions', 'kdp_select', 'price_minimum', 'price_suggested', 'price_kindle', 'royalty', 'price_paperback', 'trim', 'interior', 'paper',
    ]);
  });

  // @tg: verifies:: [[openspec:book-setup#Groups follow the publisher#Group of another publisher]]
  it('of another publisher are refused', async () => {
    flows();
    const b = await newBook({ args: ['--publisher', 'press'] });
    const r = await b.yes('setup', 'layout');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('no group `layout`; groups: workflow, reviewers, models, palette');
  });

  it('are due at the milestone of the type', async () => {
    flows();
    const b = await newBook({ args: ['--type', 'essay', '--publisher', 'press'] });
    expect((await b.run('status')).out).not.toContain('book setup reviewers');
    b.write(chapter(CH), b.read(chapter(CH)).replace('stage: idea', 'stage: written'));
    expect((await b.run('status')).out).toContain('book setup reviewers');
  });
});

describe('late changes', () => {
  beforeEach(() => flows({ publishers: [packt, { ...manning, types: ['technical', 'essay'] }] }));

  // @tg: verifies:: [[openspec:book-setup#Late changes of type and publisher#Type changed too late]]
  it('refuse another type once a chapter is drafted', async () => {
    const b = await newBook({ args: ['--publisher', 'press'] });
    await toStage(b, CH, 'beta');
    const before = hashes(b.dir);
    const r = await talk(b, ['1', 'essay', 'yes'], 'setup');
    expect(r.code).toBe(1);
    expect(r.out).toContain(`${CH} is in beta`);
    expect(hashes(b.dir)).toEqual(before);
  });

  it('take another type before that, with its own reviews', async () => {
    const b = await newBook({ args: ['--publisher', 'press'] });
    await toStage(b, CH, 'draft');
    const r = await ok(talk(b, ['1', 'essay', 'yes'], 'setup'));
    expect(r.out).toContain('changed: type');
    expect(requireConfig(b.dir)).toMatchObject({ type: 'essay', workflow: { reviews: { facts: 'person', closing: 'person' } } });
    expect(b.read('book.config.yaml')).not.toMatch(/editorial:/);
    expect(b.data(chapter(CH)).stage).toBe('draft');
    expect((await b.run('check')).out).not.toMatch(/error/);
  });

  // @tg: verifies:: [[openspec:book-setup#Late changes of type and publisher#Publisher with another format]]
  it('refuse a publisher with another format', async () => {
    const b = await newBook();
    const before = hashes(b.dir);
    const r = await talk(b, ['2', 'manning', 'yes', ''], 'setup');
    expect(r.code).toBe(1);
    expect(r.out).toContain('one reads chapters in markua, the other in asciidoc');
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:book-setup#Late changes of type and publisher#Publisher edited by hand]]
  it('report a publisher edited by hand, also against an old record', async () => {
    const b = await newBook();
    b.write('.book/history.jsonl', b.read('.book/history.jsonl').replace('"type":"technical","publisher":"self",', ''));
    expect((await b.run('check')).code).toBe(0);
    b.write('book.config.yaml', b.read('book.config.yaml').replace('publisher: self', 'publisher: press'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('the publisher press differs from the recorded self; confirm it with `book setup`');
    await ok(talk(b, ['y', 'a contract'], 'setup'));
    expect((await b.run('check')).code).toBe(0);
    expect(events(b).at(-1)).toMatchObject({ action: 'publisher', publisher: 'press', reason: 'a contract' });
  });
});

describe('another publisher', () => {
  beforeEach(() => flows());

  // @tg: verifies:: [[openspec:book-setup#State after a change of publisher#Publisher with the same format]]
  it('keeps chapters, releases and shop settings, and comes back', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub'] });
    b.set({ 'gates.early_access_chapters': 1 });
    await toStage(b, CH, 'beta');
    await ok(b.run('advance', '--book'));
    b.write('.book/releases.jsonl', `${JSON.stringify({ shop: 'leanpub', edition: 1, date: '2026-05-01', chapters: [] })}\n`);
    const text = b.read(chapter(CH));
    const r = await ok(talk(b, ['2', 'press', 'yes', 'y', 'a press wants it'], 'setup'));
    expect(r.out).toContain('leanpub, edition 1, 2026-05-01');
    expect(r.out).toContain('New conditions:');
    expect(r.out).toContain('The book goes from early-access to concept');
    expect(b.data('manuscript/book.md').stage).toBe('concept');
    expect(b.read(chapter(CH))).toBe(text);
    expect(requireConfig(b.dir)).toMatchObject({ publisher: 'press', shops: ['leanpub'], early_access: true });
    expect(events(b).slice(-2)).toMatchObject([
      { action: 'workflow', from_value: { publisher: 'self' }, publisher: 'press' },
      { action: 'publisher', from: 'early-access', to: 'concept', from_value: 'self', publisher: 'press', reason: 'a press wants it' },
    ]);
    expect((await b.run('check')).out).not.toMatch(/error/);
    expect((await b.run('status')).out).not.toContain('Shops');

    await ok(talk(b, ['2', 'self', 'yes', 'y', 'it fell through'], 'setup'));
    expect(requireConfig(b.dir)).toMatchObject({ publisher: 'self', shops: ['leanpub'], early_access: true });
    expect((await b.run('status')).out).toContain('leanpub');
    expect(b.read('.book/releases.jsonl')).toContain('2026-05-01');
  });

  it('needs a reason', async () => {
    const b = await newBook();
    const before = hashes(b.dir);
    expect((await talk(b, ['2', 'press', 'yes', 'y', ''], 'setup')).out).toContain('needs a reason');
    expect(hashes(b.dir)).toEqual(before);
  });

  it('takes its own review keys along and finds them again', async () => {
    const more = { ...press, name: 'house', reviews: { ...press.reviews, development: { by: 'person' as const, authorMay: false } }, milestoneGates: { readable: [{ use: 'review', with: { kind: 'development' } }] } };
    flows({ publishers: [more] });
    const b = await newBook({ args: ['--publisher', 'house', '--development-reviewer', 'Ann'] });
    expect(requireConfig(b.dir).reviewers.development).toBe('Ann');
    await ok(talk(b, ['2', 'press', 'yes', 'y', 'one reason'], 'setup'));
    expect(b.read('book.config.yaml')).not.toContain('development');
    expect((await b.run('check')).out).not.toMatch(/error/);
    await ok(talk(b, ['2', 'house', 'yes', 'y', 'another'], 'setup'));
    expect(requireConfig(b.dir)).toMatchObject({ reviewers: { development: 'Ann' }, workflow: { reviews: { development: 'person' } } });
  });

  // @tg: verifies:: [[openspec:book-setup#Answers the flow does not allow#Agent the new publisher does not accept]]
  it('asks for the workflow again when it wants a person', async () => {
    const b = await newBook({ args: ['--workflow', 'assisted'] });
    writeBody(b, CH);
    const before = hashes(b.dir);
    const stopped = await talk(b, ['2', 'press', 'manual', 'no'], 'setup');
    expect(stopped.out).toContain('wants the editorial review from a person');
    expect(b.io.asked.filter((q) => q.startsWith('Workflow'))).toHaveLength(1);
    expect(hashes(b.dir)).toEqual(before);
    await ok(talk(b, ['2', 'press', 'assisted', 'yes', 'y', 'a press'], 'setup'));
    expect(requireConfig(b.dir).workflow).toEqual({ name: 'assisted', reviews: { technical: 'agent', beta: 'agent', editorial: 'person' } });
  });
});

it('the fixtures differ from a technical book in every name', () => expect(essay.stages).not.toContain('beta'));
