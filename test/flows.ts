// Flows that exist only in tests. `manning`, `nonfiction` and `packt` are written to find out what
// a definition has to say; nobody can choose them. `essay` and `press` are small and are run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EDITOR, PUBLISHERS, TYPES, type BookType, type Publisher } from '../dist/flows/index.js';
import { CONDITIONS } from '../dist/gates.js';
import { BOOK_CONDITIONS } from '../dist/stages.js';
import { KINDS } from '../dist/review/findings.js';
import { REVIEWS, type ReviewEntry } from '../dist/review/register.js';
import { temp } from './helpers.js';

/** Manning, as the changes manning-manuscript and manning-rounds describe it. */
export const manning: Publisher = {
  name: 'manning',
  types: ['technical'],
  format: 'asciidoc',
  outputs: [],
  delivery: 'author-build',
  commands: [],
  stages: () => ['concept', 'complete', 'accepted', 'production', 'published'],
  gates: {
    complete: [{ use: 'final-files' }],
    accepted: [{ use: 'final-files' }, { use: 'book-review', with: { kind: 'continuity' } }, { use: 'overrides' }, { use: 'author-confirms' }],
    production: [{ use: 'author-confirms' }],
    published: [{ use: 'author-confirms' }],
  },
  milestoneGates: {
    readable: [{ use: 'review', with: { kind: 'development' } }],
    final: [{ use: 'round-closed', with: { kind: EDITOR } }, { use: 'round-closed', with: { kind: 'development' } }, { use: 'chapter-structure' }],
  },
  reviews: { development: { by: 'person', authorMay: false }, [EDITOR]: { by: 'person', authorMay: false } },
  corrections: ['accepted', 'production', 'published'],
  overridesBefore: 'accepted',
  releases: [],
  groups: { build: [] },
  workflows: { offered: ['manual', 'editor', 'assisted-editor'], default: 'editor' },
};

/** A publisher that works with Word files and takes the finished manuscript at once. */
export const packt: Publisher = {
  name: 'packt',
  types: ['technical', 'nonfiction'],
  format: 'markua',
  outputs: [],
  delivery: 'pandoc',
  commands: [],
  stages: () => ['concept', 'complete', 'accepted', 'published'],
  gates: {
    complete: [{ use: 'final-files' }],
    accepted: [{ use: 'final-files' }, { use: 'overrides' }, { use: 'author-confirms' }],
    published: [{ use: 'author-confirms' }],
  },
  milestoneGates: {},
  reviews: { [EDITOR]: { by: 'person', authorMay: false } },
  corrections: ['accepted'],
  overridesBefore: 'accepted',
  releases: [],
  groups: {},
  workflows: { offered: ['manual', 'editor', 'assisted-editor'], default: 'manual' },
};

/** A book for general readers: facts are checked by a role of its own, code by nobody. */
export const nonfiction: BookType = {
  name: 'nonfiction',
  stages: ['developed', 'checked', 'lineedit'],
  milestones: { drafted: 'developed', readable: 'checked' },
  reviews: {
    development: { authorMay: false, agent: [] },
    facts: { authorMay: true, agent: [] },
    closing: { authorMay: false, agent: [{ use: 'review', with: { kind: 'clarity' } }, { use: 'review', with: { kind: 'copy', after: 'clarity' } }] },
  },
  extra: ['clarity', 'copy', 'wording', 'continuity'],
  outsideEditor: 'closing',
  gates: {
    outline: [{ use: 'promise' }, { use: 'audience' }],
    draft: [{ use: 'outline-approved' }],
    developed: [{ use: 'min-words' }, { use: 'no-todo' }],
    checked: [{ use: 'review', with: { kind: 'development' } }],
    lineedit: [{ use: 'review', with: { kind: 'facts' } }],
    final: [{ use: 'review', with: { kind: 'closing' } }, { use: 'wording' }, { use: 'figures' }, { use: 'author-approval' }],
  },
  suggested: [{ review: 'continuity', before: 'book', why: 'every chapter is final' }],
  defaults: { audience: 'software-engineers', styles: ['technical'] },
};

