// The commands of the editing release: reviews by agents and people, their findings, work
// without the author and lessons.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Command } from './cli.js';
import { requireConfig } from './config.js';
import { BookError, EXIT, requireAuthor, type Io } from './io.js';
import { parseNote, setFront } from './markdown.js';
import { BOOK_TXT, findRoot, read, requireFile, write } from './project.js';
import { mergeStyles } from './profiles.js';
import { formatOf } from './formats/index.js';
import { record } from './history.js';
import { finishReview, openReview, requireReviewKind } from './stages.js';
import { BLOCKERS, measure } from './checks/wording.js';
import { withLock } from './lock.js';
import { newBudget } from './spend.js';
import { agentReview } from './review/run.js';
import { REVIEWS } from './review/register.js';
import { flowOf, reviewOfRule } from './flows/index.js';
import { applyFindings, undo } from './review/apply.js';
import { triage } from './review/triage.js';
import { improve, requireRounds } from './review/improve.js';
import { report } from './review/report.js';
import { importComments } from './review/import.js';
import { originOf, ORIGINS } from './review/store.js';
import { receive, reply, send } from './external/exchange.js';
import { draftStage, outlineStage, takeOutline } from './drafting.js';
import { PLAN } from './plan.js';
import { applyPlan, checkPlan, planInputs, problemLine, proposePlan, takePlan } from './planning.js';
import { reviewOffer, type Objections } from './acquisitions.js';
import { answerQuestion, finishInterview, holdInterview, interviewPath, nextQuestion, questionLines, resultLines, takeResult, TOPICS, type Topic } from './interview.js';
import { buildProposal, proposalProblems, writeProposal } from './proposal.js';
import { decideLesson, lessons, promptsWith, teachLesson } from './lessons.js';
import { instructions, rolesOf, syncRoles } from './agents/roles.js';
import { nextSteps, renderSteps, type Actor } from './next.js';
import { drawFigure } from './diagrams/draw.js';
import { figureFindings, generate, importFigure } from './diagrams/figures.js';
import { concepts } from './cover/concepts.js';
import { makeArt } from './cover/art.js';
import { buildCovers, importCover, neededCoverProblems, sheet, type Built } from './cover/cover.js';
import { disclosure } from './disclosure.js';
import { leanpubKit } from './publish/leanpub.js';
import { kdpPackage, UPLOAD } from './publish/kdp.js';
import { changes } from './publish/changes.js';
import { newEdition } from './publish/edition.js';
import { whoRuns } from './agents/models.js';
import { ENOUGH, roleStates, testRole } from './agents/trial.js';
import { checkPinned } from './engine.js';
import { dropPack, usePack } from './packs/book.js';
import { addPack, packLines, publisherLine, readPack, removePack, updatePack } from './packs/packs.js';

const str = (v: string | boolean | undefined): string | undefined => (typeof v === 'string' ? v : undefined);
const need = (v: string | undefined, usage: string): string => {
  if (v === undefined) throw new BookError(`usage: book ${usage}`);
  return v;
};
const print = (io: Io, lines: string[], code: number = EXIT.ok): number => {
  for (const l of lines) io.out(l);
  return code;
};
const list = (v: string | boolean | undefined): string[] | undefined => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined);

const usedNotes = (used: string[], ref: string): string =>
  used.length ? `used ${used.join(', ')}` : `no note or source was used: link one to the chapter with a [[manuscript/${ref}]] link`;

const noPlan = (planned: boolean): string[] => (planned ? [] : ['no approved plan was used; `book plan` makes one']);

const built = (io: Io, list: Built[]): number =>
  print(io, list.flatMap((b) => [`${b.format}: ${b.file}${b.problems.length ? '' : ' (checks pass)'}`, ...b.problems.map((p) => `  ! ${p}`)]), list.some((b) => b.problems.length) ? EXIT.problem : EXIT.ok);

