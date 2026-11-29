/**
 * 🗓️ The night watch (Garde de nuit update): a 28-day login calendar.
 * Each day you come back, you claim the next day. The calendar never resets;
 * the 🔥 flame (days in a row) adds +10 % coins a day, up to +100 %.
 * Days 7, 14, 21 and 28: a watch chest with a skin you don't own yet.
 */
export const GARDE_DAYS = 28;
export const CHEST_DAYS = [7, 14, 21, 28];

export interface GardeData {
  /** days claimed in the current calendar (0..28) */
  day: number;
  /** the last day (YYYY-MM-DD, UTC) a reward was claimed */
  last: string;
  /** days in a row */
  streak: number;
  /** full calendars finished */
  cycles: number;
}

export const sanitizeGarde = (x: unknown): GardeData => {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<GardeData>;
  const n = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  return { day: Math.min(GARDE_DAYS, n(o.day)), last: typeof o.last === 'string' ? o.last : '', streak: n(o.streak), cycles: n(o.cycles) };
};

/** coins of a calendar day (1..28), before the flame bonus */
export const gardeCoins = (d: number) => (CHEST_DAYS.includes(d) ? 300 + d * 25 : 40 + d * 8);
export const gardeXp = (d: number) => (CHEST_DAYS.includes(d) ? 150 : 40);
/** flame bonus in % for a streak (days in a row, including today) */
export const flameBonus = (streak: number) => Math.min(100, Math.max(0, streak - 1) * 10);

export const dayKeyOf = (d: Date) => d.toISOString().slice(0, 10);
export const yesterdayKey = (now = new Date()) => dayKeyOf(new Date(now.getTime() - 86400000));
