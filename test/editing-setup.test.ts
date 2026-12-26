import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { requireConfig } from '../dist/config.js';
import { main } from '../dist/cli.js';
import { agentBook } from './agent.js';
import { fakeIo, newBook, ok, toStage, writeBody, chapter } from './helpers.js';

const CH = '01-introduction';
const config = (dir: string) => requireConfig(dir);

describe('workflows with agents and editors', () => {
  // @tg: verifies:: [[openspec:book-setup#Workflows with agents and editors#Agents first, editor last]]
  it('asks agents first and a person for the editorial review', async () => {
    const b = await newBook({ args: ['--workflow', 'assisted-editor'] });
    expect(config(b.dir).workflow).toEqual({ name: 'assisted-editor', reviews: { technical: 'agent', beta: 'agent', editorial: 'person' } });
  });

  // @tg: verifies:: [[openspec:book-setup#Workflows with agents and editors#One answer changed]]
  it('keeps the other reviews when one answer changes and says so', async () => {
    // title, profile and workflow given; reader, styles, shops, early access, limits and promise asked
    const io = fakeIo({ interactive: true, answers: ['', '', '', '', '', '', '', 'workflow', '', 'person', '', 'yes'] });
    expect(await main(['new', 'b', '--title', 'T', '--profile', 'me', '--workflow', 'assisted'], io), io.lines.join('\n')).toBe(0);
    expect(io.lines.join('\n')).toContain('Workflow: assisted (changed)');
    expect(config(join(io.cwd, 'b')).workflow).toEqual({ name: 'assisted', reviews: { technical: 'agent', beta: 'person', editorial: 'agent' } });
  });

  // @tg: verifies:: [[openspec:book-setup#Workflows with agents and editors#Eddie Doc missing]]
  it('shows how to install Eddie Doc, creates the book and warns', async () => {
    const io = fakeIo({ interactive: true, programs: { eddie: null }, answers: ['', '', '', '', '', 'yes'] });
    expect(await main(['new', 'b', '--title', 'T', '--profile', 'me', '--workflow', 'editor'], io), io.lines.join('\n')).toBe(0);
    expect(io.lines.join('\n')).toMatch(/eddie: .*not installed \(see https:\/\/github.com\/Volland\/eddie-doc\)/);
    io.cwd = join(io.cwd, 'b');
    io.interactive = false;
    await main(['check'], io);
    expect(io.lines.join('\n')).toContain('eddie is not installed and the current choices need it');
  });
});

describe('file format for editors', () => {
  // @tg: verifies:: [[openspec:book-setup#File format for editors#Editor named later]]
  it('asks for the editor and the format and for no other reviewer', async () => {
    const b = await agentBook({ workflow: 'assisted-editor' });
    writeBody(b, CH);
    b.write(chapter(CH), b.read(chapter(CH)).replace('promise: ""', 'promise: x'));
    await toStage(b, CH, 'draft');
    await ok(b.run('advance', CH));
    expect((await ok(b.run('status'))).out).toContain('Open questions, reviewers: editor: open, file for the outside editor: docx. Answer with `book setup reviewers`');
    b.io.answers.push('Ann', 'pdf', 'yes');
    await ok(b.yes('setup', 'reviewers'));
    expect(b.io.asked.join('\n')).not.toMatch(/Technical reviewer|Beta reader/);
    expect(config(b.dir).reviewers).toMatchObject({ editorial: 'Ann', editor_format: 'pdf' });
  });
});

describe('spending choices', () => {
  // @tg: verifies:: [[openspec:book-setup#Spending choices#Agents without an answer]]
  it('writes the default limits', async () => {
    const b = await agentBook();
    expect(config(b.dir).limits).toMatchObject({ command_usd: 5, month_usd: 30 });
  });

  it('takes `none` for no limit and refuses an unclear answer', async () => {
    const b = await newBook({ args: ['--workflow', 'assisted', '--cost-per-command', 'none'] });
    expect(config(b.dir).limits.command_usd).toBe(0);
    const io = fakeIo();
    expect(await main(['new', 'b', '--title', 'T', '--profile', 'me', '--yes', '--cost-per-month', '0'], io)).toBe(2);
  });
});
