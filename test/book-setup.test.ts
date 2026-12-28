import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { CAPABILITIES, offeredWorkflows, WORKFLOWS } from '../dist/setup/questions.js';
import { flowOf, self } from '../dist/flows/index.js';
import { main } from '../dist/cli.js';
import { requireConfig } from '../dist/config.js';
import { findAudience, listProfiles, loadProfile } from '../dist/profiles.js';
import { setFront } from '../dist/markdown.js';
import { book, chapter, fakeIo, hashes, newBook, ok, temp, toStage, writeBody, type Book, type Fake, type FakeOptions } from './helpers.js';
import { existsSync, readdirSync } from 'node:fs';

const CH = '01-introduction';
// title, profile, reader, styles, shops, early access, workflow, promise
const START = ['My Book', 'me', '', '', '', '', '', 'You can use a queue.'];

async function wizard(answers: string[], o: FakeOptions & { args?: string[] } = {}): Promise<{ io: Fake; code: number; dir: string; b: Book }> {
  const io = fakeIo({ interactive: true, answers, ...o });
  const code = await main(['new', 'my-book', ...(o.args ?? [])], io);
  const dir = join(io.cwd, 'my-book');
  return { io, code, dir, b: book(dir, io) };
}

/** Run a command in an existing book at a terminal with these answers. */
async function talk(b: Book, answers: string[], ...argv: string[]) {
  b.io.answers = [...answers];
  b.io.asked.length = 0;
  return b.yes(...argv);
}

const output = (io: Fake) => io.lines.join('\n');

