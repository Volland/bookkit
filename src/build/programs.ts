// The outside programs a build needs, and the versions a book records.
import { BookError, type Io } from '../io.js';
import type { Config } from '../config.js';
import { formatsFor } from '../editions.js';
import { releases } from '../releases.js';
import { usesService } from '../agents/models.js';
import { shopsOf, usesAgents } from '../flows/index.js';
import { WORKFLOWS } from '../flows/workflows.js';

export interface Program {
  name: string;
  purpose: string;
  install: string;
  needed(config: Config): boolean;
}

export const PROGRAMS: Program[] = [
  { name: 'pandoc', purpose: 'turns Markdown into Typst and EPUB', install: 'brew install pandoc', needed: () => true },
  { name: 'typst', purpose: 'lays out the PDF files and placeholder covers', install: 'brew install typst', needed: () => true },
  { name: 'claude', purpose: 'runs the agent stages (Claude Code)', install: 'npm install -g @anthropic-ai/claude-code', needed: (c) => usesAgents(c) && usesService(c, 'claude') },
  { name: 'ollama', purpose: 'runs agent roles on a local model', install: 'see https://ollama.com/download', needed: (c) => usesService(c, 'ollama') },
  { name: 'eddie', purpose: 'reads the marks an editor puts in a PDF or Word file (Eddie Doc 1.5.0 or newer)', install: 'see https://github.com/Volland/eddie-doc', needed: (c) => Boolean(WORKFLOWS[c.workflow.name]?.editor) },
  { name: 'epubcheck', purpose: 'validates the EPUB; production of a Kindle edition needs it', install: 'brew install epubcheck', needed: (c) => formatsFor({ ...c, shops: shopsOf(c) }).some((n) => n.target === 'epub') },
];

// @tg: implements:: [[openspec:book-setup#Programs named at setup]]
export function programList(io: Io, config: Config): { text: string[]; missing: Program[] } {
  const missing: Program[] = [];
  const text = PROGRAMS.map((p) => {
    const version = io.programs.version(p.name);
    const needed = p.needed(config);
    if (needed && version === null) missing.push(p);
    const state = version === null ? `not installed (${p.install})` : `installed ${version}`;
    return `${p.name}: ${p.purpose}; ${needed ? 'needed' : 'not needed'} by the current choices; ${state}`;
  });
  return { text, missing };
}

/** Stop before anything is written when a program a target needs is missing. */
export function checkPrograms(io: Io, targets: string[]): void {
  const needed = new Set<string>();
  for (const t of targets) {
    if (t === 'leanpub') continue;
    needed.add('typst');
    needed.add('pandoc');
  }
  const missing = PROGRAMS.filter((p) => needed.has(p.name) && io.programs.version(p.name) === null);
  if (missing.length) throw new BookError(missing.map((p) => `${p.name} is not installed: ${p.install}`).join('\n'));
}

/** A different layout program changes line breaks: warn, and stop once the book has a release. */
// @tg: implements:: [[openspec:engine-versioning#Pinned layout programs]]
export function checkVersions(root: string, io: Io, config: Config): string[] {
  const out: string[] = [];
  for (const name of ['typst', 'pandoc'] as const) {
    const recorded = config.versions[name];
    const installed = io.programs.version(name);
    if (!recorded || installed === null || installed === recorded) continue;
    const message = `this book is built with ${name} ${recorded} and ${name} ${installed} is installed; install ${recorded}, or run \`book upgrade\` to move the book to ${installed}`;
    if (releases(root).length) throw new BookError(message, 1);
    out.push(message);
  }
  return out;
}
