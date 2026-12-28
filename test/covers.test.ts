import { readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bookStage } from '../dist/check.js';
import { epubCover } from '../dist/build/index.js';
import { requireConfig } from '../dist/config.js';
import { rules, spineHasText, spineWidth, wrapSize } from '../dist/cover/kdp.js';
import { layout } from '../dist/cover/layout.js';
import { decodePng, encodePng, imageSize } from '../dist/cover/png.js';
import { agentBook, type Replies } from './agent.js';
import { BODY, fakeProgram, hashes, newBook, ok, pdfText, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const NAMES = ['The Buffer', 'Canal Lock', 'Order Rail'];
const concept = (name: string, i: number) => ({
  name, idea: `idea ${i}`, composition: `composition ${i}`, colors: { background: '#14213d', text: '#ffffff', accent: '#fca311' }, prompt: `A calm picture number ${i}`,
});
const CONCEPTS: Replies = { cover: { data: { concepts: NAMES.map(concept) } } };
const NO_KEYS = { GEMINI_API_KEY: '', OPENAI_API_KEY: '' };

async function withConcepts(args: string[] = [], env: Record<string, string> = {}) {
  const b = await agentBook({ replies: CONCEPTS, args: ['--early-access', 'no', ...args], env: { ...NO_KEYS, ...env } });
  b.set({ promise: 'You can put a work queue between two programs' });
  await ok(b.run('cover', 'concepts'));
  return b;
}

/** A plain image of one gray. */
const image = (level: number, width = 400, height = 600): Buffer => encodePng({ width, height, rgb: Buffer.alloc(width * height * 3, level) });
const art = (b: Book, id: string, level = 20, file = 'pasted.png') => {
  b.write(`cover/art/${id}/.keep`, '');
  writeFileSync(join(b.dir, `cover/art/${id}/${file}`), image(level));
};
const record = (b: Book) => JSON.parse(b.read('cover/record.json')) as Record<string, { file: string; pages?: number; problems: string[]; ai?: { service: string } }>;

describe('cover sizes', () => {
  // KDP: white paper 0.002252 in a page, cream 0.0025, color 0.002347; wrap = 2 bleeds + 2 trims + spine.
  it('match KDP for three page counts', () => {
    expect(spineWidth(100, 'white', 'bw')).toBeCloseTo(0.2252, 4);
    expect(spineWidth(300, 'cream', 'bw')).toBeCloseTo(0.75, 4);
    expect(spineWidth(200, 'white', 'color')).toBeCloseTo(0.4694, 4);
    const size = wrapSize([6, 9], spineWidth(300, 'cream', 'bw'));
    expect(size.width).toBeCloseTo(13, 4);
    expect(size.height).toBeCloseTo(9.25, 4);
    expect(rules().kindle_px).toEqual([1600, 2560]);
  });

  const page = (pages: number) =>
    layout({ format: 'wrap', trim: [6, 9], pages, paper: 'white', interior: 'bw', art: null, colors: { background: '#000000', text: '#ffffff', accent: '#ffffff' }, words: { title: 'Queues', subtitle: '', author: 'A. Writer', back: 'About queues.' } });

  // @tg: verifies:: [[openspec:covers#Formats#Thin book]]
  it('puts no text on the spine of a thin book', () => {
    expect(spineHasText(78)).toBe(false);
    expect(page(78).items.filter((i) => i.part === 'spine')).toHaveLength(0);
    expect(page(200).items.filter((i) => i.part === 'spine')).toHaveLength(1);
  });

  it('keeps the words clear of the bar code and reports what does not fit', () => {
    const back = page(200).items.filter((i) => i.part === 'back text');
    for (const item of back) expect(item.y + item.height).toBeLessThan(0.125 + 9 - rules().barcode_in.height);
    const long = layout({ format: 'kindle', trim: [6, 9], pages: 0, paper: 'white', interior: 'bw', art: null, colors: { background: '#000000', text: '#ffffff', accent: '#ffffff' }, words: { title: 'Incomprehensibilities '.repeat(12), subtitle: '', author: 'A', back: '' } });
    expect(long.problems.join()).toContain('the title does not fit');
  });
});

describe('cover concepts', () => {
  // @tg: verifies:: [[openspec:covers#Cover concepts#Concepts for a book]]
  it('writes three concepts with prompts that ask for no text', async () => {
    const b = await withConcepts();
    for (const id of ['the-buffer', 'canal-lock', 'order-rail']) {
      expect(b.data(`cover/concepts/${id}.md`).prompt).toContain('No text');
    }
    const prompt = b.agent.calls().at(-1)!.prompt;
    expect(prompt).toContain('You can put a work queue between two programs');
  });

  // @tg: verifies:: [[openspec:covers#Cover concepts#No promise yet]]
  it('writes nothing without a promise', async () => {
    const b = await agentBook({ replies: CONCEPTS });
    const before = hashes(b.dir);
    const r = await b.run('cover', 'concepts');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book setup');
    expect(hashes(b.dir)).toEqual(before);
    expect(b.agent.calls()).toHaveLength(0);
  });
});

describe('art', () => {
  // The answers are recorded shapes of the two services' documented responses.
  const sent: { url: string; headers: IncomingMessage['headers']; body: Record<string, unknown> }[] = [];
  let server: Server;
  let url: string;

  beforeAll(async () => {
    const data = image(20).toString('base64');
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        sent.push({ url: req.url!, headers: req.headers, body: JSON.parse(body) as Record<string, unknown> });
        res.setHeader('content-type', 'application/json');
        if (req.url === '/gemini') res.end(JSON.stringify({ status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data }] }] }));
        else if (req.url === '/openai') res.end(JSON.stringify({ created: 1, data: [{ b64_json: data }] }));
        else {
          res.statusCode = 429;
          res.end('{"error":"quota"}');
        }
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.close());

  // @tg: verifies:: [[openspec:covers#Art from Gemini or ChatGPT#No key]]
  it('shows the prompt and the folder, sends nothing, and takes a saved image', async () => {
    const b = await withConcepts(['--shops', 'leanpub'], { BOOKKIT_GEMINI_URL: `${url}/gemini` });
    const before = sent.length;
    const r = await ok(b.run('cover', 'art', 'canal-lock', '--service', 'gemini'));
    expect(r.out).toContain('GEMINI_API_KEY is not set');
    expect(r.out).toContain('A calm picture number 1');
    expect(r.out).toContain('cover/art/canal-lock');
    expect(b.read('cover/art/canal-lock/prompt.txt')).toContain('A calm picture');
    expect(sent).toHaveLength(before);
    art(b, 'canal-lock');
    await ok(b.run('cover', 'build', 'canal-lock'));
    expect(record(b).leanpub!.ai!.service).toBe('pasted prompt');
  }, 60_000);

  // @tg: verifies:: [[openspec:covers#Art from Gemini or ChatGPT#Key stays private]]
  it('sends the prompt only and keeps the key out of the book', async () => {
    for (const [service, variable] of [['gemini', 'GEMINI_API_KEY'], ['openai', 'OPENAI_API_KEY']] as const) {
      const key = `secret-${service}-4711`;
      const b = await withConcepts([], { [variable]: key, BOOKKIT_GEMINI_URL: `${url}/gemini`, BOOKKIT_OPENAI_URL: `${url}/openai` });
      const r = await ok(b.run('cover', 'art', 'canal-lock', '--service', service));
      expect(r.out).toContain(`cover/art/canal-lock/${service}-1`);
      const request = sent.at(-1)!;
      expect(request.url).toBe(`/${service}`);
      expect(JSON.stringify(request.headers)).toContain(key);
      expect(JSON.stringify(request.body)).toContain('A calm picture number 1');
      expect(JSON.stringify(request.body)).not.toMatch(/Test Book|work queue between/);
      for (const file of Object.keys(hashes(b.dir))) expect(readFileSync(join(b.dir, file), 'utf8'), file).not.toContain(key);
    }
  }, 60_000);

  it('writes nothing when the service refuses', async () => {
    const b = await withConcepts([], { GEMINI_API_KEY: 'k', BOOKKIT_GEMINI_URL: `${url}/refuse` });
    const r = await b.run('cover', 'art', 'canal-lock', '--service', 'gemini');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('Gemini answered 429');
    expect(b.has('cover/art/canal-lock/gemini-1.jpg')).toBe(false);
  });
});

