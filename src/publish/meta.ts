// The facts that appear in several shops, filled from the config and the stages by code.
import { parse as parseYaml, stringify } from 'yaml';
import { slug } from '../build/index.js';
import type { Config } from '../config.js';
import type { Io } from '../io.js';
import { loadProfile } from '../profiles.js';
import { bookFiles, readIf, type BookFile } from '../project.js';
import { stillFinal } from '../history.js';

export interface Metadata {
  title: string;
  subtitle: string;
  slug: string;
  language: string;
  contributors: string[];
  categories: string[];
  keywords: string[];
  progress: number;
  edition: number;
}

export const chaptersOf = (root: string): BookFile[] => bookFiles(root).filter((f) => f.exists && (f.role === 'chapter' || f.role === 'introduction'));

/** Chapters that are final, in percent of all chapters. */
export function progress(root: string): number {
  const all = chaptersOf(root);
  return all.length ? Math.round((100 * all.filter((f) => stillFinal(root, f)).length) / all.length) : 0;
}

export const headingOf = (f: BookFile): string => /^# (.*)$/m.exec(f.text)?.[1]?.replace(/\s*\{[^}]*\}\s*$/, '') ?? f.id;

// @tg: implements:: [[openspec:leanpub-kit#Metadata]]
export function metadata(root: string, io: Io, config: Config): Metadata {
  return {
    title: config.title,
    subtitle: config.subtitle,
    slug: slug(config.title),
    language: config.language,
    contributors: [loadProfile(io, config.author).name, ...config.publication.contributors],
    categories: config.publication.categories,
    keywords: config.publication.keywords,
    progress: progress(root),
    edition: config.publication.edition,
  };
}

export const metadataText = (m: Metadata): string => stringify(m, { lineWidth: 0 });

const SHARED = ['title', 'subtitle', 'slug', 'language', 'contributors', 'categories', 'keywords', 'edition'] as const;
export const METADATA_FILES = ['leanpub/metadata.yaml', 'dist/kdp/upload/metadata.yaml'];

/** Every place that states a fact of the book must state the same one. */
export function metadataProblems(root: string, io: Io, config: Config): string[] {
  const want = metadata(root, io, config) as unknown as Record<string, unknown>;
  const out: string[] = [];
  const show = (v: unknown) => JSON.stringify(v);
  for (const file of METADATA_FILES) {
    const text = readIf(root, file);
    if (text === null) continue;
    const have = (parseYaml(text) ?? {}) as Record<string, unknown>;
    for (const key of SHARED) {
      if (show(have[key] ?? '') !== show(want[key])) out.push(`${file} has ${key} ${show(have[key] ?? '')} and the book has ${show(want[key])}`);
    }
  }
  const builds = JSON.parse(readIf(root, '.book/builds.json') ?? '{}') as Record<string, { title?: string; subtitle?: string }>;
  for (const [target, b] of Object.entries(builds)) {
    for (const key of ['title', 'subtitle'] as const) {
      if (b[key] !== undefined && b[key] !== config[key]) out.push(`the last ${target} build has ${key} ${show(b[key])} and the book has ${show(config[key])}; build it again`);
    }
  }
  return out;
}
