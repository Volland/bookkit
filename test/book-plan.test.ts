import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentBook, type Reply } from './agent.js';
import { chapter, hashes, newBook, ok, toStage, writeBody, type Book } from './helpers.js';
import { setFront } from '../dist/markdown.js';
import { parsePlan, planChanges, renderPlan } from '../dist/plan.js';

const CH = '01-introduction';
const PLAN = 'notes/outlines/book-plan.md';
const BESIDE = 'notes/outlines/book-plan.proposal.md';

const ch = (id: string, more: Record<string, unknown> = {}) => ({
  id, title: `About ${id}`, promise: `The reader can use ${id}.`, builds_on: [] as string[], introduces: [`idea of ${id}`], why: 'It comes here because the next one needs it.', ...more,
});
const reply = (chapters: object[], more: object = {}): Reply => ({ data: { parts: [], chapters, questions: [], ...more } });
const intro = ch(CH);

/** A plan by hand, in the form the tool reads. */
const plan = (...rows: string[]): string => `---\ntype: Outline\n---\n# Plan\n\nplans:: [[manuscript/book]]\n\n${rows.join('\n')}\n`;
const row = (id: string, more: Partial<Record<'title' | 'promise' | 'builds' | 'introduces', string>> = {}): string =>
  `### ${id}: ${more.title ?? `About ${id}`}\n\n- promise: ${more.promise ?? `The reader can use ${id}.`}\n- builds on: ${more.builds ?? ''}\n- introduces: ${more.introduces ?? `idea of ${id}`}\n`;
const first = row(CH, { title: 'Introduction' });

const order = (b: Book) => b.read('manuscript/Book.txt').trim().split('\n').filter((l) => l.endsWith('.md')).map((l) => l.slice(0, -3));
const bookState = (b: Book) => Object.fromEntries(Object.entries(hashes(b.dir)).filter(([f]) => !f.startsWith('.book/runs/') && f !== '.book/lock'));

/** A book whose plan is written and approved. */
async function planned(b: Book, ...rows: string[]): Promise<void> {
  b.write(PLAN, plan(...rows));
  await ok(b.yes('approve', '--plan'));
}

describe('a proposed plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Propose a plan#First plan]]
  it('is a note, and no chapter is added', async () => {
    const b = await agentBook({ replies: { plan: reply([{ ...intro, part: 'part1' }, ch('ch02', { part: 'part1', builds_on: [CH] })], { parts: [{ id: 'part1', title: 'Basics' }] }) } });
    b.write('notes/queue.md', '---\ntype: Idea\n---\n# Queue\n\nWork waits.\n');
    const r = await ok(b.run('plan'));
    expect(r.out).toContain('used notes/queue.md');
    expect(b.read(PLAN)).toContain('## part1: Basics');
    expect(b.read(PLAN)).toContain('- builds on: 01-introduction');
    expect(order(b)).toEqual([CH]);
    expect(b.has(chapter('ch02'))).toBe(false);
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:book-plan#Propose a plan#Plan written during the run]]
  it('lies beside a plan the author wrote while the agent was at work', async () => {
    const b = await agentBook();
    const mine = plan(first);
    b.agent.set({ plan: { ...reply([intro, ch('ch02')]), edit: join(b.dir, PLAN), with: mine } });
    const r = await ok(b.run('plan'));
    expect(b.read(PLAN)).toBe(mine);
    expect(b.read(BESIDE)).toContain('### ch02: About ch02');
    expect(r.out).toContain(`${PLAN} is unchanged; the new plan is in ${BESIDE}`);
  });

  // @tg: verifies:: [[openspec:book-plan#Propose a plan#Gap in the material]]
  it('holds the questions it prints', async () => {
    const question = 'Which queue did you run yourself?';
    const b = await agentBook({ replies: { plan: reply([intro], { questions: [question] }) } });
    expect((await ok(b.run('plan'))).out).toContain(`question: ${question}`);
    expect(b.read(PLAN)).toContain(`TODO(author): ${question}`);
  });

  // @tg: verifies:: [[openspec:book-plan#Propose a plan#Agent fails]]
  it('changes nothing when the run fails or has no chapter', async () => {
    const b = await agentBook({ replies: { plan: [{ crash: true }, reply([]), reply([ch('no name!')])] } });
    const before = bookState(b);
    for (const why of [/run failed/, /returned no chapters/, /unusable file name/]) {
      const r = await b.run('plan');
      expect(r.code).toBe(2);
      expect(r.out).toMatch(why);
      expect(bookState(b)).toEqual(before);
    }
  });
});

describe('the form of a plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Content of a plan#Written without an agent]]
  it('can be written, checked, approved and applied without an agent program', async () => {
    const b = await newBook({ programs: { claude: null } });
    b.write(PLAN, plan(first, row('ch02', { builds: CH })));
    expect((await ok(b.run('plan', '--check'))).out).toBe('ok');
    await ok(b.yes('approve', '--plan'));
    expect((await ok(b.run('plan', '--apply'))).out).toContain('created manuscript/ch02.md');
  });

  // @tg: verifies:: [[openspec:book-plan#Content of a plan#Line that cannot be read]]
  it('names a line it cannot read and keeps it', async () => {
    const b = await newBook();
    b.write(PLAN, plan(first, '- deadline: May\n'));
    const text = b.read(PLAN);
    const r = await b.run('plan', '--check');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/book-plan\.md:\d+ {2}cannot read `- deadline: May`/);
    expect(b.read(PLAN)).toBe(text);
  });

  it('stays the same when it is read and written again', () => {
    const text = renderPlan({
      files: [
        { id: 'part1', title: 'Basics', role: 'part', promise: '', buildsOn: [], introduces: [], why: 'Opens the book.', line: 0 },
        { id: 'ch01', title: 'One: a start', role: 'chapter', promise: 'The reader can: start.', buildsOn: [], introduces: ['a', 'b c'], words: 4000, why: 'First.\nSecond line.', line: 0 },
        { id: 'app-a', title: 'Tools', role: 'appendix', promise: '', buildsOn: ['ch01'], introduces: [], why: '', line: 0 },
      ],
      questions: [{ line: 0, text: 'What first?' }, { line: 0, text: 'And then?' }],
      unknown: [],
    }, 'Test');
    const read = parsePlan(text);
    expect(read.unknown).toEqual([]);
    expect(renderPlan(read, 'Test')).toBe(text);
  });
});