describe('text on the cover', () => {
  // @tg: verifies:: [[openspec:covers#Text set by the tool#Low contrast]]
  it('fails with the measured contrast', async () => {
    const b = await withConcepts(['--shops', 'leanpub']);
    art(b, 'canal-lock', 235);
    const r = await b.run('cover', 'build', 'canal-lock');
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/the title cannot be read on the art: contrast 1\.\d:1, at least 3:1/);
    expect((await b.run('cover', 'check')).code).toBe(1);
    art(b, 'canal-lock', 20);
    await ok(b.run('cover', 'build', 'canal-lock'));
    await ok(b.run('cover', 'check'));
  }, 60_000);

  it('takes a finished cover instead and checks its size', async () => {
    const b = await withConcepts(['--shops', 'leanpub']);
    writeFileSync(join(b.dir, 'small.png'), image(20, 100, 160));
    let r = await b.run('cover', 'import', 'small.png', '--for', 'leanpub');
    expect(r.out).toContain('at least 800 x 1200');
    writeFileSync(join(b.dir, 'full.png'), image(20, 1600, 2400));
    await ok(b.run('cover', 'import', 'full.png', '--for', 'leanpub'));
    await ok(b.run('cover', 'check'));
    b.write('cover/out/imported-leanpub.png', 'changed');
    r = await b.run('cover', 'check');
    expect(r.out).toContain('changed after it was checked');
  });
});

