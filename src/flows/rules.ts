// What no type or publisher may change. Definitions are code of the tool, so the tests run this
// over every pair before a release; a book never sees it.
import { chapterStages, reviewName, type Flow } from './index.js';
import { EDITOR, FIRST_BOOK_STAGE, type Publisher } from './publishers.js';
import { FIRST_STAGES, LAST_STAGE, type BookType, type Rule } from './types.js';

export interface Known {
  /** Ids of registered chapter and book conditions. */
  conditions: string[];
  bookConditions: string[];
  /** Names of registered reviews. */
  reviews: string[];
}

const uses = (rules: Rule[] | undefined, id: string): boolean => (rules ?? []).some((r) => r.use === id);
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

// @tg: implements:: [[openspec:book-flows#Rules no flow removes]]
export function typeProblems(type: BookType, known: Known): string[] {
  const out: string[] = [];
  const bad = (text: string) => void out.push(`type ${type.name}: ${text}`);
  const stages = chapterStages(type);
  if (new Set(stages).size !== stages.length) bad(`a stage is named twice in ${stages.join(', ')}`);
  if (!same(Object.keys(type.gates), stages.slice(1))) bad(`its stages must be ${FIRST_STAGES.join(', ')}, then its own, then ${LAST_STAGE}, and each after ${FIRST_STAGES[0]} needs a gate; it has gates for ${Object.keys(type.gates).join(', ')}`);

  const [drafted, readable] = [stages.indexOf(type.milestones.drafted), stages.indexOf(type.milestones.readable)];
  if (!(drafted >= FIRST_STAGES.length && drafted < readable && readable < stages.length - 1)) bad(`the milestones drafted, readable and final must be three stages after ${FIRST_STAGES.at(-1)}, in this order`);

  const last = type.gates[LAST_STAGE];
  if (!uses(last, 'author-approval')) bad(`its gate to ${LAST_STAGE} does not ask for the author's approval (author-approval)`);
  if (!uses(last, 'wording')) bad(`its gate to ${LAST_STAGE} has no wording check (wording)`);
  if (!uses(last, 'figures')) bad(`its gate to ${LAST_STAGE} has no figure check (figures)`);

  const rules = Object.values(type.gates).flat();
  const asked = rules.map((r) => r.with?.kind).filter((k): k is string => typeof k === 'string');
  const main = Object.keys(type.reviews);
  if (!main.some((k) => !type.reviews[k]!.authorMay && asked.includes(k))) bad('no review before final is by another reader');
  for (const k of main.filter((k) => !asked.includes(k))) bad(`no gate asks for its main review ${k}`);
  if (!type.reviews[type.outsideEditor] || type.reviews[type.outsideEditor]!.authorMay) bad(`the outside editor does ${type.outsideEditor}, which is not a main review by another reader`);

  const standIns = Object.values(type.reviews).flatMap((r) => r.agent);
  for (const k of [...main, ...type.extra, ...asked, ...standIns.map((r) => String(r.with?.kind))]) if (!known.reviews.includes(k)) bad(`the review ${k} is not registered`);
  for (const k of [...asked, ...standIns.map((r) => String(r.with?.kind))]) if (!main.includes(k) && !type.extra.includes(k)) bad(`a gate asks for ${k}, which is neither a main nor an extra review`);
  for (const r of [...rules, ...standIns]) if (!known.conditions.includes(r.use)) bad(`the condition ${r.use} is not registered`);
  for (const s of type.suggested) if (s.before !== 'book' && !stages.includes(s.before)) bad(`it suggests ${s.review} before ${s.before}, which is not one of its stages`);
  return [...new Set(out)];
}

/** Every text in a definition, however deep. */
const words = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(words) : []);

// @tg: implements:: [[openspec:book-flows#Milestones of a chapter]]
export function publisherProblems(publisher: Publisher, types: BookType[], known: Known): string[] {
  const out: string[] = [];
  const bad = (text: string) => void out.push(`publisher ${publisher.name}: ${text}`);
  const chapterOnly = new Set(types.flatMap((t) => t.stages));
  const named = [...words(publisher.gates), ...words(publisher.milestoneGates), ...Object.keys(publisher.reviews), ...Object.keys(publisher.milestoneGates)];
  for (const s of new Set(named.filter((n) => chapterOnly.has(n)))) bad(`it names ${s}, a chapter stage of a type; use a milestone, or ${EDITOR} for the closing review`);

  const gated = Object.keys(publisher.gates);
  const all = [FIRST_BOOK_STAGE, ...gated];
  for (const early_access of [true, false]) {
    const stages = publisher.stages({ early_access });
    if (stages[0] !== FIRST_BOOK_STAGE) bad(`its first book stage must be ${FIRST_BOOK_STAGE}`);
    if (!same(stages, all.filter((s) => stages.includes(s)))) bad(`its book stages ${stages.join(', ')} do not follow its gates ${gated.join(', ')}`);
  }
  for (const [stage, rules] of Object.entries(publisher.gates)) for (const r of rules) if (!known.bookConditions.includes(r.use)) bad(`the condition ${r.use} of ${stage} is not registered`);
  for (const r of Object.values(publisher.milestoneGates).flat()) if (!known.conditions.includes(r.use)) bad(`the condition ${r.use} is not registered`);
  if (!uses(publisher.gates[publisher.overridesBefore], 'overrides')) bad(`overrides are not confirmed before ${publisher.overridesBefore} (overrides)`);
  for (const s of [...publisher.corrections, ...publisher.releases.map((r) => r.from), ...Object.values(publisher.groups).flat()]) if (!all.includes(s)) bad(`it names ${s}, which is not one of its book stages`);
  if (!publisher.workflows.offered.includes('manual') || !publisher.workflows.offered.includes(publisher.workflows.default)) bad('it must offer the workflow manual and its own default');
  for (const t of publisher.types) if (!types.some((x) => x.name === t)) bad(`it supports the type ${t}, which does not exist`);
  for (const k of Object.keys(publisher.reviews)) if (k !== EDITOR && !known.reviews.includes(k)) bad(`the review ${k} is not registered`);
  return [...new Set(out)];
}

/** Problems of one pair: a review the publisher asks for must exist for the type. */
export function pairProblems(flow: Flow): string[] {
  const rules = [...Object.values(flow.publisher.milestoneGates).flat(), ...Object.values(flow.publisher.gates).flat()];
  return rules
    .filter((r) => typeof r.with?.kind === 'string')
    .map((r) => reviewName(flow, r.with!.kind as string))
    .filter((k) => !flow.type.reviews[k] && !flow.type.extra.includes(k) && !Object.keys(flow.publisher.reviews).includes(k))
    .map((k) => `publisher ${flow.publisher.name} asks for ${k}, which neither it nor the type ${flow.type.name} has`);
}

