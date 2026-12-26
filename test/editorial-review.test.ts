import { describe, expect, it } from 'vitest';
import { agentBook, edits, findings, found } from './agent.js';
import { chapter, hashes, ok, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work untill a worker is ready.\n\nThe worker takes one item and then asks for the next one. It is fast.';

async function written(replies = {}, body = TEXT) {
  const b = await agentBook({ replies });
  writeBody(b, CH, body);
  return b;
}

const reviews = (b: Book) =>
  Object.keys(hashes(b.dir)).filter((f) => /^reviews\/[^/]+\.md$/.test(f)).sort();
const review = (b: Book, role: string) => b.read(reviews(b).find((f) => f.includes(`-${role}-`))!);
const ids = (text: string) => [...text.matchAll(/finding: "([^"]+)"/g)].map((m) => m[1]!);
const statusOf = (text: string) => [...text.matchAll(/status: "(open|accepted|deferred|rejected|done)"/g)].map((m) => m[1]!);
const second = async (b: Book, title = 'Second') => {
  await ok(b.run('add', '02-second', '--title', title));
  writeBody(b, '02-second', 'A second queue is called a backlog here. Work waits in it.');
};

describe('reviewer roles', () => {
  // @tg: verifies:: [[openspec:editorial-review#Reviewer roles#Copy editor stays in scope]]
  it('gives the copy editor its own scope and only the chapter and style', async () => {
    const b = await written({ copy: findings(found(CH, 'untill', { kind: 'typo', severity: 'minor' })) });
    await ok(b.run('review', CH, '--as', 'copy'));
    const call = b.agent.calls()[0]!;
    expect(call.prompt).toContain('Do not report anything about structure');
    expect(call.prompt).toContain('<file name="style.md">');
    expect(review(b, 'copy')).toContain('kind: "typo"');
    expect(ids(review(b, 'copy'))).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:editorial-review#Reviewer roles#Continuity over the book]]
  it('writes one continuity review that names both chapters', async () => {
    const b = await written({ continuity: findings(found(CH, 'A queue keeps work', { kind: 'consistency' }), found('02-second', 'called a backlog', { kind: 'consistency' })) });
    await second(b);
    await ok(b.run('review', '--book', '--as', 'continuity'));
    expect(reviews(b)).toHaveLength(1);
    const text = review(b, 'continuity');
    expect(text).toContain(`comments_on:: [[manuscript/${CH}]]`);
    expect(text).toContain('comments_on:: [[manuscript/02-second]]');
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('beta reader reads like a reader', () => {
  // @tg: verifies:: [[openspec:editorial-review#Beta reader reads like a reader#Later explanation]]
  it('gives the reader of a chapter nothing that comes later', async () => {
    const b = await written();
    await second(b);
    await ok(b.run('review', CH, '--as', 'beta'));
    const first = b.agent.calls()[0]!.prompt;
    expect(first).toContain(`<file name="${CH}.md">`);
    expect(first).not.toContain('backlog');
    await ok(b.run('review', '02-second', '--as', 'beta'));
    const later = b.agent.calls()[1]!.prompt;
    expect(later).toContain(`<file name="${CH}.md">`);
    expect(later).toContain('backlog');
  });

  // @tg: verifies:: [[openspec:editorial-review#Beta reader reads like a reader#Two audiences]]
  it('writes one review for each selected audience', async () => {
    const b = await written();
    b.set({ audiences: ['software-engineers', 'newcomers'] });
    await ok(b.run('review', CH, '--as', 'beta'));
    expect(reviews(b)).toHaveLength(2);
    expect(reviews(b).map((f) => b.read(f).match(/reads_as:: \[\[audiences\/([^\]]+)\]\]/)![1]).sort()).toEqual(['newcomers', 'software-engineers']);
  });
});

describe('findings', () => {
  // @tg: verifies:: [[openspec:editorial-review#Findings#Invented quote]]
  it('drops a finding whose quote is not in the chapter and shows the count', async () => {
    const b = await written({ technical: findings(found(CH, 'A stack keeps work'), found(CH, 'It is fast', { kind: 'accuracy' })) });
    const r = await ok(b.run('review', CH, '--as', 'technical'));
    expect(r.out).toContain('1 finding(s), 1 dropped');
    expect(review(b, 'technical')).not.toContain('A stack keeps work');
  });
});

describe('triage', () => {
  // @tg: verifies:: [[openspec:editorial-review#Triage#Rejected stays rejected]]
  it('does not raise a rejected finding again for the unchanged passage', async () => {
    const b = await written({ technical: findings(found(CH, 'It is fast', { kind: 'accuracy' })) });
    await ok(b.run('review', CH, '--as', 'technical'));
    const [id] = ids(review(b, 'technical'));
    const without = await b.yes('triage', CH, '--reject', id!);
    expect(without.code).toBe(1);
    expect(without.out).toContain('needs --reason');
    await ok(b.yes('triage', CH, '--reject', id!, '--reason', 'measured it'));
    const again = await ok(b.run('review', CH, '--as', 'technical', '--again'));
    expect(again.out).toContain('0 finding(s), 1 you rejected before');
  });

  // @tg: verifies:: [[openspec:editorial-review#Triage#Deferred major finding]]
  it('keeps a deferred major finding unsettled and the gate closed', async () => {
    const b = await written({ technical: findings(found(CH, 'It is fast', { kind: 'accuracy' })) });
    b.write(chapter(CH), b.read(chapter(CH)).replace('promise: ""', 'promise: The reader can use a queue.'));
    await ok(b.run('advance', CH));
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    await ok(b.run('advance', CH));
    await ok(b.run('review', CH, '--as', 'technical'));
    const [id] = ids(review(b, 'technical'));
    b.io.answers.push('d', 'q');
    await ok(b.yes('triage', CH));
    expect((await b.run('triage', CH, '--list')).out).toContain(`${id}  major accuracy, deferred`);
    const gate = await b.run('advance', CH);
    expect(gate.code).toBe(1);
    expect(gate.out).toContain('deferred, not done');
  });
});

describe('edit authority', () => {
  const four = findings(
    found(CH, 'untill', { kind: 'typo', severity: 'minor' }),
    found(CH, 'then asks for', { kind: 'clarity' }),
    found(CH, 'takes one item', { kind: 'structure' }),
    found(CH, 'It is fast', { kind: 'accuracy' }),
  );

  // @tg: verifies:: [[openspec:editorial-review#Edit authority#Factual finding]]
  it('leaves an accepted factual finding as a task of the author', async () => {
    const b = await written({ technical: four, rewriter: edits({ old: 'untill', new: 'until' }) });
    await ok(b.run('review', CH, '--as', 'technical'));
    const [, , structure, fact] = ids(review(b, 'technical'));
    await ok(b.yes('triage', CH, '--accept', `${structure},${fact}`));
    const r = await ok(b.run('apply', CH));
    expect(r.out).toContain('2 accepted finding(s) are yours to fix');
    expect(b.read(chapter(CH))).toContain('It is fast');
    expect(b.read(chapter(CH))).toContain('until a worker');
    expect((await b.run('triage', CH, '--list')).out).toContain(fact);
    await ok(b.yes('triage', CH, '--done', fact!));
    expect((await b.run('triage', CH, '--list')).out).not.toContain(fact);
  });

  // @tg: verifies:: [[openspec:editorial-review#Edit authority#Wording waits]]
  it('leaves an open wording finding alone', async () => {
    const b = await written({ clarity: findings(found(CH, 'then asks for')) });
    await ok(b.run('review', CH, '--as', 'clarity'));
    const text = b.read(chapter(CH));
    const r = await ok(b.run('apply', CH));
    expect(r.out).toContain('nothing applied');
    expect(r.out).toContain('1 finding(s) wait');
    expect(b.read(chapter(CH)).split('# ')[1]).toBe(text.split('# ')[1]);
  });
});

describe('reviewer and rewriter are separate', () => {
  // @tg: verifies:: [[openspec:editorial-review#Reviewer and rewriter are separate#Undo one change]]
  it('returns only the passage of the undone finding', async () => {
    const b = await written({ clarity: findings(found(CH, 'then asks for'), found(CH, 'It is fast')) });
    await ok(b.run('review', CH, '--as', 'clarity'));
    const [asks, fast] = ids(review(b, 'clarity'));
    await ok(b.yes('triage', CH, '--accept', `${asks},${fast}`));
    b.agent.set({ rewriter: edits({ finding: asks, old: 'then asks for', new: 'requests' }, { finding: fast, old: 'It is fast', new: 'It takes 2 ms' }) });
    await ok(b.run('apply', CH));
    expect(b.agent.calls().at(-1)!.role).toBe('rewriter');
    await ok(b.run('undo', CH, asks!));
    expect(b.read(chapter(CH))).toContain('and then asks for the next one. It takes 2 ms.');
    expect(statusOf(review(b, 'clarity'))).toEqual(['open', 'done']);
  });
});

describe('improvement loop', () => {
  async function inAlpha(replies: object) {
    const b = await written(replies);
    b.write(chapter(CH), b.read(chapter(CH)).replace('promise: ""', 'promise: The reader can use a queue.'));
    await ok(b.run('advance', CH));
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    await ok(b.run('advance', CH));
    return b;
  }

  // @tg: verifies:: [[openspec:editorial-review#Improvement loop#Waits for the author]]
  it('stops for triage and continues with the accepted findings', async () => {
    const b = await inAlpha({ technical: findings(found(CH, 'then asks for')), rewriter: edits({ old: 'then asks for', new: 'requests' }) });
    const r = await b.run('improve', CH);
    expect(r.code).toBe(3);
    expect(r.out).toContain(`1 finding(s) wait for you: run \`book triage ${CH}\``);
    await ok(b.yes('triage', CH, '--accept', ids(review(b, 'technical'))[0]!));
    const next = await ok(b.run('improve', CH));
    expect(next.out).toContain('applied 1');
    expect(next.out).toContain('ready for beta');
    await ok(b.run('advance', CH));
  });

  // @tg: verifies:: [[openspec:editorial-review#Improvement loop#Nothing new]]
  it('stops when a round finds only minor findings', async () => {
    const b = await inAlpha({ technical: findings(found(CH, 'It is fast', { kind: 'accuracy', severity: 'minor' })) });
    const r = await b.run('improve', CH, '--auto', 'wording');
    expect(b.agent.calls()).toHaveLength(1);
    expect(r.out).toContain('wait for you');
  });
});

describe('rounds that make it worse', () => {
  const dashes = (n: number) => ({ clarity: findings(found(CH, 'then asks for')), rewriter: edits({ old: 'then asks for', new: `${'— '.repeat(n)}asks for` }) });

  async function round(n: number) {
    const b = await written(dashes(n));
    await ok(b.run('review', CH, '--as', 'clarity'));
    await ok(b.yes('triage', CH, '--accept', ids(review(b, 'clarity'))[0]!));
    b.write(chapter(CH), b.read(chapter(CH)).replace('promise: ""', 'promise: x'));
    return { b, r: await b.run('improve', CH) };
  }

  // @tg: verifies:: [[openspec:editorial-review#Rounds that make it worse#Worse round]]
  it('reverts a round that pushes a measure over its limit', async () => {
    const { b, r } = await round(6);
    expect(r.code).toBe(1);
    expect(r.out).toContain('made it worse and was reverted: em_dashes: 0 -> 6');
    expect(b.read(chapter(CH))).toContain('and then asks for');
    expect(statusOf(review(b, 'clarity'))).toEqual(['open']);
  });

  // @tg: verifies:: [[openspec:editorial-review#Rounds that make it worse#Small rise within the limit]]
  it('keeps a rise within the limit and shows both values', async () => {
    const { b, r } = await round(1);
    expect(r.out).toContain('before: short_paragraphs 1; after: em_dashes 1, short_paragraphs 1');
    expect(b.read(chapter(CH))).toContain('— asks for');
  });
});

describe('reports', () => {
  // @tg: verifies:: [[openspec:editorial-review#Reports#Report only]]
  it('lists every open finding and leaves the manuscript alone', async () => {
    const b = await written({ clarity: findings(found(CH, 'then asks for'), found(CH, 'It is fast')) });
    await ok(b.run('review', CH, '--as', 'clarity'));
    const text = b.read(chapter(CH));
    const r = await ok(b.run('report', CH));
    for (const id of ids(review(b, 'clarity'))) expect(b.read(`reports/${CH}.md`)).toContain(id);
    expect(r.out).toContain('| clarity | 0 | 2 | 0 | 0 |');
    expect(b.read(chapter(CH)).split('# ')[1]).toBe(text.split('# ')[1]);
  });
});

describe('human reviews', () => {
  // @tg: verifies:: [[openspec:editorial-review#Human reviews#Reader feedback file]]
  it('imports five comments of a CSV file as five open findings of that person', async () => {
    const b = await written();
    b.write('feedback.csv', 'quote,comment\n"A queue keeps work",Which queue?\nIt is fast,"How fast, ""exactly""?"\n,Too short\nThe worker,Who is it?\nnot in the text,Kept anyway\n');
    const r = await ok(b.run('receive', CH, 'feedback.csv', '--by', 'Bea', '--as', 'beta'));
    expect(r.out).toContain('5 finding(s) by Bea');
    const text = review(b, 'beta');
    expect(statusOf(text)).toEqual(['open', 'open', 'open', 'open', 'open']);
    expect(text).toContain('reviewed_by:: [[reviews/reviewers/Bea]]');
    expect(text).toContain('not in the text');
    expect((await b.run('check')).code).toBe(0);
  });
});


describe('what may change without the author', () => {
  it('leaves code alone under an open wording finding', async () => {
    const b = await written({ clarity: findings(found(CH, 'It is fast')), rewriter: edits({ old: 'It is fast', new: 'It is `fast`' }) });
    await ok(b.run('review', CH, '--as', 'clarity'));
    const text = b.read(chapter(CH));
    const r = await b.run('apply', CH, '--auto', 'wording');
    expect(r.out).toContain('touches code');
    expect(b.read(chapter(CH))).toBe(text);
  });

  it('takes the leftover space with a removed sentence and undoes it exactly', async () => {
    const b = await written({ wording: findings(found(CH, 'It is fast', { kind: 'wording' })), rewriter: edits({ old: 'It is fast.', new: '' }) });
    await ok(b.run('review', CH, '--as', 'wording'));
    const text = b.read(chapter(CH));
    await ok(b.run('apply', CH, '--auto', 'wording'));
    expect(b.read(chapter(CH))).not.toMatch(/It is fast| +\n/);
    await ok(b.run('undo', CH, ids(review(b, 'wording'))[0]!));
    expect(b.read(chapter(CH)).split('# ')[1]).toBe(text.split('# ')[1]);
  });
});
