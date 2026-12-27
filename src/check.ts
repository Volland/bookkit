// `book check`: every problem of the book in one run. It changes no file.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig, type Config } from './config.js';
import { bookStages, DEFAULT_PUBLISHER, DEFAULT_TYPE, flowOf, FIRST_BOOK_STAGE, LAST_STAGE, shopsOf } from './flows/index.js';
import { stagesOf } from './gates.js';
import { EXIT, type Io } from './io.js';
import { parseNote } from './markdown.js';
import { BOOK_NOTE, BOOK_TXT, bookEntries, bookFiles, isPart, read, readIf, walk, type BookFile } from './project.js';
import { syncedBookNote } from './book.js';
import { graphFindings, nodesWith } from './tg.js';
import { codeColumns, listingNotes, listingState, listingResults, renderSnippets, runListings, wideLines } from './listings.js';
import { findAudience, loadAudiences, loadProfile, mergeStyles, unintroducedIdeas } from './profiles.js';
import { history, recordedStage, stillFinal } from './history.js';
import { programList } from './build/programs.js';
import { validIsbn } from './build/copyright.js';
import { roleWarnings } from './agents/roles.js';
import { figureFindings } from './diagrams/figures.js';
import { approvedPlan, differences } from './plan.js';
import { packChanges } from './packs/book.js';
import { privateWarnings } from './packs/private.js';

export interface Finding {
  level: 'error' | 'warn';
  code: string;
  file: string;
  line?: number;
  message: string;
}

export type ExtraCheck = (root: string, io: Io, config: Config, files: BookFile[]) => Finding[];
export const extraChecks: ExtraCheck[] = [];

export const SAMPLE_AUDIENCES = ['software-engineers', 'newcomers'];

// @tg: implements:: [[openspec:book-project#Book check]]
export function check(root: string, io: Io, options: { code?: boolean } = {}): Finding[] {
  const out: Finding[] = [];
  const error = (code: string, file: string, message: string, line?: number) => out.push({ level: 'error', code, file, line, message });
  const warn = (code: string, file: string, message: string, line?: number) => out.push({ level: 'warn', code, file, line, message });

  const { config, errors } = loadConfig(root);
  for (const e of errors) error('config', 'book.config.yaml', e.message, e.line);
  if (options.code && !errors.length) runListings(root, io);

  const entries = bookEntries(root);
  const seen = new Set<string>();
  for (const e of entries) {
    if (seen.has(e.name)) error('booktxt-duplicate', BOOK_TXT, `${e.name} is listed more than once`);
    seen.add(e.name);
    if (!existsSync(join(root, 'manuscript', e.name))) error('booktxt-missing', BOOK_TXT, `${e.name} is listed and does not exist in manuscript/`);
  }
  for (const f of walk(root, 'manuscript', '.md')) {
    const rel = f.slice('manuscript/'.length);
    if (f !== BOOK_NOTE && !seen.has(rel) && !rel.startsWith('images/') && !rel.startsWith('resources/')) {
      warn('unlisted', f, 'not listed in Book.txt, so it is not published');
    }
  }

  const bookNote = readIf(root, BOOK_NOTE);
  if (bookNote === null) error('book-note', BOOK_NOTE, 'the book note is missing');
  else if (syncedBookNote(bookNote, read(root, BOOK_TXT)) !== bookNote) error('order', BOOK_NOTE, 'the reading order differs from Book.txt; run `book sync`');

  const files = bookFiles(root).filter((f) => f.exists);
  // No silent gaps: an empty graph must never look healthy.
  // @tg: implements:: [[openspec:book-graph#No silent gaps]]
  const nodes = new Set([...nodesWith(root, 'Chapter'), ...nodesWith(root, 'Part')]);
  for (const f of files) {
    if (nodes.has(f.path)) continue;
    const why = !f.types.length ? 'it has no `type:` in its front matter' : !f.types.some((t) => ['BookChapter', 'Chapter', 'Part'].includes(t)) ? `its type ${f.types.join(', ')} is neither a chapter nor a part` : 'the `notes` setting of .tg/config.json does not cover it';
    error('not-in-graph', f.path, `listed in Book.txt and not a chapter or part of the graph: ${why}`);
  }
  for (const g of graphFindings(root)) out.push({ ...g });

  if (!errors.length) out.push(...configuredChecks(root, io, config, files));
  if (!errors.length) for (const f of figureFindings(root, config)) out.push({ ...f, code: 'figure' });
  return out;
}

