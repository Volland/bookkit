import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { parseConfig, requireConfig } from '../dist/config.js';
import { ROLES } from '../dist/agents/models.js';
import { address, roomFor } from '../dist/agents/ollama.js';
import { planted, score } from '../dist/agents/trial.js';
import { currentReview } from '../dist/review/run.js';
import { setFront } from '../dist/markdown.js';
import { requireFile } from '../dist/project.js';
import { agentBook, found, type Replies } from './agent.js';
import { fakeOllama, type ChatReply, type FakeModel } from './ollama.js';
import { chapter, hashes, ok, toStage, writeBody } from './helpers.js';

const CH = '01-introduction';
const QUOTE = 'A queue keeps work until a worker is ready';
const LOCAL = 'ollama/local:latest';

/** A book whose copy role runs on the fake Ollama. */
async function hybrid(o: { chat?: ChatReply; models?: Record<string, FakeModel>; replies?: Replies; claude?: string | null; env?: Record<string, string> } = {}) {
  const ollama = await fakeOllama(o.models, o.chat);
  const b = await agentBook({ replies: o.replies, programs: { claude: o.claude === undefined ? '2.1.0' : o.claude }, env: { ...ollama.env, ...o.env } });
  writeBody(b, CH);
  b.set({ 'agents.roles.copy': LOCAL });
  return Object.assign(b, { ollama });
}

const reviews = (dir: string) => Object.keys(hashes(dir)).filter((f) => /^reviews\/[^/]+\.md$/.test(f));
/** Everything but the record of a run. */
const content = (dir: string) => Object.fromEntries(Object.entries(hashes(dir)).filter(([f]) => !f.startsWith('.book/runs/')));
const copy = (b: { run(...a: string[]): Promise<{ code: number; out: string }> }, ...more: string[]) => b.run('review', CH, '--as', 'copy', ...more);
const typo: ChatReply = { data: { findings: [found(CH, QUOTE, { kind: 'typo' })] } };

