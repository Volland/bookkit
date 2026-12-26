// The flow of a book: its type and its publisher, and the questions the rest of the tool asks them.
import type { Config } from '../config.js';
import { DEFAULT_PUBLISHER, EDITOR, FIRST_BOOK_STAGE, PUBLISHERS, type Publisher } from './publishers.js';
import { DEFAULT_TYPE, FIRST_STAGES, LAST_STAGE, TYPES, type BookType, type Milestone, type Rule } from './types.js';

export * from './types.js';
export * from './publishers.js';

export interface Flow {
  type: BookType;
  publisher: Publisher;
}

type Chosen = { type?: string; publisher?: string };

/** An unknown name is an error of the config, reported there; here it falls back. */
// @tg: implements:: [[openspec:book-flows#Technical and self-published by default]]
export const flowOf = (config: Chosen): Flow => ({
  type: TYPES[config.type ?? DEFAULT_TYPE] ?? TYPES[DEFAULT_TYPE]!,
  publisher: PUBLISHERS[config.publisher ?? DEFAULT_PUBLISHER] ?? PUBLISHERS[DEFAULT_PUBLISHER]!,
});

export const publishersFor = (type: string): string[] => Object.keys(PUBLISHERS).filter((p) => PUBLISHERS[p]!.types.includes(type));

// @tg: implements:: [[openspec:book-flows#Stages every type has]]
export const chapterStages = (type: BookType): string[] => [...FIRST_STAGES, ...type.stages, LAST_STAGE];

// @tg: implements:: [[openspec:book-flows#Milestones of a chapter]]
export const milestoneStage = (type: BookType, m: Milestone): string => (m === 'final' ? LAST_STAGE : type.milestones[m]);

/** Whether a stage is the one of the milestone or a later one. */
export function reached(type: BookType, stage: string, m: Milestone): boolean {
  const all = chapterStages(type);
  return all.includes(stage) && all.indexOf(stage) >= all.indexOf(milestoneStage(type, m));
}

/** Every book stage of a publisher, also those a setting leaves out. */
export const bookStages = (publisher: Publisher): string[] => [FIRST_BOOK_STAGE, ...Object.keys(publisher.gates)];

export const reviewName = (flow: Flow, name: string): string => (name === EDITOR ? flow.type.outsideEditor : name);

/** What the publisher says about a review, whether it named it or called it that of the editor. */
export const publisherReview = (flow: Flow, kind: string) => Object.entries(flow.publisher.reviews).find(([name]) => reviewName(flow, name) === kind)?.[1];

/** The reviews the workflow gives to somebody: those of the type, then those the publisher adds. */
// @tg: implements:: [[openspec:book-flows#Main and extra reviews]]
export const mainReviews = (flow: Flow): string[] => [...new Set([...Object.keys(flow.type.reviews), ...Object.keys(flow.publisher.reviews).map((n) => reviewName(flow, n))])];
export const extraReviews = (flow: Flow): string[] => flow.type.extra.filter((k) => !mainReviews(flow).includes(k));
export const flowReviews = (flow: Flow): string[] => [...mainReviews(flow), ...extraReviews(flow)];

export const onlyPerson = (flow: Flow, kind: string): boolean => publisherReview(flow, kind)?.by === 'person';

/** Whether a review by the author counts. A publisher can only narrow what the type allows. */
// @tg: implements:: [[openspec:stage-gates#Who may review]]
export const authorMay = (flow: Flow, kind: string): boolean => (flow.type.reviews[kind]?.authorMay ?? true) && (publisherReview(flow, kind)?.authorMay ?? true);

/** Who does a review in this book. A review nobody was asked about may be done by either. */
export function doneBy(config: Config, kind: string): 'person' | 'agent' {
  if (onlyPerson(flowOf(config), kind)) return 'person';
  return config.workflow.reviews[kind] ?? 'agent';
}

export interface Placed {
  rule: Rule;
  by: 'type' | 'publisher';
}

/** The conditions of a chapter stage; those of the publisher come first and none of the type is lost. */
// @tg: implements:: [[openspec:stage-gates#Chapter gate conditions]]
// @tg: implements:: [[openspec:book-flows#Reviews a publisher adds]]
export function chapterGate(flow: Flow, stage: string): Placed[] {
  const added = (['drafted', 'readable', 'final'] as const).filter((m) => milestoneStage(flow.type, m) === stage).flatMap((m) => flow.publisher.milestoneGates[m] ?? []);
  return [...added.map((rule): Placed => ({ rule, by: 'publisher' })), ...(flow.type.gates[stage] ?? []).map((rule): Placed => ({ rule, by: 'type' }))];
}

/** The review a rule asks for, or undefined for another condition. */
export const reviewOfRule = (flow: Flow, rule: Rule): string | undefined => (typeof rule.with?.kind === 'string' ? reviewName(flow, rule.with.kind) : undefined);

export const usesAgents = (config: Config): boolean => mainReviews(flowOf(config)).some((k) => doneBy(config, k) === 'agent');

/** Shops the book is made for, none where the publisher sells it. */
export const shopsOf = (config: Config): Config['shops'] => (flowOf(config).publisher.commands.includes('shops') ? config.shops : []);
