// The config of a new book: every setting with its default, and one line saying what it is.
import { Document, visit } from 'yaml';
import { isField, shapeFor, type Shape } from '../config.js';
import { flowOf } from '../flows/index.js';

const NOTES: Record<string, string> = {
  type: 'the kind of book: its stages and reviews; change it with `book setup`',
  publisher: 'who publishes it: format, outputs and the last stages; change it with `book setup`',
  author: 'your profile in ~/.config/bookkit/profiles/',
  promise: 'what the reader can do after the book, in one sentence',
  layout: 'used by the print build and the cover; layout.cover and layout.wrap name finished cover files',
  publication: 'the copyright page reads these; one ISBN per format',
  styles: 'in order; a later style overrides a limit of an earlier one',
  audiences: 'notes in audiences/; exactly one of them is primary',
  packs: 'private rules besides those of the publisher; change it with `book pack use` and `book pack drop`',
  workflow: 'who does each review; change it with `book setup`',
  reviewers: 'the people who review; editor_format is what an outside editor gets',
  limits: 'agent cost in dollars per command and per month, 0 for none; runs limits runs of unknown cost',
  agents: 'the model of each role: claude, claude/<model> or ollama/<model>; ollama.context limits the memory of a local model, in tokens',
  shops: 'leanpub, kdp or both',
  early_access: 'sell while writing; needs leanpub',
  gates: 'limits the gates read; code_columns 0 follows the page size',
  versions: 'the layout programs the book is built with; `book upgrade` changes them',
  build: 'running_title, contents entries to skip, code syntaxes, block labels',
  answered: 'setup groups already answered',
};

const defaults = (shape: Shape): Record<string, unknown> =>
  Object.fromEntries(Object.entries(shape).map(([k, f]) => [k, isField(f) ? structuredClone(f.def) : defaults(f)]));

/** `values` are dotted paths that replace defaults. */
export function configText(values: Record<string, unknown>): string {
  const config = defaults(shapeFor(flowOf({ type: values.type as string | undefined, publisher: values.publisher as string | undefined })));
  for (const [path, value] of Object.entries(values)) {
    const keys = path.split('.');
    let at = config;
    for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
    at[keys.at(-1)!] = value;
  }
  return Object.entries(config)
    .map(([key, value]) => `${NOTES[key] ? `# ${NOTES[key]}\n` : ''}${section(key, value)}`)
    .join('');
}

/** Lists stay on one line, everything else is a block. */
function section(key: string, value: unknown): string {
  const doc = new Document({ [key]: value });
  visit(doc, { Seq: (_, node) => void (node.flow = true) });
  return doc.toString({ lineWidth: 0, flowCollectionPadding: false });
}
