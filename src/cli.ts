#!/usr/bin/env node
// The command table. Commands take their arguments and the outside world, and return an exit code.
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { confirmProof } from './publish/proof.js';
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { BookError, EXIT, realIo, type Io } from './io.js';
import { findRoot } from './project.js';
import { requireConfig } from './config.js';
import { COMMAND_GROUPS, flowOf, usesAgents } from './flows/index.js';
import { add, sync } from './book.js';
import { check, exitFor, render } from './check.js';
import { status, trace } from './status.js';
import { describeStyles } from './profiles.js';
import { approvePlan } from './planning.js';
import { advance, advanceBook, approve, back, chapterHistory, confirmOverride, confirmReview, correct } from './stages.js';
import { release } from './release.js';
import { build, TARGETS, type Target } from './build/index.js';
import { programList } from './build/programs.js';
import { syncRoles } from './agents/roles.js';
import { checkPinned, eject, upgrade } from './engine.js';
import { confirmByHand, newBook, setup, SETUP_OPTIONS } from './setup/wizard.js';
import { allOptions } from './setup/questions.js';
import { flowLines, flowView } from './flow.js';
import { withLock } from './lock.js';
import { whoRuns } from './agents/models.js';
import { EDITING_COMMANDS } from './commands.js';
import { offerInterview } from './interview.js';
import { loadPacks } from './packs/packs.js';
import { recordPacks } from './packs/book.js';

export interface Args {
  positional: string[];
  flags: Record<string, string | boolean | undefined>;
}

export interface Command {
  usage: string;
  help: string;
  /** Options that take a value, and switches. */
  values?: string[];
  switches?: string[];
  /** Writes output or stages, so the pinned version must run it. */
  pinned?: boolean;
  /** False when the command takes the lock itself, around its writes only. */
  lock?: boolean;
  /** The group of commands it belongs to; a publisher that does not offer it refuses the command. */
  group?: string;
  /** Needs no book folder. */
  anywhere?: boolean;
  run(args: Args, io: Io, root: string): Promise<number> | number;
}

const str = (v: string | boolean | undefined): string | undefined => (typeof v === 'string' ? v : undefined);
const need = (v: string | undefined, usage: string): string => {
  if (v === undefined) throw new BookError(`usage: book ${usage}`);
  return v;
};
const print = (io: Io, lines: string[]): number => {
  for (const l of lines) io.out(l);
  return EXIT.ok;
};