function wording(root: string, io: Io, ref: string, baseline: boolean): number {
  const file = requireFile(root, ref);
  const config = requireConfig(root);
  const w = measure(file.text, mergeStyles(root, config.styles), formatOf(config));
  // @tg: implements:: [[openspec:wording-gate#Calibrated to the author]]
  if (baseline) {
    const name = `baseline-${file.id}`;
    const limits = w.measures.filter((m) => !BLOCKERS.has(m.name)).map((m) => `  ${m.name}: ${m.rate}`);
    write(root, `styles/${name}.md`, `---\ntype: StyleGuide\nlimits:\n${limits.join('\n')}\n---\n# Limits of ${file.id}\n\nMeasured from a chapter you consider your own voice.\n`);
    return print(io, [`wrote styles/${name}.md with the limits of ${file.id}. It is not in force: add \`${name}\` to \`styles\` in book.config.yaml to use it.`]);
  }
  const out = [`${file.id}: ${w.words} words, per 1,000 words (a shorter chapter counts as 1,000)`];
  for (const m of w.measures.filter((x) => x.count)) {
    out.push(`${m.failed ? '✗' : ' '} ${m.name}: ${m.count} (${m.rate}${m.limit === undefined ? '' : `, limit ${m.limit}`}${BLOCKERS.has(m.name) ? ', none allowed' : ''})`);
    out.push(...m.hits.map((h) => `    ${file.path}:${h.line}  ${h.text}${h.from ? `  [${h.from}]` : ''}`));
  }
  // @tg: implements:: [[openspec:wording-gate#Habits to read]]
  for (const t of w.toRead.filter((x) => x.hits.length)) out.push(`? ${t.name}, for you to read:`, ...t.hits.map((h) => `    ${file.path}:${h.line}  ${h.text}`));
  out.push(`rhythm (only to know): sentence variation ${w.rhythm.sentence_cv}, paragraph variation ${w.rhythm.paragraph_cv}, paragraphs of 3 to 5 sentences ${Math.round(w.rhythm.paragraphs_of_3_to_5 * 100)}%`);
  out.push(w.ok ? 'ok' : 'the wording check fails');
  return print(io, out, w.ok ? EXIT.ok : EXIT.problem);
}

const objectionLines = (r: Objections): string[] =>
  r.skipped
    ? [`a current review of this text exists: ${r.path}, "${r.verdict}" (--again runs it anyway)`]
    : [
        `${r.verdict}${r.reason ? `: ${r.reason}` : ''}`,
        ...r.objections.map((x) => `${x.weight}: ${x.objection}${x.question ? ` ${x.question}` : ''}`),
        ...(r.dropped ? [`${r.dropped} dropped because the quote is not in the text`] : []),
        r.beside ? `you changed the last report, so the new one is beside it: ${r.path}` : `written to ${r.path}`,
      ];

