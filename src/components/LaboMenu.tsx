import React, { useEffect, useState } from 'react';
import { FlaskConical, X } from 'lucide-react';
import { MAX_POTION, POTIONS, POTION_CARRY, type LaboData, type PotionKind } from '../potions';
import { api, type WalletView } from '../net/api';
import { sound } from '../audio/SoundSystem';

interface Props {
  token: string;
  onWallet: (w: WalletView) => void;
  onClose: () => void;
}

/** 🧪 Moreau's lab: brew potions with coins, choose the 2 you take into your next solo game. */
export const LaboMenu: React.FC<Props> = ({ token, onWallet, onClose }) => {
  const [labo, setLabo] = useState<LaboData | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.labo(token).then((r) => setLabo(r.labo)).catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  }, [token]);

  const brew = async (kind: PotionKind) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.laboBrew(token, kind);
      setLabo(r.labo);
      onWallet(r);
      sound.playItemPickup();
      setMsg({ ok: true, text: `🧪 ${POTIONS.find((p) => p.kind === kind)?.name} est prête !` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const toggleCarry = async (kind: PotionKind) => {
    if (!labo) return;
    const has = labo.carry.includes(kind);
    const next = has ? labo.carry.filter((k) => k !== kind) : [...labo.carry, kind].slice(-POTION_CARRY);
    setLabo({ ...labo, carry: next });
    try {
      setLabo((await api.laboCarry(token, next)).labo);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-zinc-950 border-2 border-fuchsia-900 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h2 className="flex items-center gap-2 text-fuchsia-300 font-mono font-bold uppercase tracking-[0.25em] text-sm">
            <FlaskConical className="w-5 h-5" /> Le Labo de Moreau
          </h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200" title="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[11px] font-mono text-zinc-500 mb-3">
          {`Fabrique des potions avec tes pièces (${MAX_POTION} de chaque au maximum). Coche-en ${POTION_CARRY} à emporter : elles seront dans tes mains au début de ta prochaine partie solo.`}
        </p>
        <div className="flex flex-col gap-2">
          {POTIONS.map((p) => {
            const n = labo?.have[p.kind] ?? 0;
            const carried = !!labo?.carry.includes(p.kind);
            return (
              <div key={p.kind} className="flex items-center gap-3 p-2 border border-zinc-800 bg-black/40" style={{ borderLeft: `4px solid ${p.color}` }}>
                <div className="text-2xl w-8 text-center">{p.emoji}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-mono font-bold" style={{ color: p.color }}>
                    {p.name} <span className="text-zinc-400 font-normal">×{n}</span>
                  </div>
                  <div className="text-[10px] font-mono text-zinc-400">{p.desc}</div>
                </div>
                <button
                  disabled={busy || !labo || n >= MAX_POTION}
                  onClick={() => brew(p.kind)}
                  className="px-2 py-1.5 border border-amber-600 text-amber-200 text-[10px] font-mono font-bold uppercase hover:bg-amber-900/40 disabled:opacity-40 whitespace-nowrap"
                >
                  {`🪙 ${p.price}`}
                </button>
                <button
                  disabled={!labo}
                  onClick={() => toggleCarry(p.kind)}
                  className={`px-2 py-1.5 border text-[10px] font-mono font-bold uppercase whitespace-nowrap ${carried ? 'border-fuchsia-400 bg-fuchsia-900/50 text-fuchsia-100' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                  title={n ? 'Emporter dans la prochaine partie' : "Tu n'en as pas encore"}
                >
                  {carried ? '🎒 Emportée' : 'Emporter'}
                </button>
              </div>
            );
          })}
        </div>
        {labo && labo.carry.some((k) => !(labo.have[k] ?? 0)) && (
          <p className="text-[10px] font-mono text-zinc-500 mt-2">Une potion cochée mais pas encore fabriquée ne part pas en partie.</p>
        )}
        {msg && <p className={`text-[11px] font-mono mt-3 ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
      </div>
    </div>
  );
};
