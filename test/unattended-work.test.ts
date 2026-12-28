import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { agentBook, fakeAgent, findings, found } from './agent.js';
import { chapter, hashes, newBook, ok, toStage, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const TEXT = 'A queue keeps work until a worker is ready.\n\nThe worker takes one item and then asks for another.';

interface Step {
  id: string;
  chapter: string;
  actor: string;
  command: string;
  reason: string;
  since?: string;
  optional?: boolean;
}

const steps = async (b: Book, ...args: string[]): Promise<Step[]> => (JSON.parse((await ok(b.run('next', '--json', ...args))).out) as { steps: Step[] }).steps;
const step = async (b: Book, id = CH) => (await steps(b)).find((s) => s.chapter === id && !s.optional)!;

async function inStage(b: Book, to: string) {
  writeBody(b, CH, TEXT);
  await toStage(b, CH, to);
}

/** Set the stage as if the chapter had come there, for books whose reviews are agents'. */
function put(b: Book, stage: string, id = CH) {
  writeBody(b, id, TEXT);
  b.write(chapter(id), b.read(chapter(id)).replace(/^stage: \w+$/m, `stage: ${stage}`));
  b.write('.book/history.jsonl', `${b.read('.book/history.jsonl')}${JSON.stringify({ date: new Date().toISOString(), action: 'advance', target: chapter(id), to: stage })}\n`);
}

describe('next steps', () => {
  // @tg: verifies:: [[openspec:unattended-work#Next steps#Ready for the editor]]
  it('names the send command with the editor and the format', async () => {
    const b = await newBook({ args: ['--workflow', 'editor', '--editorial-reviewer', 'Ann', '--editor-format', 'pdf'] });
    await inStage(b, 'editorial');
    const before = hashes(b.dir);
    expect(await step(b)).toMatchObject({ actor: 'tool', command: `book send ${CH} --to "Ann" --as editorial --format pdf` });
    expect((await ok(b.run('status'))).out).toContain(`book send ${CH} --to "Ann"`);
    expect(hashes(b.dir)).toEqual(before);
  });

  // @tg: verifies:: [[openspec:unattended-work#Next steps#Waiting for the editor]]
  it('shows who has the chapter and since when', async () => {
    const b = await newBook({ args: ['--workflow', 'editor', '--editorial-reviewer', 'Ann'] });
    await inStage(b, 'editorial');
    b.write(`.book/sent/${CH}-ann-1.json`, JSON.stringify({ id: `${CH}-ann-1`, to: 'Ann', role: 'editorial', date: '2026-12-01T10:00:00.000Z', format: 'docx', chapter: chapter(CH), fingerprint: 'v1:x', file: 'x', text: 'x' }));
    expect(await step(b)).toMatchObject({ actor: 'outside editor', since: '2026-12-01T10:00:00.000Z' });
    expect((await ok(b.run('next'))).out).toContain('Ann has the docx of 01-introduction, since 2026-12-01');
  });

  // @tg: verifies:: [[openspec:unattended-work#Next steps#Waiting for triage]]
  it('asks the author to decide and says on how many findings', async () => {
    const b = await agentBook({ replies: { technical: findings(found(CH, 'keeps work'), found(CH, 'takes one item')) } });
    put(b, 'alpha');
    await ok(b.run('review', CH, '--as', 'technical'));
    expect(await step(b)).toMatchObject({ actor: 'author', command: `book triage ${CH}`, reason: '2 finding(s) wait for your decision' });
  });
});

describe('optional reviews', () => {
  // @tg: verifies:: [[openspec:unattended-work#Optional reviews#Continuity suggested]]
  it('lists continuity over a finished book and needs it for no gate', async () => {
    const b = await agentBook({ args: ['--shops', 'leanpub', '--early-access', 'no'] });
    put(b, 'editorial');
    await ok(b.run('review', CH, '--as', 'clarity'));
    await ok(b.run('review', CH, '--as', 'copy'));
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    expect(await steps(b)).toContainEqual(expect.objectContaining({ chapter: 'book', actor: 'agent', command: 'book review --book --as continuity', optional: true }));
    await ok(b.yes('advance', '--book'));
    expect(b.data('manuscript/book.md').stage).toBe('complete');
  });
});

describe('next steps as data', () => {
  async function mixed() {
    const b = await agentBook();
    put(b, 'alpha');
    await ok(b.run('add', '02-second'));
    return b;
  }

  // @tg: verifies:: [[openspec:unattended-work#Next steps as data#Steps for a script]]
  it('keeps the steps of an agent, each runnable without a question', async () => {
    const b = await mixed();
    const list = await steps(b, '--for', 'agent');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((s) => s.actor === 'agent')).toBe(true);
    for (const s of list) await ok(b.run(...s.command.split(' ').slice(1)));
    expect(b.io.asked).toEqual([]);
  });

  // @tg: verifies:: [[openspec:unattended-work#Next steps as data#Same step, same identity]]
  it('gives the same identities while nothing changed', async () => {
    const b = await mixed();
    const first = (await steps(b)).map((s) => s.id);
    expect((await steps(b)).map((s) => s.id)).toEqual(first);
    writeBody(b, CH, `${TEXT}\n\nOne more sentence.`);
    expect((await steps(b)).map((s) => s.id)).not.toEqual(first);
  });
});

