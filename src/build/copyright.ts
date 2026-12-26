import type { Config } from '../config.js';
import { BookError } from '../io.js';

/** An ISBN-13 or ISBN-10 with a correct check digit. */
export function validIsbn(isbn: string): boolean {
  const d = isbn.replace(/[-\s]/g, '');
  if (/^\d{13}$/.test(d)) return [...d].reduce((sum, c, i) => sum + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dX]$/.test(d)) return [...d].reduce((sum, c, i) => sum + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
  return false;
}

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];

/** What the copyright page of one format says. The screen PDF carries no ISBN of its own. */
// @tg: implements:: [[openspec:book-build#Copyright page]]
// @tg: implements:: [[openspec:book-project#Layout and publication data]]
export function copyrightData(config: Config, author: string, format: 'print' | 'screen' | 'epub'): { edition: string; rights: string; isbn: string } {
  const p = config.publication;
  const isbn = format === 'screen' ? '' : p.isbn[format];
  if (isbn && !validIsbn(isbn)) throw new BookError(`publication.isbn.${format}: ${isbn} has a wrong check digit`, 1);
  const edition = `${ORDINALS[p.edition - 1] ?? `${p.edition}th`} edition${p.series ? `. ${p.series}` : ''}`;
  const rights = `© ${p.year || new Date().getFullYear()} ${p.holder || author}. All rights reserved.`;
  return { edition, rights, isbn };
}
