/**
 * Coins, cosmetics shop and mystery boxes. Pure functions shared by the
 * server (authoritative for accounts) and the client (display).
 */
import { SEASONS, type Season } from './seasons';
import type { WeaponKind } from './game/Weapons';
import { isPublic, type ReleaseId } from './releases';

export type Tier = 'petit' | 'moyen' | 'style' | 'exclusif';
export type Target = 'human' | 'monster';
/** What a cosmetic changes: a colour slot, an accessory or a whole outfit. */
export type Slot = 'gown' | 'hair' | 'skin' | 'eyes' | 'acc' | 'outfit' | 'fx' | 'dance' | 'lamp' | 'room' | 'pet';

export interface Cosmetic {
  id: string;
  name: string;
  target: Target;
  slot: Slot;
  /** colour (#hex) for colour slots, or an accessory / outfit id */
  value: string;
  tier: Tier;
  /** Event item: only sold during that event (never in the daily shop or boxes) */
  season?: Season;
  /** Only in the advent calendar (never sold) */
  calendarOnly?: boolean;
  /** Earned, never sold: season pass tier or player level */
  unlock?: 'pass' | 'level' | 'xmas' | 'ranked' | 'clan' | 'story' | 'gifts';
  /** 🚀 comes with an update: hidden until an admin switches it on */
  release?: ReleaseId;
}

export const TIER_PRICE: Record<Tier, number> = { petit: 100, moyen: 500, style: 1000, exclusif: 2000 };
export const TIER_LABEL: Record<Tier, string> = { petit: 'Petit skin', moyen: 'Skin moyen', style: 'Skin stylé', exclusif: 'Exclusif' };
export const TIER_COLOR: Record<Tier, string> = { petit: '#a1a1aa', moyen: '#38bdf8', style: '#c084fc', exclusif: '#fbbf24' };

/** ✨ Rarity: exclusive AND never sold (earned or advent calendar) = Légendaire */
export const isLegendary = (c: Cosmetic) => c.tier === 'exclusif' && (!!c.unlock || !!c.calendarOnly);
export const rarityLabel = (c: Cosmetic) => (isLegendary(c) ? 'Légendaire' : TIER_LABEL[c.tier]);
export const rarityColor = (c: Cosmetic) => (isLegendary(c) ? '#ff8a1a' : TIER_COLOR[c.tier]);

const c = (id: string, name: string, target: Target, slot: Slot, value: string, tier: Tier): Cosmetic => ({ id, name, target, slot, value, tier });
/** Event item (sold in the event shop while the event is on). */
const ev = (season: Season, id: string, name: string, target: Target, slot: Slot, value: string, tier: Tier, calendarOnly = false): Cosmetic => ({
  ...c(id, name, target, slot, value, tier),
  season,
  ...(calendarOnly ? { calendarOnly } : {}),
});

/** 🛍️ « Mise à jour de la Boutique »: the new collection (also sold all year in the Collection tab) */
const nb = (x: Cosmetic): Cosmetic => ({ ...x, release: 'boutique' });
/** 🎉 « Fêtes 2028 »: new event skins, added NEXT TO the old ones, each event with its own switch */
const f28 = (release: ReleaseId, x: Cosmetic): Cosmetic => ({ ...x, release });
const FEST_2028: Cosmetic[] = [
  // 🎃 Halloween 2028
  f28('halloween28', ev('halloween', 'x28-hw-out-candle', 'Sorcière aux bougies', 'human', 'outfit', 'candlewitch', 'exclusif')),
  f28('halloween28', ev('halloween', 'x28-hw-out-spider', 'Reine des araignées', 'human', 'outfit', 'spiderqueen', 'style')),
  f28('halloween28', ev('halloween', 'x28-hw-mout-spider', 'Bête-araignée', 'monster', 'outfit', 'spiderbeast', 'exclusif')),
  f28('halloween28', ev('halloween', 'x28-hw-acc-candle', 'Couronne de bougies', 'human', 'acc', 'candlecrown', 'moyen')),
  f28('halloween28', ev('halloween', 'x28-hw-acc-spider', 'Araignée géante', 'human', 'acc', 'spiderhat', 'moyen')),
  f28('halloween28', ev('halloween', 'x28-hw-macc-spider', 'Araignée géante', 'monster', 'acc', 'spiderhat', 'moyen')),
  f28('halloween28', ev('halloween', 'x28-hw-gown-blood', 'Blouse lune de sang', 'human', 'gown', '#7a0a1a', 'petit')),
  f28('halloween28', ev('halloween', 'x28-hw-eyes-ember', 'Yeux de braise', 'monster', 'eyes', '#ff6a00', 'petit')),
  // 🎄 Noël 2028
  f28('noel28', ev('noel', 'x28-nl-out-tree', 'Sapin de Noël', 'human', 'outfit', 'xmastree', 'exclusif')),
  f28('noel28', ev('noel', 'x28-nl-out-globe', 'Enfant de la boule à neige', 'human', 'outfit', 'globekid', 'style')),
  f28('noel28', ev('noel', 'x28-nl-mout-tree', 'Sapin maudit', 'monster', 'outfit', 'treebeast', 'exclusif')),
  f28('noel28', ev('noel', 'x28-nl-acc-star', 'Étoile du sapin', 'human', 'acc', 'starhat', 'moyen')),
  f28('noel28', ev('noel', 'x28-nl-acc-globe', 'Boule à neige', 'human', 'acc', 'snowglobe', 'moyen')),
  f28('noel28', ev('noel', 'x28-nl-macc-star', 'Étoile du sapin', 'monster', 'acc', 'starhat', 'moyen')),
  f28('noel28', ev('noel', 'x28-nl-hair-frost', 'Cheveux givrés', 'human', 'hair', '#cfe8ff', 'petit')),
  f28('noel28', ev('noel', 'x28-nl-skin-holly', 'Peau de houx', 'monster', 'skin', '#1f5a2a', 'petit')),
  // 💘 Saint-Valentin 2028
  f28('valentin28', ev('valentin', 'x28-vl-out-angel', 'Archange', 'human', 'outfit', 'archangel', 'exclusif')),
  f28('valentin28', ev('valentin', 'x28-vl-out-love', 'Fou amoureux', 'human', 'outfit', 'lovestruck', 'style')),
  f28('valentin28', ev('valentin', 'x28-vl-mout-cupid', 'Bête de Cupidon', 'monster', 'outfit', 'cupidbeast', 'exclusif')),
  f28('valentin28', ev('valentin', 'x28-vl-acc-halo', "Auréole d'ange", 'human', 'acc', 'angelhalo', 'moyen')),
  f28('valentin28', ev('valentin', 'x28-vl-macc-halo', "Auréole d'ange", 'monster', 'acc', 'angelhalo', 'moyen')),
  f28('valentin28', ev('valentin', 'x28-vl-gown-rose', 'Blouse rose poudré', 'human', 'gown', '#f4b8c8', 'petit')),
  f28('valentin28', ev('valentin', 'x28-vl-eyes-heart', 'Yeux cœur', 'monster', 'eyes', '#ff2a7a', 'petit')),
  // 🐰 Pâques 2028
  f28('paques28', ev('paques', 'x28-pq-out-bunny', 'Lapin tricoté', 'human', 'outfit', 'bunnyknit', 'exclusif')),
  f28('paques28', ev('paques', 'x28-pq-out-nest', 'Gardien du nid', 'human', 'outfit', 'nestkid', 'style')),
  f28('paques28', ev('paques', 'x28-pq-mout-egg', 'Bête des œufs', 'monster', 'outfit', 'eggbeast', 'exclusif')),
  f28('paques28', ev('paques', 'x28-pq-acc-nest', "Nid d'œufs", 'human', 'acc', 'nesthat', 'moyen')),
  f28('paques28', ev('paques', 'x28-pq-acc-bunny', 'Bonnet lapin', 'human', 'acc', 'bunnybeanie', 'moyen')),
  f28('paques28', ev('paques', 'x28-pq-macc-nest', "Nid d'œufs", 'monster', 'acc', 'nesthat', 'moyen')),
  f28('paques28', ev('paques', 'x28-pq-gown-lilac', 'Blouse lilas', 'human', 'gown', '#c8a8f0', 'petit')),
  f28('paques28', ev('paques', 'x28-pq-skin-pastel', 'Peau pastel', 'monster', 'skin', '#a8e0d0', 'petit')),
  // 🐟 Poisson d'avril 2028
  f28('poisson28', ev('poisson', 'x28-pa-out-bowl', 'Tête dans le bocal', 'human', 'outfit', 'fishbowlkid', 'exclusif')),
  f28('poisson28', ev('poisson', 'x28-pa-out-prank', 'Farceur', 'human', 'outfit', 'prankster', 'style')),
  f28('poisson28', ev('poisson', 'x28-pa-mout-aqua', 'Bête-aquarium', 'monster', 'outfit', 'aquabeast', 'exclusif')),
  f28('poisson28', ev('poisson', 'x28-pa-acc-bowl', 'Bocal à poisson', 'human', 'acc', 'fishbowl', 'moyen')),
  f28('poisson28', ev('poisson', 'x28-pa-acc-arrow', 'Flèche dans la tête', 'human', 'acc', 'arrowhead', 'moyen')),
  f28('poisson28', ev('poisson', 'x28-pa-macc-arrow', 'Flèche dans la tête', 'monster', 'acc', 'arrowhead', 'moyen')),
  f28('poisson28', ev('poisson', 'x28-pa-hair-teal', 'Cheveux turquoise', 'human', 'hair', '#2ae8c8', 'petit')),
  f28('poisson28', ev('poisson', 'x28-pa-eyes-fish', 'Yeux de poisson', 'monster', 'eyes', '#ffd21a', 'petit')),
];

