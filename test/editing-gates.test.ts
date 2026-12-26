import { describe, expect, it } from 'vitest';
import { agentBook, edits, findings, found } from './agent.js';
import { chapter, newBook, ok, review, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\nThe worker takes one item and then asks for another.';

/** A chapter in editorial, approved, so only the editorial review and wording are open. */
async function inEditorial(replies = {}, workflow = 'assisted') {
  const b = await agentBook({ replies, workflow });
  writeBody(b, CH, TEXT);
  b.write(chapter(CH), b.read(chapter(CH)).replace(/^stage: \w+$/m, 'stage: editorial'));
  b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: chapter(CH), to: 'editorial' })}\n`);
  return b;
}

const approve = (b: Book) => ok(b.yes('approve', CH));
const advance = (b: Book) => b.run('advance', CH);
const ids = async (b: Book) => [...(await b.run('triage', CH, '--list')).out.matchAll(/^ {2}(f-\w+)/gm)].map((m) => m[1]!);
const accept = async (b: Book) => ok(b.yes('triage', CH, '--accept', (await ids(b)).join(',')));

describe('wording condition', () => {
  // @tg: verifies:: [[openspec:stage-gates#Wording condition#Wording over the limit]]
  it('names each measure over its limit', async () => {
    const b = await newBook();
    writeBody(b, CH, TEXT);
    await toStage(b, CH, 'editorial');
    writeBody(b, CH, `${TEXT}\n\nI hope this helps — really — you — see — it — now.`);
    await review(b, CH, 'editorial', 'Ed');
    await approve(b);
    const r = await advance(b);
    expect(r.code).toBe(1);
    expect(r.out).toContain('wording: chat_leftovers: 1');
    expect(r.out).toContain('wording: em_dashes: 5/1k over 4');
    expect(r.out).not.toContain('review');
  });
});

describe('applied changes keep a review current', () => {
  // @tg: verifies:: [[openspec:stage-gates#Applied changes keep a review current#Own findings applied]]
  it('still counts the review whose changes were applied', async () => {
    const b = await inEditorial({ clarity: findings(found(CH, 'keeps work')), rewriter: edits({ old: 'keeps work', new: 'holds work' }) });
    await ok(b.run('review', CH, '--as', 'clarity'));
    await accept(b);
    await ok(b.run('apply', CH));
    await ok(b.run('review', CH, '--as', 'copy'));
    await approve(b);
    await ok(advance(b));
  });

  // @tg: verifies:: [[openspec:stage-gates#Applied changes keep a review current#Wording fixed after the editor]]
  it('still counts the editor after the wording editor changed words', async () => {
    const b = await inEditorial({ wording: findings(found(CH, 'keeps work', { kind: 'wording' })), rewriter: edits({ old: 'keeps work', new: 'holds work' }) }, 'assisted-editor');
    await review(b, CH, 'editorial', 'Ann');
    await ok(b.run('review', CH, '--as', 'wording'));
    await ok(b.run('apply', CH, '--auto', 'wording'));
    expect(b.read(chapter(CH))).toContain('holds work');
    await approve(b);
    await ok(advance(b));
  });

  // @tg: verifies:: [[openspec:stage-gates#Applied changes keep a review current#Changed by hand as well]]
  it('is stale after a change by hand', async () => {
    const b = await inEditorial({ wording: findings(found(CH, 'keeps work', { kind: 'wording' })), rewriter: edits({ old: 'keeps work', new: 'holds work' }) }, 'assisted-editor');
    await review(b, CH, 'editorial', 'Ann');
    await ok(b.run('review', CH, '--as', 'wording'));
    await ok(b.run('apply', CH, '--auto', 'wording'));
    b.write(chapter(CH), b.read(chapter(CH)).replace('one item', 'one thing'));
    await approve(b);
    const r = await advance(b);
    expect(r.code).toBe(1);
    expect(r.out).toContain('is stale: the text changed');
  });
});

describe('editorial review by agents', () => {
  // @tg: verifies:: [[openspec:stage-gates#Editorial review by agents#Copy review missing]]
  it('needs a copy review beside the clarity review', async () => {
    const b = await inEditorial();
    await ok(b.run('review', CH, '--as', 'clarity'));
    await approve(b);
    const r = await advance(b);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no copy review');
  });

  // @tg: verifies:: [[openspec:stage-gates#Editorial review by agents#Copy review came too early]]
  it('asks for the copy review again after a clarity change', async () => {
    const b = await inEditorial({ clarity: findings(found(CH, 'keeps work')), rewriter: edits({ old: 'keeps work', new: 'holds work' }) });
    await ok(b.run('review', CH, '--as', 'copy'));
    await ok(b.run('review', CH, '--as', 'clarity'));
    await accept(b);
    await ok(b.run('apply', CH));
    await approve(b);
    const r = await advance(b);
    expect(r.code).toBe(1);
    expect(r.out).toContain('read the text before the last clarity change');
    await ok(b.run('review', CH, '--as', 'copy', '--again'));
    await ok(advance(b));
  });

  // @tg: verifies:: [[openspec:stage-gates#Editorial review by agents#Person did it all]]
  it('takes one editorial review of a person for both', async () => {
    const b = await inEditorial();
    await review(b, CH, 'editorial', 'Ed');
    await approve(b);
    await ok(advance(b));
    expect(b.agent.calls()).toEqual([]);
  });
});

describe('reviewer condition', () => {
  // @tg: verifies:: [[openspec:stage-gates#Reviewer condition#Agent instead of the editor]]
  it('does not count an agent where the workflow names a person', async () => {
    const b = await inEditorial({}, 'assisted-editor');
    await ok(b.run('review', CH, '--as', 'clarity'));
    await ok(b.run('review', CH, '--as', 'copy'));
    await approve(b);
    const r = await advance(b);
    expect(r.code).toBe(1);
    expect(r.out).toContain('no editorial review by a person');
  });

  // @tg: verifies:: [[openspec:stage-gates#Reviewer condition#Person instead of an agent]]
  it('counts a person where the workflow names an agent', async () => {
    const b = await agentBook();
    writeBody(b, CH, TEXT);
    b.write(chapter(CH), b.read(chapter(CH)).replace(/^stage: \w+$/m, 'stage: beta'));
    b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: chapter(CH), to: 'beta' })}\n`);
    await review(b, CH, 'beta', 'Bea', []);
    await ok(advance(b));
  });
});


