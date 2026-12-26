// What the tool knows about a finding beyond its line in the review note: the proposed text, the
// number in an editor's file and where the mark stands. Decisions live only in the note.
import { basename } from 'node:path';
import { parseNote, setFront } from '../markdown.js';
import { formatIn } from '../formats/index.js';
import { bookFiles, read, readIf, write, type BookFile } from '../project.js';
import { allReviews, updateFinding, type Finding, type Review } from '../reviews.js';

export interface Extra {
  /** The text that should stand in place of the quote. */
  change?: string;
  /** The sentence the reader of the file saw. */
  seen?: string;
  /** The number the editor's file gives the mark. */
  number?: number;
  place?: 'placed' | 'uncertain' | 'unplaced';
  wasKind?: string;
  wasSeverity?: string;
  /** Identifies the mark, so a further file adds only new ones. */
  mark?: string;
  /** The id in Eddie Doc's record. */
  eddie?: string;
}

const file = (r: Pick<Review, 'path'>): string => `.book/findings/${basename(r.path, '.md')}.json`;

export const extras = (root: string, r: Pick<Review, 'path'>): Record<string, Extra> => JSON.parse(readIf(root, file(r)) ?? '{}') as Record<string, Extra>;

export function saveExtras(root: string, r: Pick<Review, 'path'>, values: Record<string, Extra>): void {
  if (Object.keys(values).length) write(root, file(r), `${JSON.stringify(values, null, 2)}\n`);
}

export function setExtra(root: string, r: Pick<Review, 'path'>, id: string, values: Extra): void {
  const all = extras(root, r);
  all[id] = { ...all[id], ...values };
  saveExtras(root, r, all);
}

export interface Item {
  review: Review;
  finding: Finding;
  extra: Extra;
}

/**
 * The findings about one chapter, one per identity: the latest review that raised it speaks for
 * it. Oldest first.
 */
export function chapterFindings(root: string, path: string): Item[] {
  const byId = new Map<string, Item>();
  const reviews = allReviews(root)
    .filter((r) => r.reviewed.some((x) => x.target === path))
    .sort((a, b) => String(a.data.received ?? '').localeCompare(String(b.data.received ?? '')) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  for (const review of reviews) {
    const extra = extras(root, review);
    for (const finding of review.findings.filter((f) => f.target === path)) {
      const key = finding.finding.startsWith('line-') ? `${review.id}#${finding.finding}` : finding.finding;
      byId.delete(key);
      byId.set(key, { review, finding, extra: extra[finding.finding] ?? {} });
    }
  }
  return [...byId.values()];
}

/** A finding by its id on this chapter. */
export const findItem = (root: string, path: string, id: string): Item | undefined => chapterFindings(root, path).find((i) => i.finding.finding === id);

/** Write a decision on every review of the chapter that holds the finding. */
export function decide(root: string, path: string, item: Item, changes: Record<string, unknown>): void {
  const id = item.finding.finding;
  const holders = id.startsWith('line-')
    ? [item.review.id]
    : allReviews(root).filter((r) => r.findings.some((f) => f.finding === id && f.target === path)).map((r) => r.id);
  for (const reviewId of holders) {
    const review = allReviews(root).find((r) => r.id === reviewId)!;
    updateFinding(root, review, id, changes);
  }
}

export const ORIGINS = ['author', 'ai-assisted', 'ai-generated'] as const;
export type Origin = (typeof ORIGINS)[number];

export const originOf = (f: BookFile): string => String(parseNote(f.text).data.origin ?? '');

/** The record only moves towards AI-generated; only the author sets it back. */
// @tg: implements:: [[openspec:agent-stages#Origin of text]]
export function raiseOrigin(root: string, path: string, to: Origin): void {
  const text = read(root, path);
  const now = String(parseNote(text).data.origin ?? '');
  if (ORIGINS.indexOf(to) > ORIGINS.indexOf(now as Origin)) write(root, path, setFront(text, { origin: to }));
}

export const chaptersUpTo = (root: string, path: string): BookFile[] => {
  const all = bookFiles(root).filter((f) => f.exists);
  return all.slice(0, all.findIndex((f) => f.path === path) + 1);
};

export const chapterText = (root: string, path: string): string => formatIn(root).searchable(read(root, path));
