// A chapter goes out to a person, comes back with marks, and gets an answer.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { requireConfig, type ReviewKind } from '../config.js';
import { history, record, snapshot } from '../history.js';
import { BookError, EXIT, today, type Io } from '../io.js';
import { cleanText, setFront } from '../markdown.js';
import { read, requireFile, walk, write, type BookFile } from '../project.js';
import { allReviews, findingLine, reviewerNote, writeReview, type Finding, type Review } from '../reviews.js';
import { primaryAudience } from '../gates.js';
import { loadProfile } from '../profiles.js';
import { withLock } from '../lock.js';
import { locate, identity } from '../review/findings.js';
import { chapterText, extras, saveExtras, type Extra } from '../review/store.js';
import { changes } from '../review/apply.js';
import { answerPdf, readMarks, requireEddie, type Mark } from './eddie.js';

export const SENT = '.book/sent';
export type Format = 'pdf' | 'docx';
const ROLES: ReviewKind[] = ['technical', 'beta', 'editorial'];

export interface Sent {
  id: string;
  to: string;
  role: ReviewKind;
  date: string;
  format: Format;
  chapter: string;
  fingerprint: string;
  file: string;
  text: string;
}

const slug = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'reader';

export const sendings = (root: string): Sent[] =>
  walk(root, SENT, '.json')
    .map((f) => JSON.parse(read(root, f)) as Sent)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id, undefined, { numeric: true }));

/** The text as readers see it, without the block attributes of Markua. */
export function readerText(chapter: string): string {
  return `${cleanText(chapter)
    .split('\n')
    .filter((l) => !/^\{[^}]*\}\s*$/.test(l))
    .map((l) => l.replace(/^([ABDEITWXQ])> ?/, '> '))
    .join('\n')
    .trim()}\n`;
}

/** A Word or PDF file of one text, through Pandoc (and Typst for PDF). */
export function renderChapter(root: string, io: Io, text: string, out: string): void {
  const needed = out.endsWith('.pdf') ? ['pandoc', 'typst'] : ['pandoc'];
  const missing = needed.filter((p) => io.programs.version(p) === null);
  if (missing.length) throw new BookError(`${missing.join(' and ')} not installed`, EXIT.failed);
  mkdirSync(dirname(out), { recursive: true });
  const args = ['-f', 'markdown-citations', '-o', out, '--resource-path', `${join(root, 'manuscript')}:${join(root, 'manuscript', 'images')}`];
  // Pandoc's Typst template needs a font named; this one is built into Typst.
  if (out.endsWith('.pdf')) args.push('--pdf-engine=typst', '-V', 'mainfont=Libertinus Serif');
  execFileSync('pandoc', args, { input: text, env: io.env, stdio: ['pipe', 'ignore', 'pipe'] });
}

export interface SendOptions {
  to: string;
  role: string;
  format?: string;
}

// @tg: implements:: [[openspec:external-review#Send a chapter out]]
export function send(root: string, io: Io, refs: string[], o: SendOptions): Sent[] {
  const config = requireConfig(root);
  if (!ROLES.includes(o.role as ReviewKind)) throw new BookError(`--as must be one of ${ROLES.join(', ')}`);
  const format = (o.format ?? config.reviewers.editor_format) as Format;
  if (format !== 'pdf' && format !== 'docx') throw new BookError('--format must be pdf or docx');
  const files = refs.map((r) => requireFile(root, r));
  return withLock(root, io, 'book send', () =>
    files.map((file) => {
      const base = `${file.id}-${slug(o.to)}`;
      let n = 1;
      while (existsSync(join(root, SENT, `${base}-${n}.json`))) n++;
      const out = `dist/send/${base}-${n}.${format}`;
      const text = readerText(file.text);
      renderChapter(root, io, text, join(root, out));
      const sent: Sent = { id: `${base}-${n}`, to: o.to, role: o.role as ReviewKind, date: io.now().toISOString(), format, chapter: file.path, fingerprint: snapshot(root, file.text), file: out, text };
      write(root, `${SENT}/${sent.id}.json`, `${JSON.stringify(sent, null, 2)}\n`);
      record(root, io, { action: 'send', target: file.path, to_person: o.to, role: o.role, format, fingerprint: sent.fingerprint });
      return sent;
    }),
  );
}

