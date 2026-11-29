import React, { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { PAINTS, type PaintId, type RobotData } from '../robotPaints';
import { api, type WalletView } from '../net/api';
import { sound } from '../audio/SoundSystem';

interface Props {
  token: string;
  onWallet: (w: WalletView) => void;
  onPaint: (p: PaintId) => void;
  onClose: () => void;
}

/** 🤖 Robots 2: buy paints for R0-B1 and pick the one it wears. */
export const RobotMenu: React.FC<Props> = ({ token, onWallet, onPaint, onClose }) => {
  const [robot, setRobot] = useState<RobotData | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.robot(token).then((r) => setRobot(r.robot)).catch((e) => setMsg({ ok: false, text: (e as Error).message }));
  }, [token]);

  const act = async (id: PaintId, buy: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = buy ? await api.robotBuy(token, id) : await api.robotPaint(token, id);
      setRobot(r.robot);
      onPaint(r.robot.paint);
      if (buy) onWallet(r as unknown as WalletView);
      sound.playItemPickup();
      const name = PAINTS.find((p) => p.id === id)?.name;
      setMsg({ ok: true, text: buy ? `🎨 Peinture « ${name} » achetée et posée !` : `🤖 R0-B1 porte maintenant « ${name} ».` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-zinc-950 border-2 border-cyan-900 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-1">
          <h2 className="flex items-center gap-2 text-cyan-300 font-mono font-bold uppercase tracking-[0.25em] text-sm">
            <Bot className="w-5 h-5" /> L'atelier de R0-B1
          </h2>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200" title="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[11px] font-mono text-zinc-500 mb-3">Choisis la peinture de ton petit robot. Elle se voit dans toutes tes parties.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PAINTS.map((p) => {
            const owned = !!robot?.owned.includes(p.id);
            const worn = robot?.paint === p.id;
            return (
              <button
                key={p.id}
                disabled={busy || !robot || worn}
                onClick={() => act(p.id, !owned)}
                className={`p-2 border text-left font-mono disabled:cursor-default ${worn ? 'border-cyan-400 bg-cyan-950/40' : 'border-zinc-800 bg-black/40 hover:border-zinc-500'}`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="inline-block w-8 h-8 rounded-md border border-zinc-600 relative"
                    style={{ background: p.body, opacity: p.opacity ?? 1, boxShadow: `inset 0 0 0 2px rgba(0,0,0,.3)` }}
                  >
                    <span className="absolute left-1.5 top-3 w-1.5 h-1.5 rounded-full" style={{ background: p.eye, boxShadow: `0 0 6px ${p.eye}` }} />
                    <span className="absolute right-1.5 top-3 w-1.5 h-1.5 rounded-full" style={{ background: p.eye, boxShadow: `0 0 6px ${p.eye}` }} />
                  </span>
                  <span className="text-xs font-bold text-zinc-100">{`${p.emoji} ${p.name}`}</span>
                </div>
                <div className={`text-[10px] ${worn ? 'text-cyan-300' : owned ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {worn ? '✔ Portée' : owned ? 'Porter' : `🪙 ${p.price}`}
                </div>
              </button>
            );
          })}
        </div>
        {msg && <p className={`text-[11px] font-mono mt-3 ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>}
      </div>
    </div>
  );
};
