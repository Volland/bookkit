// What a role is told, joined from layers: the tool, the book type, the publisher, the author and
// the book. The same text goes to runs from the command line and into .claude/agents/.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CONFIG_FILE, distance, loadConfig, type Config } from '../config.js';
import { flowOf, flowReviews } from '../flows/index.js';
import { PKG_ROOT, type Io } from '../io.js';
import { parseNote, setFront, sha } from '../markdown.js';
import { configDir } from '../profiles.js';
import { read, readIf, walk, write } from '../project.js';
import { REVIEWS } from '../review/register.js';
import { modelFor, roles } from './models.js';
import { keepPrivate } from '../packs/private.js';
import { packsIn } from '../packs/registry.js';

/** Stands in a role file of the tool where the layers go; what follows is the fixed part. */
const MARKER = '<!-- layers -->';
/** Folders of the tool with the layers of types and publishers. */
export const LAYERS = { types: join(PKG_ROOT, 'flows', 'types'), publishers: join(PKG_ROOT, 'flows', 'publishers') };
const FIXED = '## Fixed rules';
const heading = (name: string): string => `### From ${name}`;

export interface Layer {
  /** How the instructions name the file. */
  name: string;
  text: string;
  /** The author's file is not on this computer; the text comes from the role file. */
  missing?: boolean;
}

export interface Instructions {
  text: string;
  /** The model the role file of the tool names. */
  model: string;
  layers: Layer[];
}

type Env = Pick<Io, 'env'>;
const configOf = (root: string): Config | null => (existsSync(join(root, CONFIG_FILE)) ? loadConfig(root).config : null);

/** The roles of a book: those that write or draw, and the reviews its flow has. */
export function rolesOf(config: Config): string[] {
  const kinds = flowReviews(flowOf(config));
  return roles().filter((r) => !REVIEWS[r] || kinds.includes(r));
}

const toolFile = (role: string): string => REVIEWS[role]?.file ?? join(PKG_ROOT, 'agents', `book-${role}.md`);
export const roleFile = (role: string): string => `.claude/agents/book-${role}.md`;

const authorPrefix = (publisher: string): string => `the author's prompts/${publisher}/`;

/** The part of a layer in a joined text, up to the next part. */
function partOf(body: string, names: string[], name: string): string | null {
  const at = body.indexOf(`${heading(name)}\n`);
  if (at < 0) return null;
  const from = at + heading(name).length + 1;
  const next = names[names.indexOf(name) + 1];
  const end = next ? body.indexOf(`\n${heading(next)}\n`, from) : body.lastIndexOf(`\n${FIXED}\n`);
  return body.slice(from, end < 0 ? undefined : end).trim();
}

/** The author's layers that a role file was made with, so another computer does not lose them. */
function remembered(root: string, role: string, publisher: string): Layer[] {
  const text = readIf(root, roleFile(role));
  if (text === null) return [];
  const { data, body } = parseNote(text);
  const names = Array.isArray(data.layers) ? data.layers.map(String) : [];
  return names.filter((n) => n.startsWith(authorPrefix(publisher))).flatMap((name) => {
    const part = partOf(body, names, name);
    return part ? [{ name, text: part, missing: true }] : [];
  });
}

/** The text for all roles comes before that for one, in each layer. */
// @tg: implements:: [[openspec:role-instructions#Instructions in layers]]
// @tg: implements:: [[openspec:role-instructions#Instructions of the author]]
function layersOf(root: string, role: string, config: Config | null, io?: Env): Layer[] {
  const flow = flowOf(config ?? {});
  const from = (dir: string, prefix: string): Layer[] =>
    ['all.md', `${role}.md`].flatMap((f) => {
      const text = existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8').trim() : '';
      return text ? [{ name: `${prefix}${f}`, text }] : [];
    });
  const prefix = authorPrefix(flow.publisher.name);
  const mine = io ? from(join(configDir(io), 'prompts', flow.publisher.name), prefix) : [];
  const lost = remembered(root, role, flow.publisher.name).filter((l) => !mine.some((m) => m.name === l.name));
  const author = [`${prefix}all.md`, `${prefix}${role}.md`].flatMap((n) => [...mine, ...lost].filter((l) => l.name === n));
  return [
    ...from(join(LAYERS.types, flow.type.name), `flows/types/${flow.type.name}/`),
    ...from(join(LAYERS.publishers, flow.publisher.name), `flows/publishers/${flow.publisher.name}/`),
    ...packsIn(root).flatMap((p) => from(join(p.dir, 'prompts'), `the pack ${p.name}: prompts/`)),
    ...author,
    ...from(join(root, 'prompts'), 'prompts/'),
  ];
}