interface Weighed {
  finding: Partial<Finding> & { target: string };
  extra: Extra;
}

/** A comment asks and must be answered; a proposed change can be taken or left. */
// @tg: implements:: [[openspec:external-review#Kind and severity of a mark]]
// @tg: implements:: [[openspec:external-review#No mark is lost]]
function weigh(root: string, file: BookFile, mark: Mark, role: string): Weighed {
  let kind = 'query';
  let severity: Finding['severity'] = mark.kind === 'comment' || mark.comment && mark.kind === 'highlight' ? 'major' : 'minor';
  let quote = mark.markedText || mark.anchoredText;
  let change: string | undefined;
  let note = mark.comment;
  if (mark.kind === 'replace' && mark.suggestedText) [kind, change] = ['wording', mark.suggestedText];
  else if (mark.kind === 'strikeout' && mark.markedText) [kind, change, note] = ['wording', '', mark.comment || `Delete “${mark.markedText}”`];
  else if (mark.kind === 'insert' && mark.suggestedText && mark.beforeText) [kind, quote, change] = ['wording', mark.beforeText, `${mark.beforeText} ${mark.suggestedText}`];
  else if (mark.kind === 'insert') kind = 'wording';
  if (kind === 'wording') severity = 'minor';

  const text = chapterText(root, file.path);
  const found = quote ? locate(text, quote, mark.anchoredText) : null;
  const place = !found || mark.bucket === 'unmatched' ? 'unplaced' : mark.bucket === 'review' || (mark.score !== null && mark.score < 1) || found.times > 1 ? 'uncertain' : 'placed';
  const key = `${mark.kind}\0${mark.markedText}\0${mark.beforeText ?? ''}\0${mark.anchoredText}\0${mark.comment}`;
  return {
    finding: { target: file.path, kind, severity, status: 'open', finding: identity(role, kind, key), quote, note },
    extra: { change, seen: mark.anchoredText, number: mark.number, place, mark: identity(role, 'mark', key), eddie: mark.id },
  };
}

export interface Received {
  path: string | null;
  added: number;
  placed: number;
  uncertain: number;
  unplaced: number;
  messages: string[];
}

const count = (list: Weighed[], place: string): number => list.filter((w) => w.extra.place === place).length;

export interface ReceiveOptions {
  by?: string;
  role?: string;
}

