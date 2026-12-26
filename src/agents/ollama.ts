// A role on a local model: one question to Ollama, answered in the format of the stage.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Config } from '../config.js';
import { BookError, EXIT, type Io } from '../io.js';
import type { Answer, Question } from './runner.js';

const CALL = fileURLToPath(new URL('./http-call.js', import.meta.url));

/** The least room for thinking and the answer, in tokens. */
export const ANSWER_TOKENS = 8192;

/** A cautious count: real text has more characters per token. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3);

/** The address as Ollama itself reads OLLAMA_HOST. */
export function address(env: NodeJS.ProcessEnv): string {
  const raw = (env.OLLAMA_HOST ?? '').trim();
  const [, scheme, rest] = /^(?:(https?):\/\/)?(.*)$/.exec(raw)!;
  const [hostport = '', ...path] = rest!.split('/');
  const bare = /^\[?[0-9a-f]*:[0-9a-f:]*:[0-9a-f]*\]?$/i.test(hostport) && !/\]:\d+$/.test(hostport);
  const port = bare ? undefined : /:(\d+)$/.exec(hostport)?.[1];
  let host = port === undefined ? hostport : hostport.slice(0, -port.length - 1);
  if (bare) host = `[${host.replace(/^\[|\]$/g, '')}]`;
  // Addresses a server listens on are not addresses to call.
  if (host === '' || host === '0.0.0.0') host = '127.0.0.1';
  if (host === '[::]') host = '[::1]';
  const standard = scheme === 'https' ? '443' : scheme === 'http' ? '80' : '11434';
  return `${scheme ?? 'http'}://${host}:${port ?? standard}${path.length ? `/${path.join('/')}` : ''}`.replace(/\/+$/, '');
}

interface Reply {
  status?: number;
  data: Record<string, unknown>;
  error?: string;
  timedOut?: boolean;
}

