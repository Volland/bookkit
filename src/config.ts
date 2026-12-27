import { MODEL_FORMS, parseModel, roles } from './agents/models.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LineCounter, isMap, isScalar, parseDocument } from 'yaml';
import { DEFAULT_PUBLISHER, DEFAULT_TYPE, extraReviews, flowOf, mainReviews, onlyPerson, publishersFor, PUBLISHERS, TYPES, type Flow } from './flows/index.js';
import { workflowReviews } from './flows/workflows.js';
import { BookError } from './io.js';
import { packErrors, publisherHint } from './packs/registry.js';

export const CONFIG_FILE = 'book.config.yaml';

export type Shop = 'leanpub' | 'kdp';

export interface Config {
  /** How the text is made and reviewed, and who publishes it: src/flows/. */
  type: string;
  publisher: string;
  title: string;
  subtitle: string;
  author: string;
  language: string;
  promise: string;
  layout: {
    trim: string;
    interior: 'bw' | 'color';
    paper: 'white' | 'cream';
    cover: string;
    wrap: string;
    margins: { inside: string; outside: string; top: string; bottom: string };
  };
  publication: {
    edition: number;
    series: string;
    holder: string;
    year: number;
    isbn: { print: string; epub: string };
    notes: string[];
    categories: string[];
    keywords: string[];
    contributors: string[];
  };
  /** The KDP editions that are planned, and whether the Kindle book joins KDP Select. */
  kdp: { editions: ('paperback' | 'kindle')[]; select: boolean };
  /** The price plan of the complete book, in dollars. */
  prices: { minimum: number; suggested: number; kindle: number; paperback: number; royalty: '35' | '70' };
  styles: string[];
  audiences: string[];
  /** Packs besides the one of the publisher: src/packs/. */
  packs: string[];
  /** Who does each main review of the type and each review the publisher adds. */
  workflow: { name: string; reviews: Record<string, 'person' | 'agent'> };
  reviewers: Record<string, string> & { editor_format: string };
  /** Cost limits for agent runs in dollars; 0 means none. `runs` applies when no cost is reported. */
  limits: { command_usd: number; month_usd: number; runs: number };
  /** The model of each agent role; `context` is the most tokens a local model is asked to hold. */
  agents: { default: string; roles: Record<string, string>; ollama: { context: number } };
  shops: Shop[];
  early_access: boolean;
  gates: { min_words: number; early_access_chapters: number; code_columns: number };
  versions: { typst: string; pandoc: string };
  build: { running_title: string; toc_skip: string[]; syntaxes: string[]; labels: Record<string, string> };
  answered: string[];
  setup_version: string;
  /** `profile` takes the accent of the author profile. */
  figures: { palette: string };
  cover: { source: 'prompts' | 'gemini' | 'openai' | 'file'; gemini_model: string; openai_model: string; back: string };
  [extra: string]: unknown;
}

type Kind = 'string' | 'number' | 'boolean' | 'strings' | 'map';
export interface Field {
  kind: Kind;
  def: unknown;
  required?: boolean;
  values?: readonly string[];
}
export type Shape = { [key: string]: Field | Shape };

const str = (def = '', values?: readonly string[]): Field => ({ kind: 'string', def, values });
const num = (def: number): Field => ({ kind: 'number', def });
const map = (): Field => ({ kind: 'map', def: {} });
const list = (def: string[] = [], values?: readonly string[]): Field => ({ kind: 'strings', def, values });

/** The whole config of a flow with its defaults. Later releases add their keys here. */
// @tg: implements:: [[openspec:book-project#Review keys in the config]]
export const shapeFor = (flow: Flow): Shape => ({
  type: str(DEFAULT_TYPE),
  publisher: str(DEFAULT_PUBLISHER),
  title: { kind: 'string', def: '', required: true },
  subtitle: str(),
  author: { kind: 'string', def: '', required: true },
  language: str('en'),
  promise: str(),
  layout: {
    trim: str('6x9in'),
    interior: str('bw', ['bw', 'color']),
    paper: str('white', ['white', 'cream']),
    cover: str(),
    wrap: str(),
    margins: { inside: str(), outside: str('0.625in'), top: str('0.85in'), bottom: str('0.75in') },
  },
  publication: {
    edition: num(1),
    series: str(),
    holder: str(),
    year: num(0),
    isbn: { print: str(), epub: str() },
    notes: list(),
    categories: list(),
    keywords: list(),
    contributors: list(),
  },
  kdp: { editions: list(['paperback', 'kindle'], ['paperback', 'kindle']), select: { kind: 'boolean', def: false } },
  prices: { minimum: num(19.99), suggested: num(29.99), kindle: num(9.99), paperback: num(34.99), royalty: str('70', ['35', '70']) },
  styles: list([...flow.type.defaults.styles, ...(flow.publisher.styles ?? [])]),
  audiences: list([flow.type.defaults.audience]),
  packs: list(),
  workflow: {
    name: str(flow.publisher.workflows.default),
    reviews: Object.fromEntries(Object.entries(workflowReviews(flow.publisher.workflows.default, flow)).map(([k, by]) => [k, str(by, ['person', 'agent'])])),
  },
  reviewers: { ...Object.fromEntries(mainReviews(flow).map((k) => [k, str()])), editor_format: str('docx', ['docx', 'pdf']) },
  limits: { command_usd: num(5), month_usd: num(30), runs: num(20) },
  agents: { default: str('claude'), roles: map(), ollama: { context: num(32768) } },
  figures: { palette: str('profile', ['profile', 'blue', 'teal', 'green', 'plum', 'slate']) },
  cover: { source: str('prompts', ['prompts', 'gemini', 'openai', 'file']), gemini_model: str('gemini-3.1-flash-image'), openai_model: str('gpt-image-2.6-flare'), back: str() },
  shops: list(['leanpub', 'kdp'], ['leanpub', 'kdp']),
  early_access: { kind: 'boolean', def: true },
  gates: { min_words: num(1500), early_access_chapters: num(3), code_columns: num(0) },
  versions: { typst: str(), pandoc: str() },
  build: { running_title: str(), toc_skip: list(), syntaxes: list(), labels: map() },
  answered: list(),
  setup_version: str('0.1.0'),
});

