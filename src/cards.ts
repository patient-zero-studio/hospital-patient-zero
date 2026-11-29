/**
 * 🃏 The Cards update: a collectible card album « Patient Zéro ».
 * - 1 card for every escape (difficulty 2+), and a free pack of 3 every day.
 * - Duplicates are recycled into dust, and dust crafts the missing cards.
 * - A complete set gives coins (once).
 * Cards are never sold for coins.
 */
export type CardSet = 'creatures' | 'lieux' | 'objets' | 'histoire';
export type Rarity = 'commune' | 'rare' | 'epique' | 'legendaire';

export interface CardDef {
  id: string;
  name: string;
  set: CardSet;
  rarity: Rarity;
  emoji: string;
  /** the card's background (2 colours) */
  bg: [string, string];
  flavor: string;
}

export const SETS: { id: CardSet; name: string; icon: string; reward: number }[] = [
  { id: 'creatures', name: 'Les Créatures', icon: '👹', reward: 600 },
  { id: 'lieux', name: 'Les Lieux', icon: '🏚️', reward: 500 },
  { id: 'objets', name: 'Les Objets', icon: '🔦', reward: 300 },
  { id: 'histoire', name: "L'Histoire", icon: '📜', reward: 500 },
];

export const RARITY: Record<Rarity, { name: string; weight: number; dust: number; craft: number; color: string }> = {
  commune: { name: 'Commune', weight: 60, dust: 5, craft: 30, color: '#a1a1aa' },
  rare: { name: 'Rare', weight: 28, dust: 12, craft: 80, color: '#38bdf8' },
  epique: { name: 'Épique', weight: 10, dust: 35, craft: 220, color: '#c084fc' },
  legendaire: { name: 'Légendaire', weight: 2, dust: 100, craft: 600, color: '#fbbf24' },
};

const c = (id: string, name: string, set: CardSet, rarity: Rarity, emoji: string, bg: [string, string], flavor: string): CardDef => ({ id, name, set, rarity, emoji, bg, flavor });
const RED: [string, string] = ['#3a0a0a', '#0a0202'];
const GREEN: [string, string] = ['#0e2a20', '#030a08'];
const BLUE: [string, string] = ['#0c1e30', '#02060c'];
const VIOLET: [string, string] = ['#24123a', '#08040e'];
const ORANGE: [string, string] = ['#3a1e08', '#0c0602'];
const BONE: [string, string] = ['#2e2a22', '#0a0906'];

