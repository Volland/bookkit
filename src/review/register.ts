// Every review the tool can do, registered once: who reads, what an agent is given, what it may
// report and which review stage of the schema is closest. Types and publishers choose from here.
import { KINDS } from './findings.js';

/** Material a reviewer is given; run.ts knows how to make each. Lessons always come last. */
export type Material = 'chapter' | 'chapters so far' | 'all chapters' | 'readers' | 'style' | 'promise' | 'outline' | 'habits' | 'sources';

export interface ReviewEntry {
  name: string;
  /** The name of the agent that does it, or null when no single agent does. */
  reviewer: string | null;
  reads: Material[];
  /** The finding kinds an agent may give; another kind becomes the first, or clarity where it is allowed. */
  kinds: readonly string[];
  scope: 'chapter' | 'book';
  /** `each`: once per audience of the book, and the note names it. `first`: as the first one. `unnamed`: for the primary one, without naming it. */
  audience: 'each' | 'first' | 'unnamed' | 'none';
  /** The closest value of `stage` in the review schema; the tool itself goes by the name. */
  schemaStage: string;
  /** How the setup asks for the person who does it; without it the question is made from the name. */
  person?: { title: string; help: string };
  /** The role file, when it is not agents/book-<name>.md of the tool. */
  file?: string;
}

// The reviews of 0.2.0 may give every kind, as before; their role files narrow it in words.
const all = KINDS;

// @tg: implements:: [[openspec:book-flows#Reviews register their role]]
export const REVIEWS: Record<string, ReviewEntry> = Object.fromEntries(
  (
    [
      { name: 'technical', reviewer: 'technical-reviewer', reads: ['chapter', 'style'], kinds: all, scope: 'chapter', audience: 'unnamed', schemaStage: 'technical', person: { title: 'Technical reviewer', help: 'Who checks that the content is right; it may be you.' } },
      { name: 'beta', reviewer: 'beta-reader', reads: ['readers', 'chapters so far'], kinds: all, scope: 'chapter', audience: 'each', schemaStage: 'beta', person: { title: 'Beta reader', help: 'Somebody else who reads as the main reader.' } },
      { name: 'editorial', reviewer: null, reads: [], kinds: all, scope: 'chapter', audience: 'none', schemaStage: 'copyedit', person: { title: 'Editor', help: 'Somebody else who does the editorial review.' } },
      { name: 'development', reviewer: 'developmental-editor', reads: ['chapter', 'promise', 'outline', 'readers'], kinds: all, scope: 'chapter', audience: 'first', schemaStage: 'developmental' },
      { name: 'clarity', reviewer: 'clarity-editor', reads: ['chapter', 'readers', 'style'], kinds: all, scope: 'chapter', audience: 'first', schemaStage: 'line' },
      { name: 'copy', reviewer: 'copy-editor', reads: ['chapter', 'readers', 'style'], kinds: all, scope: 'chapter', audience: 'first', schemaStage: 'copyedit' },
      { name: 'wording', reviewer: 'wording-editor', reads: ['chapter', 'style', 'habits'], kinds: all, scope: 'chapter', audience: 'first', schemaStage: 'line' },
      // @tg: implements:: [[openspec:fact-check#Claims against sources]]
      { name: 'facts', reviewer: 'fact-checker', reads: ['chapter', 'sources'], kinds: ['accuracy', 'citation', 'query'], scope: 'chapter', audience: 'none', schemaStage: 'technical', person: { title: 'Fact checker', help: 'Who compares the claims with their sources; it may be you.' } },
      { name: 'continuity', reviewer: 'continuity-editor', reads: ['all chapters'], kinds: all, scope: 'book', audience: 'none', schemaStage: 'developmental' },
    ] satisfies ReviewEntry[]
  ).map((r) => [r.name, r]),
);

/** Reviews an agent can do under their own name. */
export const agentReviews = (): string[] => Object.keys(REVIEWS).filter((k) => REVIEWS[k]!.reviewer !== null);