function configuredChecks(root: string, io: Io, config: Config, files: BookFile[]): Finding[] {
  const out: Finding[] = [];
  const error = (code: string, file: string, message: string, line?: number) => out.push({ level: 'error', code, file, line, message });
  const warn = (code: string, file: string, message: string, line?: number) => out.push({ level: 'warn', code, file, line, message });
  const columns = codeColumns(config.layout.trim, config.gates.code_columns);

  for (const f of files) {
    for (const l of renderSnippets(root, f.text, columns).listings) {
      if (l.error) error('listing', f.path, l.error, l.line);
      else if (l.printed !== l.expected) error('listing-stale', f.path, `listing code/${l.path} differs from its file; run \`book sync\``, l.line);
    }
    for (const w of wideLines(f.text, columns)) warn('line-width', f.path, `code line is ${w.width} columns, the limit for ${config.layout.trim} is ${columns}`, w.line);
  }
  const results = listingResults(root);
  for (const n of listingNotes(root)) {
    const state = listingState(root, n);
    if (state === 'failing') error('listing-failing', n.file, `the listing fails: ${results[n.id]?.detail ?? n.run}`);
    else if (state === 'unchecked') warn('listing-unchecked', n.file, 'not run since its code changed; run `book check --code`');
  }

  const merged = (() => {
    try {
      return mergeStyles(root, config.styles);
    } catch (e) {
      error('style', 'book.config.yaml', (e as Error).message);
      return null;
    }
  })();
  for (const u of merged?.unknown ?? []) warn('unknown-limit', u.file, `style ${u.style} sets \`${u.limit}\`, which no check knows`);

  const { audiences, errors } = loadAudiences(root, config.audiences);
  for (const message of errors) error('audience', 'book.config.yaml', message);
  if (!config.answered.includes('reader') && config.audiences.some((a) => SAMPLE_AUDIENCES.includes(a))) {
    warn('sample-reader', 'book.config.yaml', 'the main reader is a sample of the tool; describe yours with `book interview reader`, or confirm it with `book setup`');
  }
  for (const name of config.audiences) {
    if (findAudience(root, name)?.startsWith(root) === false) warn('audience-outside', 'book.config.yaml', `audiences/${name}.md is not in the book, so the graph does not hold it`);
  }
  const primary = audiences.find((a) => a.priority === 'primary');
  if (primary) {
    const texts = files.map((f) => f.text);
    files.forEach((f, i) => {
      for (const idea of unintroducedIdeas(texts, i, primary)) warn('idea-not-introduced', f.path, `relies on "${idea}", which ${primary.name} do not know and no earlier chapter introduces`);
    });
  }

  for (const w of [...roleWarnings(root, io, config), ...privateWarnings(root)]) warn(w.code, w.file, w.message);
  for (const message of packChanges(root)) warn('pack-changed', 'book.config.yaml', message);

  try {
    loadProfile(io, config.author);
  } catch (e) {
    error('profile', 'book.config.yaml', (e as Error).message);
  }
  if (config.early_access && shopsOf(config).length && !config.shops.includes('leanpub')) {
    // eslint-disable-next-line no-restricted-syntax -- the code of a finding, not a stage
    error('early-access', 'book.config.yaml', '`early_access: true` needs `shops` to include leanpub, because KDP sells complete books only');
  }
  for (const format of ['print', 'epub'] as const) {
    const isbn = config.publication.isbn[format];
    if (isbn && !validIsbn(isbn)) error('isbn', 'book.config.yaml', `publication.isbn.${format}: ${isbn} has a wrong check digit`);
  }

  // @tg: implements:: [[openspec:book-setup#Recorded workflow changes]]
  const last = history(root).filter((e) => e.action === 'workflow').at(-1);
  if (last) {
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    if (!same(sorted(last.workflow), sorted(config.workflow))) error('workflow', 'book.config.yaml', 'the workflow differs from the recorded one; confirm it with `book setup`');
    if ((last.type ?? DEFAULT_TYPE) !== config.type) error('workflow', 'book.config.yaml', `the type ${config.type} differs from the recorded ${last.type ?? DEFAULT_TYPE}; confirm it with \`book setup\``);
    if ((last.publisher ?? DEFAULT_PUBLISHER) !== config.publisher) error('workflow', 'book.config.yaml', `the publisher ${config.publisher} differs from the recorded ${last.publisher ?? DEFAULT_PUBLISHER}; confirm it with \`book setup\``);
    if (!same(last.early_access, config.early_access)) error('workflow', 'book.config.yaml', 'early_access differs from the recorded value; confirm it with `book setup`');
  }

  for (const f of files) {
    if (isPart(f)) continue;
    // @tg: implements:: [[openspec:book-flows#Stages known to the graph]]
    const stages = stagesOf(f, config);
    if (f.stage && !stages.includes(f.stage)) error('unknown-stage', f.path, `the stage ${f.stage} is not one of a ${flowOf(config).type.name} book: ${stages.join(', ')}`);
    const recorded = recordedStage(root, f.path);
    if (recorded === undefined) error('no-history', f.path, `no history; register it with \`book add ${f.id}\``);
    else if (recorded !== f.stage) {
      error('stage-edited', f.path, `the stage says ${f.stage || 'nothing'} and the recorded stage is ${recorded}; only the tool writes stages, so set \`stage: ${recorded}\` again`);
    } else if (recorded === LAST_STAGE && !stillFinal(root, f)) {
      // @tg: implements:: [[openspec:stage-gates#Finished work stays finished]]
      error('final-changed', f.path, `the text changed after it was final; run \`book back ${f.id} --reason "..."\`${flowOf(config).publisher.corrections.includes(bookStage(root)) ? ` or \`book correct ${f.id} --reason "..."\`` : ''}`);
    }
  }
  const stage = bookStage(root);
  if (!bookStages(flowOf(config).publisher).includes(stage)) error('unknown-stage', BOOK_NOTE, `the book stage ${stage} is not one of the publisher ${flowOf(config).publisher.name}: ${bookStages(flowOf(config).publisher).join(', ')}`);
  const recordedBook = recordedStage(root, 'book');
  if (recordedBook && recordedBook !== stage) error('stage-edited', BOOK_NOTE, `the book stage says ${stage} and the recorded stage is ${recordedBook}`);

  // @tg: implements:: [[openspec:book-plan#Book and plan drift apart]]
  const plan = approvedPlan(root);
  for (const d of plan ? differences(root, plan) : []) warn('plan', d.file, d.message);

  for (const p of programList(io, config).missing) warn('program', 'book.config.yaml', `${p.name} is not installed and the current choices need it: ${p.install}`);
  for (const extra of extraChecks) out.push(...extra(root, io, config, files));
  return out;
}

const sorted = (v: unknown): unknown =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v as object).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)]))
    : v;

export const bookStage = (root: string): string => String(parseNote(readIf(root, BOOK_NOTE) ?? '').data.stage ?? FIRST_BOOK_STAGE);

export const exitFor = (findings: Finding[]): number => (findings.some((f) => f.level === 'error') ? EXIT.problem : EXIT.ok);

export function render(findings: Finding[]): string {
  if (!findings.length) return 'ok';
  const rows = findings.map((f) => `${f.level === 'error' ? '✗' : '!'} ${f.file}${f.line ? `:${f.line}` : ''}  ${f.code}: ${f.message}`);
  const errors = findings.filter((f) => f.level === 'error').length;
  return [...rows, '', errors ? `${errors} error(s), ${findings.length - errors} warning(s)` : `ok, with ${findings.length} warning(s)`].join('\n');
}

