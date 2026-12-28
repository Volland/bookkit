import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../dist/cover/png.js';
import { sceneFile, readScene } from '../dist/diagrams/excalidraw.js';
import { bounds, toSvg } from '../dist/diagrams/svg.js';
import { fingerprint, matches } from '../dist/history.js';
import '../dist/gates.js';
import { agentBook } from './agent.js';
import { epubText, hashes, newBook, ok, pdfText, review, sh, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\n![A queue between two programs](images/queue.png)\n\nThe worker takes one item and then asks for another.';

type El = Record<string, unknown>;
const box = (more: El = {}): El => ({ type: 'rectangle', x: 0, y: 0, width: 160, height: 64, ...more });
const text = (value: string, x: number, y: number, more: El = {}): El => ({ type: 'text', text: value, x, y, width: value.length * 9, height: 22, fontSize: 18, ...more });
const line = (type: 'line' | 'arrow', x: number, y: number, dx: number, dy: number, more: El = {}): El => ({ type, x, y, points: [[0, 0], [dx, dy]], width: Math.abs(dx), height: Math.abs(dy), ...more });
const QUEUE = [box({ id: 'a' }), text('Sender', 50, 20, { containerId: 'a' }), box({ id: 'b', x: 240 }), text('Worker', 290, 20, { containerId: 'b' }), line('arrow', 160, 32, 80, 0, { endArrowhead: 'arrow' })];

const source = (b: Book, elements: El[], name = 'queue') => b.write(`figures/${name}.excalidraw`, sceneFile(elements, 'test'));

async function drawn(elements: El[] = QUEUE): Promise<Book> {
  const b = await newBook();
  source(b, elements);
  writeBody(b, CH, TEXT);
  return b;
}

const problems = async (elements: El[]) => {
  const b = await drawn(elements);
  await b.run('figures');
  return b.run('figures', '--check');
};

describe('every element type', () => {
  it('lands on the image where it was drawn', async () => {
    const elements = [
      box({ x: 0, y: 0, width: 80, height: 80, backgroundColor: '#a5d8ff' }),
      box({ type: 'ellipse', x: 120, y: 0, width: 80, height: 80, backgroundColor: '#a5d8ff' }),
      box({ type: 'diamond', x: 240, y: 0, width: 80, height: 80, backgroundColor: '#a5d8ff' }),
      box({ type: 'frame', x: 360, y: 0, width: 80, height: 80 }),
      line('line', 0, 120, 120, 0, { strokeWidth: 4 }),
      line('arrow', 160, 120, 120, 0, { strokeWidth: 4, endArrowhead: 'arrow' }),
      line('line', 320, 120, 120, 0, { strokeWidth: 4, strokeStyle: 'dashed' }),
      text('WWWW', 0, 160),
    ];
    const b = await newBook();
    source(b, elements);
    await ok(b.run('figures'));
    const image = decodePng(readFileSync(join(b.dir, 'manuscript/images/queue.png')));
    const view = bounds(readScene(b.read('figures/queue.excalidraw'), 'queue'));
    const scale = image.width / view.width;
    const dark = (x: number, y: number) => {
      const at = (Math.round((y - view.y) * scale) * image.width + Math.round((x - view.x) * scale)) * 3;
      return image.rgb[at]! + image.rgb[at + 1]! + image.rgb[at + 2]! < 740;
    };
    const any = (x: number, y: number, w: number, h: number) => Array.from({ length: w * h }, (_, i) => dark(x + (i % w), y + Math.floor(i / w))).some(Boolean);
    // Filled shapes: filled in the middle, and only the rectangle in its corner.
    expect([dark(40, 40), dark(160, 40), dark(280, 40)]).toEqual([true, true, true]);
    expect([dark(6, 6), dark(126, 6), dark(246, 6)]).toEqual([true, false, false]);
    // A frame is an outline only.
    expect([any(358, 30, 5, 5), dark(400, 40)]).toEqual([true, false]);
    // Lines, the head of the arrow beside its line, and the gaps of a dashed line.
    expect([dark(60, 120), dark(220, 120)]).toEqual([true, true]);
    expect([any(268, 114, 8, 2), any(100, 114, 8, 2)]).toEqual([true, false]);
    const along = Array.from({ length: 110 }, (_, i) => dark(325 + i, 120));
    expect(along).toContain(true);
    expect(along).toContain(false);
    expect(any(0, 164, 40, 14)).toBe(true);
    expect(dark(200, 172)).toBe(false);
  }, 60_000);

  it('stops at an element it cannot draw and names it', async () => {
    const r = await (await drawn([{ type: 'freedraw', x: 0, y: 0 }])).run('figures');
    expect(r.code).toBe(1);
    expect(r.out).toContain('`freedraw` cannot be drawn');
  });
});

describe('one source per figure', () => {
  // @tg: verifies:: [[openspec:figures#One source per figure#Edited output]]
  it('names the source to edit when an output was edited', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    await ok(b.run('figures', '--check'));
    b.write('figures/out/screen/queue.svg', b.read('figures/out/screen/queue.svg').replace('Sender', 'Publisher'));
    const r = await b.run('figures', '--check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('figures/out/screen/queue.svg was edited; edit figures/queue.excalidraw instead');
  });

  // @tg: verifies:: [[openspec:figures#One source per figure#Changed source]]
  it('renews every output of a changed source', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    const outputs = ['figures/out/screen/queue.svg', 'figures/out/print/queue.svg', 'manuscript/images/queue.png'];
    const before = hashes(b.dir);
    source(b, QUEUE.map((e) => (e.text === 'Sender' ? { ...e, text: 'Caller' } : e)));
    expect((await b.run('figures', '--check')).out).toContain('changed after its files were generated');
    await ok(b.run('figures'));
    const after = hashes(b.dir);
    for (const path of outputs) expect(after[path], path).not.toBe(before[path]);
  });
});

