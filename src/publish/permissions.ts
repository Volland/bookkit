// Text, code and pictures borrowed from a source need leave to be printed.
import { parseEdges } from '../markdown.js';
import { read, walk } from '../project.js';

const CLEARED = ['granted', 'not-needed'];
/** Folders whose notes are not part of what gets printed. */
const DIRS = ['manuscript', 'figures', 'notes', 'code', 'resources'];

/** Every borrowed item that is neither granted nor free to print. */
export function permissionProblems(root: string): string[] {
  return DIRS.flatMap((dir) => walk(root, dir, '.md')).flatMap((file) =>
    parseEdges(read(root, file))
      .filter((e) => e.name === 'borrows_from' && !CLEARED.includes(String((e.props as { permission?: unknown } | undefined)?.permission ?? '')))
      .map((e) => {
        const state = String((e.props as { permission?: unknown } | undefined)?.permission ?? '');
        return `${file} borrows from ${e.target} and its permission is ${state || 'not recorded'}; it must be granted or not-needed`;
      }),
  );
}
