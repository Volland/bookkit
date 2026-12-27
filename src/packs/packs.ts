// Packs: rules that are not part of the tool, such as those of a publisher. A pack is data; it names
// what the tool can do and brings no code.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parse } from 'yaml';
import { roles } from '../agents/models.js';
import { TARGETS } from '../build/index.js';
import { DELIVERIES } from '../external/delivery.js';
import { COMMAND_GROUPS, EDITOR, FIRST_BOOK_STAGE, PUBLISHERS, self, TYPES, type Milestone, type Publisher, type PublisherReview, type Rule } from '../flows/index.js';
import { pairProblems, publisherProblems } from '../flows/rules.js';
import { FORMATS } from '../formats/index.js';
import { CONDITIONS } from '../gates.js';
import { BookError, EXIT, PKG_ROOT, type Io } from '../io.js';
import { parseNote, sha } from '../markdown.js';
import { configDir, KNOWN_LIMITS } from '../profiles.js';
import { REVIEWS } from '../review/register.js';
import { BOOK_CONDITIONS } from '../stages.js';
import { INSTALLED, type Pack } from './registry.js';

const FOLDERS = ['prompts', 'styles', 'audiences', 'proposals'];
const SOURCE = 'source.json';
const NAME = /^[a-z][a-z0-9-]*$/;

type Data = Record<string, unknown>;
const isMap = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v);
const older = (a: string, b: string): boolean => a.localeCompare(b, undefined, { numeric: true }) < 0;

/** The values of the book stage in the schema of the tool, which `tg check` holds a book to. */
const schemaStages = (): string[] => /^\s+stage: \{values: \[([^\]]+)\]/m.exec(readFileSync(join(PKG_ROOT, 'template', 'Types', 'book-types.md'), 'utf8'))![1]!.split(/,\s*/);

// ---------------------------------------------------------------- the publisher

const KEYS = ['types', 'format', 'outputs', 'delivery', 'commands', 'gates', 'chapter_gates', 'reviews', 'corrections', 'overrides_before', 'groups', 'workflows'];
const MILESTONES: Milestone[] = ['drafted', 'readable', 'final'];