describe('commands without a person', () => {
  // @tg: verifies:: [[openspec:unattended-work#Commands without a person#Improvement stops for triage]]
  it('exits 3 and names the triage command', async () => {
    const b = await agentBook({ replies: { technical: findings(found(CH, 'keeps work')) } });
    put(b, 'alpha');
    const r = await b.run('improve', CH);
    expect(r.code).toBe(3);
    expect(r.out).toContain(`book triage ${CH}`);
  });

  // @tg: verifies:: [[openspec:unattended-work#Commands without a person#Approval from a script]]
  it('exits 3 on an approval and records nothing', async () => {
    const b = await agentBook();
    put(b, 'editorial');
    const before = hashes(b.dir);
    const r = await b.run('approve', CH);
    expect(r.code).toBe(3);
    expect(r.out).toContain(`book approve ${CH}`);
    expect(hashes(b.dir)).toEqual(before);
  });

  it('asks nothing on any command without a terminal', async () => {
    const b = await agentBook();
    put(b, 'alpha');
    for (const args of [['triage', CH], ['approve', CH], ['setup'], ['lesson', 'adopt', 'x'], ['origin', CH, '--set', 'author', '--reason', 'r'], ['upgrade'], ['improve', CH], ['next']]) {
      await b.run(...args);
    }
    expect(b.io.asked).toEqual([]);
  });
});

/** The command line as its own process, as a second program would run it. */
const cli = (b: Book, args: string[], env: Record<string, string>) =>
  new Promise<{ code: number | null; out: string }>((done) => {
    const p = spawn(process.execPath, [join(process.cwd(), 'dist', 'cli.js'), ...args], { cwd: b.dir, env: { ...b.io.env, ...env } });
    let out = '';
    p.stdout.on('data', (d) => (out += String(d)));
    p.on('close', (code) => done({ code, out }));
  });

