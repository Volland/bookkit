// The author's decisions on findings, from agents and people alike.
import { BookError, EXIT, type Io } from '../io.js';
import { requireFile } from '../project.js';
import { record } from '../history.js';
import { withLock } from '../lock.js';
import { proposeLessons, styleSuggestions } from '../lessons.js';
import { describeFinding } from '../reviews.js';
import { groupByPlace, KINDS, locate, SEVERITIES } from './findings.js';
import { chapterFindings, chapterText, decide, findItem, setExtra, type Item } from './store.js';

export interface Decisions {
  accept?: string[];
  reject?: string[];
  defer?: string[];
  done?: string[];
  reason?: string;
  severity?: string[];
  kind?: string[];
  place?: string[];
  list?: boolean;
}

const who = (i: Item): string => `${i.review.by}${i.review.agent ? ' (agent)' : ''}, ${i.review.role}`;

export function openFindings(root: string, path: string): Item[] {
  return chapterFindings(root, path).filter((i) => i.finding.status !== 'done' && i.finding.status !== 'rejected');
}

function show(i: Item): string[] {
  const f = i.finding;
  const place = i.extra.place && i.extra.place !== 'placed' ? `  [${i.extra.place}]` : '';
  const was = i.extra.wasSeverity && i.extra.wasSeverity !== f.severity ? ` (was ${i.extra.wasSeverity})` : '';
  return [
    `  ${f.finding}  ${f.severity}${was} ${f.kind}, ${f.status}${place}  by ${who(i)}`,
    ...(f.quote ? [`    "${f.quote}"`] : []),
    ...(i.extra.seen && i.extra.place !== 'placed' && i.extra.seen !== f.quote ? [`    they saw: "${i.extra.seen}"`] : []),
    ...(f.note ? [`    ${f.note}`] : []),
    ...(i.extra.change !== undefined ? [`    proposes: "${i.extra.change}"`] : []),
    ...(f.response ? [`    your answer: ${f.response}`] : []),
  ];
}

export function listFindings(root: string, ref: string): string[] {
  const file = requireFile(root, ref);
  const open = openFindings(root, file.path);
  if (!open.length) return [`${file.id}: no open finding`];
  const groups = groupByPlace(open);
  return [`${file.id}: ${open.length} unsettled finding(s)`, ...groups.flatMap((g) => ['', ...(g.length > 1 ? [`Same place, ${g.length} findings:`] : []), ...g.flatMap(show)])];
}

function change(root: string, io: Io, path: string, item: Item, status: string, reason?: string): void {
  const f = item.finding;
  if (status === 'rejected' && (f.severity === 'blocker' || f.severity === 'major') && !reason?.trim()) {
    throw new BookError(`rejecting a ${f.severity} finding needs --reason`, EXIT.problem);
  }
  decide(root, path, item, { status, ...(reason ? { response: reason } : {}) });
  record(root, io, { action: 'triage', target: path, finding: f.finding, decision: status, reason });
}

const pair = (s: string): [string, string] => {
  const at = s.indexOf('=');
  if (at < 0) throw new BookError(`\`${s}\` must be <finding>=<value>`);
  return [s.slice(0, at), s.slice(at + 1)];
};

function regrade(root: string, path: string, item: Item, what: 'kind' | 'severity', value: string): void {
  const allowed: readonly string[] = what === 'kind' ? KINDS : SEVERITIES;
  if (!allowed.includes(value)) throw new BookError(`${what} must be one of ${allowed.join(', ')}`);
  const was = what === 'kind' ? 'wasKind' : 'wasSeverity';
  setExtra(root, item.review, item.finding.finding, { [was]: item.extra[was] ?? item.finding[what] });
  decide(root, path, item, { [what]: value });
}

function place(root: string, path: string, item: Item, quote: string): void {
  if (!locate(chapterText(root, path), quote)) throw new BookError('that text is not in the chapter', EXIT.problem);
  // A proposed change follows its words into the longer quote that places them.
  const old = item.finding.quote;
  const { change } = item.extra;
  const moved = change !== undefined && old && quote !== old && quote.includes(old) ? quote.replace(old, change) : change;
  setExtra(root, item.review, item.finding.finding, { place: 'placed', seen: undefined, ...(moved === undefined ? {} : { change: moved }) });
  decide(root, path, item, { quote });
}

const afterwards = (root: string): string[] => {
  const made = proposeLessons(root);
  return [...made.map((p) => `proposed a lesson: ${p} (book lesson adopt ${p.replace(/^.*\//, '').replace(/\.md$/, '')})`), ...styleSuggestions(root)];
};

// @tg: implements:: [[openspec:editorial-review#Triage]]
export async function triage(root: string, io: Io, ref: string, d: Decisions): Promise<string[]> {
  const file = requireFile(root, ref);
  if (d.list) return listFindings(root, ref);
  if (!io.interactive || io.env.BOOK_STAGE) {
    throw new BookError(`triage is the author's decision; run \`book triage ${file.id}\` at an interactive terminal`, EXIT.person);
  }
  const given = [d.accept, d.reject, d.defer, d.done, d.severity, d.kind, d.place].some((x) => x?.length);
  const must = (id: string): Item => {
    const item = findItem(root, file.path, id);
    if (!item) throw new BookError(`no finding \`${id}\` on ${file.id}`, EXIT.problem);
    return item;
  };

  if (given) {
    return withLock(root, io, 'book triage', () => {
      const out: string[] = [];
      for (const [id, value] of (d.severity ?? []).map(pair)) regrade(root, file.path, must(id), 'severity', value);
      for (const [id, value] of (d.kind ?? []).map(pair)) regrade(root, file.path, must(id), 'kind', value);
      for (const [id, value] of (d.place ?? []).map(pair)) place(root, file.path, must(id), value);
      for (const [ids, status] of [[d.accept, 'accepted'], [d.reject, 'rejected'], [d.defer, 'deferred'], [d.done, 'done']] as const) {
        for (const id of ids ?? []) {
          change(root, io, file.path, must(id), status, d.reason);
          out.push(`${id}: ${status}`);
        }
      }
      return [...out, ...afterwards(root)];
    });
  }

  const open = groupByPlace(openFindings(root, file.path)).flat();
  if (!open.length) return [`${file.id}: no open finding`];
  for (const [n, first] of open.entries()) {
    const item = findItem(root, file.path, first.finding.finding) ?? first;
    io.out('');
    io.out(`${n + 1} of ${open.length}`);
    for (const line of show(item)) io.out(line);
    for (;;) {
      const answer = (await io.ask('[a]ccept, [r]eject, [d]efer, done [x], [m]inor, [s]kip, [q]uit: ')).trim().toLowerCase();
      if (answer === 'q') return ['stopped', ...afterwards(root)];
      if (answer === 's' || answer === '') break;
      try {
        if (answer === 'm') {
          withLock(root, io, 'book triage', () => regrade(root, file.path, findItem(root, file.path, item.finding.finding)!, 'severity', 'minor'));
          io.out(`lowered: ${describeFinding(findItem(root, file.path, item.finding.finding)!.finding)}`);
          continue;
        }
        const status = ({ a: 'accepted', r: 'rejected', d: 'deferred', x: 'done' } as Record<string, string>)[answer];
        if (!status) continue;
        const reason = status === 'rejected' ? (await io.ask('Why (the reviewer reads this): ')).trim() : undefined;
        withLock(root, io, 'book triage', () => change(root, io, file.path, findItem(root, file.path, item.finding.finding)!, status, reason));
        break;
      } catch (e) {
        io.out((e as Error).message);
      }
    }
  }
  return ['done', ...afterwards(root)];
}
