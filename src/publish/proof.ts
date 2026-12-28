// The author's word that a proof of the current files was checked, one for each KDP edition.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtFrom } from '../build/index.js';
import { requireConfig, type Config } from '../config.js';
import { coverFile, fileSha } from '../cover/record.js';
import { BookError, requireAuthor, type Io } from '../io.js';
import { eventsFor, record } from '../history.js';
import { loadProfile } from '../profiles.js';

export type Edition = 'paperback' | 'kindle';

/** Everything that decides how the files of one edition look; prices and settings for agents do not. */
function proofOf(root: string, io: Io, config: Config, edition: Edition): string {
  const h = createHash('sha256');
  for (const f of builtFrom(root)) h.update(`${f}\0`).update(readFileSync(join(root, f)));
  const { title, subtitle, language, layout, build } = config;
  h.update(JSON.stringify({ title, subtitle, language, layout, build, author: loadProfile(io, config.author).name, edition: config.publication.edition }));
  const cover = coverFile(root, config, edition === 'paperback' ? 'wrap' : 'kindle');
  h.update(cover ? (fileSha(root, cover) ?? '') : '');
  return h.digest('hex').slice(0, 16);
}

export async function confirmProof(root: string, io: Io, edition: string): Promise<string> {
  const config = requireConfig(root);
  if (edition !== 'paperback' && edition !== 'kindle') throw new BookError('--proof is paperback or kindle');
  if (!config.kdp.editions.includes(edition)) throw new BookError(`no ${edition} edition is planned`, 1);
  const what = edition === 'paperback' ? 'a printed proof' : 'a preview';
  await requireAuthor(io, `Did you check ${what} of the current files?`, `book confirm --proof ${edition}`);
  record(root, io, { action: 'proof', target: 'book', what: edition, proof: proofOf(root, io, config, edition) });
  return `recorded: ${what} of the ${edition} edition checked`;
}

// @tg: implements:: [[openspec:stage-gates#Proof condition]]
export function proofProblems(root: string, io: Io): string[] {
  const config = requireConfig(root);
  return config.kdp.editions.flatMap((edition) => {
    const last = eventsFor(root, 'book').filter((e) => e.action === 'proof' && e.what === edition).at(-1);
    const how = `run \`book confirm --proof ${edition}\` after you checked it`;
    if (!last) return [`no ${edition} proof is confirmed; ${how}`];
    return last.proof === proofOf(root, io, config, edition) ? [] : [`the files changed after the ${edition} proof was confirmed; ${how}`];
  });
}
