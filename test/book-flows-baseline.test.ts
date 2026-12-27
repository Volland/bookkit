// What a technical, self-published book showed in 0.2.0, recorded before the flows were added.
// A changed snapshot here is a changed promise to existing books, never a routine update.
import { describe, expect, it } from 'vitest';
import { sceneFile } from '../dist/diagrams/excalidraw.js';
import { fingerprint } from '../dist/history.js';
import { ROLES } from '../dist/agents/models.js';
import { instructions } from '../dist/agents/runner.js';
import { cleanText, normalized, proseText, searchable, wordCount } from '../dist/formats/markua.js';
import { setFront } from '../dist/markdown.js';
import { agentBook } from './agent.js';
import { chapter, finding, newBook, ok, review, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\nThe worker takes one item and then asks for another.';

/** The output without what differs between two runs. */
const plain = (b: Book, text: string): string =>
  text.replaceAll(b.dir, '<book>').replace(/\d{4}-\d\d-\d\d(T[\d:.]+Z)?/g, '<date>').replace(/\/(private\/)?(var|tmp)\/\S+/g, '<temp>');

/** Since the book has a plan, `book next` also offers one in a new book with agents. Nothing else may differ. */
const withoutPlan = (text: string): string =>
  text
    .replace(/,?\n {4}\{\n(?: {6}.*\n)*? {6}"command": "book plan",\n(?: {6}.*\n)*? {4}\}/g, '')
    .replace(/^ {2}book {2}agent \(optional\): book plan .*\n/gm, '');

const show = async (b: Book, ...argv: string[]): Promise<string> => {
  const r = await b.run(...argv);
  return withoutPlan(plain(b, `$ book ${argv.join(' ')}\n${r.out}\nexit ${r.code}`));
};

/** Set a stage as if the file had come there. */
function put(b: Book, stage: string, target = chapter(CH)): void {
  b.write(target, setFront(b.read(target), { stage }));
  b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: target.endsWith('book.md') ? 'book' : target, to: stage })}\n`);
}

const STAGES = ['idea', 'outline', 'draft', 'alpha', 'beta', 'editorial'];

describe('steps and gates of 0.2.0', () => {
  for (const workflow of ['manual', 'assisted', 'editor', 'assisted-editor']) {
    it(`are the same at every stage with the workflow ${workflow}`, async () => {
      const b = await agentBook({ workflow, args: ['--beta-reviewer', 'Bea', ...(workflow === 'editor' ? ['--editorial-reviewer', 'Ann'] : [])] });
      await ok(b.run('add', '90-glossary', '--role', 'glossary', '--matter', 'back'));
      const out: string[] = [];
      for (const stage of STAGES) {
        put(b, stage);
        out.push(`## ${stage}`, await show(b, 'next', '--json'), await show(b, 'status'), await show(b, 'advance', CH));
      }
      expect(out.join('\n\n')).toMatchSnapshot();
    }, 60_000);
  }

  it('name every reason a gate stays closed', async () => {
    const b = await agentBook({ workflow: 'manual' });
    const out: string[] = [];
    put(b, 'outline');
    await ok(b.yes('approve', CH));
    b.write(`notes/outlines/${CH}-outline.md`, `${b.read(`notes/outlines/${CH}-outline.md`)}\n- changed\n`);
    out.push(await show(b, 'advance', CH));

    b.set({ 'gates.min_words': 500 });
    b.write('code/q.py', '# ANCHOR: take\ndef take():\n    return 1\n# ANCHOR_END: take\n');
    b.write('notes/listings/take.md', `---\ntype: Listing\nsource: code/q.py\nrun: python3 code/q.py\n---\n# Take\n\nappears_in:: [[manuscript/${CH}]]\n`);
    writeBody(b, CH, `${TEXT}\n\nTODO a gap.\n\n%% snippet: q.py#nope\n\n%% snippet: q.py#take\n\`\`\`python\nold\n\`\`\``);
    put(b, 'draft');
    out.push(await show(b, 'advance', CH), await show(b, 'next'));

    b.write('notes/listings/take.md', '---\ntype: Note\n---\n# Take\n');
    writeBody(b, CH, TEXT);
    put(b, 'alpha');
    await ok(b.run('review', CH, '--as', 'technical', '--by', 'Tess'));
    out.push(await show(b, 'advance', CH), await show(b, 'next'));
    await review(b, CH, 'technical', 'Tom', [finding(CH, 'kind: accuracy, severity: major, status: open, finding: f-1, quote: "keeps work"'), finding(CH, 'kind: code, severity: blocker, status: rejected, finding: f-2, quote: "one item"')]);
    out.push(await show(b, 'advance', CH), await show(b, 'next'));

    put(b, 'beta');
    await review(b, CH, 'beta', 'Test Author');
    b.write('audiences/newcomers.md', b.read('audiences/software-engineers.md').replace('priority: primary', 'priority: secondary'));
    await ok(b.run('review', CH, '--as', 'beta', '--by', 'Nia', '--reader', 'newcomers'));
    await ok(b.yes('review', `${CH}-beta-nia-1`, '--finish'));
    out.push(await show(b, 'advance', CH));

    put(b, 'editorial');
    await review(b, CH, 'editorial', 'Ed');
    await ok(b.yes('approve', CH));
    writeBody(b, CH, `${TEXT}\n\nI hope this helps with the queue.`);
    out.push(await show(b, 'advance', CH), await show(b, 'next'));
    out.push(await show(b, 'wording', CH));
    // Agents may read a manual book; what they write does not stand in for the person.
    await ok(b.yes('triage', CH, '--done', 'f-1'));
    out.push(await show(b, 'next'));
    for (const role of ['clarity', 'copy']) await ok(b.run('review', CH, '--as', role));
    out.push(await show(b, 'advance', CH));
    await ok(b.yes('advance', CH, '--force', '--reason', 'tried it out'));
    out.push(await show(b, 'status'));
    b.write('figures/map.md', '---\ntype: Figure\n---\n# map\n\nborrows_from:: [[notes/sources/kleppmann]] {permission: requested}\n');
    put(b, 'complete', 'manuscript/book.md');
    out.push(await show(b, 'advance', '--book'));
    expect(out.join('\n\n')).toMatchSnapshot();
  }, 60_000);

  it('are the same for the book', async () => {
    const b = await newBook();
    b.set({ 'gates.early_access_chapters': 1 });
    writeBody(b, CH, TEXT);
    const out: string[] = [];
    const state = async (title: string) => void out.push(`## ${title}`, await show(b, 'next', '--json'), await show(b, 'advance', '--book'));
    put(b, 'alpha');
    await state('no chapter ready');
    put(b, 'beta');
    out.push(await show(b, 'next', '--json'));
    put(b, 'early-access', 'manuscript/book.md');
    await state('early access');
    put(b, 'editorial');
    await review(b, CH, 'editorial', 'Ed');
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    out.push(await show(b, 'next', '--json'));
    put(b, 'complete', 'manuscript/book.md');
    await state('complete');
    put(b, 'production', 'manuscript/book.md');
    await state('production');
    put(b, 'published', 'manuscript/book.md');
    await state('published');
    out.push(await show(b, 'status'));
    expect(out.join('\n\n')).toMatchSnapshot();
  }, 120_000);
});