/** 🎭🎸🏖️ The new events: their skins (sold only during the event, once its update is switched on) */
const NEW_EVENTS: Cosmetic[] = [
  // 🎭 Carnaval
  f28('carnaval', ev('carnaval', 'ev-cn-out-harlequin', 'Arlequin', 'human', 'outfit', 'harlequin', 'style')),
  f28('carnaval', ev('carnaval', 'ev-cn-out-queen', 'Reine du carnaval', 'human', 'outfit', 'carnivalqueen', 'exclusif')),
  f28('carnaval', ev('carnaval', 'ev-cn-mout-beast', 'Bête du carnaval', 'monster', 'outfit', 'carnivalbeast', 'exclusif')),
  f28('carnaval', ev('carnaval', 'ev-cn-acc-mask', 'Masque vénitien', 'human', 'acc', 'venetianmask', 'moyen')),
  f28('carnaval', ev('carnaval', 'ev-cn-acc-plume', 'Coiffe à plumes', 'human', 'acc', 'plumehat', 'moyen')),
  f28('carnaval', ev('carnaval', 'ev-cn-macc-mask', 'Masque vénitien', 'monster', 'acc', 'venetianmask', 'moyen')),
  f28('carnaval', ev('carnaval', 'ev-cn-gown-confetti', 'Blouse confettis', 'human', 'gown', '#e879f9', 'petit')),
  f28('carnaval', ev('carnaval', 'ev-cn-skin-gold', 'Peau de masque doré', 'monster', 'skin', '#e8c040', 'petit')),
  // 🎸 Fête de la musique
  f28('musique', ev('musique', 'ev-mu-out-dj', 'DJ', 'human', 'outfit', 'dj', 'exclusif')),
  f28('musique', ev('musique', 'ev-mu-out-rocker', 'Rockeur', 'human', 'outfit', 'rocker', 'style')),
  f28('musique', ev('musique', 'ev-mu-mout-rock', 'Bête du rock', 'monster', 'outfit', 'rockbeast', 'exclusif')),
  f28('musique', ev('musique', 'ev-mu-acc-dj', 'Casque de DJ', 'human', 'acc', 'djheadset', 'moyen')),
  f28('musique', ev('musique', 'ev-mu-acc-star', 'Lunettes de rock star', 'human', 'acc', 'starshades', 'moyen')),
  f28('musique', ev('musique', 'ev-mu-macc-dj', 'Casque de DJ', 'monster', 'acc', 'djheadset', 'moyen')),
  f28('musique', ev('musique', 'ev-mu-hair-neon', 'Cheveux néon', 'human', 'hair', '#22d3ee', 'petit')),
  f28('musique', ev('musique', 'ev-mu-eyes-laser', 'Yeux laser', 'monster', 'eyes', '#ff2a6a', 'petit')),
  // 🏖️ Vacances d'été
  f28('ete', ev('ete', 'ev-et-out-tourist', 'Touriste', 'human', 'outfit', 'tourist', 'style')),
  f28('ete', ev('ete', 'ev-et-out-snorkel', 'Plongeur en apnée', 'human', 'outfit', 'snorkeler', 'exclusif')),
  f28('ete', ev('ete', 'ev-et-mout-sun', 'Monstre coup de soleil', 'monster', 'outfit', 'sunburnt', 'exclusif')),
  f28('ete', ev('ete', 'ev-et-acc-straw', 'Chapeau de paille', 'human', 'acc', 'strawhat', 'moyen')),
  f28('ete', ev('ete', 'ev-et-acc-snorkel', 'Masque de plongée', 'human', 'acc', 'snorkelmask', 'moyen')),
  f28('ete', ev('ete', 'ev-et-macc-straw', 'Chapeau de paille', 'monster', 'acc', 'strawhat', 'moyen')),
  f28('ete', ev('ete', 'ev-et-gown-tropic', 'Blouse tropicale', 'human', 'gown', '#2ad8a8', 'petit')),
  f28('ete', ev('ete', 'ev-et-skin-tan', 'Peau bronzée', 'monster', 'skin', '#b8703a', 'petit')),
  // 🍀 Saint-Patrick
  f28('patrick', ev('patrick', 'ev-sp-out-lep', 'Farfadet', 'human', 'outfit', 'leprechaun', 'exclusif')),
  f28('patrick', ev('patrick', 'ev-sp-out-dancer', 'Danseur irlandais', 'human', 'outfit', 'irishdancer', 'style')),
  f28('patrick', ev('patrick', 'ev-sp-mout-bog', 'Bête des tourbières', 'monster', 'outfit', 'bogbeast', 'exclusif')),
  f28('patrick', ev('patrick', 'ev-sp-acc-hat', 'Chapeau de farfadet', 'human', 'acc', 'leprechaunhat', 'moyen')),
  f28('patrick', ev('patrick', 'ev-sp-acc-boppers', 'Serre-tête trèfles', 'human', 'acc', 'shamrockboppers', 'moyen')),
  f28('patrick', ev('patrick', 'ev-sp-macc-hat', 'Chapeau de farfadet', 'monster', 'acc', 'leprechaunhat', 'moyen')),
  f28('patrick', ev('patrick', 'ev-sp-gown-clover', 'Blouse trèfle', 'human', 'gown', '#22a050', 'petit')),
  f28('patrick', ev('patrick', 'ev-sp-eyes-emerald', "Yeux d'émeraude", 'monster', 'eyes', '#2aff7a', 'petit')),
  // 🎒 La Rentrée
  f28('rentree', ev('rentree', 'ev-rt-out-kid', 'Premier de la classe', 'human', 'outfit', 'schoolkid', 'style')),
  f28('rentree', ev('rentree', 'ev-rt-out-grad', 'Diplômé', 'human', 'outfit', 'graduate', 'exclusif')),
  f28('rentree', ev('rentree', 'ev-rt-mout-teacher', 'Le Professeur', 'monster', 'outfit', 'teacherbeast', 'exclusif')),
  f28('rentree', ev('rentree', 'ev-rt-acc-cap', 'Toque de diplômé', 'human', 'acc', 'gradcap', 'moyen')),
  f28('rentree', ev('rentree', 'ev-rt-acc-glasses', "Lunettes d'intello", 'human', 'acc', 'nerdglasses', 'moyen')),
  f28('rentree', ev('rentree', 'ev-rt-macc-glasses', "Lunettes d'intello", 'monster', 'acc', 'nerdglasses', 'moyen')),
  f28('rentree', ev('rentree', 'ev-rt-gown-board', 'Blouse tableau noir', 'human', 'gown', '#1a3a2a', 'petit')),
  f28('rentree', ev('rentree', 'ev-rt-skin-chalk', 'Peau de craie', 'monster', 'skin', '#f0f0e8', 'petit')),
];

