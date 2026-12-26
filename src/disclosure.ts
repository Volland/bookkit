// What KDP asks to be declared: text and images an AI tool made.
import { records } from './cover/record.js';
import { figureNames, figureNote } from './diagrams/figures.js';
import { bookFiles } from './project.js';
import { originOf } from './review/store.js';

// @tg: implements:: [[openspec:covers#How the cover was made]]
export function disclosure(root: string): string {
  const covers = Object.entries(records(root)).flatMap(([format, e]) => (e.ai ? [`- ${format} cover: ${e.ai.service}, model ${e.ai.model}${e.ai.date ? `, ${e.ai.date}` : ''}${e.ai.prompt ? `; prompt: ${e.ai.prompt}` : ''}`] : []));
  const figures = figureNames(root).filter((n) => figureNote(root, n)?.origin === 'ai-generated').map((n) => `- figure ${n}`);
  const text = bookFiles(root).filter((f) => f.exists && originOf(f) === 'ai-generated').map((f) => `- ${f.id}`);
  const images = [...covers, ...figures];
  return [
    '# AI content, for the KDP questions',
    '',
    `AI-generated images: ${images.length ? 'yes' : 'none recorded'}`,
    ...images,
    '',
    `AI-generated text: ${text.length ? 'yes' : 'none recorded'}`,
    ...text,
    '',
  ].join('\n');
}
