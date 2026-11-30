import React, { useEffect, useState } from 'react';
import { Loader2, LogOut, UserPlus, X } from 'lucide-react';
import { ClanBadge } from './ClansPanel';
import { RankBadge } from './RankedMenu';
import { api, PlayerProfileView } from '../net/api';
import { levelColor } from '../levels';
import { characterOf } from '../characters';
import { fmtTime } from '../challenges';
import { canSee } from '../releases';
import { DOSSIER_TITLES, dossierTitle } from '../dossier';
import { CATALOG } from '../economy';
import { ImpStats } from './ImpStats';

const BOARD_NAMES: Record<string, string> = { '0': 'Campagne', '1': 'Ch.1 Hôpital', '2': 'Ch.2 Égouts', '3': 'Ch.3 Dédale', '4': 'Ch.4 Forêt', '5': 'Ch.5 Site B', '6': 'Ch.6 Toit' };
const DIFF = ['', 'Exploration', 'Normal', 'Difficile', 'Cauchemar', 'Enfer'];
const STATUS: Record<string, [string, string]> = { playing: ['#f59e0b', 'En partie'], online: ['#22c55e', 'En ligne'], offline: ['#71717a', 'Hors ligne'] };

/** 👤 Someone's public card: level, records, achievements, how they look. */
/** 📋 chapter names for the medical file */
const CH_NAMES: Record<string, string> = {
  '1': "L'Hôpital", '2': 'Les Égouts', '3': 'Le Dédale', '4': 'La Forêt', '5': 'Le Site B', '6': 'Le Toit', '7': 'Le Cœur', '8': 'Le Rêve de Lucas',
  '10': 'Le Donjon', '12': 'La Morgue', '13': 'La Maternité', '14': 'La Chaufferie', '15': 'Les Urgences', '16': 'La Radiologie',
};