const oneOf = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : (names[0] ?? 'nothing'));

export const isField = (f: Field | Shape): f is Field => typeof (f as Field).kind === 'string';

export function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return row[b.length]!;
}

export interface ConfigError {
  line: number;
  message: string;
}

export interface Loaded {
  config: Config;
  errors: ConfigError[];
}

const kindOk = (kind: Kind, v: unknown): boolean =>
  kind === 'strings'
    ? Array.isArray(v) && v.every((x) => typeof x === 'string')
    : kind === 'map'
      ? typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every((x) => typeof x === 'string')
      : typeof v === kind;

// @tg: implements:: [[openspec:book-project#Book config]]
// @tg: implements:: [[openspec:book-project#Config errors]]
export function parseConfig(text: string): Loaded {
  const counter = new LineCounter();
  const doc = parseDocument(text, { lineCounter: counter });
  const errors: ConfigError[] = [];
  for (const e of doc.errors) errors.push({ line: counter.linePos(e.pos[0]).line, message: e.message.split('\n')[0]! });
  const lineOf = (node: unknown): number => {
    const range = (node as { range?: [number] } | null)?.range;
    return range ? counter.linePos(range[0]).line : 1;
  };

  const word = (key: string): string | undefined => {
    const v = isMap(doc.contents) ? doc.get(key) : undefined;
    return typeof v === 'string' ? v : undefined;
  };
  const chosen = { type: word('type'), publisher: word('publisher') };
  const flow = flowOf(chosen);
  // Its reviews and values are unknown too; the one error that counts is the publisher.
  const unsure = chosen.publisher !== undefined && !PUBLISHERS[chosen.publisher];

  const walk = (shape: Shape, node: unknown, path: string): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    const seen = new Set<string>();
    if (isMap(node)) {
      for (const pair of node.items) {
        const key = String(isScalar(pair.key) ? pair.key.value : pair.key);
        const full = path ? `${path}.${key}` : key;
        const field = shape[key];
        seen.add(key);
        if (!field && (path === 'workflow.reviews' || path === 'reviewers')) {
          if (unsure) continue;
          const extra = extraReviews(flow).includes(key) ? '; it runs on request and has no setting' : '';
          errors.push({ line: lineOf(pair.key), message: `\`${full}\` is not a main review of a ${flow.type.name} book with the publisher ${flow.publisher.name}${extra}; use ${oneOf(Object.keys(shape))}` });
          continue;
        }
        if (!field) {
          const near = Object.keys(shape).sort((a, b) => distance(key, a) - distance(key, b))[0]!;
          const hint = distance(key, near) <= 3 ? `; did you mean \`${near}\`?` : '';
          errors.push({ line: lineOf(pair.key), message: `unknown key \`${full}\`${hint}` });
          continue;
        }
        const value = pair.value as { toJSON?: () => unknown } | null;
        const raw = value?.toJSON ? value.toJSON() : value;
        if (!isField(field)) {
          if (raw !== null && !isMap(value)) errors.push({ line: lineOf(pair.key), message: `\`${full}\` must be a group of settings` });
          out[key] = walk(field, value, full);
          continue;
        }
        if (raw === null || raw === undefined) continue;
        if (!kindOk(field.kind, raw)) {
          const want = field.kind === 'strings' ? 'a list of words' : field.kind === 'map' ? 'a group of names' : `a ${field.kind}`;
          errors.push({ line: lineOf(pair.key), message: `\`${full}\` must be ${want}` });
          continue;
        }
        const values = field.kind === 'strings' ? (raw as string[]) : [raw];
        const bad = field.values && values.find((v) => !field.values!.includes(String(v)));
        if (bad !== undefined && !unsure) {
          errors.push({ line: lineOf(pair.key), message: `\`${full}\` cannot be \`${String(bad)}\`; use one of ${field.values!.join(', ')}` });
          continue;
        }
        out[key] = raw;
      }
    }
    for (const [key, field] of Object.entries(shape)) {
      if (key in out) continue;
      if (!isField(field)) out[key] = walk(field, undefined, path ? `${path}.${key}` : key);
      else {
        out[key] = structuredClone(field.def);
        if (field.required && !seen.has(key)) errors.push({ line: 1, message: `missing required value \`${path ? `${path}.` : ''}${key}\`` });
        else if (field.required) errors.push({ line: lineOf(doc.getIn([...(path ? path.split('.') : []), key], true)), message: `\`${key}\` is empty` });
      }
    }
    return out;
  };

  const config = walk(shapeFor(flow), doc.contents, '') as Config;
  for (const key of ['title', 'author'] as const) {
    if (config[key] === '' && !errors.some((e) => e.message.includes(key))) errors.push({ line: 1, message: `\`${key}\` is empty` });
  }
  // @tg: implements:: [[openspec:book-flows#Type and publisher]]
  const key = (...path: string[]): number => lineOf(doc.getIn(path, true));
  if (!TYPES[config.type]) errors.push({ line: key('type'), message: `\`type\` cannot be \`${config.type}\`; this version knows ${Object.keys(TYPES).join(', ')}` });
  if (!PUBLISHERS[config.publisher]) errors.push({ line: key('publisher'), message: `\`publisher\` cannot be \`${config.publisher}\`; this version knows ${Object.keys(PUBLISHERS).join(', ')}${publisherHint(config.publisher)}` });
  else if (TYPES[config.type] && !publishersFor(config.type).includes(config.publisher)) {
    errors.push({ line: key('publisher'), message: `the publisher \`${config.publisher}\` does not support \`type: ${config.type}\`; it supports ${flow.publisher.types.join(', ')}` });
  }
  for (const message of packErrors(config)) errors.push({ line: key('packs'), message });
  for (const [kind, by] of Object.entries(config.workflow.reviews)) {
    if (by === 'agent' && onlyPerson(flow, kind)) errors.push({ line: key('workflow', 'reviews', kind), message: `\`workflow.reviews.${kind}\` cannot be \`agent\`: the publisher ${flow.publisher.name} wants this review from a person` });
  }
  // @tg: implements:: [[openspec:agent-models#Model per role]]
  const at = (...keys: string[]): number => lineOf(doc.getIn(['agents', ...keys], true));
  const badModel = (path: string, value: string, line: number): void => {
    if (!parseModel(value)) errors.push({ line, message: `\`${path}\` cannot be \`${value}\`; use ${MODEL_FORMS}` });
  };
  badModel('agents.default', config.agents.default, at('default'));
  for (const [role, value] of Object.entries(config.agents.roles)) {
    if (!roles().includes(role)) errors.push({ line: at('roles', role), message: `unknown role \`agents.roles.${role}\`; use one of ${roles().join(', ')}` });
    badModel(`agents.roles.${role}`, value, at('roles', role));
  }
  if (!(config.agents.ollama.context > 0)) errors.push({ line: at('ollama', 'context'), message: '`agents.ollama.context` must be above 0' });
  return { config, errors };
}

