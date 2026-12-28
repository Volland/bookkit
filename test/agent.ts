// A stand-in for the agent program and for Eddie Doc: tests say what each role answers.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { newBook, temp, type Book, type FakeOptions } from './helpers.js';

const AGENT = `#!/usr/bin/env node
const fs = require('node:fs');
const file = process.env.FAKE_AGENT;
const role = process.env.BOOK_STAGE;
const prompt = fs.readFileSync(0, 'utf8');
fs.appendFileSync(file + '.log', JSON.stringify({ role, prompt, args: process.argv.slice(2) }) + '\\n');
const replies = JSON.parse(fs.readFileSync(file, 'utf8'));
let reply = replies[role];
if (Array.isArray(reply)) {
  reply = reply.shift();
  fs.writeFileSync(file, JSON.stringify(replies));
}
reply = reply || { data: role === 'rewriter' ? { edits: [] } : { findings: [] } };
if (role === 'rewriter') {
  const ids = [...prompt.matchAll(/"finding": "([^"]+)"/g)].map((m) => m[1]);
  reply.data.edits = reply.data.edits.flatMap((e) => (e.finding && e.finding !== '*' ? [e] : ids.map((finding) => ({ ...e, finding }))));
}
if (reply.sleep) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, reply.sleep);
if (reply.edit) {
  fs.mkdirSync(require('node:path').dirname(reply.edit), { recursive: true });
  fs.writeFileSync(reply.edit, reply.with || 'changed by the agent\\n');
}
if (reply.crash) { process.stdout.write('{"is_error":'); process.exit(137); }
process.stdout.write(JSON.stringify({
  is_error: false, subtype: 'success', structured_output: reply.data,
  ...(reply.cost === null ? {} : { total_cost_usd: reply.cost === undefined ? 0.1 : reply.cost }),
  modelUsage: reply.usage || { 'fake-model-1': {} },
}));
`;

export interface Reply {
  data?: unknown;
  cost?: number | null;
  /** A file that changes while the agent is at work, and what it then holds. */
  edit?: string;
  with?: string;
  crash?: boolean;
  sleep?: number;
  /** What each model cost, in the order Claude Code names them. */
  usage?: Record<string, { costUSD: number }>;
}

export type Replies = Record<string, Reply | Reply[]>;

export interface Call {
  role: string;
  prompt: string;
  args: string[];
}

export function fakeAgent(replies: Replies = {}) {
  const dir = temp();
  const program = join(dir, 'agent.js');
  writeFileSync(program, AGENT);
  chmodSync(program, 0o755);
  const file = join(dir, 'replies.json');
  writeFileSync(file, JSON.stringify(replies));
  return {
    env: { BOOKKIT_AGENT: program, FAKE_AGENT: file },
    set: (next: Replies) => writeFileSync(file, JSON.stringify(next)),
    calls: (): Call[] => (existsSync(`${file}.log`) ? readFileSync(`${file}.log`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Call) : []),
  };
}

export type Agent = ReturnType<typeof fakeAgent>;

export async function agentBook(o: FakeOptions & { args?: string[]; replies?: Replies; workflow?: string } = {}): Promise<Book & { agent: Agent }> {
  const agent = fakeAgent(o.replies);
  const b = await newBook({
    ...o,
    env: { ...agent.env, ...o.env },
    programs: { claude: '2.1.0', ...o.programs },
    args: ['--workflow', o.workflow ?? 'assisted', ...(o.args ?? [])],
  });
  return Object.assign(b, { agent });
}

export const found = (chapter: string, quote: string, more: Record<string, string> = {}) => ({
  chapter,
  quote,
  kind: 'clarity',
  severity: 'major',
  note: 'hard to follow',
  ...more,
});

export const findings = (...list: object[]): Reply => ({ data: { findings: list } });
/** An edit without a finding answers for whichever finding the rewriter was given. */
export const edits = (...list: object[]): Reply => ({ data: { edits: list } });

/** A fake Eddie Doc that lists the given items, shaped like the output of Eddie Doc 1.5.0. */
export function fakeEddie(items: Record<string, unknown>[]) {
  const dir = temp();
  const file = join(dir, 'items.json');
  writeFileSync(file, JSON.stringify(items));
  const program = join(dir, 'eddie.js');
  writeFileSync(
    program,
    `#!/usr/bin/env node
const fs = require('node:fs');
const [cmd, ...args] = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(file)} + '.log', JSON.stringify([cmd, ...args]) + '\\n');
const items = JSON.parse(fs.readFileSync(${JSON.stringify(file)}, 'utf8'));
if (cmd === 'list') console.log(JSON.stringify({ mapping: {}, items }));
else if (cmd === 'extract') console.log(JSON.stringify(items));
else if (cmd === 'stamp') fs.writeFileSync(args[args.indexOf('-o') + 1], 'stamped');
else console.log('{}');
`,
  );
  chmodSync(program, 0o755);
  return {
    env: { BOOKKIT_EDDIE: program },
    set: (next: Record<string, unknown>[]) => writeFileSync(file, JSON.stringify(next)),
    calls: (): string[][] => (existsSync(`${file}.log`) ? readFileSync(`${file}.log`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as string[]) : []),
  };
}

export const mark = (id: string, n: number, kind: string, more: Record<string, unknown> = {}) => ({
  id, number: n, kind, bucket: 'open', score: 1, author: 'Ann', comment: '', markedText: '', anchoredText: '', ...more,
});