describe('one writer at a time', () => {
  // @tg: verifies:: [[openspec:unattended-work#One writer at a time#Two reviews at once]]
  it('stores both reviews run at the same time', async () => {
    const agent = fakeAgent({ technical: { data: { findings: [] }, sleep: 300 } });
    const b = await agentBook();
    put(b, 'alpha');
    await ok(b.run('add', '02-second'));
    put(b, 'alpha', '02-second');
    // The agent program has to be on PATH for the command to see it as installed.
    const { chmodSync, writeFileSync } = await import('node:fs');
    const { temp } = await import('./helpers.js');
    const bin = temp();
    writeFileSync(join(bin, 'claude'), `#!/bin/sh\n[ "$1" = "--version" ] && echo 2.1.0 && exit 0\nexec "${agent.env.BOOKKIT_AGENT}" "$@"\n`);
    chmodSync(join(bin, 'claude'), 0o755);
    const env = { ...agent.env, BOOKKIT_AGENT: join(bin, 'claude'), PATH: `${bin}:${process.env.PATH}` };
    const [a, c] = await Promise.all([cli(b, ['review', CH, '--as', 'technical'], env), cli(b, ['review', '02-second', '--as', 'technical'], env)]);
    expect([a.code, c.code], `${a.out}${c.out}`).toEqual([0, 0]);
    const reviews = Object.keys(hashes(b.dir)).filter((f) => /^reviews\/[^/]+\.md$/.test(f));
    expect(reviews).toHaveLength(2);
    const events = b.read('.book/history.jsonl').trim().split('\n').map((l) => JSON.parse(l) as { date: string });
    expect(events.map((e) => e.date)).toEqual(events.map((e) => e.date).sort());
  });

  // @tg: verifies:: [[openspec:unattended-work#One writer at a time#Lock left behind]]
  it('removes the lock of a stopped program, says so and runs', async () => {
    const b = await newBook({ env: { BOOKKIT_LOCK_WAIT_MS: '100' } });
    b.write('.book/lock', JSON.stringify({ pid: 999999, host: hostname(), command: 'book apply', since: '2026-12-01T00:00:00.000Z' }));
    const r = await ok(b.run('add', '02-second'));
    expect(r.out).toContain('removed the lock left by `book apply`');
    expect(b.has('.book/lock')).toBe(false);
    b.write('.book/lock', JSON.stringify({ pid: process.ppid, host: hostname(), command: 'book apply', since: '2026-12-01T00:00:00.000Z' }));
    const busy = await b.run('add', '03-third');
    expect(busy.code).toBe(2);
    expect(busy.out).toContain('book apply');
    expect(busy.out).toContain('2026-12-01');
  });
});

describe('commands of the author', () => {
  // @tg: verifies:: [[openspec:unattended-work#One writer at a time#Another command is writing]]
  it('write nothing while another command holds the lock', async () => {
    const b = await newBook({ env: { BOOKKIT_LOCK_WAIT_MS: '50' } });
    await inStage(b, 'alpha');
    const opened = /opened reviews\/(\S+)\.md/.exec((await ok(b.run('review', CH, '--as', 'technical', '--by', 'Tess'))).out)![1]!;
    const lesson = (name: string, status: string) => b.write(`notes/lessons/${name}.md`, `---\ntype: Lesson\nkind: clarity\nstatus: ${status}\nrule: rule of ${name}\n---\n# ${name}\n\napplies_to:: [[manuscript/book]]\n`);
    lesson('one', 'proposed');
    lesson('two', 'adopted');
    b.write('cover/concepts/x.md', '---\ntype: CoverConcept\nprompt: A calm picture\n---\n# X\n');
    b.write('.book/lock', JSON.stringify({ pid: process.ppid, host: hostname(), command: 'book apply', since: '2026-12-01T00:00:00.000Z' }));
    const before = hashes(b.dir);
    for (const argv of [['review', opened, '--finish'], ['lesson', 'adopt', 'one'], ['lesson', 'discard', 'one'], ['lesson', 'teach', 'two', '--role', 'draft'], ['cover', 'art', 'x', '--service', 'prompts'], ['upgrade']]) {
      const r = await b.yes(...argv);
      expect(r.code, `${argv.join(' ')}: ${r.out}`).toBe(2);
      expect(r.out).toContain('another command is writing: `book apply`');
      expect(hashes(b.dir), argv.join(' ')).toEqual(before);
    }
    rmSync(join(b.dir, '.book/lock'));
    await ok(b.yes('review', opened, '--finish'));
    await ok(b.yes('lesson', 'adopt', 'one'));
  });
});

