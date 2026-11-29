import React, { useEffect, useMemo, useState } from 'react';
import { Layers, Sparkles, X } from 'lucide-react';
import { CARDS, CARD_BY_ID, RARITY, SETS, setProgress, type CardDef, type CardSet } from '../cards';
import { api, type CardsView } from '../net/api';
import type { WalletView } from '../net/api';
import { sound } from '../audio/SoundSystem';

interface Props {
  token: string;
  onWallet: (w: WalletView) => void;
  onClose: () => void;
}

const CSS = `
@keyframes pzHolo { 0% { background-position: 0% 50%; } 100% { background-position: 200% 50%; } }
@keyframes pzFlip { 0% { transform: rotateY(180deg) scale(0.8); } 60% { transform: rotateY(-12deg) scale(1.05); } 100% { transform: rotateY(0) scale(1); } }
@keyframes pzGlow { 0%,100% { box-shadow: 0 0 18px var(--g); } 50% { box-shadow: 0 0 38px var(--g); } }
.pz-holo::after { content: ''; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: color-dodge; opacity: .45;
  background: linear-gradient(115deg, transparent 20%, rgba(255,0,200,.5) 35%, rgba(0,255,255,.5) 50%, rgba(255,255,0,.5) 65%, transparent 80%);
  background-size: 200% 100%; animation: pzHolo 3.5s linear infinite; }
.pz-gold::after { content: ''; position: absolute; inset: 0; pointer-events: none; mix-blend-mode: overlay; opacity: .7;
  background: linear-gradient(115deg, transparent 25%, rgba(255,240,180,.9) 45%, rgba(255,200,60,.6) 55%, transparent 75%);
  background-size: 200% 100%; animation: pzHolo 2.6s linear infinite; }
.pz-flip { animation: pzFlip .8s ease-out both; }
`;

