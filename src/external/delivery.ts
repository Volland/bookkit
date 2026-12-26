// How a file for an outside reader is made, read back and answered. The publisher names the adapter,
// because some make the file with a build of their own.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { flowOf } from '../flows/index.js';
import { BookError, EXIT, type Io } from '../io.js';
import { answerPdf, readMarks, requireEddie } from './eddie.js';

export type FileKind = 'pdf' | 'docx';

export interface Delivery {
  name: string;
  /** The files it can make. */
  kinds: FileKind[];
  /** Write the text as a file; the ending of `out` says which. */
  make(root: string, io: Io, text: string, out: string): void;
  /** Stop before any work when marked files cannot be read. */
  requireReader(io: Io): void;
  marks: typeof readMarks;
  answer: typeof answerPdf;
}

/** Word or PDF through Pandoc (and Typst for PDF); Eddie Doc reads the marks. */
const pandoc: Delivery = {
  name: 'pandoc',
  kinds: ['pdf', 'docx'],
  make(root, io, text, out) {
    const needed = out.endsWith('.pdf') ? ['pandoc', 'typst'] : ['pandoc'];
    const missing = needed.filter((p) => io.programs.version(p) === null);
    if (missing.length) throw new BookError(`${missing.join(' and ')} not installed`, EXIT.failed);
    mkdirSync(dirname(out), { recursive: true });
    const args = ['-f', 'markdown-citations', '-o', out, '--resource-path', `${join(root, 'manuscript')}:${join(root, 'manuscript', 'images')}`];
    // Pandoc's Typst template needs a font named; this one is built into Typst.
    if (out.endsWith('.pdf')) args.push('--pdf-engine=typst', '-V', 'mainfont=Libertinus Serif');
    execFileSync('pandoc', args, { input: text, env: io.env, stdio: ['pipe', 'ignore', 'pipe'] });
  },
  requireReader: requireEddie,
  marks: readMarks,
  answer: answerPdf,
};

export const DELIVERIES: Record<string, Delivery> = { pandoc };

export const deliveryOf = (config: { type?: string; publisher?: string }): Delivery => DELIVERIES[flowOf(config).publisher.delivery] ?? pandoc;
