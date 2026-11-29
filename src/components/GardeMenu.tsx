import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CHEST_DAYS, GARDE_DAYS, flameBonus, gardeCoins } from '../garde';
import { api, type GardeView, type WalletView } from '../net/api';
import { sound } from '../audio/SoundSystem';

interface Props {
  token: string;
  onWallet: (w: WalletView) => void;
  onReady: (ready: boolean) => void;
  onClose: () => void;
}

const CSS = `
@keyframes pzWatchGlow { 0%,100% { box-shadow: 0 0 10px rgba(251,191,36,.35), inset 0 0 12px rgba(251,191,36,.15); } 50% { box-shadow: 0 0 26px rgba(251,191,36,.75), inset 0 0 18px rgba(251,191,36,.3); } }
@keyframes pzWatchPop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); } }
@keyframes pzFlame { 0%,100% { transform: translateY(0) scale(1); } 50% { transform: translateY(-2px) scale(1.12); } }
.pz-watch-today { animation: pzWatchGlow 1.6s ease-in-out infinite; }
.pz-watch-pop { animation: pzWatchPop .6s ease-out both; }
.pz-flame { display: inline-block; animation: pzFlame 1s ease-in-out infinite; }
`;

/** 🗓️ The night watch: a 28-day login calendar. */
export const GardeMenu: React.FC<Props> = ({ token, onWallet, onReady, onClose }) => {
  const [v, setV] = useState<GardeView | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [got, setGot] = useState<GardeView['result'] | null>(null);

  useEffect(() => {
    api
      .garde(token)
      .then((r) => {
        setV(r);
        onReady(r.ready);
      })
      .catch((e) => setErr((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const claim = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.gardeClaim(token);
      setV(r);
      setGot(r.result ?? null);
      onWallet(r as unknown as WalletView);
      onReady(false);
      sound.playItemPickup();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const next = v ? (v.garde.day >= GARDE_DAYS ? 1 : v.garde.day + 1) : 1;
  // the calendar shown: once 28 is done and today is claimed, it still shows the full one
  const doneInView = v ? (v.ready && v.garde.day >= GARDE_DAYS ? 0 : v.garde.day) : 0;
  const streak = v?.streakNow ?? 0;
  const bonusNext = flameBonus(v?.ready ? streak + 1 : streak);

  return (
    <div className="fixed inset-0 z-[75] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <style>{CSS}</style>
      <div
        className="relative w-full max-w-2xl max-h-[94vh] overflow-y-auto border-2 border-amber-900/80 p-4 sm:p-5 shadow-[0_0_60px_rgba(251,191,36,0.12)]"
        style={{ background: 'radial-gradient(ellipse at 50% 0%, #1c1206 0%, #0a0806 55%, #050404 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-200" aria-label="Fermer">
          <X className="w-5 h-5" />
        </button>
        <div className="text-center mb-3">
          <div className="text-[10px] font-mono uppercase tracking-[0.4em] text-amber-600">Chaque nuit compte</div>
          <h2 className="font-serif font-black text-[30px] sm:text-[36px] leading-none text-amber-100 tracking-[0.08em] drop-shadow-[0_0_18px_rgba(251,191,36,0.45)]">🗓️ La Garde de nuit</h2>
          {v && (
            <div className="mt-2 flex items-center justify-center gap-3 flex-wrap">
              <span className="px-3 py-1 border border-orange-700 bg-orange-950/40 font-mono text-[12px] text-orange-200">
                <span className="pz-flame">🔥</span> {`${streak} jour(s) d'affilée`}
              </span>
              <span className="px-3 py-1 border border-amber-800 bg-black/40 font-mono text-[12px] text-amber-200">{`Bonus de flamme : +${bonusNext} % de pièces`}</span>
              {v.garde.cycles > 0 && <span className="px-3 py-1 border border-zinc-700 bg-black/40 font-mono text-[12px] text-zinc-300">{`🏅 ${v.garde.cycles} calendrier(s) terminé(s)`}</span>}
            </div>
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {Array.from({ length: GARDE_DAYS }, (_, i) => i + 1).map((d) => {
            const done = d <= doneInView;
            const today = !!v?.ready && d === next;
            const chest = CHEST_DAYS.includes(d);
            return (
              <div
                key={d}
                className={`relative aspect-square flex flex-col items-center justify-center border text-center select-none ${
                  today
                    ? 'pz-watch-today border-amber-400 bg-amber-900/40'
                    : done
                      ? 'border-emerald-900 bg-emerald-950/30'
                      : chest
                        ? 'border-amber-800/70 bg-amber-950/20'
                        : 'border-zinc-800 bg-black/50'
                }`}
                title={chest ? `Jour ${d} : coffre de garde (${gardeCoins(d)} pièces + un skin)` : `Jour ${d} : ${gardeCoins(d)} pièces`}
              >
                <span className={`absolute top-0.5 left-1 font-mono text-[9px] ${today ? 'text-amber-200' : 'text-zinc-500'}`}>{d}</span>
                <span className={`text-[18px] sm:text-[24px] leading-none ${done ? 'opacity-35' : ''}`}>{chest ? '🎁' : '🪙'}</span>
                <span className={`font-mono text-[9px] sm:text-[10px] mt-0.5 ${done ? 'text-zinc-600' : chest ? 'text-amber-300' : 'text-zinc-300'}`}>{gardeCoins(d)}</span>
                {done && <span className="absolute inset-0 flex items-center justify-center text-emerald-400 text-[22px] sm:text-[28px] font-bold">✔</span>}
              </div>
            );
          })}
        </div>

        {got ? (
          <div className="pz-watch-pop mt-4 p-3 border-2 border-amber-500 bg-amber-950/40 text-center">
            <div className="font-serif font-black text-[22px] text-amber-100">{`Nuit ${got.day} : récompense reçue !`}</div>
            <div className="font-mono text-[13px] text-amber-200 mt-1">
              {`🪙 +${got.coins} pièces`}
              {got.bonus > 0 ? ` (dont +${got.bonus} % de flamme)` : ''}
              {`  ·  ⭐ +${got.xp} XP`}
            </div>
            {got.skin && <div className="font-mono text-[14px] text-fuchsia-200 mt-1">{`🎁 Nouveau skin : « ${got.skin} »`}</div>}
            <div className="font-mono text-[11px] text-zinc-400 mt-2">Reviens demain pour garder ta flamme allumée 🔥</div>
          </div>
        ) : v?.ready ? (
          <button
            disabled={busy}
            onClick={claim}
            className="chunky menu-pulse mt-4 w-full h-14 font-game outl text-[22px] tracking-[0.12em] text-amber-50 !rounded-xl disabled:opacity-50"
            style={{ background: 'linear-gradient(#b8770c, #5a3104)', borderColor: '#fbbf24' }}
          >
            {busy ? '…' : `RÉCUPÉRER LA NUIT ${next}`}
          </button>
        ) : (
          v && <p className="mt-4 text-center font-mono text-[12px] text-zinc-400">Tu as déjà pris ta récompense aujourd'hui. Reviens demain pour la nuit suivante !</p>
        )}
        <p className="mt-3 text-center font-mono text-[10px] text-zinc-600">
          Une récompense par jour. Si tu rates un jour, la flamme s'éteint mais tu gardes ta place dans le calendrier. Nuits 7, 14, 21 et 28 : un coffre avec un skin que tu n'as pas.
        </p>
        {err && <p className="mt-2 text-center font-mono text-[11px] text-red-400">{err}</p>}
      </div>
    </div>
  );
};