export const COMMANDS: Record<string, Command> = {
  new: {
    usage: 'new <folder> [--title T] [--profile P] [...] [--yes] [--full]',
    help: 'create a book, asking a few questions',
    // Read when it runs: the options depend on the types and publishers.
    get values() { return allOptions(); },
    switches: ['yes', 'full'],
    anywhere: true,
    async run(a, io) {
      const folder = need(a.positional[0], this.usage);
      const given = Object.fromEntries(allOptions().flatMap((q) => (typeof a.flags[q] === 'string' ? [[q, a.flags[q] as string]] : [])));
      const dir = await newBook(io, { folder, given, yes: a.flags.yes === true, full: a.flags.full === true });
      const config = requireConfig(dir);
      const agents = usesAgents(config) ? [`${whoRuns(config)} \`book setup models\` offers a local model for the copy check.`] : [];
      print(io, [`Created ${dir}`, ...agents]);
      if (io.interactive && a.flags.yes !== true) await offerInterview(dir, io);
      return print(io, ['Next: cd into it, write in manuscript/, then `book check` and `book status`.']);
    },
  },
  setup: {
    usage: 'setup [group] [--new] [--programs] | setup models --copy-model <model> [--yes]',
    help: 'change the choices of this book',
    values: SETUP_OPTIONS,
    switches: ['new', 'programs', 'yes'],
    pinned: true,
    async run(a, io, root) {
      if (a.flags.programs) return print(io, programList(io, requireConfig(root)).text);
      if (!a.positional[0] && !a.flags.new && (await confirmByHand(root, io))) return print(io, ['recorded']);
      const given = Object.fromEntries(SETUP_OPTIONS.flatMap((o) => (typeof a.flags[o] === 'string' ? [[o, a.flags[o] as string]] : [])));
      return print(io, await setup(root, io, { group: a.positional[0], onlyNew: a.flags.new === true, given, yes: a.flags.yes === true }));
    },
  },
  add: {
    usage: 'add <name> [--title T] [--after file] [--role R] [--matter front|main|back]',
    help: 'add a chapter or other matter, or register a file',
    values: ['title', 'after', 'role', 'matter'],
    pinned: true,
    run(a, io, root) {
      const path = add(root, io, need(a.positional[0], this.usage), {
        title: str(a.flags.title), after: str(a.flags.after), role: str(a.flags.role), matter: str(a.flags.matter) as never,
      });
      return print(io, [`added ${path}`]);
    },
  },
  sync: {
    usage: 'sync',
    help: 'refresh the reading order, dashboard and listings',
    pinned: true,
    run(_a, io, root) {
      const roles = syncRoles(root, io, requireConfig(root));
      const changed = [...sync(root), ...roles.changed];
      for (const s of [...roles.saved, ...recordPacks(root, io)]) io.out(s);
      return print(io, changed.length ? changed.map((f) => `updated ${f}`) : ['already in sync']);
    },
  },
  check: {
    usage: 'check [--json] [--code]',
    help: 'report every problem; --code runs the listings',
    switches: ['json', 'code'],
    run(a, io, root) {
      const findings = check(root, io, { code: a.flags.code === true });
      io.out(a.flags.json ? JSON.stringify({ version: 1, findings }, null, 2) : render(findings));
      return exitFor(findings);
    },
  },
  status: { usage: 'status', help: 'stages, words, reviews, shops and queries', run: (_a, io, root) => print(io, status(root, io)) },
  flow: {
    usage: 'flow [--json]',
    help: 'the stages, conditions and reviews of this book, and who does them',
    switches: ['json'],
    run(a, io, root) {
      const config = requireConfig(root);
      return print(io, a.flags.json ? [JSON.stringify({ version: 1, ...flowView(config) }, null, 2)] : flowLines(config));
    },
  },
  trace: { usage: 'trace <chapter>', help: 'what is behind a chapter', run(a, io, root) { return print(io, trace(root, need(a.positional[0], this.usage))); } },
  style: { usage: 'style', help: 'the rules and limits in force', run: (_a, io, root) => print(io, describeStyles(root, requireConfig(root))) },
  advance: {
    usage: 'advance <chapter> | advance --book [stage] [--force --reason R]',
    help: 'move one stage forward when the gate passes',
    values: ['reason'],
    switches: ['book', 'force'],
    pinned: true,
    async run(a, io, root) {
      const o = { force: a.flags.force === true, reason: str(a.flags.reason) };
      const done = a.flags.book ? await advanceBook(root, io, { ...o, to: a.positional[0] }) : await advance(root, io, need(a.positional[0], this.usage), o);
      return print(io, [`${a.flags.book ? 'book' : a.positional[0]}: ${done.from} -> ${done.to}`, ...done.overridden.map((r) => `  overridden: ${r}`)]);
    },
  },
  approve: {
    usage: 'approve <chapter> | approve --plan',
    help: 'approve the outline or the text of a chapter, or the plan of the book (author only)',
    switches: ['plan'],
    pinned: true,
    async run(a, io, root) {
      if (a.flags.plan) {
        await approvePlan(root, io);
        return print(io, ['approved the plan; `book plan --apply` creates its chapters']);
      }
      const what = await approve(root, io, need(a.positional[0], this.usage));
      return print(io, [`approved the ${what} of ${a.positional[0]}`]);
    },
  },
  confirm: {
    usage: 'confirm <review> --reason R | confirm --override <id> | confirm --proof paperback|kindle',
    help: 'confirm a stale review, an override or a checked proof (author only)',
    values: ['reason', 'override', 'proof'],
    pinned: true,
    async run(a, io, root) {
      const proof = str(a.flags.proof);
      if (proof) return print(io, [await confirmProof(root, io, proof)]);
      const override = str(a.flags.override);
      if (override) await confirmOverride(root, io, override);
      else await confirmReview(root, io, need(a.positional[0], this.usage), need(str(a.flags.reason), this.usage));
      return print(io, ['confirmed']);
    },
  },
  back: {
    usage: 'back <chapter> --reason R [--to stage]',
    help: 'return a chapter to an earlier stage',
    values: ['reason', 'to'],
    pinned: true,
    run(a, io, root) {
      const done = back(root, io, need(a.positional[0], this.usage), need(str(a.flags.reason), this.usage), str(a.flags.to));
      return print(io, [`${a.positional[0]}: ${done.from} -> ${done.to}`]);
    },
  },
  correct: {
    usage: 'correct <chapter> --reason R',
    help: 'accept a small change to a final chapter (author only)',
    values: ['reason'],
    pinned: true,
    async run(a, io, root) {
      await correct(root, io, need(a.positional[0], this.usage), need(str(a.flags.reason), this.usage));
      return print(io, ['recorded']);
    },
  },
  history: {
    usage: 'history <chapter|book>',
    help: 'every change of a chapter, oldest first',
    run(a, io, root) {
      const events = chapterHistory(root, need(a.positional[0], this.usage));
      return print(io, events.map((e) => [e.date.slice(0, 16).replace('T', ' '), e.action, e.from ? `${e.from} -> ${String(e.to)}` : (e.to ?? e.stage ?? ''), e.gate ?? '', e.reason ?? ''].filter(Boolean).join('  ')));
    },
  },
  build: {
    usage: 'build print|screen|epub|leanpub|all',
    help: 'produce the books files in dist/',
    pinned: true,
    run(a, io, root) {
      const which = need(a.positional[0], this.usage);
      if (which !== 'all' && !TARGETS.includes(which as Target)) throw new BookError(`usage: book ${this.usage}`);
      const { publisher } = flowOf(requireConfig(root));
      const offered = TARGETS.filter((t) => publisher.outputs.includes(t));
      if (which === 'all' ? !offered.length : !offered.includes(which as Target)) throw new BookError(`the publisher ${publisher.name} has no output ${which}; it has ${publisher.outputs.join(', ') || 'none'}. Nothing was built`, EXIT.problem);
      for (const r of build(root, io, which === 'all' ? offered : [which as Target])) {
        io.out(`${r.target}: ${r.path}${r.pages ? `, ${r.pages} pages` : ''}, ${(r.size / 1024).toFixed(0)} KB${r.placeholder ? ' (placeholder cover)' : ''}`);
        for (const w of r.warnings) io.out(`  warning: ${w}`);
      }
      return EXIT.ok;
    },
  },
  release: {
    group: 'shops',
    usage: 'release leanpub|kdp',
    help: 'check, build and record a release',
    pinned: true,
    run(a, io, root) {
      const r = release(root, io, need(a.positional[0], this.usage));
      return print(io, [`recorded the ${r.shop} release of edition ${r.edition}: ${r.chapters.length} files${r.pages ? `, ${r.pages} pages` : ''}`, ...r.chapters.map((c) => `  ${c.path} ${c.stage}`), 'Uploading is yours to do.']);
    },
  },
  upgrade: {
    usage: 'upgrade',
    help: 'move the book to the running tool, Typst and Pandoc',
    async run(_a, io, root) {
      return print(io, await upgrade(root, io));
    },
  },
  eject: { group: 'layout', usage: 'eject', help: 'copy the layout engine into the book', pinned: true, run: (_a, io, root) => print(io, eject(root)) },
  ...EDITING_COMMANDS,
};

