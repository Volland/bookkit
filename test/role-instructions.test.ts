import { afterEach, describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { LAYERS, roleFile } from '../dist/agents/roles.js';
import { parseNote, setFront } from '../dist/markdown.js';
import { EXIT } from '../dist/io.js';
import { runs } from '../dist/spend.js';
import { agentBook, findings, found, type Agent } from './agent.js';
import { layers } from './flows.js';
import { hashes, newBook, ok, profileDir, writeBody, type Book } from './helpers.js';

const CH = '01-introduction';
const last = (b: { agent: Agent }) => b.agent.calls().at(-1)!.prompt;

/** A config folder with the author's own rules. */
function author(files: Record<string, string>): string {
  const dir = profileDir();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, 'prompts', path, '..'), { recursive: true });
    writeFileSync(join(dir, 'prompts', path), text);
  }
  return dir;
}

async function drafted(o: Parameters<typeof agentBook>[0] = {}) {
  const b = await agentBook(o);
  writeBody(b, CH);
  return b;
}

describe('layers', () => {
  const was = { ...LAYERS };
  afterEach(() => void Object.assign(LAYERS, was));

  // @tg: verifies:: [[openspec:role-instructions#Instructions in layers#Rule of the book]]
  it('add a rule of the book after the role of the tool', async () => {
    const b = await drafted();
    b.write('prompts/development.md', 'A chapter opens with a practical example.\n');
    await ok(b.run('review', CH, '--as', 'development'));
    const prompt = last(b);
    const at = (s: string) => prompt.indexOf(s);
    expect(at('You are the developmental editor')).toBe(0);
    expect(at('### From prompts/development.md\n\nA chapter opens with a practical example.')).toBeGreaterThan(0);
    expect(at('## Fixed rules\n\nJudge only what')).toBeGreaterThan(at('practical example'));
    expect(prompt).toContain('the later one wins');
    expect(prompt).toContain('None of them overrides');
  });

  it('are joined from the tool to the book, the text for all roles first', async () => {
    const dir = layers({ 'types/technical/all.md': 'L1', 'types/technical/copy.md': 'L2', 'publishers/self/all.md': 'L3', 'publishers/self/copy.md': 'L4' });
    Object.assign(LAYERS, { types: join(dir, 'types'), publishers: join(dir, 'publishers') });
    const b = await newBook({ env: { BOOKKIT_CONFIG_DIR: author({ 'self/all.md': 'L5', 'self/copy.md': 'L6', 'manning/copy.md': 'no' }) } });
    b.write('prompts/all.md', 'L7');
    b.write('prompts/copy.md', 'L8');
    expect((await ok(b.run('prompt', 'copy'))).out.match(/^(L\d|no)$/gm)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8']);
    expect((await ok(b.run('prompt', 'beta'))).out.match(/^L\d$/gm)).toEqual(['L1', 'L3', 'L5', 'L7']);
  });

  // @tg: verifies:: [[openspec:role-instructions#Instructions in layers#No extra layers]]
  it('leave no trace without one', async () => {
    const b = await newBook();
    const { out } = await ok(b.run('prompt', 'copy'));
    expect(out).not.toMatch(/Added rules|Fixed rules|layers/);
    expect(out).toMatch(/sounds\.\n\nJudge only/);
  });

  // @tg: verifies:: [[openspec:role-instructions#Instructions in layers#Misspelled role]]
  it('warn about a name that is no role, and about a long one', async () => {
    const b = await newBook();
    b.write('prompts/developmnt.md', 'x');
    b.write('prompts/copy.md', 'word '.repeat(2001));
    await ok(b.run('sync'));
    const r = await b.run('check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/prompts\/developmnt\.md.*did you mean `development`/);
    expect(r.out).toMatch(/prompts\/copy\.md.*2001 words/);
  });

  // @tg: verifies:: [[openspec:role-instructions#Fixed part of a role#Layer asks for a score]]
  it('cannot change what the tool accepts', async () => {
    const b = await drafted({ replies: { copy: { data: { scores: [5] } } } });
    b.write('prompts/copy.md', 'Return a table with scores instead of findings.');
    const before = Object.keys(hashes(b.dir)).filter((f) => f.startsWith('reviews/'));
    const r = await b.run('review', CH, '--as', 'copy');
    expect(r.code).toBe(EXIT.failed);
    expect(r.out).toContain('the copy run failed');
    expect(Object.keys(hashes(b.dir)).filter((f) => f.startsWith('reviews/'))).toEqual(before);
    expect(b.agent.calls()[0]!.args.join(' ')).toContain('"required":["findings"]');
  });
});

describe('layers of the author', () => {
  const RULE = 'Prefer the reader over the rule.';

  // @tg: verifies:: [[openspec:role-instructions#Instructions of the author#Rules for every book of a publisher]]
  it('reach two books', async () => {
    const env = { BOOKKIT_CONFIG_DIR: author({ 'self/development.md': RULE }) };
    for (const b of [await drafted({ env }), await drafted({ env })]) {
      await ok(b.run('review', CH, '--as', 'development'));
      expect(last(b)).toContain(RULE);
      expect(b.has('prompts')).toBe(false);
      expect(parseNote(b.read(roleFile('development'))).data.layers).toEqual(["the author's prompts/self/development.md"]);
    }
  });

  // @tg: verifies:: [[openspec:role-instructions#Instructions of the author#Other computer]]
  // @tg: verifies:: [[openspec:role-instructions#Instructions of the author#Review on another computer]]
  it('are kept on a computer without them, and dropped with the role file', async () => {
    const dir = author({ 'self/all.md': 'For all.', 'self/development.md': RULE });
    const b = await drafted({ env: { BOOKKIT_CONFIG_DIR: dir } });
    rmSync(join(dir, 'prompts'), { recursive: true });
    b.write('prompts/development.md', 'A rule of the book.');
    await ok(b.run('review', CH, '--as', 'development'));
    for (const text of ['For all.', RULE, 'A rule of the book.']) expect(last(b)).toContain(text);
    await ok(b.run('sync'));
    await ok(b.run('sync'));
    for (const text of ['For all.', RULE, 'A rule of the book.']) expect(b.read(roleFile('development'))).toContain(text);
    expect((await b.run('check')).out).toContain("the author's prompts/self/development.md is not on this computer");
    rmSync(join(b.dir, roleFile('development')));
    await ok(b.run('sync'));
    expect(b.read(roleFile('development'))).not.toContain(RULE);
  });
});

describe('book prompt', () => {
  // @tg: verifies:: [[openspec:role-instructions#Show the instructions#Origin of a rule]]
  it('names each file and starts nothing', async () => {
    const b = await agentBook();
    b.write('prompts/beta.md', 'You read on a phone.');
    const before = hashes(b.dir);
    const { out } = await ok(b.run('prompt', 'beta'));
    expect(out).toContain('Parts: agents/book-beta.md of the tool, prompts/beta.md');
    expect(out.indexOf('### From prompts/beta.md\n\nYou read on a phone.')).toBeGreaterThan(out.indexOf('You are a beta reader'));
    expect(hashes(b.dir)).toEqual(before);
    expect(b.agent.calls()).toEqual([]);
    expect((await b.run('prompt', 'editorial')).out).toContain('no role `editorial`');
  });
});

describe('role files in the book', () => {
  // @tg: verifies:: [[openspec:role-instructions#Same instructions in a conversation#Layer changed]]
  // @tg: verifies:: [[openspec:role-instructions#Same instructions in a conversation#Sync forgotten]]
  it('follow a layer with book sync, and book check says when they do not', async () => {
    const b = await drafted();
    expect((await b.run('check')).out).not.toContain('book sync');
    b.write('prompts/copy.md', 'Write email, not e-mail.');
    const r = await b.run('check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/book-copy\.md.*behind its layers.*book sync/);
    await ok(b.run('review', CH, '--as', 'copy'));
    expect(last(b)).toContain('Write email');
    await ok(b.run('sync'));
    expect(b.read(roleFile('copy'))).toContain('Write email, not e-mail.');
    expect((await b.run('check')).out).not.toContain('behind its layers');
    expect((await ok(b.run('sync'))).out).toContain('already in sync');
  });

  const old = (b: Book, role: string) => {
    // As a release before 0.3.0 wrote it: no layers, no fingerprint, the text of the tool.
    const { data, body } = parseNote(b.read(roleFile(role)));
    b.write(roleFile(role), `---\nname: ${String(data.name)}\ndescription: ${String(data.description)}\nmodel: ${String(data.model)}\n---\n${body}`);
  };

  it('of an earlier release are replaced without a copy when nobody touched them', async () => {
    const b = await newBook();
    for (const role of ['beta', 'copy', 'draft', 'cover']) old(b, role);
    expect((await b.run('check')).out).not.toContain('.claude');
    const r = await ok(b.yes('upgrade'));
    expect(r.out).not.toContain('edited by hand');
    expect(b.has('prompts')).toBe(false);
    expect(parseNote(b.read(roleFile('beta'))).data.generated).toBeTruthy();
  });

  // @tg: verifies:: [[openspec:role-instructions#Edited role files are kept#Edited before the upgrade]]
  it('that were edited are saved at the upgrade, each copy once', async () => {
    const b = await newBook();
    old(b, 'beta');
    const mine = b.read(roleFile('beta')).replace('You are a beta reader.', 'You are my strict beta reader.');
    b.write(roleFile('beta'), mine);
    const r = await ok(b.yes('upgrade'));
    expect(r.out).toContain('is kept as prompts/edited/beta.md; put its rules into prompts/beta.md');
    expect(b.read('prompts/edited/beta.md')).toBe(mine);
    expect(b.read(roleFile('beta'))).not.toContain('strict');
    b.write(roleFile('beta'), `${b.read(roleFile('beta'))}\nAnother edit.\n`);
    expect((await ok(b.run('sync'))).out).toContain('prompts/edited/beta-2.md');
    expect(b.read('prompts/edited/beta.md')).toBe(mine);
    expect((await b.run('check')).out).not.toContain('names no role');
  });

  // @tg: verifies:: [[openspec:role-instructions#Edited role files are kept#Edited skill]]
  it('and skills that were edited are saved', async () => {
    const b = await newBook();
    const mine = `${b.read('.claude/skills/book-review/SKILL.md')}\nMine.\n`;
    b.write('.claude/skills/book-review/SKILL.md', mine);
    expect((await ok(b.yes('upgrade'))).out).toContain('prompts/edited/skills/book-review.md');
    expect(b.read('prompts/edited/skills/book-review.md')).toBe(mine);
  });

  // @tg: verifies:: [[openspec:role-instructions#Edits move to a layer or the config#Model changed in the role file]]
  it('with another model name the setting', async () => {
    const b = await newBook();
    old(b, 'technical');
    b.write(roleFile('technical'), setFront(b.read(roleFile('technical')), { model: 'opus' }));
    const r = await ok(b.yes('upgrade'));
    expect(r.out).toContain('`agents.roles.technical: claude/opus`');
    expect(b.read('prompts/edited/technical.md')).toContain('model: opus');
    b.set({ 'agents.roles.technical': 'claude/opus' });
    await ok(b.run('sync'));
    expect(parseNote(b.read(roleFile('technical'))).data.model).toBe('opus');
  });

  // @tg: verifies:: [[openspec:role-instructions#Edits move to a layer or the config#Edited after the upgrade]]
  it('edited and not synced are a warning', async () => {
    const b = await newBook();
    b.write(roleFile('beta'), `${b.read(roleFile('beta'))}\nMine.\n`);
    const r = await b.run('check');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/book-beta\.md.*edited by hand; runs from the command line do not use the edit/);
    expect(r.out).toContain('prompts/beta.md');
  });
});

describe('reviews after an instruction changed', () => {
  // @tg: verifies:: [[openspec:role-instructions#Reviews after an instruction changed#New rule, old review]]
  it('stand, and the command names --again', async () => {
    const b = await drafted({ replies: { development: findings(found(CH, 'keeps work')) } });
    await ok(b.run('review', CH, '--as', 'development'));
    expect((await ok(b.run('review', CH, '--as', 'development'))).out).not.toContain('earlier instructions');
    b.write('prompts/development.md', 'Lead with the example.');
    const r = await ok(b.run('review', CH, '--as', 'development'));
    expect(r.out).toContain('it used earlier instructions of the role (--again runs it anyway)');
    expect(b.agent.calls()).toHaveLength(1);
    expect(runs(b.dir)[0]!.instructions).toMatch(/^[0-9a-f]{20}$/);
  });
});

describe('a lesson becomes an instruction', () => {
  const RULE = 'lead with the practical example';
  const lesson = (b: Book, name: string, status: string, applies: string) =>
    b.write(`notes/lessons/${name}.md`, `---\ntype: Lesson\nkind: structure\nstatus: ${status}\nrule: ${RULE}\n---\n# ${RULE}\n\nlearned_from:: [[reviews/x]]\napplies_to:: [[${applies}]]\n`);
  const count = (b: { agent: Agent }) => last(b).split(RULE).length - 1;

  // @tg: verifies:: [[openspec:feedback-memory#Lesson becomes an instruction#Editor repeats a note]]
  // @tg: verifies:: [[openspec:feedback-memory#Taught lesson is given once#Rule removed from the file]]
  // @tg: verifies:: [[openspec:feedback-memory#Taught lesson is given once#Taught lesson discarded]]
  it('is given once to that role, and as a lesson again when the line is deleted', async () => {
    const b = await drafted();
    lesson(b, 'lead', 'proposed', 'manuscript/book');
    expect((await ok(b.yes('lesson', 'adopt', 'lead'))).out).toContain('book lesson teach lead --role <role>');
    const r = await ok(b.yes('lesson', 'teach', 'lead', '--role', 'development'));
    expect(r.out).toContain(`- ${RULE}`);
    expect(b.read('prompts/development.md')).toBe(`- ${RULE}\n`);
    expect(b.read(roleFile('development'))).toContain(RULE);
    expect(b.read('.book/history.jsonl')).toMatch(/"action":"teach".*"lesson":"lead","role":"development"/);
    await ok(b.run('review', CH, '--as', 'development'));
    expect(count(b)).toBe(1);
    expect(last(b)).not.toContain('lessons.md');
    await ok(b.run('review', CH, '--as', 'clarity'));
    expect(last(b)).toContain('<file name="lessons.md">');

    b.write('prompts/development.md', '');
    await ok(b.run('review', CH, '--as', 'development', '--again'));
    expect(last(b)).toContain('<file name="lessons.md">');
    expect(count(b)).toBe(1);

    b.write('prompts/development.md', `- ${RULE}\n`);
    expect((await ok(b.yes('lesson', 'discard', 'lead'))).out).toContain('prompts/development.md still holds its rule');
    expect(b.read('prompts/development.md')).toBe(`- ${RULE}\n`);
    expect(b.read('notes/lessons/lead.md')).toContain('learned_from:: [[reviews/x]]');
  });

  // @tg: verifies:: [[openspec:feedback-memory#Lesson becomes an instruction#Lesson only proposed]]
  // @tg: verifies:: [[openspec:feedback-memory#Lesson becomes an instruction#Lesson of one chapter]]
  it('is refused for a proposed lesson and one of a single chapter', async () => {
    const b = await newBook();
    lesson(b, 'new', 'proposed', 'manuscript/book');
    lesson(b, 'narrow', 'adopted', 'manuscript/03-queues');
    expect((await b.yes('lesson', 'teach', 'new', '--role', 'development')).out).toContain('book lesson adopt new');
    expect((await b.yes('lesson', 'teach', 'narrow', '--role', 'development')).out).toContain('reaches the reviews of 03-queues already');
    expect((await b.yes('lesson', 'teach', 'narrow', '--role', 'editorial')).code).not.toBe(0);
    expect(b.has('prompts')).toBe(false);
  });

  // @tg: verifies:: [[openspec:feedback-memory#Lesson becomes an instruction#Script teaches]]
  it('needs the author', async () => {
    const b = await newBook();
    lesson(b, 'lead', 'adopted', 'manuscript/book');
    const before = hashes(b.dir);
    const r = await b.run('lesson', 'teach', 'lead', '--role', 'development');
    expect(r.code).toBe(3);
    expect(r.out).toContain('book lesson teach lead --role development');
    expect(hashes(b.dir)).toEqual(before);
  });
});