/** Turn `publisher.yaml` into a definition, with what is wrong in it and what the tool lacks for it. */
// @tg: implements:: [[openspec:private-packs#Publisher that waits for the tool]]
function readPublisher(name: string, data: unknown, styles: string[]): { publisher: Publisher | null; problems: string[]; waits: string[] } {
  const problems: string[] = [];
  const bad = (text: string): void => void problems.push(`publisher.yaml: ${text}`);
  if (!isMap(data)) return { publisher: null, problems: ['publisher.yaml is not a group of settings'], waits: [] };
  for (const k of Object.keys(data)) if (!KEYS.includes(k)) bad(`unknown setting \`${k}\`; the settings are ${KEYS.join(', ')}`);

  const words = (at: string, v: unknown, need = false): string[] => {
    if (v === undefined && !need) return [];
    if (Array.isArray(v) && v.every((x) => typeof x === 'string') && (v.length || !need)) return v as string[];
    bad(`\`${at}\` must be a list of names`);
    return [];
  };
  const word = (at: string, v: unknown): string => {
    if (typeof v === 'string' && v) return v;
    bad(`\`${at}\` must be a name`);
    return '';
  };
  const group = (at: string, v: unknown): Data => {
    if (isMap(v)) return v;
    if (v !== undefined) bad(`\`${at}\` must be a group`);
    return {};
  };
  /** A condition is its name, or `{use: name, with: {…}}`. */
  const rules = (at: string, v: unknown): Rule[] => {
    if (!Array.isArray(v)) {
      bad(`\`${at}\` must be a list of conditions`);
      return [];
    }
    return v.flatMap((r): Rule[] => {
      if (typeof r === 'string') return [{ use: r }];
      if (isMap(r) && typeof r.use === 'string' && (r.with === undefined || isMap(r.with)) && Object.keys(r).every((k) => k === 'use' || k === 'with')) return [{ use: r.use, ...(r.with ? { with: r.with as Data } : {}) }];
      bad(`\`${at}\` holds something that is neither the name of a condition nor \`{use, with}\``);
      return [];
    });
  };

  const gates = Object.fromEntries(Object.entries(group('gates', data.gates)).map(([s, v]) => [s, rules(`gates.${s}`, v)]));
  if (!Object.keys(gates).length) bad('`gates` needs at least one book stage');
  const milestoneGates: Publisher['milestoneGates'] = {};
  for (const [m, v] of Object.entries(group('chapter_gates', data.chapter_gates))) {
    if (MILESTONES.includes(m as Milestone)) milestoneGates[m as Milestone] = rules(`chapter_gates.${m}`, v);
    else bad(`\`chapter_gates.${m}\` is not one of ${MILESTONES.join(', ')}`);
  }
  const reviews: Record<string, PublisherReview> = {};
  for (const [k, v] of Object.entries(group('reviews', data.reviews))) {
    const r = group(`reviews.${k}`, v);
    if (Object.keys(r).some((x) => x !== 'by' && x !== 'author_may') || (r.by !== undefined && r.by !== 'person') || (r.author_may !== undefined && typeof r.author_may !== 'boolean')) bad(`\`reviews.${k}\` takes \`by: person\` and \`author_may: true\` or \`false\``);
    reviews[k] = { ...(r.by === 'person' ? { by: 'person' as const } : {}), authorMay: r.author_may === true };
  }
  const flows = group('workflows', data.workflows);
  const stages = [FIRST_BOOK_STAGE, ...Object.keys(gates)];
  const publisher: Publisher = {
    name,
    types: words('types', data.types, true),
    format: word('format', data.format),
    outputs: words('outputs', data.outputs),
    delivery: data.delivery === undefined ? self.delivery : word('delivery', data.delivery),
    commands: words('commands', data.commands),
    stages: () => stages,
    gates,
    milestoneGates,
    reviews,
    corrections: words('corrections', data.corrections),
    overridesBefore: word('overrides_before', data.overrides_before),
    releases: [],
    groups: Object.fromEntries(Object.entries(group('groups', data.groups)).map(([g, v]) => [g, words(`groups.${g}`, v)])),
    workflows: { offered: words('workflows.offered', flows.offered, true), default: word('workflows.default', flows.default) },
    styles,
  };
  if (problems.length) return { publisher: null, problems, waits: [] };

  const used = [...Object.values(gates).flat(), ...Object.values(milestoneGates).flat()];
  const kinds = [...used.flatMap((r) => (typeof r.with?.kind === 'string' ? [r.with.kind] : [])), ...Object.keys(reviews)].filter((k) => k !== EDITOR);
  const lacks = (what: string, names: string[], known: string[]): string[] => [...new Set(names)].filter((n) => !known.includes(n)).map((n) => `${what} ${n}`);
  const chapterRules = Object.values(milestoneGates).flat().map((r) => r.use);
  const bookRules = Object.values(gates).flat().map((r) => r.use);
  const waits = [
    ...lacks('book type', publisher.types, Object.keys(TYPES)),
    ...lacks('format', [publisher.format], Object.keys(FORMATS)),
    ...lacks('delivery', [publisher.delivery], Object.keys(DELIVERIES)),
    ...lacks('output', publisher.outputs, TARGETS),
    ...lacks('command group', publisher.commands, Object.keys(COMMAND_GROUPS)),
    ...lacks('question group', Object.keys(publisher.groups), Object.keys(self.groups)),
    ...lacks('book stage', stages, schemaStages()),
    ...lacks('review', kinds, Object.keys(REVIEWS)),
    ...lacks('condition', chapterRules, Object.keys(CONDITIONS)),
    ...lacks('condition', bookRules, Object.keys(BOOK_CONDITIONS)),
  ];
  // The rules every flow keeps hold for a waiting publisher as well; its unknown names are no fault.
  // @tg: implements:: [[openspec:private-packs#Publisher from a pack]]
  const types = publisher.types.flatMap((t) => TYPES[t] ?? []);
  const known = { conditions: [...Object.keys(CONDITIONS), ...chapterRules], bookConditions: [...Object.keys(BOOK_CONDITIONS), ...bookRules], reviews: [...Object.keys(REVIEWS), ...kinds] };
  const checked = { ...publisher, types: types.map((t) => t.name) };
  const broken = [...publisherProblems(checked, types, known), ...types.flatMap((type) => pairProblems({ type, publisher: checked }))];
  return { publisher, problems: [...new Set(broken)], waits };
}