export function loadConfig(root: string): Loaded {
  const file = join(root, CONFIG_FILE);
  if (!existsSync(file)) throw new BookError(`${CONFIG_FILE} is missing in ${root}`);
  return parseConfig(readFileSync(file, 'utf8'));
}

/** The config, or an error that stops the command. */
export function requireConfig(root: string): Config {
  const { config, errors } = loadConfig(root);
  if (errors.length) throw new BookError(errors.map((e) => `${CONFIG_FILE}:${e.line}: ${e.message}`).join('\n'), 1);
  return config;
}

/** Change single values in place, or remove one with undefined, keeping comments and every other value. Returns true when the file changed. */
export function editConfig(root: string, changes: [string, unknown][]): boolean {
  const file = join(root, CONFIG_FILE);
  const before = readFileSync(file, 'utf8');
  const current = parseConfig(before).config;
  const doc = parseDocument(before);
  let changed = false;
  for (const [path, value] of changes) {
    const keys = path.split('.');
    if (value === undefined) {
      if (doc.hasIn(keys)) changed = doc.deleteIn(keys) || changed;
      continue;
    }
    if (JSON.stringify(getPath(current, path)) === JSON.stringify(value)) continue;
    const node = doc.createNode(value) as { flow?: boolean };
    if (Array.isArray(value)) node.flow = true;
    const old = doc.getIn(keys, true) as { comment?: string } | undefined;
    if (old?.comment) (node as { comment?: string }).comment = old.comment;
    for (let i = 1; i < keys.length; i++) {
      if (!doc.hasIn(keys.slice(0, i)) || doc.getIn(keys.slice(0, i)) === null) doc.setIn(keys.slice(0, i), doc.createNode({}));
    }
    doc.setIn(keys, node);
    changed = true;
  }
  if (changed) writeFileSync(file, doc.toString({ lineWidth: 0, flowCollectionPadding: false }));
  return changed;
}

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
}
