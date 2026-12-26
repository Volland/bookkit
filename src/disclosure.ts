// What KDP asks to be declared: text and images an AI tool made. Every answer comes from a record;
// a missing record leaves the answer open instead of guessing.
import type { Config } from './config.js';
import { records } from './cover/record.js';
import { figureNames, figureNote } from './diagrams/figures.js';
import { isStaged, stagedFiles } from './gates.js';
import { originOf } from './review/store.js';

export interface Answer {
  /** `null` while a record is missing and nothing recorded says yes. */
  value: 'yes' | 'no' | null;
  made: string[];
  missing: string[];
}

const answer = (made: string[], missing: string[]): Answer => ({ value: made.length ? 'yes' : missing.length ? null : 'no', made, missing });

export function aiText(root: string): Answer {
  const files = stagedFiles(root).filter(isStaged);
  return answer(
    files.filter((f) => originOf(f) === 'ai-generated').map((f) => f.id),
    files.filter((f) => !originOf(f)).map((f) => `the origin of ${f.id} (book origin ${f.id} --set author)`),
  );
}

export function aiImages(root: string, config?: Config): Answer {
  const made: string[] = [];
  const missing: string[] = [];
  const all = records(root);
  // For KDP only the covers that are uploaded there count.
  const covers = config && [config.kdp.editions.includes('paperback') && ('wrap' as const), config.kdp.editions.includes('kindle') && ('kindle' as const)].filter((f) => f !== false);
  for (const [format, e] of Object.entries(all).filter(([f]) => !covers || covers.includes(f as 'wrap' | 'kindle'))) {
    if (e.ai) made.push(`${format} cover: ${e.ai.service}, model ${e.ai.model}${e.ai.date ? `, ${e.ai.date}` : ''}${e.ai.prompt ? `; prompt: ${e.ai.prompt}` : ''}`);
    else if (e.made === 'imported' && !e.noAi) missing.push(`how the imported ${format} cover was made (book cover import <file> --for ${format} --ai-art <service>, or none)`);
  }
  for (const format of covers ?? []) if (!all[format]) missing.push(`the record of the ${format} cover (book cover build or import)`);
  for (const name of figureNames(root)) {
    const origin = figureNote(root, name)?.origin;
    if (origin === 'ai-generated') made.push(`figure ${name}`);
    else if (!origin) missing.push(`the origin of figure ${name} (run book figures)`);
  }
  return answer(made, missing);
}

const lines = (label: string, a: Answer): string[] => [
  `AI-generated ${label}: ${a.value === 'yes' ? 'yes' : a.value === 'no' ? 'none recorded' : 'not answered'}`,
  ...a.made.map((m) => `- ${m}`),
  ...(a.value === null ? a.missing.map((m) => `- missing: ${m}`) : []),
];

// @tg: implements:: [[openspec:covers#How the cover was made]]
export function disclosure(root: string): string {
  return ['# AI content, for the KDP questions', '', ...lines('images', aiImages(root)), '', ...lines('text', aiText(root)), ''].join('\n');
}
