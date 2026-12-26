// The Leanpub kit: facts filled in by code, selling texts from an agent or the author, and the
// checks that keep both honest.
import { readFileSync } from 'node:fs';
import { parseNote } from '../markdown.js';
import { LAST_STAGE } from '../flows/index.js';
import { formatIn } from '../formats/index.js';
import { runStage, requireAgent } from '../agents/runner.js';
import { requireConfig, type Config } from '../config.js';
import { BookError, type Io } from '../io.js';
import { withLock } from '../lock.js';
import { findAudience, loadProfile } from '../profiles.js';
import { read, readIf, walk, write } from '../project.js';
import { lastRelease } from '../releases.js';
import { newBudget } from '../spend.js';
import { exclusivityProblems } from './exclusivity.js';
import { proposalOf, putGenerated } from './files.js';
import { chaptersOf, headingOf, metadata, metadataProblems, metadataText, progress } from './meta.js';
import { pricePlan } from './prices.js';

export const TEXTS = ['about', 'teaser', 'blurbs', 'selling-points', 'faq'] as const;
type Name = (typeof TEXTS)[number];
const pathOf = (name: string): string => `leanpub/${name}.md`;

const SCHEMA = {
  type: 'object',
  required: ['about', 'teaser', 'blurbs', 'selling_points', 'faq'],
  properties: {
    about: { type: 'string' },
    teaser: { type: 'string' },
    blurbs: { type: 'array', items: { type: 'string' } },
    selling_points: { type: 'array', items: { type: 'object', required: ['text', 'backed_by'], properties: { text: { type: 'string' }, backed_by: { type: 'string' } } } },
    faq: { type: 'array', items: { type: 'object', required: ['question', 'answer'], properties: { question: { type: 'string' }, answer: { type: 'string' } } } },
  },
};

interface Drafted {
  about: string;
  teaser: string;
  blurbs: string[];
  selling_points: { text: string; backed_by: string }[];
  faq: { question: string; answer: string }[];
}

const toc = (root: string): string => chaptersOf(root).map((f) => `- ${f.id}: ${headingOf(f)}`).join('\n');

function drafted(root: string, io: Io, config: Config): Record<Name, string> {
  const audience = config.audiences[0] ? findAudience(root, config.audiences[0]) : null;
  const promises = chaptersOf(root).map((f) => `- ${f.id}: ${headingOf(f)}${parseNote(f.text).data.promise ? ` (${String(parseNote(f.text).data.promise)})` : ''}`).join('\n');
  const ran = runStage<Drafted>(root, io, config, newBudget(), {
    role: 'page',
    task: 'Write the texts of the book page.',
    inputs: [
      { name: 'book.md', text: [`Title: ${config.title}`, config.subtitle && `Subtitle: ${config.subtitle}`, `Promise: ${config.promise}`, `Progress: ${progress(root)}% final`].filter(Boolean).join('\n') },
      { name: 'chapters.md', text: promises },
      ...(audience ? [{ name: 'audience.md', text: readFileSync(audience, 'utf8') }] : []),
    ],
    schema: SCHEMA,
    chapters: [],
  });
  const d = ran.data;
  return {
    about: `# About the book\n\n${d.about.trim()}\n`,
    teaser: `# Teaser\n\n${d.teaser.trim()}\n`,
    blurbs: `# Short blurbs\n\n${d.blurbs.map((b) => `- ${b.trim()}`).join('\n')}\n`,
    'selling-points': `# Selling points\n\nEach line names the chapter, example or claim that backs it.\n\n${d.selling_points.map((s) => `- ${s.text.trim()} [[${s.backed_by.replace(/^\[\[|\]\]$/g, '')}]]`).join('\n')}\n`,
    faq: `# Questions and answers\n\n${d.faq.map((q) => `## ${q.question.trim()}\n\n${q.answer.trim()}\n`).join('\n')}`,
  };
}

const SKELETON: Record<Name, string> = {
  about: '# About the book\n\nTODO: two or three short paragraphs about what the reader can do after it.\n',
  teaser: '# Teaser\n\nTODO: one or two sentences shown beside the cover.\n',
  blurbs: '# Short blurbs\n\n- TODO: one sentence for a shop or a post.\n',
  'selling-points': '# Selling points\n\nEach line names the chapter, example or claim that backs it.\n\n- TODO: what the reader gets [[manuscript/01-introduction]]\n',
  faq: '# Questions and answers\n\n## Who is it for?\n\nTODO: the answer.\n',
};

/** Release notes and launch drafts from the history. The tool never sends them. */
// @tg: implements:: [[openspec:leanpub-kit#Launch texts]]
function launchTexts(root: string, config: Config): Record<string, string> {
  const last = lastRelease(root, 'leanpub');
  const before = new Map(last?.chapters.map((c) => [c.path, c.stage]) ?? []);
  const fresh = chaptersOf(root).filter((f) => f.stage === LAST_STAGE && before.get(f.path) !== LAST_STAGE);
  const list = fresh.length ? fresh.map((f) => `- ${headingOf(f)}`).join('\n') : '- no chapter became final since the last release';
  const done = progress(root);
  const since = last ? ` since the release of ${last.date.slice(0, 10)}` : '';
  return {
    'release-notes': `# Release notes\n\nNew and finished${since}:\n\n${list}\n\nThe book is ${done}% final.\n`,
    launch: `# Launch texts\n\nDrafts to post yourself; fill in the link.\n\n## Short post\n\n${config.title}: ${config.promise || 'TODO: the promise of the book'} ${done < 100 ? `It is ${done}% written and you can read it now.` : 'It is complete.'} <link>\n\n## Message to readers\n\nI have published a new version of ${config.title}.\n\n${list}\n`,
  };
}