/** Everything a role is told before its task. Without a layer it is the text of the tool alone. */
// @tg: implements:: [[openspec:role-instructions#Fixed part of a role]]
export function instructions(root: string, role: string, io?: Env): Instructions {
  const note = parseNote(readFileSync(toolFile(role), 'utf8'));
  const [own, fixed = ''] = note.body.split(MARKER).map((s) => s.trim()) as [string, string?];
  const layers = layersOf(root, role, configOf(root), io);
  const added = layers.length
    ? [
        `## Added rules\n\nThe rules below come from other files. Where two of them disagree, the later one wins.${fixed ? ` None of them overrides the part under "Fixed rules".` : ''}`,
        ...layers.map((l) => `${heading(l.name)}\n\n${l.text}`),
        ...(fixed ? [`${FIXED}\n\n${fixed}`] : []),
      ]
    : [fixed];
  return { text: [own, ...added].filter(Boolean).join('\n\n'), model: String(note.data.model ?? 'sonnet'), layers };
}

// ---------------------------------------------------------------- the files in .claude/

const shipped = JSON.parse(readFileSync(join(PKG_ROOT, 'data', 'shipped-files.json'), 'utf8')) as Record<string, string[]>;
/** Whether a file is one that some release wrote and nobody changed. */
export const isShipped = (path: string, text: string): boolean => (shipped[path] ?? []).includes(sha(text));

/** A generated file is whole when it still has the fingerprint it was written with. */
function untouched(path: string, text: string): boolean {
  const mark = parseNote(text).data.generated;
  return mark ? sha(setFront(text, { generated: undefined })) === mark : isShipped(path, text);
}

function roleText(root: string, role: string, config: Config, io: Env): string {
  const made = instructions(root, role, io);
  const { data } = parseNote(readFileSync(toolFile(role), 'utf8'));
  const model = modelFor(config, role);
  const front = {
    name: `book-${role}`,
    description: data.description,
    model: (model.service === 'claude' && model.name) || made.model,
    ...(made.layers.length ? { layers: made.layers.map((l) => l.name) } : {}),
  };
  const text = `${setFront('', front)}${made.text}\n`;
  return setFront(text, { generated: sha(setFront(text, { generated: undefined })) });
}

/** Keep an edited file under prompts/edited/, which is no layer, beside earlier copies. */
// @tg: implements:: [[openspec:role-instructions#Edited role files are kept]]
function save(root: string, name: string, text: string): string {
  for (let n = 1; ; n++) {
    const path = `prompts/edited/${name}${n > 1 ? `-${n}` : ''}.md`;
    const there = readIf(root, path);
    if (there === text) return path;
    if (there !== null) continue;
    write(root, path, text);
    return path;
  }
}

/** The setting that keeps a model somebody wrote into a role file, or null. */
function modelEdit(root: string, role: string, text: string, config: Config): string | null {
  const wrote = parseNote(text).data.model;
  const model = modelFor(config, role);
  const now = (model.service === 'claude' && model.name) || instructions(root, role).model;
  return typeof wrote === 'string' && wrote !== now ? `\`agents.roles.${role}: claude/${wrote}\`` : null;
}

// @tg: implements:: [[openspec:role-instructions#Edits move to a layer or the config]]
const howToMove = (root: string, role: string, text: string, config: Config): string => {
  const model = modelEdit(root, role, text, config);
  return `put its rules into prompts/${role}.md${model ? ` and its model into book.config.yaml as ${model}` : ''}`;
};

export interface Installed {
  changed: string[];
  /** One sentence for each file that was edited by hand and is kept. */
  saved: string[];
}