describe('look', () => {
  // @tg: verifies:: [[openspec:figures#Polished look#Hand-drawn source]]
  it('draws clean lines in the book font whatever the drawing says', async () => {
    const rough = QUEUE.map((e) => ({ ...e, roughness: 2, fontFamily: 1, ...(e.type === 'rectangle' ? { strokeColor: '#c92a2a', x: (e.x as number) + 1.3 } : {}) }));
    const b = await drawn(rough);
    await ok(b.run('figures'));
    const svg = b.read('figures/out/screen/queue.svg');
    expect(svg).toContain("'Source Sans 3'");
    expect(svg).not.toMatch(/Virgil|Comic|<path/);
    expect(svg).toContain('<rect x="0" y="0" width="160"');
    expect(svg).toContain('#b91c1c');
    expect(svg).not.toContain('#c92a2a');
  });

  // @tg: verifies:: [[openspec:figures#Print version#Meaning only in color]]
  it('asks for a second difference when two arrows differ only in color', async () => {
    const two = (more: El) => [...QUEUE, box({ id: 'c', x: 240, y: 120 }), line('arrow', 100, 64, 150, 70, { endArrowhead: 'arrow', strokeColor: '#e03131', ...more })];
    const r = await problems(two({}));
    expect(r.code).toBe(1);
    expect(r.out).toContain('lines differ only in color');
    expect(r.out).toContain('dashed');
    expect((await problems(two({ strokeStyle: 'dashed' }))).code).toBe(0);
  });

  it('uses grays only in the print version', () => {
    const scene = readScene(sceneFile([box({ backgroundColor: '#ffc9c9', strokeColor: '#1971c2' })], 't'), 't');
    const used = [...toSvg(scene, { variant: 'print' }).matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);
    expect(used.length).toBeGreaterThan(1);
    for (const color of used) expect(color.slice(1, 3), color).toBe(color.slice(3, 5));
    for (const color of used) expect(color.slice(3, 5), color).toBe(color.slice(5, 7));
  });
});

