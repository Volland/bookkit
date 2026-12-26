// Reads the element list of an Excalidraw file. An element the tool cannot draw stops with its name.
import { BookError, EXIT } from '../io.js';

export type Kind = 'rectangle' | 'ellipse' | 'diamond' | 'line' | 'arrow' | 'text' | 'frame';
const KINDS = new Set(['rectangle', 'ellipse', 'diamond', 'line', 'arrow', 'text', 'frame']);

export interface Element {
  id: string;
  type: Kind;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor?: string;
  backgroundColor?: string;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  strokeWidth: number;
  round: boolean;
  points: [number, number][];
  startArrowhead: boolean;
  endArrowhead: boolean;
  text: string;
  fontSize: number;
  mono: boolean;
  align: 'left' | 'center' | 'right';
  containerId: string | null;
  name: string;
}

export interface Scene {
  elements: Element[];
}

const GRID = 4;
const snap = (n: number): number => Math.round(n / GRID) * GRID;

export function readScene(text: string, name: string): Scene {
  let data: { type?: string; elements?: Record<string, unknown>[] };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    throw new BookError(`${name} is not an Excalidraw file`, EXIT.problem);
  }
  if (data.type !== 'excalidraw' || !Array.isArray(data.elements)) throw new BookError(`${name} is not an Excalidraw file`, EXIT.problem);
  const elements: Element[] = [];
  for (const raw of data.elements) {
    if (raw.isDeleted) continue;
    const type = String(raw.type);
    if (!KINDS.has(type)) throw new BookError(`${name}: the element \`${type}\` cannot be drawn; remove it or draw it with shapes, lines and text`, EXIT.problem);
    const num = (k: string, d = 0) => (typeof raw[k] === 'number' ? (raw[k] as number) : d);
    const line = type === 'line' || type === 'arrow';
    const free = type === 'text';
    elements.push({
      id: String(raw.id ?? elements.length),
      type: type as Kind,
      x: free ? num('x') : snap(num('x')),
      y: free ? num('y') : snap(num('y')),
      width: free || line ? num('width') : snap(num('width')),
      height: free || line ? num('height') : snap(num('height')),
      angle: num('angle'),
      strokeColor: raw.strokeColor as string | undefined,
      backgroundColor: raw.backgroundColor as string | undefined,
      strokeStyle: raw.strokeStyle === 'dashed' || raw.strokeStyle === 'dotted' ? raw.strokeStyle : 'solid',
      strokeWidth: num('strokeWidth', 2),
      round: Boolean(raw.roundness),
      points: ((raw.points as [number, number][] | undefined) ?? []).map(([x, y]) => [snap(x), snap(y)]),
      startArrowhead: Boolean(raw.startArrowhead),
      endArrowhead: Boolean(raw.endArrowhead),
      text: String(raw.originalText ?? raw.text ?? ''),
      fontSize: num('fontSize', 20),
      mono: raw.fontFamily === 3 || raw.fontFamily === 8,
      align: raw.textAlign === 'center' || raw.textAlign === 'right' ? raw.textAlign : 'left',
      containerId: (raw.containerId as string | null | undefined) ?? null,
      name: String(raw.name ?? ''),
    });
  }
  if (!elements.length) throw new BookError(`${name} has no element to draw`, EXIT.problem);
  return { elements };
}

/** A scene to write as an `.excalidraw` file, from the little each element needs. */
export function sceneFile(elements: Record<string, unknown>[], source: string): string {
  const full = elements.map((e, i) => ({
    id: `e${i + 1}`, angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid',
    roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1000 + i, version: 1, versionNonce: 2000 + i,
    isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, width: 0, height: 0,
    ...(e.type === 'text' ? { fontFamily: 2, textAlign: 'left', verticalAlign: 'top', containerId: null, lineHeight: 1.25, originalText: e.text } : {}),
    ...e,
  }));
  return `${JSON.stringify({ type: 'excalidraw', version: 2, source, elements: full, appState: { gridSize: null, viewBackgroundColor: '#ffffff' }, files: {} }, null, 1)}\n`;
}