const SHOP_UPDATE: Cosmetic[] = [
  // couleurs
  nb(c('h-gown-mint', 'Blouse menthe', 'human', 'gown', '#7ee0b8', 'petit')),
  nb(c('h-gown-night', 'Blouse bleu nuit', 'human', 'gown', '#16204a', 'petit')),
  nb(c('h-gown-coral', 'Blouse corail', 'human', 'gown', '#ff7a5a', 'petit')),
  nb(c('h-hair-red', 'Cheveux rouge feu', 'human', 'hair', '#e0201a', 'petit')),
  nb(c('h-hair-purple', 'Cheveux violets', 'human', 'hair', '#8a3ae0', 'petit')),
  nb(c('h-hair-white', 'Cheveux blancs', 'human', 'hair', '#ffffff', 'petit')),
  nb(c('m-skin-gold', 'Peau dorée', 'monster', 'skin', '#c8a040', 'petit')),
  nb(c('m-skin-ink', "Peau d'encre", 'monster', 'skin', '#14141c', 'petit')),
  nb(c('m-eyes-pink', 'Yeux roses', 'monster', 'eyes', '#ff3aa8', 'petit')),
  nb(c('m-eyes-cyan', 'Yeux cyan', 'monster', 'eyes', '#3af0ff', 'petit')),
  // chapeaux et masques (humain et monstre)
  nb(c('h-acc-tophat', 'Haut-de-forme', 'human', 'acc', 'tophat', 'moyen')),
  nb(c('m-acc-tophat', 'Haut-de-forme', 'monster', 'acc', 'tophat', 'moyen')),
  nb(c('h-acc-catears', 'Oreilles de chat', 'human', 'acc', 'catears', 'petit')),
  nb(c('m-acc-catears', 'Oreilles de chat', 'monster', 'acc', 'catears', 'moyen')),
  nb(c('h-acc-viking', 'Casque viking', 'human', 'acc', 'vikinghelm', 'style')),
  nb(c('m-acc-viking', 'Casque viking', 'monster', 'acc', 'vikinghelm', 'style')),
  nb(c('h-acc-chef', 'Toque de chef', 'human', 'acc', 'chefhat', 'moyen')),
  nb(c('h-acc-ninja', 'Masque de ninja', 'human', 'acc', 'ninjamask', 'moyen')),
  nb(c('m-acc-ninja', 'Masque de ninja', 'monster', 'acc', 'ninjamask', 'moyen')),
  nb(c('h-acc-astro', "Casque d'astronaute", 'human', 'acc', 'astrohelm', 'style')),
  nb(c('m-acc-astro', "Casque d'astronaute", 'monster', 'acc', 'astrohelm', 'style')),
  nb(c('h-acc-propeller', 'Casquette à hélice', 'human', 'acc', 'propeller', 'petit')),
  nb(c('h-acc-jester', 'Bonnet de bouffon', 'human', 'acc', 'jesterhat', 'moyen')),
  // effets animés
  nb(c('hfx-hearts', 'Cœurs flottants', 'human', 'fx', 'hearts', 'style')),
  nb(c('hfx-bubbles', 'Bulles de savon', 'human', 'fx', 'bubbles', 'style')),
  nb(c('hfx-petals', 'Pluie de pétales', 'human', 'fx', 'petals', 'style')),
  nb(c('mfx-bats', 'Nuée de chauves-souris', 'monster', 'fx', 'bats', 'exclusif')),
  nb(c('mfx-bubbles', 'Bulles des abysses', 'monster', 'fx', 'bubbles', 'style')),
  // tenues complètes
  nb(c('h-out-magician', 'Magicien', 'human', 'outfit', 'magician', 'style')),
  nb(c('h-out-chef', 'Chef cuisinier', 'human', 'outfit', 'chef', 'style')),
  nb(c('h-out-viking', 'Viking', 'human', 'outfit', 'viking', 'exclusif')),
  nb(c('h-out-ninja', 'Ninja', 'human', 'outfit', 'ninja', 'exclusif')),
  nb(c('h-out-astronaut', 'Astronaute', 'human', 'outfit', 'astronaut', 'exclusif')),
  nb(c('h-out-jester', 'Bouffon', 'human', 'outfit', 'jester', 'style')),
  nb(c('m-out-illusion', 'Illusionniste maudit', 'monster', 'outfit', 'illusion', 'exclusif')),
  nb(c('m-out-berserker', 'Berserker', 'monster', 'outfit', 'berserker', 'exclusif')),
  nb(c('m-out-alien', 'Extraterrestre', 'monster', 'outfit', 'alien', 'exclusif')),
  nb(c('m-out-ninja', 'Ninja des ombres', 'monster', 'outfit', 'shadowninja', 'style')),
  nb(c('m-out-cook', 'Cuistot de la cantine', 'monster', 'outfit', 'cook', 'style')),
  // une nouveauté pour chaque fête (dans la boutique de la fête et dans sa boîte)
  nb(ev('halloween', 'hw-out-dracula', 'Comte Dracula', 'human', 'outfit', 'dracula', 'exclusif')),
  nb(ev('halloween', 'hw-out-blackcat', 'Chat noir', 'human', 'outfit', 'blackcat', 'style')),
  nb(ev('halloween', 'hw-mout-bat', 'Chauve-souris géante', 'monster', 'outfit', 'giantbat', 'exclusif')),
  nb(ev('halloween', 'hw-acc-batwings', 'Serre-tête chauve-souris', 'human', 'acc', 'batwings', 'moyen')),
  nb(ev('valentin', 'vl-out-romeo', 'Roméo', 'human', 'outfit', 'romeo', 'exclusif')),
  nb(ev('valentin', 'vl-mout-broken', 'Cœur brisé', 'monster', 'outfit', 'brokenheart', 'exclusif')),
  nb(ev('valentin', 'vl-acc-roses', 'Couronne de roses', 'human', 'acc', 'rosecrown', 'moyen')),
  nb(ev('poisson', 'pa-out-diver', 'Scaphandrier', 'human', 'outfit', 'diver', 'exclusif')),
  nb(ev('poisson', 'pa-out-propkid', "Gamin à l'hélice", 'human', 'outfit', 'propkid', 'style')),
  nb(ev('poisson', 'pa-mout-fishman', 'Homme-poisson', 'monster', 'outfit', 'fishman', 'exclusif')),
  nb(ev('paques', 'pq-out-chick', 'Poussin', 'human', 'outfit', 'chick', 'style')),
  nb(ev('paques', 'pq-out-spring', 'Printemps', 'human', 'outfit', 'spring', 'exclusif')),
  nb(ev('paques', 'pq-mout-badegg', 'Œuf maudit', 'monster', 'outfit', 'badegg', 'exclusif')),
  nb(ev('paques', 'pq-acc-flowers', 'Couronne de fleurs', 'human', 'acc', 'flowercrown', 'moyen')),
  nb(ev('noel', 'nl-out-nutcracker', 'Casse-noisette', 'human', 'outfit', 'nutcracker', 'exclusif')),
  nb(ev('noel', 'nl-mout-snowman', 'Bonhomme de neige maléfique', 'monster', 'outfit', 'evilsnowman', 'exclusif')),
  nb(ev('chevaliers', 'kn-out-fool', 'Fou du roi', 'human', 'outfit', 'fool', 'style')),
  nb(ev('chevaliers', 'kn-mout-fool', 'Bouffon maudit', 'monster', 'outfit', 'kingsfool', 'exclusif')),
];