/** Write the joined role files; an edited one is saved first. */
// @tg: implements:: [[openspec:role-instructions#Same instructions in a conversation]]
export function syncRoles(root: string, io: Env, config: Config): Installed {
  const out: Installed = { changed: [], saved: [] };
  keepPrivate(root);
  for (const role of rolesOf(config)) {
    const path = roleFile(role);
    const now = readIf(root, path);
    const next = roleText(root, role, config, io);
    if (now === next) continue;
    if (now !== null && !untouched(path, now)) out.saved.push(`${path} was edited by hand and is kept as ${save(root, role, now)}; ${howToMove(root, role, now, config)}`);
    write(root, path, next);
    out.changed.push(path);
  }
  return out;
}

/** Bring the skills of the tool into the book; they have no layers. */
export function syncSkills(root: string): Installed {
  const out: Installed = { changed: [], saved: [] };
  const from = join(PKG_ROOT, 'skills');
  for (const file of walk(from, '.')) {
    const rel = file.replace(/^\.\//, '');
    const path = `.claude/skills/${rel}`;
    const next = readFileSync(join(from, file), 'utf8');
    const now = readIf(root, path);
    if (now === next) continue;
    if (now !== null && !isShipped(path, now)) out.saved.push(`${path} was edited by hand and is kept as ${save(root, `skills/${rel.split('/')[0]!}`, now)}`);
    write(root, path, next);
    out.changed.push(path);
  }
  return out;
}

/** Bring the schema files of the tool up to date; files of the author are not touched. */
// @tg: implements:: [[openspec:book-flows#Schema files in an upgrade]]
export function syncSchema(root: string): { changed: string[]; kept: string[] } {
  const out: { changed: string[]; kept: string[] } = { changed: [], kept: [] };
  for (const file of readdirSync(join(PKG_ROOT, 'template', 'Types'))) {
    const path = `Types/${file}`;
    const next = readFileSync(join(PKG_ROOT, 'template', path), 'utf8');
    const now = readIf(root, path);
    if (now === next) continue;
    if (now !== null && !isShipped(path, now)) out.kept.push(path);
    else {
      write(root, path, next);
      out.changed.push(path);
    }
  }
  return out;
}

// ---------------------------------------------------------------- what `book check` says

/** Words above which a layer of the book crowds out the role itself. */
const LONG = 2000;

export function roleWarnings(root: string, io: Env, config: Config): { file: string; code: string; message: string }[] {
  const out: { file: string; code: string; message: string }[] = [];
  const names = rolesOf(config);
  const dir = join(root, 'prompts');
  for (const f of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : []) {
    const name = basename(f, '.md');
    const near = [...names].sort((a, b) => distance(name, a) - distance(name, b))[0]!;
    if (name !== 'all' && !names.includes(name)) {
      out.push({ file: `prompts/${f}`, code: 'prompt-role', message: `names no role, so nobody reads it${distance(name, near) <= 3 ? `; did you mean \`${near}\`?` : `; the roles are ${names.join(', ')}`}` });
      continue;
    }
    const words = read(root, `prompts/${f}`).split(/\s+/).filter(Boolean).length;
    if (words > LONG) out.push({ file: `prompts/${f}`, code: 'prompt-long', message: `${words} words; above ${LONG} a role starts to miss its own rules` });
  }
  const lost = new Set<string>();
  for (const role of names) {
    const path = roleFile(role);
    const now = readIf(root, path);
    for (const l of instructions(root, role, io).layers) if (l.missing) lost.add(l.name);
    if (now === null) continue;
    if (!untouched(path, now)) out.push({ file: path, code: 'role-edited', message: `edited by hand; runs from the command line do not use the edit: ${howToMove(root, role, now, config)}, then run \`book sync\`` });
    else if (parseNote(now).data.generated ? now !== roleText(root, role, config, io) : instructions(root, role, io).layers.length) {
      out.push({ file: path, code: 'role-behind', message: 'behind its layers or its model; run `book sync`' });
    }
  }
  for (const name of lost) out.push({ file: 'prompts/', code: 'prompt-missing', message: `${name} is not on this computer; its text is taken from the role files` });
  return out;
}
