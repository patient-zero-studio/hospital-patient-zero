import React, { useEffect, useState } from 'react';
import { Coins, Crown, Gift, Loader2, ShoppingBag, Sparkles, X } from 'lucide-react';
import { ADVENT, BOXES, EVENT_BOX_PRICE, FEST_BOX_PRICE, FEST_BOX_SEASONS, collectionShop, festBoxPool, TREATS_PER_CHEST, BoxId, BoxResult, CATALOG, Cosmetic, TIER_COLOR, TIER_LABEL, TIER_PRICE, cosmetic, fmtCoins, isLegendary, rarityColor, rarityLabel } from '../economy';
import { ChestReveal } from './ChestReveal';
import { WheelSpin } from './WheelSpin';
import { api, AdminUser, Boost, BoostKind, Outage, WalletView } from '../net/api';
import { SEASON_INFO, Season, SeasonSetting } from '../seasons';
import { AdminDashboard } from './AdminDashboard';
import { RELEASES, ReleaseId, canSee, getReleases, onReleasesChange, setReleases } from '../releases';
import { Preview } from './CustomizeMenu';
import { Appearance, DEFAULT_APPEARANCE } from '../appearance';

/** 👁 Your current look, wearing the item you want to try */
const withItem = (look: Appearance, c: Cosmetic): Appearance => {
  const h = { ...look.human };
  const m = { ...look.monster };
  if (c.target === 'human') (h as Record<string, string>)[c.slot] = c.value;
  else (m as Record<string, string>)[c.slot] = c.value;
  // an outfit replaces the colours: keep it readable by clearing a clashing accessory
  return { human: h, monster: m };
};

