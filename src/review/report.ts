// A readable account of the findings. It changes no manuscript file.
import { history } from '../history.js';
import { bookFiles, isPart, requireFile, write } from '../project.js';
import { SEVERITIES } from './findings.js';
import { chapterFindings } from './store.js';

// @tg: implements:: [[openspec:editorial-review#Reports]]
export function report(root: string, ref?: string): { path: string; text: string } {
  const files = ref ? [requireFile(root, ref)] : bookFiles(root).filter((f) => f.exists && !isPart(f));
  const out = [`# Review report: ${ref ? files[0]!.id : 'the book'}`, ''];
  for (const file of files) {
    const items = chapterFindings(root, file.path);
    const events = history(root).filter((e) => e.target === file.path);
    out.push(`## ${file.id}`, '');
    if (!items.length) {
      out.push('No findings.', '');
      continue;
    }
    const roles = [...new Set(items.map((i) => i.review.role))].sort();
    out.push(`| role | ${SEVERITIES.join(' | ')} |`, `|---|${SEVERITIES.map(() => '---').join('|')}|`);
    for (const role of roles) out.push(`| ${role} | ${SEVERITIES.map((s) => items.filter((i) => i.review.role === role && i.finding.severity === s).length).join(' | ')} |`);
    const section = (title: string, lines: string[]) => {
      if (lines.length) out.push('', `### ${title}`, '', ...lines);
    };
    const line = (i: (typeof items)[number]) => `- ${i.finding.finding} ${i.finding.severity} ${i.finding.kind} (${i.review.by}): ${i.finding.quote ? `"${i.finding.quote}" ` : ''}${i.finding.note}`;
    section('Open', items.filter((i) => i.finding.status !== 'done' && i.finding.status !== 'rejected').map((i) => `${line(i)} [${i.finding.status}]`));
    section('Rejected', items.filter((i) => i.finding.status === 'rejected').map((i) => `${line(i)} — ${i.finding.response || 'no reason'}`));
    section('Applied', events.filter((e) => e.action === 'apply').map((e) => `- ${String(e.finding)}: "${String(e.old)}" → "${String(e.new)}"`));
    section('Wording per 1,000 words', events.filter((e) => e.action === 'round').map((e) => `- before: ${String(e.measures_before)}; after: ${String(e.measures_after)}${e.reverted ? ' (reverted)' : ''}`));
    out.push('');
  }
  const path = `reports/${ref ? files[0]!.id : 'book'}.md`;
  const text = `${out.join('\n').trimEnd()}\n`;
  write(root, path, text);
  return { path, text };
}