describe('formats and the production gate', () => {
  const validator = () => ({ PATH: `${fakeProgram('epubcheck', 'exit 0')}:${process.env.PATH}` });

  async function kdpBook() {
    const b = await agentBook({ replies: CONCEPTS, args: ['--early-access', 'no'], env: { ...NO_KEYS, ...validator() }, programs: { epubcheck: '5.1.0' } });
    b.set({ promise: 'You can put a work queue between two programs' });
    await toStage(b, CH, 'final');
    await ok(b.run('cover', 'concepts'));
    art(b, 'canal-lock');
    await ok(b.run('cover', 'build', 'canal-lock'));
    return b;
  }

  it('makes the three covers of one concept with the sizes the shops ask for', async () => {
    const b = await kdpBook();
    const made = record(b);
    expect(Object.keys(made).sort()).toEqual(['kindle', 'leanpub', 'wrap']);
    expect(imageSize(readFileSync(join(b.dir, 'cover/out/kindle.png')))).toMatchObject({ width: 1600, height: 2560 });
    expect(imageSize(readFileSync(join(b.dir, 'cover/out/leanpub.png')))).toMatchObject({ width: 1600, height: 2400 });
    expect(decodePng(readFileSync(join(b.dir, 'cover/out/leanpub.png'))).width).toBe(1600);
    expect(b.has('cover/out/kindle.tif')).toBe(true);
    expect(pdfText(join(b.dir, 'cover/out/wrap.pdf'))).toContain('Test Book');
    expect(made.wrap!.pages).toBeGreaterThan(0);
    await ok(b.run('cover', 'check'));
  }, 120_000);

  // @tg: verifies:: [[openspec:covers#Formats#Page count changed]]
  // @tg: verifies:: [[openspec:stage-gates#Cover condition#Wrap for another page count]]
  it('reports a wrap made for another page count and names both', async () => {
    const b = await kdpBook();
    const then = record(b).wrap!.pages!;
    await ok(b.yes('advance', '--book'));
    expect(bookStage(b.dir)).toBe('complete');
    writeBody(b, CH, Array.from({ length: 200 }, () => BODY).join('\n\n'));
    const check = await b.run('cover', 'check');
    expect(check.code).toBe(1);
    const said = new RegExp(`the wrap was made for ${then} pages and the interior has (\\d+)`);
    expect(Number(said.exec(check.out)![1])).toBeGreaterThan(then);
    const gate = await b.run('advance', '--book');
    expect(gate.code).toBe(1);
    expect(gate.out).toMatch(said);
    expect(bookStage(b.dir)).toBe('complete');
  }, 120_000);

  // @tg: verifies:: [[openspec:stage-gates#Cover condition#No paperback, no wrap]]
  it('asks a Leanpub book for no wrap', async () => {
    const b = await withConcepts(['--shops', 'leanpub']);
    await toStage(b, CH, 'final');
    art(b, 'canal-lock');
    await ok(b.run('cover', 'build', 'canal-lock'));
    expect(Object.keys(record(b))).toEqual(['leanpub']);
    await ok(b.yes('advance', '--book'));
    await ok(b.yes('advance', '--book'));
    expect(bookStage(b.dir)).toBe('production');
  }, 60_000);
});