function factTexts(root: string, io: Io, config: Config): Record<string, string> {
  const profile = loadProfile(io, config.author);
  const audience = config.audiences[0] ? findAudience(root, config.audiences[0]) : null;
  const finals = chaptersOf(root).filter((f) => f.stage === LAST_STAGE);
  const sample = (finals.length ? finals : chaptersOf(root)).slice(0, 2);
  return {
    toc: `# Table of contents\n\n${toc(root)}\n`,
    author: `# About the author\n\n${profile.name}\n\n${profile.bio}\n${profile.links.map((l) => `\n- ${l}`).join('')}\n`,
    reader: `# Who it is for\n\n${audience ? parseNote(readFileSync(audience, 'utf8')).body.trim().replace(/^# .*\n+/, '') : 'TODO: the reader of this book.'}\n`,
    sample: `# Sample chapters\n\n${sample.map((f) => `- ${f.id}: ${headingOf(f)}`).join('\n')}\n`,
  };
}

const INVENTED: [RegExp, string][] = [
  [/\b\d[\d,.]*\s*(k\s*)?\+?\s+(readers|copies|developers|engineers|teams|users|companies|students)\b/i, 'a number of readers or users'],
  [/\b(best[- ]?sell\w*|award[- ]winning|number one)\b|#1\b/i, 'an award or a ranking'],
  [/^>.*(\n>.*)*\n?>\s*[—–-]{1,2}\s*\p{Lu}/mu, 'a quote from a person'],
];

/** A selling point names a chapter with text, or a claim or example of the book. */
function backed(root: string, target: string): boolean {
  const path = target.replace(/#.*$/, '').replace(/\.md$/, '');
  if (chaptersOf(root).some((f) => (f.id === path || `manuscript/${f.id}` === path) && formatIn(root).words(f.text.replace(/^#.*$/gm, '')) > 0)) return true;
  const notes = walk(root, 'notes', '.md').filter((f) => f === `${path}.md` || f.endsWith(`/${path}.md`));
  return notes.some((f) => ['Claim', 'Example'].includes(String(parseNote(read(root, f)).data.type)));
}

// @tg: implements:: [[openspec:leanpub-kit#Honest selling points]]
function honesty(root: string): string[] {
  const out: string[] = [];
  const points = readIf(root, pathOf('selling-points')) ?? '';
  for (const line of points.split('\n').filter((l) => /^\s*[-*] /.test(l))) {
    const targets = [...line.matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1]!.trim());
    if (!targets.some((t) => backed(root, t))) out.push(`${pathOf('selling-points')}: nothing in the book backs "${line.replace(/^\s*[-*] /, '').replace(/\s*\[\[.*$/, '')}"`);
  }
  for (const name of TEXTS) {
    const text = readIf(root, pathOf(name));
    if (text === null) continue;
    for (const [pattern, what] of INVENTED) {
      const m = pattern.exec(text);
      if (m) out.push(`${pathOf(name)}: "${m[0].split('\n')[0]!.trim()}" states ${what} that the book cannot back`);
    }
  }
  return out;
}

export interface Kit {
  written: string[];
  proposals: string[];
  problems: string[];
  warnings: string[];
}

/** Everything wrong with the kit as it stands in `leanpub/`. */
export function kitProblems(root: string, io: Io, config: Config): { problems: string[]; warnings: string[] } {
  const problems = [...exclusivityProblems(config), ...honesty(root), ...metadataProblems(root, io, config)];
  for (const name of TEXTS) {
    const text = readIf(root, pathOf(name));
    if (text === null) problems.push(`${pathOf(name)} is missing; run \`book leanpub\``);
    else if (/\bTODO\b/.test(text)) problems.push(`${pathOf(name)} still has a TODO`);
  }
  const plan = pricePlan(root, io, config, progress(root));
  return { problems: [...problems, ...plan.errors], warnings: plan.warnings };
}

export function leanpubKit(root: string, io: Io, o: { facts?: boolean; check?: boolean }): Kit {
  const config = requireConfig(root);
  // @tg: implements:: [[openspec:book-setup#Shops and early access]]
  if (!config.shops.includes('leanpub')) throw new BookError('this book is not made for Leanpub; add it with `book setup`', 1);
  if (o.check) return { written: [], proposals: [], ...kitProblems(root, io, config) };

  let texts: Record<string, string> = {};
  if (!o.facts) {
    requireAgent(io, config, 'page');
    texts = drafted(root, io, config);
  }
  return withLock(root, io, 'book leanpub', () => {
    const written: string[] = [];
    const proposals: string[] = [];
    const put = (name: string, text: string): void => {
      const rel = name.includes('.') ? `leanpub/${name}` : pathOf(name);
      const result = putGenerated(root, rel, text);
      if (result === 'written') written.push(rel);
      if (result === 'proposal') proposals.push(proposalOf(rel));
    };
    for (const name of TEXTS) {
      if (texts[name] !== undefined) put(name, texts[name]);
      else if (readIf(root, pathOf(name)) === null) put(name, SKELETON[name]);
    }
    for (const [name, text] of Object.entries({ ...factTexts(root, io, config), ...launchTexts(root, config) })) put(name, text);
    write(root, 'leanpub/metadata.yaml', metadataText(metadata(root, io, config)));
    write(root, 'leanpub/price-plan.md', pricePlan(root, io, config, progress(root)).text);
    written.push('leanpub/metadata.yaml', 'leanpub/price-plan.md');
    return { written, proposals, ...kitProblems(root, io, config) };
  });
}