export const CATALOG: Cosmetic[] = [
  // ---- Petits skins (100) : couleurs ----
  c('h-gown-pink', 'Blouse rose bonbon', 'human', 'gown', '#e86aa8', 'petit'),
  c('h-gown-violet', 'Blouse violet royal', 'human', 'gown', '#6a3ab0', 'petit'),
  c('h-gown-orange', 'Blouse orange vif', 'human', 'gown', '#e8742a', 'petit'),
  c('h-gown-khaki', 'Blouse kaki', 'human', 'gown', '#5a6a3a', 'petit'),
  c('h-gown-sky', 'Blouse bleu ciel', 'human', 'gown', '#7ec8f0', 'petit'),
  c('h-hair-blue', 'Cheveux bleu électrique', 'human', 'hair', '#2a6aff', 'petit'),
  c('h-hair-pink', 'Cheveux roses', 'human', 'hair', '#ff5aa8', 'petit'),
  c('h-hair-green', 'Cheveux verts', 'human', 'hair', '#3ac06a', 'petit'),
  c('h-hair-platinum', 'Cheveux platine', 'human', 'hair', '#f0ece0', 'petit'),
  c('m-skin-toxic', 'Peau toxique', 'monster', 'skin', '#6aff4a', 'petit'),
  c('m-skin-blood', 'Peau rouge sang', 'monster', 'skin', '#b01a1a', 'petit'),
  c('m-skin-ice', 'Peau glacée', 'monster', 'skin', '#9ad8ff', 'petit'),
  c('m-skin-violet', 'Peau violette', 'monster', 'skin', '#6a3a8a', 'petit'),
  c('m-eyes-pink', 'Yeux roses', 'monster', 'eyes', '#ff5ad8', 'petit'),
  c('m-eyes-orange', 'Yeux orange', 'monster', 'eyes', '#ff8a00', 'petit'),
  c('m-gown-white', 'Lambeaux blancs', 'monster', 'gown', '#e8e8e0', 'petit'),
  // ---- Skins moyens (500) : accessoires ----
  c('h-acc-cap', 'Casquette', 'human', 'acc', 'cap', 'moyen'),
  c('h-acc-glasses', 'Lunettes', 'human', 'acc', 'glasses', 'moyen'),
  c('h-acc-mask', 'Masque chirurgical', 'human', 'acc', 'mask', 'moyen'),
  c('h-acc-headphones', 'Casque audio', 'human', 'acc', 'headphones', 'moyen'),
  c('h-acc-bandana', 'Bandana rouge', 'human', 'acc', 'bandana', 'moyen'),
  c('h-acc-beanie', 'Bonnet', 'human', 'acc', 'beanie', 'moyen'),
  c('m-acc-horns', 'Cornes', 'monster', 'acc', 'horns', 'moyen'),
  c('m-acc-chains', 'Chaînes', 'monster', 'acc', 'chains', 'moyen'),
  c('m-acc-bandages', 'Bandages', 'monster', 'acc', 'bandages', 'moyen'),
  c('m-acc-hockey', 'Masque de hockey', 'monster', 'acc', 'hockey', 'moyen'),
  // ---- Skins stylés (1000) : tenues complètes ----
  c('h-out-surgeon', 'Tenue de Chirurgien', 'human', 'outfit', 'surgeon', 'style'),
  c('h-out-doctor', 'Blouse de Docteur', 'human', 'outfit', 'doctor', 'style'),
  c('h-out-prisoner', 'Évadé de prison', 'human', 'outfit', 'prisoner', 'style'),
  c('h-out-punk', 'Punk', 'human', 'outfit', 'punk', 'style'),
  c('m-out-skeleton', 'Squelette', 'monster', 'outfit', 'skeleton', 'style'),
  c('m-out-zombie', 'Zombie', 'monster', 'outfit', 'zombie', 'style'),
  c('m-out-demon', 'Démon', 'monster', 'outfit', 'demon', 'style'),
  // ---- Exclusifs (2000) ----
  c('h-ex-gold', 'Survivant Doré', 'human', 'outfit', 'gold', 'exclusif'),
  c('h-ex-neon', 'Survivant Néon', 'human', 'outfit', 'neon', 'exclusif'),
  c('m-ex-inferno', 'Patient Infernal', 'monster', 'outfit', 'inferno', 'exclusif'),
  c('m-ex-shadow', 'Ombre', 'monster', 'outfit', 'shadow', 'exclusif'),
  c('m-ex-gold', 'Patient Doré', 'monster', 'outfit', 'goldm', 'exclusif'),

  // ---- 🎄 Noël (1er décembre → 6 janvier) ----
  ev('noel', 'h-noel-gown-red', 'Blouse rouge de Noël', 'human', 'gown', '#c8102e', 'petit'),
  ev('noel', 'h-noel-gown-pine', 'Blouse vert sapin', 'human', 'gown', '#166534', 'petit'),
  ev('noel', 'h-noel-hair-snow', 'Cheveux blanc neige', 'human', 'hair', '#f4f6ff', 'petit'),
  ev('noel', 'm-noel-skin-frost', 'Peau givrée', 'monster', 'skin', '#cfefff', 'petit'),
  ev('noel', 'm-noel-eyes-pine', 'Yeux vert sapin', 'monster', 'eyes', '#1aff5a', 'petit'),
  ev('noel', 'h-noel-santahat', 'Bonnet de Père Noël', 'human', 'acc', 'santahat', 'moyen'),
  ev('noel', 'h-noel-elfhat', 'Chapeau de lutin', 'human', 'acc', 'elfhat', 'moyen'),
  ev('noel', 'm-noel-santahat', 'Bonnet de Père Noël', 'monster', 'acc', 'santahat', 'moyen'),
  ev('noel', 'h-noel-antlers', 'Bois de renne', 'human', 'acc', 'antlers', 'moyen', true),
  ev('noel', 'm-noel-antlers', 'Bois de renne', 'monster', 'acc', 'antlers', 'moyen', true),
  ev('noel', 'h-noel-sweater', 'Pull moche de Noël', 'human', 'outfit', 'sweater', 'style'),
  ev('noel', 'h-noel-elf', 'Lutin du Père Noël', 'human', 'outfit', 'elf', 'style'),
  ev('noel', 'm-noel-yeti', 'Yéti des neiges', 'monster', 'outfit', 'yeti', 'style'),
  ev('noel', 'm-noel-ginger', 'Bonhomme pain d\'épice', 'monster', 'outfit', 'gingerbread', 'style', true),
  ev('noel', 'm-noel-krampus', 'Krampus', 'monster', 'outfit', 'krampus', 'exclusif', true),
  ev('noel', 'h-noel-santa', 'Père Noël', 'human', 'outfit', 'santa', 'exclusif', true),
  { ...ev('noel', 'm-noel-evilsanta', 'Père Noël maléfique', 'monster', 'outfit', 'evilsanta', 'exclusif', true), unlock: 'xmas' },
  // 🎁 Golden gifts hidden in every December game (5 / 15 / 30 found)
  { ...ev('noel', 'h-noel-bells', 'Collier de clochettes', 'human', 'acc', 'bellcollar', 'style', true), unlock: 'gifts' },
  { ...ev('noel', 'm-noel-fouettard', 'Père Fouettard', 'monster', 'outfit', 'fouettard', 'exclusif', true), unlock: 'gifts' },
  { ...ev('noel', 'h-noel-fouettard', 'Manteau du Père Fouettard', 'human', 'outfit', 'fouettard', 'exclusif', true), unlock: 'gifts' },

  // ---- 🎃 Halloween (1er octobre → 5 novembre) ----
  ev('halloween', 'h-hw-gown-pumpkin', 'Blouse citrouille', 'human', 'gown', '#f97316', 'petit'),
  ev('halloween', 'h-hw-hair-witch', 'Cheveux de sorcière', 'human', 'hair', '#7c3aed', 'petit'),
  ev('halloween', 'm-hw-skin-ghost', 'Peau de fantôme', 'monster', 'skin', '#e6eeee', 'petit'),
  ev('halloween', 'm-hw-eyes-lime', 'Yeux de sorcière', 'monster', 'eyes', '#b6ff00', 'petit'),
  ev('halloween', 'h-hw-witchhat', 'Chapeau de sorcière', 'human', 'acc', 'witchhat', 'moyen'),
  ev('halloween', 'h-hw-pumpkin', 'Tête de citrouille', 'human', 'acc', 'pumpkinhead', 'moyen'),
  ev('halloween', 'm-hw-witchhat', 'Chapeau de sorcière', 'monster', 'acc', 'witchhat', 'moyen'),
  ev('halloween', 'm-hw-pumpkin', 'Tête de citrouille', 'monster', 'acc', 'pumpkinhead', 'moyen'),
  ev('halloween', 'h-hw-witch', 'Sorcière', 'human', 'outfit', 'witch', 'style'),
  ev('halloween', 'h-hw-vampire', 'Vampire', 'human', 'outfit', 'vampire', 'style'),
  ev('halloween', 'm-hw-mummy', 'Momie', 'monster', 'outfit', 'mummy', 'style'),
  ev('halloween', 'h-hw-reaper', 'Faucheuse', 'human', 'outfit', 'reaper', 'exclusif'),
  ev('halloween', 'm-hw-pumpking', 'Roi Citrouille', 'monster', 'outfit', 'pumpking', 'exclusif'),

  // ---- 🐰 Pâques (une semaine avant et après Pâques) ----
  ev('paques', 'h-pq-gown-lemon', 'Blouse jaune poussin', 'human', 'gown', '#fde047', 'petit'),
  ev('paques', 'h-pq-hair-mint', 'Cheveux menthe', 'human', 'hair', '#6ee7b7', 'petit'),
  ev('paques', 'm-pq-skin-lilac', 'Peau lilas', 'monster', 'skin', '#c4b5fd', 'petit'),
  ev('paques', 'h-pq-ears', 'Oreilles de lapin', 'human', 'acc', 'bunnyears', 'moyen'),
  ev('paques', 'm-pq-ears', 'Oreilles de lapin', 'monster', 'acc', 'bunnyears', 'moyen'),
  ev('paques', 'h-pq-bunny', 'Lapin de Pâques', 'human', 'outfit', 'bunny', 'style'),
  ev('paques', 'm-pq-choco', 'Lapin en chocolat', 'monster', 'outfit', 'chocobunny', 'exclusif'),

  // ---- 💘 Saint-Valentin (7 → 16 février) ----
  ev('valentin', 'h-sv-gown-rose', 'Blouse rose tendre', 'human', 'gown', '#f9a8d4', 'petit'),
  ev('valentin', 'h-sv-hair-red', 'Cheveux rouge passion', 'human', 'hair', '#be123c', 'petit'),
  ev('valentin', 'm-sv-eyes-love', 'Yeux amoureux', 'monster', 'eyes', '#ff3a8a', 'petit'),
  ev('valentin', 'h-sv-shades', 'Lunettes cœur', 'human', 'acc', 'heartshades', 'moyen'),
  ev('valentin', 'm-sv-boppers', 'Serre-tête cœurs', 'monster', 'acc', 'heartboppers', 'moyen'),
  ev('valentin', 'h-sv-cupid', 'Cupidon', 'human', 'outfit', 'cupid', 'style'),
  ev('valentin', 'm-sv-lovebeast', 'Monstre amoureux', 'monster', 'outfit', 'lovebeast', 'exclusif'),

  // ---- 🐟 Poisson d'avril (1er → 3 avril) ----
  ev('poisson', 'h-pa-gown-sea', 'Blouse bleu océan', 'human', 'gown', '#0ea5e9', 'petit'),
  ev('poisson', 'm-pa-skin-fish', "Peau d'écailles", 'monster', 'skin', '#2dd4bf', 'petit'),
  ev('poisson', 'h-pa-fishhat', 'Poisson sur la tête', 'human', 'acc', 'fishhat', 'moyen'),
  ev('poisson', 'm-pa-fishhat', 'Poisson sur la tête', 'monster', 'acc', 'fishhat', 'moyen'),
  ev('poisson', 'h-pa-clownnose', 'Nez de clown', 'human', 'acc', 'clownnose', 'moyen'),
  ev('poisson', 'h-pa-clown', 'Clown farceur', 'human', 'outfit', 'clown', 'style'),
  ev('poisson', 'm-pa-clown', 'Clown maléfique', 'monster', 'outfit', 'clownm', 'exclusif'),

  // ---- ⚔️ Tournoi des Chevaliers (quand l'admin le lance) : le Trésor du Royaume ----
  ev('chevaliers', 'h-ch-gown', 'Tunique du royaume', 'human', 'gown', '#1d3a8a', 'petit'),
  ev('chevaliers', 'm-ch-skin', 'Écailles de dragon', 'monster', 'skin', '#2f6b2a', 'petit'),
  ev('chevaliers', 'h-ch-helm', 'Heaume de chevalier', 'human', 'acc', 'knighthelm', 'moyen'),
  ev('chevaliers', 'm-ch-helm', 'Heaume rouillé', 'monster', 'acc', 'knighthelm', 'moyen'),
  ev('chevaliers', 'm-ch-dragon', 'Dragon', 'monster', 'outfit', 'dragon', 'exclusif'),
  ev('chevaliers', 'h-squire', 'Écuyer', 'human', 'outfit', 'squire', 'moyen'),
  ev('chevaliers', 'h-knight', 'Chevalier', 'human', 'outfit', 'knight', 'style'),
  ev('chevaliers', 'l-lantern', 'Lanterne de château', 'human', 'lamp', 'llantern', 'moyen'),
  ev('chevaliers', 'l-torch', 'Torche enflammée', 'human', 'lamp', 'ltorch', 'style'),

  // ---- 🐾 Familiers : dorment sur ton lit, te suivent et te préviennent des monstres ----
  c('p-rat', 'Rat d\'égout', 'human', 'pet', 'rat', 'petit'),
  c('p-cat', 'Chat noir', 'human', 'pet', 'cat', 'moyen'),
  c('p-raven', 'Corbeau', 'human', 'pet', 'raven', 'style'),

  // ---- 🏚️ Décors de la chambre secrète, un par événement (édition limitée) ----
  ev('noel', 'r-noel', 'Chambre de Noël', 'human', 'room', 'noel', 'style'),
  ev('halloween', 'r-halloween', 'Chambre hantée', 'human', 'room', 'halloween', 'style'),
  ev('valentin', 'r-valentin', 'Chambre des amoureux', 'human', 'room', 'valentin', 'style'),
  ev('paques', 'r-paques', 'Chambre de Pâques', 'human', 'room', 'paques', 'style'),
  ev('poisson', 'r-poisson', 'Chambre du Poisson d\'avril', 'human', 'room', 'poisson', 'style'),
  // the castle: for a « Sire » of the Tournoi des Chevaliers
  { ...c('r-castle', 'Château', 'human', 'room', 'castle', 'exclusif'), unlock: 'story' },

  // ---- 🏆 Pass de saison (paliers 10, 20, 30) ----
  // 🏅 Ranked pass (earned, never sold)
  { ...c('m-rank-gladiator', 'Gladiateur de l\'arène', 'monster', 'outfit', 'gladiator', 'exclusif'), unlock: 'ranked' },
  { ...c('hfx-rank-stars', 'Étoiles du classement', 'human', 'fx', 'stars', 'exclusif'), unlock: 'ranked' },
  { ...c('h-rank-champion', 'Champion classé', 'human', 'outfit', 'champion', 'exclusif'), unlock: 'ranked' },
  // 🏆 Story trophies: beat the boss (chapter 7), finish the secret chapter
  { ...c('m-story-moreau', 'Dr Moreau (boss)', 'monster', 'outfit', 'moreau', 'exclusif'), unlock: 'story' },
  { ...c('h-story-moreau', 'Blouse du Dr Moreau', 'human', 'outfit', 'moreauh', 'exclusif'), unlock: 'story' },
  { ...c('m-story-ombre', 'L\'Ombre', 'monster', 'outfit', 'ombre', 'exclusif'), unlock: 'story' },
  // ⚔️ Finish the Dungeon (chapter 10) during the Tournoi des Chevaliers (limited edition)
  { ...c('h-story-blackknight', 'Chevalier Noir', 'human', 'outfit', 'blackknight', 'exclusif'), unlock: 'story' },
  { ...c('m-story-knightpz', 'Patient Zéro Chevalier', 'monster', 'outfit', 'knightpz', 'exclusif'), unlock: 'story' },
  { ...c('h-story-lucas', 'Pyjama de Lucas', 'human', 'outfit', 'lucas', 'exclusif'), unlock: 'story' },
  // 🔪 Imposteur: 10 wins
  { ...c('h-imp-mask', "Masque de l'imposteur", 'human', 'outfit', 'impostor', 'exclusif'), unlock: 'story' },
  // 🛡️ Clan chest (earned together, never sold)
  { ...c('h-clan-knight', 'Chevalier du clan', 'human', 'outfit', 'clanknight', 'style'), unlock: 'clan' },
  { ...c('m-clan-beast', 'Bête du clan', 'monster', 'outfit', 'clanbeast', 'exclusif'), unlock: 'clan' },
  { ...c('hfx-clan-embers', 'Braises du clan', 'human', 'fx', 'embers', 'exclusif'), unlock: 'clan' },
  // 💃 Victory dances
  c('d-jump', 'Saut de joie', 'human', 'dance', 'jump', 'petit'),
  c('d-salute', 'Salut militaire', 'human', 'dance', 'salute', 'petit'),
  c('d-guitar', 'Air guitar', 'human', 'dance', 'guitar', 'moyen'),
  c('d-flex', 'Muscles !', 'human', 'dance', 'flex', 'moyen'),
  c('d-robot', 'Danse du robot', 'human', 'dance', 'robot', 'style'),
  c('d-moon', 'Moonwalk', 'human', 'dance', 'moon', 'exclusif'),
  c('d-bow', 'Révérence', 'human', 'dance', 'bow', 'petit'),
  c('d-zombie', 'Marche du zombie', 'human', 'dance', 'zombie', 'petit'),
  c('d-chicken', 'Danse du poulet', 'human', 'dance', 'chicken', 'moyen'),
  c('d-floss', 'Floss', 'human', 'dance', 'floss', 'moyen'),
  c('d-disco', 'Disco', 'human', 'dance', 'disco', 'style'),
  c('d-break', 'Breakdance', 'human', 'dance', 'breakdance', 'exclusif'),
  // 🤠 Chapeaux, masques et tenues
  c('h-acc-eyepatch', 'Cache-œil', 'human', 'acc', 'eyepatch', 'petit'),
  c('h-acc-fedora', 'Chapeau de détective', 'human', 'acc', 'fedora', 'moyen'),
  c('h-acc-cowboy', 'Chapeau de cowboy', 'human', 'acc', 'cowboyhat', 'moyen'),
  c('h-acc-pirate', 'Tricorne de pirate', 'human', 'acc', 'piratehat', 'moyen'),
  c('m-acc-pirate', 'Tricorne de pirate', 'monster', 'acc', 'piratehat', 'moyen'),
  c('h-acc-plague', 'Masque de peste', 'human', 'acc', 'plaguemask', 'style'),
  c('m-acc-plague', 'Masque de peste', 'monster', 'acc', 'plaguemask', 'style'),
  c('h-out-cowboy', 'Cowboy', 'human', 'outfit', 'cowboy', 'style'),
  c('h-out-pirate', 'Pirate', 'human', 'outfit', 'pirate', 'style'),
  c('h-out-detective', 'Détective', 'human', 'outfit', 'detective', 'style'),
  c('h-out-plague', 'Médecin de peste', 'human', 'outfit', 'plaguedoc', 'exclusif'),
  c('m-out-plague', 'Bête de la peste', 'monster', 'outfit', 'plaguebeast', 'style'),
  c('m-out-wendigo', 'Wendigo', 'monster', 'outfit', 'wendigo', 'exclusif'),
  c('m-out-ghostpirate', 'Pirate fantôme', 'monster', 'outfit', 'ghostpirate', 'exclusif'),
  // ✨ Animated skins
  c('hfx-aura', 'Aura spectrale', 'human', 'fx', 'aura', 'exclusif'),
  c('hfx-smoke', 'Traînée de fumée', 'human', 'fx', 'smoke', 'style'),
  c('hfx-halo', 'Auréole dorée', 'human', 'fx', 'halo', 'style'),
  c('hfx-sparks', 'Survolté', 'human', 'fx', 'sparks', 'exclusif'),
  c('mfx-aura', 'Aura maudite', 'monster', 'fx', 'aura', 'exclusif'),
  c('mfx-smoke', 'Brume noire', 'monster', 'fx', 'smoke', 'style'),
  c('mfx-flames', 'Flammes infernales', 'monster', 'fx', 'flames', 'exclusif'),
  c('mfx-rainbow', 'Yeux arc-en-ciel', 'monster', 'fx', 'rainbow', 'style'),
  { ...c('h-pass-crown', 'Couronne du survivant', 'human', 'acc', 'crown', 'style'), unlock: 'pass' },
  { ...c('m-pass-toxic', 'Patient Toxique', 'monster', 'outfit', 'toxic', 'style'), unlock: 'pass' },
  { ...c('h-pass-hazmat', 'Combinaison NRBC', 'human', 'outfit', 'hazmat', 'exclusif'), unlock: 'pass' },
  // ---- ⭐ Niveaux 10, 25, 50, 100 ----
  { ...c('h-lvl-goggles', 'Lunettes de vision nocturne', 'human', 'acc', 'nightvision', 'moyen'), unlock: 'level' },
  { ...c('m-lvl-abyss', 'Créature des abysses', 'monster', 'outfit', 'abyss', 'style'), unlock: 'level' },
  { ...c('h-lvl-veteran', 'Vétéran de Saint-Aurore', 'human', 'outfit', 'veteran', 'exclusif'), unlock: 'level' },
  { ...c('m-lvl-legend', 'Patient Zéro Légendaire', 'monster', 'outfit', 'legend', 'exclusif'), unlock: 'level' },
  // ---- 🔦 Lampes de collection ----
  c('l-miner', 'Lampe de mineur', 'human', 'lamp', 'lminer', 'petit'),
  c('l-ice', 'Lampe bleu glacier', 'human', 'lamp', 'lice', 'petit'),
  c('l-candle', 'Lanterne bougie', 'human', 'lamp', 'lcandle', 'moyen'),
  c('l-green', 'Lanterne verte', 'human', 'lamp', 'lgreen', 'moyen'),
  c('l-red', 'Lampe rouge sang', 'human', 'lamp', 'lred', 'style'),
  c('l-pink', 'Néon rose', 'human', 'lamp', 'lpink', 'style'),
  c('l-gold', 'Lampe dorée', 'human', 'lamp', 'lgold', 'exclusif'),
  ...SHOP_UPDATE,
  ...FEST_2028,
  ...NEW_EVENTS,
];

