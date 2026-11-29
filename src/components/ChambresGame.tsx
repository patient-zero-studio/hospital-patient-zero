import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { sound } from '../audio/SoundSystem';
import type { ArcadeBoardEntry, ArcadeResult } from './ArcadeMenu';

/**
 * 🚪 Arcade 2: « CHAMBRES HANTÉES ». Nine hospital room doors. Something
 * peeks out of one, then another, faster and faster:
 *  - a creature 👹 → hit it (combo = more points)
 *  - a golden creature 👺 → big bonus and a life back
 *  - a child or a nurse 🧒 👩‍⚕️ → DON'T hit them!
 * A creature that gets away, or an innocent you hit, costs a life. 3 lives.
 */
type Who = 'monster' | 'golden' | 'kid';
interface Door {
  who: Who | null;
  emoji: string;
  /** when it closes again (game time) */
  until: number;
  /** when it opened */
  at: number;
  hit: 0 | 1 | 2;
}
interface Game {
  t: number;
  doors: Door[];
  next: number;
  lives: number;
  score: number;
  combo: number;
  best: number;
  over: boolean;
  flash: number;
  pops: { door: number; text: string; good: boolean; at: number }[];
}

const MONSTERS = ['🧟', '👹', '👻', '🧛', '💀', '🕷️', '🤡'];
const KIDS = ['🧒', '👩‍⚕️', '👧', '🐈'];
const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];

const newGame = (): Game => ({
  t: 0,
  doors: Array.from({ length: 9 }, () => ({ who: null, emoji: '', until: 0, at: 0, hit: 0 })),
  next: 0.8,
  lives: 3,
  score: 0,
  combo: 0,
  best: 0,
  over: false,
  flash: 0,
  pops: [],
});
const mult = (combo: number) => Math.min(4, 1 + Math.floor(combo / 5));

interface Props {
  username: string;
  loadBoard: () => Promise<{ board: ArcadeBoardEntry[]; best: number; today: number; cap: number }>;
  submit: (score: number, time: number) => Promise<ArcadeResult>;
}