/** New since, or told about the plan of the book. */
const LATER = ['plan', 'proposal', 'outline', 'draft', 'facts', 'acquisitions', 'interview'];

describe('roles of 0.2.0', () => {
  it('are told the same without layers', async () => {
    const b = await newBook();
    expect(Object.fromEntries(ROLES.filter((r) => !LATER.includes(r)).map((r) => { const { text, model } = instructions(b.dir, r); return [r, { model, text }]; }))).toMatchSnapshot();
  });
});

describe('texts of 0.2.0', () => {
  const SAMPLE = `---
type: BookChapter
stage: beta
---
# Queues {#queues}

appears_in:: [[notes/a]]

A queue keeps **work** until a [[notes/worker|worker]] is ready.
It   has \`two  spaces\`.

%% a note to myself

A> An aside, in Markua.

{title: "A listing"}
\`\`\`python
def take(queue):
    return   queue.pop()
\`\`\`

%%
hidden
%%

| a | b |
|---|---|
| 1 | 2 |

## Links

- grows_into:: [[notes/b]]
`;

  it('count and read as before', async () => {
    const b = await newBook();
    b.write('figures/queue.excalidraw', sceneFile([{ type: 'rectangle', x: 0, y: 0, width: 160, height: 64 }], 'test'));
    const drawn = `${SAMPLE}\n## After\n\n![A queue](images/queue.png)\n`;
    expect({
      words: wordCount(SAMPLE), clean: cleanText(SAMPLE), normalized: normalized(SAMPLE), prose: proseText(SAMPLE), searchable: searchable(SAMPLE),
      fingerprint: fingerprint(b.dir, SAMPLE), withFigure: fingerprint(b.dir, drawn), oldRules: fingerprint(b.dir, drawn, 'v1'),
    }).toMatchSnapshot();
  });
});
