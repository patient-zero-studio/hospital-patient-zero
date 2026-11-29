/**
 * 🤖 Robots 2: paints for R0-B1, bought with coins. Shared by the server and the client.
 */
export type PaintId = 'classique' | 'or' | 'rouille' | 'neon' | 'rose' | 'chrome' | 'fantome';

export interface PaintDef {
  id: PaintId;
  name: string;
  emoji: string;
  body: string;
  eye: string;
  metal: number;
  /** see-through (ghost paint) */
  opacity?: number;
  price: number;
}

export const PAINTS: PaintDef[] = [
  { id: 'classique', name: 'Classique', emoji: '⚪', body: '#c9ced6', eye: '#66e0ff', metal: 0.6, price: 0 },
  { id: 'rouille', name: 'Rouille', emoji: '🟤', body: '#8a4b2a', eye: '#ffb347', metal: 0.3, price: 250 },
  { id: 'rose', name: 'Bonbon', emoji: '🩷', body: '#f9a8d4', eye: '#ff4fa3', metal: 0.2, price: 250 },
  { id: 'neon', name: 'Néon', emoji: '🟩', body: '#1a1a2e', eye: '#39ff14', metal: 0.5, price: 350 },
  { id: 'or', name: 'Or massif', emoji: '🟡', body: '#d4a017', eye: '#fff2a0', metal: 0.95, price: 400 },
  { id: 'chrome', name: 'Chrome noir', emoji: '⚫', body: '#1c1c1c', eye: '#ff2a1a', metal: 0.95, price: 500 },
  { id: 'fantome', name: 'Fantôme', emoji: '👻', body: '#e8f0ff', eye: '#a0e8ff', metal: 0.1, opacity: 0.55, price: 600 },
];
export const PAINT_BY_ID = Object.fromEntries(PAINTS.map((p) => [p.id, p])) as Record<PaintId, PaintDef>;
export const isPaintId = (x: unknown): x is PaintId => typeof x === 'string' && x in PAINT_BY_ID;

export interface RobotData {
  owned: PaintId[];
  paint: PaintId;
}
export const sanitizeRobot = (x: unknown): RobotData => {
  const o = (x && typeof x === 'object' ? x : {}) as { owned?: unknown; paint?: unknown };
  const owned = [...new Set(['classique', ...(Array.isArray(o.owned) ? o.owned : [])])].filter(isPaintId);
  const paint = isPaintId(o.paint) && owned.includes(o.paint) ? o.paint : 'classique';
  return { owned, paint };
};