export const cosmetic = (id: string) => CATALOG.find((x) => x.id === id);
/** Everyday items (daily shop, boxes, free gift): no event items. */
/** 🐾 pets come with the Knights' update (switched on by an admin) */
const regular = () => CATALOG.filter((x) => !x.season && !x.unlock && (x.slot !== 'pet' || isPublic('chevaliers')) && (!x.release || isPublic(x.release)));

/** Items sold in the event shop while the event is on. */
/** 🔒 room decors come with the Knights' update (admins only until it's released) */
const released = (x: Cosmetic) => (x.slot !== 'room' || isPublic('chevaliers')) && (!x.release || isPublic(x.release));
export const seasonShop = (season: Season | null): Cosmetic[] => (season ? CATALOG.filter((x) => x.season === season && !x.calendarOnly && released(x)) : []);

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------
export type SupplyKind = 'battery' | 'medkit' | 'sedative' | 'food' | 'alarm' | 'smoke' | 'trap';
export interface Wallet {
  coins: number;
  owned: string[];
  /** Resources won in boxes, collected from the hobo in the warehouse */
  stash: Record<SupplyKind, number>;
  /** Event treats picked up in the levels (bonbons, œufs…), per event */
  treats: Partial<Record<Season, number>>;
}

/** Admin accounts have (practically) infinite coins. */
export const INFINITE_COINS = 1_000_000_000;
/** Shows ∞ for an admin's bottomless purse. */
export const fmtCoins = (n: number) => (n >= INFINITE_COINS / 10 ? '∞' : String(n));