describe('what the agent reads', () => {
  // @tg: verifies:: [[openspec:book-plan#Material of a plan#Private note]]
  it('leaves out a note that belongs to nothing', async () => {
    const b = await agentBook({ replies: { plan: reply([intro]) } });
    b.write('notes/private.md', '# Private\n\nMy salary.\n');
    b.write('notes/linked.md', '# Linked\n\nFor [[manuscript/book]].\n\nA fact for the book.\n');
    b.write('notes/seed.md', '---\ntype: [PermanentNote, BookSeed]\n---\n# Seed\n\nA thought.\n');
    await ok(b.run('plan'));
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('A fact for the book.');
    expect(prompt).toContain('A thought.');
    expect(prompt).not.toContain('My salary');
  });

  // @tg: verifies:: [[openspec:book-plan#Material of a plan#See the inputs first]]
  it('is listed by --dry-run without a run', async () => {
    const b = await agentBook();
    const before = bookState(b);
    expect((await ok(b.run('plan', '--dry-run'))).out).toContain('promise.md, audience-software-engineers.md, chapters.md');
    expect(b.agent.calls()).toEqual([]);
    expect(bookState(b)).toEqual(before);
  });
});

describe('a book with chapters', () => {
  // @tg: verifies:: [[openspec:book-plan#Plan of a book with chapters#Book in work]]
  it('keeps the written ones under their names', async () => {
    const b = await agentBook();
    for (const id of ['ch02', 'ch03']) await ok(b.run('add', id));
    for (const id of [CH, 'ch02', 'ch03']) await toStage(b, id, 'draft');
    b.agent.set({ plan: reply([intro, ch('ch02'), ch('ch02b'), ch('ch03')]) });
    await ok(b.run('plan'));
    expect(b.agent.calls()[0]!.prompt).toContain(`must stay, under these names: ${CH}, ch02, ch03`);
    expect(parsePlan(b.read(PLAN)).files.map((f) => f.id)).toEqual([CH, 'ch02', 'ch02b', 'ch03']);
  });

  // @tg: verifies:: [[openspec:book-plan#Plan of a book with chapters#Written chapter left out]]
  it('refuses a plan without one of them', async () => {
    const b = await agentBook({ replies: { plan: reply([ch('ch02')]) } });
    await toStage(b, CH, 'alpha');
    const before = bookState(b);
    const r = await b.run('plan');
    expect(r.code).toBe(2);
    expect(r.out).toContain(`left out ${CH}, which is in alpha`);
    expect(bookState(b)).toEqual(before);
  });
});

