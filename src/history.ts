// Stage changes, approvals and overrides, one line each, kept in git with the book.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { sha } from './markdown.js';
import { LAST_STAGE } from './flows/types.js';
import { formatIn } from './formats/index.js';
import { markua } from './formats/markua.js';
import { read, readIf, write, type BookFile } from './project.js';
import type { Io } from './io.js';

export const HISTORY = '.book/history.jsonl';

export interface Event {
  date: string;
  action: string;
  /** A manuscript or note path, or `book`. */
  target: string;
  from?: string;
  to?: string;
  gate?: 'passed' | 'overridden';
  fingerprint?: string;
  reason?: string;
  id?: string;
  [key: string]: unknown;
}

export function history(root: string): Event[] {
  return (readIf(root, HISTORY) ?? '')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Event);
}

// @tg: implements:: [[openspec:stage-gates#Stage history]]
export function record(root: string, io: Io, event: Omit<Event, 'date'>): Event {
  const full = { date: io.now().toISOString(), ...event } as Event;
  mkdirSync(join(root, '.book'), { recursive: true });
  appendFileSync(join(root, HISTORY), `${JSON.stringify(full)}\n`);
  return full;
}

type Rules = (root: string, text: string) => string;

/**
 * Each version of the rules says what counts as a change of published text. A stored fingerprint
 * is always compared with the rules it was made with, so an upgrade alone never reopens work.
 * A version belongs to one format; another format adds its own.
 */
// @tg: implements:: [[openspec:stage-gates#New conditions start at the next gate]]
export const FINGERPRINT_RULES: Record<string, Rules> = {
  v1: (_root, text) => sha(markua.covered(text)),
};
let current = 'v1';
export const currentRules = (): string => current;

/** A version may apply only to some texts; then every other text keeps the rules it had. */
const special: { version: string; applies: (root: string, text: string) => boolean }[] = [];

export function addFingerprintRules(version: string, rules: Rules, applies?: (root: string, text: string) => boolean): void {
  FINGERPRINT_RULES[version] = rules;
  if (applies) special.push({ version, applies });
  else current = version;
}

const rulesFor = (root: string, text: string): string => special.find((s) => s.applies(root, text))?.version ?? current;

export function fingerprint(root: string, text: string, version = rulesFor(root, text)): string {
  const rules = FINGERPRINT_RULES[version];
  return rules ? `${version}:${rules(root, text)}` : `${version}:unknown-rules`;
}

export function matches(root: string, text: string, stored: unknown): boolean {
  const s = String(stored ?? '');
  return s !== '' && fingerprint(root, text, s.split(':')[0]) === s;
}

/** Keep the published text behind a fingerprint, so a later change can be shown. */
export function snapshot(root: string, text: string): string {
  const fp = fingerprint(root, text);
  write(root, `.book/snapshots/${fp.replace(':', '-')}.txt`, formatIn(root).text(text));
  return fp;
}

export const readSnapshot = (root: string, fp: string): string | null => readIf(root, `.book/snapshots/${fp.replace(':', '-')}.txt`);

export const eventsFor = (root: string, target: string): Event[] => history(root).filter((e) => e.target === target);

/** The stage the history says a file or the book is in. */
export function recordedStage(root: string, target: string): string | undefined {
  return eventsFor(root, target).filter((e) => e.to !== undefined && e.action !== 'workflow').at(-1)?.to;
}

/** Fingerprints under which a final chapter was accepted, the latest last. */
export function acceptedText(root: string, target: string): string | undefined {
  return eventsFor(root, target)
    .filter((e) => (e.action === 'advance' && e.to === LAST_STAGE) || e.action === 'correct' || (e.action === 'approve' && e.what === 'final'))
    .at(-1)?.fingerprint;
}

/** True when a final file still is the text that was accepted. */
export function stillFinal(root: string, f: BookFile): boolean {
  if (f.stage !== LAST_STAGE) return false;
  const accepted = acceptedText(root, f.path);
  return accepted !== undefined && matches(root, read(root, f.path), accepted);
}
