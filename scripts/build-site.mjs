// Builds the website into _site/: the pages in site/ plus docs/*.md rendered by pandoc.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '_site');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of ['index.html', 'styles.css', 'kit.svg', 'favicon.svg']) copyFileSync(join(root, 'site', f), join(out, f));

const links = join(out, 'links.lua');
writeFileSync(links, 'function Link(a) a.target = a.target:gsub("^([%w-]+)%.md", "%1.html"); return a end\n');
for (const page of ['write-a-book', 'reader-and-style', 'leanpub', 'guide', 'workflows', 'packs', 'proposal', 'how-it-works']) {
  execFileSync('pandoc', [
    join(root, 'docs', `${page}.md`),
    '--from=gfm', '--to=html5', '--no-highlight',
    `--template=${join(root, 'site', 'page.html')}`,
    `--lua-filter=${links}`,
    `--metadata=pagetitle:${{ 'write-a-book': 'Write a book, step by step', 'reader-and-style': 'Your reader and your style', leanpub: 'A Leanpub book in a minute', guide: 'Setup guide', workflows: 'Workflows', packs: 'Private packs', proposal: 'A book proposal', 'how-it-works': 'How it works' }[page]}`,
    '-o', join(out, `${page}.html`),
  ]);
}
rmSync(links);
writeFileSync(join(out, '.nojekyll'), '');
console.log(`site built in ${out}`);