// ---------------------------------------------------------------- the pack

/** Every file of a pack the tool reads, by relative path. */
function filesOf(dir: string, problems: string[]): string[] {
  const out: string[] = [];
  const take = (rel: string): void => {
    const file = join(dir, rel);
    if (!lstatSync(file).isFile()) problems.push(`${rel} is not a plain file; a pack holds no links or folders there`);
    else out.push(rel);
  };
  for (const f of ['pack.yaml', 'publisher.yaml', ...FOLDERS]) {
    const there = lstatSync(join(dir, f), { throwIfNoEntry: false });
    if (!there) continue;
    if (!FOLDERS.includes(f)) take(f);
    else if (!there.isDirectory()) problems.push(`${f} is not a folder`);
    else for (const name of readdirSync(join(dir, f)).sort()) if (name.endsWith('.md')) take(`${f}/${name}`);
  }
  return out;
}

/** Read a pack and say everything that is wrong with it. Nothing in it is run. */
// @tg: implements:: [[openspec:private-packs#Pack is data]]
export function readPack(dir: string, version: string): Pack {
  const problems: string[] = [];
  const pack: Pack = { name: basename(dir), version: '', description: '', dir, fingerprint: '', publisher: null, waits: [], styles: [], audiences: [], problems };
  const files = filesOf(dir, problems);
  if (problems.length) return pack;
  if (!files.includes('pack.yaml')) {
    problems.push('there is no pack.yaml');
    return pack;
  }
  const text = Object.fromEntries(files.map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const yaml = (file: string): unknown => {
    try {
      return parse(text[file]!);
    } catch (e) {
      problems.push(`${file}: ${(e as Error).message.split('\n')[0]}`);
      return undefined;
    }
  };
  pack.fingerprint = sha(files.map((f) => `${f}\0${text[f]}`).join('\0'));
  const about = yaml('pack.yaml');
  if (about !== undefined && !isMap(about)) problems.push('pack.yaml is not a group of settings');
  if (!isMap(about)) return pack;
  const keys = ['name', 'version', 'description', 'tool'];
  for (const k of Object.keys(about)) if (!keys.includes(k)) problems.push(`pack.yaml: unknown setting \`${k}\`; the settings are ${keys.join(', ')}`);
  if (typeof about.name === 'string' && NAME.test(about.name)) pack.name = about.name;
  else problems.push('pack.yaml: `name` must be lower-case letters, digits and hyphens');
  if (typeof about.version === 'string' && /^\d+\.\d+\.\d+$/.test(about.version)) pack.version = about.version;
  else problems.push('pack.yaml: `version` must look like "1.0.0"');
  if (typeof about.description === 'string') pack.description = about.description;
  if (about.tool !== undefined && !(typeof about.tool === 'string' && /^\d+\.\d+\.\d+$/.test(about.tool))) problems.push('pack.yaml: `tool` must look like "1.0.0"');
  else if (typeof about.tool === 'string' && older(version, about.tool)) problems.push(`it needs version ${about.tool} of the tool, and this is ${version}`);

  const inFolder = (f: string): string[] => files.filter((x) => x.startsWith(`${f}/`)).map((x) => basename(x, '.md'));
  for (const r of inFolder('prompts')) if (r !== 'all' && !roles().includes(r)) problems.push(`prompts/${r}.md names no role; the roles are ${roles().join(', ')}`);
  pack.styles = inFolder('styles');
  pack.audiences = inFolder('audiences');
  for (const s of pack.styles) {
    try {
      const { limits } = parseNote(text[`styles/${s}.md`]!).data;
      for (const l of isMap(limits) ? Object.keys(limits) : []) if (!KNOWN_LIMITS.has(l)) problems.push(`styles/${s}.md sets \`${l}\`, which no check knows`);
    } catch (e) {
      problems.push(`styles/${s}.md: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  if (pack.name in PUBLISHERS && PUBLISHERS[pack.name] !== INSTALLED.get(pack.name)?.publisher) problems.push(`the tool has a publisher \`${pack.name}\`; give the pack another name`);
  if (files.includes('publisher.yaml')) {
    const data = yaml('publisher.yaml');
    if (data !== undefined) {
      const r = readPublisher(pack.name, data, pack.styles);
      pack.publisher = r.publisher;
      pack.waits = r.waits;
      problems.push(...r.problems);
    }
  }
  return pack;
}

export const packsDir = (io: Pick<Io, 'env'>): string => join(configDir(io), 'packs');

/** Make the installed packs known until the returned function runs. */
export function loadPacks(io: Pick<Io, 'env' | 'version'>): () => void {
  const added: string[] = [];
  const dir = packsDir(io);
  INSTALLED.clear();
  for (const name of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!NAME.test(name) || !statSync(join(dir, name)).isDirectory()) continue;
    const pack = readPack(join(dir, name), io.version);
    if (!pack.problems.length && pack.name !== name) pack.problems.push(`its folder is named ${name}`);
    INSTALLED.set(name, pack);
    if (pack.publisher && !pack.problems.length && !pack.waits.length) {
      PUBLISHERS[name] = pack.publisher;
      added.push(name);
    }
  }
  return () => {
    for (const name of added) delete PUBLISHERS[name];
    INSTALLED.clear();
  };
}

// ---------------------------------------------------------------- install, update, remove

interface Source {
  from: string;
  kind: 'folder' | 'git';
}

const isAddress = (from: string): boolean => /^(https|ssh|file):\/\//.test(from) || /^[\w.-]+@[\w.-]+:[^:]/.test(from);

function requireSafeAddress(from: string): void {
  if (!/^[a-z]+:\/\//.test(from)) return;
  const url = URL.parse(from);
  if (url && (url.password || (url.protocol !== 'ssh:' && url.username))) throw new BookError('the address holds a password or token, which would be stored; use an address without it and let Git ask. Nothing was installed');
}

/** The folder of the pack, which `after` removes when it is a clone. */
function fetch(io: Io, source: Source): { dir: string; after: () => void } {
  if (source.kind === 'folder') {
    if (!existsSync(source.from)) throw new BookError(`${source.from} does not exist; nothing changed`);
    return { dir: source.from, after: () => {} };
  }
  const temp = mkdtempSync(join(tmpdir(), 'book-pack-'));
  const after = (): void => rmSync(temp, { recursive: true, force: true });
  try {
    execFileSync('git', ['-c', 'core.symlinks=false', 'clone', '--quiet', '--depth', '1', '--no-recurse-submodules', '--', source.from, join(temp, 'pack')], {
      env: { ...io.env, GIT_ALLOW_PROTOCOL: 'https:ssh:file', ...(io.interactive ? {} : { GIT_TERMINAL_PROMPT: '0' }) },
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'pipe'],
    });
  } catch (e) {
    after();
    throw new BookError(`Git could not read ${source.from}; nothing changed: ${String((e as { stderr?: string }).stderr || (e as Error).message).trim()}`);
  }
  return { dir: join(temp, 'pack'), after };
}

/** Check a pack and put its files in the place of the installed one, or change nothing. */
function install(io: Io, source: Source, expect?: string): Pack {
  const { dir, after } = fetch(io, source);
  try {
    const pack = readPack(dir, io.version);
    if (pack.problems.length) throw new BookError([`the pack cannot be used; nothing changed:`, ...pack.problems.map((p) => `  - ${p}`)].join('\n'), EXIT.problem);
    if (expect && pack.name !== expect) throw new BookError(`${source.from} now holds the pack ${pack.name}, not ${expect}; nothing changed`, EXIT.problem);
    const to = join(packsDir(io), pack.name);
    if (!expect && existsSync(to)) throw new BookError(`the pack ${pack.name} is installed already; \`book pack update ${pack.name}\` fetches it again from where it came, and \`book pack remove ${pack.name}\` makes room for another source`, EXIT.problem);
    // Names that begin with a dot are never loaded, so a stop halfway leaves the old pack in force.
    const next = join(packsDir(io), `.${pack.name}-new`);
    const old = join(packsDir(io), `.${pack.name}-old`);
    for (const d of [next, old]) rmSync(d, { recursive: true, force: true });
    for (const f of filesOf(dir, [])) {
      mkdirSync(dirname(join(next, f)), { recursive: true });
      copyFileSync(join(dir, f), join(next, f));
    }
    writeFileSync(join(next, SOURCE), `${JSON.stringify(source, null, 2)}\n`);
    if (existsSync(to)) renameSync(to, old);
    renameSync(next, to);
    rmSync(old, { recursive: true, force: true });
    return pack;
  } finally {
    after();
  }
}

// @tg: implements:: [[openspec:private-packs#Install a pack]]
export function addPack(io: Io, from: string): Pack {
  const folder = resolve(io.cwd, from);
  if (existsSync(folder)) return install(io, { from: folder, kind: 'folder' });
  if (!isAddress(from)) throw new BookError(`${from} is neither a folder nor a Git address (https://…, ssh://… or git@host:path)`);
  requireSafeAddress(from);
  return install(io, { from, kind: 'git' });
}

export function requireInstalled(name: string): Pack {
  const pack = INSTALLED.get(name);
  if (!pack) throw new BookError(`no pack \`${name}\` is installed; ${INSTALLED.size ? `there is ${[...INSTALLED.keys()].join(', ')}` : '`book pack add <folder or Git address>` installs one'}`);
  return pack;
}

const sourceOf = (io: Io, name: string): Source => JSON.parse(readFileSync(join(packsDir(io), name, SOURCE), 'utf8')) as Source;

export function updatePack(io: Io, name: string): { before: Pack; now: Pack } {
  const before = requireInstalled(name);
  return { before, now: install(io, sourceOf(io, name), name) };
}

export function removePack(io: Io, name: string): void {
  requireInstalled(name);
  rmSync(join(packsDir(io), name), { recursive: true });
}

export const publisherLine = (p: Pack): string[] =>
  !p.publisher ? [] : p.waits.length ? [`publisher ${p.name}: not offered yet; this version of the tool has no ${p.waits.join(', no ')}`] : [`publisher ${p.name}: \`book new <folder> --publisher ${p.name}\``];

export function packLines(io: Io): string[] {
  if (!INSTALLED.size) return ['no pack is installed; `book pack add <folder or Git address>` installs one'];
  return [...INSTALLED].flatMap(([name, p]) => [
    `${name} ${p.version}${p.description ? `  ${p.description}` : ''}`,
    `  from ${existsSync(join(packsDir(io), name, SOURCE)) ? sourceOf(io, name).from : 'an unknown place'}`,
    ...p.problems.map((x) => `  ! ${x}`),
    ...publisherLine(p).map((x) => `  ${x}`),
    ...(p.styles.length ? [`  styles: ${p.styles.join(', ')}`] : []),
  ]);
}
