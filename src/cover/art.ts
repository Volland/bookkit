// Art from an image service with the author's own key, or a prompt to paste. Only the prompt is
// sent, and the key stays in the environment.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { requireConfig, type Config } from '../config.js';
import { BookError, EXIT, today, type Io } from '../io.js';
import { withLock } from '../lock.js';
import { readIf, walk, write } from '../project.js';
import { readConcept } from './concepts.js';
import type { Made } from './record.js';

export const artDir = (concept: string): string => `cover/art/${concept}`;
export const artFiles = (root: string, concept: string): string[] => walk(root, artDir(concept)).filter((p) => /\.(png|jpe?g)$/i.test(p));

export const KEY_VARIABLE: Record<string, string> = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY' };

interface Adapter {
  model(config: Config): string;
  extension: string;
  /** Image files as base64. */
  make(prompt: string, model: string, key: string, io: Io): Promise<string[]>;
}

async function post(url: string, headers: Record<string, string>, body: object, service: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(300_000) });
  } catch (e) {
    throw new BookError(`${service} could not be reached: ${(e as Error).message}`, EXIT.failed);
  }
  const text = await res.text();
  if (!res.ok) throw new BookError(`${service} answered ${res.status}: ${text.slice(0, 300)}`, EXIT.failed);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BookError(`${service} did not answer with JSON`, EXIT.failed);
  }
}

// Request shapes as documented on 2026-12-26; model names are settings because they change often.
const ADAPTERS: Record<'gemini' | 'openai', Adapter> = {
  gemini: {
    model: (c) => c.cover.gemini_model,
    extension: 'jpg',
    async make(prompt, model, key, io) {
      const url = io.env.BOOKKIT_GEMINI_URL || 'https://generativelanguage.googleapis.com/v1beta/interactions';
      const answer = (await post(url, { 'x-goog-api-key': key, 'api-revision': '2026-05-20' }, { model, input: prompt, response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '2:3', image_size: '2K' } }, 'Gemini')) as {
        steps?: { type: string; content?: { type: string; data?: string }[] }[];
      };
      return (answer.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).flatMap((c) => (c.type === 'image' && c.data ? [c.data] : []));
    },
  },
  openai: {
    model: (c) => c.cover.openai_model,
    extension: 'png',
    async make(prompt, model, key, io) {
      const url = io.env.BOOKKIT_OPENAI_URL || 'https://api.openai.com/v1/images/generations';
      const answer = (await post(url, { authorization: `Bearer ${key}` }, { model, prompt, size: '1024x1536', n: 1, output_format: 'png' }, 'ChatGPT')) as { data?: { b64_json?: string }[] };
      return (answer.data ?? []).flatMap((d) => (d.b64_json ? [d.b64_json] : []));
    },
  },
};

/** What made an image: its record, or a pasted prompt when it was saved by hand. */
export function madeBy(root: string, concept: string, file: string): Made {
  const own = readIf(root, `${file}.json`);
  if (own) return JSON.parse(own) as Made;
  return { service: 'pasted prompt', model: 'not recorded', prompt: readConcept(root, concept).prompt, date: '' };
}

export interface Art {
  /** Images written by a service; empty when the prompt is to be pasted. */
  files: string[];
  prompt: string;
  folder: string;
  why?: string;
}

// @tg: implements:: [[openspec:covers#Art from Gemini or ChatGPT]]
export async function makeArt(root: string, io: Io, id: string, service?: string): Promise<Art> {
  const config = requireConfig(root);
  const concept = readConcept(root, id);
  const chosen = service ?? config.cover.source;
  if (!['gemini', 'openai', 'prompts', 'file'].includes(chosen)) throw new BookError('--service is gemini, openai or prompts');
  const folder = artDir(id);
  const adapter = chosen === 'gemini' || chosen === 'openai' ? ADAPTERS[chosen] : null;
  const key = adapter ? io.env[KEY_VARIABLE[chosen]!] : undefined;
  if (!adapter || !key) {
    withLock(root, io, 'book cover art', () => write(root, `${folder}/prompt.txt`, `${concept.prompt}\n`));
    return { files: [], prompt: concept.prompt, folder, why: adapter ? `${KEY_VARIABLE[chosen]} is not set` : undefined };
  }
  const model = adapter.model(config);
  const images = await adapter.make(concept.prompt, model, key, io);
  if (!images.length) throw new BookError(`${chosen} returned no image; nothing was written`, EXIT.failed);
  const files = withLock(root, io, 'book cover art', () => images.map((data) => {
    let i = 1;
    while (existsSync(join(root, `${folder}/${chosen}-${i}.${adapter.extension}`))) i++;
    const file = `${folder}/${chosen}-${i}.${adapter.extension}`;
    write(root, file, Buffer.from(data, 'base64'));
    write(root, `${file}.json`, `${JSON.stringify({ service: chosen, model, prompt: concept.prompt, date: today(io) } satisfies Made, null, 2)}\n`);
    return file;
  }));
  return { files, prompt: concept.prompt, folder };
}
