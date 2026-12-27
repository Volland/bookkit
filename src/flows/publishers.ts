// Publishers: the format, the outputs, the rounds and the end of a book. A publisher knows a
// chapter by its milestones and the closing review as that of the outside editor, so it works with
// every type it supports.
import type { Config } from '../config.js';
import type { Milestone, Rule } from './types.js';

/** Stands for the review the outside editor does, whatever a type calls it. */
export const EDITOR = 'outside-editor';

export interface PublisherReview {
  /** Set where only a person may do it, in every workflow. */
  by?: 'person';
  authorMay: boolean;
}

export interface Publisher {
  name: string;
  /** Book types it supports. */
  types: string[];
  /** Key of src/formats/. */
  format: string;
  /** Targets of `book build`. */
  outputs: string[];
  /** Key of the adapter that makes and answers files for outside readers. */
  delivery: string;
  /** Groups of commands it offers. */
  commands: string[];
  /** Book stages of a book with these settings. */
  stages: (config: Pick<Config, 'early_access'>) => string[];
  /** The conditions of each book stage after concept, in the order of the stages. */
  gates: Record<string, Rule[]>;
  /** Conditions it adds before those of the type. */
  milestoneGates: Partial<Record<Milestone, Rule[]>>;
  reviews: Record<string, PublisherReview>;
  /** Book stages that allow `book correct`. */
  corrections: string[];
  /** The stage before which every override is confirmed. */
  overridesBefore: string;
  releases: { place: string; from: string }[];
  /** Setup groups it owns, each with the book stages at which its answers matter; the tool knows the other moments. */
  groups: Record<string, string[]>;
  workflows: { offered: string[]; default: string };
  /** Styles of a new book after those of its type; only a pack has them. */
  styles?: string[];
}

export const FIRST_BOOK_STAGE = 'concept';

/** Why a command is refused where its group is not offered. */
export const COMMAND_GROUPS: Record<string, string> = {
  shops: 'this publisher sells the book',
  covers: 'this publisher makes the cover',
  editions: 'this publisher decides on editions',
  layout: 'this publisher lays out the book',
};

// @tg: implements:: [[openspec:book-flows#What a publisher decides]]
export const self: Publisher = {
  name: 'self',
  types: ['technical'],
  format: 'markua',
  outputs: ['print', 'screen', 'epub', 'leanpub'],
  delivery: 'pandoc',
  commands: ['shops', 'covers', 'editions', 'layout'],
  // @tg: implements:: [[openspec:stage-gates#Book stages]]
  stages: (config) => ['concept', ...(config.early_access ? ['early-access'] : []), 'complete', 'production', 'published'],
  // @tg: implements:: [[openspec:stage-gates#Book gate conditions]]
  gates: {
    'early-access': [{ use: 'early-chapters' }],
    complete: [{ use: 'final-files' }],
    production: [{ use: 'final-files' }, { use: 'covers' }, { use: 'overrides' }, { use: 'permissions' }, { use: 'valid-files' }],
    published: [{ use: 'release' }, { use: 'author-confirms' }],
  },
  milestoneGates: {},
  reviews: {},
  corrections: ['production', 'published'],
  overridesBefore: 'production',
  releases: [{ place: 'leanpub', from: 'early-access' }, { place: 'kdp', from: 'production' }],
  groups: { shops: [], layout: [], cover: ['complete'], kdp: ['complete'], prices: ['early-access', 'complete'] },
  workflows: { offered: ['manual', 'assisted', 'editor', 'assisted-editor'], default: 'manual' },
};

export const PUBLISHERS: Record<string, Publisher> = { self };
export const DEFAULT_PUBLISHER = 'self';