export const CARDS: CardDef[] = [
  // 👹 Creatures
  c('c-patient0', 'Le Patient Zéro', 'creatures', 'legendaire', '🧟', RED, 'Il ne court pas. Il n’a pas besoin de courir.'),
  c('c-infirmiere', "L'Infirmière", 'creatures', 'rare', '👩‍⚕️', BONE, 'Elle fait encore sa ronde. Elle compte les lits vides.'),
  c('c-rampant', 'Le Rampant', 'creatures', 'commune', '🕷️', GREEN, 'Regardez au plafond. Trop tard.'),
  c('c-mimic', 'Le Mimic', 'creatures', 'rare', '🎭', VIOLET, 'Cette voix qui t’appelle… ce n’est pas ton ami.'),
  c('c-chat', 'Le Chat noir', 'creatures', 'commune', '🐈‍⬛', BONE, 'Le seul ami qu’il vous reste ici.'),
  c('c-fouettard', 'Le Père Fouettard', 'creatures', 'epique', '🎅', RED, 'Il a une liste. Vous êtes dessus.'),
  c('c-eteigneur', "L'Éteigneur", 'creatures', 'rare', '🕯️', BLUE, 'Chaque lampe qu’il touche ne se rallume jamais.'),
  c('c-aveugle', "L'Aveugle", 'creatures', 'commune', '👁️', BONE, 'Il ne voit rien. Il entend tout.'),
  c('c-traqueur', 'Le Traqueur', 'creatures', 'rare', '🐺', GREEN, 'Il a votre odeur. Il ne la perdra plus.'),
  c('c-foret', 'La Chose des bois', 'creatures', 'epique', '🌲', GREEN, 'Les arbres ne bougent pas. Celui-là, si.'),
  c('c-cauchemar', 'Le Cauchemar de Lucas', 'creatures', 'epique', '🌀', VIOLET, 'Né d’un rêve d’enfant. Il n’a jamais grandi.'),
  c('c-clowns', 'Les Clowns', 'creatures', 'rare', '🤡', RED, 'Le spectacle commence quand les lumières s’éteignent.'),
  c('c-dormeuse', 'La Dormeuse', 'creatures', 'epique', '🛏️', BLUE, 'Regardez-la. Surtout, continuez à la regarder.'),
  c('c-berceuse', 'La Berceuse', 'creatures', 'epique', '🍼', VIOLET, 'Dodo, l’enfant do… elle cherche encore le sien.'),
  c('c-ramoneur', 'Le Ramoneur', 'creatures', 'epique', '🕳️', ORANGE, 'Toc. Toc. Il est dans les murs.'),
  c('c-toit', "L'Ombre du toit", 'creatures', 'rare', '🌑', BLUE, 'Là-haut, le vent ne couvre pas ses pas.'),
  // 🏚️ Places
  c('l-hopital', "L'Hôpital", 'lieux', 'commune', '🏥', BONE, 'Fermé depuis 1987. Officiellement.'),
  c('l-egouts', 'Les Égouts', 'lieux', 'commune', '🐀', GREEN, 'L’eau monte. Les rats savent pourquoi.'),
  c('l-dedale', 'Le Dédale', 'lieux', 'rare', '🌀', VIOLET, 'Chaque couloir ressemble au précédent. Exprès.'),
  c('l-foret', 'La Forêt', 'lieux', 'commune', '🌲', GREEN, 'La pluie efface vos traces. Pas les siennes.'),
  c('l-siteb', 'Le Site B', 'lieux', 'rare', '☢️', ORANGE, 'Le laboratoire secret. Là où tout a commencé.'),
  c('l-toit', 'Le Toit', 'lieux', 'commune', '🚁', BLUE, 'L’hélicoptère n’attendra pas.'),
  c('l-coeur', 'Le Cœur', 'lieux', 'epique', '❤️‍🔥', RED, 'Au centre de l’hôpital, quelque chose bat encore.'),
  c('l-reve', 'Le Rêve de Lucas', 'lieux', 'epique', '💭', VIOLET, 'Un rêve d’enfant… dont personne ne se réveille.'),
  c('l-donjon', 'Le Donjon', 'lieux', 'rare', '🏰', BONE, 'Même en armure, il vous trouvera.'),
  c('l-neige', 'La Nuit de neige', 'lieux', 'commune', '❄️', BLUE, 'Des traces dans la neige. Elles ne sont pas à vous.'),
  c('l-morgue', 'La Morgue', 'lieux', 'rare', '🧊', BLUE, 'Un des corps respire.'),
  c('l-maternite', 'La Maternité', 'lieux', 'rare', '🎶', VIOLET, 'Les mobiles tournent encore tout seuls.'),
  c('l-chaufferie', 'La Chaufferie', 'lieux', 'rare', '🔥', ORANGE, 'Écoutez les tuyaux.'),
  // 🔦 Objects
  c('o-lampe', 'La Lampe torche', 'objets', 'commune', '🔦', BONE, 'Votre meilleure amie. Jusqu’à la dernière pile.'),
  c('o-pile', 'La Pile', 'objets', 'commune', '🔋', BONE, 'Encore un peu de lumière.'),
  c('o-sedatif', 'La Seringue de sédatif', 'objets', 'rare', '🧪', GREEN, '5 secondes. Pas une de plus.'),
  c('o-canette', 'La Canette', 'objets', 'commune', '🥫', BONE, 'Lancez-la loin. Très loin.'),
  c('o-reveil', 'Le Réveil', 'objets', 'commune', '⏰', ORANGE, 'Dring. Tout le monde a entendu.'),
  c('o-fumigene', 'Le Fumigène', 'objets', 'rare', '💨', BONE, 'Disparaître, le temps d’un nuage.'),
  c('o-piege', 'Le Piège à mâchoires', 'objets', 'rare', '🪤', RED, 'Clac.'),
  c('o-uv', 'La Lampe UV', 'objets', 'epique', '🟣', VIOLET, 'Les murs ont des choses à vous dire.'),
  c('o-badge', 'Le Badge du labo', 'objets', 'commune', '💳', BLUE, 'Bip. Accès autorisé. Pour l’instant.'),
  c('o-talkie', 'Le Talkie-walkie', 'objets', 'commune', '📻', BONE, '« Tu m’entends ? … Qui parle ? »'),
  c('o-cassette', 'La Cassette de Moreau', 'objets', 'legendaire', '📼', RED, '« Si vous écoutez ceci, c’est que j’ai échoué. »'),
  // 📜 The story
  c('h-moreau', 'Le Dr Moreau', 'histoire', 'legendaire', '🥼', RED, 'Il appelait ça « le traitement ».'),
  c('h-lucas', 'Lucas, le Sujet 00', 'histoire', 'epique', '🧒', VIOLET, 'Le premier. Pas le dernier.'),
  c('h-elise', 'Élise, infirmière de nuit', 'histoire', 'rare', '🩺', BLUE, 'Elle a voulu sauver les enfants des tiroirs.'),
  c('h-valentin', 'C. Valentin, chambre 4', 'histoire', 'rare', '🤱', VIOLET, 'Elle n’a jamais pu voir son bébé.'),
  c('h-marcel', 'Marcel, le chauffagiste', 'histoire', 'rare', '🧰', ORANGE, 'Il a gardé une page. Une seule.'),
  c('h-bracelet', 'Le Bracelet n° 0', 'histoire', 'epique', '📿', BONE, 'Né le 3 novembre 1987, 0 h 01. Sans prénom.'),
  c('h-1987', 'La Nuit du 3 novembre 1987', 'histoire', 'legendaire', '🌘', RED, 'La nuit où tout a commencé.'),
  c('h-liste', 'La Liste de Marcel', 'histoire', 'epique', '📃', ORANGE, 'Le premier nom est barré. Remplacé par un chiffre : 0.'),
];

