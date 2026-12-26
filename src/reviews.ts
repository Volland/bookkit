// Review notes: one per reviewer and reading, with findings as `comments_on` edges.
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { edgeLine, EDGE_LINE, noteTypes, parseEdges, parseNote, setFront } from './markdown.js';
import { read, walk, write, type BookFile } from './project.js';
import { BookError } from './io.js';
import { history, matches } from './history.js';

export type Severity = 'blocker' | 'major' | 'minor' | 'nit';
export type FindingStatus = 'open' | 'accepted' | 'deferred' | 'rejected' | 'done';

export interface Finding {
  target: string;
  kind: string;
  severity: Severity;
  status: FindingStatus;
  finding: string;
  quote: string;
  note: string;
  response: string;
  rule: string;
  line: number;
  props: Record<string, unknown>;
}

export interface Review {
  path: string;
  id: string;
  /** technical, beta, editorial, clarity, copy, wording, development or continuity. */
  role: string;
  status: string;
  by: string;
  agent: boolean;
  audience: string;
  model: string;
  run: string;
  data: Record<string, unknown>;
  reviewed: { target: string; fingerprint: string }[];
  findings: Finding[];
}

/** The `stage` value of the ontology for each role. */
export const ONTOLOGY_STAGE: Record<string, string> = {
  technical: 'technical', beta: 'beta', editorial: 'copyedit', copy: 'copyedit',
  development: 'developmental', continuity: 'developmental', clarity: 'line', wording: 'line',
};

const targetPath = (t: string): string => (t.endsWith('.md') ? t : `${t}.md`);

function isAgent(root: string, reviewer: string): boolean {
  const file = `reviews/reviewers/${reviewer}.md`;
  return existsSync(join(root, file)) && noteTypes(parseNote(read(root, file)).data).includes('AgentReviewer');
}

