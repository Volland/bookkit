// Colors by role. A drawing's colors are mapped to the nearest role, and every role has a gray for print.
export type Role = 'ink' | 'muted' | 'accent' | 'alert' | 'good' | 'warm' | 'paper' | 'soft' | 'accentFill' | 'alertFill' | 'goodFill' | 'warmFill';

export const ACCENTS: Record<string, string> = { blue: '#1f5fa8', teal: '#0f766e', green: '#2f7a3e', plum: '#6d3a8c', slate: '#3f4a5a' };
export const DEFAULT_ACCENT = ACCENTS.blue!;

export const LINE_ROLES: Role[] = ['ink', 'muted', 'accent', 'alert', 'good', 'warm'];
export const FILL_ROLES: Role[] = ['paper', 'soft', 'accentFill', 'alertFill', 'goodFill', 'warmFill'];

const channels = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
};
const hex = (rgb: number[]): string => `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;
/** The color mixed into white; 0 is white. */
const tint = (color: string, amount: number): string => hex(channels(color).map((c) => 255 - (255 - c) * amount));

export function colors(accent = DEFAULT_ACCENT): Record<Role, string> {
  return {
    ink: '#1e2430', muted: '#6b7280', accent, alert: '#b91c1c', good: '#2f7a3e', warm: '#b45309',
    paper: '#ffffff', soft: '#f1f3f5', accentFill: tint(accent, 0.14), alertFill: tint('#b91c1c', 0.3), goodFill: tint('#2f7a3e', 0.07), warmFill: tint('#b45309', 0.45),
  };
}

/** Black and grays only; the fills stay apart from each other. */
export const PRINT: Record<Role, string> = {
  ink: '#111111', muted: '#777777', accent: '#333333', alert: '#000000', good: '#555555', warm: '#666666',
  paper: '#ffffff', soft: '#f2f2f2', accentFill: '#dddddd', alertFill: '#bbbbbb', goodFill: '#ededed', warmFill: '#cccccc',
};

/** The color names of the Excalidraw picker and the roles they stand for. */
const KNOWN: Record<string, [Role, Role]> = {
  '#1e1e1e': ['ink', 'ink'], '#000000': ['ink', 'ink'], '#343a40': ['ink', 'soft'], '#868e96': ['muted', 'soft'], '#e9ecef': ['muted', 'soft'], '#ffffff': ['paper', 'paper'],
  '#1971c2': ['accent', 'accentFill'], '#a5d8ff': ['accent', 'accentFill'], '#4dabf7': ['accent', 'accentFill'], '#6741d9': ['accent', 'accentFill'], '#d0bfff': ['accent', 'accentFill'],
  '#e03131': ['alert', 'alertFill'], '#ffc9c9': ['alert', 'alertFill'], '#2f9e44': ['good', 'goodFill'], '#b2f2bb': ['good', 'goodFill'],
  '#f08c00': ['warm', 'warmFill'], '#ffec99': ['warm', 'warmFill'],
};

/** The role nearest to a drawn color; `transparent` and `none` stay empty. */
export function roleOf(color: string | undefined, use: 'line' | 'fill', accent = DEFAULT_ACCENT): Role | null {
  if (!color || color === 'transparent' || color === 'none' || !/^#([0-9a-f]{3}|[0-9a-f]{6}([0-9a-f]{2})?)$/i.test(color)) return null;
  const own = hex(channels(color.toLowerCase()));
  const known = KNOWN[own];
  if (known) return known[use === 'line' ? 0 : 1];
  const table = colors(accent);
  const distance = (a: string, b: string) => channels(a).reduce((n, c, i) => n + (c - channels(b)[i]!) ** 2, 0);
  const roles = use === 'line' ? LINE_ROLES : FILL_ROLES;
  return roles.reduce((best, r) => (distance(own, table[r]) < distance(own, table[best]) ? r : best), roles[0]!);
}
