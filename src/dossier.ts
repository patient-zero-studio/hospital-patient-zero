/**
 * 📋 The medical file (Dossier update): a player's own statistics.
 * Counted on the server from the moment this code is online, shown in your profile.
 */
export interface Dossier {
  /** escapes (any difficulty) */
  esc: number;
  /** deaths (normal games and survival) */
  dead: number;
  /** coins won by escaping */
  coins: number;
  /** escapes per chapter */
  byCh: Record<string, number>;
  /** best survival wave */
  surv: number;
  /** when counting started */
  since: number;
}

export const sanitizeDossier = (x: unknown): Dossier => {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Dossier>;
  const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  const byCh: Record<string, number> = {};
  if (o.byCh && typeof o.byCh === 'object') for (const [k, v] of Object.entries(o.byCh)) if (/^\d{1,2}$/.test(k) && n(v)) byCh[k] = n(v);
  return { esc: n(o.esc), dead: n(o.dead), coins: n(o.coins), byCh, surv: n(o.surv), since: n(o.since) || Date.now() };
};

/** the title on your file, from your escapes */
export const DOSSIER_TITLES: { min: number; name: string; emoji: string }[] = [
  { min: 0, name: 'Nouveau patient', emoji: '🩹' },
  { min: 5, name: 'Patient agité', emoji: '😰' },
  { min: 15, name: 'Survivant', emoji: '🏃' },
  { min: 40, name: 'Évadé récidiviste', emoji: '🗝️' },
  { min: 100, name: 'Vétéran du service', emoji: '🎖️' },
  { min: 250, name: "Légende de l'hôpital", emoji: '👑' },
];
export const dossierTitle = (esc: number) => [...DOSSIER_TITLES].reverse().find((t) => esc >= t.min) ?? DOSSIER_TITLES[0];
