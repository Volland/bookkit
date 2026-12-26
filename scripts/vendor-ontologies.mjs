// Copy the four book ontologies from a tagged Typed Graph release into template/, byte for byte,
// and record their hashes. Usage: node scripts/vendor-ontologies.mjs <typedgraph repo> [tag]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const repo = process.argv[2];
const tag = process.argv[3] ?? '0.45.0';
if (!repo) throw new Error('usage: vendor-ontologies.mjs <typedgraph repo> [tag]');
const git = (...args) => execFileSync('git', ['-C', resolve(repo), ...args], { maxBuffer: 1 << 25 });
const root = resolve(import.meta.dirname, '..');
const files = {};
for (const name of ['core', 'manuscript', 'zettelkasten', 'techbook']) {
  const listed = git('ls-tree', '-r', '--name-only', tag, `ontologies/${name}`).toString().split('\n');
  for (const src of listed) {
    const m = /^ontologies\/[^/]+\/(Types|Templates)\/(.+)$/.exec(src);
    if (!m) continue;
    const dest = `${m[1]}/${m[2]}`;
    const body = git('show', `${tag}:${src}`);
    mkdirSync(dirname(join(root, 'template', dest)), { recursive: true });
    writeFileSync(join(root, 'template', dest), body);
    files[dest] = { source: src, sha256: createHash('sha256').update(body).digest('hex') };
  }
}
rmSync(join(root, 'template', 'ontology.lock.json'), { force: true });
writeFileSync(join(root, 'template', 'ontology.lock.json'), JSON.stringify({ tag, files }, null, 2) + '\n');
console.log(`vendored ${Object.keys(files).length} files from ${tag}`);
