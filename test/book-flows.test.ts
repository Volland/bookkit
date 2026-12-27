import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { chapterStages, EDITOR, flowOf, PUBLISHERS, self, technical, TYPES, type BookType, type Publisher } from '../dist/flows/index.js';
import { bookStages } from '../dist/flows/index.js';
import { pairProblems, publisherProblems, typeProblems } from '../dist/flows/rules.js';
import { parseConfig } from '../dist/config.js';
import { CONDITIONS } from '../dist/gates.js';
import { sceneFile } from '../dist/diagrams/excalidraw.js';
import { PKG_ROOT } from '../dist/io.js';
import { setFront } from '../dist/markdown.js';
import { cypher } from '../dist/tg.js';
import { REVIEWS } from '../dist/review/register.js';
import { nextSteps } from '../dist/next.js';
import { agentBook, findings, found } from './agent.js';
import { essay, known, manning, nonfiction, packt, press, withFlows } from './flows.js';
import { chapter, finding, hashes, newBook, ok, review, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';

/** Set a stage as if the file had come there. */
function put(b: Book, stage: string, target = chapter(CH)): void {
  b.write(target, setFront(b.read(target), { stage }));
  b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: target.endsWith('book.md') ? 'book' : target, to: stage })}\n`);
}
const steps = (b: Book) => nextSteps(b.dir, b.io);
const essayBook = (o: Parameters<typeof newBook>[0] = {}) => newBook({ ...o, args: ['--type', 'essay', '--publisher', 'press', ...(o.args ?? [])] });
const pressBook = (o: Parameters<typeof agentBook>[0] = {}) => agentBook({ ...o, args: ['--publisher', 'press', ...(o.args ?? [])] });

const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).reverse().forEach((f) => f()));
/** A change of a definition for one test. */
function change<T extends object, K extends keyof T>(o: T, key: K, value: T[K]): void {
  const was = o[key];
  o[key] = value;
  undo.push(() => void (o[key] = was));
}

describe('definitions', () => {
  it('keep the rules of every flow, the shipped ones and the drafts', () => {
    const types = [...Object.values(TYPES), nonfiction, essay];
    const publishers = [...Object.values(PUBLISHERS), manning, packt, press];
    expect(types.flatMap((t) => typeProblems(t, known()))).toEqual([]);
    expect(publishers.flatMap((p) => publisherProblems(p, types, known()))).toEqual([]);
    const pairs = publishers.flatMap((publisher) => types.filter((t) => publisher.types.includes(t.name)).map((type) => ({ type, publisher })));
    expect(pairs.flatMap(pairProblems)).toEqual([]);
  });

  const typed = (more: Partial<BookType>) => typeProblems({ ...technical, name: 'weak', ...more }, known()).join('\n');
  const without = (use: string) => ({ gates: { ...technical.gates, final: technical.gates.final!.filter((r) => r.use !== use) } });

  // @tg: verifies:: [[openspec:book-flows#Rules no flow removes#Weak definition]]
  it('fail without the approval, the wording check or the figure check', () => {
    expect(typed(without('author-approval'))).toMatch(/type weak: .*author's approval/);
    expect(typed(without('wording'))).toMatch(/type weak: .*wording check/);
    expect(typed(without('figures'))).toMatch(/type weak: .*figure check/);
    expect(typed({ reviews: { ...technical.reviews, beta: { authorMay: true, agent: [] }, editorial: { ...technical.reviews.editorial!, authorMay: true } } })).toContain('no review before final is by another reader');
  });

  // @tg: verifies:: [[openspec:book-flows#Stages every type has#Type without an outline]]
  it('fail when a type does not start with idea, outline and draft', () => {
    const gates = Object.fromEntries(Object.entries(technical.gates).filter(([stage]) => stage !== 'outline'));
    expect(typed({ gates })).toMatch(/type weak: its stages must be idea, outline, draft/);
  });

  // @tg: verifies:: [[openspec:book-flows#Milestones of a chapter#Publisher names a stage]]
  it('fail when a publisher names a chapter stage', () => {
    const bad: Publisher = { ...self, name: 'nosy', gates: { ...self.gates, complete: [{ use: 'early-chapters', with: { stage: 'beta' } }] } };
    expect(publisherProblems(bad, [technical], known()).join('\n')).toMatch(/publisher nosy: it names beta/);
  });
  it('fail when a publisher loses the overrides', () => {
    const bad: Publisher = { ...self, name: 'lax', gates: { ...self.gates, production: [] } };
    expect(publisherProblems(bad, [technical], known()).join('\n')).toMatch(/publisher lax: overrides are not confirmed/);
  });

  // @tg: verifies:: [[openspec:book-flows#Stages known to the graph#Schema behind the flow]]
  it('use only stages the schema of the tool lists', () => {
    const schema = readdirSync(join(PKG_ROOT, 'template', 'Types')).map((f) => readFileSync(join(PKG_ROOT, 'template', 'Types', f), 'utf8')).join('\n');
    const values = [...schema.matchAll(/^\s+stage: \{values: \[([^\]]+)\]/gm)].map((m) => m[1]!.split(/,\s*/));
    const missing = (want: string[]) => (values.some((v) => want.every((s) => v.includes(s))) ? [] : want.filter((s) => !values.flat().includes(s)));
    for (const t of Object.values(TYPES)) expect(missing(chapterStages(t)), t.name).toEqual([]);
    for (const p of Object.values(PUBLISHERS)) expect(missing(bookStages(p)), p.name).toEqual([]);
    expect(missing(Object.values(REVIEWS).map((r) => r.schemaStage))).toEqual([]);
    expect(missing(chapterStages(essay))).toEqual(['written', 'read']);
  });

  it('are named in src/flows/ only', async () => {
    const lint = new ESLint({ cwd: PKG_ROOT });
    const errors = async (code: string, filePath: string) => (await lint.lintText(code, { filePath }))[0]!.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length;
    expect(await errors("export const x = (s: string) => s === 'beta';\n", 'src/extra.ts')).toBe(1);
    expect(await errors("export const x = (r: { role: string }) => r.role === 'clarity';\n", 'src/extra.ts')).toBe(1);
    expect(await errors("export const kind = 'clarity';\n", 'src/extra.ts')).toBe(0);
    expect(await errors("export const x = (s: string) => s === 'beta';\n", 'src/flows/extra.ts')).toBe(0);
  });
});

describe('type and publisher in the config', () => {
  beforeAll(() => void (stop = withFlows({ publishers: [packt] })));
  afterAll(() => stop());
  let stop = () => {};
  const errors = (text: string) => parseConfig(`title: T\nauthor: me\n${text}`).errors.map((e) => `${e.line}: ${e.message}`).join('\n');

  // @tg: verifies:: [[openspec:book-flows#Type and publisher#Unknown publisher]]
  it('refuses a publisher it does not know', async () => {
    const b = await newBook();
    b.write('book.config.yaml', b.read('book.config.yaml').replace('publisher: self', 'publisher: nobody'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/book\.config\.yaml:\d+.*`publisher` cannot be `nobody`; this version knows self, press/);
    expect((await b.run('next')).out).toContain('nobody');
    expect(errors('type: poem')).toContain('3: `type` cannot be `poem`; this version knows technical, essay');
  });

  // @tg: verifies:: [[openspec:book-flows#Type and publisher#Pair that is not supported]]
  it('refuses a pair the publisher does not support', () => {
    expect(errors('type: essay\npublisher: self')).toContain('4: the publisher `self` does not support `type: essay`; it supports technical');
  });

  // @tg: verifies:: [[openspec:book-project#Review keys in the config#Review of another type]]
  it('refuses a review the flow does not have', async () => {
    const b = await newBook();
    b.write('book.config.yaml', b.read('book.config.yaml').replace('    technical: person', '    technical: person\n    facts: agent'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/book\.config\.yaml:\d+.*`workflow.reviews.facts` is not a main review of a technical book.*technical, beta or editorial/);
    expect(errors('workflow:\n  reviews:\n    copy: agent')).toContain('runs on request');
  });

  // @tg: verifies:: [[openspec:book-flows#Reviews a publisher adds#Agent where the publisher asks for a person]]
  it('refuses an agent where the publisher wants a person', () => {
    expect(errors('publisher: press\nworkflow:\n  reviews:\n    editorial: agent')).toMatch(/^6: .*publisher press wants this review from a person/);
  });

  // @tg: verifies:: [[openspec:book-project#Book config#Defaults]]
  it('is technical and self-published without either', () => {
    const { config, errors } = parseConfig('title: T\nauthor: me\n');
    expect(errors).toEqual([]);
    expect(config).toMatchObject({ type: 'technical', publisher: 'self', language: 'en', shops: ['leanpub', 'kdp'], early_access: true, layout: { trim: '6x9in', interior: 'bw', paper: 'white' }, workflow: { name: 'manual' }, gates: { min_words: 1500, early_access_chapters: 3 } });
    expect(flowOf({})).toEqual({ type: technical, publisher: self });
  });

  // @tg: verifies:: [[openspec:book-flows#Technical and self-published by default#New book without a choice]]
  it('is written into a new book', async () => {
    const text = (await newBook()).read('book.config.yaml');
    expect(text).toContain('\ntype: technical\n');
    expect(text).toContain('\npublisher: self\n');
  });
});

describe('a technical, self-published book', () => {
  // @tg: verifies:: [[openspec:book-flows#Technical and self-published by default#Older book]]
  it('of 0.2.0 reports the same after the upgrade', async () => {
    const b = await newBook();
    await ok(b.run('add', '02-second'));
    await toStage(b, CH, 'final');
    await toStage(b, '02-second', 'beta');
    b.write('book.config.yaml', b.read('book.config.yaml').replace(/^(# .*\n)?(type|publisher): .*\n/gm, ''));
    b.write('.book/history.jsonl', b.read('.book/history.jsonl').replace('"type":"technical","publisher":"self",', ''));
    b.write('package.json', b.read('package.json').replace(/"@bookkit\/cli": "[^"]+"/, '"@bookkit/cli": "0.0.1"'));
    const show = async () => [(await b.run('check')).out, (await b.run('status')).out, (await b.run('next', '--json')).out];
    const before = await show();
    await ok(b.yes('upgrade'));
    expect(await show()).toEqual(before);
    expect(b.data(chapter(CH)).stage).toBe('final');
  });

  // @tg: verifies:: [[openspec:book-flows#Technical and self-published by default#Figure fails before the approval]]
  it('names a failing figure before the approval', async () => {
    const b = await newBook();
    b.write('figures/queue.excalidraw', sceneFile([{ type: 'rectangle', x: 0, y: 0, width: 160, height: 64 }], 'test'));
    writeBody(b, CH, 'A queue keeps work until a worker is ready.\n\n![A queue](images/queue.png)');
    put(b, 'editorial');
    await review(b, CH, 'editorial', 'Ed');
    const own = steps(b).filter((s) => s.chapter === CH);
    expect(own[0]!.command).toBe('book figures --check');
    expect(own.map((s) => s.command).join()).not.toContain('approve');
  });

  // @tg: verifies:: [[openspec:book-flows#What a book type decides#Technical book]]
  it('has the stages and reviews it always had', async () => {
    const b = await newBook();
    const flow = JSON.parse((await ok(b.run('flow', '--json'))).out) as { chapter: { stage: string }[]; reviews: { name: string }[]; extra: string[] };
    expect(flow.chapter.map((s) => s.stage)).toEqual(['idea', 'outline', 'draft', 'alpha', 'beta', 'editorial', 'final']);
    expect(flow.reviews.map((r) => r.name)).toEqual(['technical', 'beta', 'editorial']);
    expect(flow.extra).toEqual(['development', 'clarity', 'copy', 'wording', 'continuity', 'facts']);
  });

  // @tg: verifies:: [[openspec:book-flows#Main and extra reviews#Review the type does not have]]
  it('refuses a review of another type', async () => {
    const b = await newBook();
    const r = await b.run('review', CH, '--as', 'closing', '--by', 'Ann');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('technical, beta, editorial, development, clarity, copy, wording, continuity, facts');
  });

  // @tg: verifies:: [[openspec:book-flows#What a publisher decides#Self-published book]]
  it('is in Markua, has four outputs and is asked about shops', async () => {
    expect(self.format).toBe('markua');
    expect(self.outputs).toEqual(['print', 'screen', 'epub', 'leanpub']);
    const b = await newBook();
    b.io.answers = ['yes'];
    expect((await ok(b.yes('setup'))).out).toMatch(/Shops: leanpub, kdp\n.*Early access: yes/);
  });

  // @tg: verifies:: [[openspec:book-flows#Conditions name the next action#Findings come first]]
  it('triages an open finding before anything else', async () => {
    const b = await newBook();
    writeBody(b, CH);
    put(b, 'alpha');
    await review(b, CH, 'technical', 'Tess', [finding(CH, 'kind: accuracy, severity: major, status: open, finding: f-1, quote: "keeps work"')]);
    expect(steps(b)[0]!.command).toBe(`book triage ${CH}`);
  });

  // @tg: verifies:: [[openspec:book-flows#Chapter format#Fingerprints stay]]
  it('keeps the fingerprints of a final chapter with a review', async () => {
    const b = await newBook();
    await toStage(b, CH, 'final');
    // The value 0.2.0 wrote for this text.
    expect(b.read('.book/history.jsonl')).toContain('"fingerprint":"v1:');
    const r = await ok(b.run('check'));
    expect(r.out).not.toMatch(/stale|changed after/);
    expect((await b.run('next')).out).not.toContain(CH);
  });
});

describe('steps of the book', () => {
  const early = async (...stages: string[]): Promise<Book> => {
    const b = await newBook();
    for (const [i, stage] of stages.entries()) {
      const id = i ? `0${i + 1}-more` : CH;
      if (i) await ok(b.run('add', id));
      writeBody(b, id);
      put(b, stage, chapter(id));
    }
    return b;
  };
  const ofBook = (b: Book) => steps(b).filter((s) => s.chapter === 'book');

  // @tg: verifies:: [[openspec:book-flows#Steps of a book gate#Waiting for chapters]]
  it('are none while it waits for chapters', async () => {
    const b = await early('beta', 'beta', 'draft');
    expect(ofBook(b)).toEqual([]);
    expect(steps(b).length).toBeGreaterThanOrEqual(3);
  });

  // @tg: verifies:: [[openspec:book-flows#Steps of a book gate#Ready for early access]]
  // @tg: verifies:: [[openspec:book-flows#Milestones of a chapter#Early access by milestone]]
  it('name the advance once enough chapters are readable', async () => {
    const b = await early('beta', 'beta', 'editorial', 'draft');
    expect(ofBook(b).map((s) => s.command)).toEqual(['book advance --book']);
  });

  // @tg: verifies:: [[openspec:book-flows#Steps of a book gate#Production gate is not built]]
  it('build nothing before production', async () => {
    const b = await newBook();
    await toStage(b, CH, 'final');
    put(b, 'complete', 'manuscript/book.md');
    const before = hashes(b.dir);
    expect(ofBook(b).map((s) => s.command)).toEqual(['book advance --book']);
    expect(hashes(b.dir)).toEqual(before);
  });
});

describe('another flow', () => {
  let stop = () => {};
  beforeAll(() => void (stop = withFlows({ publishers: [packt] })));
  afterAll(() => stop());

  // @tg: verifies:: [[openspec:book-flows#Stages every type has#Chapter added in another type]]
  it('starts a chapter in idea and a glossary in draft', async () => {
    const b = await essayBook();
    await ok(b.run('add', 'ch02'));
    await ok(b.run('add', '90-glossary', '--role', 'glossary', '--matter', 'back'));
    expect(b.data(chapter('ch02')).stage).toBe('idea');
    expect(b.data(chapter('90-glossary')).stage).toBe('draft');
    b.write(chapter('ch02'), setFront(b.read(chapter('ch02')), { promise: 'A promise.' }));
    await ok(b.run('advance', 'ch02'));
    expect((await ok(b.yes('approve', 'ch02'))).out).toContain('outline');
  });

  it('takes a book from idea to its last stage, and no command names a technical stage or review', async () => {
    const b = await essayBook();
    const from = b.io.lines.length;
    const out: string[] = [];
    const run = async (...argv: string[]) => void out.push((await b.run(...argv)).out);
    const look = async () => {
      for (const argv of [['next'], ['status'], ['advance', CH], ['advance', '--book'], ['flow'], ['check']]) await run(...argv);
    };
    await look();
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { promise: 'The reader can judge a queue.' }));
    await look();
    await ok(b.yes('approve', CH));
    await look();
    writeBody(b, CH);
    await look();
    expect(b.data(chapter(CH)).stage).toBe('written');
    await run('review', CH, '--as', 'nothing');
    await review(b, CH, 'facts', 'Ann');
    await look();
    expect(b.data(chapter(CH)).stage).toBe('read');
    await review(b, CH, 'closing', 'Ed');
    await look();
    await ok(b.yes('approve', CH));
    await look();
    expect(b.data(chapter(CH)).stage).toBe('final');
    await ok(b.run('build', 'all'));
    for (const argv of [['review', '--book', '--as', 'nothing'], ['setup', 'nothing'], ['prompt', 'nothing'], ['next'], ['status'], ['advance', '--book']]) await run(...argv);
    expect(b.data('manuscript/book.md').stage).toBe('complete');
    writeBody(b, CH, 'A queue keeps work until a worker is ready to take it, as before.');
    await ok(b.yes('correct', CH, '--reason', 'typo'));
    await ok(b.yes('back', CH, '--reason', 'more to say'));
    const text = [...out, ...b.io.lines.slice(from), ...b.io.asked].join('\n').replaceAll(b.dir, '');
    expect(text.split('\n').filter((l) => /\b(alpha|beta|editorial|technical review|early-access|production|continuity|developmental)\b/.test(l))).toEqual([]);
  });

  // @tg: verifies:: [[openspec:book-flows#Reviews register their role#Review of a new type]]
  it('runs a registered review with its own inputs and kinds, stored under its name', async () => {
    const b = await agentBook({ workflow: 'assisted', args: ['--type', 'essay', '--publisher', 'press'], replies: { facts: findings(found(CH, 'keeps work', { kind: 'typo' })) } });
    writeBody(b, CH);
    await ok(b.run('review', CH, '--as', 'facts'));
    const call = b.agent.calls()[0]!;
    expect(call.prompt).toContain('You are the facts role.');
    expect(call.prompt).toContain('<file name="promise.md">');
    expect(call.prompt).not.toContain('<file name="style.md">');
    expect(call.args.join(' ')).toContain('"enum":["accuracy","citation"]');
    const note = b.read(readdirSync(join(b.dir, 'reviews')).filter((f) => f.endsWith('.md')).map((f) => `reviews/${f}`)[0]!);
    expect(note).toMatch(/^role: facts$/m);
    expect(note).toMatch(/^stage: technical$/m);
    expect(note).toContain('kind: "accuracy"');
    expect(cypher(b.dir, "MATCH (r:BookReview) WHERE r.role = 'facts' RETURN r.path AS p")).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:book-flows#Commands a publisher offers#Command of another publisher]]
  it('refuses the commands of another publisher and changes nothing', async () => {
    const b = await pressBook();
    const before = hashes(b.dir);
    for (const argv of [['leanpub'], ['kdp'], ['cover', 'check'], ['edition', 'new'], ['release', 'leanpub'], ['eject'], ['build', 'print']]) {
      const r = await b.yes(...argv);
      expect(r.code, argv.join(' ')).toBe(1);
      expect(r.out).toContain('publisher press');
    }
    expect((await b.run('leanpub')).out).toContain('this publisher sells the book');
    expect(hashes(b.dir)).toEqual(before);
    expect(`${(await b.run('status')).out}${(await b.run('next')).out}`).not.toMatch(/leanpub|kdp|Shops/);
  });

  // @tg: verifies:: [[openspec:book-flows#Reviews a publisher adds#Publisher adds a review]]
  // @tg: verifies:: [[openspec:stage-gates#Who may review#Own review for a publisher]]
  // @tg: verifies:: [[openspec:unattended-work#Optional reviews#Suggested review becomes needed]]
  it('asks for a review the publisher adds, once and by somebody else', async () => {
    change(press, 'milestoneGates', { readable: [{ use: 'review', with: { kind: 'development' } }] });
    change(press, 'reviews', { ...press.reviews, development: { by: 'person', authorMay: false } });
    const b = await pressBook({ workflow: 'assisted' });
    writeBody(b, CH);
    put(b, 'alpha');
    const gate = await b.run('advance', CH);
    expect(gate.out).toContain('no development review by a person');
    expect(gate.out).toContain('no technical review');
    expect(gate.out.indexOf('development')).toBeLessThan(gate.out.indexOf('technical review'));
    expect((await b.run('flow')).out).toContain('a development review by a person (asked by the publisher)');
    const mine = steps(b).filter((s) => s.command.includes('development'));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.optional).toBeUndefined();
    await review(b, CH, 'development', 'Test Author');
    expect((await b.run('advance', CH)).out).toContain('another reader is needed');
    await review(b, CH, 'development', 'Ann');
    expect((await b.run('advance', CH)).out).not.toContain('development');
  });

  // @tg: verifies:: [[openspec:book-flows#Conditions name the next action#Condition of a publisher]]
  it('shows the reason, actor and command of a condition only one publisher has', async () => {
    CONDITIONS['contract'] = { says: () => 'a signed contract', check: () => [{ reason: 'the contract is not signed', actor: 'outside editor', command: 'book status', since: '2026-05-01' }] };
    undo.push(() => delete CONDITIONS['contract']);
    change(press, 'milestoneGates', { drafted: [{ use: 'contract' }] });
    const b = await pressBook({ workflow: 'manual' });
    put(b, 'draft');
    const before = hashes(b.dir);
    expect(steps(b)[0]).toMatchObject({ reason: 'the contract is not signed', actor: 'outside editor', command: 'book status', since: '2026-05-01' });
    expect((await b.run('flow')).out).toContain('a signed contract (asked by the publisher)');
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:stage-gates#Whole book read by a person#Author reads the manuscript]]
  it('does not count the author as the reader of the whole book', async () => {
    change(press, 'gates', { complete: [{ use: 'final-files' }, { use: 'book-review', with: { kind: 'continuity' } }, { use: 'overrides' }] });
    const b = await pressBook({ workflow: 'manual' });
    await toStage(b, CH, 'final');
    expect(steps(b).find((s) => s.chapter === 'book')!.command).toContain('book review --book --as continuity');
    const read = async (by: string) => {
      const path = /opened (\S+)/.exec((await ok(b.run('review', '--book', '--as', 'continuity', '--by', by))).out)![1]!;
      await ok(b.yes('review', path.replace(/^reviews\/|\.md$/g, ''), '--finish'));
    };
    await read('Test Author');
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('another reader is needed');
    await read('Ann');
    await ok(b.yes('advance', '--book'));
  });

  it('reports a stage the flow does not have', async () => {
    const b = await essayBook();
    put(b, 'beta');
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('the stage beta is not one of a essay book: idea, outline, draft, written, read, final');
  });
});

describe('the whole book read by a person', () => {
  // @tg: verifies:: [[openspec:stage-gates#Whole book read by a person#Friend reads the manuscript]]
  it('opens one note with every file that has a stage', async () => {
    const b = await newBook();
    for (let i = 2; i <= 9; i++) await ok(b.run('add', `0${i}-more`));
    await ok(b.run('add', '90-glossary', '--role', 'glossary', '--matter', 'back'));
    await ok(b.run('add', 'part-1', '--role', 'part'));
    const path = /opened (\S+)/.exec((await ok(b.run('review', '--book', '--as', 'continuity', '--by', 'Ann'))).out)![1]!;
    const note = b.read(path);
    expect(note).toContain('[[reviews/reviewers/Ann]]');
    expect(note.match(/^reviews:: .*fingerprint: /gm)).toHaveLength(10);
    expect(note).toContain('90-glossary');
    expect(note).not.toContain('part-1');
  });

  // @tg: verifies:: [[openspec:stage-gates#Whole book read by a person#Role for one chapter]]
  it('refuses a role that reads one chapter', async () => {
    const b = await newBook();
    const r = await b.run('review', '--book', '--as', 'beta', '--by', 'Ann');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('the whole book is read as continuity');
  });
});

describe('reviews by people and agents', () => {
  // @tg: verifies:: [[openspec:editorial-review#Reviewer roles#Extra review by a person]]
  it('opens a note for an extra review', async () => {
    const b = await newBook();
    const r = await ok(b.run('review', CH, '--as', 'development', '--by', 'Ann'));
    expect(b.read(/opened (\S+)/.exec(r.out)![1]!)).toMatch(/^role: development$/m);
  });

  // @tg: verifies:: [[openspec:editorial-review#Editorial review has no single agent#Agent asked for the editorial review]]
  it('names the agent reviews that stand in for the editorial one', async () => {
    const b = await agentBook();
    const r = await b.run('review', CH, '--as', 'editorial');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('clarity, then copy');
    expect(b.agent.calls()).toEqual([]);
  });

  // @tg: verifies:: [[openspec:stage-gates#Reviewer condition#Agent reviews in a manual book]]
  it('keeps final closed after agent reviews in a manual book', async () => {
    const b = await agentBook({ workflow: 'manual' });
    writeBody(b, CH);
    put(b, 'editorial');
    for (const role of ['clarity', 'copy']) await ok(b.run('review', CH, '--as', role));
    await ok(b.yes('approve', CH));
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no editorial review by a person');
  });
});

describe('book flow', () => {
  // @tg: verifies:: [[openspec:book-flows#Show the flow#Flow at a glance]]
  it('shows who does the reviews of each gate', async () => {
    const b = await newBook({ args: ['--workflow', 'assisted-editor'] });
    const before = hashes(b.dir);
    const { out } = await ok(b.run('flow'));
    expect(out).toMatch(/ {2}beta\n {4}- a technical review by an agent/);
    expect(out).toMatch(/ {2}final\n {4}- an editorial review by a person/);
    expect(out).toMatch(/ {2}production\n {4}- every file final/);
    expect(out).not.toContain('No other person reads');
    expect(hashes(b.dir)).toEqual(before);
    const data = JSON.parse((await ok(b.run('flow', '--json'))).out) as Record<string, unknown>;
    expect(data).toMatchObject({ version: 1, type: 'technical', publisher: 'self', workflow: 'assisted-editor', otherReader: true });
  });

  // @tg: verifies:: [[openspec:book-flows#Show the flow#Only agents read]]
  it('says when no other person reads the chapters', async () => {
    const b = await newBook({ args: ['--workflow', 'assisted'] });
    expect((await ok(b.run('flow'))).out).toContain('No other person reads the chapters before they are final.');
  });
});

describe('schema files', () => {
  // @tg: verifies:: [[openspec:book-flows#Schema files in an upgrade#Schema file edited by hand]]
  it('keeps an edited one, names it, and leaves those of the author alone', async () => {
    const b = await newBook();
    b.write('Types/book-types.md', `${b.read('Types/book-types.md')}\nMine.\n`);
    b.write('Types/own.md', '# Own\n');
    const before = [b.read('Types/book-types.md'), b.read('Types/own.md')];
    const r = await ok(b.yes('upgrade'));
    expect(r.out).toContain('Types/book-types.md was edited by hand');
    expect([b.read('Types/book-types.md'), b.read('Types/own.md')]).toEqual(before);
  });

  it('are restored when missing, and every shipped file is known by its fingerprint', async () => {
    const b = await newBook();
    const text = b.read('Types/core-types.md');
    const { rmSync } = await import('node:fs');
    rmSync(join(b.dir, 'Types/core-types.md'));
    expect((await ok(b.yes('upgrade'))).out).toContain('updated Types/core-types.md');
    expect(b.read('Types/core-types.md')).toBe(text);
    const { isShipped } = await import('../dist/agents/roles.js');
    for (const f of readdirSync(join(b.dir, 'Types'))) expect(isShipped(`Types/${f}`, b.read(`Types/${f}`)), `${f}: run scripts/shipped-files.mjs`).toBe(true);
    for (const s of readdirSync(join(b.dir, '.claude/skills'))) expect(isShipped(`.claude/skills/${s}/SKILL.md`, b.read(`.claude/skills/${s}/SKILL.md`)), `${s}: run scripts/shipped-files.mjs`).toBe(true);
  });
});

it('EDITOR is a name of no review', () => expect(REVIEWS[EDITOR]).toBeUndefined());