/** 🚀 Admin: put an update online for everybody (or take it back), whenever you want. */
const ReleaseSwitch: React.FC<{ token: string }> = ({ token }) => {
  const [rel, setRel] = useState(getReleases());
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => onReleasesChange(() => setRel(getReleases())), []);
  const toggle = async (id: ReleaseId, name: string) => {
    const on = !rel[id];
    if (on && !window.confirm(`Mettre en ligne « ${name} » pour TOUS les joueurs ?

Ils verront la fenêtre « Nouvelle mise à jour » à leur prochaine visite.`)) return;
    setBusy(id);
    setMsg(null);
    try {
      const r = await api.adminRelease(token, id, on);
      setReleases(r.releases);
      setRel(getReleases());
      setMsg({ ok: true, text: on ? `🚀 « ${name} » est en ligne pour tout le monde !` : `« ${name} » est retirée (seuls les admins la voient).` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mb-5 p-3 border-2 border-emerald-800 bg-emerald-950/20">
      <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-emerald-400 mb-1">🚀 Mises à jour</div>
      <p className="text-[10px] font-mono text-zinc-500 mb-2">
        Éteinte : seuls les admins la voient (pour l'essayer). Allumée : tout le monde l'a, avec la fenêtre « Nouvelle mise à jour ». Tu peux l'éteindre à nouveau quand tu veux.
      </p>
      <div className="space-y-1.5">
        {RELEASES.map((r) => {
          const on = !!rel[r.id];
          return (
            <div key={r.id} className={`flex items-center gap-2 p-2 border ${on ? 'border-emerald-600 bg-emerald-950/40' : 'border-zinc-800 bg-black/40'}`}>
              <div className="text-2xl">{r.emoji}</div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-mono font-bold text-zinc-100">{r.name}</div>
                <div className="text-[10px] font-mono text-zinc-500 leading-snug">{r.what}</div>
              </div>
              <button
                disabled={busy !== null}
                onClick={() => toggle(r.id, r.name)}
                className={`shrink-0 px-3 py-2 text-[11px] font-mono font-bold uppercase tracking-widest border ${on ? 'border-emerald-400 bg-emerald-700 text-white' : 'border-zinc-600 text-zinc-300 hover:border-emerald-400'}`}
              >
                {busy === r.id ? '…' : on ? '✅ En ligne' : '⏸️ Éteinte'}
              </button>
            </div>
          );
        })}
      </div>
      {msg && <p className={`text-[11px] font-mono mt-2 ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
    </div>
  );
};

/** 👑 Owner: give a username to make that player an admin (or take it back). */
const AdminsPanel: React.FC<{ token: string }> = ({ token }) => {
  const [list, setList] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.adminList(token).then((r) => setList(r.admins)).catch(() => {});
  }, [token]);
  const set = async (who: string, on: boolean) => {
    if (!who.trim()) return;
    if (on && !window.confirm(`Nommer « ${who.trim()} » admin ?\n\nIl aura l'onglet Admin et tous ses boutons (mises à jour, événements, joueurs…), mais pas tes avantages (pièces infinies, tous les skins).`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.setAdmin(token, who.trim(), on);
      setList(r.admins);
      setName('');
      setMsg({ ok: true, text: on ? `👑 « ${r.name} » est maintenant admin.` : `« ${r.name} » n'est plus admin.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mb-5 p-3 border-2 border-amber-700 bg-amber-950/20">
      <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-amber-400 mb-1">👑 Admins</div>
      <p className="text-[10px] font-mono text-zinc-500 mb-2">Écris le pseudo d'un joueur pour le nommer admin : il aura tous les boutons de l'onglet Admin, mais pas tes avantages (pièces infinies, tous les skins…). Toi seul peux nommer ou retirer des admins.</p>
      <div className="flex gap-2 mb-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && set(name, true)}
          placeholder="Pseudo du joueur"
          maxLength={16}
          className="flex-1 min-w-0 px-2 py-2 bg-black border border-zinc-700 text-zinc-100 text-xs font-mono focus:border-amber-500 outline-none"
        />
        <button disabled={busy || !name.trim()} onClick={() => set(name, true)} className="px-3 py-2 border border-amber-500 text-amber-200 text-[11px] font-mono font-bold uppercase tracking-widest hover:bg-amber-900/40 disabled:opacity-40">
          {busy ? '…' : 'Nommer admin'}
        </button>
      </div>
      {list.length ? (
        <div className="flex flex-wrap gap-1.5">
          {list.map((a) => (
            <span key={a} className="flex items-center gap-1.5 px-2 py-1 border border-zinc-700 bg-black/40 text-[11px] font-mono text-zinc-200">
              👑 {a}
              <button disabled={busy} onClick={() => window.confirm(`Retirer « ${a} » des admins ?`) && set(a, false)} className="text-red-400 hover:text-red-300" title="Retirer">
                ✕
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[10px] font-mono text-zinc-600">Aucun admin nommé pour l'instant.</p>
      )}
      {msg && <p className={`text-[11px] font-mono mt-2 ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
    </div>
  );
};

/** Admin: start or stop an event (Christmas / Halloween…) for every player. */
const SeasonSwitch: React.FC<{ value: SeasonSetting; onSet: (s: SeasonSetting) => Promise<void> }> = ({ value, onSet }) => {
  const [busy, setBusy] = useState(false);
  const opts: [SeasonSetting, string][] = [
    ['auto', '📅 Automatique (dates)'],
    ['noel', '🎄 Noël maintenant'],
    ['halloween', '🎃 Halloween maintenant'],
    ['paques', '🐰 Pâques maintenant'],
    ['valentin', '💘 Saint-Valentin maintenant'],
    ['poisson', "🐟 Poisson d'avril maintenant"],
    ['chevaliers', '⚔️ Tournoi des Chevaliers'],
    ['carnaval', '🎭 Carnaval maintenant'],
    ['musique', '🎸 Fête de la musique maintenant'],
    ['ete', "🏖️ Vacances d'été maintenant"],
    ['patrick', '🍀 Saint-Patrick maintenant'],
    ['rentree', '🎒 La Rentrée maintenant'],
    ['off', '⛔ Aucun événement'],
  ];
  return (
    <div className="mb-5 p-3 border border-zinc-800 bg-black/40">
      <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-2">🎉 Événement pour tous les joueurs (Noël, Halloween, Saint-Valentin…)</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
        {opts.map(([v, label]) => (
          <button
            key={v}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSet(v);
              } finally {
                setBusy(false);
              }
            }}
            className={`px-2 py-2 border text-[11px] font-mono ${value === v ? 'border-amber-400 text-amber-200 bg-amber-950/40' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-[10px] font-mono text-zinc-600 mt-2">
        Automatique : Saint-Valentin 7 → 16 février, Poisson d'avril 1er → 3 avril, Pâques ± 7 jours, Halloween 1er octobre → 5 novembre, Noël 1er décembre → 6 janvier. Les cases du calendrier s'ouvrent une par une : case 1 le 1er décembre, case 2 le
        2 décembre… jusqu'à la case 25 le 25 décembre (pour tout le monde, admins compris).
      </p>
    </div>
  );
};

/** Admin: ⚡ the big power cut, now or later. Every game running at that moment goes dark. */
const OutageSwitch: React.FC<{ token: string }> = ({ token }) => {
  const [o, setO] = useState<Outage | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [custom, setCustom] = useState('');
  useEffect(() => {
    api.status().then((s) => s && setO(s.outage));
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const go = async (minutes: number) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.adminOutage(token, minutes);
      const local = r.outage ? { id: r.outage.id, at: Date.now() + (r.outage.at - r.now) } : null;
      setO(local);
      // the app (and its game engine) learns it right away
      window.dispatchEvent(new CustomEvent('pz-outage', { detail: local }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const left = o ? o.at - now : 0;
  const fmt = (ms: number) => {
    const s = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min ${String(s % 60).padStart(2, '0')} s`;
  };
  return (
    <div className="mb-5 p-3 border border-zinc-800 bg-black/40">
      <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-1">⚡ Grande panne (pour tous les joueurs)</div>
      <p className="text-[11px] font-mono text-zinc-500 mb-2">
        Tout devient noir dans les parties en cours : il faut trouver le générateur et le relancer (+60 pièces). Les joueurs qui lancent une partie dans les 10 min suivantes l'ont aussi.
      </p>
      {o && (
        <div className="flex items-center justify-between gap-2 mb-2 p-2 border border-red-600/70 bg-red-950/30 text-[11px] font-mono text-red-200">
          <span>{left > 0 ? `⏳ Panne dans ${fmt(left)} (à ${new Date(o.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })})` : '⚡ Panne en cours !'}</span>
          <button disabled={busy} onClick={() => go(-1)} className="px-2 py-1 border border-red-700 text-red-300 uppercase">
            Annuler
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {[
          [0, '⚡ Maintenant'],
          [5, '5 min'],
          [15, '15 min'],
          [30, '30 min'],
          [60, '1 heure'],
          [180, '3 heures'],
        ].map(([m, label]) => (
          <button
            key={m}
            disabled={busy}
            onClick={() => go(m as number)}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase tracking-widest font-bold disabled:opacity-40 ${m === 0 ? 'bg-red-600 hover:bg-red-500 text-black' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'}`}
          >
            {label}
          </button>
        ))}
        <span className="flex items-center gap-1">
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
            placeholder="min"
            inputMode="numeric"
            className="w-16 bg-black border border-zinc-700 px-2 py-1.5 text-[11px] text-zinc-100 font-mono"
          />
          <button
            disabled={busy || !custom}
            onClick={() => go(Number(custom))}
            className="px-2 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-mono text-[11px] uppercase disabled:opacity-40"
          >
            OK
          </button>
        </span>
      </div>
      {err && <p className="text-[11px] font-mono text-red-400 mt-1">{err}</p>}
    </div>
  );
};

/** Admin: ⚡ surprise event for everyone (double coins / treats / XP) for a while. */
const BoostSwitch: React.FC<{ boost: Boost | null | undefined; onBoost: (kind: BoostKind | null, hours: number) => Promise<void> }> = ({ boost, onBoost }) => {
  const [kind, setKind] = useState<BoostKind>('coins2');
  const [busy, setBusy] = useState(false);
  const go = async (k: BoostKind | null, h: number) => {
    setBusy(true);
    try {
      await onBoost(k, h);
    } finally {
      setBusy(false);
    }
  };
  const on = boost && boost.until > Date.now();
  const kinds: [BoostKind, string][] = [
    ['coins2', '🪙 Pièces x2'],
    ['treats2', '🍬 Friandises x2'],
    ['xp2', '⭐ XP x2'],
    ['all2', '⚡ Tout x2'],
  ];
  return (
    <div className="mb-5 p-3 border border-zinc-800 bg-black/40">
      <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-2">⚡ Événement surprise (pour tous les joueurs)</div>
      {on && (
        <div className="flex items-center justify-between gap-2 mb-2 p-2 border border-amber-500/70 bg-amber-950/30 text-[11px] font-mono text-amber-200">
          <span>
            En cours : {kinds.find((k) => k[0] === boost!.kind)?.[1]} jusqu'à {new Date(boost!.until).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
          </span>
          <button disabled={busy} onClick={() => go(null, 0)} className="px-2 py-1 border border-red-700 text-red-300 uppercase">
            Arrêter
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 mb-2">
        {kinds.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`px-2 py-2 border text-[11px] font-mono ${kind === k ? 'border-amber-400 text-amber-200 bg-amber-950/40' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {[
          [1, '1 heure'],
          [3, '3 heures'],
          [24, '24 heures'],
          [48, 'Week-end (48 h)'],
        ].map(([h, label]) => (
          <button
            key={h}
            disabled={busy}
            onClick={() => go(kind, h as number)}
            className="flex-1 px-2 py-2 bg-amber-600 hover:bg-amber-500 text-black text-[11px] font-mono uppercase font-bold disabled:opacity-40"
          >
            Lancer {label}
          </button>
        ))}
      </div>
    </div>
  );
};

/** One reward of the advent calendar, as a little icon. */
const adventIcon = (day: number) => {
  const r = ADVENT[day - 1];
  if (r.skin) return cosmetic(r.skin);
  return null;
};

/** 🎄 Advent calendar: 25 boxes, one opens every day of December. */
const AdventCalendar: React.FC<{
  open: number;
  claimed: number[];
  busy: boolean;
  onOpen: (day: number) => void;
}> = ({ open, claimed, busy, onOpen }) => (
  <div className="mb-5">
    <div className="flex items-baseline justify-between mb-2">
      <h3 className="font-mono uppercase tracking-[0.25em] text-xs text-red-300">🎁 Calendrier de l'Avent</h3>
      <span className="text-[10px] font-mono text-zinc-500">{claimed.length} / 25 ouvertes</span>
    </div>
    <div className="grid grid-cols-5 gap-1.5 p-2 max-w-[440px] mx-auto border border-red-900/60 bg-gradient-to-b from-red-950/40 to-emerald-950/30">
      {ADVENT.map((r, i) => {
        const day = i + 1;
        const done = claimed.includes(day);
        const ready = !done && day <= open;
        const skin = adventIcon(day);
        const special = !!skin && (skin.tier === 'exclusif' || skin.calendarOnly);
        return (
          <button
            key={day}
            disabled={!ready || busy}
            onClick={() => onOpen(day)}
            title={done ? 'Déjà ouverte' : ready ? 'Ouvrir !' : `S'ouvre le ${day} décembre`}
            className={`relative aspect-square flex flex-col items-center justify-center border-2 text-center transition-transform ${
              done
                ? 'border-zinc-700 bg-black/50'
                : ready
                  ? 'border-amber-300 bg-red-700/80 hover:scale-105 animate-pulse shadow-[0_0_18px_rgba(252,211,77,0.6)] cursor-pointer'
                  : `${special ? 'border-amber-500/70' : 'border-red-900'} bg-red-950/70`
            }`}
          >
            {done ? (
              skin ? (
                <CosmeticBadge c={skin} size={30} />
              ) : (
                <span className="text-xl">{r.supplies ? '📦' : '🪙'}</span>
              )
            ) : (
              <>
                <span className={`font-serif font-black ${day === 25 ? 'text-2xl text-amber-300' : 'text-lg text-zinc-100'}`}>{day}</span>
                <span className="text-[10px] leading-none">{ready ? '🎁' : special ? '⭐' : '🔒'}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
    <p className="text-[10px] font-mono text-zinc-500 mt-1.5">
      {open === 0 ? '🔒 Le calendrier commence le 1er décembre. ' : `Aujourd'hui, tu peux ouvrir jusqu'à la case ${open}. `}
      Une case par jour : case 1 le 1er décembre, case 2 le 2… jusqu'à la case 25 le 25 décembre. ⭐ = skin spécial qu'on ne trouve que dans le calendrier (le 25 : le costume de Père Noël !). Une case oubliée peut être
      ouverte plus tard, jusqu'au 6 janvier.
    </p>
  </div>
);

/** Little visual for a cosmetic card. */
export const CosmeticBadge: React.FC<{ c: Cosmetic; size?: number }> = ({ c, size = 44 }) => {
  const isColor = c.value.startsWith('#');
  const emoji: Record<string, string> = {
    cap: '🧢', glasses: '👓', mask: '😷', headphones: '🎧', bandana: '🟥', beanie: '🧶',
    horns: '😈', chains: '⛓️', bandages: '🩹', hockey: '🏒',
    surgeon: '🩺', doctor: '🥼', prisoner: '🟧', punk: '🎸', gold: '🏆', neon: '💡',
    skeleton: '💀', zombie: '🧟', demon: '👹', inferno: '🔥', shadow: '🌑', goldm: '👑',
    santahat: '🎅', elfhat: '🧝', antlers: '🦌', sweater: '🧶', elf: '🧝', santa: '🎅',
    yeti: '❄️', gingerbread: '🍪', krampus: '👹',
    bunnyears: '🐰', bunny: '🐰', chocobunny: '🍫', heartshades: '😍', heartboppers: '💕', cupid: '💘', lovebeast: '💗',
    fishhat: '🐟', clownnose: '🔴', clown: '🤡', clownm: '🤡',
    evilsanta: '🎅',
    crown: '👑', toxic: '☣️', hazmat: '☢️', nightvision: '🥽', abyss: '🌊', veteran: '🎖️', legend: '🩸',
    moreau: '🧪', moreauh: '🥼', ombre: '👤', lucas: '🧸', impostor: '🎭',
    clanknight: '🛡️', clanbeast: '🐲', embers: '🎇',
    jump: '🤸', salute: '🫡', guitar: '🎸', flex: '💪', robot: '🤖', moon: '🌙',
    bow: '🙇', chicken: '🐔', floss: '🕺', disco: '🪩', breakdance: '🌀',
    eyepatch: '🏴‍☠️', fedora: '🕵️', cowboyhat: '🤠', piratehat: '🏴‍☠️', plaguemask: '🐦‍⬛',
    cowboy: '🤠', pirate: '🦜', detective: '🔎', plaguedoc: '🐦‍⬛', plaguebeast: '☠️', wendigo: '🦌', ghostpirate: '👻',
    gladiator: '⚔️', stars: '🌟', champion: '🏆',
    aura: '🔮', smoke: '💨', halo: '😇', sparks: '⚡', flames: '🔥', rainbow: '🌈',
    cat: '🐈‍⬛', raven: '🐦‍⬛', rat: '🐀',
    noel: '🎄', halloween: '🎃', valentin: '💘', paques: '🐰', poisson: '🐟', castle: '🏰',
    llantern: '🏮', ltorch: '🔥', squire: '🛡️', knight: '⚔️', blackknight: '🖤', knightpz: '⚔️', dragon: '🐉', knighthelm: '🪖',
    lminer: '⛏️', lice: '🧊', lcandle: '🕯️', lgreen: '🏮', lred: '🩸', lpink: '💗', lgold: '🔦',
    witchhat: '🧙', pumpkinhead: '🎃', witch: '🧙', vampire: '🧛', reaper: '💀', mummy: '🧻', pumpking: '🎃',
    tophat: '🎩', catears: '🐱', vikinghelm: '🪓', chefhat: '👨‍🍳', ninjamask: '🥷', astrohelm: '🧑‍🚀', flowercrown: '🌼', rosecrown: '🌹',
    propeller: '🌀', jesterhat: '🃏', batwings: '🦇', eggshell: '🐣', hearts: '💕', bats: '🦇', bubbles: '🫧', petals: '🌸',
    magician: '🎩', chef: '👨‍🍳', viking: '🪓', ninja: '🥷', astronaut: '🧑‍🚀', jester: '🃏', dracula: '🧛', blackcat: '🐈‍⬛', romeo: '🌹',
    diver: '🤿', propkid: '🌀', chick: '🐣', spring: '🌷', nutcracker: '💂', fool: '🃏',
    illusion: '🎩', berserker: '🪓', alien: '👽', shadowninja: '🥷', cook: '🔪', giantbat: '🦇', brokenheart: '💔', fishman: '🐟',
    badegg: '🥚', evilsnowman: '⛄', kingsfool: '🃏',
    candlecrown: '🕯️', spiderhat: '🕷️', starhat: '⭐', snowglobe: '🔮', angelhalo: '😇', arrowhead: '🏹', nesthat: '🪺', bunnybeanie: '🐰', fishbowl: '🐠',
    candlewitch: '🕯️', spiderqueen: '🕷️', spiderbeast: '🕷️', xmastree: '🎄', globekid: '🔮', treebeast: '🌲', archangel: '😇', lovestruck: '😍', cupidbeast: '💘',
    nestkid: '🪺', bunnyknit: '🐰', eggbeast: '🥚', fishbowlkid: '🐠', prankster: '🏹', aquabeast: '🐠',
    venetianmask: '🎭', plumehat: '🪶', djheadset: '🎧', starshades: '🤘', strawhat: '👒', snorkelmask: '🤿',
    harlequin: '🃏', carnivalqueen: '👑', carnivalbeast: '🎭', dj: '🎧', rocker: '🎸', rockbeast: '🤘', tourist: '👒', snorkeler: '🤿', sunburnt: '🥵',
    carnaval: '🎭', musique: '🎸', ete: '🏖️', patrick: '🍀', rentree: '🎒',
    leprechaunhat: '🎩', shamrockboppers: '☘️', gradcap: '🎓', nerdglasses: '🤓', leprechaun: '🍀', irishdancer: '☘️', bogbeast: '🐸', schoolkid: '🎒', graduate: '🎓', teacherbeast: '👨‍🏫',
  };
  return (
    <div
      className="flex items-center justify-center border-2 shrink-0"
      style={{
        width: size,
        height: size,
        borderColor: rarityColor(c),
        background: isColor ? c.value : 'radial-gradient(circle, #27272a 0%, #09090b 100%)',
        boxShadow: c.tier === 'exclusif' ? `0 0 16px ${rarityColor(c)}88` : undefined,
      }}
    >
      {!isColor && (
        <span className={c.slot === 'fx' ? 'animate-pulse' : undefined} style={{ fontSize: size * 0.5 }}>
          {emoji[c.value] ?? '✨'}
        </span>
      )}
    </div>
  );
};

const fmtCountdown = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')} min`;
};

/** What an item does, under the preview */
const slotHint = (c: Cosmetic) =>
  c.slot === 'pet'
    ? '🐾 Il dort sur ton lit dans la chambre 104, te suit partout et te prévient quand un monstre approche.'
    : c.slot === 'room'
      ? '🏚️ Un décor pour ta chambre secrète (la chambre 104). À choisir dans Personnaliser.'
      : c.slot === 'lamp'
        ? `🔦 La couleur de ta lampe en jeu.${c.tier === 'style' ? ' Bonus : la pile dure 10 % plus longtemps.' : c.tier === 'exclusif' ? ' Bonus : faisceau plus large et pile qui dure 15 % plus longtemps.' : ''}`
        : c.slot === 'dance'
          ? '💃 La danse se joue en boucle.'
          : c.slot === 'outfit'
            ? '👕 Une tenue complète, avec ses couleurs.'
            : c.slot === 'fx'
              ? '✨ Un effet animé autour de ton personnage.'
              : c.slot === 'acc'
                ? '🎩 Un chapeau ou un masque, qui va avec toutes tes tenues.'
                : '🎨 Une couleur à mélanger avec le reste.';

/** 🪞 The fitting room: the item ON your character, in 3D, turning */
const Cabin: React.FC<{ item: Cosmetic | null; look: Appearance; owned: boolean; forSale: boolean; coins: number; busy: boolean; onBuy: () => void }> = ({ item, look, owned, forSale, coins, busy, onBuy }) => (
  <div className="border border-sky-800/70 bg-gradient-to-b from-sky-950/30 to-black p-3 flex flex-col items-center gap-2">
    <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-sky-400 self-start">🪞 Cabine d'essayage</div>
    {item ? (
      <>
        <Preview look={withItem(look, item)} tab={item.target === 'human' ? 'human' : 'monster'} />
        <div className="w-full text-center">
          <div className="text-base font-bold text-zinc-100 leading-tight">{item.name}</div>
          <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: rarityColor(item) }}>
            {rarityLabel(item)} · {item.target === 'human' ? 'Humain' : 'Monstre'}
          </div>
          <p className="text-[11px] font-mono text-zinc-400 mt-1">{slotHint(item)}</p>
        </div>
        {owned ? (
          <div className="w-full py-2 text-center border border-emerald-700 text-emerald-400 font-mono text-xs uppercase tracking-wider">✓ Possédé</div>
        ) : forSale ? (
          <button
            disabled={busy || coins < TIER_PRICE[item.tier]}
            onClick={onBuy}
            className="w-full py-2 border border-amber-500 bg-amber-950/40 text-amber-300 font-mono text-xs uppercase tracking-wider hover:bg-amber-900/50 disabled:opacity-40 flex items-center justify-center gap-1"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Coins className="w-3 h-3" />} Acheter {TIER_PRICE[item.tier]}
          </button>
        ) : (
          <div className="w-full py-2 text-center border border-zinc-800 text-zinc-500 font-mono text-[11px]">Pas en vente ici</div>
        )}
      </>
    ) : (
      <p className="text-xs text-zinc-500 font-mono py-16 text-center">Clique sur un article pour l'essayer.</p>
    )}
  </div>
);

interface Props {
  username: string | null;
  wallet: WalletView | null;
  onBuy: (id: string) => Promise<void>;
  onOpenBox: (box: BoxId) => Promise<BoxResult>;
  /** free gift of the day */
  onClaimDaily?: () => Promise<BoxResult>;
  /** 🎡 free daily wheel spin */
  onSpinWheel?: () => Promise<{ index: number; result: BoxResult; apply: () => void }>;
  /** 🎄 advent calendar box of the day */
  onClaimAdvent?: (day: number) => Promise<BoxResult>;
  /** admin: start / stop an event for everyone */
  onSetSeason?: (s: SeasonSetting) => Promise<void>;
  /** admin: ⚡ surprise event */
  onBoost?: (kind: BoostKind | null, hours: number) => Promise<void>;
  /** event box (500 treats) */
  onOpenEventBox?: () => Promise<BoxResult>;
  /** 🎁 festive box (Shop update), bought with coins */
  onOpenFestBox?: (season: Season) => Promise<BoxResult>;
  /** locked shop: go play in Exploration */
  onExplore?: () => void;
  onLogin: () => void;
  onCustomize?: () => void;
  onClose: () => void;
  /** needed for the admin panel */
  token?: string | null;
  /** 👁 your look, to try items on */
  look?: Appearance;
}

/** Admin: gift coins to any player. */
const AdminPanel: React.FC<{ token: string }> = ({ token }) => {
  const [list, setList] = useState<AdminUser[] | null>(null);
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState(100);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = () => api.adminUsers(token).then(setList).catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  const gift = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.adminGift(token, to, amount);
      setMsg({ ok: true, text: `🎁 ${amount} pièces offertes à ${r.to} (il a maintenant ${r.coins} pièces).` });
      load();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-[11px] font-mono text-amber-400">👑 Compte administrateur : pièces infinies, tout est gratuit pour vous, et vous pouvez offrir des pièces.</p>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="flex-1 min-w-[140px]">
          <span className="block text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-1">Joueur</span>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            list="admin-players"
            placeholder="Pseudo"
            className="w-full bg-black border border-zinc-700 px-3 py-2 text-sm text-zinc-100 font-mono focus:border-amber-500 outline-none"
          />
          <datalist id="admin-players">{list?.filter((u) => !u.admin).map((u) => <option key={u.username} value={u.username} />)}</datalist>
        </label>
        <label className="w-32">
          <span className="block text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-1">Pièces</span>
          <input
            type="number"
            min={1}
            max={1000000}
            value={amount}
            onChange={(e) => setAmount(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            className="w-full bg-black border border-zinc-700 px-3 py-2 text-sm text-zinc-100 font-mono focus:border-amber-500 outline-none"
          />
        </label>
        <button
          disabled={busy || !to.trim()}
          onClick={gift}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-black font-mono text-xs uppercase tracking-widest font-bold disabled:opacity-40 flex items-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />} Offrir
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {[50, 100, 500, 1000, 5000].map((n) => (
          <button key={n} onClick={() => setAmount(n)} className={`px-2 py-1 border text-[11px] font-mono ${amount === n ? 'border-amber-400 text-amber-300' : 'border-zinc-700 text-zinc-400'}`}>
            {n}
          </button>
        ))}
      </div>
      {msg && <p className={`text-xs font-mono ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
      <div>
        <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-1.5">Joueurs ({list?.length ?? '…'})</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {list?.map((u) => (
            <button
              key={u.username}
              disabled={u.admin}
              onClick={() => setTo(u.username)}
              className={`flex justify-between px-3 py-1.5 border text-left text-sm ${to === u.username ? 'border-amber-500 bg-amber-950/30' : 'border-zinc-800 bg-black/40'} disabled:opacity-60`}
            >
              <span className="text-zinc-200">{u.admin ? '👑 ' : ''}{u.username}</span>
              <span className="text-amber-300 font-mono">🪙 {fmtCoins(u.coins)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/** Cosmetics shop: today's offers (change every day) and mystery boxes. */
export const ShopMenu: React.FC<Props> = ({ username, wallet, onBuy, onOpenBox, onClaimDaily, onSpinWheel, onClaimAdvent, onSetSeason, onExplore, onOpenEventBox, onOpenFestBox, onBoost, onLogin, onCustomize, onClose, token, look }) => {
  const [trying, setTrying] = useState<Cosmetic | null>(null);
  /** 🛍️ Shop update: the big fitting room, the Collection, the festive boxes */
  const v2 = canSee('boutique');
  const [sel, setSel] = useState<Cosmetic | null>(null);
  const season: Season | null = wallet?.season ?? null;
  const [tab, setTab] = useState<'event' | 'shop' | 'collection' | 'boxes' | 'mine' | 'admin'>(season ? 'event' : 'shop');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [reveal, setReveal] = useState<{ box: BoxId | 'daily' | 'advent' | 'event' | `fest:${Season}`; result: BoxResult | null } | null>(null);
  // The event can start / stop while the shop is open (admin switch)
  useEffect(() => {
    if (!season && tab === 'event') setTab('shop');
  }, [season, tab]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const coins = wallet?.wallet.coins ?? 0;
  const owned = new Set(wallet?.wallet.owned ?? []);
  const offers = (wallet?.shop ?? []).map(cosmetic).filter(Boolean) as Cosmetic[];
  const eventOffers = (wallet?.seasonShop ?? []).map(cosmetic).filter(Boolean) as Cosmetic[];

  // the Collection, in the order it's shown: outfits, hats, effects, colours
  const collection = v2
    ? [
        ...collectionShop().filter((c) => c.slot === 'outfit'),
        ...collectionShop().filter((c) => c.slot === 'acc'),
        ...collectionShop().filter((c) => c.slot === 'fx'),
        ...collectionShop().filter((c) => !['outfit', 'acc', 'fx'].includes(c.slot)),
      ]
    : [];
  /** 🪞 with the fitting room, the daily gift and the wheel only show on the offers and boxes tabs */
  const showExtras = !v2 || tab === 'shop' || tab === 'boxes';
  const forSale = (c: Cosmetic) =>
    (wallet?.shop ?? []).includes(c.id) || (wallet?.seasonShop ?? []).includes(c.id) || collection.some((x) => x.id === c.id);
  const pickCard = (c: Cosmetic, active: boolean) => {
    const have = owned.has(c.id);
    return (
      <button
        key={c.id}
        onClick={() => setSel(c)}
        className={`relative text-left flex items-center gap-3 p-2 border bg-black/40 transition-colors ${active ? 'border-sky-400 bg-sky-950/30' : 'border-zinc-800 hover:border-zinc-600'}`}
      >
        {c.release === 'boutique' && <span className="absolute -top-2 right-2 px-1.5 text-[9px] font-mono font-bold bg-fuchsia-600 text-white tracking-wider">NOUVEAU</span>}
        <CosmeticBadge c={c} />
        <div className="flex-1 min-w-0">
          <div className="text-sm text-zinc-100 truncate">{c.name}</div>
          <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: rarityColor(c) }}>
            {rarityLabel(c)} · {c.target === 'human' ? 'Humain' : 'Monstre'}
          </div>
        </div>
        {have ? (
          <span className="text-[10px] font-mono text-emerald-400 uppercase">✓</span>
        ) : (
          <span className="text-xs font-mono text-amber-300 flex items-center gap-1">
            <Coins className="w-3 h-3" /> {TIER_PRICE[c.tier]}
          </span>
        )}
      </button>
    );
  };
  /** 🪞 the fitting room next to a list of items (Shop update) */
  const withCabin = (list: Cosmetic[], body: (card: (c: Cosmetic) => React.ReactNode) => React.ReactNode) => {
    if (!v2) return body(offerCard);
    const cur = sel && list.some((x) => x.id === sel.id) ? sel : list[0] ?? null;
    return (
      <div className="grid md:grid-cols-[284px_1fr] gap-4 items-start">
        <div className="md:sticky md:top-0 z-10">
          <Cabin
            item={cur}
            look={look ?? DEFAULT_APPEARANCE}
            owned={!!cur && owned.has(cur.id)}
            forSale={!!cur && forSale(cur)}
            coins={coins}
            busy={!!busy}
            onBuy={() => cur && run(cur.id, () => onBuy(cur.id))}
          />
        </div>
        <div>{body((c) => pickCard(c, c.id === cur?.id))}</div>
      </div>
    );
  };

  const offerCard = (c: Cosmetic) => {
    const price = TIER_PRICE[c.tier];
    const have = owned.has(c.id);
    return (
      <div key={c.id} className="flex items-center gap-3 p-2 border border-zinc-800 bg-black/40">
        <CosmeticBadge c={c} />
        <div className="flex-1 min-w-0">
          <div className="text-sm text-zinc-100 truncate">{c.name}</div>
          <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: rarityColor(c) }}>
            {rarityLabel(c)} · {c.target === 'human' ? 'Humain' : 'Monstre'}
          </div>
        </div>
        <button
          onClick={() => setTrying(c)}
          title="Essayer"
          className="px-2 py-1.5 font-mono text-xs border border-zinc-700 text-zinc-300 hover:border-sky-500 hover:text-sky-300"
        >
          👁
        </button>
        {have ? (
          <span className="text-[10px] font-mono text-emerald-400 uppercase">Possédé</span>
        ) : (
          <button
            disabled={!!busy || coins < price}
            onClick={() => run(c.id, () => onBuy(c.id))}
            className="px-3 py-1.5 font-mono text-xs flex items-center gap-1 border border-amber-600 text-amber-300 hover:bg-amber-900/40 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy === c.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Coins className="w-3 h-3" />} {price}
          </button>
        )}
      </div>
    );
  };

  const openAdvent = (day: number) =>
    onClaimAdvent &&
    run('advent', async () => {
      setReveal({ box: 'advent', result: null });
      try {
        const r = await onClaimAdvent(day);
        await new Promise((ok) => setTimeout(ok, 900));
        setReveal({ box: 'advent', result: r });
      } catch (e) {
        setReveal(null);
        throw e;
      }
    });

  const tabBtn = (t: typeof tab, label: React.ReactNode) => (
    <button
      onClick={() => setTab(t)}
      className={`flex-1 py-2 font-mono text-xs uppercase tracking-widest border flex items-center justify-center gap-2 ${
        tab === t ? 'border-amber-500 bg-amber-950/30 text-zinc-100' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[75] bg-black/85 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className={`relative w-full ${v2 ? 'max-w-5xl' : 'max-w-3xl'} max-h-[92vh] overflow-y-auto bg-zinc-950 border border-zinc-800 p-6 shadow-[0_0_60px_rgba(250,180,0,0.15)]`}
        onClick={(e) => e.stopPropagation()}
      >
        {trying && (
          <div className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-3" onClick={() => setTrying(null)}>
            <div className="bg-zinc-950 border border-sky-700 p-4 flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
              <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-sky-400">👁 Essayer</div>
              <div className="text-sm text-zinc-100">
                {trying.name} <span className="text-zinc-500 text-xs">· {trying.target === 'human' ? 'Humain' : 'Monstre'}</span>
              </div>
              <Preview look={withItem(look ?? DEFAULT_APPEARANCE, trying)} tab={trying.target === 'human' ? 'human' : 'monster'} />
              {trying.slot === 'pet' && <p className="text-[11px] font-mono text-zinc-400">🐾 Il dort sur ton lit dans la chambre 104, te suit partout et te prévient quand un monstre approche.</p>}
              {trying.slot === 'room' && <p className="text-[11px] font-mono text-zinc-400">🏚️ Un décor pour ta chambre secrète (la chambre 104). À choisir dans Personnaliser.</p>}
              {trying.slot === 'lamp' && (
                <p className="text-[11px] font-mono text-zinc-400">
                  🔦 La couleur de ta lampe en jeu.{trying.tier === 'style' && ' Bonus : la pile dure 10 % plus longtemps.'}
                  {trying.tier === 'exclusif' && ' Bonus : faisceau plus large et pile qui dure 15 % plus longtemps.'}
                </p>
              )}
              {trying.slot === 'dance' && <p className="text-[11px] font-mono text-zinc-400">💃 La danse se joue en boucle.</p>}
              <div className="flex gap-2 w-full">
                <button onClick={() => setTrying(null)} className="flex-1 py-2 border border-zinc-700 text-zinc-300 font-mono text-xs uppercase tracking-wider hover:border-zinc-500">
                  Fermer
                </button>
                {!owned.has(trying.id) && ((wallet?.shop ?? []).includes(trying.id) || (wallet?.seasonShop ?? []).includes(trying.id)) && (
                  <button
                    disabled={!!busy || coins < TIER_PRICE[trying.tier]}
                    onClick={() => run(trying.id, () => onBuy(trying.id)).then(() => setTrying(null))}
                    className="flex-1 py-2 border border-amber-600 text-amber-300 font-mono text-xs uppercase tracking-wider hover:bg-amber-900/40 disabled:opacity-40 flex items-center justify-center gap-1"
                  >
                    <Coins className="w-3 h-3" /> Acheter {TIER_PRICE[trying.tier]}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
        <button onClick={onClose} className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-200">
          <X className="w-5 h-5" />
        </button>
        <div className="flex items-center justify-between mb-4 pr-8">
          <h2 className="font-mono uppercase tracking-[0.25em] text-sm text-zinc-100 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-amber-400" /> Boutique
          </h2>
          {username && (
            <div className="flex items-center gap-2 px-3 py-1 border border-amber-700/60 bg-amber-950/30 text-amber-300 font-mono text-sm">
              <Coins className="w-4 h-4" /> {fmtCoins(coins)}
              {wallet?.admin && <Crown className="w-4 h-4 text-amber-400" />}
            </div>
          )}
        </div>

        {!username ? (
          <div className="text-center py-10 space-y-4">
            <p className="text-sm text-zinc-400 font-serif italic">
              La boutique est liée à votre compte : vos pièces et vos skins y sont enregistrés.
            </p>
            <button onClick={onLogin} className="px-6 py-3 bg-amber-600 hover:bg-amber-500 text-black font-mono text-xs uppercase tracking-widest font-bold">
              Se connecter / Créer un compte
            </button>
          </div>
        ) : !wallet ? (
          <div className="flex justify-center py-12 text-zinc-500">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : wallet.shopUnlocked === false ? (
          <div className="text-center py-8 space-y-4">
            <div className="text-6xl">🔒</div>
            <div className="font-serif font-black text-2xl tracking-widest text-zinc-100">BOUTIQUE VERROUILLÉE</div>
            <p className="text-sm text-zinc-400 font-serif italic max-w-md mx-auto">
              Le marchand n'ouvre qu'aux survivants. Échappe-toi de l'hôpital une première fois — le mode <span className="text-emerald-400 not-italic font-bold">Exploration</span>{' '}
              suffit : pas de monstre qui te poursuit, tu peux tout découvrir tranquillement.
            </p>
            <div className="flex flex-wrap justify-center gap-2 text-[11px] font-mono text-zinc-500">
              <span className="px-2 py-1 border border-zinc-800">👕 Skins</span>
              <span className="px-2 py-1 border border-zinc-800">🎁 Boîtes mystère</span>
              <span className="px-2 py-1 border border-zinc-800">🗓️ Cadeau du jour</span>
              {season && <span className="px-2 py-1 border border-zinc-800">{SEASON_INFO[season].emoji} Événement {SEASON_INFO[season].name}</span>}
            </div>
            {onExplore && (
              <button onClick={onExplore} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-black font-mono text-xs uppercase tracking-widest font-bold">
                Choisir le mode Exploration
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-1 mb-4">
              {season && tabBtn('event', <>{SEASON_INFO[season].emoji} {SEASON_INFO[season].name}</>)}
              {tabBtn('shop', <><ShoppingBag className="w-3.5 h-3.5" /> Offres du jour</>)}
              {v2 && tabBtn('collection', <>✨ Collection</>)}
              {tabBtn('boxes', <><Gift className="w-3.5 h-3.5" /> Boîtes mystère</>)}
              {tabBtn('mine', <><Sparkles className="w-3.5 h-3.5" /> Mes skins ({owned.size})</>)}
              {wallet.admin && tabBtn('admin', <><Crown className="w-3.5 h-3.5" /> Admin</>)}
            </div>
            {/* Free gift of the day */}
            {onClaimDaily && showExtras && (
              <div
                className={`flex items-center gap-3 p-3 mb-3 border ${
                  wallet.dailyAvailable ? 'border-emerald-500 bg-emerald-950/30 shadow-[0_0_24px_rgba(52,211,153,0.25)]' : 'border-zinc-800 bg-black/40'
                }`}
              >
                <div className={`text-3xl ${wallet.dailyAvailable ? 'animate-bounce' : 'grayscale opacity-50'}`}>🎁</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-zinc-100">Cadeau gratuit du jour</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    Série : {Array.from({ length: 7 }).map((_, i) => (i < (wallet.dailyStreak ?? 1) - (wallet.dailyAvailable ? 1 : 0) ? '🔥' : '·')).join(' ')}
                    {' '}— revenez 7 jours de suite pour un skin offert
                  </div>
                </div>
                {wallet.dailyAvailable ? (
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      run('daily', async () => {
                        setReveal({ box: 'daily', result: null });
                        try {
                          const r = await onClaimDaily();
                          await new Promise((ok) => setTimeout(ok, 900));
                          setReveal({ box: 'daily', result: r });
                        } catch (e) {
                          setReveal(null);
                          throw e;
                        }
                      })
                    }
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-black font-mono text-xs uppercase tracking-widest font-bold"
                  >
                    Ouvrir
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-zinc-500 text-right">
                    Ouvert ✓<br />Prochain dans {fmtCountdown(wallet.nextReset - now)}
                  </span>
                )}
              </div>
            )}
            {/* 🎡 Wheel of fortune */}
            {onSpinWheel && showExtras && (
              <div
                className={`flex items-center gap-3 p-3 mb-3 border ${
                  wallet.wheelAvailable ? 'border-fuchsia-500 bg-fuchsia-950/30 shadow-[0_0_24px_rgba(217,70,239,0.25)]' : 'border-zinc-800 bg-black/40'
                }`}
              >
                <div className={`text-3xl ${wallet.wheelAvailable ? 'animate-spin [animation-duration:4s]' : 'grayscale opacity-50'}`}>🎡</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-zinc-100">Roue de la chance</div>
                  <div className="text-[10px] font-mono text-zinc-400">Un tour gratuit par jour : pièces, objets, skins… et le jackpot de 500 🪙 !</div>
                </div>
                {wallet.wheelAvailable ? (
                  <button
                    disabled={!!busy}
                    onClick={() => setWheelOpen(true)}
                    className="px-4 py-2 bg-fuchsia-600 hover:bg-fuchsia-500 text-black font-mono text-xs uppercase tracking-widest font-bold"
                  >
                    Tourner
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-zinc-500 text-right">
                    Tournée ✓<br />Prochaine dans {fmtCountdown(wallet.nextReset - now)}
                  </span>
                )}
              </div>
            )}
            {wheelOpen && onSpinWheel && <WheelSpin onSpin={onSpinWheel} onClose={() => setWheelOpen(false)} />}
            <p className="text-[11px] font-mono text-zinc-500 mb-3">
              🪙 Sortez de l'hôpital pour gagner des pièces (20 à 40 selon la difficulté, + les pièces trouvées). Rien en Exploration.
            </p>

            {tab === 'shop' && (
              <>
                <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-2">
                  Nouvelle boutique dans {fmtCountdown(wallet.nextReset - now)}
                </div>
                {withCabin(offers, (card) => (
                  <div className={`grid grid-cols-1 ${v2 ? 'lg:grid-cols-2' : 'sm:grid-cols-2'} gap-2`}>{offers.map(card)}</div>
                ))}
              </>
            )}

            {tab === 'collection' && v2 && (
              <>
                <div className="mb-3 p-3 border border-fuchsia-700/60 bg-gradient-to-r from-fuchsia-950/40 to-sky-950/30">
                  <div className="font-serif font-black text-lg tracking-widest text-fuchsia-300">✨ LA COLLECTION</div>
                  <div className="text-[11px] font-mono text-zinc-400">Les nouveaux skins, en vente tous les jours. Clique sur un article pour l'essayer sur ton personnage.</div>
                </div>
                {withCabin(collection, (card) => (
                  <div className="space-y-4">
                    {(
                      [
                        ['👕 Tenues complètes', (c: Cosmetic) => c.slot === 'outfit'],
                        ['🎩 Chapeaux et masques', (c: Cosmetic) => c.slot === 'acc'],
                        ['✨ Effets animés', (c: Cosmetic) => c.slot === 'fx'],
                        ['🎨 Couleurs', (c: Cosmetic) => !['outfit', 'acc', 'fx'].includes(c.slot)],
                      ] as [string, (c: Cosmetic) => boolean][]
                    ).map(([title, f]) => (
                      <div key={title}>
                        <h3 className="font-mono uppercase tracking-[0.25em] text-xs text-zinc-400 mb-2">{title}</h3>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{collection.filter(f).map(card)}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </>
            )}

            {tab === 'event' && season && (
              <>
                <div
                  className="mb-4 p-3 border text-center"
                  style={{ borderColor: SEASON_INFO[season].color + '88', background: `linear-gradient(90deg, ${SEASON_INFO[season].color}22, ${SEASON_INFO[season].accent}22)` }}
                >
                  <div className="text-2xl">{SEASON_INFO[season].banner}</div>
                  <div className="font-serif font-black text-lg tracking-widest" style={{ color: SEASON_INFO[season].color }}>
                    {SEASON_INFO[season].title}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Skins en édition limitée, en vente seulement pendant l'événement ({SEASON_INFO[season].dates}).
                  </div>
                </div>
                {/* Event box: opened with the treats picked up in the levels */}
                {(() => {
                  const t = SEASON_INFO[season].treat;
                  const have = wallet.wallet.treats?.[season] ?? 0;
                  const pct = Math.min(100, (have / EVENT_BOX_PRICE) * 100);
                  return (
                    <div className="mb-5 p-3 border flex flex-col sm:flex-row items-center gap-3" style={{ borderColor: SEASON_INFO[season].accent + '99', background: '#00000066' }}>
                      <div
                        className={`w-16 h-16 shrink-0 flex items-center justify-center text-3xl border-2 ${busy === 'eventbox' ? 'animate-bounce' : ''}`}
                        style={{ borderColor: SEASON_INFO[season].color, boxShadow: `0 0 20px ${SEASON_INFO[season].color}66`, background: `linear-gradient(135deg, ${SEASON_INFO[season].color}44, #000)` }}
                      >
                        🎁
                      </div>
                      <div className="flex-1 min-w-0 w-full">
                        <div className="text-sm font-bold text-zinc-100">{season === 'chevaliers' ? '👑 Trésor du Royaume' : `Boîte ${SEASON_INFO[season].name}`}</div>
                        <div className="text-[11px] font-mono text-zinc-400 mb-1.5">
                          Ramasse des {t.many} {t.emoji} dans tous les chapitres (gardés même si tu meurs). Parfois un 💎 coffre rare en cache {TREATS_PER_CHEST} d'un coup ! {EVENT_BOX_PRICE} {t.many} = une boîte avec un skin {SEASON_INFO[season].name} (ou des pièces).
                        </div>
                        <div className="h-2.5 bg-zinc-900 border border-zinc-800">
                          <div className="h-full transition-all" style={{ width: `${pct}%`, background: SEASON_INFO[season].color }} />
                        </div>
                        <div className="text-[11px] font-mono mt-1" style={{ color: SEASON_INFO[season].color }}>
                          {t.emoji} {fmtCoins(have)} / {EVENT_BOX_PRICE}
                        </div>
                      </div>
                      <button
                        disabled={!!busy || have < EVENT_BOX_PRICE || !onOpenEventBox}
                        onClick={() =>
                          onOpenEventBox &&
                          run('eventbox', async () => {
                            setReveal({ box: 'event', result: null });
                            try {
                              const r = await onOpenEventBox();
                              await new Promise((ok) => setTimeout(ok, 900));
                              setReveal({ box: 'event', result: r });
                            } catch (e) {
                              setReveal(null);
                              throw e;
                            }
                          })
                        }
                        className="px-4 py-2 font-mono text-xs uppercase tracking-widest font-bold text-black disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ background: SEASON_INFO[season].color }}
                      >
                        Ouvrir
                      </button>
                    </div>
                  );
                })()}
                {season === 'noel' && wallet.advent && (
                  <AdventCalendar open={wallet.advent.open} claimed={wallet.advent.claimed} busy={!!busy} onOpen={openAdvent} />
                )}
                <h3 className="font-mono uppercase tracking-[0.25em] text-xs mb-2" style={{ color: SEASON_INFO[season].accent }}>
                  {SEASON_INFO[season].emoji} Boutique {SEASON_INFO[season].name}
                </h3>
                {withCabin(eventOffers, (card) => (
                  <div className={`grid grid-cols-1 ${v2 ? 'lg:grid-cols-2' : 'sm:grid-cols-2'} gap-2`}>{eventOffers.map(card)}</div>
                ))}
              </>
            )}

            {tab === 'boxes' && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BOXES.map((b) => (
                    <div key={b.id} className="flex flex-col items-center p-3 border bg-black/40 text-center" style={{ borderColor: b.color + '88' }}>
                      <div
                        className={`w-16 h-16 flex items-center justify-center text-3xl border-2 mb-2 ${busy === b.id ? 'animate-bounce' : ''}`}
                        style={{ borderColor: b.color, boxShadow: `0 0 20px ${b.color}55`, background: `linear-gradient(135deg, ${b.color}33, #000)` }}
                      >
                        🎁
                      </div>
                      <div className="text-sm font-bold" style={{ color: b.color }}>
                        {b.name}
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono mb-2 min-h-[2.4em]">
                        {b.id === 'rare' && 'Pièces, ressources ou petit skin'}
                        {b.id === 'mythique' && 'Pièces, ressources, skin moyen ou stylé'}
                        {b.id === 'legendaire' && 'Gros lot de pièces, skin stylé ou exclusif'}
                        {b.id === 'exclusive' && 'Skin exclusif très probable !'}
                      </div>
                      <button
                        disabled={!!busy || coins < b.price}
                        onClick={() =>
                          run(b.id, async () => {
                            setReveal({ box: b.id, result: null });
                            try {
                              const r = await onOpenBox(b.id);
                              await new Promise((ok) => setTimeout(ok, 900));
                              setReveal({ box: b.id, result: r });
                            } catch (e) {
                              setReveal(null);
                              throw e;
                            }
                          })
                        }
                        className="w-full py-1.5 font-mono text-xs flex items-center justify-center gap-1 border disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ borderColor: b.color, color: b.color }}
                      >
                        <Coins className="w-3 h-3" /> {b.price}
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-mono text-zinc-600 mt-2">Un skin déjà possédé est remboursé à 60 % en pièces. Les ressources s'ajoutent à votre réserve : récupérez-les auprès du SDF de l'entrepôt.</p>
                {v2 && onOpenFestBox && (
                  <>
                    <h3 className="font-mono uppercase tracking-[0.25em] text-xs text-fuchsia-300 mt-6 mb-1">🎉 Boîtes des fêtes</h3>
                    <p className="text-[11px] font-mono text-zinc-500 mb-2">Toute l'année ! Une boîte par fête, avec ses skins — même quand la fête est finie. Elle donne en priorité les skins que tu n'as pas.</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {FEST_BOX_SEASONS.map((fs) => {
                        const info = SEASON_INFO[fs];
                        const pool = festBoxPool(fs);
                        const got = pool.filter((x) => owned.has(x.id)).length;
                        const key = `fest:${fs}` as const;
                        return (
                          <div key={fs} className="flex flex-col items-center p-3 border text-center" style={{ borderColor: info.color + '88', background: `linear-gradient(160deg, ${info.color}22, #000 70%)` }}>
                            <div
                              className={`w-16 h-16 flex items-center justify-center text-3xl border-2 mb-2 ${busy === key ? 'animate-bounce' : ''}`}
                              style={{ borderColor: info.color, boxShadow: `0 0 20px ${info.color}66`, background: `linear-gradient(135deg, ${info.accent}55, #000)` }}
                            >
                              {info.emoji}
                            </div>
                            <div className="text-sm font-bold" style={{ color: info.color }}>
                              Boîte {info.name}
                            </div>
                            <div className="text-[10px] text-zinc-500 font-mono mb-2">
                              {got}/{pool.length} skins de la fête
                            </div>
                            <button
                              disabled={!!busy || coins < FEST_BOX_PRICE}
                              onClick={() =>
                                run(key, async () => {
                                  setReveal({ box: key, result: null });
                                  try {
                                    const r = await onOpenFestBox(fs);
                                    await new Promise((ok) => setTimeout(ok, 900));
                                    setReveal({ box: key, result: r });
                                  } catch (e) {
                                    setReveal(null);
                                    throw e;
                                  }
                                })
                              }
                              className="w-full py-1.5 font-mono text-xs flex items-center justify-center gap-1 border disabled:opacity-40 disabled:cursor-not-allowed"
                              style={{ borderColor: info.color, color: info.color }}
                            >
                              <Coins className="w-3 h-3" /> {FEST_BOX_PRICE}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {tab === 'mine' && (
              <>
                {owned.size === 0 ? (
                  <p className="text-sm text-zinc-500 font-serif italic py-6 text-center">Aucun skin pour l'instant. Achetez-en ou tentez une boîte mystère !</p>
                ) : v2 ? (
                  withCabin(CATALOG.filter((c) => owned.has(c.id)), (card) => (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{CATALOG.filter((c) => owned.has(c.id)).map(card)}</div>
                  ))
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {CATALOG.filter((c) => owned.has(c.id)).map((c) => (
                      <div key={c.id} className="flex items-center gap-3 p-2 border border-zinc-800 bg-black/40">
                        <CosmeticBadge c={c} size={36} />
                        <div>
                          <div className="text-sm text-zinc-100">{c.name}</div>
                          <div className="text-[10px] font-mono uppercase" style={{ color: rarityColor(c) }}>
                            {rarityLabel(c)} · {c.target === 'human' ? 'Humain' : 'Monstre'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {(() => {
                  const st = wallet.wallet.stash;
                  const total = Object.values(st).reduce((a, b) => a + b, 0);
                  return total > 0 ? (
                    <p className="text-[11px] font-mono text-zinc-400 mt-3">
                      Réserve : {st.battery} pile(s), {st.medkit} adrénaline(s), {st.sedative} sédatif(s), {st.food} barre(s), {st.alarm} réveil(s), {st.smoke} fumigène(s), {st.trap} piège(s) — à récupérer
                      auprès du SDF dans l'entrepôt.
                    </p>
                  ) : null;
                })()}
                {onCustomize && (
                  <button onClick={onCustomize} className="mt-4 w-full py-2.5 border border-zinc-700 text-zinc-300 hover:border-amber-500 font-mono text-xs uppercase tracking-widest">
                    Équiper mes skins (personnalisation)
                  </button>
                )}
              </>
            )}
            {tab === 'admin' && wallet.admin && token && (
              <>
                {wallet.owner && <AdminsPanel token={token} />}
                <ReleaseSwitch token={token} />
                <AdminDashboard token={token} />
                {onBoost && <BoostSwitch boost={wallet.boost} onBoost={onBoost} />}
                <OutageSwitch token={token} />
                {onSetSeason && <SeasonSwitch value={wallet.seasonSetting ?? 'auto'} onSet={onSetSeason} />}
                <AdminPanel token={token} />
              </>
            )}
            {error && <p className="text-xs font-mono text-red-400 mt-3">{error}</p>}
          </>
        )}

        {reveal &&
          (() => {
            const b =
              reveal.box === 'daily'
                ? { name: 'Cadeau du jour', color: '#34d399' }
                : reveal.box === 'advent'
                  ? { name: "Calendrier de l'Avent", color: '#ef4444' }
                  : reveal.box.startsWith('fest:')
                    ? (() => {
                        const info = SEASON_INFO[reveal.box.slice(5) as Season];
                        return { name: `Boîte ${info.name}`, color: info.color };
                      })()
                  : reveal.box === 'event'
                    ? { name: season === 'chevaliers' ? 'Trésor du Royaume' : season ? `Boîte ${SEASON_INFO[season].name}` : 'Boîte', color: season ? SEASON_INFO[season].color : '#fbbf24' }
                    : BOXES.find((x) => x.id === reveal.box)!;
            const r = reveal.result;
            const skin = r?.skin ? cosmetic(r.skin) : undefined;
            const prize = !r
              ? null
              : skin && !r.refund
                ? {
                    color: rarityColor(skin),
                    label: rarityLabel(skin),
                    rank: isLegendary(skin) ? 4 : skin.tier === 'exclusif' ? 3 : skin.tier === 'petit' ? 1 : 2,
                    text: r.text,
                    icon: <CosmeticBadge c={skin} size={110} />,
                    preview: <Preview look={withItem(look ?? DEFAULT_APPEARANCE, skin)} tab={skin.target === 'human' ? 'human' : 'monster'} />,
                  }
                : r.kind === 'supplies'
                  ? { color: '#60a5fa', label: 'Fournitures', rank: 0, text: r.text, icon: '📦' }
                  : { color: '#fbbf24', label: 'Pièces', rank: 0, text: r.text, icon: '🪙' };
            return <ChestReveal key={String(reveal.box)} name={b.name} color={b.color} ready={!!r} prize={prize} onClose={() => setReveal(null)} />;
          })()}
      </div>
    </div>
  );
};