describe('a revised plan', () => {
  const start = [row('part1').replace('### part1: About part1', '## part1: One').split('\n')[0]!, first, row('ch02'), '## part2: Two\n', row('ch03'), row('ch04')];

  // @tg: verifies:: [[openspec:book-plan#Revise a plan#Split a part]]
  it('lies beside the present one, with what it changes', async () => {
    const parts = [{ id: 'part1', title: 'One' }, { id: 'part2', title: 'Two' }, { id: 'part3', title: 'Three' }];
    const b = await agentBook({ replies: { plan: reply([{ ...intro, title: 'Introduction', part: 'part1' }, ch('ch02', { part: 'part1' }), ch('ch03', { part: 'part2' }), ch('ch04', { part: 'part3' })], { parts }) } });
    await planned(b, ...start);
    const text = b.read(PLAN);
    const r = await ok(b.run('plan', '--about', 'split part 2, it is too long'));
    expect(b.read(PLAN)).toBe(text);
    expect(b.has(BESIDE)).toBe(true);
    expect(r.out).toContain('added: part3');
    expect(r.out).toContain('moved: ch04');
    expect(b.agent.calls()[0]!.prompt).toContain('The author asks: split part 2, it is too long');
    // The approval of the present plan stands.
    await ok(b.run('plan', '--apply'));
  });

  // @tg: verifies:: [[openspec:book-plan#Revise a plan#Take the proposal]]
  it('takes the place of the present one and needs a new approval', async () => {
    const b = await agentBook({ replies: { plan: reply([intro, ch('ch09')]) } });
    await planned(b, first);
    await ok(b.run('plan', '--about', 'add one'));
    await ok(b.run('plan', '--take'));
    expect(b.read(PLAN)).toContain('### ch09');
    expect(b.has(BESIDE)).toBe(false);
    const r = await b.run('plan', '--apply');
    expect(r.code).toBe(1);
    expect(r.out).toContain('changed after its approval');
  });

  // @tg: verifies:: [[openspec:book-plan#Revise a plan#Nothing to take]]
  it('cannot be taken when there is none', async () => {
    const b = await newBook();
    const before = hashes(b.dir);
    const r = await b.run('plan', '--take');
    expect(r.code).toBe(1);
    expect(r.out).toContain('no proposal');
    expect(hashes(b.dir)).toEqual(before);
  });

  it('names only what moved', () => {
    const of = (...ids: string[]) => parsePlan(plan(...ids.map((id) => row(id))));
    expect(planChanges(of('a', 'b', 'c', 'd'), of('a', 'd', 'b', 'c'))).toEqual(['moved: d']);
  });
});

describe('problems of a plan', () => {
  const check = async (...rows: string[]) => {
    const b = await newBook();
    b.write(PLAN, plan(...rows));
    return b.run('plan', '--check');
  };

  // @tg: verifies:: [[openspec:book-plan#Plan problems#Builds on a later chapter]]
  it('names both when a chapter builds on a later one', async () => {
    const r = await check(first, row('ch03', { builds: 'ch05' }), row('ch05'));
    expect(r.code).toBe(1);
    expect(r.out).toContain('ch03 builds on ch05, which comes later');
  });

  // @tg: verifies:: [[openspec:book-plan#Plan problems#Concept introduced twice]]
  it('warns about a concept introduced twice', async () => {
    const r = await check(first, row('ch02', { introduces: 'retries' }), row('ch03', { introduces: 'Retries' }));
    expect(r.code).toBe(0);
    expect(r.out).toContain('! notes/outlines/book-plan.md');
    expect(r.out).toContain('ch03 introduces "Retries", which ch02 introduces already');
  });

  it('are found one by one', async () => {
    const cases: [string[], number, RegExp][] = [
      [[], 1, /no chapter/],
      [[first, row('ch02'), row('ch02')], 1, /ch02 is used twice/],
      [[first, row('ch02', { promise: '' })], 1, /ch02 has no promise/],
      [[first, row('ch02', { builds: 'ch07' })], 1, /ch07, which is not a chapter of the plan/],
      [[first, 'TODO(author): which one?'], 1, /open question: which one\?/],
      [[first, '### no file name\n'], 1, /cannot read/],
      [[first, row('ch02', { introduces: '' })], 0, /ch02 introduces nothing/],
      [['## part1: One\n', first], 0, /part1 has one chapter/],
    ];
    const results = await Promise.all(cases.map(([rows]) => check(...rows)));
    results.forEach((r, i) => {
      expect(r.out).toMatch(cases[i]![2]);
      expect(r.code).toBe(cases[i]![1]);
    });
  });

  it('include a written chapter the plan leaves out', async () => {
    const b = await newBook();
    await toStage(b, CH, 'outline');
    b.write(PLAN, plan(row('ch02')));
    expect((await b.run('plan', '--check')).out).toContain(`leaves out ${CH}, which is in outline`);
    expect((await b.yes('approve', '--plan')).code).toBe(1);
  });
});