/** One card, drawn in CSS */
export const Card: React.FC<{ def: CardDef; owned?: boolean; count?: number; big?: boolean; onClick?: () => void; delay?: number }> = ({ def, owned = true, count, big, onClick, delay }) => {
  const r = RARITY[def.rarity];
  const fx = owned ? (def.rarity === 'legendaire' ? 'pz-gold' : def.rarity === 'epique' ? 'pz-holo' : '') : '';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative overflow-hidden rounded-lg text-left select-none transition-transform hover:-translate-y-1 ${fx} ${delay !== undefined ? 'pz-flip' : ''} ${big ? 'w-56 h-80' : 'w-full aspect-[5/7]'}`}
      style={{
        background: owned ? `linear-gradient(160deg, ${def.bg[0]}, ${def.bg[1]})` : '#0b0b0d',
        border: `${big ? 3 : 2}px solid ${owned ? r.color : '#27272a'}`,
        ['--g' as string]: r.color,
        animation: owned && def.rarity === 'legendaire' && big ? 'pzGlow 2s ease-in-out infinite' : undefined,
        animationDelay: delay !== undefined ? `${delay}s` : undefined,
      }}
    >
      {owned ? (
        <>
          <div className={`absolute inset-x-0 top-[12%] flex justify-center ${big ? 'text-8xl' : 'text-4xl sm:text-5xl'}`} style={{ filter: 'drop-shadow(0 4px 10px rgba(0,0,0,.8))' }}>
            {def.emoji}
          </div>
          <div className="absolute inset-x-0 bottom-0 p-1.5 sm:p-2 bg-gradient-to-t from-black/95 via-black/80 to-transparent">
            <div className={`font-bold text-zinc-100 leading-tight ${big ? 'text-base' : 'text-[10px] sm:text-[11px]'}`}>{def.name}</div>
            <div className={`font-mono uppercase tracking-widest ${big ? 'text-[10px]' : 'text-[8px]'}`} style={{ color: r.color }}>
              {r.name}
            </div>
            {big && <div className="mt-2 text-[12px] italic text-zinc-300 leading-snug">« {def.flavor} »</div>}
          </div>
          {count !== undefined && count > 1 && <div className="absolute top-1 right-1 px-1.5 rounded bg-black/80 text-[10px] font-mono text-zinc-200">×{count}</div>}
        </>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <div className="text-3xl text-zinc-800 font-black">?</div>
          <div className="text-[8px] font-mono uppercase tracking-widest" style={{ color: r.color, opacity: 0.6 }}>
            {r.name}
          </div>
        </div>
      )}
    </button>
  );
};

export const CardsMenu: React.FC<Props> = ({ token, onWallet, onClose }) => {
  const [view, setView] = useState<CardsView | null>(null);
  const [tab, setTab] = useState<CardSet>('creatures');
  const [zoom, setZoom] = useState<string | null>(null);
  const [pack, setPack] = useState<string[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.cards(token).then(setView).catch((e) => setMsg(e instanceof Error ? e.message : 'Erreur'));
  }, [token]);

  const col = view?.col;
  const totalGot = col ? CARDS.filter((x) => (col.have[x.id] ?? 0) > 0).length : 0;
  const dupes = useMemo(() => (col ? Object.entries(col.have).reduce((a, [id, n]) => a + (n > 1 ? (n - 1) * RARITY[CARD_BY_ID.get(id)!.rarity].dust : 0), 0) : 0), [col]);

  const run = async <T extends CardsView>(f: () => Promise<T>, after?: (r: T) => void) => {
    if (busy) return;
    setBusy(true);
    setMsg('');
    try {
      const r = await f();
      setView({ col: r.col, packReady: r.packReady });
      after?.(r);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Erreur');
    } finally {
      setBusy(false);
    }
  };

  const openPack = () =>
    run(
      () => api.cardsPack(token),
      (r) => {
        setPack(r.cards);
        onWallet(r);
        sound.playChestOpen(Math.max(...r.cards.map((id) => ['commune', 'rare', 'epique', 'legendaire'].indexOf(CARD_BY_ID.get(id)!.rarity))));
      }
    );

  const zoomDef = zoom ? CARD_BY_ID.get(zoom) : null;
  const set = SETS.find((s) => s.id === tab)!;
  const prog = col ? setProgress(col, tab) : { got: 0, total: 0 };

  return (
    <div className="fixed inset-0 z-[78] bg-black/90 flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <style>{CSS}</style>
      <div className="relative w-full max-w-4xl max-h-[96vh] overflow-y-auto bg-zinc-950 border border-amber-900/60 p-4 sm:p-6 shadow-[0_0_80px_rgba(251,191,36,0.12)]" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-200" aria-label="Fermer">
          <X className="w-5 h-5" />
        </button>
        <h2 className="font-mono uppercase tracking-[0.25em] text-sm text-zinc-100 flex items-center gap-2 mb-1">
          <Layers className="w-4 h-4 text-amber-400" /> Cartes Patient Zéro
        </h2>
        <div className="font-mono text-[11px] text-zinc-500 mb-4">{`Collection : ${totalGot}/${CARDS.length}`}</div>

        {/* top bar: daily pack, dust, recycle */}
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            disabled={!view?.packReady || busy}
            onClick={openPack}
            className={`flex items-center gap-2 px-4 py-2 font-mono text-xs uppercase tracking-widest border ${view?.packReady ? 'border-amber-500 text-amber-200 bg-amber-950/40 hover:bg-amber-900/40 animate-pulse' : 'border-zinc-800 text-zinc-600'}`}
          >
            <Sparkles className="w-4 h-4" /> {view?.packReady ? 'Ouvrir le paquet du jour' : 'Paquet du jour ouvert'}
          </button>
          <div className="flex items-center gap-2 px-3 py-2 border border-zinc-800 font-mono text-xs text-zinc-300">
            {`✨ Poussière : ${col?.dust ?? 0}`}
          </div>
          <button
            disabled={!dupes || busy}
            onClick={() => run(() => api.cardsRecycle(token), (r) => setMsg(`♻️ Doubles recyclés : +${r.gained} poussière`))}
            className={`px-3 py-2 font-mono text-xs border ${dupes ? 'border-sky-700 text-sky-200 hover:bg-sky-950/40' : 'border-zinc-800 text-zinc-600'}`}
          >
            {dupes ? `♻️ Recycler les doubles (+${dupes})` : '♻️ Aucun double'}
          </button>
        </div>
        {msg && <div className="mb-3 font-mono text-xs text-amber-200">{msg}</div>}

        {/* sets */}
        <div className="flex flex-wrap gap-1 mb-3">
          {SETS.map((s) => {
            const p = col ? setProgress(col, s.id) : { got: 0, total: 0 };
            return (
              <button
                key={s.id}
                onClick={() => setTab(s.id)}
                className={`flex-1 min-w-[120px] py-2 px-2 font-mono text-[11px] border ${tab === s.id ? 'border-amber-600 bg-amber-950/30 text-zinc-100' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
              >
                {s.icon} {s.name} <span className="text-zinc-500">{`${p.got}/${p.total}`}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 h-2 bg-zinc-900 border border-zinc-800">
            <div className="h-full bg-amber-500" style={{ width: `${prog.total ? (prog.got / prog.total) * 100 : 0}%` }} />
          </div>
          {col && col.claimed.includes(tab) ? (
            <span className="font-mono text-[11px] text-emerald-400">✓ Récompense prise</span>
          ) : (
            <button
              disabled={prog.got < prog.total || busy}
              onClick={() =>
                run(
                  () => api.cardsClaim(token, tab),
                  (r) => {
                    onWallet(r);
                    sound.playPowerUp();
                    setMsg(`🏆 Série complète ! +${r.gain} pièces`);
                  }
                )
              }
              className={`font-mono text-[11px] px-3 py-1 border ${prog.got >= prog.total ? 'border-amber-500 text-amber-200 animate-pulse' : 'border-zinc-800 text-zinc-600'}`}
            >
              {`🏆 ${set.reward} pièces`}
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2 sm:gap-3">
          {CARDS.filter((x) => x.set === tab).map((def) => (
            <Card key={def.id} def={def} owned={(col?.have[def.id] ?? 0) > 0} count={col?.have[def.id]} onClick={() => setZoom(def.id)} />
          ))}
        </div>
        {!view && !msg && <div className="mt-4 font-mono text-xs text-zinc-500">…</div>}
      </div>

      {/* a card, up close */}
      {zoomDef && col && (
        <div className="fixed inset-0 z-[79] bg-black/85 flex flex-col items-center justify-center gap-4 p-4" onClick={(e) => (e.stopPropagation(), setZoom(null))}>
          <div onClick={(e) => e.stopPropagation()}>
            <Card def={zoomDef} owned={(col.have[zoomDef.id] ?? 0) > 0} big />
          </div>
          {(col.have[zoomDef.id] ?? 0) === 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                run(() => api.cardsCraft(token, zoomDef.id), (r) => (sound.playPowerUp(), onWallet(r)));
              }}
              disabled={busy || col.dust < RARITY[zoomDef.rarity].craft}
              className={`font-mono text-xs px-4 py-2 border ${col.dust >= RARITY[zoomDef.rarity].craft ? 'border-amber-500 text-amber-200 hover:bg-amber-950/40' : 'border-zinc-800 text-zinc-500'}`}
            >
              {`✨ Fabriquer (${RARITY[zoomDef.rarity].craft} poussière)`}
            </button>
          )}
          <div className="font-mono text-[10px] text-zinc-500">Clique pour fermer</div>
        </div>
      )}

      {/* the daily pack, opened */}
      {pack && (
        <div className="fixed inset-0 z-[79] bg-black/90 flex flex-col items-center justify-center gap-6 p-4" onClick={(e) => (e.stopPropagation(), setPack(null))}>
          <div className="font-mono uppercase tracking-[0.3em] text-amber-300 text-sm">Paquet du jour</div>
          <div className="flex flex-wrap justify-center gap-4" style={{ perspective: 900 }}>
            {pack.map((id, i) => (
              <div key={i} className="w-36 sm:w-44">
                <Card def={CARD_BY_ID.get(id)!} delay={i * 0.35} />
              </div>
            ))}
          </div>
          <div className="font-mono text-[10px] text-zinc-500">Clique pour continuer</div>
        </div>
      )}
    </div>
  );
};