describe('comparing and declaring', () => {
  // @tg: verifies:: [[openspec:covers#Compare#Choose a cover]]
  it('shows three candidates in both sizes on one sheet', async () => {
    const b = await withConcepts();
    art(b, 'canal-lock', 40);
    const r = await ok(b.run('cover', 'sheet'));
    expect(r.out).toContain('cover/sheet.pdf');
    const sheet = pdfText(join(b.dir, 'cover/sheet.pdf'));
    for (const name of ['the-buffer', 'canal-lock: pasted.png', 'order-rail']) expect(sheet).toContain(name);
    const source = b.read('.book/build/sheet.typ');
    expect(source.match(/width: 2\.2in/g)).toHaveLength(6);
    expect(source.match(/width: 0\.6in/g)).toHaveLength(6);
    expect(source.match(/-gray\.png/g)).toHaveLength(6);
  }, 60_000);

  // @tg: verifies:: [[openspec:covers#How the cover was made#Disclosure]]
  it('tells the KDP kit that AI-generated images are used', async () => {
    const b = await agentBook({ replies: CONCEPTS, args: ['--early-access', 'no', '--shops', 'kdp'], env: { ...NO_KEYS, PATH: `${fakeProgram('epubcheck', 'exit 0')}:${process.env.PATH}` }, programs: { epubcheck: '5.1.0' } });
    b.set({ promise: 'You can put a work queue between two programs' });
    await toStage(b, CH, 'final');
    await ok(b.run('cover', 'concepts'));
    art(b, 'canal-lock');
    b.write('cover/art/canal-lock/pasted.png.json', JSON.stringify({ service: 'openai', model: 'image-model', prompt: 'A calm picture', date: '2026-01-02' }));
    await ok(b.run('cover', 'build', 'canal-lock'));
    expect((await ok(b.run('cover', 'check'))).out).toContain('AI-generated images: yes');
    await ok(b.yes('advance', '--book'));
    await ok(b.yes('advance', '--book'));
    for (const edition of ['paperback', 'kindle']) await ok(b.yes('confirm', '--proof', edition));
    await ok(b.run('release', 'kdp'));
    const kit = b.read('dist/kdp/disclosure.md');
    expect(kit).toContain('AI-generated images: yes');
    expect(kit).toContain('openai, model image-model, 2026-01-02; prompt: A calm picture');
  }, 120_000);
});

describe('one cover for the files and the checks', () => {
  // @tg: verifies:: [[openspec:covers#Formats#Cover on record and in the config]]
  it('puts the checked cover on record into the EPUB, not an older one the config names', async () => {
    const b = await newBook();
    writeFileSync(join(b.dir, 'old.png'), image(200, 1600, 2400));
    writeFileSync(join(b.dir, 'new.png'), image(20, 1600, 2400));
    b.set({ 'layout.cover': 'old.png' });
    expect(epubCover(b.dir, requireConfig(b.dir), 'A').path).toBe(join(b.dir, 'old.png'));
    await ok(b.run('cover', 'import', join(b.dir, 'new.png'), '--for', 'kindle', '--ai-art', 'none'));
    expect(epubCover(b.dir, requireConfig(b.dir), 'A')).toEqual({ path: join(b.dir, record(b).kindle!.file), placeholder: false });
    expect((await ok(b.run('build', 'epub'))).out).toContain('layout.cover names old.png');
  });
});

describe('a book without agents', () => {
  it('still says what a cover needs', async () => {
    const b = await newBook();
    const r = await b.run('cover', 'check');
    expect(r.code).toBe(1);
    expect(r.out).toContain('book cover build');
    expect(requireConfig(b.dir).cover.source).toBe('prompts');
  });
});
