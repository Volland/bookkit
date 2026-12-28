// `book interview`: an agent asks the author one question at a time. The answers are a note in the
// author's words; at the end they become the promise, an audience or a style guide.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { requireAgent, runStage, type Input } from './agents/runner.js';
import { editConfig, requireConfig } from './config.js';
import { record } from './history.js';
import { BookError, EXIT, type Io } from './io.js';
import { lessonsInput } from './lessons.js';
import { withLock } from './lock.js';
import { parseNote, setFront } from './markdown.js';
import { nested, sectionsOf } from './outlines.js';
import { chapterList, PLAN } from './plan.js';
import { material } from './planning.js';
import { loadAudiences, markMainReader, styleInput } from './profiles.js';
import { bookFiles, readIf, write } from './project.js';
import { proposalOf, takeProposal } from './publish/files.js';
import { newBudget, type Budget } from './spend.js';

export const TOPICS = ['book', 'reader', 'style'] as const;
export type Topic = (typeof TOPICS)[number];

const TITLES: Record<Topic, string> = { book: 'the book', reader: 'the reader', style: 'the style' };
export const interviewPath = (topic: Topic): string => `notes/interviews/${topic}.md`;
/** An interview ends here at the latest; `--again` goes on. */
const MOST = 15;
const SKIPPED = '(skipped)';

const text = { type: 'string' };
const strings = { type: 'array', items: text };
const object = (properties: Record<string, object>) => ({ type: 'object', required: Object.keys(properties), properties });

const QUESTION = object({ done: { type: 'boolean' }, question: text, why: text, suggestion: text });
const RESULTS: Record<Topic, { schema: object; task: string }> = {
  book: {
    schema: object({ promise: text, open: strings }),
    task: 'Write the promise of the book from the interview: one sentence that says what the reader can do after it.',
  },
  reader: {
    schema: object({ name: text, level: { enum: ['beginner', 'intermediate', 'advanced'] }, goal: text, knows: text, lacks: text, does: text, wants: text, not_for: text, open: strings }),
    task: 'Describe the reader from the interview. `name` is what to call these readers, in one to three words. `goal` is one sentence. `lacks` is what they do not know yet. Leave a field empty when no answer covers it.',
  },
  style: {
    schema: object({ rules: strings, banned: strings, open: strings }),
    task: 'Write the style guide of the author from the interview. Each rule is one instruction a writer can follow and an editor can check, with a short example where the author gave one. `banned` holds only single words or phrases the author never wants to see.',
  },
};

interface Asked {
  question: string;
  /** Empty while the question waits. */
  answer: string;
}

interface Interview {
  data: Record<string, unknown>;
  asked: Asked[];
}

const line = (s: unknown): string => String(s ?? '').replace(/\[\[|\]\]/g, '').replace(/\s+/g, ' ').trim();

function load(root: string, topic: Topic): Interview | null {
  const note = readIf(root, interviewPath(topic));
  if (note === null) return null;
  return { data: parseNote(note).data, asked: sectionsOf(note).map((s) => ({ question: s.heading.replace(/^\d+\.\s+/, ''), answer: note.slice(s.body, s.end).trim() })) };
}

