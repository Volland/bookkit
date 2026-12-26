// `book flow`: the path of this book in words, from its type, publisher and workflow.
import type { Config } from './config.js';
import { authorMay, chapterGate, chapterStages, doneBy, extraReviews, flowOf, mainReviews, reviewOfRule, LAST_STAGE, type Rule } from './flows/index.js';
import { CONDITIONS } from './gates.js';
import { bookGate } from './stages.js';

export interface FlowCondition {
  id: string;
  text: string;
  by: 'type' | 'publisher';
}
export interface FlowStage {
  stage: string;
  conditions: FlowCondition[];
}
export interface FlowView {
  type: string;
  publisher: string;
  workflow: string;
  chapter: FlowStage[];
  reviews: { name: string; by: 'person' | 'agent'; from: 'type' | 'publisher'; authorMay: boolean }[];
  extra: string[];
  book: FlowStage[];
  /** False when nobody but the author reads a chapter before it is final. */
  otherReader: boolean;
}

const inWords = (config: Config, rule: Rule): string => CONDITIONS[rule.use]!.says(config, rule.with ?? {});

// @tg: implements:: [[openspec:book-flows#Show the flow]]
export function flowView(config: Config): FlowView {
  const flow = flowOf(config);
  const { type, publisher } = flow;
  const chapter = chapterStages(type).map((stage) => ({ stage, conditions: chapterGate(flow, stage).map(({ rule, by }) => ({ id: rule.use, text: inWords(config, rule), by })) }));
  const book = publisher.stages(config).map((stage) => ({ stage, conditions: bookGate(config, stage).map(({ rule, condition }) => ({ id: rule.use, text: condition.says(config, rule.with ?? {}), by: 'publisher' as const })) }));
  const asked = chapterStages(type).flatMap((s) => chapterGate(flow, s)).flatMap(({ rule }) => reviewOfRule(flow, rule) ?? []);
  return {
    type: type.name,
    publisher: publisher.name,
    workflow: config.workflow.name,
    chapter,
    reviews: mainReviews(flow).map((name) => ({ name, by: doneBy(config, name), from: type.reviews[name] ? 'type' : 'publisher', authorMay: authorMay(flow, name) })),
    extra: extraReviews(flow),
    book,
    otherReader: asked.some((k) => doneBy(config, k) === 'person' && !authorMay(flow, k)),
  };
}

const stageLines = (list: FlowStage[], own: FlowCondition['by']): string[] =>
  list.flatMap(({ stage, conditions }) => [`  ${stage}`, ...conditions.map((c) => `    - ${c.text}${c.by === own ? '' : ` (asked by the ${c.by})`}`)]);

export function flowLines(config: Config): string[] {
  const v = flowView(config);
  return [
    `Type: ${v.type}. Publisher: ${v.publisher}. Workflow: ${v.workflow}.`,
    '',
    'Chapter stages, and what each needs:',
    ...stageLines(v.chapter, 'type'),
    '',
    'Reviews:',
    ...v.reviews.map((r) => `  ${r.name}: ${r.by === 'agent' ? 'an agent' : 'a person'}${r.by === 'person' ? (r.authorMay ? ', who may be the author' : ' other than the author') : ''}${r.from === 'publisher' ? ' (asked by the publisher)' : ''}`),
    ...(v.extra.length ? [`  on request: ${v.extra.join(', ')}`] : []),
    ...(v.otherReader ? [] : ['', `No other person reads the chapters before they are ${LAST_STAGE}.`]),
    '',
    'Book stages, and what each needs:',
    ...stageLines(v.book, 'publisher'),
  ];
}

/** The conditions a book gets with other settings and does not have now, for the change of a publisher. */
export function newConditions(before: Config, after: Config): string[] {
  const old = flowView(before);
  const has = (list: FlowStage[], stage: string, text: string) => list.some((s) => s.stage === stage && s.conditions.some((c) => c.text === text));
  const now = flowView(after);
  return [
    ...now.chapter.flatMap((s) => s.conditions.filter((c) => !has(old.chapter, s.stage, c.text)).map((c) => `chapter, ${s.stage}: ${c.text}`)),
    ...now.book.flatMap((s) => s.conditions.filter((c) => !has(old.book, s.stage, c.text)).map((c) => `book, ${s.stage}: ${c.text}`)),
  ];
}
