// Markua, Leanpub's dialect, translated to the Pandoc Markdown the Typst and EPUB writers read.
// Every function is a plain function on text, so tests need no Pandoc.
import { FENCE, type Line } from '../markdown.js';

export interface Problem {
  file: string;
  line: number;
  message: string;
}

export interface Options {
  file: string;
  /** The chapter is a part file: its heading becomes a part title page. */
  part?: boolean;
  typst: boolean;
  labels?: Record<string, string>;
  /** Resolve an image reference to the path the writer reads, or null when it does not exist. */
  image(ref: string): string | null;
  /** Report a figure without alternative text (the EPUB requires it). */
  needAlt?: boolean;
}

const MAX_FRAME_COLS = 34;
const BLURB = /^([ABDEITWXQ])> ?(.*)$/;
const KINDS: Record<string, string> = { A: 'plain', B: 'law', D: 'plain', E: 'trap', I: 'plain', T: 'deeper', W: 'trap', X: 'exercise' };
export const LABELS: Record<string, string> = { A: 'Note', B: 'Note', D: 'Discussion', E: 'Error', I: 'Information', T: 'Tip', W: 'Warning', X: 'Exercise' };
const CLASSES: Record<string, string> = { warning: 'W', tip: 'T', information: 'I', error: 'E', discussion: 'D', exercise: 'X', question: 'Q' };
const IGNORED = /^\{\s*(sample|format|width|class|line-numbers|number-from|pagebreak-before|starting-line-number|column-widths)\s*[:}]/;
const MATTER = /^\{\s*(frontmatter|mainmatter|backmatter)\s*\}$/;
const IMAGE = /!\[((?:[^\][]|\[[^\]]*\])*)\]\(\s*([^)\s]+)\s*\)(\{[^}]*\})?/g;

