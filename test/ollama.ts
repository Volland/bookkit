// A stand-in for Ollama. It is a process of its own, because the tool waits for each answer.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll } from 'vitest';
import { temp } from './helpers.js';

export interface FakeModel {
  capabilities?: string[];
  context?: number;
  remote?: string;
}

export interface ChatReply {
  data?: unknown;
  /** Raw content instead of data. */
  content?: string;
  done?: 'stop' | 'length';
  status?: number;
  error?: string;
  sleep?: number;
}

export interface Chat {
  model: string;
  messages: { content: string }[];
  format: object;
  think?: boolean;
  truncate: boolean;
  options: { num_ctx: number; num_predict: number };
}

const SERVER = `
const fs = require('node:fs');
const file = process.argv[1];
require('node:http').createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const { models, chat } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    const caps = (m) => m.capabilities || ['completion'];
    if (req.url === '/api/tags') return send(200, { models: Object.entries(models).map(([name, m]) => ({ name, capabilities: caps(m), ...(m.remote ? { remote_host: m.remote } : {}) })) });
    const ask = JSON.parse(body);
    const m = models[ask.model];
    if (!m) return send(404, { error: "model '" + ask.model + "' not found" });
    if (req.url === '/api/show') return send(200, { capabilities: caps(m), model_info: { 'fake.context_length': m.context || 131072 }, ...(m.remote ? { remote_host: m.remote } : {}) });
    fs.appendFileSync(file + '.log', JSON.stringify(ask) + '\\n');
    setTimeout(() => {
      if (chat.status) return send(chat.status, { error: chat.error });
      send(200, { message: { content: chat.content === undefined ? JSON.stringify(chat.data || { findings: [] }) : chat.content }, done_reason: chat.done || 'stop', prompt_eval_count: 1 });
    }, chat.sleep || 0);
  });
}).listen(0, '127.0.0.1', function () { console.log(this.address().port); });
`;

const running: { kill(): void }[] = [];
afterAll(() => running.forEach((p) => p.kill()));

export async function fakeOllama(models: Record<string, FakeModel> = { 'local:latest': {} }, chat: ChatReply = {}) {
  const file = join(temp(), 'ollama.json');
  const set = (next: ChatReply): void => writeFileSync(file, JSON.stringify({ models, chat: next }));
  set(chat);
  const child = spawn(process.execPath, ['-e', SERVER, file], { stdio: ['ignore', 'pipe', 'inherit'] });
  running.push(child);
  const port = await new Promise<string>((done) => child.stdout.once('data', (d: Buffer) => done(d.toString().trim())));
  return {
    env: { OLLAMA_HOST: `127.0.0.1:${port}` },
    set,
    chats: (): Chat[] => (existsSync(`${file}.log`) ? readFileSync(`${file}.log`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Chat) : []),
  };
}
