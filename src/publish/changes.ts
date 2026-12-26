// What changed since a release, and whether the paperback cover still fits.
import { build, buildRecords, sourceFingerprint } from '../build/index.js';
import { requireConfig } from '../config.js';
import { records } from '../cover/record.js';
import { BookError, EXIT, type Io } from '../io.js';
import { fingerprint } from '../history.js';
import { bookFiles } from '../project.js';
import { releases, type Release } from '../releases.js';

/** A release by its shop (the last one), its number in the record or the start of its date. */
function find(root: string, ref: string): Release {
  const all = releases(root);
  const found = /^\d+$/.test(ref) ? all[Number(ref) - 1] : all.filter((r) => r.shop === ref || r.date.startsWith(ref)).at(-1);
  if (found) return found;
  const list = all.map((r, i) => `${i + 1} (${r.shop}, ${r.date.slice(0, 10)})`).join(', ');
  throw new BookError(all.length ? `no release \`${ref}\`; releases: ${list}` : 'there is no release yet', EXIT.problem);
}

// @tg: implements:: [[openspec:release-record#What changed since]]
export function changes(root: string, io: Io, ref: string): string[] {
  const config = requireConfig(root);
  const release = find(root, ref);
  const files = bookFiles(root);
  const changed = files.filter((f) => {
    const then = release.chapters.find((c) => c.path === f.path);
    return then && fingerprint(root, f.text, then.fingerprint.split(':')[0]) !== then.fingerprint;
  });
  const added = files.filter((f) => !release.chapters.some((c) => c.path === f.path));
  const removed = release.chapters.filter((c) => !files.some((f) => f.path === c.path));
  const out = [`since the ${release.shop} release of ${release.date.slice(0, 10)} (edition ${release.edition}):`];
  out.push(...changed.map((f) => `  changed: ${f.id}`), ...added.map((f) => `  added: ${f.id}`), ...removed.map((c) => `  removed: ${c.path}`));
  if (out.length === 1) out.push('  no chapter changed');

  if (!config.shops.includes('kdp') || !config.kdp.editions.includes('paperback')) return out;
  const wrap = records(root).wrap;
  const last = buildRecords(root).print;
  const pages = last?.pages && last.sources === sourceFingerprint(root) ? last.pages : build(root, io, ['print'])[0]!.pages!;
  const made = wrap?.pages ?? release.pages;
  if (made === null || made === undefined) out.push(`cover: there is no wrap on record; the interior has ${pages} pages`);
  else if (made === pages) out.push(`cover: still fits, the interior has ${pages} pages`);
  else out.push(`cover: no longer fits, it was made for ${made} pages and the interior has ${pages}`);
  return out;
}