describe('work is not paid twice', () => {
  // @tg: verifies:: [[openspec:unattended-work#Work is not paid twice#Nightly run on an unchanged chapter]]
  it('starts no agent for a text already reviewed', async () => {
    const b = await agentBook();
    put(b, 'alpha');
    await ok(b.run('review', CH, '--as', 'technical'));
    const r = await ok(b.run('review', CH, '--as', 'technical'));
    expect(r.out).toContain('a current technical review of this text exists: reviews/');
    expect(b.agent.calls()).toHaveLength(1);
    await ok(b.run('review', CH, '--as', 'technical', '--again'));
    expect(b.agent.calls()).toHaveLength(2);
  });
});

describe('spending limits', () => {
  const round = (cost: number | null) => ({ technical: { data: { findings: [] }, cost }, clarity: { data: { findings: [found(CH, 'keeps work', { kind: 'wording' })] }, cost }, copy: { data: { findings: [] }, cost } });

  // @tg: verifies:: [[openspec:unattended-work#Spending limits#Limit reached in a loop]]
  it('starts no further run once the command reached its limit and keeps what is done', async () => {
    const b = await agentBook({ replies: round(1) });
    put(b, 'editorial');
    b.set({ 'limits.command_usd': 1 });
    const r = await b.run('improve', CH, '--auto', 'wording');
    expect(r.code).toBe(3);
    expect(r.out).toContain('this command spent $1.00, the limit is $1.00');
    expect(b.agent.calls()).toHaveLength(1);
    expect(Object.keys(hashes(b.dir)).filter((f) => /^reviews\/[^/]+\.md$/.test(f))).toHaveLength(1);
    expect((await ok(b.run('status'))).out).toContain('Agent cost this month: $1.00');
    b.set({ 'limits.command_usd': 0, 'limits.month_usd': 1 });
    const month = await b.run('review', CH, '--as', 'copy');
    expect(month.code).toBe(3);
    expect(month.out).toContain('this month cost $1.00');
  });

  // @tg: verifies:: [[openspec:unattended-work#Spending limits#Cost unknown]]
  it('limits the number of runs when no cost is reported', async () => {
    const b = await agentBook({ replies: round(null) });
    put(b, 'editorial');
    b.set({ 'limits.runs': 1 });
    const r = await b.run('improve', CH, '--auto', 'wording');
    expect(r.code).toBe(3);
    expect(r.out).toContain('1 runs without a known cost, the limit is 1');
    expect(b.agent.calls()).toHaveLength(1);
  });
});

describe('size of the input', () => {
  it('shows what a review would read and runs nothing', async () => {
    const b = await agentBook({ replies: { technical: findings() } });
    writeBody(b, CH, TEXT);
    const r = await ok(b.run('review', CH, '--as', 'technical', '--dry-run'));
    expect(r.out).toMatch(/would read \d+ characters/);
    expect(b.agent.calls()).toHaveLength(0);
  });
});

describe('the nightly example script', () => {
  it('runs the steps that need no person and lists the rest', async () => {
    const agent = fakeAgent({ technical: findings(found(CH, 'then asks for')) });
    const b = await agentBook();
    put(b, 'alpha');
    const { chmodSync, writeFileSync } = await import('node:fs');
    const { execFileSync } = await import('node:child_process');
    const { temp } = await import('./helpers.js');
    const bin = temp();
    writeFileSync(join(bin, 'claude'), `#!/bin/sh\n[ "$1" = "--version" ] && echo 2.1.0 && exit 0\nexec "${agent.env.BOOKKIT_AGENT}" "$@"\n`);
    writeFileSync(join(bin, 'book'), `#!/bin/sh\nexec "${process.execPath}" "${join(process.cwd(), 'dist', 'cli.js')}" "$@"\n`);
    for (const p of ['claude', 'book']) chmodSync(join(bin, p), 0o755);
    const env = { ...b.io.env, ...agent.env, BOOKKIT_AGENT: join(bin, 'claude'), PATH: `${bin}:${process.env.PATH}` };
    const out = execFileSync('sh', [join(process.cwd(), 'scripts', 'nightly-example.sh'), b.dir], { env, encoding: 'utf8' });
    expect(out).toContain('== book review 01-introduction --as technical');
    expect(out).toContain('book triage 01-introduction');
    expect(agent.calls()).toHaveLength(1);
  });
});
