import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { measure, failures } from '../dist/checks/wording.js';
import { mergeStyles } from '../dist/profiles.js';
import { newBook, temp, writeBody, chapter } from './helpers.js';

const CH = '01-introduction';
const style = (limits: Record<string, number> = {}, banned: string[] = [], allow: string[] = []) => ({
  limits: Object.fromEntries(Object.entries(limits).map(([k, value]) => [k, { value, style: 's', file: 's.md' }])),
  banned: banned.map((word) => ({ word, style: 's', file: 's.md' })),
  allow,
});
const count = (text: string, name: string, s = style()) => measure(text, s).measures.find((m) => m.name === name)!.count;

/** A made-up sample for each measure. */
const SAMPLES: Record<string, string> = {
  chat_leftovers: 'I hope this helps with the queue.',
  em_dashes: 'The queue — the long one — waits.',
  contrast_formulas: 'A queue is not a list; it is a promise.',
  aphorisms: 'The queue remembers the work; the worker forgets the queue.',
  stock_phrases: "It's worth noting that the queue grows.",
  instant_answers: 'Why does it grow? Because the worker is slow.',
  filler_links: 'Needless to say the queue grows.',
  this_openers: 'This means the queue grows.',
  triplets: 'We measured latency, throughput and cost.',
  doubled_sentences: 'The worker takes one item and then asks for the next.\n\nThe worker takes one item and then asks for the next.',
  repeated_openers: 'The queue grows fast. The queue shrinks later. The queue stops at night.',
  question_runs: 'Who reads it? Who writes it? Who keeps it?',
  mirrored_pairs: 'We push items in. We pull items out.',
  short_paragraphs: 'One sentence alone here.\n\nAnother sentence alone here.',
  banned_words: 'We leverage the queue.',
};

