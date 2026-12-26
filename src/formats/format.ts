// What the tool asks of a chapter format. A publisher names its format, so a chapter in another one
// is read, counted and changed by the same commands.
import type { Line } from '../markdown.js';

export interface Leftover {
  line: number;
  what: string;
}

export interface Clean {
  lines: Line[];
  /** Graph syntax that would still reach a reader; a build fails when this is not empty. */
  leftovers: Leftover[];
}

export interface Block {
  kind: 'prose' | 'code';
  /** With their numbers in the file. */
  lines: Line[];
}

export interface RunningLine {
  n: number;
  text: string;
}

/** A passage of the file and the text that takes its place. */
export interface Passage {
  start: number;
  end: number;
  text: string;
}

// @tg: implements:: [[openspec:book-flows#Chapter format]]
export interface Format {
  name: string;
  blocks(text: string): Block[];
  /** The lines that are printed. */
  clean(text: string): Clean;
  /** The same as one text, as roles and snapshots get it. */
  text(text: string): string;
  /** What an outside reader sees, without the markup of the format. */
  reader(text: string): string;
  /** What a fingerprint covers. */
  covered(text: string): string;
  /** The lines of running text, for the wording check: no code, tables, headings or markup. */
  running(text: string): RunningLine[];
  words(text: string): number;
  /** The text at the same length, with everything blanked that is never printed. */
  searchable(text: string): string;
  /** The file with one passage replaced and nothing else changed. */
  replace(text: string, at: Passage): string;
}
