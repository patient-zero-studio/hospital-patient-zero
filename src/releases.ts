/**
 * 🚀 Updates switched on by an admin, from the admin panel (no code change needed).
 * Shared by the server (keeps the switches in its settings, shop rules) and the
 * client (what the game shows). Until an update is switched on, only admins see it.
 */
export type ReleaseId = 'chevaliers' | 'noel' | 'folie' | 'halloween' | 'valentin' | 'poisson' | 'boutique' | 'paques' | 'morgue' | 'maternite' | 'chaufferie' | 'arcade' | 'cartes' | 'halloween28' | 'noel28' | 'valentin28' | 'paques28' | 'poisson28' | 'carnaval' | 'musique' | 'ete' | 'patrick' | 'rentree' | 'esprits' | 'arcade2' | 'succes' | 'armes' | 'armurerie' | 'urgences' | 'robots' | 'labo' | 'robots2' | 'dossier' | 'garde' | 'radiologie';

export interface ReleaseInfo {
  id: ReleaseId;
  emoji: string;
  name: string;
  /** what switching it on gives the players (shown in the admin panel) */
  what: string;
}

export const RELEASES: ReleaseInfo[] = [
  {
    id: 'radiologie',
    emoji: '🩻',
    name: 'Mise à jour de la Radiologie',
    what: "Chapitre 16 : la Radiologie et « le Négatif », une créature invisible qu'on ne voit qu'à l'éclair du scanner",
  },
  {
    id: 'garde',
    emoji: '🗓️',
    name: 'Mise à jour de la Garde de nuit',
    what: "Un calendrier de 28 jours : une récompense par jour de connexion, la flamme 🔥 (+10 % par jour d'affilée) et un coffre avec un skin les jours 7, 14, 21 et 28",
  },
  {
    id: 'dossier',
    emoji: '📋',
    name: 'Mise à jour du Dossier médical',
    what: "Dans ton profil, ton dossier médical : évasions, morts, chapitre préféré, record de survie, pièces gagnées et un titre qui évolue",
  },
  {
    id: 'robots2',
    emoji: '🎨',
    name: 'Robots 2 : la peinture de R0-B1',
    what: "L'atelier de R0-B1 dans le menu : 6 peintures à acheter pour ton robot (il faut aussi les Robots allumés)",
  },
  {
    id: 'labo',
    emoji: '🧪',
    name: 'Mise à jour du Labo',
    what: "Le Labo de Moreau dans le menu : 5 potions à fabriquer avec des pièces, 2 à emporter dans chaque partie solo",
  },
  {
    id: 'robots',
    emoji: '🤖',
    name: 'Mise à jour des Robots',
    what: "R0-B1, un petit robot qui flotte derrière toi en partie : sa lumière passe à l'orange puis au rouge et il bipe quand une créature approche",
  },
  {
    id: 'urgences',
    emoji: '🚑',
    name: 'Mise à jour des Urgences',
    what: "Chapitre 15 : les Urgences et « l'Ambulancier » qui charge en ligne droite dans les couloirs",
  },
  {
    id: 'armurerie',
    emoji: '🔫',
    name: "Mise à jour de l'Armurerie",
    what: "Les armes chez le SDF de l'entrepôt, et l'Étui d'arme dans l'Atelier (il faut aussi les Armes allumées)",
  },
  {
    id: 'armes',
    emoji: '🔧',
    name: 'Mise à jour des Armes',
    what: '5 armes d’hôpital qui assomment les créatures (pied-de-biche, extincteur, lance-pierre, défibrillateur, appareil photo) : 2 au hasard dans chaque partie',
  },
  {
    id: 'succes',
    emoji: '🏆',
    name: 'Mise à jour des Succès',
    what: '14 nouveaux succès pour les cartes, l’arcade, les esprits et les chapitres 12 à 14 (chacun apparaît quand son contenu est allumé)',
  },
  {
    id: 'arcade2',
    emoji: '🚪',
    name: 'Arcade 2 : Chambres hantées',
    what: "Un 2e jeu sur la borne d'arcade (il faut aussi l'Arcade allumée) : tape les créatures, pas les enfants. Son classement, mêmes pièces",
  },
  {
    id: 'esprits',
    emoji: '👻',
    name: "Esprits des nouveaux événements",
    what: "Un esprit farceur à attraper pendant le Carnaval, la Fête de la musique, l'été, la Saint-Patrick et la Rentrée (avec leurs friandises piégées)",
  },
  {
    id: 'patrick',
    emoji: '🍀',
    name: 'Événement : Saint-Patrick',
    what: 'Le nouvel événement Saint-Patrick (15 → 18 mars) : décorations, trèfles à ramasser, boutique, boîte et skins',
  },
  {
    id: 'rentree',
    emoji: '🎒',
    name: 'Événement : la Rentrée',
    what: 'Le nouvel événement de la Rentrée (1er → 10 septembre) : décorations, crayons à ramasser, boutique, boîte et skins',
  },
  {
    id: 'carnaval',
    emoji: '🎭',
    name: 'Événement : Carnaval',
    what: 'Le nouvel événement Carnaval (les 10 jours avant Mardi gras) : décorations, masques à ramasser, boutique, boîte et skins',
  },
  {
    id: 'musique',
    emoji: '🎸',
    name: 'Événement : Fête de la musique',
    what: 'Le nouvel événement Fête de la musique (19 → 23 juin) : décorations, notes à ramasser, boutique, boîte et skins',
  },
  {
    id: 'ete',
    emoji: '🏖️',
    name: "Événement : Vacances d'été",
    what: "Le nouvel événement Vacances d'été (juillet et août) : décorations, glaces à ramasser, boutique, boîte et skins",
  },
  {
    id: 'halloween28',
    emoji: '🎃',
    name: 'Halloween 2028',
    what: 'Les nouveaux skins d’Halloween 2028 (en plus des anciens), visibles quand l’événement Halloween est allumé',
  },
  {
    id: 'noel28',
    emoji: '🎄',
    name: 'Noël 2028',
    what: 'Les nouveaux skins de Noël 2028 (en plus des anciens), visibles quand l’événement Noël est allumé',
  },
  {
    id: 'valentin28',
    emoji: '💘',
    name: 'Saint-Valentin 2028',
    what: 'Les nouveaux skins de la Saint-Valentin 2028 (en plus des anciens), visibles quand l’événement Saint-Valentin est allumé',
  },
  {
    id: 'paques28',
    emoji: '🐰',
    name: 'Pâques 2028',
    what: 'Les nouveaux skins de Pâques 2028 (en plus des anciens), visibles quand l’événement Pâques est allumé',
  },
  {
    id: 'poisson28',
    emoji: '🐟',
    name: "Poisson d'avril 2028",
    what: 'Les nouveaux skins du Poisson d’avril 2028 (en plus des anciens), visibles quand l’événement Poisson d’avril est allumé',
  },
  {
    id: 'cartes',
    emoji: '🃏',
    name: 'Mise à jour des Cartes',
    what: 'L’album de 48 cartes à collectionner : 1 carte par évasion, un paquet gratuit par jour, la poussière et les séries',
  },
  {
    id: 'arcade',
    emoji: '🕹️',
    name: "Mise à jour de l'Arcade",
    what: 'La borne d’arcade « Couloir 0 » dans le menu, son classement et ses pièces (150 par jour max)',
  },
  {
    id: 'chaufferie',
    emoji: '🔥',
    name: 'Mise à jour de la Chaufferie',
    what: 'Chapitre 14 : la Chaufferie, les vannes de gaz, la vapeur et « le Ramoneur » qui vit dans les conduits',
  },
  {
    id: 'maternite',
    emoji: '🍼',
    name: 'Mise à jour de la Maternité',
    what: 'Chapitre 13 : la Maternité abandonnée, « la Berceuse », les boîtes à musique et les berceaux qui pleurent',
  },
  {
    id: 'morgue',
    emoji: '🧊',
    name: 'Mise à jour de la Morgue',
    what: 'Chapitre 12 : la Morgue, sous l’hôpital, et sa créature « la Dormeuse »',
  },
  {
    id: 'boutique',
    emoji: '🛍️',
    name: 'Mise à jour de la Boutique',
    what: '50 nouveaux skins (chapeaux, tenues, effets), la cabine d’essayage 3D, la Collection, 12 offres par jour et une boîte pour chaque fête',
  },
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
  {
    id: 'halloween',
    emoji: '🎃',
    name: 'Mise à jour d’Halloween',
    what: 'La citrouille qui hurle et les bonbons ou sorts (visibles seulement quand l’événement Halloween est allumé)',
  },
  {
    id: 'valentin',
    emoji: '💘',
    name: 'Mise à jour de la Saint-Valentin',
    what: 'Cupidon maudit, les mots doux et les âmes sœurs en multijoueur (visibles seulement quand l’événement Saint-Valentin est allumé)',
  },
  {
    id: 'paques',
    emoji: '🐰',
    name: 'Mise à jour de Pâques',
    what: 'Le lapin fantôme et les œufs piégés (visibles seulement quand l’événement Pâques est allumé)',
  },
  {
    id: 'poisson',
    emoji: '🐟',
    name: 'Mise à jour du Poisson d’avril',
    what: 'Le poisson farceur, le monde à l’envers et les faux poissons (visibles seulement quand l’événement Poisson d’avril est allumé)',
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