describe('readable at page size', () => {
  // @tg: verifies:: [[openspec:figures#Readable at page size#Text overflows]]
  it('names the figure and the label wider than its box', async () => {
    const r = await problems([box({ id: 'a', width: 80 }), text('A very long label indeed', 0, 20, { containerId: 'a' })]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('figures/queue.excalidraw');
    expect(r.out).toContain('"A very long label indeed" is larger than its box');
  });

  it('reports text too small for the page', async () => {
    expect((await problems([box(), box({ x: 1200 }), text('tiny', 0, 100)])).out).toMatch(/prints at [\d.]+ pt, under 7 pt/);
  });

  it('reports overlapping labels', async () => {
    expect((await problems([box(), text('first words', 0, 100), text('second words', 30, 104)])).out).toContain('overlap');
  });

  it('reports characters the font lacks', async () => {
    expect((await problems([box(), text('queue ☃', 0, 100)])).out).toContain('characters the font lacks: ☃');
  });
});

describe('import', () => {
  const MERMAID = 'flowchart TD\n  A[Sender] -->|adds task| B[(Queue)]\n  B -.-> C{Worker free?}\n  C -->|yes| D([Done])\n';

  async function imported(file: string, content: string) {
    const b = await newBook();
    b.write(file, content);
    const r = await ok(b.run('figure', 'import', file, '--name', 'queue'));
    return { b, r, elements: (JSON.parse(b.read('figures/queue.excalidraw')) as { elements: El[] }).elements };
  }

  // @tg: verifies:: [[openspec:figures#Mermaid and SVG as starting points#Flowchart imported]]
  it('keeps the boxes, labels and arrows of a flowchart', async () => {
    const { b, elements } = await imported('queue.mmd', MERMAID);
    const of = (type: string) => elements.filter((e) => e.type === type);
    expect([of('rectangle').length, of('diamond').length, of('ellipse').length, of('arrow').length]).toEqual([2, 1, 1, 3]);
    expect(of('text').map((e) => e.text)).toEqual(expect.arrayContaining(['Sender', 'Queue', 'Worker free?', 'Done', 'adds task', 'yes']));
    expect(of('arrow').filter((e) => e.strokeStyle === 'dashed')).toHaveLength(1);
    await ok(b.run('figures'));
    // The original is only a starting point.
    const before = b.read('figures/queue.excalidraw');
    b.write('queue.mmd', 'flowchart TD\n  A --> B\n');
    await ok(b.run('figures'));
    expect(b.read('figures/queue.excalidraw')).toBe(before);
    const again = await b.run('figure', 'import', 'queue.mmd', '--name', 'queue');
    expect(again.code).toBe(1);
    expect(again.out).toContain('--force');
  });

  it('reads a sequence diagram', async () => {
    const { elements } = await imported('s.mmd', 'sequenceDiagram\n  participant S as Sender\n  S->>Q: add\n  Q-->>S: ok\n  Note over S: later\n');
    expect(elements.filter((e) => e.type === 'rectangle')).toHaveLength(2);
    expect(elements.filter((e) => e.type === 'arrow')).toHaveLength(2);
    expect(elements.filter((e) => e.type === 'text').map((e) => e.text)).toEqual(expect.arrayContaining(['Sender', 'Q', 'add', 'ok']));
  });

  it('reads an SVG drawing and names what it left out', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="100" height="40" fill="none" stroke="black"/><text x="50" y="25" text-anchor="middle">Queue</text><line x1="100" y1="20" x2="180" y2="20" stroke="black" marker-end="url(#a)"/><image href="x.png"/></svg>';
    const { elements, r } = await imported('q.svg', svg);
    expect(elements.map((e) => e.type)).toEqual(['rectangle', 'text', 'arrow']);
    expect(r.out).toContain('left out: <image>');
  });

  it('takes flowcharts and sequence diagrams only', async () => {
    const b = await newBook();
    b.write('g.mmd', 'gantt\n  title x\n');
    const r = await b.run('figure', 'import', 'g.mmd');
    expect(r.code).toBe(1);
    expect(r.out).toContain('only flowcharts and sequence diagrams');
  });
});

describe('figure notes', () => {
  // @tg: verifies:: [[openspec:figures#Figure notes#Unused figure]]
  it('warns about a chapter that no longer embeds the figure', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    const note = b.data('figures/queue.md');
    expect(note).toMatchObject({ type: 'Figure', source: 'figures/queue.excalidraw', alt: 'A queue between two programs', origin: 'author' });
    expect(b.read('figures/queue.md')).toContain(`appears_in:: [[manuscript/${CH}]]`);
    writeBody(b, CH, 'No picture any more.');
    const r = await ok(b.run('figures', '--check'));
    expect(r.out).toContain('no chapter embeds this figure');
    expect(r.out).toContain(`says it appears in ${CH}, which does not embed it`);
  });

  // @tg: verifies:: [[openspec:figures#Figure notes#Drawn by an agent]]
  it('records that an agent drew a figure', async () => {
    const b = await agentBook({
      replies: { figure: { data: { elements: [{ kind: 'box', id: 'a', label: 'Sender', x: 0, y: 0 }, { kind: 'box', id: 'b', label: 'Worker', x: 300, y: 0 }, { kind: 'arrow', from: 'a', to: 'b' }] } } },
    });
    await ok(b.run('figure', 'draw', 'queue', '--about', 'a sender and a worker'));
    expect(b.data('figures/queue.md').origin).toBe('ai-generated');
    await ok(b.run('figures'));
    expect(b.data('figures/queue.md').origin).toBe('ai-generated');
    const { disclosure } = await import('../dist/disclosure.js');
    expect(disclosure(b.dir)).toContain('- figure queue');
  });
});