export function parseReview(root: string, path: string): Review | null {
  const text = read(root, path);
  const { data } = parseNote(text);
  if (!noteTypes(data).some((t) => t === 'BookReview' || t === 'Review')) return null;
  const edges = parseEdges(text);
  const by = basename(edges.find((e) => e.name === 'reviewed_by')?.target ?? '');
  const s = (v: unknown, d = ''): string => (v === undefined || v === null ? d : String(v));
  return {
    path,
    id: path.replace(/^reviews\//, '').replace(/\.md$/, ''),
    role: s(data.role, s(data.stage) === 'copyedit' ? 'editorial' : s(data.stage)),
    status: s(data.status, 'open'),
    by,
    agent: by !== '' && isAgent(root, by),
    audience: basename(edges.find((e) => e.name === 'reads_as')?.target ?? ''),
    model: s(data.model),
    run: s(data.run),
    data,
    reviewed: edges.filter((e) => e.name === 'reviews').map((e) => ({ target: targetPath(e.target), fingerprint: s(e.props.fingerprint) })),
    findings: edges
      .filter((e) => e.name === 'comments_on')
      .map((e) => ({
        target: targetPath(e.target),
        kind: s(e.props.kind, 'clarity'),
        severity: s(e.props.severity, 'major') as Severity,
        status: s(e.props.status, 'open') as FindingStatus,
        finding: s(e.props.finding, `line-${e.line}`),
        quote: s(e.props.quote),
        note: s(e.props.note),
        response: s(e.props.response),
        rule: s(e.props.rule),
        line: e.line,
        props: e.props,
      })),
  };
}

export const allReviews = (root: string): Review[] =>
  walk(root, 'reviews', '.md')
    .filter((p) => !p.startsWith('reviews/reviewers/') && !p.startsWith('reviews/external/'))
    .flatMap((p) => parseReview(root, p) ?? []);

export const reviewsOf = (root: string, path: string): Review[] => allReviews(root).filter((r) => r.reviewed.some((x) => x.target === path));

export function requireReview(root: string, ref: string): Review {
  const want = ref.replace(/^reviews\//, '').replace(/\.md$/, '');
  const found = allReviews(root).find((r) => r.id === want);
  if (!found) throw new BookError(`no review \`${ref}\` in reviews/`);
  return found;
}

// @tg: implements:: [[openspec:stage-gates#Settled findings]]
export function unsettled(r: Review, target?: string): { finding: Finding; why: string }[] {
  return r.findings
    .filter((f) => (!target || f.target === target) && (f.severity === 'blocker' || f.severity === 'major'))
    .flatMap((f) => {
      if (f.status === 'done') return [];
      if (f.status === 'rejected') return f.response ? [] : [{ finding: f, why: 'rejected without a reason' }];
      return [{ finding: f, why: f.status }];
    });
}

export const describeFinding = (f: Finding): string => `${f.severity} ${f.kind}: ${f.quote ? `"${f.quote.slice(0, 60)}"` : f.note.slice(0, 60) || f.finding}`;

/** Whether applied changes alone explain the difference; set by the editorial release. */
export type Bridge = (root: string, target: string, text: string, fingerprint: string) => boolean;
const bridges: Bridge[] = [];
export const addBridge = (b: Bridge): void => void bridges.push(b);

/** A review counts for the text it read, or for text the author confirmed it still holds for. */
// @tg: implements:: [[openspec:stage-gates#Reviews belong to a version]]
export function isCurrent(root: string, r: Review, f: BookFile): boolean {
  const read_ = r.reviewed.find((x) => x.target === f.path);
  if (!read_) return false;
  const text = read(root, f.path);
  const accepted = [
    read_.fingerprint,
    ...history(root)
      .filter((e) => e.action === 'confirm' && e.review === r.id && e.target === f.path)
      .map((e) => e.fingerprint ?? ''),
  ];
  return accepted.some((fp) => matches(root, text, fp) || bridges.some((b) => b(root, f.path, text, fp)));
}

export function reviewerNote(root: string, name: string, type: 'Reviewer' | 'AgentReviewer' = 'Reviewer', extra = ''): string {
  const safe = name.replace(/[/\\:#^[\]|]/g, ' ').trim();
  const file = `reviews/reviewers/${safe}.md`;
  if (!existsSync(join(root, file))) write(root, file, `---\ntype: ${type}\n${extra}---\n# ${safe}\n`);
  return safe;
}

export interface NewReview {
  role: string;
  by: string;
  status: 'in-progress' | 'open';
  chapters: { path: string; fingerprint: string }[];
  audience?: string;
  model?: string;
  run?: string;
  findings?: (Partial<Finding> & { target: string })[];
  data?: Record<string, unknown>;
}

export function findingLine(f: Partial<Finding> & { target: string }): string {
  const { kind, severity, status, finding, rule, quote, note, response } = f;
  return edgeLine('comments_on', f.target.replace(/\.md$/, ''), { ...f.props, kind, severity, status: status ?? 'open', finding, rule, quote, note, response });
}

export function writeReview(root: string, r: NewReview, today: string): string {
  const first = basename(r.chapters.length === 1 ? r.chapters[0]!.path : 'book', '.md');
  const slug = r.by.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  let n = 1;
  while (existsSync(join(root, `reviews/${first}-${r.role}-${slug}-${n}.md`))) n++;
  const path = `reviews/${first}-${r.role}-${slug}-${n}.md`;
  const front = setFront('', {
    type: 'BookReview',
    stage: ONTOLOGY_STAGE[r.role] ?? 'technical',
    role: r.role,
    status: r.status,
    received: today,
    ...(r.model ? { model: r.model } : {}),
    ...(r.run ? { run: r.run } : {}),
    ...r.data,
  });
  const body = [
    `# ${r.role} review of ${first} by ${r.by}`,
    '',
    ...r.chapters.map((c) => edgeLine('reviews', c.path.replace(/\.md$/, ''), { fingerprint: c.fingerprint })),
    `reviewed_by:: [[reviews/reviewers/${r.by}]]`,
    ...(r.audience ? [`reads_as:: [[audiences/${r.audience}]]`] : []),
    '',
    '## Findings',
    '',
    ...(r.findings?.length
      ? r.findings.map(findingLine)
      : r.status === 'in-progress'
        ? ['%% One line per finding, for example:', `%% ${findingLine({ target: r.chapters[0]!.path, kind: 'clarity', severity: 'major', quote: 'the exact words', note: 'what is wrong' })}`]
        : []),
    '',
  ];
  write(root, path, front + body.join('\n'));
  return path;
}

/** Change one finding line in place. */
export function updateFinding(root: string, r: Review, id: string, changes: Record<string, unknown>): void {
  const f = r.findings.find((x) => x.finding === id);
  if (!f) throw new BookError(`no finding \`${id}\` in ${r.path}`);
  const rows = read(root, r.path).split('\n');
  const row = rows[f.line - 1]!;
  if (!EDGE_LINE.test(row)) throw new BookError(`${r.path}:${f.line} is not a finding line`);
  rows[f.line - 1] = edgeLine('comments_on', f.target.replace(/\.md$/, ''), { ...f.props, ...changes });
  write(root, r.path, rows.join('\n'));
}

export function updateStatus(root: string, r: Review, status: string): void {
  write(root, r.path, setFront(read(root, r.path), { status }));
}
