import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cypher } from '../dist/tg.js';
import { cleanText } from '../dist/formats/markua.js';
import { PKG_ROOT } from '../dist/io.js';
import { chapter, epubText, newBook, ok, pdfText, writeBody } from './helpers.js';

const chapters = (dir: string) => cypher(dir, 'MATCH (c:Chapter) RETURN c.path AS p, c.title AS t, c.stage AS s');

describe('one graph', () => {
  // @tg: verifies:: [[openspec:book-graph#Whole book in one graph#Chapter is a node]]
  it('returns the first chapter with title and stage', async () => {
    const b = await newBook();
    expect(chapters(b.dir)).toEqual([{ p: 'manuscript/01-introduction.md', t: '01-introduction', s: 'idea' }]);
  });

  // @tg: verifies:: [[openspec:book-graph#Whole book in one graph#Generated files stay out]]
  it('keeps built files out of the graph', async () => {
    const b = await newBook();
    await ok(b.run('build', 'all'));
    const paths = cypher(b.dir, 'MATCH (n) RETURN n.path AS p').map((r) => String(r.p));
    expect(paths.filter((p) => /^(dist|\.book)\//.test(p))).toEqual([]);
  });
});

describe('no silent gaps', () => {
  // @tg: verifies:: [[openspec:book-graph#No silent gaps#Chapter without a type]]
  it('names a listed chapter without a type', async () => {
    const b = await newBook();
    b.write(chapter('untyped'), '# Untyped\n');
    b.write('manuscript/Book.txt', '01-introduction.md\nuntyped.md\n');
    await ok(b.run('sync'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('manuscript/untyped.md  not-in-graph');
    expect(r.out).toContain('no `type:`');
  });

  // @tg: verifies:: [[openspec:book-graph#No silent gaps#Notes setting broken]]
  it('fails when the graph settings no longer cover the manuscript', async () => {
    const b = await newBook();
    b.write('.tg/config.json', b.read('.tg/config.json').replace('"manuscript/**/*.md",', ''));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('not-in-graph');
  });

  // @tg: verifies:: [[openspec:book-graph#No silent gaps#Part file listed]]
  it('accepts a part file', async () => {
    const b = await newBook();
    await ok(b.run('add', 'part-1', '--role', 'part'));
    expect((await b.run('check')).code).toBe(0);
  });
});

describe('ontology', () => {
  // @tg: verifies:: [[openspec:book-graph#Book ontology from tg#Same files as the gallery]]
  it('copies the gallery files of the pinned version unchanged', async () => {
    const b = await newBook();
    const lock = JSON.parse(readFileSync(join(PKG_ROOT, 'template/ontology.lock.json'), 'utf8')) as { tag: string; files: Record<string, { source: string; sha256: string }> };
    const tg = JSON.parse(readFileSync(join(PKG_ROOT, 'node_modules/@typedgraph/cli/package.json'), 'utf8')) as { version: string };
    expect(lock.tag).toBe(tg.version);
    for (const [dest, { sha256 }] of Object.entries(lock.files)) {
      expect(createHash('sha256').update(readFileSync(join(b.dir, dest))).digest('hex'), dest).toBe(sha256);
    }
    const repo = process.env.TYPEDGRAPH_REPO;
    if (repo) {
      const { execFileSync } = await import('node:child_process');
      for (const [dest, { source }] of Object.entries(lock.files)) {
        expect(execFileSync('git', ['-C', repo, 'show', `${lock.tag}:${source}`]).equals(readFileSync(join(b.dir, dest))), dest).toBe(true);
      }
    }
  });

  // @tg: verifies:: [[openspec:book-graph#Book ontology from tg#Own type kept]]
  it('keeps a type of the author through an upgrade', async () => {
    const b = await newBook();
    const own = '---\ntgs: "0.6"\nschemas:\n  Anecdote:\n    description: A story the author tells.\n---\nMy own types.\n';
    b.write('Types/mine.md', own);
    b.write('notes/story.md', '---\ntype: Anecdote\n---\n# Story\n');
    b.write('package.json', b.read('package.json').replace(b.io.version, '0.0.1'));
    await ok(b.yes('upgrade'));
    expect(b.read('Types/mine.md')).toBe(own);
    expect(cypher(b.dir, 'MATCH (a:Anecdote) RETURN a.path AS p')).toEqual([{ p: 'notes/story.md' }]);
    expect((await b.run('check')).code).toBe(0);
  });
});

async function thought(withSource: boolean) {
  const b = await newBook();
  await ok(b.run('add', 'ch02'));
  b.write('notes/idea-note.md', '---\ntype: [PermanentNote, BookSeed]\n---\n# Idea note\n\ngrows_into:: [[retry-claim]]\n');
  b.write('notes/retry-claim.md', `---\ntype: Claim\n---\n# Retries need idempotency\n\nappears_in:: [[manuscript/ch02]]\n${withSource ? 'supported_by:: [[resources/paper]]\n' : ''}`);
  b.write('resources/paper.md', '---\ntype: Source\nkind: paper\n---\n# A paper\n');
  return b;
}

describe('book trace', () => {
  // @tg: verifies:: [[openspec:book-graph#From thought to chapter#Trace a chapter]]
  it('lists the claim and the note behind a chapter', async () => {
    const b = await thought(true);
    const r = await ok(b.run('trace', 'ch02'));
    expect(r.out).toContain('notes/retry-claim');
    expect(r.out).toContain('notes/idea-note');
    expect(r.out).toContain('resources/paper');
    expect(r.out).not.toContain('unsupported');
  });

  // @tg: verifies:: [[openspec:book-graph#From thought to chapter#Unsupported claim shown]]
  it('marks a claim without a source', async () => {
    const b = await thought(false);
    expect((await ok(b.run('trace', 'ch02'))).out).toContain('notes/retry-claim  (unsupported: no source)');
  });
});

const GRAPH = `The pattern keeps one record of each request.

introduces:: [[Idempotency key]]

## Links

- cites:: [[resources/secret-source]]

## Next

%% remember to add a story here
<!-- and a second private note -->
Readers see this.`;

describe('graph lines never reach readers', () => {
  // @tg: verifies:: [[openspec:book-graph#Graph lines never reach readers#Clean output]]
  it('leaves front matter, edges, link sections and notes out of every format', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', GRAPH);
    await ok(b.run('build', 'all'));
    const outputs = [
      pdfText(join(b.dir, 'dist/test-book-kdp.pdf')),
      pdfText(join(b.dir, 'dist/test-book-screen.pdf')),
      epubText(join(b.dir, 'dist/test-book.epub')),
      b.read('dist/leanpub/manuscript/01-introduction.md'),
    ];
    for (const text of outputs) {
      expect(text).toContain('Readers see this');
      expect(text).not.toMatch(/introduces::|secret-source|private note|remember to add|type: BookChapter|stage: idea/);
    }
  });

  // @tg: verifies:: [[openspec:book-graph#Graph lines never reach readers#Wiki link in prose]]
  it('turns a wiki link into plain words', () => {
    expect(cleanText('Use an [[Idempotent consumer]] here, or [[notes/x|another one]].')).toBe('Use an Idempotent consumer here, or another one.');
  });

  // @tg: verifies:: [[openspec:book-graph#Graph lines never reach readers#Brackets in code]]
  it('prints brackets and edge-like lines in code as written', async () => {
    const code = '```bash\nif [[ -f x ]]; then echo; fi\nincludes:: [[y]]\n```\n\nInline `[[ -z $a ]]` too.';
    expect(cleanText(code)).toBe(code);
    const b = await newBook();
    writeBody(b, '01-introduction', code);
    await ok(b.run('build', 'all'));
    expect(pdfText(join(b.dir, 'dist/test-book-kdp.pdf'))).toContain('includes:: [[y]]');
    expect(b.read('dist/leanpub/manuscript/01-introduction.md')).toContain('if [[ -f x ]]; then echo; fi');
  });

  it('fails a build when graph syntax would remain', async () => {
    const b = await newBook();
    writeBody(b, '01-introduction', 'A sentence introduces:: [[Thing]] in the middle.');
    const r = await b.run('build', 'leanpub');
    expect(r.code).toBe(1);
    expect(r.out).toContain('would reach readers');
    expect(b.has('dist/leanpub')).toBe(false);
  });
});