describe('the approval of a plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Approve a plan#Approved from a script]]
  it('is refused without a terminal', async () => {
    const b = await newBook();
    b.write(PLAN, plan(first));
    const r = await b.run('approve', '--plan');
    expect(r.code).toBe(3);
    expect(r.out).toContain('Run `book approve --plan` yourself');
  });

  // @tg: verifies:: [[openspec:book-plan#Approve a plan#Changed after the approval]]
  it('is out of date after a change', async () => {
    const b = await newBook();
    await planned(b, first, row('ch02'));
    b.write(PLAN, b.read(PLAN).replace('can use ch02', 'can repair ch02'));
    const r = await b.run('plan', '--apply');
    expect(r.code).toBe(1);
    expect(r.out).toContain('changed after its approval');
    expect(b.has(chapter('ch02'))).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-plan#Approve a plan#Book without a plan]]
  it('is asked for by no gate', async () => {
    const b = await newBook();
    b.set({ 'gates.early_access_chapters': 1 });
    await toStage(b, CH, 'final');
    await ok(b.run('advance', '--book'));
    expect((await b.run('flow')).out).not.toMatch(/\bplan\b/);
  });
});

describe('chapters from the plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Chapters from the plan#New book]]
  it('are created in their places, and a second run changes nothing', async () => {
    const b = await newBook();
    b.write('notes/retry.md', '---\ntype: Idea\n---\n# Bounded retry\n');
    const ids = ['ch01', 'ch02', 'ch03', 'ch04', 'ch05', 'ch06', 'ch07', 'ch08', 'ch09'];
    const rows = ids.map((id, i) => row(id, { builds: i ? ids[i - 1]! : '', ...(id === 'ch02' ? { introduces: 'bounded retry, other' } : {}) }));
    await planned(b, '## part1: One\n', ...rows.slice(0, 4), '## part2: Two\n', ...rows.slice(4));
    await ok(b.run('plan', '--apply'));
    expect(order(b)).toEqual([CH, 'part1', ...ids.slice(0, 4), 'part2', ...ids.slice(4)]);
    expect(b.data(chapter('ch05'))).toMatchObject({ stage: 'idea', promise: 'The reader can use ch05.' });
    expect(b.read(chapter('ch02'))).toContain('builds_on:: [[manuscript/ch01]]');
    expect(b.read(chapter('ch02'))).toContain('introduces:: [[notes/retry]]');
    const check = await b.run('check');
    expect(check.out).toContain(`${CH} is not planned`);
    expect(check.code).toBe(0);
    const before = hashes(b.dir);
    expect((await ok(b.run('plan', '--apply'))).out).toContain('nothing to create');
    expect(hashes(b.dir)).toEqual(before);
    // The links stand where a draft does not vanish behind them.
    await toStage(b, 'ch02', 'alpha');
  });

  // @tg: verifies:: [[openspec:book-plan#Chapters from the plan#Chapter left out]]
  it('leave an unplanned chapter where it is', async () => {
    const b = await newBook();
    await ok(b.run('add', 'extra'));
    await planned(b, first, row('ch02'));
    const r = await ok(b.run('plan', '--apply'));
    expect(r.out).toContain('extra is not planned');
    expect(order(b)).toEqual([CH, 'ch02', 'extra']);
    expect(b.has(chapter('extra'))).toBe(true);
  });

  // @tg: verifies:: [[openspec:book-plan#Chapters from the plan#File without a history]]
  it('stop before anything is written when a file is in the way', async () => {
    const b = await newBook();
    await planned(b, first, row('ch02'), row('ch03'));
    b.write(chapter('ch03'), '# Mine\n');
    const before = bookState(b);
    const r = await b.run('plan', '--apply');
    expect(r.code).toBe(1);
    expect(r.out).toContain('`book add ch03`');
    expect(bookState(b)).toEqual(before);
  });

  it('put front and back matter into its own part of the list', async () => {
    const b = await newBook();
    b.write('manuscript/Book.txt', `{frontmatter}\n{mainmatter}\n${CH}.md\n{backmatter}\n`);
    await ok(b.run('sync'));
    await planned(b, row('preface').replace('\n- promise', '\n- role: preface\n- promise'), first, row('ch02'), row('app-a').replace('\n- promise', '\n- role: appendix\n- promise'));
    await ok(b.run('plan', '--apply'));
    expect(b.read('manuscript/Book.txt').trim().split('\n')).toEqual(['{frontmatter}', 'preface.md', '{mainmatter}', `${CH}.md`, 'ch02.md', '{backmatter}', 'app-a.md']);
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('order from the plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Order from the plan#Order changed by hand]]
  it('does not undo an order the author changed', async () => {
    const b = await newBook();
    await planned(b, first, row('ch02'), row('ch03'));
    await ok(b.run('plan', '--apply'));
    b.write('manuscript/Book.txt', `${CH}.md\nch03.md\nch02.md\n`);
    await ok(b.run('sync'));
    const r = await ok(b.run('plan', '--apply'));
    expect(order(b)).toEqual([CH, 'ch03', 'ch02']);
    expect(r.out).toMatch(/the order differs from the plan: ch0[23]/);
    expect(r.out).toContain('--apply --order');
  });

  // @tg: verifies:: [[openspec:book-plan#Order from the plan#Move as planned]]
  it('moves planned files with --order and keeps the others behind theirs', async () => {
    const b = await newBook();
    for (const id of ['ch02', 'ch03', 'ch04', 'ch05']) await ok(b.run('add', id, '--title', `About ${id}`));
    await ok(b.run('add', 'glossary', '--role', 'glossary', '--after', 'ch04'));
    await planned(b, first, row('ch02'), row('ch05'), row('ch03'), row('ch04'));
    await ok(b.run('plan', '--apply', '--order'));
    expect(order(b)).toEqual([CH, 'ch02', 'ch05', 'ch03', 'ch04', 'glossary']);
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('a book that differs from its plan', () => {
  // @tg: verifies:: [[openspec:book-plan#Book and plan drift apart#Promise rewritten]]
  it('gets a warning with both promises', async () => {
    const b = await newBook();
    await planned(b, first, row('ch02'));
    await ok(b.run('plan', '--apply'));
    b.write(chapter('ch02'), setFront(b.read(chapter('ch02')), { promise: 'The reader can do more.' }));
    const r = await ok(b.run('check'));
    expect(r.out).toContain('the promise is "The reader can do more.", the plan says "The reader can use ch02."');
    b.write(PLAN, `${b.read(PLAN)}\nA remark.\n`);
    expect((await ok(b.run('check'))).out).not.toContain('the plan says');
  });
});

describe('a plan in the next steps', () => {
  const steps = async (b: Book) => (JSON.parse((await ok(b.run('next', '--json'))).out) as { steps: { id: string; actor: string; command: string; optional?: boolean }[] }).steps;

  // @tg: verifies:: [[openspec:book-plan#Plan in the next steps#New assisted book]]
  it('is offered in a new book with agents', async () => {
    const b = await agentBook();
    const all = await steps(b);
    expect(all.find((s) => s.command === 'book plan')).toMatchObject({ actor: 'agent', optional: true });
    expect(all.some((s) => s.command === 'book check')).toBe(true);
    const manual = await newBook();
    expect((await steps(manual)).some((s) => s.command.includes('plan'))).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-plan#Plan in the next steps#Approved and not applied]]
  it('names the approval, then the chapters to create', async () => {
    const b = await newBook();
    b.write(PLAN, plan(first, ...['ch02', 'ch03', 'ch04', 'ch05'].map((id) => row(id))));
    expect((await steps(b)).find((s) => s.command === 'book approve --plan')).toMatchObject({ actor: 'author', optional: true });
    await ok(b.yes('approve', '--plan'));
    expect((await steps(b)).find((s) => s.command === 'book plan --apply')).toMatchObject({ actor: 'tool' });
    await ok(b.run('plan', '--apply'));
    expect((await steps(b)).some((s) => s.command.includes('plan'))).toBe(false);
  });

  // @tg: verifies:: [[openspec:book-plan#Plan in the next steps#Book in progress without a plan]]
  it('is not mentioned once a chapter is in work', async () => {
    const b = await agentBook();
    await toStage(b, CH, 'draft');
    writeBody(b, CH);
    expect((await steps(b)).some((s) => s.command.includes('plan'))).toBe(false);
  });
});
