import { describe, expect, it } from 'vitest';
import { agentBook, findings, found, type Reply } from './agent.js';
import { chapter, hashes, ok, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const PLAN = 'notes/outlines/book-plan.md';
const PROPOSAL = 'proposal/book-proposal.md';
const OF_PLAN = 'proposal/review-of-plan.md';
const OF_PROPOSAL = 'proposal/review-of-proposal.md';

const reviewNote = (b: Book) => b.read(Object.keys(hashes(b.dir)).find((f) => /^reviews\/[^/]+\.md$/.test(f))!);
const state = (b: Book) => Object.fromEntries(Object.entries(hashes(b.dir)).filter(([f]) => !/^(\.book\/|proposal\/review-of)/.test(f)));

async function claims(reply: Reply = findings()) {
  const b = await agentBook({ replies: { facts: reply } });
  writeBody(b, CH, 'Queues lost 40 percent of jobs in 2019, says the survey. The worker takes one item.');
  return b;
}

describe('the fact checker', () => {
  // @tg: verifies:: [[openspec:fact-check#Sources of a fact check#Notes of the chapter]]
  it('reads the chapter with the notes it cites or that link to it, and no others', async () => {
    const b = await claims();
    writeBody(b, CH, 'Queues lost 40 percent of jobs [@survey2019].');
    b.write('notes/sources/survey2019.md', '# Survey\n\nIt found 14 percent.\n');
    b.write('notes/linked.md', `# Linked\n\nFor [[manuscript/${CH}]].\n`);
    b.write('notes/other.md', '# Other\n\nAbout nothing here.\n');
    const dry = await ok(b.run('review', CH, '--as', 'facts', '--dry-run'));
    expect(dry.out).toContain('notes/sources/survey2019.md');
    expect(b.agent.calls()).toEqual([]);
    const r = await ok(b.run('review', CH, '--as', 'facts'));
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('It found 14 percent.');
    expect(prompt).toContain('<file name="notes/linked.md">');
    expect(prompt).not.toContain('About nothing here.');
    expect(r.out).not.toContain('no note or source belongs');
  });

  // @tg: verifies:: [[openspec:fact-check#Sources of a fact check#Chapter without sources]]
  it('says so when the chapter has no source', async () => {
    const b = await claims();
    const r = await ok(b.run('review', CH, '--as', 'facts'));
    expect(b.agent.calls()[0]!.prompt).toContain('No note or source belongs to this chapter');
    expect(r.out).toContain('no note or source belongs to this chapter');
  });

  // @tg: verifies:: [[openspec:fact-check#Claims against sources#Claim without support]]
  it('reports only facts, and the tool never applies one', async () => {
    const b = await claims(findings(found(CH, '40 percent of jobs', { kind: 'citation' }), found(CH, 'takes one item', { kind: 'style' })));
    await ok(b.run('review', CH, '--as', 'facts'));
    expect(b.agent.calls()[0]!.args.join(' ')).toContain('"enum":["accuracy","citation","query"]');
    const note = reviewNote(b);
    expect(note).toMatch(/^role: facts$/m);
    expect(note).toContain('kind: "citation"');
    expect(note).not.toContain('kind: "style"');
    const before = b.read(chapter(CH));
    await b.run('apply', CH);
    expect(b.read(chapter(CH))).toBe(before);
    expect((await b.run('check')).code).toBe(0);
  });

  it('is recorded with the model that answered, not with a helper of Claude Code', async () => {
    const b = await claims({ ...findings(), usage: { 'small-helper': { costUSD: 0.0005 }, 'main-model': { costUSD: 0.04 } } });
    await ok(b.run('review', CH, '--as', 'facts'));
    expect(reviewNote(b)).toMatch(/^model: main-model$/m);
  });

  // @tg: verifies:: [[openspec:fact-check#Fact check on request#Gate without a fact check]]
  it('is suggested by no step and asked for by no gate', async () => {
    const b = await claims();
    expect((await ok(b.run('next', '--json'))).out).not.toContain('--as facts');
    expect((await ok(b.run('flow', '--json'))).out).not.toContain('"kind": "facts"');
  });
});

const objection = (quote: string, more: object = {}) => ({ quote, weight: 'weakens', objection: 'Anyone could say this.', question: 'What can you show?', ...more });
const says = (verdict: string, ...objections: object[]): Reply => ({ data: { verdict, reason: 'The need is only claimed.', objections } });

async function offered(reply: Reply | Reply[]) {
  const b = await agentBook({ replies: { acquisitions: reply } });
  b.write(PLAN, `---\ntype: Outline\n---\n# Plan\n\nplans:: [[manuscript/book]]\n\n### ${CH}: Introduction\n\n- promise: The reader can start.\n`);
  b.write(PROPOSAL, '---\nform: general\n---\n# Proposal: Test Book\n\n## The need\n\nEvery team needs queues.\n');
  b.write('notes/secret.md', '# Secret\n\nSales of a rival, for [[manuscript/book]].\n');
  return b;
}

describe('the acquisitions editor', () => {
  // @tg: verifies:: [[openspec:acquisitions-review#Objections to an offer#Objections to a proposal]]
  // @tg: verifies:: [[openspec:acquisitions-review#Only what a publisher sees#Fact left in a note]]
  it('reads the proposal alone and writes its objections, the deciding ones first', async () => {
    const b = await offered(says('ask for changes', objection(''), objection('Every team needs queues.', { weight: 'decides', objection: 'No reader is named. See [[nowhere]].' })));
    const before = state(b);
    const r = await ok(b.run('proposal', '--review'));
    expect(r.out).toContain('ask for changes: The need is only claimed.');
    const { prompt, role } = b.agent.calls()[0]!;
    expect(role).toBe('acquisitions');
    expect(prompt).toContain('Every team needs queues.');
    expect(prompt).not.toContain('Sales of a rival');
    const report = b.read(OF_PROPOSAL);
    expect(report.indexOf('No reader is named. See nowhere.')).toBeLessThan(report.indexOf('Anyone could say this.'));
    expect(report).toContain('> Every team needs queues.');
    expect(state(b)).toEqual(before);
    expect((await b.run('check')).out).not.toContain('review-of');
  });

  // @tg: verifies:: [[openspec:acquisitions-review#Objections to an offer#Objections to a plan]]
  it('reads the plan with the promise and the readers', async () => {
    const b = await offered(says('go on'));
    await ok(b.run('plan', '--review'));
    const { prompt } = b.agent.calls()[0]!;
    expect(prompt).toContain('The reader can start.');
    expect(prompt).toContain('<file name="promise.md">');
    expect(prompt).toContain('<file name="audience-software-engineers.md">');
    expect(b.read(OF_PLAN)).toContain('No objection.');
  });

  // @tg: verifies:: [[openspec:acquisitions-review#Objections to an offer#Nothing to read]]
  it('needs something to read', async () => {
    const b = await agentBook();
    for (const what of ['plan', 'proposal']) {
      const r = await b.run(what, '--review');
      expect(r.code).not.toBe(0);
      expect(r.out).toContain('there is no ');
    }
    expect(b.agent.calls()).toEqual([]);
  });

  // @tg: verifies:: [[openspec:acquisitions-review#Report of the objections#Quote that is not there]]
  it('drops an objection to words the text does not have', async () => {
    const b = await offered(says('decline', objection('Queues are the future.')));
    expect((await ok(b.run('proposal', '--review'))).out).toContain('1 dropped');
    expect(b.read(OF_PROPOSAL)).not.toContain('Anyone could say this.');
  });

  // @tg: verifies:: [[openspec:acquisitions-review#Report of the objections#Answers in the report]]
  it('keeps a report the author wrote into', async () => {
    const b = await offered([says('decline'), says('go on')]);
    await ok(b.run('proposal', '--review'));
    const mine = `${b.read(OF_PROPOSAL)}\nMy answer.\n`;
    b.write(OF_PROPOSAL, mine);
    await ok(b.run('proposal', '--review', '--again'));
    expect(b.read(OF_PROPOSAL)).toBe(mine);
    expect(b.data('proposal/review-of-proposal.proposal.md').verdict).toBe('go on');
  });

  // @tg: verifies:: [[openspec:acquisitions-review#Same text is not read twice#Second review]]
  it('runs again only for a changed text or on request', async () => {
    const b = await offered(says('decline'));
    await ok(b.run('proposal', '--review'));
    expect((await ok(b.run('proposal', '--review'))).out).toContain('a current review');
    expect(b.agent.calls()).toHaveLength(1);
    b.write(PROPOSAL, `${b.read(PROPOSAL)}\nTwo surveys show it.\n`);
    await ok(b.run('proposal', '--review'));
    expect(b.agent.calls()).toHaveLength(2);
  });

  it('does not mix with the other modes', async () => {
    const b = await offered(says('go on'));
    for (const args of [['proposal', '--review', '--check'], ['proposal', '--again'], ['proposal', '--review', '--section', 'The need'], ['plan', '--review', '--take'], ['plan', '--again'], ['plan', '--review', '--about', 'x']]) {
      expect((await b.run(...args)).out).toContain('usage:');
    }
    expect(b.agent.calls()).toEqual([]);
  });
});
