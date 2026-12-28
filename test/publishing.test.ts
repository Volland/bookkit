import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bookStage } from '../dist/check.js';
import { sourceFingerprint } from '../dist/build/index.js';
import { requireConfig } from '../dist/config.js';
import { encodePng } from '../dist/cover/png.js';
import { sceneFile } from '../dist/diagrams/excalidraw.js';
import { aiImages, aiText } from '../dist/disclosure.js';
import { setFront } from '../dist/markdown.js';
import { agentBook, type Replies } from './agent.js';
import { BODY, chapter, fakeProgram, hashes, newBook, ok, temp, toStage, writeBody, type Book, type FakeOptions } from './helpers.js';

const CH = '01-introduction';
const PAGE: Replies = {
  page: {
    data: {
      about: 'You learn to put a work queue between two programs.',
      teaser: 'Put a queue between two programs.',
      blurbs: ['A short book about work queues.'],
      selling_points: [{ text: 'See how a worker takes one item at a time', backed_by: `manuscript/${CH}` }],
      faq: [{ question: 'Who is it for?', answer: 'Programmers who run background work.' }],
    },
  },
};

const image = (width: number, height: number): Buffer => encodePng({ width, height, rgb: Buffer.alloc(width * height * 3, 20) });

async function bookWith(o: FakeOptions & { args?: string[]; replies?: Replies } = {}) {
  const b = await agentBook({
    ...o,
    replies: o.replies ?? PAGE,
    args: ['--early-access', 'no', ...(o.args ?? [])],
    env: { PATH: `${fakeProgram('epubcheck', 'exit 0')}:${process.env.PATH}`, ...o.env },
    programs: { epubcheck: '5.1.0', ...o.programs },
  });
  b.set({ promise: 'You can put a work queue between two programs' });
  return b;
}

/** Finished covers of the right sizes, so no test waits for the cover layout. */
async function covered(b: Book, formats = ['wrap', 'kindle', 'leanpub']): Promise<void> {
  if (formats.includes('wrap')) {
    b.write('cover/art/x/.keep', '');
    b.write('cover/concepts/x.md', '---\ntype: CoverConcept\nprompt: A calm picture\n---\n# X\n');
    await ok(b.run('cover', 'build', 'x'));
    return;
  }
  for (const format of formats) {
    const file = join(temp(), `${format}.png`);
    writeFileSync(file, image(1600, 2400));
    await ok(b.run('cover', 'import', file, '--for', format, '--ai-art', 'none'));
  }
}

const advance = (b: Book) => ok(b.yes('advance', '--book'));

async function complete(b: Book): Promise<void> {
  await toStage(b, CH, 'final');
  await advance(b);
}

