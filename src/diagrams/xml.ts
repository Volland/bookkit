// Just enough XML to read an SVG drawing: elements, attributes and text.
export interface Node {
  tag: string;
  attrs: Record<string, string>;
  children: Node[];
  /** Text before the first child. */
  text: string;
  /** Text after this element inside its parent. */
  tail: string;
}

const decode = (s: string): string =>
  s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e]!,
  );

export function parseXml(source: string): Node | null {
  const text = source.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
  const root: Node = { tag: '', attrs: {}, children: [], text: '', tail: '' };
  const stack = [root];
  let at = 0;
  const loose = (s: string) => {
    if (!s) return;
    const parent = stack[stack.length - 1]!;
    const last = parent.children[parent.children.length - 1];
    if (last) last.tail += decode(s);
    else parent.text += decode(s);
  };
  for (const m of text.matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g)) {
    loose(text.slice(at, m.index));
    at = m.index + m[0].length;
    const [, closing, tag, attrs, empty] = m;
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const node: Node = { tag: tag!.replace(/^svg:/, ''), attrs: {}, children: [], text: '', tail: '' };
    for (const a of attrs!.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]!] = decode(a[2] ?? a[3] ?? '');
    stack[stack.length - 1]!.children.push(node);
    if (!empty) stack.push(node);
  }
  return root.children.find((c) => c.tag === 'svg') ?? null;
}
