// A new edition: only the named chapters go back to draft, and every record of the old one stays.
import { bookStage } from '../check.js';
import { editConfig, requireConfig } from '../config.js';
import { bookStages, FIRST_BOOK_STAGE, flowOf } from '../flows/index.js';
import { BookError, EXIT, requireAuthor, today, type Io } from '../io.js';
import { record } from '../history.js';
import { withLock } from '../lock.js';
import { setFront } from '../markdown.js';
import { BOOK_NOTE, read, requireFile, write } from '../project.js';

// @tg: implements:: [[openspec:release-record#Second edition]]
export async function newEdition(root: string, io: Io, refs: string[]): Promise<{ edition: number; chapters: string[] }> {
  const stage = bookStage(root);
  const last = bookStages(flowOf(requireConfig(root)).publisher).at(-1)!;
  if (stage !== last) throw new BookError(`a new edition starts from a ${last} book, and this one is in ${stage}; to change a chapter use \`book back <chapter> --reason "..."\``, EXIT.problem);
  if (!refs.length) throw new BookError('usage: book edition new --chapters <chapter>,<chapter>');
  const files = refs.map((ref) => requireFile(root, ref));
  const edition = requireConfig(root).publication.edition + 1;
  await requireAuthor(io, `Start edition ${edition} and return ${files.map((f) => f.id).join(', ')} to draft?`, `book edition new --chapters ${refs.join(',')}`);
  return withLock(root, io, 'book edition new', () => {
    editConfig(root, [['publication.edition', edition]]);
    for (const f of files) {
      write(root, f.path, setFront(read(root, f.path), { stage: 'draft', gate: 'passed', gate_checked: today(io) }));
      record(root, io, { action: 'edition', target: f.path, from: f.stage, to: 'draft', edition });
    }
    write(root, BOOK_NOTE, setFront(read(root, BOOK_NOTE), { stage: FIRST_BOOK_STAGE, gate: 'passed', gate_checked: today(io) }));
    record(root, io, { action: 'edition', target: 'book', from: stage, to: FIRST_BOOK_STAGE, edition });
    return { edition, chapters: files.map((f) => f.id) };
  });
}