/** Turn a marked PDF or Word file into the findings of one finished review. */
// @tg: implements:: [[openspec:external-review#Receive a marked file]]
// @tg: implements:: [[openspec:external-review#Rounds]]
// @tg: implements:: [[openspec:external-review#Review of the text that was sent]]
export async function receive(root: string, io: Io, ref: string, path: string, o: ReceiveOptions = {}): Promise<Received> {
  const file = requireFile(root, ref);
  const source = resolve(io.cwd, path);
  if (!existsSync(source)) throw new BookError(`no file ${path}`, EXIT.failed);
  const sha = createHash('sha1').update(readFileSync(source)).digest('hex');
  const about = allReviews(root).filter((r) => r.reviewed.some((x) => x.target === file.path));
  const none = { placed: 0, uncertain: 0, unplaced: 0, added: 0 };
  const seen = about.find((r) => (r.data.files as string[] | undefined)?.includes(sha));
  // A repeated file changes nothing, so every decision is kept.
  if (seen) return { path: seen.path, ...none, messages: [`this file was received before: ${seen.path}. Nothing added`] };

  const mine = sendings(root).filter((s) => s.chapter === file.path && (!o.by || s.to === o.by) && (!o.role || s.role === o.role));
  const sent = mine.at(-1);
  const by = o.by ?? sent?.to;
  const role = o.role ?? sent?.role;
  if (!by || !role) throw new BookError(`no record of sending ${file.id}; say who marked it with --by <name> --as <role>`, EXIT.failed);
  if (!ROLES.includes(role as ReviewKind)) throw new BookError(`--as must be one of ${ROLES.join(', ')}`);
  requireEddie(io);

  const dir = `.book/eddie/${sent?.id ?? `${file.id}-${slug(by)}-unsent`}-${sha.slice(0, 8)}`;
  const work = join(root, dir);
  try {
    mkdirSync(work, { recursive: true });
    const marked = `marked${extname(source).toLowerCase()}`;
    writeFileSync(join(work, 'chapter.md'), sent?.text ?? readerText(file.text));
    copyFileSync(source, join(work, marked));
    const weighed = readMarks(io, realpathSync(work), 'chapter.md', marked).map((m) => weigh(root, file, m, role));
    const counts = { placed: count(weighed, 'placed'), uncertain: count(weighed, 'uncertain'), unplaced: count(weighed, 'unplaced') };

    // @tg: implements:: [[openspec:external-review#Receive a marked file]]
    if (counts.unplaced > weighed.length / 2) {
      const question = `${counts.unplaced} of ${weighed.length} marks match no text of ${file.id}. Is it a file of this chapter? Store the review anyway?`;
      if (!io.interactive || io.env.BOOK_STAGE) throw new BookError(`${question} Run this at an interactive terminal. Nothing changed`, EXIT.person);
      if (!/^y(es)?$/i.test(await io.ask(`${question} [y/N] `))) throw new BookError('not confirmed; nothing changed', EXIT.problem);
    }

    return withLock(root, io, 'book receive', () => {
      const stored = (id: string) => {
        const to = `reviews/external/${id}-${sha.slice(0, 8)}${extname(source).toLowerCase()}`;
        mkdirSync(dirname(join(root, to)), { recursive: true });
        copyFileSync(source, join(root, to));
        return to;
      };
      const review = sent && about.find((r) => r.data.sent === sent.id);
      let out: Review | { path: string };
      let added = weighed;
      if (review) {
        const have = new Set(Object.values(extras(root, review)).map((e) => e.mark));
        added = weighed.filter((w) => !have.has(w.extra.mark));
        const text = `${read(root, review.path).trimEnd()}\n${added.map((w) => findingLine(w.finding)).join('\n')}\n`;
        write(root, review.path, setFront(text, { files: [...((review.data.files as string[]) ?? []), sha] }));
        out = review;
      } else {
        const audience = role === 'beta' ? (primaryAudience({ root, config: requireConfig(root) }) ?? undefined) : undefined;
        out = {
          path: writeReview(
            root,
            {
              role,
              by: reviewerNote(root, by),
              status: 'open',
              audience,
              // Without a record of sending nobody knows which text was read, so the review is stale.
              chapters: [{ path: file.path, fingerprint: sent?.fingerprint ?? 'v1:unsent' }],
              findings: weighed.map((w) => w.finding),
              data: { files: [sha], work: dir, ...(sent ? { sent: sent.id } : {}) },
            },
            today(io),
          ),
        };
      }
      const all = extras(root, out);
      for (const w of added) all[w.finding.finding!] = w.extra;
      saveExtras(root, out, all);
      const id = out.path.replace(/^reviews\//, '').replace(/\.md$/, '');
      stored(id);
      record(root, io, { action: 'receive', target: file.path, review: id, by, marks: added.length });
      const messages = [`${added.length} finding(s) added: ${count(added, 'placed')} placed, ${count(added, 'uncertain')} uncertain, ${count(added, 'unplaced')} unplaced; see \`book triage ${file.id}\``];
      if (!sent) messages.push(`the tool did not send this text. Say that ${by} read the current one: book confirm ${id} --reason "..."`);
      else if (sent.fingerprint !== snapshot(root, file.text)) messages.push(`the chapter changed since it was sent, so the review is stale until you confirm it: book confirm ${id} --reason "..."`);
      return { path: out.path, added: added.length, placed: count(added, 'placed'), uncertain: count(added, 'uncertain'), unplaced: count(added, 'unplaced'), messages };
    });
  } catch (e) {
    rmSync(work, { recursive: true, force: true });
    throw e;
  }
}

/** Every mark of one person with the decision, the reason and the text before and after. */
// @tg: implements:: [[openspec:external-review#Answer to the editor]]
export function reply(root: string, io: Io, ref: string, to: string, o: { pdf?: boolean } = {}): { path: string; pdf?: string } {
  const file = requireFile(root, ref);
  const name = to.replace(/[/\\:#^[\]|]/g, ' ').trim();
  const reviews = allReviews(root).filter((r) => !r.agent && r.by === name && r.reviewed.some((x) => x.target === file.path));
  if (!reviews.length) throw new BookError(`no review of ${file.id} by ${to}`, 1);
  const applied = changes(root, file.path);
  const out = [`# Answers on ${file.id} for ${to}`, ''];
  const replies: { review: Review; id: string; text: string }[] = [];
  for (const review of reviews) {
    const extra = extras(root, review);
    const list = review.findings.filter((f) => f.target === file.path).map((f) => ({ f, e: extra[f.finding] ?? {} }));
    list.sort((a, b) => (a.e.number ?? 0) - (b.e.number ?? 0));
    for (const [i, { f, e }] of list.entries()) {
      const step = applied.filter((a) => a.finding === f.finding && a.review === review.id).at(-1) ?? applied.filter((a) => a.finding === f.finding).at(-1);
      const decision = f.status === 'done' ? (step?.action === 'apply' ? 'applied' : 'done') : f.status;
      out.push(`## ${e.number ?? i + 1}. ${decision}`, '');
      if (e.seen || f.quote) out.push(`> ${e.seen || f.quote}`, '');
      if (f.note) out.push(`Your note: ${f.note}`, '');
      if (f.response) out.push(`Reason: ${f.response}`, '');
      if (step?.action === 'apply') out.push(`Before: ${String(step.old) || '(nothing)'}`, `After: ${String(step.new) || '(removed)'}`, '');
      if (e.eddie) replies.push({ review, id: e.eddie, text: [decision, f.response, step?.action === 'apply' ? `Now: ${String(step.new) || '(removed)'}` : ''].filter(Boolean).join('. ') });
    }
  }
  const path = `reports/reply-${file.id}-${slug(to)}.md`;
  write(root, path, `${out.join('\n').trimEnd()}\n`);

  if (!o.pdf) return { path };
  const review = [...reviews].reverse().find((r) => String(r.data.work ?? '') && existsSync(join(root, String(r.data.work), 'marked.pdf')));
  if (!review) throw new BookError(`the report is in ${path}. A PDF with answers needs a marked PDF from ${to}`, 1);
  requireEddie(io);
  const work = realpathSync(join(root, String(review.data.work)));
  renderChapter(root, io, readFileSync(join(work, 'chapter.md'), 'utf8'), join(work, 'fresh.pdf'));
  const pdf = `dist/send/${file.id}-${slug(to)}-answers.pdf`;
  mkdirSync(join(root, dirname(pdf)), { recursive: true });
  const author = loadProfile(io, requireConfig(root).author).name;
  answerPdf(io, work, 'chapter.md', 'fresh.pdf', join(realpathSync(root), pdf), replies.filter((r) => r.review.id === review.id), author);
  return { path, pdf };
}

export const lastSent = (root: string, chapter: string, role: string): Sent | undefined => sendings(root).filter((s) => s.chapter === chapter && s.role === role).at(-1);
/** True when a file came back for this sending. */
export const answered = (root: string, s: Sent): boolean => history(root).some((e) => e.action === 'receive' && e.target === s.chapter && e.date >= s.date && basename(String(e.by)) === s.to);