describe('figures in the book', () => {
  it('embeds the figure in every format', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    await ok(b.run('build', 'all'));
    const dist = (name: string) => join(b.dir, 'dist', name);
    for (const pdf of ['test-book-kdp.pdf', 'test-book-screen.pdf']) expect(pdfText(dist(pdf)), pdf).toContain('Sender');
    expect(epubText(dist('test-book.epub'))).toMatch(/<(img|svg)[^>]*/);
    expect(sh('unzip', ['-l', dist('test-book.epub')])).toMatch(/media\/.*\.(svg|png)/);
    // Leanpub finds `images/queue.png` of the text in resources/images/ and nowhere else.
    expect(b.read('dist/leanpub/manuscript/01-introduction.md')).toContain('](images/queue.png)');
    expect(existsSync(dist('leanpub/manuscript/resources/images/queue.png'))).toBe(true);
  }, 120_000);

  // @tg: verifies:: [[openspec:figures#One source per figure#Caption with brackets]]
  it('finds an image whose caption has brackets, and none in code', async () => {
    const b = await newBook();
    source(b, QUEUE);
    source(b, QUEUE, 'other');
    writeBody(b, CH, 'A queue [1].\n\n![A queue [of two programs]](images/queue.png)\n\n```markdown\n![An example](images/other.png)\n![Not read](../elsewhere/x.png)\n```\n\nWrite `![so](images/other.png)`.');
    await ok(b.run('figures'));
    const r = await ok(b.run('build', 'leanpub'));
    expect(existsSync(join(b.dir, 'dist/leanpub/manuscript/resources/images/queue.png'))).toBe(true);
    expect(existsSync(join(b.dir, 'dist/leanpub/manuscript/resources/images/other.png'))).toBe(false);
    expect(r.out).not.toContain('warning');
    expect(b.read('figures/queue.md')).toContain('alt: A queue [of two programs]');
    expect(b.read('figures/other.md')).not.toContain('appears_in');
  });

  it('warns about an image that Leanpub cannot read', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    b.write('manuscript/01-introduction.md', b.read('manuscript/01-introduction.md').replace('](images/', '](../manuscript/images/'));
    expect((await ok(b.run('build', 'leanpub'))).out).toContain('Leanpub does not read the image ../manuscript/images/queue.png');
  }, 120_000);
});

describe('figure condition', () => {
  // @tg: verifies:: [[openspec:stage-gates#Figure condition#Broken figure]]
  it('keeps a chapter from final and names the figure', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    await toStage(b, CH, 'editorial');
    await review(b, CH, 'editorial', 'Ed');
    await ok(b.yes('approve', CH));
    source(b, [box({ id: 'a', width: 80 }), text('A very long label indeed', 0, 20, { containerId: 'a' })]);
    await b.run('figures');
    const r = await b.run('advance', CH);
    expect(r.code).toBe(1);
    expect(r.out).toContain('figures/queue.excalidraw');
    expect(r.out).toContain('larger than its box');
  });

  // @tg: verifies:: [[openspec:stage-gates#Figure condition#Figure changed after final]]
  it('takes a chapter out of final when its figure changes', async () => {
    const b = await drawn();
    await ok(b.run('figures'));
    await toStage(b, CH, 'final');
    await ok(b.run('check'));
    source(b, QUEUE.map((e) => (e.text === 'Sender' ? { ...e, text: 'Caller' } : e)));
    await ok(b.run('figures'));
    const r = await b.run('check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('changed after it was final');
  });

  // @tg: verifies:: [[openspec:stage-gates#Figure condition#Figure the earlier rules missed]]
  it('covers a figure the earlier rules missed, and leaves work done under them as it is', async () => {
    const b = await newBook();
    source(b, QUEUE);
    source(b, QUEUE, 'missed');
    const plain = '# One\n\n![A queue](images/queue.png)\n';
    const both = `${plain}\n![Another [one]](images/missed.png)\n`;
    const old = fingerprint(b.dir, both, 'v2');
    const now = fingerprint(b.dir, both);
    expect(fingerprint(b.dir, plain)).toMatch(/^v2:/);
    expect(now).toMatch(/^v3:/);
    source(b, [box()], 'missed');
    expect(matches(b.dir, both, old)).toBe(true);
    expect(matches(b.dir, both, now)).toBe(false);
  });
});
