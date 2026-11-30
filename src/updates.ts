/**
 * 📰 The game's updates, newest first. The first one pops up once for every
 * player after it goes online (then stays readable from the "Nouveautés" button).
 *
 * How to prepare the next one: add a new entry at the top while it's being
 * built, and only put it online when the whole update is finished.
 */
import { canSee, type ReleaseId } from './releases';

export interface GameUpdate {
  /** unique, never reused (used to remember who has seen it) */
  id: string;
  /** 🚀 the admin switch that puts it online (admin panel → Mises à jour) */
  release: ReleaseId;
  /** "Nouvelle mise à jour de …" */
  name: string;
  /** shown under the title, e.g. "25 novembre 2026" */
  date: string;
  /** ✨ new things */
  added: string[];
  /** 🔧 things that work differently */
  changed?: string[];
  /** 🗑️ things removed or made weaker */
  removed?: string[];
}

export const UPDATES: GameUpdate[] = [
  {
    id: '2026-radiologie',
    release: 'radiologie',
    name: 'Nouvelle mise à jour de la Radiologie',
    date: 'Hiver 2026',
    added: [
      "🩻 Chapitre 16 — La Radiologie : trois couloirs aux murs carrelés, des salles de radio avec leurs grandes machines, des négatoscopes qui grésillent… Retrouve les 4 clichés et sors par la porte plombée.",
      "👻 Le Négatif : une créature INVISIBLE. Tu ne la vois qu'à l'éclair bleu du scanner (toutes les quelques secondes, un sifflement te prévient) ou quand elle passe devant un négatoscope.",
      "🔴 Les pupitres de commande : appuie sur [E] pour déclencher le scanner toi-même et voir où il est.",
      "🦴 Entre deux flashs, écoute : ses os claquent de plus en plus vite quand il s'approche.",
      "⚡ Avec le 4e cliché, le scanner s'emballe et le Négatif accélère.",
      "📜 Une nouvelle fin, « Le Négatif », et le succès « Cliché final » (500 pièces).",
    ],
  },
  {
    id: '2026-garde',
    release: 'garde',
    name: 'Nouvelle mise à jour de la Garde de nuit',
    date: 'Hiver 2026',
    added: [
      "🗓️ La Garde de nuit : un calendrier de 28 nuits. Reviens chaque jour pour récupérer ta récompense : des pièces de plus en plus grosses et de l'XP.",
      "🔥 La flamme : chaque jour d'affilée ajoute +10 % de pièces, jusqu'à +100 % ! Si tu rates un jour, la flamme s'éteint… mais tu ne perds jamais ta place dans le calendrier.",
      "🎁 Nuits 7, 14, 21 et 28 : un coffre de garde avec plein de pièces et un skin de la boutique que tu n'as pas encore (un skin stylé ou exclusif la 28e nuit !).",
      "✨ Le calendrier s'ouvre tout seul quand ta récompense t'attend, et une carte « Garde de nuit » apparaît dans le menu.",
    ],
  },
  {
    id: '2026-dossier',
    release: 'dossier',
    name: 'Nouvelle mise à jour du Dossier médical',
    date: 'Hiver 2026',
    added: [
      "📋 Ton dossier médical : clique sur ton pseudo en haut du menu pour ouvrir ton profil. Tu y vois tes évasions, tes morts, ton taux de survie, ton chapitre préféré, ton record de survie et les pièces gagnées.",
      "🎖️ Un titre sur ton dossier qui évolue avec tes évasions : Nouveau patient, Patient agité, Survivant, Évadé récidiviste, Vétéran du service… jusqu'à Légende de l'hôpital (250 évasions) !",
    ],
  },
  {
    id: '2026-robots2',
    release: 'robots2',
    name: 'Nouvelle mise à jour Robots 2',
    date: 'Hiver 2026',
    added: [
      "🎨 L'atelier de R0-B1 : un nouveau bouton « Robot » dans le menu pour changer la peinture de ton petit robot.",
      "🟤 Rouille · 🩷 Bonbon · 🟩 Néon · 🟡 Or massif · ⚫ Chrome noir · 👻 Fantôme (à moitié transparent !). Chaque peinture change aussi la couleur de ses yeux.",
      "🤖 Ta peinture se voit dans toutes tes parties. Tu gardes pour toujours les peintures achetées.",
    ],
  },
  {
    id: '2026-labo',
    release: 'labo',
    name: 'Nouvelle mise à jour du Labo',
    date: 'Hiver 2026',
    added: [
      "🧪 Le Labo de Moreau : un nouveau bouton dans le menu. Fabrique des potions avec tes pièces (3 de chaque au maximum).",
      "🎒 Choisis 2 potions à emporter : elles sont dans tes mains au début de ta prochaine partie solo (une potion emportée est perdue si tu ne la bois pas).",
      "🟢 Célérité (sprint illimité) · 🟡 Élixir lumineux (lampe infinie 60 s) · 🟣 Ombre (8 s invisible) · 🔴 Sérum (soigne tout) · 🔵 Œil (sent la créature la plus proche).",
    ],
  },
  {
    id: '2026-robots',
    release: 'robots',
    name: 'Nouvelle mise à jour des Robots',
    date: 'Hiver 2026',
    added: [
      "🤖 R0-B1 : un petit robot de l'hôpital t'accompagne dans chaque partie. Il flotte derrière ton épaule.",
      "🟢🟠🔴 Sa lumière te prévient : verte quand tout est calme, orange quand une créature rôde à moins de 22 m, rouge quand elle est à moins de 10 m.",
      "📡 Il bipe de plus en plus vite quand la créature approche. Écoute-le bien… mais attention, il ne voit pas à travers tout !",
    ],
  },
  {
    id: '2026-urgences',
    release: 'urgences',
    name: 'Nouvelle mise à jour des Urgences',
    date: 'Hiver 2026',
    added: [
      "🚑 Chapitre 15 — Les Urgences : trois longs couloirs croisés, des salles d'examen sur les côtés, des fauteuils roulants abandonnés… Retrouve les 4 fiches d'admission et fuis par le quai des ambulances.",
      "🛏️ L'Ambulancier : une nouvelle créature qui pousse un brancard. Il rôde lentement… mais s'il te voit dans le même couloir, la sirène hurle, les gyrophares tournent au rouge, et il CHARGE en ligne droite !",
      "↪️ Plonge dans une salle sur le côté pour l'éviter. S'il percute un mur, il reste sonné quelques secondes : c'est le moment de filer.",
      "🚨 Avec la 4e fiche, toutes les sirènes se déclenchent et il charge encore plus vite.",
      "📜 Une nouvelle fin, « L'Ambulancier », et le succès « Code rouge » (500 pièces).",
    ],
  },
  {
    id: '2026-armurerie',
    release: 'armurerie',
    name: "Nouvelle mise à jour de l'Armurerie",
    date: 'Hiver 2026',
    added: [
      "🔫 Le SDF de l'entrepôt vend maintenant des armes ! Lance-pierre (120), Pied-de-biche (150), Appareil photo à flash (180), Extincteur (220) et Défibrillateur (300). Elles arrivent directement dans tes mains.",
      "🛠️ Nouveau dans l'Atelier : l'Étui d'arme. Niveau 1 : un lance-pierre au début de chaque partie. Niveau 2 : une arme au hasard. Niveau 3 : une arme au hasard avec une utilisation en plus.",
      "💡 Pas d'armes en Duel, en Imposteur ni en Survie.",
    ],
  },
  {
    id: '2026-armes',
    release: 'armes',
    name: 'Nouvelle mise à jour des Armes',
    date: 'Hiver 2026',
    added: [
      "🔧 Des armes ! 2 armes t'attendent au hasard dans chaque partie. Elles ne tuent pas les créatures… mais elles les assomment le temps de fuir.",
      "🔧 Le Pied-de-biche : un grand coup de près, la créature est sonnée 4 s. Il se tord après 3 coups.",
      "🧯 L'Extincteur : un jet en éventail qui aveugle toutes les créatures devant toi pendant 3 s, et un nuage qui te cache. 2 utilisations.",
      "🎯 Le Lance-pierre : vise bien, une bille sonne la créature jusqu'à 15 m. Ratée, elle fait du bruit plus loin : une diversion ! 5 billes.",
      "⚡ Le Défibrillateur : une seule décharge, à bout portant… mais la créature reste à terre 9 s.",
      "📸 L'Appareil photo à flash : il éblouit toutes les créatures devant toi pendant 3 s. 3 flashs.",
      "💡 Sélectionne l'arme dans tes mains et utilise-la comme un objet (clic ou touche d'utilisation). Les murs arrêtent tout : la créature doit être en vue.",
    ],
  },
  {
    id: '2026-succes',
    release: 'succes',
    name: 'Nouvelle mise à jour des Succès',
    date: 'Hiver 2026',
    added: [
      "🏆 14 nouveaux succès, avec plus de 2 000 pièces à gagner en tout !",
      "🃏 Cartes : « Premier tirage », « Alchimiste », « Classeur bien rempli », « Main en or », « Série complète »… et « Album complet » pour les 48 cartes (500 pièces).",
      "🕹️ Arcade : « Insérer une pièce », « Sprinteur » et « Il ne m'aura pas » à Couloir 0, « Garde de nuit » et « Personne ne sort » à Chambres hantées, et « Accro à la borne ».",
      "👻 « Chasseur d'esprits » : attrape un esprit de fête par derrière.",
      "🕳️ « Les profondeurs » : finis la Morgue, la Maternité et la Chaufferie (600 pièces).",
    ],
  },
  {
    id: '2026-arcade2',
    release: 'arcade2',
    name: 'Nouvelle mise à jour Arcade 2',
    date: 'Hiver 2026',
    added: [
      "🚪 Un 2e jeu sur la borne d'arcade : « Chambres hantées » ! Choisis ton jeu avec les onglets en haut de la borne.",
      "👹 Neuf portes de chambres s'ouvrent au hasard. Tape les créatures avant qu'elles s'échappent… mais surtout PAS les enfants ni les infirmières !",
      "🔥 Enchaîne les créatures pour monter le combo (jusqu'à x4). La créature dorée 👺 donne 100 points et une vie.",
      "⌨️ À la souris, au doigt, ou au pavé numérique (7 8 9 / 4 5 6 / 1 2 3).",
      "🏆 Son propre classement des 10 meilleurs. Les pièces sont les mêmes que Couloir 0 : 1 tous les 25 points, 150 par jour au total.",
    ],
  },
  {
    id: 'ev-esprits',
    release: 'esprits',
    name: 'Nouvelle mise à jour des Esprits',
    date: 'Toute l’année',
    added: [
      "👻 Pendant les nouveaux événements, un esprit farceur rôde dans les niveaux. S'il te voit, il te joue un mauvais tour… Attrape-le par derrière pour gagner 15 friandises !",
      "🃏 Carnaval : le Bouffon fantôme. S'il te voit, il lance des confettis, éteint ta lampe et alerte les créatures.",
      "📻 Fête de la musique : la Radio hantée. S'il te voit, elle monte le son à fond… tout l'hôpital l'entend.",
      "🐦 Vacances d'été : la Mouette fantôme. Elle crie et te vole 3 glaces !",
      "🍀 Saint-Patrick : le Farfadet. Il te fait un croche-pied : impossible de courir pendant 6 secondes.",
      "🎒 La Rentrée : le Cartable hanté. Il s'accroche à ton dos… tes pas font deux fois plus de bruit pendant 20 secondes.",
      "🎁 Et des friandises piégées : certaines rechargent ta lampe, d'autres valent 5… et d'autres font du bruit.",
    ],
  },
  {
    id: 'ev-patrick',
    release: 'patrick',
    name: 'Nouvel événement : la Saint-Patrick',
    date: '15 → 18 mars',
    added: [
      "🍀 Un nouvel événement : la Saint-Patrick, du 15 au 18 mars. Des marmites d'or sous des arcs-en-ciel… dans les couloirs de l'hôpital.",
      "☘️ Ramasse les trèfles cachés dans les niveaux, et échange-les contre des skins dans la boutique de l'événement.",
      "🎩 Nouveaux skins : « Farfadet », « Danseur irlandais » et, pour la créature, la « Bête des tourbières ». Plus le Chapeau de farfadet, le Serre-tête trèfles et 2 couleurs.",
      "🎁 Et une boîte de la Saint-Patrick dans la boutique.",
    ],
  },
  {
    id: 'ev-rentree',
    release: 'rentree',
    name: 'Nouvel événement : la Rentrée',
    date: '1er → 10 septembre',
    added: [
      "🎒 Un nouvel événement : la Rentrée, du 1er au 10 septembre. Des pupitres, des piles de livres et des pommes pour la maîtresse…",
      "✏️ Ramasse les crayons cachés dans les niveaux, et échange-les contre des skins dans la boutique de l'événement.",
      "🎓 Nouveaux skins : « Premier de la classe », « Diplômé » et, pour la créature, « Le Professeur ». Plus la Toque de diplômé, les Lunettes d'intello et 2 couleurs.",
      "🎁 Et une boîte de la Rentrée dans la boutique.",
    ],
  },
  {
    id: 'ev-carnaval',
    release: 'carnaval',
    name: 'Nouvel événement : le Carnaval',
    date: 'Carnaval',
    added: [
      "🎭 Un nouvel événement : le Carnaval, les 10 jours avant Mardi gras. L'hôpital se couvre de guirlandes, de confettis et de masques dorés.",
      "🎊 Ramasse les masques cachés dans les niveaux, et échange-les contre des skins dans la boutique du Carnaval.",
      "🃏 Nouveaux skins : « Arlequin », « Reine du carnaval » (coiffe à plumes) et, pour la créature, la « Bête du carnaval ». Plus le Masque vénitien, la Coiffe à plumes et 2 couleurs.",
      "🎁 Et une boîte du Carnaval dans la boutique.",
    ],
  },
  {
    id: 'ev-musique',
    release: 'musique',
    name: 'Nouvel événement : la Fête de la musique',
    date: '19 → 23 juin',
    added: [
      "🎸 Un nouvel événement : la Fête de la musique, du 19 au 23 juin. Des amplis et des guitares partout dans l'hôpital.",
      "🎵 Ramasse les notes de musique cachées dans les niveaux, et échange-les contre des skins dans la boutique de l'événement.",
      "🎧 Nouveaux skins : « DJ » (cheveux néon et casque lumineux), « Rockeur » (lunettes étoiles) et, pour la créature, la « Bête du rock ». Plus le Casque de DJ, les Lunettes de rock star et 2 couleurs.",
      "🎁 Et une boîte de la Fête de la musique dans la boutique.",
    ],
  },
  {
    id: 'ev-ete',
    release: 'ete',
    name: "Nouvel événement : les Vacances d'été",
    date: 'Juillet → août',
    added: [
      "🏖️ Un nouvel événement : les Vacances d'été, en juillet et en août. Parasols, transats et ballons de plage… même dans un hôpital hanté.",
      "🍦 Ramasse les glaces cachées dans les niveaux, et échange-les contre des skins dans la boutique de l'été.",
      "👒 Nouveaux skins : « Touriste » (chapeau de paille), « Plongeur en apnée » et, pour la créature, le « Monstre coup de soleil ». Plus le Chapeau de paille, le Masque de plongée et 2 couleurs.",
      "🎁 Et une boîte de l'été dans la boutique.",
    ],
  },
  {
    id: '2028-halloween',
    release: 'halloween28',
    name: "Nouvelle mise à jour d'Halloween 2028",
    date: 'Halloween 2028',
    added: [
      "🕯️ Nouveaux skins d'Halloween ! « Sorcière aux bougies » (une couronne de bougies qui fondent, et des braises) et « Reine des araignées ».",
      "🕷️ Pour la créature : la « Bête-araignée », avec une énorme araignée sur la tête et une nuée de chauves-souris.",
      "🎩 Nouveaux chapeaux : la Couronne de bougies et l'Araignée géante. Et 2 nouvelles couleurs.",
      "🎁 Tous les anciens skins d'Halloween sont toujours là : les nouveaux s'ajoutent à la boutique de l'événement et à la boîte d'Halloween.",
    ],
  },
  {
    id: '2028-noel',
    release: 'noel28',
    name: 'Nouvelle mise à jour de Noël 2028',
    date: 'Noël 2028',
    added: [
      "🎄 Nouveaux skins de Noël ! « Sapin de Noël » (avec son étoile dorée et ses boules) et « Enfant de la boule à neige », la tête dans une boule à neige.",
      "🌲 Pour la créature : le « Sapin maudit », couvert de bonbons, sous la neige.",
      "⭐ Nouveaux chapeaux : l'Étoile du sapin et la Boule à neige. Et 2 nouvelles couleurs.",
      "🎁 Tous les anciens skins de Noël sont toujours là : les nouveaux s'ajoutent à la boutique de l'événement et à la boîte de Noël.",
    ],
  },
  {
    id: '2028-valentin',
    release: 'valentin28',
    name: 'Nouvelle mise à jour de la Saint-Valentin 2028',
    date: 'Saint-Valentin 2028',
    added: [
      "😇 Nouveaux skins de la Saint-Valentin ! « Archange » (auréole dorée et ailes) et « Fou amoureux ».",
      "💘 Pour la créature : la « Bête de Cupidon », avec son auréole et sa cape.",
      "✨ Nouveau chapeau : l'Auréole d'ange. Et 2 nouvelles couleurs.",
      "🎁 Tous les anciens skins de la Saint-Valentin sont toujours là : les nouveaux s'ajoutent à la boutique de l'événement et à la boîte de la Saint-Valentin.",
    ],
  },
  {
    id: '2028-paques',
    release: 'paques28',
    name: 'Nouvelle mise à jour de Pâques 2028',
    date: 'Pâques 2028',
    added: [
      "🐰 Nouveaux skins de Pâques ! « Lapin tricoté » (un bonnet à longues oreilles) et « Gardien du nid ».",
      "🥚 Pour la créature : la « Bête des œufs », avec un nid d'œufs peints sur la tête.",
      "🪺 Nouveaux chapeaux : le Nid d'œufs et le Bonnet lapin. Et 2 nouvelles couleurs.",
      "🎁 Tous les anciens skins de Pâques sont toujours là : les nouveaux s'ajoutent à la boutique de l'événement et à la boîte de Pâques.",
    ],
  },
  {
    id: '2028-poisson',
    release: 'poisson28',
    name: "Nouvelle mise à jour du Poisson d'avril 2028",
    date: "Poisson d'avril 2028",
    added: [
      "🐠 Nouveaux skins du Poisson d'avril ! « Tête dans le bocal » (avec un vrai poisson rouge) et « Farceur », une flèche à travers la tête.",
      "🫧 Pour la créature : la « Bête-aquarium », la tête dans un bocal.",
      "🏹 Nouveaux chapeaux : le Bocal à poisson et la Flèche dans la tête. Et 2 nouvelles couleurs.",
      "🎁 Tous les anciens skins du Poisson d'avril sont toujours là : les nouveaux s'ajoutent à la boutique de l'événement et à la boîte du Poisson d'avril.",
    ],
  },
  {
    id: '2026-cartes',
    release: 'cartes',
    name: 'Nouvelle mise à jour des Cartes',
    date: 'Hiver 2026',
    added: [
      "🃏 L'album de cartes Patient Zéro : 48 cartes à collectionner (les créatures, les lieux, les objets et toute l'histoire de 1987). Bouton « Cartes » dans le menu.",
      "✨ 4 raretés : Commune, Rare, Épique (holographique) et Légendaire (dorée et brillante).",
      "🏃 Chaque évasion (Normal ou plus) te donne une carte au hasard, et tu as un paquet de 3 cartes gratuit tous les jours.",
      "♻️ Les doubles se recyclent en poussière, et la poussière sert à fabriquer les cartes qui te manquent.",
      "🏆 Termine une série (Créatures, Lieux, Objets, Histoire) pour gagner jusqu'à 600 pièces.",
    ],
  },
  {
    id: '2026-arcade',
    release: 'arcade',
    name: "Nouvelle mise à jour de l'Arcade",
    date: 'Hiver 2026',
    added: [
      "🕹️ La borne d'arcade : une vieille borne retrouvée dans la salle de repos du personnel. Bouton « Arcade » dans le menu, à droite.",
      "🏃 Couloir 0 : un mini-jeu rétro. Fuis le Patient Zéro dans un couloir sans fin ! Change de couloir (← →), glisse sous les rideaux (↓), évite les brancards et les fauteuils roulants. Sur téléphone : balaie l'écran.",
      "💊 Ramasse les pilules (+10 points) et les piles : ta lampe se vide, et dans le noir on ne voit plus rien venir…",
      "😱 Chaque choc le laisse te rattraper. Deux chocs de suite… il t'a eu.",
      "🏆 Un classement des 10 meilleurs scores, et des pièces : 1 pièce tous les 25 points, jusqu'à 150 pièces par jour.",
    ],
  },
  {
    id: '2026-chaufferie',
    release: 'chaufferie',
    name: 'Nouvelle mise à jour de la Chaufferie',
    date: 'Hiver 2026',
    added: [
      "🔥 Chapitre 14 — La Chaufferie : tout au fond du sous-sol, les chaudières de l'hôpital. Moreau a ouvert le gaz avant de fuir pour tout faire sauter, preuves comprises. Ferme les 4 vannes de gaz et grimpe à l'échelle de service.",
      "🕳️ Le Ramoneur : une nouvelle créature qui vit dans les conduits. Tu l'entends ramper dans les tuyaux (toc… toc…), de plus en plus fort quand il approche. Il suit le bruit… et surgit de la grille la plus proche !",
      "🔧 Les vannes grincent : chaque vanne fermée résonne dans tous les tuyaux. Il sait où tu es. Ferme-la, puis file.",
      "💨 La vapeur : les chaudières crachent de la vapeur de temps en temps. Dans le nuage, il ne peut pas te voir… et il ne sort pas de sa grille.",
      "🚨 À la dernière vanne, il sort pour de bon, et il est rapide. Cours jusqu'à l'échelle !",
      "📜 Une nouvelle fin, « Le Ramoneur », 3 nouveaux documents, et le succès « Gaz coupé » (500 pièces).",
    ],
  },
  {
    id: '2026-maternite',
    release: 'maternite',
    name: 'Nouvelle mise à jour de la Maternité',
    date: 'Hiver 2026',
    added: [
      "🍼 Chapitre 13 — La Maternité : le dernier étage de l'hôpital, fermé depuis 1987. Papier peint délavé, rangées de berceaux, landaus rouillés… Retrouve les 4 bracelets de naissance et sors par les portes de la nurserie.",
      "🎶 La Berceuse : une nouvelle créature qui chante en marchant (écoute-la pour savoir où elle est). Elle te repère à la lampe, à la vue et au bruit. Accroupi dans le noir, elle a du mal à te voir.",
      "🎵 Les boîtes à musique : remonte-en une [E] et elle viendra bercer ce berceau pendant 20 secondes. Une seule fois par boîte : choisis bien le moment !",
      "😢 Les berceaux qui pleurent : certains ne sont pas vides. Passe debout à côté et le bébé se met à pleurer… elle arrive en courant. Passe accroupi.",
      "🚨 La fuite finale : avec le 4e bracelet, les veilleuses deviennent rouges et elle te poursuit, plus vite que jamais.",
      "📜 Une nouvelle fin, « La Berceuse » (on apprend où est né le Patient Zéro), et le succès « Berceuse interrompue » (450 pièces).",
    ],
  },
  {
    id: '2026-morgue',
    release: 'morgue',
    name: 'Nouvelle mise à jour de la Morgue',
    date: 'Hiver 2026',
    added: [
      "🧊 Chapitre 12 — La Morgue : sous l'hôpital, les chambres froides que personne ne visite plus. Carrelage blanc, tiroirs en acier, des corps sous des draps… Retrouve les 4 étiquettes des patients disparus et prends le monte-charge.",
      "🛏️ La Dormeuse : une nouvelle créature cachée parmi les corps. Fais du bruit près d'elle et elle se réveille. Quand tu la regardes, elle s'effondre et fait la morte… mais dès que tu tournes le dos, elle se relève.",
      "📜 Une nouvelle fin, « La Dormeuse », et le succès « Ronde de nuit » (400 pièces).",
    ],
  },
  {
    id: '2027-paques',
    release: 'paques',
    name: 'Nouvelle mise à jour de Pâques',
    date: 'Pâques',
    added: [
      "🐰 Le lapin fantôme : pendant Pâques, un lapin fantôme aux yeux rouges sautille dans les niveaux. S'il te voit, il tape du pied (les créatures entendent) et te vole 3 œufs ! Attrape-le par derrière pour gagner 15 œufs.",
      "🥚 Les œufs piégés : certains œufs éclatent en confettis bruyants… d'autres sont en chocolat noir (ta lampe est rechargée) ou en or (+5).",
    ],
  },
  {
    id: '2026-boutique',
    release: 'boutique',
    name: 'Nouvelle mise à jour de la Boutique',
    date: 'Hiver 2026',
    added: [
      "🪞 La cabine d'essayage : la boutique est plus grande et te montre chaque skin en 3D, directement sur TON personnage, qui tourne. Clique sur un article pour l'essayer.",
      "✨ Plus de 50 nouveaux skins : Magicien, Viking, Ninja, Astronaute, Chef cuisinier, Bouffon… et pour la créature : Extraterrestre, Berserker, Illusionniste maudit, Ninja des ombres.",
      "🎩 12 nouveaux chapeaux et masques (haut-de-forme, oreilles de chat, casque viking, casque d'astronaute, casquette à hélice…) qui vont sur l'humain ET sur la créature.",
      "💕 4 nouveaux effets animés : cœurs flottants, bulles de savon, pluie de pétales et nuée de chauves-souris.",
      "📚 La Collection : un nouvel onglet où les nouveaux skins sont en vente tous les jours.",
      "🎉 Les boîtes des fêtes : une boîte pour chaque fête (Halloween, Noël, Saint-Valentin, Pâques, Poisson d'avril, Chevaliers), toute l'année, avec ses skins — même quand la fête est finie.",
      "🎃 Une nouveauté pour chaque fête : Comte Dracula, Chat noir, Roméo, Scaphandrier, Poussin, Printemps, Casse-noisette, Fou du roi, Bonhomme de neige maléfique…",
    ],
    changed: ["🛒 Les offres du jour passent de 8 à 12 articles."],
  },
  {
    id: '2027-halloween',
    release: 'halloween',
    name: "Nouvelle mise à jour d'Halloween",
    date: 'Halloween',
    added: [
      "🎃 La citrouille qui hurle : pendant Halloween, une citrouille fantôme flotte dans les niveaux. Si elle te voit, elle hurle et toutes les créatures savent où tu es ! Approche-la par derrière pour l'éclater et gagner 15 bonbons.",
      "🍬 Bonbon ou sort : certains bonbons sont ensorcelés… un sachet entier de bonbons, ou un sort (ta lampe s'éteint, des chauves-souris crient).",
    ],
  },
  {
    id: '2027-valentin',
    release: 'valentin',
    name: 'Nouvelle mise à jour de la Saint-Valentin',
    date: 'Saint-Valentin',
    added: [
      "💘 Cupidon maudit : pendant la Saint-Valentin, un petit Cupidon aux yeux rouges vole dans les niveaux. Si sa flèche te touche, coup de foudre : impossible de courir pendant 7 secondes ! Attrape-le par derrière pour gagner 15 cœurs.",
      "💌 Les mots doux : certains cœurs cachent un mot doux qui recharge ta lampe, ou une boîte de chocolats (+5 cœurs).",
      "💞 Âmes sœurs (Multijoueur) : restez côte à côte avec un coéquipier, toutes les 30 secondes ensemble vous gagnez 5 cœurs.",
    ],
  },
  {
    id: '2027-poisson',
    release: 'poisson',
    name: "Nouvelle mise à jour du Poisson d'avril",
    date: "Poisson d'avril",
    added: [
      "🐟 Le poisson farceur : un gros poisson en papier nage dans les airs. S'il te voit, il te colle un poisson dans le dos : tes pas font deux fois plus de bruit pendant 25 secondes ! Attrape-le par derrière pour gagner 15 poissons.",
      "🙃 Le monde à l'envers : certains poissons retournent l'écran pendant 5 secondes…",
      "🎣 Les faux poissons : attention, certains sont en plastique ! Mais d'autres sont un banc entier (+5).",
    ],
  },
  {
    id: '2026-folie',
    release: 'folie',
    name: 'Nouvelle mise à jour de la Folie',
    date: 'Hiver 2026',
    added: [
      "📼 Revoir la partie : après une mort ou une victoire, revois toute ta partie vue de dessus — ton chemin, celui des créatures, et les moments chauds. Pause, accéléré x8, suivre ou vue entière.",
      "🧠 Hallucinations : plus tu es stressé, plus le jeu te ment. Des pas derrière toi, une ombre au bout du couloir qui disparaît quand tu la regardes, une porte qui claque… (Normal et plus, désactivable dans les options).",
      "😈 Mode Possédé (Multijoueur, 4 à 8 joueurs) : de temps en temps, l'un de vous est possédé par le Patient Zéro pendant 20 secondes, en secret. Il court plus vite et met à terre ceux qu'il touche…",
      "🚪 Portes qui grincent : environ une porte sur trois grince fort quand tu l'ouvres debout — les monstres l'entendent de loin. Accroupi [C], elle s'ouvre en douceur.",
      "📞 Le téléphone qui sonne (chapitre 1, Normal et plus) : de vieux téléphones sonnent dans l'hôpital. Décroche… la voix te donne un vrai conseil, ou te ment pour t'attirer dans un piège.",
    ],
    changed: ["🔔 Le Père Fouettard a un nouveau look : un vieux masque de bois qui ricane, et une peau grise de cendre."],
  },
  {
    id: '2026-noel',
    release: 'noel',
    name: 'Nouvelle mise à jour de Noël',
    date: 'Décembre 2026',
    added: [
      "🧝 Le lutin farceur : pendant Noël, un lutin se cache dans les niveaux. Il te vole des objets en ricanant… attrape-le pour récupérer ton butin et une récompense !",
      "⛄ La bataille de boules de neige (Multijoueur) : une grande bataille dans la neige, seulement pendant Noël.",
    ],
  },
  {
    id: '2026-chevaliers',
    release: 'chevaliers',
    name: 'Nouvelle mise à jour des Chevaliers',
    date: 'Décembre 2026',
    added: [
      "🏰 Chapitre 10 — Le Donjon : une crypte oubliée sous l'hôpital. Retrouve les 3 blasons du royaume, tire le levier et fuis par le pont-levis. Ouvert à tout le monde !",
      "⚔️ Le Patient Zéro en armure : dans le Donjon, ta lampe ne lui fait plus peur. Tu l'entends arriver de loin… Fais tomber une herse [E] devant lui pour le coincer !",
      "🐉 Le dragon : il dort dans l'aile est du Donjon. Marche accroupi… s'il se réveille, il crache du feu. Même le Patient Zéro en a peur !",
      "🗡️ L'épée dans la pierre : 3 essais bruyants pour l'arracher. Elle te sauve UNE fois du Chevalier.",
      "📜 5 parchemins racontent l'histoire de l'armure maudite. Trouve-les tous : un mur s'ouvre sur le trésor de l'ordre (+150 pièces).",
      "⚔️ Duel des Chevaliers : le Donjon à 2 en ligne (menu Multijoueur). Blason = 3 points, parchemin = 1, trésor = 2. Le meilleur gagne !",
      "👑 Quêtes du Roi : sors du Donjon, coince le Chevalier sous une herse, sors en Difficile et en moins de 6 minutes… et tu deviens « Sire » à côté de ton pseudo.",
      "🏚️ Ta chambre secrète devient la chambre 104 en 3D : toi, ta créature, et ta collection exposée (vitrine, lampes, coupes). Et un décor à choisir dans Personnaliser : Noël, Halloween, Saint-Valentin, Pâques, Poisson d'avril (dans la boutique de chaque événement) et le Château.",
      "🖼️ Ta chambre 104 s'enrichit : des tableaux de tes meilleurs moments, un juke-box qui joue ta musique préférée (tes amis l'entendent en visite), et une armoire où tu exposes ton skin ou ton armure préférée (Personnaliser).",
      "🐾 Familiers : un chat noir, un corbeau ou un rat. Il dort sur ton lit au début de la partie, puis te suit partout et te prévient quand un monstre approche.",
      "🏆 Concours de la plus belle chambre : vote pour la chambre de tes amis (une fois par semaine). La gagnante reçoit 300 pièces et une couronne d'or exposée.",
      "⏳ ÉDITION LIMITÉE, seulement pendant le Tournoi des Chevaliers : skins Écuyer, Chevalier, Dragon et heaumes (Trésor du Royaume et boutique du Tournoi), Torche enflammée et Lanterne de château, Chevalier Noir et Patient Zéro Chevalier (sors du Donjon pendant le Tournoi), la musique « Le Donjon », et la chambre en château pour les « Sire ».",
    ],
  },
];

/** the updates this player can read (switched on, or everything for admins), newest first */
export const visibleUpdates = () => UPDATES.filter((u) => canSee(u.release));
/** its achievements, hidden from the others until then */
export const KNIGHTS_ACHS = ['ch10_end', 'king_herse', 'king_hard', 'king_fast'];

const SEEN_KEY = 'pz-update-seen';
export const updateSeen = (): boolean => {
  try {
    const latest = visibleUpdates()[0];
    return !latest || localStorage.getItem(SEEN_KEY) === latest.id;
  } catch {
    return true;
  }
};
export const markUpdateSeen = () => {
  try {
    const latest = visibleUpdates()[0];
    if (latest) localStorage.setItem(SEEN_KEY, latest.id);
  } catch {
    /* private mode: it will show again, no big deal */
  }
};
