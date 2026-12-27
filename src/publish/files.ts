// A generated file the author edited is never replaced: the new version lands beside it.
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { BookError, EXIT } from '../io.js';
import { readIf, write } from '../project.js';

const RECORD = '.book/publish.json';
const sha = (s: string): string => createHash('sha256').update(s).digest('hex').slice(0, 16);

export type Put = 'written' | 'same' | 'proposal';

// @tg: implements:: [[openspec:leanpub-kit#Book page texts]]
export function putGenerated(root: string, rel: string, text: string): Put {
  const made = JSON.parse(readIf(root, RECORD) ?? '{}') as Record<string, string>;
  const now = readIf(root, rel);
  if (now === text) return 'same';
  if (now !== null && made[rel] !== sha(now)) {
    write(root, proposalOf(rel), text);
    return 'proposal';
  }
  write(root, rel, text);
  made[rel] = sha(text);
  write(root, RECORD, `${JSON.stringify(made, null, 2)}\n`);
  return 'written';
}

export const proposalOf = (rel: string): string => rel.replace(/(\.\w+)$/, '.proposal$1');

/** Put the proposal in the place of the file it was written beside. */
export function takeProposal(root: string, rel: string, how: string): void {
  const text = readIf(root, proposalOf(rel));
  if (text === null) throw new BookError(`no proposal in ${proposalOf(rel)}; \`${how}\` writes one. Nothing changed`, EXIT.problem);
  write(root, rel, text);
  rmSync(join(root, proposalOf(rel)));
}