/** The note names the book, so that the plan and the proposal read it; a style is nothing they need. */
function save(root: string, topic: Topic, i: Interview): void {
  const about = topic === 'style' ? 'How the author wants to write, in the words of the author.' : 'What the author said about [[manuscript/book]], in the words of the author.';
  write(root, interviewPath(topic), `${setFront('', i.data)}# Interview about ${TITLES[topic]}\n\n${about}\n${i.asked.map((a, n) => `\n## ${n + 1}. ${a.question}\n${a.answer ? `\n${a.answer}\n` : ''}`).join('')}`);
}

/** The front matter without what belongs to an earlier moment of the interview. */
const without = (data: Record<string, unknown>, ...keys: string[]) => Object.fromEntries(Object.entries(data).filter(([k]) => !keys.includes(k)));

const waiting = (i: Interview): Asked | undefined => i.asked.find((a) => !a.answer);
const answered = (i: Interview): number => i.asked.filter((a) => a.answer && a.answer !== SKIPPED).length;

function sampleOf(root: string, path: unknown): Input[] {
  if (typeof path !== 'string') return [];
  const file = resolve(root, path);
  if (!existsSync(file)) throw new BookError(`the sample ${path} is gone; name another with --from`, EXIT.problem);
  return [{ name: 'sample.md', text: readFileSync(file, 'utf8') }];
}

// @tg: implements:: [[openspec:author-interview#Nothing is asked twice]]
function inputsOf(root: string, topic: Topic, i: Interview): Input[] {
  const config = requireConfig(root);
  const plan = readIf(root, PLAN);
  const notes = TOPICS.map(interviewPath);
  return [
    ...TOPICS.flatMap((t) => (readIf(root, interviewPath(t)) ? [{ name: `interview-${t}.md`, text: readIf(root, interviewPath(t))! }] : [])),
    { name: 'promise.md', text: `Book: ${config.title}. ${config.promise || 'No promise yet.'}` },
    ...loadAudiences(root, config.audiences).audiences.map((a) => ({ name: `audience-${a.name}.md`, text: a.text })),
    ...(topic === 'style' ? [styleInput(root, config.styles), ...sampleOf(root, i.data.sample)] : []),
    ...(plan ? [{ name: 'plan.md', text: plan }] : bookFiles(root).some((f) => f.exists) ? [{ name: 'chapters.md', text: chapterList(root) }] : []),
    ...(topic === 'style' ? [] : material(root).filter((m) => !notes.includes(m.name))),
    ...lessonsInput(root, null, config.audiences[0] ?? null, 'interview'),
  ];
}

const run = <T>(root: string, io: Io, topic: Topic, i: Interview, budget: Budget, task: string, schema: object) =>
  runStage<T>(root, io, requireConfig(root), budget, { role: 'interview', task, inputs: inputsOf(root, topic, i), schema, chapters: [] });

export interface Question {
  number: number;
  question: string;
  why: string;
  suggestion: string;
}

export interface AskOptions {
  /** A text by the author, for the style. */
  from?: string;
  /** Go on with a finished interview. */
  again?: boolean;
  budget?: Budget;
}

/** The question that waits for an answer, or a new one; null when nothing is left to ask. */
// @tg: implements:: [[openspec:author-interview#One question at a time]]
export function nextQuestion(root: string, io: Io, topic: Topic, o: AskOptions = {}): Question | null {
  if (o.from !== undefined && topic !== 'style') throw new BookError('--from gives a sample of your writing to the style interview: book interview style --from <file>');
  const i = load(root, topic) ?? { data: { topic, status: 'open' }, asked: [] };
  if (o.from !== undefined) {
    if (!existsSync(resolve(root, o.from))) throw new BookError(`no file ${o.from}`);
    i.data.sample = o.from;
  }
  const open = waiting(i);
  if (open) {
    if (o.from !== undefined) withLock(root, io, 'book interview', () => save(root, topic, i));
    return { number: i.asked.indexOf(open) + 1, question: open.question, why: line(i.data.why), suggestion: line(i.data.suggestion) };
  }
  if (i.data.status !== 'open' && !o.again) return null;
  const limit = o.again ? i.asked.length + MOST : Number(i.data.most ?? MOST);
  const ran = i.asked.length >= limit ? null : run<{ done?: boolean; question?: string; why?: string; suggestion?: string }>(root, io, topic, i, o.budget ?? newBudget(), `Ask the next question about ${TITLES[topic]}. The interview so far is in interview-${topic}.md; when that file is missing, this is the first question.`, QUESTION).data;
  const question = line(ran?.question);
  return withLock(root, io, 'book interview', () => {
    const done = !ran || ran.done === true || !question;
    // Loaded again: the author may have edited the note while the agent was at work.
    const now = load(root, topic) ?? i;
    now.data = { ...without(now.data, 'why', 'suggestion'), ...(i.data.sample === undefined ? {} : { sample: i.data.sample }), status: done ? 'asked' : 'open', ...(o.again ? { most: limit } : {}), ...(done ? {} : { why: line(ran.why), ...(line(ran.suggestion) ? { suggestion: line(ran.suggestion) } : {}) }) };
    if (!done) now.asked.push({ question, answer: '' });
    save(root, topic, now);
    return done ? null : { number: now.asked.length, question, why: line(ran.why), suggestion: line(ran.suggestion) };
  });
}

/** Keep the author's words for the waiting question; null skips it. */
// @tg: implements:: [[openspec:author-interview#Answers are the author's words]]
export function answerQuestion(root: string, io: Io, topic: Topic, answer: string | null): void {
  withLock(root, io, 'book interview', () => {
    const i = load(root, topic);
    const open = i && waiting(i);
    if (!i || !open) throw new BookError(`no question about ${TITLES[topic]} waits for an answer; \`book interview ${topic}\` asks one`, EXIT.problem);
    const words = answer === null ? SKIPPED : nested(answer);
    if (!words) throw new BookError('the answer is empty; use --skip to leave the question open', EXIT.problem);
    open.answer = words;
    i.data = without(i.data, 'why', 'suggestion');
    save(root, topic, i);
  });
}

export interface Result {
  /** The file that was written, or null when the result is the promise. */
  path: string | null;
  text: string;
  open: string[];
}

const slug = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');

interface Reader { name?: string; level?: string; goal?: string; knows?: string; lacks?: string; does?: string; wants?: string; not_for?: string }

function readerNote(a: Reader): { path: string; text: string } {
  const name = line(a.name);
  if (!slug(name)) throw new BookError('the interview run gave the reader no name; nothing was written', EXIT.failed);
  const said = ([['Knows', a.knows], ['Does not know', a.lacks], ['Does', a.does], ['Wants', a.wants], ['Not for', a.not_for]] as const).filter(([, v]) => line(v)).map(([k, v]) => `**${k}:** ${line(v)}`);
  if (!said.length) throw new BookError('the interview run said nothing about the reader; nothing was written', EXIT.failed);
  const front = setFront('', { type: 'Audience', level: ['beginner', 'intermediate', 'advanced'].includes(a.level ?? '') ? a.level : 'intermediate', priority: 'secondary', ...(line(a.goal) ? { goal: line(a.goal) } : {}) });
  return { path: `audiences/${slug(name)}.md`, text: `${front}# ${name[0]!.toUpperCase()}${name.slice(1)}\n\n${said.join('\n\n')}\n` };
}

const STYLE = 'styles/my-voice.md';

function styleNote(a: { rules?: string[]; banned?: string[] }): { path: string; text: string } {
  const rules = (a.rules ?? []).map(line).filter(Boolean);
  if (!rules.length) throw new BookError('the interview run returned no rule; nothing was written', EXIT.failed);
  const banned = [...new Set((a.banned ?? []).map(line).filter(Boolean))];
  return { path: STYLE, text: `${setFront('', { type: 'StyleGuide', ...(banned.length ? { banned } : {}) })}# My voice\n\n${rules.map((r) => `- ${r}`).join('\n')}\n` };
}

/** Turn the answers into the promise, an audience or a style guide. The config stays as it is. */
// @tg: implements:: [[openspec:author-interview#Result of an interview]]
export function finishInterview(root: string, io: Io, topic: Topic, budget: Budget = newBudget()): Result {
  const i = load(root, topic);
  if (!i || !answered(i)) throw new BookError(`there is no answer about ${TITLES[topic]} yet; \`book interview ${topic}\` asks`, EXIT.problem);
  const { schema, task } = RESULTS[topic];
  const ran = run<Reader & { promise?: string; rules?: string[]; banned?: string[]; open?: string[] }>(root, io, topic, i, budget, `${task} The interview is in interview-${topic}.md. Put into \`open\` what the author still has to decide or find out.`, schema);
  const open = (ran.data.open ?? []).map(line).filter(Boolean);
  const promise = line(ran.data.promise);
  if (topic === 'book' && !promise) throw new BookError('the interview run returned no promise; nothing was written', EXIT.failed);
  const made = topic === 'reader' ? readerNote(ran.data) : topic === 'style' ? styleNote(ran.data) : null;

  return withLock(root, io, 'book interview --finish', () => {
    let path: string | null = null;
    if (made) {
      const now = readIf(root, made.path);
      path = now === null || now === made.text ? made.path : proposalOf(made.path);
      write(root, path, made.text);
    }
    const now = load(root, topic) ?? i;
    if (JSON.stringify(now.asked) !== JSON.stringify(i.asked)) open.push(`the interview changed while the result was written; \`book interview ${topic} --finish\` writes it again from your new words`);
    now.data = { ...without(now.data, 'why', 'suggestion', 'promise', 'result'), status: 'done', ...(made ? { result: made.path } : { promise }) };
    // A question nobody answered is not left waiting in a finished interview.
    now.asked = now.asked.map((a) => (a.answer ? a : { ...a, answer: SKIPPED }));
    save(root, topic, now);
    record(root, io, { action: 'interview', target: path ?? interviewPath(topic), run: ran.record.id });
    return { path, text: made?.text ?? promise, open };
  });
}

/** Use the result in the book. Returns what changed, for the author. */
// @tg: implements:: [[openspec:author-interview#The author takes the result]]
export function takeResult(root: string, io: Io, topic: Topic): string {
  return withLock(root, io, 'book interview --take', () => {
    const data = load(root, topic)?.data ?? {};
    const config = requireConfig(root);
    if (data.status !== 'done') throw new BookError(`the interview about ${TITLES[topic]} is not finished; run \`book interview ${topic} --finish\``, EXIT.problem);
    if (topic === 'book') {
      editConfig(root, [['promise', String(data.promise)]]);
      return `the promise of the book is now: ${String(data.promise)}`;
    }
    const path = String(data.result);
    if (readIf(root, proposalOf(path)) !== null) takeProposal(root, path, `book interview ${topic} --finish`);
    if (readIf(root, path) === null) throw new BookError(`${path} is gone; run \`book interview ${topic} --finish\` again`, EXIT.problem);
    const name = path.replace(/^.*\//, '').replace(/\.md$/, '');
    if (topic === 'style') {
      editConfig(root, [['styles', [...config.styles.filter((s) => s !== name), name]]]);
      return `${path} is in force, after ${config.styles.filter((s) => s !== name).join(', ') || 'no other style'}`;
    }
    // Like the setup, the new main reader takes the place of the old one; other readers stay.
    const audiences = [name, ...config.audiences.slice(1).filter((a) => a !== name)];
    editConfig(root, [['audiences', audiences]]);
    markMainReader(root, audiences);
    return `${path} is the main reader of the book`;
  });
}

const HELP = 'Enter skips a question, = takes the suggestion, /done writes the result, /stop keeps everything for later.';

export const questionLines = (q: Question): string[] => [`${q.number}. ${q.question}`, ...(q.why ? [`   Why: ${q.why}`] : []), ...(q.suggestion ? [`   Suggestion: ${q.suggestion}`] : [])];

export const resultLines = (topic: Topic, r: Result): string[] => [
  ...(r.path ? [`written to ${r.path}:`, '', r.text.trimEnd(), ''] : [`promise: ${r.text}`]),
  ...r.open.map((o) => `still open: ${o}`),
  `\`book interview ${topic} --take\` ${topic === 'book' ? 'puts it into book.config.yaml' : 'puts it to use; edit it first if you like'}`,
];

/** The whole interview at a terminal. False when the author stopped it. */
// @tg: implements:: [[openspec:author-interview#Interview at a terminal]]
export async function holdInterview(root: string, io: Io, topic: Topic, o: AskOptions = {}): Promise<boolean> {
  const budget = newBudget();
  io.out(`Interview about ${TITLES[topic]}. ${HELP}`);
  for (let q = nextQuestion(root, io, topic, { ...o, budget }); q; q = nextQuestion(root, io, topic, { budget })) {
    io.out('');
    for (const l of questionLines(q)) io.out(l);
    let said = (await io.ask('> ')).trim();
    while (said === '=' && !q.suggestion) said = (await io.ask('There is no suggestion here, because only you can know. > ')).trim();
    if (said === '/stop') {
      io.out(`kept in ${interviewPath(topic)}; \`book interview ${topic}\` goes on`);
      return false;
    }
    if (said === '/done') break;
    answerQuestion(root, io, topic, said === '' ? null : said === '=' ? q.suggestion : said);
  }
  io.out('');
  for (const l of resultLines(topic, finishInterview(root, io, topic, budget)).slice(0, -1)) io.out(l);
  if (/^y(es)?$/i.test(await io.ask('Use it in this book? [y/N] '))) io.out(takeResult(root, io, topic));
  else io.out(`not in use; \`book interview ${topic} --take\` does it later`);
  return true;
}

/** Offered once a book is made at a terminal. The book stands, whatever becomes of the interview. */
// @tg: implements:: [[openspec:author-interview#Offer in a new book]]
export async function offerInterview(root: string, io: Io): Promise<void> {
  try {
    requireAgent(io, requireConfig(root), 'interview');
  } catch {
    return;
  }
  const now = await io.ask('Be interviewed about the book and its reader now? An agent asks one question at a time. [yes, no] (no): ');
  if (!/^y(es)?$/i.test(now.trim())) return void io.out('`book interview book` does it later.');
  try {
    if (await holdInterview(root, io, 'book')) await holdInterview(root, io, 'reader');
  } catch (e) {
    if (!(e instanceof BookError)) throw e;
    io.out(`the interview ended: ${e.message}`);
  }
}
