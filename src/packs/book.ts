// The packs of one book: which it uses, and which version of each it was last brought in step with.
import { syncRoles } from '../agents/roles.js';
import { editConfig, loadConfig, requireConfig } from '../config.js';
import { history, record } from '../history.js';
import { BookError, EXIT, type Io } from '../io.js';
import { keepPrivate } from './private.js';
import { requireInstalled } from './packs.js';
import { packsIn, type Pack } from './registry.js';

const recorded = (root: string, name: string) => history(root).filter((e) => e.action === 'pack' && e.pack === name).at(-1);

/** Packs that changed since the book recorded them, or were never recorded. */
const changed = (root: string): Pack[] => packsIn(root).filter((p) => recorded(root, p.name)?.fingerprint !== p.fingerprint);

// @tg: implements:: [[openspec:private-packs#Version of a pack]]
export function recordPacks(root: string, io: Io): string[] {
  return changed(root).map((p) => {
    record(root, io, { action: 'pack', target: 'book', pack: p.name, version: p.version, fingerprint: p.fingerprint, reason: `${p.name} ${p.version}` });
    return `recorded the pack ${p.name} ${p.version}`;
  });
}

export const packChanges = (root: string): string[] =>
  changed(root).map((p) => {
    const was = recorded(root, p.name);
    return `the pack ${p.name} ${p.version} ${was ? `is not the one this book recorded (${String(was.version)})` : 'is not recorded yet'}; run \`book sync\``;
  });

/** Role files, the record and the private files, after a change of the packs. */
export function syncPacks(root: string, io: Io): string[] {
  const roles = syncRoles(root, io, requireConfig(root));
  const hidden = keepPrivate(root);
  return [...roles.saved, ...recordPacks(root, io), ...(hidden ? ['files that hold its text are now excluded from Git on this computer'] : [])];
}

export function usePack(root: string, io: Io, name: string): string[] {
  const pack = requireInstalled(name);
  if (pack.problems.length) throw new BookError(`the pack ${name} cannot be used: ${pack.problems.join('; ')}`, EXIT.problem);
  const config = requireConfig(root);
  if (packsIn(root).some((p) => p.name === name)) return [`this book uses ${name} already`, ...syncPacks(root, io)];
  editConfig(root, [['packs', [...config.packs, name]]]);
  const styles = pack.styles.filter((s) => !config.styles.includes(s));
  return [`this book uses ${name} ${pack.version}`, ...syncPacks(root, io), ...(styles.length ? [`its ${styles.length > 1 ? 'styles are' : 'style is'} not in force: add ${styles.map((s) => `\`${s}\``).join(', ')} to \`styles\` in book.config.yaml`] : [])];
}

/** Works without the pack on this computer, since dropping it is one way out of that. */
export function dropPack(root: string, io: Io, name: string): string[] {
  const { config } = loadConfig(root);
  if (config.publisher === name) throw new BookError(`${name} is the publisher of this book; change it with \`book setup\``, EXIT.problem);
  if (!config.packs.includes(name)) throw new BookError(`this book does not use ${name}`, EXIT.problem);
  const styles = packsIn(root).find((p) => p.name === name)?.styles.filter((s) => config.styles.includes(s)) ?? [];
  if (styles.length) throw new BookError(`\`styles\` in book.config.yaml names ${styles.join(', ')} of this pack; take that out first`, EXIT.problem);
  editConfig(root, [['packs', config.packs.filter((p) => p !== name)]]);
  const { errors } = loadConfig(root);
  return [`this book no longer uses ${name}`, ...(errors.length ? [] : syncPacks(root, io))];
}