const frameEnds = (line: string): boolean => /^(#{1,6} |[ABDEITWXQ]> ?|\* \* \*\s*$|\{(sample|\/?blurb|\/?aside))/.test(line);

export function frameIsWide(answer: string[]): boolean {
  let inCode = false;
  return answer.some((l) => {
    if (FENCE.test(l)) {
      inCode = !inCode;
      return false;
    }
    return (inCode && l.length > MAX_FRAME_COLS) || l.startsWith('|');
  });
}

const aside = (letter: string, block: string[], labels: Record<string, string>): string[] => {
  const label = labels[letter] ?? LABELS[letter]!;
  return ['', `::: {.aside .${KINDS[letter]} label="${label.replace(/"/g, "'")}"}`, ...block, ':::', ''];
};

// @tg: implements:: [[openspec:book-build#Markua dialect]]
export function translate(source: Line[], o: Options): { text: string; problems: Problem[] } {
  const problems: Problem[] = [];
  const bad = (line: number, message: string) => problems.push({ file: o.file, line, message });
  const labels = o.labels ?? {};
  const out: string[] = [];
  let anchor = '';
  let alt: string | undefined;
  let caption: string | undefined;
  let partDone = false;

  const image = (text: string, line: number): string =>
    text.replace(IMAGE, (all, cap: string, ref: string, attrs: string | undefined) => {
      const path = o.image(ref);
      if (!path) {
        bad(line, `image ${ref} does not exist`);
        return all;
      }
      const title = caption ?? cap;
      const altText = alt ?? /alt="([^"]*)"/.exec(attrs ?? '')?.[1];
      if (o.needAlt && !(altText ?? title).trim()) bad(line, `image ${ref} has no alternative text`);
      caption = alt = undefined;
      return `![${title}](${path})${altText !== undefined ? `{alt="${altText.replace(/"/g, "'")}"}` : (attrs ?? '')}`;
    });

  /** A `{...}` line. Returns false when it is not known. */
  const attribute = (s: string, line: number): boolean => {
    const id = /^\{\s*#([\w.:-]+)\s*\}$/.exec(s) ?? /^\{\s*id:\s*"?([\w.:-]+)"?\s*\}$/.exec(s);
    if (id) anchor = id[1]!;
    else if (/^\{\s*pagebreak\s*\}$/.test(s)) out.push('', '```{=typst}', '#pagebreak()', '```', '');
    else if (/^\{\s*(alt|caption|title)\s*:/.test(s)) {
      for (const m of s.matchAll(/(alt|caption|title)\s*:\s*"([^"]*)"/g)) {
        if (m[1] === 'alt') alt = m[2];
        else caption = m[2];
      }
    } else if (!IGNORED.test(s) && !MATTER.test(s)) {
      bad(line, `unknown Markua attribute ${s}`);
      return false;
    }
    return true;
  };

  let i = 0;
  while (i < source.length) {
    const { text: line, code, n } = source[i]!;
    if (code) {
      out.push(line);
      i++;
      continue;
    }
    const trimmed = line.trim();
    const block = /^\{\s*(blurb|aside)\s*(?:,\s*class:\s*([\w-]+)\s*)?\}$/.exec(trimmed);
    if (block) {
      const letter = block[1] === 'aside' ? 'A' : (CLASSES[block[2] ?? ''] ?? 'B');
      const inner: Line[] = [];
      for (i++; i < source.length && !(!source[i]!.code && source[i]!.text.trim() === `{/${block[1]}}`); i++) inner.push(source[i]!);
      if (i >= source.length) bad(n, `{${block[1]}} is never closed`);
      i++;
      const nested = translate(inner, o);
      problems.push(...nested.problems);
      out.push(...aside(letter === 'Q' ? 'A' : letter, nested.text.split('\n'), labels));
      continue;
    }
    if (/^\{.*\}$/.test(trimmed)) {
      attribute(trimmed, n);
      i++;
      continue;
    }
    if (trimmed === '* * *') {
      i++;
      continue;
    }
    if (/^(!include|<<[([]|:::|\/{3}|<<)/.test(trimmed)) {
      bad(n, `unsupported directive: ${trimmed.slice(0, 40)}`);
      i++;
      continue;
    }
    const unknownBlurb = /^([A-Z])> /.exec(line);
    if (unknownBlurb && !BLURB.test(line)) {
      bad(n, `unknown block \`${unknownBlurb[1]}>\``);
      i++;
      continue;
    }
    const blurb = BLURB.exec(line);
    if (blurb) {
      const letter = blurb[1]!;
      const body: string[] = [];
      for (let m; i < source.length && !source[i]!.code && (m = new RegExp(`^${letter}>(?: (.*))?$`).exec(source[i]!.text) ?? new RegExp(`^${letter}>(.*)$`).exec(source[i]!.text)); i++) body.push(m[1] ?? '');
      const content = body.map((l) => image(l, n));
      if (letter !== 'Q') {
        out.push(...aside(letter, content, labels));
        continue;
      }
      // A question frame: the answer runs to the next frame boundary.
      while (i < source.length && !source[i]!.text.trim()) i++;
      const answer: string[] = [];
      for (; i < source.length; i++) {
        const l = source[i]!;
        if (!l.code && !FENCE.test(l.text)) {
          if (frameEnds(l.text)) break;
          if (/^\{.*\}$/.test(l.text.trim())) {
            attribute(l.text.trim(), l.n);
            continue;
          }
        }
        answer.push(l.code ? l.text : image(l.text, l.n));
      }
      while (answer.length && !answer[answer.length - 1]!.trim()) answer.pop();
      const wide = frameIsWide(answer) ? ' .wide' : '';
      out.push('', `:::: {.frame${wide}}`, '::: {.q}', ...content, ':::', '::: {.a}', ...answer, ':::', '::::', '');
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      if (o.part && !partDone && heading[1] === '#') {
        partDone = true;
        out.push('', '::: {.part}', heading[2]!.replace(/\s*\{#[^}]*\}\s*$/, ''), ':::', '');
      } else out.push(anchor && !/\{#/.test(line) ? `${line} {#${anchor}}` : line);
      anchor = '';
      i++;
      continue;
    }
    const rendered = image(line, n);
    if (anchor && rendered.trim()) {
      out.push(`::: {#${anchor}}`, rendered, ':::');
      anchor = '';
    } else out.push(rendered);
    i++;
  }
  return { text: out.join('\n'), problems };
}

/** The Typst that switches page and heading numbering where the front matter, body and back matter start. */
export const MATTER_TYPST: Record<string, string[]> = {
  front: ['#set heading(numbering: none)'],
  main: ['#end-mark', '#pagebreak(to: "odd", weak: true)', '#set page(numbering: "1")', '#counter(page).update(1)', '#matter.update("main")', '#set heading(numbering: chapter-numbering)'],
  back: ['#end-mark', '#pagebreak(to: "odd", weak: true)', '#matter.update("back")', '#set heading(numbering: none)'],
};

/** Typst sets "2's" as a prime (2′s); Pandoc emits a straight quote. */
export function fixDigitApostrophes(typ: string): string {
  return typ
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((p) => (p.startsWith('`') ? p : p.replace(/(?<=\d)'(?=s\b)/g, '’')))
    .join('');
}