function call(io: Io, path: string, body: unknown, timeout: number): Reply {
  const ran = spawnSync(process.execPath, [CALL], { input: JSON.stringify({ url: `${address(io.env)}${path}`, body }), encoding: 'utf8', timeout, maxBuffer: 1 << 26 });
  if ((ran.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') return { data: {}, error: `no answer within ${Math.round(timeout / 1000)} seconds`, timedOut: true };
  try {
    const r = JSON.parse(ran.stdout) as { status?: number; text?: string; error?: string };
    if (r.error) return { data: {}, error: r.error };
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(r.text ?? '') as Record<string, unknown>;
    } catch {
      return { status: r.status, data, error: `an answer that is not from Ollama (HTTP ${r.status})` };
    }
    return { status: r.status, data, ...(r.status === 200 ? {} : { error: String(data.error ?? `HTTP ${r.status}`) }) };
  } catch {
    return { data: {}, error: (ran.stderr || String(ran.error ?? 'the call was stopped')).trim().split('\n').at(-1)! };
  }
}

const SHORT_MS = 10_000;
const isCloud = (io: Io): boolean => /^https?:\/\/([^/]*\.)?ollama\.com(:|\/|$)/i.test(address(io.env));

/** The models that can do a role on this machine, or why there are none. */
export function installedModels(io: Io): { models: string[]; why?: string } {
  if (isCloud(io)) return { models: [], why: 'OLLAMA_HOST names the cloud service of Ollama, not a local one' };
  const r = call(io, '/api/tags', undefined, 3000);
  if (r.error) return { models: [], why: `Ollama does not answer at ${address(io.env)} (${r.error})` };
  const list = (r.data.models ?? []) as { name: string; remote_host?: string; capabilities?: string[] }[];
  const models = list.filter((m) => !m.remote_host && (m.capabilities?.includes('completion') ?? true)).map((m) => m.name).sort();
  return models.length ? { models } : { models, why: 'Ollama has no local model that can write text; get one with `ollama pull <model>`' };
}

interface Ready {
  thinking: boolean;
  /** The longest context the model can read, in tokens. */
  context: number;
}

/** What the model can do, or an error that says what to change. Sends no text of the book. */
// @tg: implements:: [[openspec:agent-models#Local means local]]
export function requireModel(io: Io, model: string): Ready {
  const stop = (why: string) => new BookError(why, EXIT.failed);
  if (isCloud(io)) throw stop('OLLAMA_HOST names the cloud service of Ollama, so the text would leave this machine; nothing was sent');
  const r = call(io, '/api/show', { model }, SHORT_MS);
  if (r.status === 404) throw stop(`the model ${model} is not installed in Ollama; run \`ollama pull ${model}\`, or change \`agents\` in book.config.yaml`);
  if (r.error) throw stop(`Ollama does not answer at ${address(io.env)} (${r.error}); start it, or change \`agents\` in book.config.yaml. No other model was used`);
  if (r.data.remote_host) throw stop(`${model} runs on ${String(r.data.remote_host)}, so the text would leave this machine; choose a local model. Nothing was sent`);
  const can = r.data.capabilities as string[] | undefined;
  if (can && !can.includes('completion')) throw stop(`${model} cannot write text; choose another model`);
  const info = (r.data.model_info ?? {}) as Record<string, unknown>;
  const context = Object.entries(info).find(([k]) => k.endsWith('.context_length'))?.[1];
  return { thinking: can?.includes('thinking') ?? false, context: typeof context === 'number' ? context : Infinity };
}

/**
 * Tokens left for thinking and the answer, or null when that is too little. The model always gets
 * the whole allowed context: thinking about a long chapter took more than twice the least amount.
 */
export function roomFor(prompt: string, limit: number): number | null {
  const room = limit - estimateTokens(prompt);
  return room < ANSWER_TOKENS ? null : room;
}

/** The top level of the schema; Ollama holds the model to the rest. */
export function fits(data: unknown, schema: object): boolean {
  const s = schema as { required?: string[]; properties?: Record<string, { type?: string }> };
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  return (s.required ?? []).every((k) => k in d) && Object.entries(s.properties ?? {}).every(([k, p]) => !(k in d) || p.type !== 'array' || Array.isArray(d[k]));
}

// @tg: implements:: [[openspec:agent-models#Roles on a local model]]
// @tg: implements:: [[openspec:agent-models#No silent switch]]
export function askOllama(io: Io, config: Config, model: string, q: Question): Answer {
  const ready = requireModel(io, model);
  const limit = Math.min(config.agents.ollama.context, ready.context);
  const room = roomFor(q.prompt, limit);
  const tooLong = (how: string) =>
    new BookError(`the text is too long for ${model}: ${how}. ${ready.context > config.agents.ollama.context ? 'Raise `agents.ollama.context` in book.config.yaml if the machine has the memory, or choose another model' : 'Choose a model with a longer context'}. Nothing was changed`, EXIT.failed);
  if (room === null) throw tooLong(`about ${estimateTokens(q.prompt)} tokens and ${ANSWER_TOKENS} for the answer, the limit is ${limit}`);

  const base = { model: `ollama/${model}`, cost: 0 };
  const r = call(io, '/api/chat', {
    model,
    messages: [{ role: 'user', content: q.prompt }],
    format: q.schema,
    stream: false,
    // A cut prompt would be read as a whole chapter.
    truncate: false,
    ...(ready.thinking ? { think: true } : {}),
    options: { num_ctx: limit, num_predict: room, temperature: 0 },
  }, q.timeout);
  if (r.timedOut) return { ...base, failed: `${r.error}; allow more with BOOKKIT_AGENT_TIMEOUT_MS or choose a faster model` };
  if (r.status === 400 && /context/i.test(r.error ?? '')) return { ...base, failed: tooLong(r.error!).message };
  if (r.error) return { ...base, failed: `Ollama: ${r.error}` };
  if (r.data.done_reason === 'length') return { ...base, failed: `${model} reached its length limit before the answer was complete; raise \`agents.ollama.context\` in book.config.yaml or choose another model` };
  try {
    const data: unknown = JSON.parse(String((r.data.message as { content?: string } | undefined)?.content ?? ''));
    if (fits(data, q.schema)) return { ...base, failed: null, data };
  } catch {
    // Said below.
  }
  return { ...base, failed: 'the answer is not the data the stage asks for' };
}
