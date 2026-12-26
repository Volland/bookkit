// The only module that knows how `tg` is called and what it prints.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { BookError } from './io.js';

let bin: string | undefined;

export function tgBin(): string {
  if (bin) return bin;
  const require = createRequire(import.meta.url);
  // The package exports no path to its package.json, so look for it along the resolution paths.
  for (const base of require.resolve.paths('@typedgraph/cli') ?? []) {
    const candidate = join(base, '@typedgraph', 'cli', 'dist', 'tg.mjs');
    try {
      require('node:fs').accessSync(candidate);
      return (bin = candidate);
    } catch {
      /* try the next folder */
    }
  }
  void dirname;
  throw new BookError('the @typedgraph/cli dependency is not installed');
}

function run(root: string, args: string[]): string {
  const r = spawnSync(process.execPath, [tgBin(), '--no-color', '--dir', root, '--json', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (!r.stdout?.trim().startsWith('{')) throw new BookError(`tg ${args[0]} failed: ${(r.stderr || r.stdout || String(r.error)).trim()}`);
  return r.stdout;
}

export interface Row {
  [column: string]: unknown;
}

export function cypher(root: string, query: string): Row[] {
  const out = JSON.parse(run(root, ['cypher', query])) as { columns: { name: string }[]; rows: unknown[][] };
  return out.rows.map((row) => Object.fromEntries(out.columns.map((c, i) => [c.name, row[i]])));
}

export interface GraphFinding {
  code: string;
  level: 'error' | 'warn';
  file: string;
  line?: number;
  message: string;
}

/** Broken links and ontology violations. A plain `[[link]]` in prose is allowed. */
export function graphFindings(root: string): GraphFinding[] {
  type Raw = { path?: string; file?: string; line?: number; code?: string; kind?: string; edge?: string; message: string };
  const links = JSON.parse(run(root, ['check'])) as { findings: Raw[]; warnings: Raw[] };
  const onto = JSON.parse(run(root, ['ontology', 'check'])) as { findings: Raw[] };
  return [
    ...[...links.findings, ...links.warnings].map((f) => ({
      code: f.code ?? 'graph',
      level: 'error' as const,
      file: f.path ?? f.file ?? '',
      line: f.line,
      message: f.message,
    })),
    ...onto.findings
      .filter((f) => !(f.kind === 'unknown-edge' && f.edge === 'links_to'))
      .map((f) => ({ code: `ontology-${f.kind ?? 'violation'}`, level: 'error' as const, file: f.file ?? '', line: f.line, message: f.message })),
  ];
}

/** Paths of the notes that carry a label. */
export function nodesWith(root: string, label: string): string[] {
  return cypher(root, `MATCH (n:${label}) RETURN n.path`)
    .map((r) => String(r['n.path']))
    .filter((p) => p !== 'null');
}
