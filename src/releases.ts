/**
 * 🚀 Updates switched on by an admin, from the admin panel (no code change needed).
 * Shared by the server (keeps the switches in its settings, shop rules) and the
 * client (what the game shows). Until an update is switched on, only admins see it.
 */
export type ReleaseId = 'chevaliers' | 'noel' | 'folie';

export interface ReleaseInfo {
  id: ReleaseId;
  emoji: string;
  name: string;
  /** what switching it on gives the players (shown in the admin panel) */
  what: string;
}

export const RELEASES: ReleaseInfo[] = [
  {
    id: 'folie',
    emoji: '🧠',
    name: 'Mise à jour de la Folie',
    what: 'Revoir la partie, hallucinations, mode Possédé, portes qui grincent, téléphone qui sonne, nouveau Père Fouettard masqué',
  },
  {
    id: 'noel',
    emoji: '🎄',
    name: 'Mise à jour de Noël',
    what: 'Le lutin farceur et la bataille de boules de neige (visibles seulement quand l’événement Noël est allumé)',
  },
  {
    id: 'chevaliers',
    emoji: '⚔️',
    name: 'Mise à jour des Chevaliers',
    what: 'Chapitre 10 le Donjon, chambre 104 en 3D, familiers, concours de chambres, quêtes du Roi',
  },
];

export const isReleaseId = (v: unknown): v is ReleaseId => RELEASES.some((r) => r.id === v);

let pub: Partial<Record<ReleaseId, boolean>> = {};
let admin = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
export const onReleasesChange = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** switched on for everybody */
export const isPublic = (id: ReleaseId) => !!pub[id];
/** what this player sees: everything that is switched on, and admins see everything (to try it first) */
export const canSee = (id: ReleaseId) => admin || !!pub[id];

export const getReleases = () => ({ ...pub });
export const setReleases = (r: unknown) => {
  const next: Partial<Record<ReleaseId, boolean>> = {};
  if (r && typeof r === 'object') for (const x of RELEASES) if ((r as Record<string, unknown>)[x.id] === true) next[x.id] = true;
  if (JSON.stringify(next) === JSON.stringify(pub)) return;
  pub = next;
  changed();
};
export const setReleaseAdmin = (on: boolean) => {
  if (on === admin) return;
  admin = on;
  changed();
};
