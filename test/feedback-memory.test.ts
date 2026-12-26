import { describe, expect, it } from 'vitest';
import { agentBook, findings, found } from './agent.js';
import { hashes, ok, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\nThe worker takes one item and then asks for another.';
const RULE = 'define a term at first use';

async function twoChapters(rules: [string, string]) {
  const b = await agentBook({
    replies: {
      clarity: [findings(found(CH, 'keeps work', { rule: rules[0] })), findings(found('02-second', 'takes one item', { rule: rules[1] }))],
    },
  });
  writeBody(b, CH, TEXT);
  await ok(b.run('add', '02-second'));
  writeBody(b, '02-second', TEXT);
  return b;
}

const ids = async (b: Book, id: string) => [...(await b.run('triage', id, '--list')).out.matchAll(/^ {2}(f-\w+)/gm)].map((m) => m[1]!);

async function accept(b: Book, id: string) {
  await ok(b.run('review', id, '--as', 'clarity'));
  return (await ok(b.yes('triage', id, '--accept', (await ids(b, id))[0]!))).out;
}

const lessons = (b: Book) => Object.keys(hashes(b.dir)).filter((f) => f.startsWith('notes/lessons/'));

describe('lessons', () => {
  // @tg: verifies:: [[openspec:feedback-memory#Lessons#Same problem twice]]
  it('proposes a lesson linked to both reviews', async () => {
    const b = await twoChapters([RULE, RULE]);
    await accept(b, CH);
    expect(lessons(b)).toEqual([]);
    expect(await accept(b, '02-second')).toContain('proposed a lesson');
    const note = b.read(lessons(b)[0]!);
    expect(note).toContain('status: proposed');
    expect(note.match(/learned_from:: \[\[reviews\//g)).toHaveLength(2);
    expect((await b.run('check')).code).toBe(0);
  });

  // @tg: verifies:: [[openspec:feedback-memory#Lessons#Same kind, different problems]]
  it('proposes none for two rules of one kind', async () => {
    const b = await twoChapters([RULE, 'show the code first']);
    await accept(b, CH);
    await accept(b, '02-second');
    expect(lessons(b)).toEqual([]);
  });
});

describe('lessons reach the next chapter', () => {
  // @tg: verifies:: [[openspec:feedback-memory#Lessons reach the next chapter#Next draft]]
  it('gives an adopted lesson to the drafting stage of a later chapter', async () => {
    const b = await twoChapters([RULE, RULE]);
    await accept(b, CH);
    await accept(b, '02-second');
    const name = lessons(b)[0]!.replace(/^.*\//, '').replace('.md', '');
    expect((await b.run('lesson', 'adopt', name)).code).toBe(3);
    await ok(b.yes('lesson', 'adopt', name));
    await ok(b.run('add', '03-third'));
    await toStage(b, '03-third', 'draft');
    b.agent.set({ draft: { data: { text: 'A third chapter.', questions: [] } } });
    await ok(b.run('draft', '03-third'));
    expect(b.agent.calls().at(-1)!.prompt).toContain(`- ${RULE}`);
  });
});

describe('rejections teach too', () => {
  // @tg: verifies:: [[openspec:feedback-memory#Rejections teach too#Third rejection]]
  it('suggests a rule that allows the pattern and changes no style file', async () => {
    const rule = 'no sentence fragments';
    const b = await agentBook({ replies: { clarity: findings(found(CH, 'keeps work', { rule }), found(CH, 'takes one item', { rule }), found(CH, 'asks for another', { rule })) } });
    writeBody(b, CH, TEXT);
    await ok(b.run('review', CH, '--as', 'clarity'));
    const [a, c, d] = await ids(b, CH);
    expect((await ok(b.yes('triage', CH, '--reject', `${a},${c}`, '--reason', 'on purpose'))).out).not.toContain('To allow it');
    const before = hashes(b.dir);
    const r = await ok(b.yes('triage', CH, '--reject', d!, '--reason', 'on purpose'));
    expect(r.out).toContain(`You rejected "${rule}" 3 times`);
    expect(Object.keys(hashes(b.dir)).filter((f) => f.startsWith('styles/'))).toEqual(Object.keys(before).filter((f) => f.startsWith('styles/')));
  });
});