describe('the wizard', () => {
  // @tg: verifies:: [[openspec:book-setup#Setup wizard#Answers become the config]]
  it('writes every answer into the config of a book that passes the check', async () => {
    const { b, code, dir } = await wizard([...START, 'yes']);
    expect(code).toBe(0);
    const c = requireConfig(dir);
    expect(c).toMatchObject({ title: 'My Book', author: 'me', audiences: ['software-engineers'], styles: ['technical'], shops: ['leanpub', 'kdp'], early_access: true, promise: 'You can use a queue.' });
    expect(c.workflow.name).toBe('manual');
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:book-setup#Setup wizard#Stopped before the end]]
  it('creates nothing when it is stopped', async () => {
    const stopped = await wizard([...START, 'no']);
    expect(stopped.code).toBe(1);
    expect(existsSync(stopped.dir)).toBe(false);
    const broken = await wizard(['My Book', 'me']);
    expect(broken.code).not.toBe(0);
    expect(readdirSync(broken.io.cwd)).toEqual([]);
  });

  // @tg: verifies:: [[openspec:book-setup#Setup wizard#Answer given as an option]]
  it('does not ask for a title given as an option', async () => {
    const { io, code } = await wizard([...START.slice(1), 'yes'], { args: ['--title', 'My Book'] });
    expect(code).toBe(0);
    expect(io.asked.join('\n')).not.toContain('Title of the book');
    expect(output(io)).toContain('Title of the book: My Book');
  });

  // @tg: verifies:: [[openspec:book-setup#Setup wizard#Promise left empty]]
  it('shows an empty promise as open', async () => {
    const { io, code } = await wizard([...START.slice(0, 7), '', 'yes']);
    expect(code).toBe(0);
    expect(output(io)).toMatch(/Promise of the book \(optional\): open/);
  });
});

describe('the summary', () => {
  // @tg: verifies:: [[openspec:book-setup#Summary that can be changed#One answer corrected]]
  it('asks only the corrected question again', async () => {
    const { io, code } = await wizard([...START, '7', 'manual', 'yes']);
    expect(code).toBe(0);
    const after = io.asked.slice(io.asked.findIndex((q) => q.startsWith('A number')) + 1).filter((q) => !q.startsWith('Be interviewed'));
    expect(after).toHaveLength(2);
    expect(after[0]).toMatch(/^Workflow/);
  });

  // @tg: verifies:: [[openspec:book-setup#Summary that can be changed#Going deeper]]
  it('opens a group from the summary', async () => {
    const { dir, code } = await wizard([...START, 'layout', '', '', 'cream', 'yes']);
    expect(code).toBe(0);
    expect(requireConfig(dir).layout.paper).toBe('cream');
    expect(requireConfig(dir).answered).toContain('layout');
  });

  // @tg: verifies:: [[openspec:book-setup#Summary that can be changed#Answers that no longer fit]]
  it('asks for early access again when Leanpub is removed', async () => {
    const { io, dir, code } = await wizard([...START, '5', 'kdp', 'no', 'yes']);
    expect(code).toBe(0);
    expect(output(io)).toContain('Early access needs Leanpub');
    expect(requireConfig(dir)).toMatchObject({ shops: ['kdp'], early_access: false });
  });

  // @tg: verifies:: [[openspec:book-setup#Questions asked when they matter#Everything at the start]]
  it('asks every group with --full', async () => {
    const { io, dir, code } = await wizard([...START, 'Tess', 'Bea', 'Ed', ...Array<string>(12).fill(''), 'yes'], { args: ['--full'] });
    expect(code).toBe(0);
    expect(requireConfig(dir).answered).toEqual(expect.arrayContaining(['layout', 'reviewers']));
    expect(output(io)).not.toContain('asked later');
    expect(requireConfig(dir).reviewers).toMatchObject({ technical: 'Tess', beta: 'Bea', editorial: 'Ed' });
  });
});

describe('open questions', () => {
  // @tg: verifies:: [[openspec:book-setup#Reminder of open questions#Group becomes due]]
  it('names the reviewers group when a chapter reaches alpha', async () => {
    const b = await newBook();
    await toStage(b, CH, 'alpha');
    const r = await ok(b.run('status'));
    expect(r.out).toContain('Open questions, reviewers');
    expect(r.out).toContain('book setup reviewers');
  });

  // @tg: verifies:: [[openspec:book-setup#Reminder of open questions#Not due yet]]
  it('does not ask before alpha', async () => {
    const b = await newBook();
    await toStage(b, CH, 'draft');
    expect((await ok(b.run('status'))).out).not.toContain('book setup reviewers');
  });

  // @tg: verifies:: [[openspec:book-setup#Reminder of open questions#Build goes on]]
  it('builds with the default layout and asks nothing', async () => {
    const b = await newBook();
    b.io.asked.length = 0;
    await ok(b.run('build', 'print'));
    expect(b.io.asked).toEqual([]);
    expect((await ok(b.run('status'))).out).toContain('book setup layout');
  });
});

describe('profile and reader', () => {
  // @tg: verifies:: [[openspec:book-setup#Profile and reader made on the way#First book on a computer]]
  it('makes the profile after confirmation', async () => {
    const home = temp();
    const { io, dir, code } = await wizard(['My Book', 'Ada Lovelace', 'Writes programs.', 'https://example.org', '', '', '', '', '', '', 'yes'], { env: { BOOKKIT_CONFIG_DIR: home } });
    expect(code).toBe(0);
    expect(io.asked.join('\n')).toContain('Your name');
    expect(listProfiles(io)).toEqual(['ada-lovelace']);
    expect(loadProfile(io, requireConfig(dir).author).name).toBe('Ada Lovelace');

    const none = temp();
    await wizard(['My Book', 'Ada Lovelace', '', '', '', '', '', '', '', '', 'no'], { env: { BOOKKIT_CONFIG_DIR: none } });
    expect(readdirSync(none)).toEqual([]);
  });

  // @tg: verifies:: [[openspec:book-setup#Profile and reader made on the way#Own reader]]
  it('makes an audience note for a new reader', async () => {
    const { dir, code, b, io } = await wizard(['My Book', 'me', 'new', 'Data analysts', 'SQL', 'reports', 'faster queries', '', '', '', '', '', 'yes']);
    expect(code, output(io)).toBe(0);
    expect(requireConfig(dir).audiences[0]).toBe('data-analysts');
    expect(findAudience(dir, 'data-analysts')).toContain(dir);
    expect(b.read('audiences/data-analysts.md')).toContain('faster queries');
    expect(b.read('audiences/data-analysts.md')).toContain('priority: primary');
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('without questions', () => {
  const run = async (args: string[], o: FakeOptions = {}) => {
    const io = fakeIo(o);
    const code = await main(['new', 'my-book', ...args], io);
    return { io, code, dir: join(io.cwd, 'my-book') };
  };

  // @tg: verifies:: [[openspec:book-setup#Setup without questions#Script creates a book]]
  it('creates a book without a question', async () => {
    const { io, code, dir } = await run(['--title', 'My Book', '--profile', 'me', '--workflow', 'manual']);
    expect(code).toBe(0);
    expect(io.asked).toEqual([]);
    expect(requireConfig(dir).title).toBe('My Book');
  });

  // @tg: verifies:: [[openspec:book-setup#Setup without questions#Title or profile missing]]
  it('names each missing option', async () => {
    const { io, code, dir } = await run(['--yes']);
    expect(code).not.toBe(0);
    expect(output(io)).toContain('--title and --profile');
    expect(existsSync(dir)).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-setup#Setup without questions#Sample reader]]
  it('warns about the sample audience and exits 0', async () => {
    const b = await newBook();
    expect(requireConfig(b.dir).audiences).toEqual(['software-engineers']);
    const r = await b.run('check');
    expect(r.code).toBe(0);
    expect(r.out).toContain('sample');
  });

  // @tg: verifies:: [[openspec:book-setup#Setup without questions#Unknown workflow]]
  it('lists the workflows for an unknown one', async () => {
    const { io, code, dir } = await run(['--title', 'My Book', '--profile', 'me', '--workflow', 'fast', '--yes']);
    expect(code).not.toBe(0);
    expect(output(io)).toContain('manual');
    expect(existsSync(dir)).toBe(false);
  });
});

/** A workflow that exists only while a test runs. */
async function withWorkflow(name: string, needs: string[], body: () => Promise<void>): Promise<void> {
  WORKFLOWS[name] = { description: 'test', agents: 'all but the outside editor', programs: [], needs };
  self.workflows.offered.push(name);
  try {
    await body();
  } finally {
    delete WORKFLOWS[name];
    self.workflows.offered.pop();
  }
}

describe('workflows', () => {
  // @tg: verifies:: [[openspec:book-setup#Workflow choice#Workflow of a later release]]
  it('offers no workflow the version cannot run', async () => {
    const had = [...CAPABILITIES];
    CAPABILITIES.clear();
    try {
      expect(offeredWorkflows(flowOf({}))).toEqual(['manual']);
      await withWorkflow('agent-test', ['agent-stages'], async () => {
        expect(offeredWorkflows(flowOf({}))).not.toContain('agent-test');
        const { io } = await wizard([...START, 'yes']);
        expect(io.asked.find((q) => q.startsWith('Workflow'))).not.toContain('agent-test');
      });
    } finally {
      had.forEach((c) => CAPABILITIES.add(c));
    }
  });

  // @tg: verifies:: [[openspec:book-setup#Workflow choice#Gates stay]]
  it('keeps the beta review in every workflow', async () => {
    for (const workflow of offeredWorkflows(flowOf({}))) {
      const b = await newBook({ args: ['--workflow', workflow] });
      await toStage(b, CH, 'beta');
      const r = await b.run('advance', CH);
      expect(r.code).toBe(1);
      expect(r.out).toContain('no beta review');
    }
  });
});

describe('shops and early access', () => {
  // @tg: verifies:: [[openspec:book-setup#Shops and early access#Early access without Leanpub]]
  it('fails the check and names both settings', async () => {
    const b = await newBook();
    b.set({ shops: ['kdp'] });
    const r = await b.run('check');
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/early.access/i);
    expect(r.out).toMatch(/leanpub/i);
  });

  // @tg: verifies:: [[openspec:book-setup#Shops and early access#Shop not chosen]]
  it('refuses a release for another shop', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub'] });
    const r = await b.run('release', 'kdp');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book setup');
    expect((await b.run('status')).out).not.toContain('kdp:');
  });

  // @tg: verifies:: [[openspec:book-setup#Shops and early access#Shop with a release]]
  it('keeps a shop that has a release', async () => {
    const b = await newBook({ args: ['--early-access', 'no'] });
    b.write('.book/releases.jsonl', `${JSON.stringify({ shop: 'leanpub', edition: 1, date: '2026-05-01', chapters: [] })}\n`);
    const before = hashes(b.dir);
    const r = await talk(b, ['5', 'kdp', 'yes'], 'setup');
    expect(r.code).toBe(1);
    expect(r.out).toContain('2026-05-01');
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:book-setup#Shops and early access#Early access in use]]
  it('keeps early access while the book is in that stage', async () => {
    const b = await newBook();
    b.set({ 'gates.early_access_chapters': 1 });
    await toStage(b, CH, 'beta');
    await ok(b.run('advance', '--book'));
    const r = await talk(b, ['6', 'no', 'yes'], 'setup');
    expect(r.code).toBe(1);
    expect(r.out).toContain('early-access stage');
    expect(requireConfig(b.dir).early_access).toBe(true);
  });
});

describe('changing the setup', () => {
  // @tg: verifies:: [[openspec:book-setup#Change the setup later#Nothing changed]]
  it('changes no file when every answer is kept', async () => {
    const b = await newBook();
    const before = hashes(b.dir);
    await ok(talk(b, ['yes'], 'setup'));
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:book-setup#Change the setup later#Comments kept]]
  it('changes only the shops and keeps comments', async () => {
    const b = await newBook({ args: ['--early-access', 'no'] });
    b.write('book.config.yaml', `# mine\n${b.read('book.config.yaml')}`);
    const before = b.read('book.config.yaml');
    const comments = (s: string) => s.split('\n').filter((l) => l.trim().startsWith('#'));
    await ok(talk(b, ['5', 'leanpub', 'yes'], 'setup'));
    const after = b.read('book.config.yaml');
    expect(comments(after)).toEqual(comments(before));
    expect(requireConfig(b.dir).shops).toEqual(['leanpub']);
    expect(after.replace(/shops:.*/, '')).toBe(before.replace(/shops:.*/, ''));
  });

  // @tg: verifies:: [[openspec:book-setup#Recorded workflow changes#Edited by hand]]
  it('reports a workflow edited by hand until it is confirmed', async () => {
    await withWorkflow('other', [], async () => {
      const b = await newBook();
      b.set({ 'workflow.name': 'other', 'workflow.reviews.technical': 'agent' });
      const r = await b.run('check');
      expect(r.code).toBe(1);
      expect(r.out).toContain('book setup');
      expect((await b.run('setup')).code).toBe(3);
      await ok(talk(b, [], 'setup'));
      expect((await b.run('check')).code).toBe(0);
    });
  });

  // @tg: verifies:: [[openspec:book-setup#Recorded workflow changes#Changed halfway]]
  it('keeps the stage of a chapter and records the change', async () => {
    await withWorkflow('other', [], async () => {
      const b = await newBook();
      await toStage(b, CH, 'beta');
      const r = await ok(talk(b, ['7', 'other', 'yes'], 'setup'));
      expect(b.data(chapter(CH)).stage).toBe('beta');
      expect(r.out).toContain('changed: workflow.name');
      expect(b.read('.book/history.jsonl')).toContain('"other"');
      expect(requireConfig(b.dir).workflow.reviews.technical).toBe('agent');
    });
  });
});

describe('programs and new questions', () => {
  // @tg: verifies:: [[openspec:book-setup#Programs named at setup#Validator missing]]
  it('lists the validator, creates the book and warns', async () => {
    const { io, code, b } = await wizard([...START, 'yes']);
    expect(code).toBe(0);
    expect(output(io)).toMatch(/epubcheck: .*production.*needed.*not installed \(brew install epubcheck\)/);
    const r = await b.run('check');
    expect(r.code).toBe(0);
    expect(r.out).toContain('epubcheck');
    expect((await ok(b.run('setup', '--programs'))).out).toContain('typst:');
  });

  // @tg: verifies:: [[openspec:book-setup#Programs named at setup#No Kindle edition]]
  it('needs the EPUB validator only for a Kindle edition', async () => {
    const b = await newBook({ args: ['--early-access', 'no', '--shops', 'kdp'] });
    b.set({ 'kdp.editions': ['paperback'] });
    expect((await b.run('check')).out).not.toContain('epubcheck');
    expect((await ok(b.run('setup', '--programs'))).out).toMatch(/epubcheck: .*; not needed/);
    b.set({ 'kdp.editions': ['kindle'] });
    expect((await b.run('check')).out).toContain('epubcheck');
  });

  // @tg: verifies:: [[openspec:book-setup#New questions reach existing books#Upgrade of an older book]]
  it('names new questions at the upgrade and keeps the workflow', async () => {
    const b = await newBook();
    b.set({ setup_version: '0.0.1' });
    b.write('package.json', b.read('package.json').replace(/"@bookkit\/cli": "[^"]+"/, '"@bookkit/cli": "0.0.1"'));
    const r = await ok(b.yes('upgrade'));
    expect(r.out).toContain('new setup questions');
    expect(r.out).toContain('book setup --new');
    expect(requireConfig(b.dir).workflow.name).toBe('manual');
    writeBody(b, CH);
    b.write(chapter(CH), setFront(b.read(chapter(CH)), {}));
  });
});

describe('figure and cover choices', () => {
  // @tg: verifies:: [[openspec:book-setup#Figure and cover choices#Cover question comes late]]
  it('asks about the cover once the book is complete, not before', async () => {
    const b = await newBook({ args: ['--early-access', 'no'] });
    await toStage(b, CH, 'final');
    expect((await b.run('status')).out).not.toContain('book setup cover');
    await ok(b.yes('advance', '--book'));
    expect((await b.run('status')).out).toContain('book setup cover');
  });

  // @tg: verifies:: [[openspec:book-setup#Figure and cover choices#Service without a key]]
  it('names the variable to set and writes prompts until it is set', async () => {
    const b = await newBook({ env: { GEMINI_API_KEY: '' } });
    const r = await ok(talk(b, ['gemini', 'yes'], 'setup', 'cover'));
    expect(requireConfig(b.dir).cover.source).toBe('gemini');
    expect(r.out).toContain('GEMINI_API_KEY is not set');
    expect(b.io.asked.join('\n')).not.toMatch(/API key/i);
    b.write('cover/concepts/one.md', '---\ntype: CoverConcept\nprompt: A calm picture\n---\n# One\n');
    const art = await ok(b.run('cover', 'art', 'one'));
    expect(art.out).toContain('Nothing was sent');
    expect(b.read('cover/art/one/prompt.txt')).toContain('A calm picture');
  });
});

describe('shop choices', () => {
  // @tg: verifies:: [[openspec:book-setup#Shop choices#Select and Leanpub in the wizard]]
  it('explains the exclusivity and asks for one of the two', async () => {
    const b = await newBook();
    const r = await ok(talk(b, ['kindle', 'yes', 'leanpub', 'yes'], 'setup', 'kdp'));
    expect(r.out).toContain('digital exclusivity');
    expect(b.io.asked.join('\n')).toContain('Keep KDP Select or Leanpub?');
    expect(requireConfig(b.dir).kdp).toEqual({ editions: ['kindle'], select: false });
    expect(requireConfig(b.dir).shops).toContain('leanpub');
    await ok(talk(b, ['kindle', 'yes', 'select', 'yes'], 'setup', 'kdp'));
    expect(requireConfig(b.dir).shops).toEqual(['kdp']);
    expect(requireConfig(b.dir).kdp.select).toBe(true);
    expect(requireConfig(b.dir).early_access).toBe(false);
  });

  it('refuses both without questions', async () => {
    const io = fakeIo();
    const code = await main(['new', 'book', '--title', 'T', '--profile', 'me', '--yes', '--kdp-select', 'yes'], io);
    expect(code).not.toBe(0);
    expect(output(io)).toContain('digital exclusivity');
  });

  // @tg: verifies:: [[openspec:book-setup#Shop choices#Leanpub only]]
  it('asks no KDP question for a Leanpub book', async () => {
    const { io, code, dir, b } = await wizard(['My Book', 'me', '', '', 'leanpub', 'no', '', 'A promise.', 'Tess', 'Bea', 'Ed', ...Array<string>(7).fill(''), 'yes'], { args: ['--full'] });
    expect(code).toBe(0);
    expect(io.asked.join('\n')).not.toMatch(/KDP|Kindle|Paperback/);
    expect(requireConfig(dir).shops).toEqual(['leanpub']);
    b.set({ 'gates.min_words': 5 });
    await toStage(b, CH, 'final');
    await ok(b.yes('advance', '--book'));
    expect((await b.run('status')).out).not.toContain('book setup kdp');
  });
});