export const NEW_WALLET = (): Wallet => ({ coins: 100, owned: [], stash: { battery: 0, medkit: 0, sedative: 0, food: 0, alarm: 0, smoke: 0, trap: 0 }, treats: {} });

export const sanitizeWallet = (w: unknown): Wallet => {
  const src = (w ?? {}) as Partial<Wallet>;
  const base = NEW_WALLET();
  const stash = { ...base.stash };
  for (const k of Object.keys(stash) as SupplyKind[]) {
    const v = Number(src.stash?.[k]);
    if (Number.isFinite(v) && v > 0) stash[k] = Math.floor(v);
  }
  const treats: Partial<Record<Season, number>> = {};
  for (const k of SEASONS) {
    const v = Number(src.treats?.[k]);
    if (Number.isFinite(v) && v > 0) treats[k] = Math.floor(v);
  }
  return {
    coins: Number.isFinite(Number(src.coins)) ? Math.max(0, Math.floor(Number(src.coins))) : base.coins,
    owned: Array.isArray(src.owned) ? src.owned.filter((id) => typeof id === 'string' && !!cosmetic(id)) : [],
    stash,
    treats,
  };
};

/** Coins for getting out (none in Exploration). */
export const ESCAPE_REWARD = [0, 0, 20, 25, 30, 40];
/** +10 % bonus on escape coins */
export const rewardFor = (difficulty: number) => Math.round((ESCAPE_REWARD[Math.min(5, Math.max(1, Math.floor(difficulty)))] ?? 0) * 1.1);
/** Coins found during a run are capped (anti-abuse). */
export const MAX_FOUND_COINS = 120;

// ---------------------------------------------------------------------------
// Daily shop (same for everyone, changes every day at midnight UTC)
// ---------------------------------------------------------------------------
export const todayKey = (d = new Date()) => d.toISOString().slice(0, 10);

const seedRng = (key: string) => {
  let h = 1779033703 ^ key.length;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 3432918353);
  let a = (h << 13) | (h >>> 19);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pickN = <T,>(arr: T[], n: number, rnd: () => number) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};

/** Today's offers: 3 small, 2 medium, 2 stylish, 1 exclusive. */
export const dailyShop = (key = todayKey()): Cosmetic[] => {
  const rnd = seedRng('shop-' + key);
  const of = (t: Tier) => regular().filter((x) => x.tier === t);
  // 🛍️ with the Shop update: 12 offers a day instead of 8
  const big = isPublic('boutique');
  return [...pickN(of('petit'), big ? 4 : 3, rnd), ...pickN(of('moyen'), big ? 3 : 2, rnd), ...pickN(of('style'), big ? 3 : 2, rnd), ...pickN(of('exclusif'), big ? 2 : 1, rnd)];
};

// ---------------------------------------------------------------------------
// Mystery boxes
// ---------------------------------------------------------------------------
/** ✨ How rare an outfit is: 0 none, 1 stylé, 2 exclusif, 3 légendaire */
export const outfitRank = (target: Target, value?: string): 0 | 1 | 2 | 3 => {
  if (!value) return 0;
  const it = CATALOG.find((x) => x.target === target && x.slot === 'outfit' && x.value === value);
  if (!it) return 0;
  if (isLegendary(it)) return 3;
  return it.tier === 'exclusif' ? 2 : it.tier === 'style' ? 1 : 0;
};

export type BoxId = 'rare' | 'mythique' | 'legendaire' | 'exclusive';
export interface BoxDef {
  id: BoxId;
  name: string;
  price: number;
  color: string;
  /** [weight, reward] */
  table: [number, BoxRoll][];
}
type BoxRoll =
  | { kind: 'coins'; min: number; max: number }
  | { kind: 'supplies'; count: number }
  | { kind: 'skin'; tiers: Tier[] };

export const BOXES: BoxDef[] = [
  {
    id: 'rare',
    name: 'Boîte Rare',
    price: 250,
    color: '#38bdf8',
    table: [
      [45, { kind: 'coins', min: 80, max: 260 }],
      [25, { kind: 'supplies', count: 2 }],
      [30, { kind: 'skin', tiers: ['petit'] }],
    ],
  },
  {
    id: 'mythique',
    name: 'Boîte Mythique',
    price: 600,
    color: '#c084fc',
    table: [
      [30, { kind: 'coins', min: 250, max: 700 }],
      [15, { kind: 'supplies', count: 3 }],
      [40, { kind: 'skin', tiers: ['moyen'] }],
      [15, { kind: 'skin', tiers: ['style'] }],
    ],
  },
  {
    id: 'legendaire',
    name: 'Boîte Légendaire',
    price: 1200,
    color: '#f97316',
    table: [
      [25, { kind: 'coins', min: 600, max: 1500 }],
      [10, { kind: 'supplies', count: 5 }],
      [45, { kind: 'skin', tiers: ['style'] }],
      [20, { kind: 'skin', tiers: ['exclusif'] }],
    ],
  },
  {
    id: 'exclusive',
    name: 'Boîte Exclusive',
    price: 2500,
    color: '#fbbf24',
    table: [
      [15, { kind: 'coins', min: 1800, max: 3500 }],
      [55, { kind: 'skin', tiers: ['exclusif'] }],
      [30, { kind: 'skin', tiers: ['style'] }],
    ],
  },
];

export interface BoxResult {
  kind: 'coins' | 'supplies' | 'skin';
  coins?: number;
  supplies?: Partial<Record<SupplyKind, number>>;
  skin?: string;
  /** duplicate skin turned into coins */
  refund?: number;
  text: string;
}

export const SUPPLY_NAMES: Record<SupplyKind, string> = {
  battery: 'Pile',
  medkit: 'Adrénaline',
  sedative: 'Sédatif',
  food: 'Barre de céréales',
  alarm: 'Réveil',
  smoke: 'Fumigène',
  trap: 'Piège à mâchoires',
};

/** Opens a box (mutates the wallet). Returns null if not enough coins. */
export const openBox = (w: Wallet, id: BoxId, rnd: () => number = Math.random): BoxResult | null => {
  const box = BOXES.find((b) => b.id === id);
  if (!box || w.coins < box.price) return null;
  w.coins -= box.price;
  const total = box.table.reduce((s, [wt]) => s + wt, 0);
  let r = rnd() * total;
  let roll = box.table[box.table.length - 1][1];
  for (const [wt, rl] of box.table) {
    if ((r -= wt) <= 0) {
      roll = rl;
      break;
    }
  }
  if (roll.kind === 'coins') {
    const n = Math.round(roll.min + rnd() * (roll.max - roll.min));
    w.coins += n;
    return { kind: 'coins', coins: n, text: `${n} pièces` };
  }
  if (roll.kind === 'supplies') {
    const kinds: SupplyKind[] = ['battery', 'medkit', 'sedative', 'food', 'alarm', 'smoke', 'trap'];
    const got: Partial<Record<SupplyKind, number>> = {};
    for (let i = 0; i < roll.count; i++) {
      const k = kinds[Math.floor(rnd() * kinds.length)];
      got[k] = (got[k] ?? 0) + 1;
      w.stash[k] += 1;
    }
    const text = Object.entries(got)
      .map(([k, n]) => `${n}× ${SUPPLY_NAMES[k as SupplyKind]}`)
      .join(', ');
    return { kind: 'supplies', supplies: got, text: `Ressources : ${text} (à récupérer auprès du SDF)` };
  }
  const pool = regular().filter((x) => roll.tiers.includes(x.tier));
  const skin = pool[Math.floor(rnd() * pool.length)];
  if (w.owned.includes(skin.id)) {
    const refund = Math.round(TIER_PRICE[skin.tier] * 0.6);
    w.coins += refund;
    return { kind: 'skin', skin: skin.id, refund, text: `${skin.name} (déjà possédé → +${refund} pièces)` };
  }
  w.owned.push(skin.id);
  return { kind: 'skin', skin: skin.id, text: `${skin.name} — ${rarityLabel(skin)} !` };
};