export const CARD_BY_ID = new Map(CARDS.map((x) => [x.id, x]));

/** A random card, weighted by rarity. */
export const drawCard = (rand = Math.random): CardDef => {
  const total = Object.values(RARITY).reduce((a, r) => a + r.weight, 0);
  let x = rand() * total;
  let rarity: Rarity = 'commune';
  for (const [k, r] of Object.entries(RARITY) as [Rarity, (typeof RARITY)[Rarity]][]) {
    x -= r.weight;
    if (x <= 0) {
      rarity = k;
      break;
    }
  }
  const pool = CARDS.filter((cd) => cd.rarity === rarity);
  return pool[Math.floor(rand() * pool.length)];
};

export interface CardCollection {
  /** how many of each card */
  have: Record<string, number>;
  dust: number;
  /** day of the last free pack */
  pack: string;
  /** sets whose reward was taken */
  claimed: CardSet[];
}

export const NEW_COLLECTION = (): CardCollection => ({ have: {}, dust: 0, pack: '', claimed: [] });

export const sanitizeCollection = (v: unknown): CardCollection => {
  const s = (v ?? {}) as Partial<CardCollection>;
  const have: Record<string, number> = {};
  for (const [k, n] of Object.entries(s.have ?? {})) if (CARD_BY_ID.has(k) && Number(n) > 0) have[k] = Math.floor(Number(n));
  return {
    have,
    dust: Math.max(0, Math.floor(Number(s.dust) || 0)),
    pack: typeof s.pack === 'string' ? s.pack : '',
    claimed: (s.claimed ?? []).filter((x): x is CardSet => SETS.some((st) => st.id === x)),
  };
};

export const setProgress = (col: CardCollection, set: CardSet) => {
  const all = CARDS.filter((x) => x.set === set);
  return { got: all.filter((x) => (col.have[x.id] ?? 0) > 0).length, total: all.length };
};

/** Recycle every duplicate (keeps 1 of each). Returns the dust gained. */
export const recycleDupes = (col: CardCollection) => {
  let gained = 0;
  for (const [id, n] of Object.entries(col.have)) {
    if (n <= 1) continue;
    const def = CARD_BY_ID.get(id)!;
    gained += (n - 1) * RARITY[def.rarity].dust;
    col.have[id] = 1;
  }
  col.dust += gained;
  return gained;
};

export const craftCard = (col: CardCollection, id: string): string | null => {
  const def = CARD_BY_ID.get(id);
  if (!def) return 'Carte inconnue.';
  if ((col.have[id] ?? 0) > 0) return 'Tu as déjà cette carte.';
  const cost = RARITY[def.rarity].craft;
  if (col.dust < cost) return 'Pas assez de poussière.';
  col.dust -= cost;
  col.have[id] = 1;
  return null;
};