export function help(): string {
  const width = Math.max(...Object.keys(COMMANDS).map((k) => k.length));
  return ['book: create, check, track and build a technical book', '', ...Object.entries(COMMANDS).map(([n, c]) => `  ${n.padEnd(width)}  ${c.help}\n  ${' '.repeat(width)}  book ${c.usage}`)].join('\n');
}

/** A command of another publisher would work on things this book does not have. */
// @tg: implements:: [[openspec:book-flows#Commands a publisher offers]]
function requireOffered(root: string, name: string, group: string): void {
  const { publisher } = flowOf(requireConfig(root));
  if (publisher.commands.includes(group)) return;
  throw new BookError(`\`book ${name}\` is not for a book with the publisher ${publisher.name}: ${COMMAND_GROUPS[group]}. Nothing changed`, EXIT.problem);
}

export async function main(argv: string[], io: Io = realIo()): Promise<number> {
  const [name, ...rest] = argv;
  if (name === undefined || ['help', '--help', '-h'].includes(name)) {
    io.out(help());
    return EXIT.ok;
  }
  if (name === '--version') {
    io.out(io.version);
    return EXIT.ok;
  }
  let unload = (): void => {};
  try {
    unload = loadPacks(io);
    const command = COMMANDS[name];
    if (!command) throw new BookError(`unknown command \`${name}\`\n\n${help()}`);
    const options: ParseArgsConfig['options'] = {};
    for (const v of command.values ?? []) options[v] = { type: 'string' };
    for (const s of command.switches ?? []) options[s] = { type: 'boolean' };
    let parsed;
    try {
      parsed = parseArgs({ args: rest, options, allowPositionals: true });
    } catch (e) {
      throw new BookError(`${(e as Error).message}\nusage: book ${command.usage}`);
    }
    const args: Args = { positional: parsed.positionals, flags: parsed.values as Args['flags'] };
    const root = command.anywhere ? io.cwd : findRoot(io.cwd);
    if (command.pinned) checkPinned(root, io);
    if (command.group) requireOffered(root, name, command.group);
    // @tg: implements:: [[openspec:unattended-work#Commands without a person]]
    if (!command.pinned || command.lock === false) return await command.run(args, io, root);
    return await withLock(root, io, `book ${name}`, () => command.run(args, io, root));
  } catch (e) {
    if (e instanceof BookError) {
      io.out(e.message);
      return e.code;
    }
    io.out(`book: ${(e as Error).message}`);
    return EXIT.failed;
  } finally {
    unload();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