describe('measured habits', () => {
  it('finds each habit in a made-up sample', () => {
    for (const [name, text] of Object.entries(SAMPLES)) expect(count(text, name, style({}, ['leverage'])), name).toBeGreaterThan(0);
  });

  // @tg: verifies:: [[openspec:wording-gate#Measured habits#Code is not prose]]
  it('counts nothing in listings, inline code, front matter, comments and graph lines', () => {
    const text = '---\nnote: a — b\n---\n# Title — here\n\n```text\nx — y\n```\n\nRun `a — b` now.\n\n%% remember — this\n\nrelies_on:: [[Idea — one]]\n\n| a — b |\n';
    expect(count(text, 'em_dashes')).toBe(0);
  });

  // @tg: verifies:: [[openspec:wording-gate#Measured habits#Over the limit]]
  it('fails a chapter with twice the allowed em dashes and lists every place', async () => {
    const b = await newBook();
    writeBody(b, CH, Array.from({ length: 8 }, (_, i) => `Item ${i} waits — for a while. The worker takes it later.`).join('\n\n'));
    const r = await b.run('wording', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('✗ em_dashes: 8 (8, limit 4)');
    expect(r.out.match(/manuscript\/01-introduction\.md:\d+  —/g)).toHaveLength(8);
  });
});

describe('habits to read', () => {
  // @tg: verifies:: [[openspec:wording-gate#Habits to read#Recap listed]]
  it('lists a recap and passes', async () => {
    const b = await newBook();
    writeBody(b, CH, 'As we saw, a queue keeps work. The worker takes it when it can.');
    const r = await b.run('wording', CH);
    expect(r.code).toBe(0);
    expect(r.out).toContain('recaps, for you to read');
    expect(r.out).toContain('As we saw');
  });
});

describe('blockers and densities', () => {
  // @tg: verifies:: [[openspec:wording-gate#Blockers and densities#Chat leftover]]
  it('fails on one chat leftover whatever the other values are', () => {
    const w = measure('I hope this helps. The queue is long and the worker is slow today.', style());
    expect(w.ok).toBe(false);
    expect(failures(w)).toEqual(['chat_leftovers: 1']);
  });

  // @tg: verifies:: [[openspec:wording-gate#Blockers and densities#Private word list]]
  it('fails on a word the own style bans and names the file', async () => {
    const b = await newBook();
    b.write('styles/mine.md', '---\ntype: StyleGuide\nbanned: [leverage]\n---\n# Mine\n');
    b.set({ styles: ['technical', 'mine'] });
    writeBody(b, CH, 'We leverage the queue. The worker takes one item at a time.');
    const r = await b.run('wording', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('styles/mine.md');
    // The shipped styles carry no word list.
    for (const f of readdirSync('styles')) expect(readFileSync(join('styles', f), 'utf8')).not.toMatch(/^banned:/m);
    expect(mergeStyles(b.dir, ['technical']).banned).toEqual([]);
  });
});

describe('calibrated to the author', () => {
  // @tg: verifies:: [[openspec:wording-gate#Calibrated to the author#Own baseline]]
  it('proposes a style with the measured limits and does not apply it', async () => {
    const b = await newBook();
    writeBody(b, CH, 'The queue — the long one — waits. The worker is slow today.');
    const config = b.read('book.config.yaml');
    const r = await b.run('wording', CH, '--baseline');
    expect(r.code).toBe(0);
    expect(b.read(`styles/baseline-${CH}.md`)).toContain('em_dashes: 2');
    expect(b.read('book.config.yaml')).toBe(config);
    expect(b.data(chapter(CH)).stage).toBe('idea');
  });
});

describe('same counting rules as the original script', () => {
  const script = process.env.BOOKKIT_AI_TELLS ?? join(process.env.HOME ?? '', 'Documents/publishing/manning/pavlyshyn/misc/ai-tells.py');
  const reference = process.env.BOOKKIT_REFERENCE;

  // The script and the chapters are the author's and private, so this runs only where both are.
  // @tg: verifies:: [[openspec:wording-gate#Same counting rules as the original script#Plain paragraphs]]
  it.skipIf(!existsSync(script) || !reference)('gives the counts of the script on plain paragraphs of the reference chapters', () => {
    const manuscript = join(reference!, 'manuscript');
    // Paragraphs without any markup, which AsciiDoc and Markua read the same way.
    const plain = readdirSync(manuscript)
      .filter((f) => /\.(md|markua|txt)$/.test(f) && f !== 'Book.txt')
      .flatMap((f) => readFileSync(join(manuscript, f), 'utf8').replace(/^(```|~~~)[\s\S]*?^\1/gm, '').split(/\n\s*\n/))
      .filter((block) => block.trim() && block.split('\n').every((l) => /^[\p{L}"“(]/u.test(l) && !/[`*_[\]{}<>|%#]|::|^(NOTE|TIP|WARNING):/.test(l)));
    expect(plain.length).toBeGreaterThan(20);
    const file = join(temp(), 'plain.adoc');
    writeFileSync(file, `${plain.join('\n\n')}\n`);
    const driver = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("tells", sys.argv[1])
tells = importlib.util.module_from_spec(spec); spec.loader.exec_module(tells)
words, hits, shapes, _ = tells.scan(sys.argv[2], list(tells.PATTERNS))
out = {k: len(v) for k, v in hits.items()}
out.update({k: len(v) for k, v in shapes.items()})
print(json.dumps({"counts": out, "words": words, "banned": tells.PATTERNS["banned_word"][0]}))
`;
    const py = JSON.parse(execFileSync('python3', ['-c', driver, script, file], { encoding: 'utf8' })) as { counts: Record<string, number>; words: number; banned: string };
    // The word list is the publisher's, so it is read from the script and given to the tool as a style would.
    const ours = measure(readFileSync(file, 'utf8'), style({}, [`/${py.banned.replace('(?i)', '')}/`]));
    const names: Record<string, string> = {
      chat_leftovers: 'chat_leftover', banned_words: 'banned_word', em_dashes: 'emdash', contrast_formulas: 'not_x_but_y', aphorisms: 'aphorism',
      stock_phrases: 'stock_phrase', instant_answers: 'question_answer', this_openers: 'this_is_opener', filler_links: 'filler_link',
      doubled_sentences: 'doubled_sentence', repeated_openers: 'same_opener_run', question_runs: 'question_run', mirrored_pairs: 'mirror_pair', short_paragraphs: 'one_sentence_para',
    };
    expect(Object.fromEntries(Object.keys(names).map((k) => [k, ours.measures.find((m) => m.name === k)!.count]))).toEqual(
      Object.fromEntries(Object.entries(names).map(([k, v]) => [k, py.counts[v]])),
    );
    for (const [k, v] of [['signposts', 'signpost'], ['recaps', 'recap'], ['verdict_lines', 'verdict_line']]) {
      expect(ours.toRead.find((t) => t.name === k)!.hits.length, k).toBe(py.counts[v!]);
    }
    expect(ours.words).toBe(py.words);
  });
});

describe('fix with substance', () => {
  // @tg: verifies:: [[openspec:wording-gate#Fix with substance#Empty closing line]]
  it('tells the wording editor to cut a restating closing line and to add no errors', () => {
    const role = readFileSync('agents/book-wording.md', 'utf8');
    expect(role).toContain('restating closing line, propose to cut it');
    expect(role).toContain('Never propose errors, slang or an invented experience');
  });
});