export const PlayerProfile: React.FC<{ name: string; token: string; onAddFriend?: (name: string) => Promise<string | undefined>; onRoom?: (name: string) => void; onCustomize?: () => void; onLogout?: () => void; onClose: () => void }> = ({
  name,
  token,
  onAddFriend,
  onRoom,
  onCustomize,
  onLogout,
  onClose,
}) => {
  const [p, setP] = useState<PlayerProfileView | null>(null);
  // 📋 Dossier update: my own statistics
  const [dossier, setDossier] = useState<Awaited<ReturnType<typeof api.dossier>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    api.player(token, name).then(setP).catch((e) => setErr((e as Error).message));
  }, [name, token]);
  useEffect(() => {
    if (p?.me && canSee('dossier')) api.dossier(token).then(setDossier).catch(() => {});
  }, [p?.me, token]);
  const favCh = (() => {
    const e = Object.entries(dossier?.dossier.byCh ?? {}).sort((a, b) => b[1] - a[1])[0];
    return e ? `${CH_NAMES[e[0]] ?? `Chapitre ${e[0]}`} (${e[1]} évasions)` : null;
  })();
  const ch = p ? characterOf(p.look.human.char) : null;
  const outfit = p?.look.human.outfit ? cosmeticOutfitName(p.look.human.outfit) : null;
  return (
    <div className="fixed inset-0 z-[85] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-zinc-950 border border-zinc-800 p-5 shadow-[0_0_50px_rgba(56,189,248,0.15)]" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-200" aria-label="Fermer">
          <X className="w-5 h-5" />
        </button>
        {err ? (
          <p className="text-sm font-mono text-red-400 py-6 text-center">{err}</p>
        ) : !p || !ch ? (
          <div className="flex justify-center py-10 text-zinc-500">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4 mb-4">
              <div className="w-16 h-16 flex items-center justify-center text-4xl border-2" style={{ borderColor: levelColor(p.level.level), background: p.look.human.gown + '55' }}>
                {ch.emoji}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xl font-bold text-zinc-100 truncate">
                  {p.admin ? '👑 ' : ''}
                  {p.sire && <span className="text-amber-300">Sire </span>}
                  {p.username}
                </div>
                <div className="text-xs font-mono flex items-center gap-2" style={{ color: levelColor(p.level.level) }}>
                  ⭐ Niveau {p.level.level}
                  {p.ranked && <RankBadge tier={p.ranked.tier} />}
                  {p.clan && <ClanBadge emblem={p.clan.emblem} tag={p.clan.tag} color={p.clan.color} />}
                  {p.clan && <span className="text-zinc-400 text-[10px]" data-no-i18n>{p.clan.name}</span>}
                </div>
                <div className="text-[10px] font-mono flex items-center gap-1.5" style={{ color: STATUS[p.status][0] }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: STATUS[p.status][0] }} /> {STATUS[p.status][1]}
                  {p.since && <span className="text-zinc-600">· inscrit le {new Date(p.since).toLocaleDateString('fr-FR')}</span>}
                </div>
              </div>
            </div>
            {(() => {
              const best = [...p.records].sort((a, b) => a.time - b.time)[0];
              const [bc, bd] = best ? best.board.split('-') : ['', ''];
              return (
                <div className="mb-3 grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                  <div className="px-2 py-1.5 border border-zinc-800 bg-black/40">
                    <div className="text-zinc-500 uppercase text-[9px]">⭐ Niveau</div>
                    <div className="text-zinc-100 font-bold" style={{ color: levelColor(p.level.level) }}>
                      {p.level.level}
                      {p.level.need > 0 && <span className="text-zinc-500 font-normal"> · {p.level.into}/{p.level.need} XP</span>}
                    </div>
                  </div>
                  <div className="px-2 py-1.5 border border-zinc-800 bg-black/40">
                    <div className="text-zinc-500 uppercase text-[9px]">🏅 Classé</div>
                    <div className="text-zinc-100 font-bold flex items-center gap-1">
                      {p.ranked ? (
                        <>
                          <RankBadge tier={p.ranked.tier} /> {p.ranked.points} pts
                        </>
                      ) : (
                        '—'
                      )}
                    </div>
                  </div>
                  <div className="px-2 py-1.5 border border-zinc-800 bg-black/40">
                    <div className="text-zinc-500 uppercase text-[9px]">⏱️ Meilleure sortie</div>
                    <div className="text-amber-300 font-bold">
                      {best ? (
                        <>
                          {fmtTime(best.time)} <span className="text-zinc-500 font-normal">· {BOARD_NAMES[bc] ?? bc} {DIFF[Number(bd)] ?? ''}</span>
                        </>
                      ) : (
                        <span className="text-zinc-500 font-normal">pas encore</span>
                      )}
                    </div>
                  </div>
                  <div className="px-2 py-1.5 border border-zinc-800 bg-black/40">
                    <div className="text-zinc-500 uppercase text-[9px]">📅 Compte créé le</div>
                    <div className="text-zinc-100 font-bold">{p.since ? new Date(p.since).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</div>
                  </div>
                </div>
              );
            })()}
            <div className="grid grid-cols-4 gap-1.5 mb-4 text-center">
              {[
                ['🚪', p.stats.escapes ?? 0, 'sorties'],
                ['💀', p.stats.deaths ?? 0, 'morts'],
                ['🏅', p.achievements, 'succès'],
                ['👕', p.skins, 'skins'],
              ].map(([i, n, l]) => (
                <div key={String(l)} className="p-2 border border-zinc-800 bg-black/40">
                  <div className="text-lg">{i}</div>
                  <div className="text-sm font-bold font-mono text-zinc-100">{n}</div>
                  <div className="text-[9px] font-mono uppercase text-zinc-500">{l}</div>
                </div>
              ))}
            </div>
            <ImpStats stats={p.stats} />
            {(p.trophies?.length ?? 0) > 0 && (
              <div className="mb-3 flex flex-wrap gap-1">
                {p.trophies!.slice(-8).map((t) => (
                  <span key={t.week} title={`Semaine du ${t.week}`} className="px-1.5 py-0.5 border border-amber-700/60 text-[10px] font-mono text-amber-200">
                    {['🥇', '🥈', '🥉'][t.place - 1]} {t.week.slice(5)}
                  </span>
                ))}
              </div>
            )}
            <div className="text-[11px] font-mono text-zinc-400 mb-3">
              Joue <span className="text-zinc-100">{ch.name}</span>
              {outfit && (
                <>
                  {' '}
                  en tenue <span className="text-amber-300">{outfit}</span>
                </>
              )}
            </div>
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-1.5">Meilleurs temps</div>
            {p.records.length === 0 ? (
              <p className="text-xs text-zinc-600 font-mono mb-3">Pas encore de record au classement.</p>
            ) : (
              <div className="space-y-1 mb-3">
                {p.records.map((r) => {
                  const [ch2, d] = r.board.split('-');
                  return (
                    <div key={r.board} className="flex justify-between text-xs font-mono px-2 py-1 border border-zinc-900 bg-black/30">
                      <span className="text-zinc-300">
                        {BOARD_NAMES[ch2] ?? ch2} · {DIFF[Number(d)] ?? d}
                      </span>
                      <span>
                        <span className="text-amber-300 font-bold">{fmtTime(r.time)}</span>
                        <span className="text-zinc-500"> · {r.rank}{r.rank === 1 ? 'er' : 'e'}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {onRoom && (
              <button
                onClick={() => onRoom(p.username)}
                className="w-full mb-2 py-2 bg-amber-800 hover:bg-amber-700 text-amber-50 font-mono text-xs uppercase tracking-widest"
              >
                🏚️ {p.me ? 'Ma chambre secrète' : 'Visiter sa chambre secrète'}
                {(p.visits ?? 0) > 0 && <span className="opacity-70"> · 👣 {p.visits}</span>}
              </button>
            )}
            {!p.me && !p.friend && onAddFriend && (
              <button
                onClick={async () => {
                  try {
                    setMsg((await onAddFriend(p.username)) ?? null);
                  } catch (e) {
                    setMsg((e as Error).message);
                  }
                }}
                className="w-full py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-mono text-xs uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" /> Ajouter en ami
              </button>
            )}
            {p.friend && <p className="text-xs font-mono text-emerald-400 text-center">🤝 Vous êtes amis</p>}
            {p.me && dossier && (
              <div className="mt-3 border border-emerald-900/70 bg-emerald-950/10 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-emerald-400">📋 Mon dossier médical</span>
                  <span className="text-[11px] font-mono text-zinc-300">{`${dossierTitle(dossier.dossier.esc).emoji} ${dossierTitle(dossier.dossier.esc).name}`}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  {(
                    [
                      ['🚪', 'Évasions', dossier.dossier.esc],
                      ['💀', 'Morts', dossier.dossier.dead],
                      ['📈', 'Survie', dossier.dossier.esc + dossier.dossier.dead ? `${Math.round((100 * dossier.dossier.esc) / (dossier.dossier.esc + dossier.dossier.dead))} %` : '—'],
                      ['🧟', 'Vague max', dossier.dossier.surv || '—'],
                      ['🪙', 'Pièces gagnées', dossier.dossier.coins],
                      ['🏆', 'Succès', dossier.ach],
                    ] as [string, string, string | number][]
                  ).map(([e, l, v]) => (
                    <div key={l} className="bg-black/50 border border-zinc-800 py-1.5">
                      <div className="text-base leading-none">{e}</div>
                      <div className="text-sm font-mono font-bold text-zinc-100 mt-0.5">{v}</div>
                      <div className="text-[9px] font-mono uppercase text-zinc-500">{l}</div>
                    </div>
                  ))}
                </div>
                {favCh && <p className="text-[11px] font-mono text-zinc-400 mt-2">{`❤️ Chapitre préféré : ${favCh}`}</p>}
                {(() => {
                  const t = DOSSIER_TITLES.find((x) => x.min > dossier.dossier.esc);
                  return t ? <p className="text-[10px] font-mono text-zinc-500 mt-1">{`Prochain titre : ${t.emoji} ${t.name} (${t.min} évasions)`}</p> : null;
                })()}
                <p className="text-[9px] font-mono text-zinc-600 mt-1">{`Compté depuis le ${new Date(dossier.dossier.since).toLocaleDateString('fr-FR')}`}</p>
              </div>
            )}
            {p.me && (onCustomize || onLogout) && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                {onCustomize && (
                  <button onClick={onCustomize} className="py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-mono text-xs uppercase tracking-widest">
                    👕 Personnaliser
                  </button>
                )}
                {onLogout && (
                  <button
                    onClick={() => {
                      if (window.confirm('Te déconnecter de ce compte ?')) onLogout();
                    }}
                    className="py-2 bg-red-800 hover:bg-red-700 text-white font-mono text-xs uppercase tracking-widest flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-4 h-4" /> Se déconnecter
                  </button>
                )}
              </div>
            )}
            {!p.me && <ReportBox name={p.username} token={token} />}
            {msg && <p className="text-xs font-mono text-zinc-300 text-center mt-2">{msg}</p>}
          </>
        )}
      </div>
    </div>
  );
};

/** The look stores the outfit's value (e.g. "santa"): find its name in the catalog. */
const cosmeticOutfitName = (value: string) => CATALOG.find((c) => c.slot === 'outfit' && c.target === 'human' && c.value === value)?.name ?? null;

/** 🚩 Report a player to the admins. */
const ReportBox: React.FC<{ name: string; token: string }> = ({ name, token }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (msg?.ok) return <p className="text-[11px] font-mono text-zinc-400 text-center mt-3">{msg.text}</p>;
  return (
    <div className="mt-3 text-center">
      {!open ? (
        <button onClick={() => setOpen(true)} className="text-[11px] font-mono text-zinc-500 hover:text-red-300 underline">
          🚩 Signaler ce joueur
        </button>
      ) : (
        <div className="text-left p-2 border border-red-900/60 bg-red-950/20 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-red-300">🚩 Signaler {name}</div>
          <div className="grid grid-cols-2 gap-1">
            {['Pseudo insultant', 'Triche', 'Comportement toxique', 'Autre'].map((r) => (
              <button
                key={r}
                onClick={() => setReason(r)}
                className={`px-2 py-1 border text-[11px] font-mono ${reason === r ? 'border-red-400 text-red-200 bg-red-950/50' : 'border-zinc-700 text-zinc-400'}`}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Détails (facultatif)"
            className="w-full bg-black border border-zinc-700 px-2 py-1 text-xs text-zinc-100 font-mono"
          />
          {msg && <p className="text-[11px] font-mono text-red-400">{msg.text}</p>}
          <div className="flex gap-1">
            <button onClick={() => setOpen(false)} className="px-2 py-1 text-[11px] font-mono text-zinc-500 uppercase">
              Annuler
            </button>
            <button
              disabled={!reason}
              onClick={async () => {
                try {
                  setMsg({ ok: true, text: (await api.report(token, name, reason, note)).message });
                } catch (e) {
                  setMsg({ ok: false, text: (e as Error).message });
                }
              }}
              className="flex-1 py-1 bg-red-700 hover:bg-red-600 text-white text-[11px] font-mono uppercase disabled:opacity-40"
            >
              Envoyer
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