/** Small, and unlike a technical book in every name it may choose. */
export const essay: BookType = {
  name: 'essay',
  stages: ['written', 'read'],
  milestones: { drafted: 'written', readable: 'read' },
  reviews: { facts: { authorMay: false, agent: [] }, closing: { authorMay: false, agent: [] } },
  extra: ['overview'],
  outsideEditor: 'closing',
  gates: {
    outline: [{ use: 'promise' }, { use: 'audience' }],
    draft: [{ use: 'outline-approved' }],
    written: [{ use: 'min-words' }, { use: 'no-todo' }],
    read: [{ use: 'review', with: { kind: 'facts' } }],
    final: [{ use: 'review', with: { kind: 'closing' } }, { use: 'wording' }, { use: 'figures' }, { use: 'author-approval' }],
  },
  suggested: [{ review: 'overview', before: 'book', why: 'one look at the whole' }],
  defaults: { audience: 'software-engineers', styles: ['technical'] },
};

/** Two book stages, no shops, and it takes technical books as well. */
export const press: Publisher = {
  name: 'press',
  types: ['technical', 'essay'],
  format: 'markua',
  outputs: ['epub'],
  delivery: 'pandoc',
  commands: [],
  stages: () => ['concept', 'complete'],
  gates: { complete: [{ use: 'final-files' }, { use: 'overrides' }] },
  milestoneGates: {},
  reviews: { [EDITOR]: { by: 'person', authorMay: false } },
  corrections: ['complete'],
  overridesBefore: 'complete',
  releases: [],
  groups: {},
  workflows: { offered: ['manual', 'assisted'], default: 'manual' },
};

/** What a role file of a test says. */
function roleFile(name: string): string {
  const file = join(temp(), `book-${name}.md`);
  writeFileSync(file, `---\nname: book-${name}\ndescription: Test role.\nmodel: haiku\n---\nYou are the ${name} role.\n\n<!-- layers -->\n\nYou never change a file.\n`);
  return file;
}

const entry = (name: string, more: Partial<ReviewEntry>): ReviewEntry => ({ name, reviewer: `${name}-reader`, reads: ['chapter'], kinds: KINDS, scope: 'chapter', audience: 'none', schemaStage: 'line', file: roleFile(name), ...more });

const reviews: Record<string, Partial<ReviewEntry>> = {
  facts: { reads: ['chapter', 'promise'], kinds: ['accuracy', 'citation'], schemaStage: 'technical' },
  closing: { schemaStage: 'copyedit' },
  overview: { reads: ['all chapters'], scope: 'book', schemaStage: 'developmental' },
};

/** Make the test flows choosable until the returned function runs. */
export function withFlows(more: { publishers?: Publisher[]; types?: BookType[] } = {}): () => void {
  const types = [essay, ...(more.types ?? [])];
  const publishers = [press, ...(more.publishers ?? [])];
  for (const t of types) TYPES[t.name] = t;
  for (const p of publishers) PUBLISHERS[p.name] = p;
  const shipped = { ...REVIEWS };
  for (const [name, r] of Object.entries(reviews)) REVIEWS[name] = entry(name, r);
  return () => {
    for (const t of types) delete TYPES[t.name];
    for (const p of publishers) delete PUBLISHERS[p.name];
    for (const name of Object.keys(reviews)) {
      if (shipped[name]) REVIEWS[name] = shipped[name];
      else delete REVIEWS[name];
    }
  };
}

/** Registered names, with those only the unfinished definitions use. */
export const known = () => ({
  conditions: [...Object.keys(CONDITIONS), 'round-closed', 'chapter-structure'],
  bookConditions: Object.keys(BOOK_CONDITIONS),
  reviews: [...new Set([...Object.keys(REVIEWS), ...Object.keys(reviews)])],
});

/** A folder with instruction layers, by relative path. */
export function layers(files: Record<string, string>): string {
  const dir = temp();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}
