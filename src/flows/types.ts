// Book types: how a kind of book is written and reviewed. Plain data; the code of each condition
// is in gates.ts, and the rules every type keeps are in rules.ts.

/** A registered condition with its parameters. Every rule of a list must hold. */
export interface Rule {
  use: string;
  with?: Record<string, unknown>;
}

/** What every kind of book has in common; publishers know a chapter only by these. */
export type Milestone = 'drafted' | 'readable' | 'final';

export interface MainReview {
  /** Whether the author may write it. */
  authorMay: boolean;
  /** Agent reviews that stand in for it where the workflow names an agent; empty for an agent review of its own name. */
  agent: Rule[];
}

export interface Suggestion {
  review: string;
  /** The chapter stage it comes before, or `book` for one reading once every chapter is final. */
  before: string;
  why: string;
}

export interface BookType {
  name: string;
  /** The stages between draft and final. */
  stages: string[];
  milestones: { drafted: string; readable: string };
  /** The reviews the workflow gives to a person or an agent. */
  reviews: Record<string, MainReview>;
  /** Reviews on request. */
  extra: string[];
  /** The review an outside editor does. */
  outsideEditor: string;
  /** The conditions of each stage after idea. */
  gates: Record<string, Rule[]>;
  suggested: Suggestion[];
  defaults: { audience: string; styles: string[] };
}

/** Every type starts with these stages and ends with the last. */
export const FIRST_STAGES = ['idea', 'outline', 'draft'] as const;
export const LAST_STAGE = 'final';

// @tg: implements:: [[openspec:book-flows#What a book type decides]]
// @tg: implements:: [[openspec:fact-check#Fact check on request]]
export const technical: BookType = {
  name: 'technical',
  stages: ['alpha', 'beta', 'editorial'],
  milestones: { drafted: 'alpha', readable: 'beta' },
  reviews: {
    technical: { authorMay: true, agent: [] },
    beta: { authorMay: false, agent: [] },
    // @tg: implements:: [[openspec:stage-gates#Editorial review by agents]]
    editorial: { authorMay: false, agent: [{ use: 'review', with: { kind: 'clarity' } }, { use: 'review', with: { kind: 'copy', after: 'clarity' } }] },
  },
  extra: ['development', 'clarity', 'copy', 'wording', 'continuity', 'facts'],
  outsideEditor: 'editorial',
  gates: {
    outline: [{ use: 'promise' }, { use: 'audience' }],
    draft: [{ use: 'outline-approved' }],
    alpha: [{ use: 'min-words' }, { use: 'no-todo' }, { use: 'listings' }],
    beta: [{ use: 'review', with: { kind: 'technical' } }],
    editorial: [{ use: 'review', with: { kind: 'beta', audience: 'primary' } }],
    final: [{ use: 'review', with: { kind: 'editorial' } }, { use: 'wording' }, { use: 'figures' }, { use: 'author-approval' }],
  },
  suggested: [
    { review: 'development', before: 'beta', why: 'structure is cheapest to change before beta' },
    { review: 'continuity', before: 'book', why: 'every chapter is final; one reading over the whole book' },
  ],
  defaults: { audience: 'software-engineers', styles: ['technical'] },
};

export const TYPES: Record<string, BookType> = { technical };
export const DEFAULT_TYPE = 'technical';
