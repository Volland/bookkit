// What was published where. Uploading stays with the author.
import { requireConfig, type Shop } from './config.js';
import { BookError, type Io } from './io.js';
import { bookFiles, isPart, write } from './project.js';
import { disclosure } from './disclosure.js';
import { fingerprint, record, snapshot, stillFinal } from './history.js';
import { addRelease, lastRelease, type Release } from './releases.js';
import { bookStage } from './check.js';
import { formatsFor } from './editions.js';
import { bookStages, flowOf } from './flows/index.js';
import { build, OUT } from './build/index.js';
import { proofProblems } from './publish/proof.js';

export type ReleaseCheck = (root: string, io: Io, shop: Shop) => string[];
export const releaseChecks: ReleaseCheck[] = [];

// @tg: implements:: [[openspec:release-record#Release]]
export function release(root: string, io: Io, shop: string): Release {
  if (shop !== 'leanpub' && shop !== 'kdp') throw new BookError('usage: book release leanpub|kdp');
  const config = requireConfig(root);
  // @tg: implements:: [[openspec:book-setup#Shops and early access]]
  if (!config.shops.includes(shop)) throw new BookError(`this book is not made for ${shop}; add it with \`book setup\``, 1);
  const stage = bookStage(root);
  const { publisher } = flowOf(config);
  const place = publisher.releases.find((r) => r.place === shop);
  if (!place) throw new BookError(`the publisher ${publisher.name} has no releases in ${shop}`, 1);
  const stages = bookStages(publisher);
  if (stages.indexOf(stage) < stages.indexOf(place.from)) {
    throw new BookError(`a ${shop} release needs the book in ${place.from} or later; it is in ${stage}. Nothing was recorded.`, 1);
  }
  const problems = [...releaseChecks.flatMap((c) => c(root, io, shop)), ...(shop === 'kdp' ? proofProblems(root, io) : [])];
  if (problems.length) throw new BookError([`not released:`, ...problems.map((p) => `  - ${p}`)].join('\n'), 1);

  const targets = formatsFor({ ...config, shops: [shop] }).map((n) => n.target);
  const results = build(root, io, targets);
  if (shop === 'kdp') write(root, `${OUT}/kdp/disclosure.md`, disclosure(root));
  const files = bookFiles(root);
  const done: Release = {
    date: io.now().toISOString(),
    shop,
    edition: config.publication.edition,
    pages: results.find((r) => r.target === 'print')?.pages ?? null,
    complete: files.filter((f) => !isPart(f)).every((f) => stillFinal(root, f)),
    chapters: files.map((f) => ({ path: f.path, stage: f.stage, fingerprint: snapshot(root, f.text) })),
    tool: io.version,
    typst: io.programs.version('typst'),
    pandoc: io.programs.version('pandoc'),
    targets,
  };
  addRelease(root, done);
  record(root, io, { action: 'release', target: 'book', shop, edition: done.edition });
  return done;
}

export interface ShopState {
  shop: Shop;
  release?: Release;
  changed: boolean;
}

// @tg: implements:: [[openspec:release-record#State per shop]]
export function shopStates(root: string, shops: Shop[]): ShopState[] {
  const files = bookFiles(root);
  return shops.map((shop) => {
    const last = lastRelease(root, shop);
    const changed =
      last !== undefined &&
      (files.length !== last.chapters.length ||
        files.some((f) => {
          const then = last.chapters.find((c) => c.path === f.path);
          return !then || fingerprint(root, f.text, then.fingerprint.split(':')[0]) !== then.fingerprint;
        }));
    return { shop, release: last, changed };
  });
}