export const ChambresGame: React.FC<Props> = ({ username, loadBoard, submit }) => {
  const game = useRef<Game>(newGame());
  const [, setFrame] = useState(0);
  const [phase, setPhase] = useState<'title' | 'play' | 'over'>('title');
  const [res, setRes] = useState<{ score: number; r: ArcadeResult | null; err?: string } | null>(null);
  const [board, setBoard] = useState<ArcadeBoardEntry[]>([]);
  const [best, setBest] = useState(0);
  const [today, setToday] = useState({ n: 0, cap: 150 });

  useEffect(() => {
    loadBoard()
      .then((r) => {
        setBoard(r.board);
        setBest(r.best);
        setToday({ n: r.today, cap: r.cap });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(() => {
    game.current = newGame();
    setRes(null);
    setPhase('play');
    sound.playDoorCreak();
  }, []);

  const end = useCallback(
    (g: Game) => {
      setPhase('over');
      setRes({ score: g.score, r: null });
      sound.playJumpscareStinger();
      submit(g.score, g.t)
        .then((r) => {
          setRes({ score: g.score, r });
          setBoard(r.board);
          setBest(r.best);
          setToday({ n: r.today, cap: r.cap });
        })
        .catch((e) => setRes({ score: g.score, r: null, err: e instanceof Error ? e.message : 'Erreur' }));
    },
    [submit]
  );

  const loseLife = (g: Game) => {
    g.lives--;
    g.combo = 0;
    g.flash = 1;
    if (g.lives <= 0) g.over = true;
  };

  const hitDoor = useCallback((i: number) => {
    const g = game.current;
    if (g.over) return;
    const d = g.doors[i];
    if (!d.who || d.hit) return;
    if (d.who === 'kid') {
      d.hit = 2;
      d.until = g.t + 0.35;
      loseLife(g);
      g.pops.push({ door: i, text: '✖', good: false, at: g.t });
      sound.playDoorSlam();
      return;
    }
    d.hit = 1;
    d.until = g.t + 0.25;
    g.combo++;
    g.best = Math.max(g.best, g.combo);
    let pts = 10 * mult(g.combo);
    if (d.who === 'golden') {
      pts = 100;
      g.lives = Math.min(3, g.lives + 1);
    }
    g.score += pts;
    g.pops.push({ door: i, text: `+${pts}`, good: true, at: g.t });
    if (d.who === 'golden') sound.playPowerUp();
    else sound.playItemPickup();
  }, []);

  // the loop
  useEffect(() => {
    if (phase !== 'play') return;
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const g = game.current;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      g.t += dt;
      g.flash = Math.max(0, g.flash - dt * 2.5);
      g.pops = g.pops.filter((p) => g.t - p.at < 0.7);
      // doors close
      g.doors.forEach((d) => {
        if (d.who && g.t >= d.until) {
          if (d.who !== 'kid' && !d.hit) {
            // it got away
            loseLife(g);
            sound.playMonsterGrowl(3, 0);
          }
          d.who = null;
          d.hit = 0;
        }
      });
      // doors open, faster and faster
      g.next -= dt;
      if (g.next <= 0) {
        g.next = Math.max(0.36, 1.05 - g.t * 0.011) * (0.75 + Math.random() * 0.5);
        const free = g.doors.map((d, i) => (d.who ? -1 : i)).filter((i) => i >= 0);
        if (free.length) {
          const i = free[Math.floor(Math.random() * free.length)];
          const r = Math.random();
          const who: Who = r < 0.05 ? 'golden' : r < 0.27 + Math.min(0.1, g.t * 0.002) ? 'kid' : 'monster';
          const stay = Math.max(0.62, 1.5 - g.t * 0.012) * (who === 'golden' ? 0.75 : 1);
          g.doors[i] = {
            who,
            emoji: who === 'golden' ? '👺' : who === 'kid' ? KIDS[Math.floor(Math.random() * KIDS.length)] : MONSTERS[Math.floor(Math.random() * MONSTERS.length)],
            at: g.t,
            until: g.t + stay,
            hit: 0,
          };
          if (Math.random() < 0.4) sound.playDoorCreak();
        }
      }
      setFrame((f) => f + 1);
      if (g.over) end(g);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, end]);

  // keys: the numpad layout (7 8 9 / 4 5 6 / 1 2 3)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase !== 'play') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          start();
        }
        return;
      }
      const i = KEYS.indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        hitDoor(i);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, start, hitDoor]);

  const g = game.current;
  return (
    <div className="flex flex-col md:flex-row gap-4 items-center md:items-start">
      <div className="relative shrink-0 p-3 rounded-t-[28px] bg-gradient-to-b from-emerald-950 via-zinc-900 to-zinc-950 border-2 border-emerald-800/60">
        <div className="text-center font-mono text-[10px] tracking-[0.4em] text-emerald-300 mb-2 [text-shadow:0_0_8px_#34d399]">★ CHAMBRES HANTÉES ★</div>
        <div className="relative w-[270px] sm:w-[320px] aspect-[2/3] bg-[#0b0d0c] border-4 border-black rounded-md overflow-hidden select-none">
          {/* score bar */}
          <div className="flex items-center justify-between px-3 pt-2 font-mono text-[12px]">
            <span className="text-emerald-200 font-bold tabular-nums">{g.score}</span>
            <span className="text-amber-300">{g.combo >= 5 ? `x${mult(g.combo)}` : ''}</span>
            <span className="tracking-widest">{'❤️'.repeat(Math.max(0, g.lives))}{'🖤'.repeat(Math.max(0, 3 - g.lives))}</span>
          </div>
          {/* the 9 doors */}
          <div className="grid grid-cols-3 gap-2 p-3 pt-2">
            {g.doors.map((d, i) => {
              const open = !!d.who;
              const pop = g.pops.find((p) => p.door === i);
              return (
                <button
                  key={i}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    hitDoor(i);
                  }}
                  className="relative aspect-[3/4] rounded-sm overflow-hidden border-2 border-[#3a2e22] bg-[#050505] touch-none"
                >
                  {/* the room behind */}
                  <div className="absolute inset-0 flex items-end justify-center pb-1">
                    <span
                      className="transition-transform duration-150 ease-out"
                      style={{
                        fontSize: 34,
                        transform: open ? `translateY(0) scale(${d.hit ? 0.6 : 1})` : 'translateY(60%) scale(0.4)',
                        opacity: open ? (d.hit === 1 ? 0.35 : 1) : 0,
                        filter: d.who === 'golden' ? 'drop-shadow(0 0 10px #fbbf24)' : d.hit === 2 ? 'grayscale(1)' : undefined,
                      }}
                    >
                      {d.emoji}
                    </span>
                  </div>
                  {/* the door itself, swinging open */}
                  <div
                    className="absolute inset-0 origin-left transition-transform duration-150"
                    style={{
                      transform: open ? 'perspective(300px) rotateY(-78deg)' : 'none',
                      background: 'linear-gradient(180deg,#6a5a48,#4a3e32)',
                      boxShadow: 'inset 0 0 0 3px #2a2018',
                    }}
                  >
                    <div className="absolute left-1/2 -translate-x-1/2 top-2 px-1 bg-[#d8d0b8] text-[8px] font-mono text-zinc-800">{`${100 + i + 1}`}</div>
                    <div className="absolute left-2 right-2 top-[30%] h-[22%] bg-[#1a2a2a] border border-[#2a2018]" />
                    <div className="absolute right-1.5 top-1/2 w-1.5 h-1.5 rounded-full bg-[#c8a040]" />
                  </div>
                  {pop && (
                    <div className={`absolute inset-x-0 top-1 text-center font-mono font-bold text-sm ${pop.good ? 'text-amber-300' : 'text-red-500'}`} style={{ transform: `translateY(${-(g.t - pop.at) * 30}px)` }}>
                      {pop.text}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {g.flash > 0 && <div className="pointer-events-none absolute inset-0 bg-red-700" style={{ opacity: g.flash * 0.35 }} />}
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.22)_0px,rgba(0,0,0,0.22)_1px,transparent_1px,transparent_3px)]" />
          {phase !== 'play' && (
            <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center text-center px-4 font-mono">
              {phase === 'title' ? (
                <>
                  <div className="text-xl text-emerald-300 tracking-widest [text-shadow:0_0_10px_#34d399]">CHAMBRES HANTÉES</div>
                  <div className="mt-3 text-[11px] text-zinc-300 leading-relaxed">
                    Tape les créatures 👹
                    <br />
                    avant qu'elles s'échappent.
                  </div>
                  <div className="mt-3 text-[10px] text-zinc-400 leading-relaxed">
                    ⚠️ Pas les enfants ni les infirmières !
                    <br />
                    👺 doré = bonus et une vie
                    <br />
                    Clavier : pavé numérique 1-9
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xl text-red-400 tracking-widest [text-shadow:0_0_10px_#f87171]">FIN DE LA GARDE</div>
                  <div className="mt-2 text-3xl text-zinc-100">{res?.score ?? 0}</div>
                  <div className="text-[10px] text-zinc-500">{`Meilleur combo : ${g.best}`}</div>
                  {res?.r ? (
                    <div className="mt-2 text-[11px] text-zinc-300">
                      {res.r.record && <div className="text-amber-300">★ Nouveau record ! ★</div>}
                      {res.r.gain > 0 ? <div className="text-amber-300">{`+${res.r.gain} pièces`}</div> : <div className="text-zinc-500">{res.r.today >= res.r.cap ? 'Plafond de pièces du jour atteint' : 'Pas de pièces cette fois'}</div>}
                    </div>
                  ) : res?.err ? (
                    <div className="mt-2 text-[11px] text-red-400">{res.err}</div>
                  ) : null}
                </>
              )}
              <button onClick={start} className="mt-5 px-5 py-2 border-2 border-emerald-500 text-emerald-200 text-xs tracking-[0.3em] uppercase hover:bg-emerald-950/60 animate-pulse">
                {phase === 'title' ? 'Insérer une pièce' : 'Rejouer'}
              </button>
              <div className="mt-2 text-[9px] text-zinc-500">[Espace] pour jouer</div>
            </div>
          )}
        </div>
      </div>
      <div className="flex-1 w-full min-w-0 font-mono">
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="border border-zinc-800 bg-black/40 p-2">
            <div className="text-[9px] uppercase tracking-widest text-zinc-500">Ton record</div>
            <div className="text-lg text-zinc-100">{best}</div>
          </div>
          <div className="border border-zinc-800 bg-black/40 p-2">
            <div className="text-[9px] uppercase tracking-widest text-zinc-500">Pièces du jour</div>
            <div className="text-lg text-amber-300">
              {Math.min(today.n, today.cap)}/{today.cap}
            </div>
          </div>
        </div>
        <div className="text-[10px] text-zinc-500 mb-3 leading-relaxed">{`1 pièce tous les 25 points, jusqu'à ${today.cap} pièces par jour (avec Couloir 0).`}</div>
        <div className="text-[10px] uppercase tracking-[0.3em] text-emerald-300 flex items-center gap-2 mb-2">
          <Trophy className="w-3.5 h-3.5" /> Meilleurs scores
        </div>
        <ol className="space-y-1">
          {board.length === 0 && <li className="text-[11px] text-zinc-600">Personne n'a encore joué. Sois le premier !</li>}
          {board.map((b, i) => (
            <li key={b.username} className={`flex items-center justify-between text-[12px] px-2 py-1 border ${b.username.toLowerCase() === username.toLowerCase() ? 'border-emerald-700 bg-emerald-950/30' : 'border-zinc-900 bg-black/30'}`}>
              <span className="text-zinc-300 truncate">
                <span className="text-zinc-500 mr-2">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}</span>
                {b.username}
              </span>
              <span className="text-zinc-100 tabular-nums">{b.best}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