describe('model per role', () => {
  // @tg: verifies:: [[openspec:agent-models#Model per role#One role local]]
  it('runs only the named role on the local model', async () => {
    const b = await hybrid();
    await ok(copy(b));
    expect(b.agent.calls()).toEqual([]);
    expect(b.ollama.chats()).toMatchObject([{ model: 'local:latest' }]);
    await ok(b.run('review', CH, '--as', 'technical'));
    expect(b.agent.calls().map((c) => c.role)).toEqual(['technical']);
    expect(b.ollama.chats()).toHaveLength(1);
  });

  // @tg: verifies:: [[openspec:agent-models#Model per role#Book without the setting]]
  it('keeps Claude and the model of the role file without the setting', async () => {
    const b = await agentBook();
    writeBody(b, CH);
    b.write('book.config.yaml', b.read('book.config.yaml').replace(/^# the model of each role.*\nagents:\n(?: .*\n)+/m, ''));
    expect(b.read('book.config.yaml')).not.toContain('agents:');
    await ok(copy(b));
    const args = b.agent.calls()[0]!.args;
    expect(args[args.indexOf('--model') + 1]).toBe('haiku');
  });

  it('takes a model of Claude from the config, and keeps it through an upgrade', async () => {
    const b = await agentBook();
    writeBody(b, CH);
    b.set({ 'agents.roles.copy': 'claude/opus' });
    await b.yes('upgrade');
    await ok(copy(b));
    const args = b.agent.calls()[0]!.args;
    expect(args[args.indexOf('--model') + 1]).toBe('opus');
  });

  // @tg: verifies:: [[openspec:agent-models#Model per role#Unknown role or service]]
  it('names the line of an unknown role or service and what is valid', async () => {
    const { errors } = parseConfig('title: T\nauthor: me\nagents:\n  default: llama/x\n  roles:\n    copi: claude\n    copy: ollama\n  ollama:\n    context: 0\n');
    expect(errors.map((e) => e.line)).toEqual([4, 6, 7, 9]);
    expect(errors[0]!.message).toContain('`ollama/<model>`');
    expect(errors[1]!.message).toContain('technical, beta');
    const b = await hybrid();
    b.set({ 'agents.roles.copy': 'llama/x' });
    const r = await copy(b);
    expect(r.code).not.toBe(0);
    expect(r.out).toMatch(/book\.config\.yaml:\d+: .*llama\/x/);
  });

  it('knows every role of the tool', () => {
    expect([...ROLES].sort()).toEqual(readdirSync('agents').map((f) => /^book-(.*)\.md$/.exec(f)![1]).sort());
  });
});

describe('roles on a local model', () => {
  // @tg: verifies:: [[openspec:agent-models#Roles on a local model#Copy review without Claude Code]]
  it('reviews without Claude Code, with the same instructions and checks', async () => {
    const b = await hybrid({ claude: null, chat: typo });
    await ok(copy(b));
    expect(reviews(b.dir)).toHaveLength(1);
    expect((await b.run('check')).out).not.toMatch(/reviews\/.*error/);
    const [chat] = b.ollama.chats();
    expect(chat!.messages[0]!.content).toContain('You are the copy editor');
    expect(chat!.messages[0]!.content).toContain(QUOTE);
    expect(chat).toMatchObject({ truncate: false, format: { required: ['findings'] } });
  });

  // @tg: verifies:: [[openspec:agent-models#Roles on a local model#Invented quote]]
  it('drops and counts a finding whose quote is not in the chapter', async () => {
    const b = await hybrid({ chat: { data: { findings: [found(CH, 'words nobody wrote'), found(CH, QUOTE)] } } });
    expect((await ok(copy(b))).out).toContain('1 finding(s), 1 dropped');
  });

  // @tg: verifies:: [[openspec:agent-models#Roles on a local model#Model that can think]]
  it('asks for thinking only when the model can', async () => {
    const thinks = await hybrid({ models: { 'local:latest': { capabilities: ['completion', 'thinking'] } } });
    await ok(copy(thinks));
    expect(thinks.ollama.chats()[0]!.think).toBe(true);
    const plain = await hybrid();
    await ok(copy(plain));
    expect(plain.ollama.chats()[0]).not.toHaveProperty('think');
  });
});

describe('local means local', () => {
  // @tg: verifies:: [[openspec:agent-models#Local means local#Cloud model of Ollama]]
  it('refuses a model that runs elsewhere and sends nothing', async () => {
    const b = await hybrid({ models: { 'local:latest': { remote: 'https://ollama.com:443' } } });
    const r = await copy(b);
    expect(r.code).toBe(2);
    expect(r.out).toContain('would leave this machine');
    expect(b.ollama.chats()).toEqual([]);
  });

  it('refuses the cloud service as the address', async () => {
    const b = await hybrid({ env: { OLLAMA_HOST: 'ollama.com' } });
    const r = await copy(b);
    expect(r.code).toBe(2);
    expect(r.out).toContain('cloud service');
  });
});

describe('no silent switch', () => {
  const refused = async (b: Awaited<ReturnType<typeof hybrid>>, says: RegExp | string) => {
    const before = content(b.dir);
    const r = await copy(b);
    expect(r.code).toBe(2);
    expect(r.out).toMatch(says);
    expect(content(b.dir)).toEqual(before);
    expect(b.agent.calls()).toEqual([]);
    return r;
  };

  // @tg: verifies:: [[openspec:agent-models#No silent switch#Ollama is off]]
  it('stops and names the address when Ollama is off', async () => {
    await refused(await hybrid({ env: { OLLAMA_HOST: '127.0.0.1:9' } }), /does not answer at http:\/\/127\.0\.0\.1:9/);
  });

  // @tg: verifies:: [[openspec:agent-models#No silent switch#Model not installed]]
  it('shows how to get a missing model', async () => {
    await refused(await hybrid({ models: {} }), /ollama pull local:latest/);
  });

  // @tg: verifies:: [[openspec:agent-models#No silent switch#Chapter too long]]
  it('sends nothing when the chapter does not fit, and says what allows more', async () => {
    const b = await hybrid();
    b.set({ 'agents.ollama.context': 8500 });
    await refused(b, /agents\.ollama\.context/);
    expect(b.ollama.chats()).toEqual([]);
  });

  it('says the same when Ollama itself refuses the length', async () => {
    await refused(await hybrid({ chat: { status: 400, error: 'request (6029 tokens) exceeds the available context size (2048 tokens)' } }), /too long.*6029 tokens/);
  });

  // @tg: verifies:: [[openspec:agent-models#No silent switch#Answer cut off]]
  it('records a cut answer as failed and writes no review', async () => {
    const b = await hybrid({ chat: { ...typo, done: 'length' } });
    await refused(b, /length limit/);
    const run = Object.keys(hashes(b.dir)).find((f) => /^\.book\/runs\/.*\.json$/.test(f))!;
    expect(JSON.parse(b.read(run))).toMatchObject({ status: 'failed', model: LOCAL, cost_usd: 0 });
  });

  it('refuses an answer of another shape, an error and a slow model', async () => {
    const b = await hybrid({ chat: { content: 'Looks good to me!' } });
    await refused(b, /not the data/);
    b.ollama.set({ data: { findings: 'none' } });
    await refused(b, /not the data/);
    b.ollama.set({ status: 500, error: 'out of memory' });
    await refused(b, /out of memory/);
    b.ollama.set({ sleep: 5000 });
    b.io.env.BOOKKIT_AGENT_TIMEOUT_MS = '700';
    await refused(b, /no answer within/);
  });
});

describe('local runs are recorded', () => {
  // @tg: verifies:: [[openspec:agent-models#Local runs are recorded#Who said this]]
  it('names the local model, and an agent that is not Claude', async () => {
    const b = await hybrid({ chat: typo });
    await ok(copy(b));
    expect(b.data(reviews(b.dir)[0]!)).toMatchObject({ role: 'copy', model: LOCAL });
    expect(b.data('reviews/reviewers/copy-editor-ollama.md')).toMatchObject({ type: 'AgentReviewer', agent: 'ollama' });
    expect(b.has('reviews/reviewers/copy-editor-agent.md')).toBe(false);
  });

  it('counts for the final gate like a review by Claude', async () => {
    const b = await hybrid();
    b.set({ 'workflow.reviews.technical': 'person', 'workflow.reviews.beta': 'person' });
    await toStage(b, CH, 'editorial');
    await ok(b.run('review', CH, '--as', 'clarity'));
    expect((await b.run('advance', CH)).out).toMatch(/copy/);
    await ok(copy(b));
    await ok(b.yes('approve', CH));
    await ok(b.run('advance', CH));
    expect(b.data(chapter(CH)).stage).toBe('final');
  });

  // @tg: verifies:: [[openspec:agent-models#Local runs are recorded#Cost limits]]
  it('costs nothing and is no run of unknown cost', async () => {
    const b = await hybrid();
    b.set({ 'limits.runs': 1, 'agents.default': LOCAL });
    b.write(chapter(CH), setFront(b.read(chapter(CH)), { stage: 'editorial' }));
    b.ollama.set(typo);
    expect((await ok(copy(b))).out).toContain('$0.00');
    // A second and third run in one command would hit the limit if the cost were unknown.
    b.ollama.set({ data: { findings: [found(CH, 'The worker takes one item', { kind: 'typo' })], edits: [] } });
    const r = await b.run('improve', CH);
    expect(r.out).not.toMatch(/without a known cost/);
    expect(b.ollama.chats().length).toBeGreaterThan(2);
  });

  // @tg: verifies:: [[openspec:agent-models#Local runs are recorded#Model changed after a review]]
  it('keeps a finished review when the model changes, and --again runs the new one', async () => {
    const b = await hybrid();
    b.set({ 'agents.roles.copy': 'claude' });
    await ok(copy(b));
    b.set({ 'agents.roles.copy': LOCAL });
    expect((await ok(copy(b))).out).toContain('a current copy review');
    expect(b.ollama.chats()).toEqual([]);
    await ok(copy(b, '--again'));
    expect(b.ollama.chats()).toHaveLength(1);
    expect(currentReview(b.dir, 'copy', [requireFile(b.dir, CH)], null)).toBeTruthy();
  });
});

describe('overview of roles', () => {
  // @tg: verifies:: [[openspec:agent-models#Overview of roles#One role cannot run]]
  it('shows the role that cannot run and the others as ready', async () => {
    const b = await hybrid({ models: {} });
    const before = hashes(b.dir);
    const r = await ok(b.run('agents'));
    expect(r.out).toMatch(/copy\s+ollama\/local:latest\s+cannot run: .*ollama pull/);
    expect(r.out).toMatch(/technical\s+claude\/sonnet\s+ready/);
    expect(r.out.match(/ ready$/gm)).toHaveLength(ROLES.length - 1);
    expect(hashes(b.dir)).toEqual(before);
    expect(b.agent.calls()).toEqual([]);
  });
});

describe('planted-error test', () => {
  const answer = (n: number, ...more: string[]): ChatReply => ({ data: { findings: [...planted().errors.slice(0, n).map((e) => e.wrong), ...more].map((q) => found('sample', q)) } });

  it('has ten errors that each occur once', () => {
    const { text, errors } = planted();
    expect(errors).toHaveLength(10);
    for (const e of errors) {
      expect(text.split(e.wrong), e.wrong).toHaveLength(2);
      expect(text).not.toContain(e.right);
    }
  });

  it('counts a quote only when it covers the error', () => {
    const s = score(planted(), ['there reviews', 'the the structure', 'How the checks work', 'not there', 'part off it']);
    expect(s).toMatchObject({ found: 3, other: 1, unplaced: 1 });
  });

  // @tg: verifies:: [[openspec:agent-models#Planted-error test#Weak model]]
  it('lists what a weak model missed, warns and exits 1', async () => {
    const b = await hybrid({ chat: answer(3, 'words nobody wrote') });
    const r = await b.run('agents', 'test', 'copy');
    expect(r.code).toBe(1);
    expect(r.out).toContain('found 3 of 10');
    expect(r.out.match(/missed:/g)).toHaveLength(7);
    expect(r.out).toContain('misses too much');
    expect(r.out).toContain('not in the text: 1');
    expect(reviews(b.dir)).toEqual([]);
  });

  // @tg: verifies:: [[openspec:agent-models#Planted-error test#Try before choosing]]
  it('tests another model and leaves the config alone', async () => {
    const b = await hybrid({ models: { 'other:latest': {} }, chat: answer(10) });
    const before = b.read('book.config.yaml');
    const r = await ok(b.run('agents', 'test', 'copy', '--model', 'ollama/other:latest'));
    expect(r.out).toContain('ollama/other:latest: found 10 of 10');
    expect(b.read('book.config.yaml')).toBe(before);
    expect((await b.run('agents', 'test', 'copy', '--model', 'other')).code).toBe(2);
  });

  // @tg: verifies:: [[openspec:agent-models#Planted-error test#Role without a sample]]
  it('says that only the copy role has a test', async () => {
    const b = await hybrid();
    const r = await b.run('agents', 'test', 'technical');
    expect(r.code).toBe(2);
    expect(r.out).toContain('only the copy role');
    expect([...b.agent.calls(), ...b.ollama.chats()]).toEqual([]);
  });
});

describe('model choice in the setup', () => {
  // @tg: verifies:: [[openspec:book-setup#Model choice#Choose a local copy editor]]
  it('offers the local models that can write, and sets only the copy role', async () => {
    const b = await hybrid({ models: { 'local:latest': {}, 'embed:latest': { capabilities: ['embedding'] }, 'far:cloud': { remote: 'https://ollama.com' } } });
    b.set({ 'agents.roles': {} });
    b.io.answers.push(LOCAL, 'yes');
    const r = await ok(b.yes('setup', 'models'));
    expect(b.io.asked.join('\n')).toContain(`[claude, ${LOCAL}]`);
    expect(r.out).toContain('book agents test copy');
    expect(requireConfig(b.dir).agents).toMatchObject({ default: 'claude', roles: { copy: LOCAL } });
    expect((await ok(b.run('setup', '--programs'))).out).toMatch(/ollama: .*; needed by/);
  });

  // @tg: verifies:: [[openspec:book-setup#Model choice#Ollama absent]]
  it('offers only Claude and says why when Ollama is off', async () => {
    const b = await agentBook();
    b.io.answers.push('', 'yes');
    const r = await ok(b.yes('setup', 'models'));
    expect(r.out).toContain('Only Claude is offered: Ollama does not answer');
    expect(b.io.asked.join('\n')).toContain('[claude] (claude)');
    expect(requireConfig(b.dir)).toMatchObject({ agents: { roles: {} }, answered: ['models'] });
  });

  // @tg: verifies:: [[openspec:book-setup#Model choice#Model named as an option]]
  it('stores a model given as an option and warns that it is unchecked', async () => {
    const b = await agentBook();
    const r = await ok(b.run('setup', 'models', '--copy-model', LOCAL, '--yes'));
    expect(r.out).toContain('could not be checked');
    expect(requireConfig(b.dir).agents.roles).toEqual({ copy: LOCAL });
    expect((await b.run('setup', 'models', '--copy-model', 'llama/x', '--yes')).code).toBe(2);
    expect((await b.run('setup', '--copy-model', LOCAL, '--yes')).out).toContain('book setup models');
    b.io.env.BOOK_STAGE = 'copy';
    expect((await b.run('setup', 'models', '--copy-model', 'claude', '--yes')).code).toBe(3);
  });

  it('refuses a model that is not installed while Ollama answers', async () => {
    const b = await hybrid();
    const r = await b.run('setup', 'models', '--copy-model', 'ollama/gone', '--yes');
    expect(r.code).toBe(2);
    expect(r.out).toContain('ollama pull gone');
  });

  // @tg: verifies:: [[openspec:book-setup#Model choice#People do every review]]
  it('is due with the first beta chapter, and never when people do every review', async () => {
    const b = await agentBook();
    b.set({ 'workflow.reviews.technical': 'person' });
    await toStage(b, CH, 'alpha');
    expect((await b.run('status')).out).not.toContain('book setup models');
    await toStage(b, CH, 'beta');
    expect((await b.run('status')).out).toContain('book setup models');
    b.set({ 'workflow.name': 'manual', 'workflow.reviews.beta': 'person', 'workflow.reviews.editorial': 'person' });
    expect((await b.run('status')).out).not.toContain('book setup models');
    expect((await b.yes('setup', 'models')).out).toContain('ask nothing');
  });
});

describe('Claude Code first', () => {
  // @tg: verifies:: [[openspec:book-setup#Claude Code first#New book with agents]]
  it('starts every role on Claude Code and says where to change it', async () => {
    const b = await agentBook();
    expect(b.io.lines.join('\n')).toMatch(/Every agent role runs on Claude Code\. `book setup models`/);
    expect(requireConfig(b.dir).agents).toMatchObject({ default: 'claude', roles: {} });
    const manual = await agentBook({ workflow: 'manual' });
    expect(manual.io.lines.join('\n')).not.toContain('Claude Code');
  });

  // @tg: verifies:: [[openspec:book-setup#Claude Code first#Help with the choice]]
  it('explains the choice and what is known about each installed model', async () => {
    const b = await hybrid({ models: { 'qwen4:latest': {}, 'gemma4:e4b': {}, 'new:latest': {} } });
    b.set({ 'agents.roles': {} });
    b.io.answers.push('', 'yes');
    const r = await ok(b.yes('setup', 'models'));
    expect(r.out).toContain('Enter keeps what is set');
    expect(r.out).toMatch(/ollama\/qwen4:latest: found 10 of 10/);
    expect(r.out).toMatch(/ollama\/gemma4:e4b: found 1 of 10.*not recommended/);
    expect(r.out).toContain('ollama/new:latest: not tried by us');
    expect(requireConfig(b.dir).agents.roles).toEqual({});
  });

  // @tg: verifies:: [[openspec:book-setup#Claude Code first#Back to Claude Code]]
  it('returns to Claude Code with one answer', async () => {
    const b = await hybrid();
    expect((await ok(b.run('agents'))).out).toContain(`except copy (${LOCAL})`);
    b.io.answers.push('claude', 'yes');
    await ok(b.yes('setup', 'models'));
    expect((await ok(b.run('agents'))).out).toContain('Every agent role runs on Claude Code.');
  });
});

describe('address and context', () => {
  it('reads OLLAMA_HOST as Ollama does', () => {
    const at = (OLLAMA_HOST?: string) => address({ OLLAMA_HOST });
    expect(at()).toBe('http://127.0.0.1:11434');
    expect(at('0.0.0.0')).toBe('http://127.0.0.1:11434');
    expect(at('0.0.0.0:8000')).toBe('http://127.0.0.1:8000');
    expect(at(':8000')).toBe('http://127.0.0.1:8000');
    expect(at('box.local')).toBe('http://box.local:11434');
    expect(at('http://box.local')).toBe('http://box.local:80');
    expect(at('https://box.local/ollama/')).toBe('https://box.local:443/ollama');
    expect(at('::1')).toBe('http://[::1]:11434');
    expect(at('[::1]:8000')).toBe('http://[::1]:8000');
  });

  it('gives the answer all the room the text leaves, and refuses too little', () => {
    expect(roomFor('x'.repeat(3000), 32768)).toBe(31768);
    expect(roomFor('x'.repeat(90000), 32768)).toBeNull();
    expect(roomFor('x'.repeat(90000), 65536)).toBe(35536);
  });

  it('asks Ollama for the allowed context, or less when the model reads less', async () => {
    const b = await hybrid({ models: { 'local:latest': { context: 20000 } } });
    await ok(copy(b));
    const { num_ctx, num_predict } = b.ollama.chats()[0]!.options;
    expect(num_ctx).toBe(20000);
    expect(num_predict).toBeGreaterThan(8192);
    expect(num_predict).toBeLessThan(20000);
  });
});