describe('each workflow from draft to final', () => {
  for (const workflow of ['manual', 'assisted', 'editor', 'assisted-editor']) {
    it(`passes every gate with the ${workflow} workflow`, async () => {
      const agents = workflow.startsWith('assisted');
      const b = await agentBook({ workflow });
      await toStage(b, CH, 'draft');
      // Real prose in a shape the wording limits accept: varied openings, several sentences a paragraph.
      const openers = ['A', 'Each', 'One', 'Every', 'That', 'Our', 'Some', 'Another', 'No', 'Any'];
      const line = (i: number) => `${openers[i % openers.length]} worker number ${i} takes one item from the queue.`;
      writeBody(b, CH, Array.from({ length: 30 }, (_, p) => [0, 1, 2, 3].map((i) => line(p * 4 + i + p)).join(' ')).join('\n\n'));
      await ok(advance(b)); // alpha
      if (agents) await ok(b.run('review', CH, '--as', 'technical'));
      else await review(b, CH, 'technical', 'Test Author');
      await ok(advance(b)); // beta
      if (agents) await ok(b.run('review', CH, '--as', 'beta'));
      else await review(b, CH, 'beta', 'Bea', []);
      await ok(advance(b)); // editorial
      if (workflow === 'assisted') {
        await ok(b.run('review', CH, '--as', 'clarity'));
        await ok(b.run('review', CH, '--as', 'copy'));
      } else if (workflow === 'manual') await review(b, CH, 'editorial', 'Ed');
      else {
        await ok(b.run('send', CH, '--to', 'Ann', '--as', 'editorial'));
        b.write('ann.csv', 'quote,comment,severity\nnumber 1 takes,Which worker?,minor\n');
        await ok(b.run('receive', CH, 'ann.csv', '--by', 'Ann', '--as', 'editorial'));
        await ok(b.yes('triage', CH, '--done', (await ids(b)).join(',')));
        await ok(b.yes('review', `${CH}-editorial-ann-1`, '--finish'));
      }
      await approve(b);
      await ok(advance(b));
      expect(b.data(chapter(CH)).stage).toBe('final');
      expect(b.agent.calls().length > 0).toBe(agents);
    });
  }
});