describe('book page texts', () => {
  it('fills facts by code and texts from the agent', async () => {
    const b = await bookWith({ args: ['--shops', 'leanpub'] });
    writeBody(b, CH);
    const r = await ok(b.run('leanpub'));
    expect(r.out).toContain('the kit passes its checks');
    for (const name of ['about', 'teaser', 'blurbs', 'selling-points', 'faq', 'toc', 'author', 'reader', 'sample', 'release-notes', 'launch', 'price-plan']) expect(b.has(`leanpub/${name}.md`), name).toBe(true);
    expect(b.read('leanpub/author.md')).toContain('Test Author');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Book page texts#Edited text kept]]
  it('keeps an edited teaser and puts the new one beside it', async () => {
    const b = await bookWith({ args: ['--shops', 'leanpub'] });
    writeBody(b, CH);
    await ok(b.run('leanpub'));
    b.write('leanpub/teaser.md', '# Teaser\n\nMy own words.\n');
    const r = await ok(b.run('leanpub'));
    expect(b.read('leanpub/teaser.md')).toBe('# Teaser\n\nMy own words.\n');
    expect(b.read('leanpub/teaser.proposal.md')).toContain('Put a queue between two programs.');
    expect(r.out).toContain('leanpub/teaser.proposal.md');
    expect(b.has('leanpub/about.proposal.md')).toBe(false);
  });

  it('works without an agent and leaves what is to write as TODO', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub'] });
    const r = await b.run('leanpub', '--facts');
    expect(r.code).toBe(1);
    expect(r.out).toContain('leanpub/teaser.md still has a TODO');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Honest selling points#Unbacked promise]]
  it('names a selling point nothing backs, and invented claims', async () => {
    const b = await bookWith({ args: ['--shops', 'leanpub'] });
    writeBody(b, CH);
    await ok(b.run('leanpub'));
    b.write('leanpub/selling-points.md', `# Selling points\n\n- Master Kubernetes operators [[manuscript/09-operators]]\n- A queue you can draw [[manuscript/${CH}]]\n- Join 5,000 readers [[manuscript/${CH}]]\n`);
    b.write('leanpub/teaser.md', '# Teaser\n\nThe best-selling guide.\n\n> It changed my life.\n> — Ann Smith\n');
    const r = await b.run('leanpub', '--check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('nothing in the book backs "Master Kubernetes operators"');
    expect(r.out).not.toContain('backs "A queue you can draw"');
    expect(r.out).toContain('a number of readers or users');
    expect(r.out).toContain('an award or a ranking');
    expect(r.out).toContain('a quote from a person');
  });
});

describe('metadata', () => {
  // @tg: verifies:: [[openspec:leanpub-kit#Metadata#Title differs]]
  it('shows both subtitles when a file has an older one', async () => {
    const b = await bookWith();
    writeBody(b, CH);
    b.set({ subtitle: 'Old words' });
    await ok(b.run('leanpub'));
    b.write('dist/kdp/upload/metadata.yaml', b.read('leanpub/metadata.yaml'));
    b.set({ subtitle: 'New words' });
    await b.run('leanpub');
    const r = await b.run('leanpub', '--check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('dist/kdp/upload/metadata.yaml has subtitle "Old words" and the book has "New words"');
  });
});

describe('price plan', () => {
  const planned = async (values: Record<string, unknown> = {}, args: string[] = []) => {
    const b = await newBook({ args });
    b.set(values);
    await b.run('leanpub', '--facts');
    return { b, plan: b.read('leanpub/price-plan.md') };
  };

  // @tg: verifies:: [[openspec:leanpub-kit#Price plan#Price rises with progress]]
  it('shows the price of each step with the income', async () => {
    const { plan } = await planned({ 'prices.minimum': 20, 'prices.suggested': 30 });
    expect(plan).toContain('| early access, 40% written | $9.99 | $7.99 | $14.99 | $11.99 |');
    expect(plan).toContain('| early access, 70% written | $14.99 | $11.99 |');
    expect(plan).toContain('| complete, 100% | $20.00 | $16.00 | $30.00 | $24.00 |');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Price plan#Interior changed since it was built]]
  it('says when the printing cost is that of an older interior', async () => {
    const b = await newBook();
    const built = (sources: string) => b.write('.book/builds.json', JSON.stringify({ print: { date: '2026-12-01', pages: 200, sources } }));
    built(sourceFingerprint(b.dir));
    await b.run('leanpub', '--facts');
    expect(b.read('leanpub/price-plan.md')).toContain('200 pages cost');
    expect(b.read('leanpub/price-plan.md')).not.toContain('changed since');
    built('older');
    await b.run('leanpub', '--facts');
    expect(b.read('leanpub/price-plan.md')).toContain('the book changed since the print interior of 200 pages was built');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Price plan#Outdated rates]]
  it('warns when the rates are older than a year', async () => {
    const b = await newBook();
    b.io.now = () => new Date('2028-03-01');
    const r = await b.run('leanpub', '--facts');
    expect(r.out).toContain('older than a year');
    expect(b.read('leanpub/price-plan.md')).toContain('as read on 2026-12-26');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Price plan#Kindle price too close to print]]
  it('shows the highest Kindle price allowed', async () => {
    const { plan, b } = await planned({ 'prices.kindle': 12.99, 'prices.paperback': 15 });
    expect(plan).toContain('the highest allowed is $12.00');
    expect((await b.run('leanpub', '--check')).out).toContain('at least 20% below the print price of $15.00');
    b.set({ 'prices.royalty': '35' });
    expect((await b.run('leanpub', '--check')).out).not.toContain('20% below');
  });

  // @tg: verifies:: [[openspec:leanpub-kit#Price plan#Cheaper on Leanpub]]
  it('warns that Amazon may match a lower Leanpub price', async () => {
    const { plan } = await planned({ 'prices.minimum': 4.99 });
    expect(plan).toContain('the Leanpub minimum $4.99 is below the Kindle price $9.99; Amazon may match it, and you would get $3.39 per sale');
  });
});

describe('launch texts', () => {
  // @tg: verifies:: [[openspec:leanpub-kit#Launch texts#New chapters released]]
  it('names the two chapters made final since the last release', async () => {
    const b = await newBook({ args: ['--shops', 'leanpub'] });
    const second = 'second';
    const third = 'third';
    for (const name of ['second', 'third']) await ok(b.run('add', name, '--title', name === 'second' ? 'Workers' : 'Retries'));
    await ok(b.run('sync'));
    for (const id of [CH, second, third]) await toStage(b, id, 'beta');
    await advance(b);
    await ok(b.run('release', 'leanpub'));
    for (const id of [second, third]) await toStage(b, id, 'final');
    await b.run('leanpub', '--facts');
    const notes = b.read('leanpub/release-notes.md');
    expect(notes).toContain('- Workers');
    expect(notes).toContain('- Retries');
    expect(notes).not.toContain('Introduction');
    expect(b.read('leanpub/launch.md')).toContain('- Workers');
  }, 60_000);
});

describe('the KDP folder', () => {
  /** KDP prints nothing under 24 pages. */
  const long = (times: number) => Array.from({ length: times }, () => BODY).join('\n\n');

  async function ready(o: Parameters<typeof bookWith>[0] = {}) {
    const b = await bookWith(o);
    writeBody(b, CH, long(300));
    b.write('kdp/description.md', 'How to put a work queue between two programs.\n');
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { origin: 'author' }));
    await covered(b, ['wrap']);
    return b;
  }

  it('collects the files of both editions with a sheet', async () => {
    const b = await ready();
    const r = await ok(b.run('kdp'));
    expect(r.out).toContain('2026-12-26');
    expect(readdirSync(join(b.dir, 'dist/kdp/upload')).sort()).toEqual(['book.epub', 'interior.pdf', 'kindle-cover.png', 'metadata.yaml', 'sheet.md', 'wrap.pdf']);
    const sheet = b.read('dist/kdp/upload/sheet.md');
    expect(sheet.indexOf('Book title')).toBeLessThan(sheet.indexOf('Did you use AI tools to make text?'));
    expect(sheet.indexOf('Did you use AI tools to make images?')).toBeLessThan(sheet.indexOf('Kindle list price'));
  }, 60_000);

  // @tg: verifies:: [[openspec:kdp-package#Upload folder#Old cover]]
  it('stops at a wrap made for another page count', async () => {
    const b = await ready();
    writeBody(b, CH, long(900));
    const r = await b.run('kdp');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/the wrap was made for \d+ pages and the interior has \d+/);
    expect(r.out).toContain('book cover build');
    expect(b.has('dist/kdp/upload/sheet.md')).toBe(false);
  }, 60_000);

  // @tg: verifies:: [[openspec:kdp-package#KDP limits#Low resolution]]
  it('names a picture under 300 dpi and its resolution', async () => {
    const b = await ready();
    b.write('manuscript/images/.keep', '');
    writeFileSync(join(b.dir, 'manuscript/images/screen.png'), image(600, 400));
    writeBody(b, CH, `${long(300)}\n\n![A screen [of 2026]](images/screen.png)`);
    await covered(b, ['wrap']);
    const r = await b.run('kdp');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/images\/screen\.png prints at 1\d\d dpi/);
  }, 60_000);

  it('checks the lengths and counts of the form', async () => {
    const b = await ready();
    b.set({ 'publication.keywords': Array.from({ length: 8 }, (_, i) => `word ${i}`), 'publication.categories': ['a', 'b', 'c', 'd'], subtitle: 'long '.repeat(45) });
    b.write('kdp/description.md', 'x'.repeat(4001));
    await covered(b, ['wrap']);
    const r = await b.run('kdp');
    for (const said of ['8 keywords; KDP takes 7', '4 categories; KDP takes 3', '4001 characters', 'title and subtitle have']) expect(r.out).toContain(said);
  }, 60_000);

  // @tg: verifies:: [[openspec:kdp-package#Upload sheet#AI questions]]
  it('answers no for text and yes for a generated cover', async () => {
    const b = await ready();
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { origin: 'ai-assisted' }));
    b.write('cover/art/x/pasted.png', '');
    writeFileSync(join(b.dir, 'cover/art/x/pasted.png'), image(400, 600));
    await covered(b, ['wrap']);
    await ok(b.run('kdp'));
    const sheet = b.read('dist/kdp/upload/sheet.md');
    expect(sheet).toContain('**Did you use AI tools to make text?:** No');
    expect(sheet).toContain('**Did you use AI tools to make images?:** Yes (wrap cover: pasted prompt');
  }, 60_000);

  // @tg: verifies:: [[openspec:kdp-package#Upload sheet#One drafted chapter]]
  it('answers yes for text when one chapter was drafted, and names it', async () => {
    const b = await ready();
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { origin: 'ai-generated' }));
    writeBody(b, CH, `${long(300)}\n\nEdited by hand afterwards.`);
    await covered(b, ['wrap']);
    await ok(b.run('kdp'));
    expect(b.read('dist/kdp/upload/sheet.md')).toContain(`**Did you use AI tools to make text?:** Yes (${CH})`);
  }, 60_000);

  // @tg: verifies:: [[openspec:kdp-package#Upload sheet#Origin unknown]]
  it('leaves the answer open and names what is missing', async () => {
    const b = await newBook();
    b.write('figures/queue.excalidraw', sceneFile([{ type: 'rectangle', x: 0, y: 0, width: 80, height: 40 }], 't'));
    const text = aiText(b.dir);
    expect(text.value).toBeNull();
    expect(text.missing.join()).toContain(`the origin of ${CH}`);
    const images = aiImages(b.dir);
    expect(images.value).toBeNull();
    expect(images.missing.join()).toContain('the origin of figure queue');
  });

  // @tg: verifies:: [[openspec:kdp-package#Exclusivity warning#Select and Leanpub]]
  it('fails while both KDP Select and Leanpub are chosen', async () => {
    const b = await ready();
    b.set({ 'kdp.select': true });
    await covered(b, ['wrap']);
    const r = await b.run('kdp');
    expect(r.code).toBe(1);
    expect(r.out).toContain('digital exclusivity');
    expect((await b.run('leanpub', '--check')).out).toContain('digital exclusivity');
    b.set({ 'kdp.select': false });
    expect((await b.run('leanpub', '--check')).out).not.toContain('digital exclusivity');
  }, 60_000);
});

describe('gates of publishing', () => {
  // @tg: verifies:: [[openspec:stage-gates#Permissions condition#Permission outstanding]]
  it('names a borrowed figure whose permission is requested', async () => {
    const b = await bookWith({ args: ['--shops', 'leanpub'] });
    await complete(b);
    await covered(b, ['leanpub']);
    const note = (permission: string) => b.write('figures/queue.md', `---\ntype: Figure\n---\n# queue\n\nborrows_from:: [[notes/sources/kleppmann]] {permission: ${permission}}\n`);
    note('requested');
    const r = await b.run('advance', '--book');
    expect(r.code).toBe(1);
    expect(r.out).toContain('figures/queue.md borrows from notes/sources/kleppmann and its permission is requested');
    note('granted');
    await advance(b);
    expect(bookStage(b.dir)).toBe('production');
  }, 60_000);

  // @tg: verifies:: [[openspec:stage-gates#Gates follow the editions#Paperback only]]
  it('asks a paperback book for no EPUB and no Kindle cover', async () => {
    const b = await bookWith({ args: ['--shops', 'kdp'], programs: { epubcheck: null } });
    b.set({ 'kdp.editions': ['paperback'] });
    await complete(b);
    await covered(b, ['wrap']);
    await advance(b);
    expect(bookStage(b.dir)).toBe('production');
    expect(b.has('cover/out/kindle.png')).toBe(false);
    expect(readdirSync(join(b.dir, 'dist')).filter((f) => f.endsWith('.epub'))).toEqual([]);
  }, 60_000);

  async function inProduction(edition: 'paperback' | 'kindle') {
    const b = await bookWith({ args: ['--shops', 'kdp'] });
    b.set({ 'kdp.editions': [edition] });
    await complete(b);
    await covered(b, [edition === 'paperback' ? 'wrap' : 'kindle']);
    await advance(b);
    return b;
  }

  // @tg: verifies:: [[openspec:stage-gates#Proof condition#Files changed after the proof]]
  it('refuses a release after the interior changed, until a new proof', async () => {
    const b = await inProduction('paperback');
    expect((await b.run('release', 'kdp')).out).toContain('no paperback proof is confirmed');
    expect((await b.run('confirm', '--proof', 'paperback')).code).toBe(3);
    await ok(b.yes('confirm', '--proof', 'paperback'));
    b.set({ 'prices.paperback': 39 });
    await ok(b.run('release', 'kdp'));
    b.write(chapter(CH), b.read(chapter(CH)).replace('A queue keeps work', 'A queue holds work'));
    await ok(b.yes('correct', CH, '--reason', 'word'));
    const r = await b.run('release', 'kdp');
    expect(r.code).toBe(1);
    expect(r.out).toContain('the files changed after the paperback proof');
    await ok(b.yes('confirm', '--proof', 'paperback'));
    await ok(b.run('release', 'kdp'));
  }, 60_000);

  // @tg: verifies:: [[openspec:stage-gates#Proof condition#Kindle only]]
  it('needs only the preview for a Kindle-only book', async () => {
    const b = await inProduction('kindle');
    expect(b.has('dist/test-book-kdp.pdf')).toBe(false);
    await ok(b.yes('confirm', '--proof', 'kindle'));
    await ok(b.run('release', 'kdp'));
  }, 60_000);
});

describe('after a release', () => {
  async function published() {
    const b = await bookWith({ args: ['--shops', 'kdp'] });
    for (const name of ['second', 'third']) await ok(b.run('add', name));
    await ok(b.run('sync'));
    for (const id of [CH, 'second', 'third']) await toStage(b, id, 'final');
    await advance(b);
    await covered(b, ['wrap']);
    await b.run('cover', 'import', (() => { const f = join(temp(), 'k.png'); writeFileSync(f, image(1600, 2560)); return f; })(), '--for', 'kindle', '--ai-art', 'none');
    await advance(b);
    for (const edition of ['paperback', 'kindle']) await ok(b.yes('confirm', '--proof', edition));
    await ok(b.run('release', 'kdp'));
    return b;
  }

  // @tg: verifies:: [[openspec:release-record#What changed since#Typo fixed]]
  it('lists the one changed chapter and keeps the cover', async () => {
    const b = await published();
    b.write(chapter('second'), b.read(chapter('second')).replace('A queue keeps work', 'A queue holds work'));
    const r = await ok(b.run('changes', '--since', 'kdp'));
    expect(r.out).toContain('changed: second');
    expect(r.out).not.toContain('changed: third');
    expect(r.out).toContain('cover: still fits');
    expect((await b.run('changes', '--since', '9')).out).toContain('releases: 1 (kdp');
  }, 90_000);

  // @tg: verifies:: [[openspec:release-record#Second edition#New edition]]
  it('returns only the named chapters to draft and keeps what the shops sell', async () => {
    const b = await published();
    await advance(b);
    expect(bookStage(b.dir)).toBe('published');
    expect((await b.run('edition', 'new', '--chapters', 'second,third')).code).toBe(3);
    await ok(b.yes('edition', 'new', '--chapters', 'second,third'));
    expect(requireConfig(b.dir).publication.edition).toBe(2);
    expect(bookStage(b.dir)).toBe('concept');
    expect([CH, 'second', 'third'].map((id) => b.data(chapter(id)).stage)).toEqual(['final', 'draft', 'draft']);
    expect(b.read('.book/releases.jsonl')).toContain('"edition":1');
    expect(b.read('.book/history.jsonl')).toContain('"action":"edition"');
    const status = await ok(b.run('status'));
    expect(status.out).toMatch(/edition 1/);
    expect((await b.run('check')).out).not.toContain('stage-edited');
  }, 90_000);

  // @tg: verifies:: [[openspec:release-record#Second edition#Not published yet]]
  it('refuses a book in production and names book back', async () => {
    const b = await published();
    const before = hashes(b.dir);
    const r = await b.yes('edition', 'new', '--chapters', 'second');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book back');
    expect(hashes(b.dir)).toEqual(before);
  }, 90_000);
});
