/**
 * 🧪 Moreau's lab (Labo update): potions brewed with coins in the menu,
 * up to 2 taken into a solo game. Shared by the server and the client.
 */
export type PotionKind = 'swift' | 'glow' | 'shadow' | 'serum' | 'eye';

export interface PotionDef {
  kind: PotionKind;
  name: string;
  emoji: string;
  color: string;
  desc: string;
  price: number;
}

export const POTIONS: PotionDef[] = [
  { kind: 'swift', name: 'Potion de célérité', emoji: '🟢', color: '#4ade80', desc: '20 s de sprint illimité, un peu plus rapide.', price: 120 },
  { kind: 'glow', name: 'Élixir lumineux', emoji: '🟡', color: '#facc15', desc: 'Lampe rechargée à fond, et elle ne se vide plus pendant 60 s.', price: 100 },
  { kind: 'shadow', name: "Potion d'ombre", emoji: '🟣', color: '#a855f7', desc: '8 s invisible : les créatures ne te voient plus et perdent ta trace.', price: 250 },
  { kind: 'serum', name: 'Sérum de Moreau', emoji: '🔴', color: '#f87171', desc: 'Soigne la boiterie, endurance au maximum, et calme la peur.', price: 80 },
  { kind: 'eye', name: 'Œil de Moreau', emoji: '🔵', color: '#60a5fa', desc: 'Pendant 12 s, tu sais où est la créature la plus proche.', price: 150 },
];
export const POTION_BY_KIND = Object.fromEntries(POTIONS.map((p) => [p.kind, p])) as Record<PotionKind, PotionDef>;
export const isPotionKind = (k: unknown): k is PotionKind => typeof k === 'string' && k in POTION_BY_KIND;
/** most of one potion you can keep */
export const MAX_POTION = 3;
/** how many potions go into one game */
export const POTION_CARRY = 2;

export interface LaboData {
  have: Partial<Record<PotionKind, number>>;
  carry: PotionKind[];
}

export const sanitizeLabo = (x: unknown): LaboData => {
  const o = (x && typeof x === 'object' ? x : {}) as { have?: Record<string, unknown>; carry?: unknown };
  const have: Partial<Record<PotionKind, number>> = {};
  for (const p of POTIONS) {
    const n = Math.floor(Number(o.have?.[p.kind] ?? 0));
    if (n > 0) have[p.kind] = Math.min(MAX_POTION, n);
  }
  const carry = (Array.isArray(o.carry) ? o.carry : []).filter(isPotionKind).slice(0, POTION_CARRY);
  return { have, carry };
};