// ---------------------------------------------------------------------------
// Free daily gift (once per day; coming back every day grows the streak)
// ---------------------------------------------------------------------------
export const MAX_STREAK = 7;

/** Opens today's free gift (mutates the wallet). `streak` = consecutive days, 1..7. */
export const rollDailyGift = (w: Wallet, streak: number, rnd: () => number = Math.random): BoxResult => {
  const bonus = Math.min(MAX_STREAK, Math.max(1, streak)) * 5;
  const r = rnd();
  // Day 7 in a row: always something special
  if (streak >= MAX_STREAK || r < 0.06) {
    const pool = regular().filter((x) => x.tier === 'petit' && !w.owned.includes(x.id));
    if (pool.length) {
      const skin = pool[Math.floor(rnd() * pool.length)];
      w.owned.push(skin.id);
      return { kind: 'skin', skin: skin.id, text: `${skin.name} — un skin offert !` };
    }
  }
  if (r < 0.22) {
    const kinds: SupplyKind[] = ['battery', 'medkit', 'sedative', 'food', 'alarm', 'smoke', 'trap'];
    const k = kinds[Math.floor(rnd() * kinds.length)];
    w.stash[k] += 1;
    const n = 15 + bonus;
    w.coins += n;
    return { kind: 'supplies', supplies: { [k]: 1 }, coins: n, text: `${n} pièces + 1× ${SUPPLY_NAMES[k]} (à récupérer auprès du SDF)` };
  }
  const n = Math.round(25 + rnd() * 25) + bonus;
  w.coins += n;
  return { kind: 'coins', coins: n, text: `${n} pièces` };
};

// ---------------------------------------------------------------------------
// 🎡 Wheel of fortune: one free spin a day
// ---------------------------------------------------------------------------
export interface WheelSlice {
  label: string;
  color: string;
  /** chance weight */
  w: number;
  coins?: number;
  supply?: boolean;
  skin?: boolean;
}
export const WHEEL: WheelSlice[] = [
  { label: '10 🪙', color: '#3f3f46', w: 22, coins: 10 },
  { label: '🎒 Objet', color: '#1d4ed8', w: 14, supply: true, coins: 10 },
  { label: '30 🪙', color: '#52525b', w: 20, coins: 30 },
  { label: '75 🪙', color: '#7c3aed', w: 12, coins: 75 },
  { label: '20 🪙', color: '#3f3f46', w: 18, coins: 20 },
  { label: '🎽 Skin', color: '#db2777', w: 4, skin: true },
  { label: '150 🪙', color: '#b45309', w: 6, coins: 150 },
  { label: '💰 500', color: '#ca8a04', w: 2, coins: 500 },
];

/** Spins the wheel (mutates the wallet): which slice, and what you won. */
export const spinWheel = (w: Wallet, rnd: () => number = Math.random): { index: number; result: BoxResult } => {
  const total = WHEEL.reduce((a, s) => a + s.w, 0);
  let r = rnd() * total;
  let index = 0;
  while (index < WHEEL.length - 1 && r >= WHEEL[index].w) r -= WHEEL[index++].w;
  const s = WHEEL[index];
  if (s.skin) {
    const pool = regular().filter((x) => (x.tier === 'petit' || x.tier === 'moyen') && !w.owned.includes(x.id));
    if (pool.length) {
      const skin = pool[Math.floor(rnd() * pool.length)];
      w.owned.push(skin.id);
      return { index, result: { kind: 'skin', skin: skin.id, text: `${skin.name} — ${rarityLabel(skin)} !` } };
    }
    w.coins += 120;
    return { index, result: { kind: 'coins', coins: 120, text: '120 pièces (tu as déjà tous les skins de la roue)' } };
  }
  if (s.supply) {
    const kinds: SupplyKind[] = ['battery', 'medkit', 'sedative', 'food', 'alarm', 'smoke', 'trap'];
    const k = kinds[Math.floor(rnd() * kinds.length)];
    w.stash[k] += 1;
    w.coins += s.coins ?? 0;
    return { index, result: { kind: 'supplies', supplies: { [k]: 1 }, coins: s.coins, text: `${s.coins} pièces + 1× ${SUPPLY_NAMES[k]} (à récupérer auprès du SDF)` } };
  }
  const n = s.coins ?? 0;
  w.coins += n;
  return { index, result: { kind: 'coins', coins: n, text: n >= 500 ? `JACKPOT ! ${n} pièces !` : `${n} pièces` } };
};

/** Buys one of today's offers (or an event item during its event). Returns an error message, or null on success. */
/** 🛍️ The Collection: the Shop update's everyday items, sold every day (not the event ones) */
export const collectionShop = (): Cosmetic[] => CATALOG.filter((x) => x.release === 'boutique' && !x.season);

export const buyCosmetic = (w: Wallet, id: string, key = todayKey(), season: Season | null = null, collection = false): string | null => {
  const item = cosmetic(id);
  if (!item) return 'Article inconnu.';
  if (item.unlock)
    return item.unlock === 'pass'
      ? 'Ce skin se gagne dans le pass de saison.'
      : item.unlock === 'xmas'
        ? 'Ce skin se gagne dans la Nuit de Noël (les 12 cadeaux).'
        : item.unlock === 'gifts'
          ? 'Ce skin se gagne en trouvant des cadeaux dorés en décembre (5, 15 et 30).'
        : item.unlock === 'story'
          ? 'Ce skin se gagne avec un succès (voir le menu Succès).'
          : item.unlock === 'ranked'
            ? 'Ce skin se gagne en mode classé.'
            : item.unlock === 'clan'
              ? 'Ce skin se gagne dans le coffre de clan.'
              : 'Ce skin se gagne en montant de niveau.';
  const inEvent = seasonShop(season).some((x) => x.id === id);
  if (item.season && !inEvent) return item.calendarOnly ? 'Cet article est seulement dans le calendrier de l\'Avent.' : 'L\'événement est terminé.';
  const inCollection = collection && collectionShop().some((x) => x.id === id);
  if (!inEvent && !inCollection && !dailyShop(key).some((x) => x.id === id)) return 'Cet article n\'est plus en boutique aujourd\'hui.';
  if (w.owned.includes(id)) return 'Vous l\'avez déjà.';
  const price = TIER_PRICE[item.tier];
  if (w.coins < price) return 'Pas assez de pièces.';
  w.coins -= price;
  w.owned.push(id);
  return null;
};

// ---------------------------------------------------------------------------
// 🎄 Advent calendar: one box a day from December 1st to 25th
// ---------------------------------------------------------------------------
export interface AdventReward {
  coins?: number;
  /** random resources (collected from the hobo) */
  supplies?: number;
  skin?: string;
}
/** Day N = ADVENT[N - 1]. Special skins on 6, 12, 18, 24 and the Santa outfit on the 25th. */
export const ADVENT: AdventReward[] = [
  { coins: 50 },
  { supplies: 2 },
  { skin: 'h-noel-gown-red' },
  { coins: 75 },
  { supplies: 2 },
  { skin: 'h-noel-antlers' },
  { coins: 100 },
  { skin: 'm-noel-eyes-pine' },
  { supplies: 3 },
  { coins: 120 },
  { skin: 'h-noel-hair-snow' },
  { skin: 'm-noel-antlers' },
  { coins: 150 },
  { supplies: 3 },
  { skin: 'm-noel-skin-frost' },
  { coins: 200 },
  { skin: 'h-noel-santahat' },
  { skin: 'm-noel-ginger' },
  { coins: 250 },
  { supplies: 4 },
  { skin: 'h-noel-elf' },
  { coins: 300 },
  { skin: 'm-noel-santahat' },
  { skin: 'm-noel-krampus' },
  { skin: 'h-noel-santa', coins: 500 },
];

