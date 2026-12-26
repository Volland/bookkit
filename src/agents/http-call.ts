// One HTTP request for a caller that waits: a JSON request on standard input, a JSON reply on
// standard output. It uses node:http because `fetch` gives up on an answer after five minutes.
import { readFileSync } from 'node:fs';
import { request as http } from 'node:http';
import { request as https } from 'node:https';

const { url, body } = JSON.parse(readFileSync(0, 'utf8')) as { url: string; body?: unknown };
const say = (reply: object): void => void process.stdout.write(JSON.stringify(reply));
const text = body === undefined ? undefined : JSON.stringify(body);

const req = (url.startsWith('https:') ? https : http)(url, { method: text === undefined ? 'GET' : 'POST', headers: text === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } }, (res) => {
  const parts: Buffer[] = [];
  res.on('data', (c: Buffer) => parts.push(c));
  res.on('end', () => say({ status: res.statusCode, text: Buffer.concat(parts).toString('utf8') }));
  res.on('error', (e) => say({ error: e.message }));
});
req.on('error', (e: NodeJS.ErrnoException) => say({ error: e.message || e.code || 'no connection' }));
req.end(text);