export const EDITING_COMMANDS: Record<string, Command> = {
  review: {
    usage: 'review <chapter> --as <role> [--reader A] [--again] [--dry-run] | review --book --as <role> [--by <name>] | review <chapter> --as <role> --by <name> [--finish]',
    help: 'review by an agent, or open and finish one by a person (--by)',
    values: ['as', 'by', 'reader'],
    switches: ['finish', 'again', 'book', 'dry-run'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const ref = a.flags.book ? null : need(a.positional[0], this.usage);
      if (a.flags.finish) return print(io, [`finished ${await finishReview(root, io, ref!, { role: str(a.flags.as), by: str(a.flags.by) })}`]);
      const role = need(str(a.flags.as), this.usage);
      const by = str(a.flags.by);
      if (by) {
        const path = withLock(root, io, 'book review', () => openReview(root, io, ref, { role, by, reader: str(a.flags.reader) }));
        return print(io, [`opened ${path}`, `Write findings there, then run \`book review ${path.replace(/^reviews\//, '').replace(/\.md$/, '')} --finish\`.`]);
      }
      const config = requireConfig(root);
      const kind = requireReviewKind(config, role);
      // @tg: implements:: [[openspec:editorial-review#Editorial review has no single agent]]
      const flow = flowOf(config);
      const standIns = (flow.type.reviews[role]?.agent ?? []).flatMap((r) => reviewOfRule(flow, r) ?? []);
      if (standIns.length || !REVIEWS[kind.name]?.reviewer) {
        throw new BookError(`${standIns.length ? `the ${role} review by an agent is ${standIns.join(', then ')}` : `no agent does the ${role} review`}. For a person, add --by <name>`);
      }
      const done = agentReview(root, io, role, ref, { config, budget: newBudget(), again: a.flags.again === true, reader: str(a.flags.reader), dryRun: a.flags['dry-run'] === true });
      return print(io, done.flatMap((r) => [
        r.input
          ? `the ${role} review would read ${r.input.characters} characters: ${r.input.files.join(', ')}; nothing ran`
          : r.skipped
          ? `a current ${role} review of this text exists: ${r.path}${r.older ? '; it used earlier instructions of the role' : ''} (--again runs it anyway)`
          : `${r.path}: ${r.findings} finding(s)${r.dropped ? `, ${r.dropped} dropped because the quote is not in the text` : ''}${r.rejected ? `, ${r.rejected} you rejected before` : ''}${r.cost === null ? '' : `, $${r.cost.toFixed(2)}`}`,
        ...(r.unsourced ? ['no note or source belongs to this chapter: cite one, or link a note to the chapter, so its claims can be compared'] : []),
      ]));
    },
  },
  // @tg: implements:: [[openspec:role-instructions#Show the instructions]]
  prompt: {
    usage: 'prompt <role>',
    help: 'what a role is told, and the file each part comes from',
    run(a, io, root) {
      const role = need(a.positional[0], this.usage);
      const known = rolesOf(requireConfig(root));
      if (!known.includes(role)) throw new BookError(`no role \`${role}\`; the roles are ${known.join(', ')}`);
      const { text, layers } = instructions(root, role, io);
      return print(io, [
        `Parts: ${[`agents/book-${role}.md of the tool`, ...layers.map((l) => `${l.name}${l.missing ? ' (from the role file; not on this computer)' : ''}`)].join(', ')}`,
        '',
        text,
      ]);
    },
  },
  pack: {
    usage: 'pack list | add <folder or Git address> | update <pack> | remove <pack> | check <folder> | use <pack> | drop <pack>',
    help: 'private rules, such as those of a publisher: install them, and use them in this book',
    anywhere: true,
    run(a, io) {
      const [verb = 'list', target] = a.positional;
      if (verb === 'list') return print(io, packLines(io));
      const name = need(target, this.usage);
      if (verb === 'check') {
        const p = readPack(resolve(io.cwd, name), io.version);
        return print(io, p.problems.length ? p.problems.map((x) => `! ${x}`) : [`${p.name} ${p.version} can be installed`, ...publisherLine(p)], p.problems.length ? EXIT.problem : EXIT.ok);
      }
      if (io.env.BOOK_STAGE) throw new BookError('refused: a stage started by the tool cannot change packs', EXIT.person);
      if (verb === 'add') {
        const p = addPack(io, name);
        return print(io, [`installed ${p.name} ${p.version}`, ...publisherLine(p), `\`book pack use ${p.name}\` adds its rules to a book you have`]);
      }
      if (verb === 'update') {
        const { before, now } = updatePack(io, name);
        return print(io, [before.fingerprint === now.fingerprint ? `${name} ${now.version} is current` : `${name}: ${before.version} -> ${now.version}; run \`book sync\` in each book that uses it`]);
      }
      if (verb === 'remove') {
        removePack(io, name);
        return print(io, [`removed ${name} from this computer; a book that uses it stops until it is installed again`]);
      }
      if (verb !== 'use' && verb !== 'drop') throw new BookError(`usage: book ${this.usage}`);
      const root = findRoot(io.cwd);
      checkPinned(root, io);
      return print(io, withLock(root, io, `book pack ${verb}`, () => (verb === 'use' ? usePack : dropPack)(root, io, name)));
    },
  },
  agents: {
    usage: 'agents | agents test copy [--model claude|claude/<model>|ollama/<model>]',
    help: 'which model each role runs on, and a test of a model with known errors',
    values: ['model'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const [verb, role] = a.positional;
      const config = requireConfig(root);
      if (!verb) {
        const { roles, ollama } = roleStates(root, io, config);
        const [w, m] = [Math.max(...roles.map((r) => r.role.length)), Math.max(...roles.map((r) => r.model.length))];
        return print(io, [
          ...roles.map((r) => `${r.role.padEnd(w)}  ${r.model.padEnd(m)}  ${r.problem === null ? 'ready' : `cannot run: ${r.problem}`}`),
          ...(ollama ? [`Ollama: ${ollama}`] : []),
          `${whoRuns(config)} \`book setup models\` changes the copy check, \`agents\` in book.config.yaml any role.`,
        ]);
      }
      if (verb !== 'test') throw new BookError(`usage: book ${this.usage}`);
      const t = testRole(root, io, config, need(role, this.usage), str(a.flags.model));
      return print(io, [
        `${t.model}: found ${t.found} of ${t.of} planted errors in ${t.seconds} s${t.cost === null ? '' : `, $${t.cost.toFixed(2)}`}`,
        ...t.missed.map((e) => `  missed: ${e.wrong} (${e.right})`),
        `  other findings: ${t.other}, quotes that are not in the text: ${t.unplaced}`,
        ...(t.found < ENOUGH ? [`! fewer than ${ENOUGH}: this model misses too much to be the copy editor`] : []),
        'This sample is short. A model can pass it and still miss most errors of a long chapter, so read its first real review with care.',
      ], t.found < ENOUGH ? EXIT.problem : EXIT.ok);
    },
  },
  wording: {
    usage: 'wording <chapter> [--baseline]',
    help: 'count habits that read as machine-written',
    switches: ['baseline'],
    run: (a, io, root) => wording(root, io, need(a.positional[0], 'wording <chapter>'), a.flags.baseline === true),
  },
  figures: {
    usage: 'figures [name] [--check]',
    help: 'generate SVG, print SVG and PNG from the Excalidraw sources, or check them',
    switches: ['check'],
    pinned: true,
    run(a, io, root) {
      const config = requireConfig(root);
      const made = a.flags.check ? [] : generate(root, io, config, a.positional[0]);
      const found = figureFindings(root, config);
      const out = [...(made.length ? [`generated ${made.join(', ')}`] : []), ...found.map((f) => `${f.level === 'error' ? '!' : '·'} ${f.file}  ${f.message}`)];
      return print(io, out.length ? out : ['every figure is current and readable'], found.some((f) => f.level === 'error') ? EXIT.problem : EXIT.ok);
    },
  },
  figure: {
    usage: 'figure import <file> [--name N] [--force] | figure draw <name> --about "what it shows" [--force]',
    help: 'make a figure source from Mermaid, SVG or a description',
    values: ['name', 'about'],
    switches: ['force'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const [verb, target] = a.positional;
      const force = a.flags.force === true;
      if (verb === 'import') {
        const r = withLock(root, io, 'book figure import', () => importFigure(root, resolve(io.cwd, need(target, this.usage)), { name: str(a.flags.name), force }));
        return print(io, [`wrote ${r.path}; edit it in Excalidraw, then run \`book figures\``, ...(r.left.length ? [`left out: ${r.left.join('; ')}`] : [])]);
      }
      if (verb === 'draw') {
        const path = drawFigure(root, io, need(target, this.usage), need(str(a.flags.about), this.usage), force);
        return print(io, [`wrote ${path}, recorded as AI-generated; look at it in Excalidraw, then run \`book figures\``]);
      }
      throw new BookError(`usage: book ${this.usage}`);
    },
  },
  cover: {
    group: 'covers',
    usage: 'cover concepts | art <concept> [--service gemini|openai|prompts] | build <concept> [--art file] | import <file> --for wrap|kindle|leanpub [--ai-art service|none] | check | sheet',
    help: 'concepts, art, text and checks of the covers',
    values: ['service', 'art', 'for', 'ai-art'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const [verb, target] = a.positional;
      if (verb === 'concepts') return print(io, concepts(root, io).map((id) => `cover/concepts/${id}.md`));
      if (verb === 'art') {
        const r = await makeArt(root, io, need(target, this.usage), str(a.flags.service));
        if (r.files.length) return print(io, r.files);
        return print(io, [...(r.why ? [r.why] : []), 'Nothing was sent. Paste this prompt into an image service:', '', r.prompt, '', `Save the images into ${r.folder}/, then run \`book cover build ${target}\`.`]);
      }
      return withLock(root, io, `book cover ${verb ?? ''}`, () => {
        if (verb === 'build') return built(io, buildCovers(root, io, need(target, this.usage), { art: str(a.flags.art) }));
        if (verb === 'import') return built(io, [importCover(root, io, resolve(io.cwd, need(target, this.usage)), need(str(a.flags.for), this.usage) as never, str(a.flags['ai-art']))]);
        if (verb === 'check') {
          const config = requireConfig(root);
          const found = neededCoverProblems(root, io, config);
          return print(io, [...found.flatMap((x) => (x.problems.length ? x.problems.map((p) => `! ${x.format}: ${p}`) : [`${x.format}: passes`])), '', disclosure(root)], found.some((x) => x.problems.length) ? EXIT.problem : EXIT.ok);
        }
        if (verb === 'sheet') {
          const s = sheet(root, io);
          return print(io, [`${s.file}: ${s.candidates.join(', ')}`]);
        }
        throw new BookError(`usage: book ${this.usage}`);
      });
    },
  },
  leanpub: {
    group: 'shops',
    usage: 'leanpub [--facts] [--check]',
    help: 'the book page, price plan and launch texts for Leanpub',
    switches: ['facts', 'check'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const kit = leanpubKit(root, io, { facts: a.flags.facts === true, check: a.flags.check === true });
      return print(io, [
        ...(kit.written.length ? [`wrote ${kit.written.join(', ')}`] : []),
        ...kit.proposals.map((p) => `you edited the text, so the new version is beside it: ${p}`),
        ...kit.warnings.map((w) => `· ${w}`),
        ...(kit.problems.length ? kit.problems.map((p) => `! ${p}`) : ['the kit passes its checks']),
      ], kit.problems.length ? EXIT.problem : EXIT.ok);
    },
  },
  kdp: {
    group: 'shops',
    usage: 'kdp',
    help: 'collect the upload folder for KDP, check the limits and write the upload sheet',
    pinned: true,
    lock: false,
    run(_a, io, root) {
      const made = kdpPackage(root, io);
      return print(io, [`wrote ${made.files.length} files to ${UPLOAD}/`, ...made.notes.map((n) => `· ${n}`), ...(made.problems.length ? made.problems.map((p) => `! ${p}`) : ['every check passes'])], made.problems.length ? EXIT.problem : EXIT.ok);
    },
  },
  changes: {
    group: 'shops',
    usage: 'changes --since leanpub|kdp|<number>|<date>',
    help: 'chapters that changed since a release, and whether the cover still fits',
    values: ['since'],
    pinned: true,
    run: (a, io, root) => print(io, changes(root, io, need(str(a.flags.since), 'changes --since <release>'))),
  },
  edition: {
    group: 'editions',
    usage: 'edition new --chapters <chapter>,<chapter>',
    help: 'start the next edition of a published book (author only)',
    values: ['chapters'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      if (a.positional[0] !== 'new') throw new BookError(`usage: book ${this.usage}`);
      const r = await newEdition(root, io, [...(list(a.flags.chapters) ?? []), ...a.positional.slice(1)]);
      return print(io, [`edition ${r.edition}: ${r.chapters.join(', ')} back in draft, the book in concept. The shops still sell the last release.`]);
    },
  },
  triage: {
    usage: 'triage <chapter> [--list] [--accept ids] [--reject ids --reason R] [--defer ids] [--done ids] [--severity id=v] [--kind id=v] [--place id=quote]',
    help: 'decide on open findings (author only)',
    values: ['accept', 'reject', 'defer', 'done', 'reason', 'severity', 'kind', 'place'],
    switches: ['list'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const one = (v: string | boolean | undefined) => (typeof v === 'string' ? [v] : undefined);
      const out = await triage(root, io, need(a.positional[0], this.usage), {
        accept: list(a.flags.accept), reject: list(a.flags.reject), defer: list(a.flags.defer), done: list(a.flags.done),
        reason: str(a.flags.reason), severity: list(a.flags.severity), kind: list(a.flags.kind), place: one(a.flags.place), list: a.flags.list === true,
      });
      return print(io, out);
    },
  },
  apply: {
    usage: 'apply <chapter> [--auto wording]',
    help: 'make the changes of accepted findings, one reversible step each',
    values: ['auto'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      if (a.flags.auto !== undefined && a.flags.auto !== 'wording') throw new BookError('--auto takes `wording` only');
      const ref = need(a.positional[0], this.usage);
      const r = applyFindings(root, io, ref, { auto: a.flags.auto === 'wording', config: requireConfig(root) });
      const out = [
        r.applied.length ? `applied ${r.applied.join(', ')}; undo one with \`book undo ${ref} <finding>\`` : 'nothing applied',
        ...r.skipped.map((s) => `not applied ${s.id}: ${s.why}`),
        ...(r.tasks ? [`${r.tasks} accepted finding(s) are yours to fix; mark them with \`book triage ${ref} --done <id>\``] : []),
        ...(r.waiting ? [`${r.waiting} finding(s) wait for \`book triage ${ref}\``] : []),
      ];
      return print(io, out, r.skipped.length ? EXIT.problem : EXIT.ok);
    },
  },
  undo: {
    usage: 'undo <chapter> <finding>',
    help: 'reverse one applied change and reopen its finding',
    pinned: true,
    run(a, io, root) {
      const [ref, id] = [need(a.positional[0], this.usage), need(a.positional[1], this.usage)];
      undo(root, io, ref, id);
      return print(io, [`reversed ${id}; it is open again`]);
    },
  },
  improve: {
    usage: 'improve <chapter> [--auto wording] [--rounds N]',
    help: 'review, apply and check again until the next gate or your turn',
    values: ['auto', 'rounds'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      if (a.flags.auto !== undefined && a.flags.auto !== 'wording') throw new BookError('--auto takes `wording` only');
      const r = improve(root, io, need(a.positional[0], this.usage), { auto: a.flags.auto === 'wording', rounds: requireRounds(str(a.flags.rounds)) });
      return print(io, r.lines, r.code);
    },
  },
  report: {
    usage: 'report [chapter]',
    help: 'write the findings and measures to reports/',
    pinned: true,
    run(a, io, root) {
      const r = report(root, a.positional[0]);
      return print(io, [r.text.trimEnd(), '', `written to ${r.path}`]);
    },
  },
  send: {
    usage: 'send <chapter>... --to <person> --as <role> [--format pdf|docx]',
    help: 'write a file of each chapter for a person to mark; you send it',
    values: ['to', 'as', 'format'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      need(a.positional[0], this.usage);
      const sent = send(root, io, a.positional, { to: need(str(a.flags.to), this.usage), role: need(str(a.flags.as), this.usage), format: str(a.flags.format) });
      return print(io, [...sent.map((s) => join(root, s.file)), `Send ${sent.length > 1 ? 'these files' : 'this file'} to ${sent[0]!.to} yourself; the tool sends nothing.`]);
    },
  },
  receive: {
    usage: 'receive <chapter> <file> [--by <name> --as <role>]',
    help: 'turn a marked PDF or Word file, or a list of comments, into a review',
    values: ['by', 'as'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const [ref, file] = [need(a.positional[0], this.usage), need(a.positional[1], this.usage)];
      if (/\.(md|markdown|csv)$/i.test(file)) {
        const by = need(str(a.flags.by), this.usage);
        const role = need(str(a.flags.as), this.usage);
        const text = readFileSync(resolve(io.cwd, file), 'utf8');
        const r = withLock(root, io, 'book receive', () => importComments(root, io, ref, file, text, { by, role }));
        return print(io, [`${r.path}: ${r.findings} finding(s) by ${by}; see \`book triage ${ref}\``]);
      }
      const r = await receive(root, io, ref, file, { by: str(a.flags.by), role: str(a.flags.as) });
      return print(io, [...(r.path ? [r.path] : []), ...r.messages]);
    },
  },
  reply: {
    usage: 'reply <chapter> --to <person> [--pdf]',
    help: 'write the answers to an editor; --pdf also marks them on a PDF',
    values: ['to'],
    switches: ['pdf'],
    pinned: true,
    run(a, io, root) {
      const r = reply(root, io, need(a.positional[0], this.usage), need(str(a.flags.to), this.usage), { pdf: a.flags.pdf === true });
      return print(io, [join(root, r.path), ...(r.pdf ? [join(root, r.pdf)] : [])]);
    },
  },
  next: {
    usage: 'next [chapter] [--json] [--for tool|agent|author|editor]',
    help: 'what each chapter needs next, and who acts',
    values: ['for'],
    switches: ['json'],
    run(a, io, root) {
      const actor = str(a.flags.for);
      const want = actor === 'editor' ? 'outside editor' : actor;
      if (want && !['tool', 'agent', 'author', 'outside editor'].includes(want)) throw new BookError('--for is one of tool, agent, author, editor');
      const steps = nextSteps(root, io, a.positional[0] ? requireFile(root, a.positional[0]).id : undefined).filter((s) => !want || s.actor === (want as Actor));
      // @tg: implements:: [[openspec:unattended-work#Next steps as data]]
      if (a.flags.json) io.out(JSON.stringify({ version: 1, steps }, null, 2));
      else print(io, renderSteps(steps));
      return EXIT.ok;
    },
  },
  interview: {
    usage: 'interview <book|reader|style> [--from <file>] [--again] | interview <topic> --answer "<words>" | --skip | --finish | --take',
    help: 'an agent asks you about the book, its reader or your style, and writes the promise, the audience or the style guide',
    values: ['from', 'answer'],
    switches: ['again', 'skip', 'finish', 'take'],
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const topic = need(a.positional[0], this.usage) as Topic;
      const modes = [a.flags.answer !== undefined, a.flags.skip, a.flags.finish, a.flags.take].filter(Boolean).length;
      if (!TOPICS.includes(topic) || a.positional.length > 1 || modes > 1 || (modes && (a.flags.again || a.flags.from !== undefined))) throw new BookError(`usage: book ${this.usage}`);
      if (a.flags.take) return print(io, [takeResult(root, io, topic)]);
      if (a.flags.finish) return print(io, resultLines(topic, finishInterview(root, io, topic)));
      if (a.flags.answer !== undefined || a.flags.skip) answerQuestion(root, io, topic, a.flags.skip ? null : str(a.flags.answer)!);
      const o = { from: str(a.flags.from), again: a.flags.again === true };
      if (io.interactive && !modes) {
        await holdInterview(root, io, topic, o);
        return EXIT.ok;
      }
      const q = nextQuestion(root, io, topic, o);
      return print(io, q ? questionLines(q) : [`no more questions; the answers are in ${interviewPath(topic)}. \`book interview ${topic} --finish\` writes the result, --again asks further`]);
    },
  },
  plan: {
    usage: 'plan [--about "<request>"] [--dry-run] | plan --check | plan --take | plan --apply [--order] | plan --review [--again]',
    help: 'an agent proposes the parts and chapters; check the plan, take a new one, create its chapters, hear objections to it',
    values: ['about'],
    switches: ['dry-run', 'check', 'take', 'apply', 'order', 'review', 'again'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const modes = ['dry-run', 'check', 'take', 'apply', 'review'].filter((m) => a.flags[m]);
      if (modes.length > 1 || (a.flags.order && !a.flags.apply) || (a.flags.again && !a.flags.review) || (a.flags.about !== undefined && modes.some((m) => m !== 'dry-run')) || a.positional.length) throw new BookError(`usage: book ${this.usage}`);
      if (a.flags.review) return print(io, objectionLines(reviewOffer(root, io, 'plan', { again: a.flags.again === true })));
      if (a.flags['dry-run']) return print(io, [`the plan role would read: ${planInputs(root).join(', ')}; nothing ran`]);
      if (a.flags.check) {
        const problems = checkPlan(root);
        return print(io, problems.length ? problems.map(problemLine) : ['ok'], problems.some((p) => p.level === 'error') ? EXIT.problem : EXIT.ok);
      }
      if (a.flags.take) {
        takePlan(root, io);
        return print(io, [`${PLAN} is the new plan; read it, then \`book approve --plan\``]);
      }
      if (a.flags.apply) {
        const done = applyPlan(root, io, { order: a.flags.order === true });
        const order = done.differences.some((d) => d.file === BOOK_TXT) ? ['`book plan --apply --order` puts the planned files into the order of the plan'] : [];
        return print(io, [...(done.created.length ? done.created.map((p) => `created ${p}`) : ['nothing to create']), ...done.differences.map((d) => `differs: ${d.file}  ${d.message}`), ...order]);
      }
      const r = proposePlan(root, io, str(a.flags.about));
      return print(io, [
        r.used.length ? `used ${r.used.join(', ')}` : 'no note or source was used: link one to the book with a [[manuscript/book]] link, or mark it as an Idea',
        ...(r.changes ? [`${PLAN} is unchanged; the new plan is in ${r.path}`, ...(r.changes.length ? r.changes : ['it changes no chapter']), '`book plan --take` puts it in place'] : [`proposed in ${r.path}; change it, then \`book approve --plan\``]),
        ...r.problems.map((p) => `${p.level === 'error' ? '✗' : '!'} ${p.message}`),
        ...r.questions.map((q) => `question: ${q}`),
      ]);
    },
  },
  proposal: {
    usage: 'proposal [--form <name>] [--section "<heading>"] | proposal --check | proposal --build [--pdf] [--samples <chapter>,<chapter>] | proposal --review [--again]',
    help: 'write the proposal for a publisher after a form, check it, make its files, hear objections to it',
    values: ['form', 'section', 'samples'],
    switches: ['check', 'build', 'pdf', 'review', 'again'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const { check, build, review } = a.flags;
      if ([check, build, review].filter(Boolean).length > 1 || (a.flags.again && !review) || (review && a.flags.form !== undefined) || (!build && (a.flags.pdf || a.flags.samples !== undefined)) || ((check || build || review) && a.flags.section !== undefined) || a.positional.length) throw new BookError(`usage: book ${this.usage}`);
      if (review) return print(io, objectionLines(reviewOffer(root, io, 'proposal', { again: a.flags.again === true })));
      const form = str(a.flags.form);
      if (check) {
        const problems = proposalProblems(root, io, form);
        return print(io, problems.length ? problems.map((p) => `✗ ${p}`) : ['ok'], problems.length ? EXIT.problem : EXIT.ok);
      }
      if (build) {
        const r = withLock(root, io, 'book proposal --build', () => buildProposal(root, io, { pdf: a.flags.pdf === true, samples: list(a.flags.samples), form }));
        return print(io, [...r.files.map((f) => `made ${f}`), ...(r.generated ? ['The proposal holds text generated by AI; a publisher may ask you about it.'] : []), 'Sending it is yours to do.']);
      }
      const r = writeProposal(root, io, { form, section: str(a.flags.section) });
      return print(io, [
        `after ${r.form}`,
        ...r.sections.map((s) => `${s.heading}: ${s.sources.length ? `used ${s.sources.join(', ')}` : 'names no source'}`),
        r.beside ? `you changed the proposal, so the new text is beside it: ${r.path}` : `written to ${r.path}`,
        ...r.questions.map((q) => `question (${q.heading}): ${q.text}`),
      ]);
    },
  },
  outline: {
    usage: 'outline <chapter> [--about "<request>"] | outline <chapter> --take',
    help: 'an agent proposes an outline from your notes and the plan, or revises the present one',
    values: ['about'],
    switches: ['take'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const ref = need(a.positional[0], this.usage);
      if (a.flags.take) {
        if (a.flags.about !== undefined) throw new BookError(`usage: book ${this.usage}`);
        return print(io, [`${takeOutline(root, io, ref)} is the new outline; read it, then \`book approve\``]);
      }
      const r = outlineStage(root, io, ref, { about: str(a.flags.about) });
      return print(io, [
        usedNotes(r.used, ref),
        ...noPlan(r.planned),
        r.kept ? `${r.kept} is unchanged; the new outline is in ${r.path}, and \`book outline ${ref} --take\` puts it in place` : `proposed in ${r.path}; change it, then \`book approve\``,
        ...r.questions.map((q) => `question: ${q}`),
      ]);
    },
  },
  draft: {
    usage: 'draft <chapter> [--section "<heading>"]',
    help: 'an agent drafts an empty chapter or one section after the outline, marking every gap',
    values: ['section'],
    pinned: true,
    lock: false,
    run(a, io, root) {
      const ref = need(a.positional[0], this.usage);
      const r = draftStage(root, io, ref, { section: str(a.flags.section) });
      return print(io, [usedNotes(r.used, ref), ...noPlan(r.planned), `drafted ${r.path}; the chapter is now recorded as AI-generated`, ...r.questions.map((q) => `question: ${q}`)]);
    },
  },
  origin: {
    usage: 'origin <chapter> [--set author|ai-assisted|ai-generated --reason R]',
    help: 'who wrote the text (setting it is yours only)',
    values: ['set', 'reason'],
    pinned: true,
    async run(a, io, root) {
      const file = requireFile(root, need(a.positional[0], this.usage));
      const to = str(a.flags.set);
      if (!to) return print(io, [`${file.id}: ${originOf(file) || 'not recorded'}`]);
      if (!(ORIGINS as readonly string[]).includes(to)) throw new BookError(`--set is one of ${ORIGINS.join(', ')}`);
      const reason = need(str(a.flags.reason), this.usage);
      await requireAuthor(io, `Record ${file.id} as ${to}?`, `book origin ${file.id} --set ${to} --reason "..."`);
      write(root, file.path, setFront(read(root, file.path), { origin: to }));
      record(root, io, { action: 'origin', target: file.path, was: String(parseNote(file.text).data.origin ?? ''), origin: to, reason });
      return print(io, [`${file.id}: ${to}`]);
    },
  },
  lesson: {
    usage: 'lesson [list] | lesson adopt|discard <lesson> | lesson teach <lesson> --role <role>',
    values: ['role'],
    help: 'what repeated findings taught (deciding is yours only)',
    pinned: true,
    lock: false,
    async run(a, io, root) {
      const [verb, name] = a.positional;
      if (!verb || verb === 'list') {
        const all = lessons(root);
        return print(io, all.length ? all.map((l) => `${l.name}  ${l.status}  ${l.rule}`) : ['no lesson yet; one is proposed when two chapters break the same rule']);
      }
      if (verb === 'teach') {
        const config = requireConfig(root);
        const role = need(str(a.flags.role), this.usage);
        if (!rolesOf(config).includes(role)) throw new BookError(`--role must be one of ${rolesOf(config).join(', ')}`);
        const path = await teachLesson(root, io, need(name, this.usage), role);
        return print(io, [`${path} holds the rule`, ...withLock(root, io, 'book lesson teach', () => syncRoles(root, io, config)).saved]);
      }
      if (verb !== 'adopt' && verb !== 'discard') throw new BookError(`usage: book ${this.usage}`);
      const l = await decideLesson(root, io, need(name, this.usage), verb === 'adopt' ? 'adopted' : 'retired');
      if (verb === 'adopt') return print(io, [`${l.name}: ${l.status}`, `Every role follows it now. To make it a rule of one role only: book lesson teach ${l.name} --role <role>`]);
      return print(io, [`${l.name}: ${l.status}`, ...promptsWith(root, l).map((p) => `${p} still holds its rule; delete the line there to drop it`)]);
    },
  },
};