/** Opens advent box `day` (mutates the wallet). */
export const claimAdvent = (w: Wallet, day: number, rnd: () => number = Math.random): BoxResult => {
  const r = ADVENT[day - 1];
  const parts: string[] = [];
  const result: BoxResult = { kind: 'coins', text: '' };
  if (r.skin) {
    const skin = cosmetic(r.skin)!;
    result.kind = 'skin';
    result.skin = skin.id;
    if (w.owned.includes(skin.id)) {
      const refund = Math.round(TIER_PRICE[skin.tier] * 0.6);
      w.coins += refund;
      result.refund = refund;
      parts.push(`${skin.name} (déjà possédé → +${refund} pièces)`);
    } else {
      w.owned.push(skin.id);
      parts.push(`${skin.name} — ${rarityLabel(skin)} !`);
    }
  }
  if (r.supplies) {
    const kinds: SupplyKind[] = ['battery', 'medkit', 'sedative', 'food', 'alarm', 'smoke', 'trap'];
    const got: Partial<Record<SupplyKind, number>> = {};
    for (let i = 0; i < r.supplies; i++) {
      const k = kinds[Math.floor(rnd() * kinds.length)];
      got[k] = (got[k] ?? 0) + 1;
      w.stash[k] += 1;
    }
    if (result.kind !== 'skin') result.kind = 'supplies';
    result.supplies = got;
    parts.push(
      'Ressources : ' +
        Object.entries(got)
          .map(([k, n]) => `${n}× ${SUPPLY_NAMES[k as SupplyKind]}`)
          .join(', ') +
        ' (à récupérer auprès du SDF)'
    );
  }
  if (r.coins) {
    w.coins += r.coins;
    result.coins = r.coins;
    parts.push(`${r.coins} pièces`);
  }
  result.text = parts.join(' + ');
  return result;
};

// ---------------------------------------------------------------------------
// Event treats: picked up in the levels, 500 open an event box
// ---------------------------------------------------------------------------
export const EVENT_BOX_PRICE = 500;
/** Most treats a single run can bring back (anti-abuse). */
export const MAX_TREATS_PER_RUN = 60;
/** A rare chest found in a level gives this many treats (one per run at most). */
export const TREATS_PER_CHEST = 250;
/** 🎄 Christmas night: presents hidden in the hospital */
export const XMAS_PRESENTS = 12;

/** Opens an event box with treats (mutates). Returns null if not enough treats. */
export const openEventBox = (w: Wallet, season: Season, rnd: () => number = Math.random): BoxResult | null => {
  const have = w.treats[season] ?? 0;
  if (have < EVENT_BOX_PRICE) return null;
  w.treats[season] = have - EVENT_BOX_PRICE;
  const r = rnd();
  if (r < 0.12) {
    const n = Math.round(200 + rnd() * 300);
    w.coins += n;
    return { kind: 'coins', coins: n, text: `${n} pièces` };
  }
  // Event skins (not the advent calendar ones): rarer tiers less often
  const weights: Record<Tier, number> = { petit: 40, moyen: 32, style: 20, exclusif: 8 };
  const pool = CATALOG.filter((x) => x.season === season && !x.calendarOnly && released(x));
  const total = pool.reduce((t, x) => t + weights[x.tier], 0);
  let k = rnd() * total;
  let skin = pool[pool.length - 1];
  for (const x of pool) {
    if ((k -= weights[x.tier]) <= 0) {
      skin = x;
      break;
    }
  }
  if (w.owned.includes(skin.id)) {
    const refund = Math.round(TIER_PRICE[skin.tier] * 0.6);
    w.coins += refund;
    return { kind: 'skin', skin: skin.id, refund, text: `${skin.name} (déjà possédé → +${refund} pièces)` };
  }
  w.owned.push(skin.id);
  return { kind: 'skin', skin: skin.id, text: `${skin.name} — ${rarityLabel(skin)} !` };
};

// ---------------------------------------------------------------------------
// 🎁 Festive boxes (Shop update): one per event, bought with coins any day
// ---------------------------------------------------------------------------
export const FEST_BOX_PRICE = 1500;
export const FEST_BOX_SEASONS: Season[] = ['halloween', 'noel', 'valentin', 'paques', 'poisson', 'chevaliers', 'carnaval', 'musique', 'ete', 'patrick', 'rentree'];
/** what can come out of an event's box: its shop skins (not the advent calendar or earned ones) */
export const festBoxPool = (season: Season) => CATALOG.filter((x) => x.season === season && !x.calendarOnly && !x.unlock && (x.slot !== 'room' || isPublic('chevaliers')) && (!x.release || isPublic(x.release)));
export const openFestBox = (w: Wallet, season: Season, rnd: () => number = Math.random): BoxResult | null => {
  if (!FEST_BOX_SEASONS.includes(season) || w.coins < FEST_BOX_PRICE) return null;
  const pool = festBoxPool(season);
  if (!pool.length) return null;
  w.coins -= FEST_BOX_PRICE;
  if (rnd() < 0.08) {
    const n = Math.round(600 + rnd() * 900);
    w.coins += n;
    return { kind: 'coins', coins: n, text: `${n} pièces` };
  }
  // you rarely get a skin you already have: the box prefers the ones you're missing
  const weights: Record<Tier, number> = { petit: 34, moyen: 32, style: 22, exclusif: 12 };
  const missing = pool.filter((x) => !w.owned.includes(x.id));
  const from = missing.length && rnd() < 0.75 ? missing : pool;
  const total = from.reduce((t, x) => t + weights[x.tier], 0);
  let k = rnd() * total;
  let skin = from[from.length - 1];
  for (const x of from) {
    if ((k -= weights[x.tier]) <= 0) {
      skin = x;
      break;
    }
  }
  if (w.owned.includes(skin.id)) {
    const refund = Math.round(TIER_PRICE[skin.tier] * 0.6);
    w.coins += refund;
    return { kind: 'skin', skin: skin.id, refund, text: `${skin.name} (déjà possédé → +${refund} pièces)` };
  }
  w.owned.push(skin.id);
  return { kind: 'skin', skin: skin.id, text: `${skin.name} — ${rarityLabel(skin)} !` };
};

// ---------------------------------------------------------------------------
// The hobo's goods (in-game, delivered straight into your hands)
// ---------------------------------------------------------------------------
export interface Goods {
  kind: SupplyKind | 'can' | `w-${WeaponKind}`;
  name: string;
  price: number;
  desc: string;
  /** 🔫 Armurerie update: a weapon (hidden until it's switched on) */
  weapon?: boolean;
}
export const HOBO_GOODS: Goods[] = [
  { kind: 'battery', name: 'Pile', price: 30, desc: '+55 % de batterie pour la lampe.' },
  { kind: 'food', name: 'Barre de céréales', price: 20, desc: 'Redonne du souffle.' },
  { kind: 'medkit', name: 'Adrénaline', price: 60, desc: 'Endurance au maximum + 6 s de sprint illimité.' },
  { kind: 'can', name: 'Canette', price: 10, desc: 'À lancer pour faire diversion.' },
  { kind: 'alarm', name: 'Réveil', price: 45, desc: 'Posez-le : il sonne et attire les monstres.' },
  { kind: 'sedative', name: 'Sédatif', price: 150, desc: 'Immobilise un monstre 5 secondes.' },
  { kind: 'smoke', name: 'Fumigène', price: 80, desc: 'Un nuage épais : les monstres ne vous voient plus.' },
  { kind: 'trap', name: 'Piège à mâchoires', price: 110, desc: 'Bloque 6 s le premier monstre qui marche dessus.' },
  // 🔫 L'Armurerie
  { kind: 'w-slingshot', name: 'Lance-pierre', price: 120, desc: 'Sonne une créature 2,5 s jusqu’à 15 m. 5 billes.', weapon: true },
  { kind: 'w-crowbar', name: 'Pied-de-biche', price: 150, desc: 'Un coup de près : créature sonnée 4 s. 3 coups.', weapon: true },
  { kind: 'w-camera', name: 'Appareil photo à flash', price: 180, desc: 'Éblouit toutes les créatures devant vous 3 s. 3 flashs.', weapon: true },
  { kind: 'w-extinguisher', name: 'Extincteur', price: 220, desc: 'Aveugle les créatures 3 s et vous cache dans un nuage. 2 jets.', weapon: true },
  { kind: 'w-defib', name: 'Défibrillateur', price: 300, desc: 'Une décharge à bout portant : à terre 9 s.', weapon: true },
];

/** Pays for hobo goods (mutates). Returns an error message or null. */
export const buyGoods = (w: Wallet, kind: string, weapons = false): string | null => {
  const g = HOBO_GOODS.find((x) => x.kind === kind);
  if (!g || (g.weapon && !weapons)) return 'Il n\'a pas ça.';
  if (w.coins < g.price) return 'Pas assez de pièces.';
  w.coins -= g.price;
  return null;
};

/** Takes one resource out of the stash (mutates). */
export const takeStash = (w: Wallet, kind: SupplyKind): string | null => {
  if (!(w.stash[kind] > 0)) return 'Rien de ce type dans votre réserve.';
  w.stash[kind] -= 1;
  return null;
};

/** 🏆 Skins won by finishing the story: achievement → skins */
export const STORY_SKINS: { ach: string; skins: string[] }[] = [
  { ach: 'ch7_end', skins: ['m-story-moreau', 'h-story-moreau'] },
  { ach: 'ch8_end', skins: ['m-story-ombre', 'h-story-lucas'] },
  { ach: 'imp_10', skins: ['h-imp-mask'] },
];

/** 🎁 Golden gifts found in December → exclusive skins */
export const GIFT_SKINS: [number, string][] = [
  [5, 'h-noel-bells'],
  [15, 'm-noel-fouettard'],
  [30, 'h-noel-fouettard'],
];
