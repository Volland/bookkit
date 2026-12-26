// `book status` and `book trace`: where the book stands and what is behind a chapter.
import { requireConfig } from './config.js';
import type { Io } from './io.js';
import { parseNote } from './markdown.js';
import { flowOf, shopsOf } from './flows/index.js';
import { formatOf } from './formats/index.js';
import { BOOK_NOTE, bookFiles, isPart, read, requireFile } from './project.js';
import { reviewsOf, unsettled } from './reviews.js';
import { queries } from './book.js';
import { cypher } from './tg.js';
import { bookStage } from './check.js';
import { shopStates } from './release.js';
import { pendingOverrides } from './stages.js';
import { dueGroups } from './setup/questions.js';
import { overrides } from './build/index.js';

export type StatusLines = (root: string, io: Io) => string[];
export const statusSections: StatusLines[] = [];

const table = (rows: string[][]): string[] => {
  const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
  return rows.map((r) => r.map((c, i) => c.padEnd(widths[i]!)).join('  ').trimEnd());
};

// @tg: implements:: [[openspec:book-project#Book status]]
export function status(root: string, io: Io): string[] {
  const config = requireConfig(root);
  const book = parseNote(read(root, BOOK_NOTE)).data;
  const gate = (data: Record<string, unknown>) => (data.gate ? `${String(data.gate)}` : '-');
  const out = [`${config.title}: ${bookStage(root)} (last gate ${gate(book)})`, ''];
  const rows = [['file', 'stage', 'words', 'target', 'gate', 'open', 'overrides']];
  for (const f of bookFiles(root)) {
    if (!f.exists) {
      rows.push([f.id, 'missing', '-', '-', '-', '-', '-']);
      continue;
    }
    const open = reviewsOf(root, f.path).reduce((n, r) => n + unsettled(r, f.path).length, 0);
    const list = Array.isArray(f.data.overrides) ? f.data.overrides.length : 0;
    const target = isPart(f) ? '-' : String(f.data.target_words ?? (f.role === 'chapter' ? config.gates.min_words : '-'));
    rows.push([f.id, f.stage || (isPart(f) ? 'part' : '-'), String(formatOf(config).words(f.text)), target, gate(f.data), open ? String(open) : '-', list ? String(list) : '-']);
  }
  out.push(...table(rows));

  const pending = pendingOverrides(root);
  if (pending.length) out.push('', `Overrides to confirm before ${flowOf(config).publisher.overridesBefore}:`, ...pending.map((e) => `  ${e.id} ${e.target} to ${String(e.stage)}: ${String(e.reason)}`));

  const shops = shopStates(root, shopsOf(config));
  if (shops.length) out.push('', 'Shops:');
  for (const s of shops) {
    out.push(
      s.release
        ? `  ${s.shop}: released ${s.release.date.slice(0, 10)}, edition ${s.release.edition}; ${s.changed ? 'the text changed since' : 'no change since'}`
        : `  ${s.shop}: not released`,
    );
  }

  const layout = flowOf(config).publisher.commands.includes('layout') ? overrides(root) : [];
  if (layout.length) out.push('', 'Layout overrides:', ...layout.map((f) => `  ${f}`));

  // @tg: implements:: [[openspec:book-setup#Reminder of open questions]]
  for (const g of dueGroups(root, config)) {
    out.push('', `Open questions, ${g.name}: ${g.summary}. Answer with \`book setup ${g.name}\`.`);
  }
  for (const section of statusSections) out.push(...section(root, io));

  for (const q of queries(root)) {
    out.push('', `${q.title}:`);
    try {
      const found = cypher(root, q.cypher);
      out.push(...(found.length ? found.map((r) => `  ${Object.values(r).map((v) => (v === null ? '' : String(v))).join(' | ')}`) : ['  none']));
    } catch (e) {
      out.push(`  query failed: ${(e as Error).message.split('\n')[0]}`);
    }
  }
  return out;
}

const quote = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** The notes, sources, claims, examples, listings, figures and lessons behind a chapter. */
// @tg: implements:: [[openspec:book-graph#From thought to chapter]]
export function trace(root: string, ref: string): string[] {
  const file = requireFile(root, ref);
  const at = quote(file.path);
  const names = (query: string): string[] => [...new Set(cypher(root, query).map((r) => String(r.p).replace(/\.md$/, '')))].sort();
  const appears = (label: string) => names(`MATCH (x:${label})-[:appears_in]->(c) WHERE c.path = ${at} RETURN x.path AS p`);
  const out = [`Behind ${file.id}: ${file.title}`];
  const section = (title: string, items: string[]) => {
    if (items.length) out.push('', `${title}:`, ...items.map((i) => `  ${i}`));
  };
  const claims = appears('Claim');
  const supported = new Set(names(`MATCH (x:Claim)-[:appears_in]->(c), (x)-[:supported_by]->(y) WHERE c.path = ${at} RETURN x.path AS p`));
  section('Claims', claims.map((c) => (supported.has(c) ? c : `${c}  (unsupported: no source)`)));
  section(
    'Notes',
    [...new Set([
      ...names(`MATCH (n)-[:grows_into]->(c) WHERE c.path = ${at} RETURN n.path AS p`),
      ...names(`MATCH (n)-[:grows_into]->(x)-[:appears_in]->(c) WHERE c.path = ${at} RETURN n.path AS p`),
      ...names(`MATCH (n:ResearchNote)-[:informs]->(c) WHERE c.path = ${at} RETURN n.path AS p`),
    ])],
  );
  section(
    'Sources',
    [...new Set([
      ...names(`MATCH (c)-[:cites]->(s) WHERE c.path = ${at} RETURN s.path AS p`),
      ...names(`MATCH (x)-[:appears_in]->(c), (x)-[:supported_by]->(s:Source) WHERE c.path = ${at} RETURN s.path AS p`),
    ])],
  );
  section('Examples', appears('Example'));
  section('Listings', appears('Listing'));
  section('Figures', appears('Figure'));
  section('Lessons', names(`MATCH (l:Lesson)-[:applies_to]->(c) WHERE c.path = ${at} RETURN l.path AS p`));
  return out;
}
