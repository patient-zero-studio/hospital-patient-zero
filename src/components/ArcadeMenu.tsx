import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Gamepad2, Trophy, X } from 'lucide-react';
import { sound } from '../audio/SoundSystem';
import { ChambresGame } from './ChambresGame';

/**
 * 🕹️ The Arcade update: « COULOIR 0 », a little retro game on an old arcade
 * cabinet found in the staff room. Run down an endless hospital corridor with
 * Patient Zero at your heels: change lanes, slide under the curtains, pick up
 * pills (points) and batteries (your lamp). Every crash lets him catch up.
 */

export interface ArcadeBoardEntry {
  username: string;
  best: number;
}
export interface ArcadeResult {
  gain: number;
  best: number;
  record: boolean;
  today: number;
  cap: number;
  board: ArcadeBoardEntry[];
}

interface Props {
  username: string;
  loadBoard: () => Promise<{ board: ArcadeBoardEntry[]; best: number; today: number; cap: number }>;
  submit: (score: number, time: number) => Promise<ArcadeResult>;
  /** 🚪 Arcade 2: the second game on the cabinet (when its update is on) */
  chambres?: { loadBoard: Props['loadBoard']; submit: Props['submit'] };
  onClose: () => void;
}

const W = 360;
const H = 540;
const HORIZON = 150;
const BOTTOM = H - 40;
const FOCAL = 4;
const FAR = 34;
const LANE = 92;

type Kind = 'gurney' | 'chair' | 'curtain' | 'pill' | 'battery';
interface Thing {
  kind: Kind;
  lane: number;
  d: number;
  hit?: boolean;
}

interface Game {
  t: number;
  dist: number;
  speed: number;
  lane: number;
  laneX: number;
  slide: number;
  pills: number;
  battery: number;
  /** how close he is: 0 = far, 1 = caught */
  zero: number;
  stun: number;
  things: Thing[];
  spawn: number;
  doors: number;
  over: boolean;
  shake: number;
  flash: number;
}

const newGame = (): Game => ({ t: 0, dist: 0, speed: 9, lane: 1, laneX: 1, slide: 0, pills: 0, battery: 100, zero: 0.25, stun: 0, things: [], spawn: 1.2, doors: 0, over: false, shake: 0, flash: 0 });
const score = (g: Game) => Math.floor(g.dist) + g.pills * 10;

/** depth → screen */
const proj = (d: number) => FOCAL / (Math.max(0, d) + FOCAL);
const yAt = (d: number) => HORIZON + (BOTTOM - HORIZON) * proj(d);
const xAt = (lane: number, d: number) => W / 2 + (lane - 1) * LANE * proj(d);

export const ArcadeMenu: React.FC<Props> = ({ username, loadBoard, submit, chambres, onClose }) => {
  const [tab, setTab] = useState<'couloir' | 'chambres'>('couloir');
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [phase, setPhase] = useState<'title' | 'play' | 'over'>('title');
  const [last, setLast] = useState<{ score: number; res: ArcadeResult | null; err?: string } | null>(null);
  const [board, setBoard] = useState<ArcadeBoardEntry[]>([]);
  const [best, setBest] = useState(0);
  const [today, setToday] = useState<{ n: number; cap: number }>({ n: 0, cap: 150 });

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
    setLast(null);
    setPhase('play');
    sound.playFlashlightToggle(true);
  }, []);

  const end = useCallback(
    (g: Game) => {
      const s = score(g);
      setPhase('over');
      setLast({ score: s, res: null });
      sound.playJumpscareStinger();
      submit(s, g.t)
        .then((res) => {
          setLast({ score: s, res });
          setBoard(res.board);
          setBest(res.best);
          setToday({ n: res.today, cap: res.cap });
        })
        .catch((e) => setLast({ score: s, res: null, err: e instanceof Error ? e.message : 'Erreur' }));
    },
    [submit]
  );

  // ---- controls
  const move = useCallback((dir: -1 | 1) => {
    const g = game.current;
    if (!g || g.over) return;
    g.lane = Math.max(0, Math.min(2, g.lane + dir));
  }, []);
  const slide = useCallback(() => {
    const g = game.current;
    if (!g || g.over) return;
    if (g.slide <= 0) g.slide = 0.75;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') return onClose();
      if (tab !== 'couloir') return;
      if (phase !== 'play') {
        if (k === ' ' || k === 'enter') {
          e.preventDefault();
          start();
        }
        return;
      }
      if (k === 'arrowleft' || k === 'q' || k === 'a') move(-1);
      else if (k === 'arrowright' || k === 'd') move(1);
      else if (k === 'arrowdown' || k === 's' || k === ' ') slide();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, move, slide, start, onClose, tab]);

  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s || phase !== 'play') return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dy) > 30 && dy > Math.abs(dx)) slide();
    else if (Math.abs(dx) > 20) move(dx < 0 ? -1 : 1);
    else {
      // a tap: left or right half
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      move(t.clientX - r.left < r.width / 2 ? -1 : 1);
    }
  };

  // ---- game loop
  useEffect(() => {
    if (phase !== 'play') return;
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const g = game.current;
      const c = canvas.current;
      if (!g || !c) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      step(g, dt);
      draw(c.getContext('2d')!, g);
      if (g.over) end(g);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, end]);

  // draw the title / game-over backdrop once
  useEffect(() => {
    if (phase === 'play' || !canvas.current) return;
    draw(canvas.current.getContext('2d')!, game.current ?? { ...newGame(), dist: 0 });
  }, [phase, tab]);

  const cap = today.cap;
  return (
    <div className="fixed inset-0 z-[78] bg-black/90 flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div
        className="relative w-full max-w-3xl max-h-[96vh] overflow-y-auto bg-zinc-950 border border-fuchsia-900/70 p-4 sm:p-5 shadow-[0_0_80px_rgba(217,70,239,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-200" aria-label="Fermer">
          <X className="w-5 h-5" />
        </button>
        <h2 className="font-mono uppercase tracking-[0.25em] text-sm text-zinc-100 flex items-center gap-2 mb-3">
          <Gamepad2 className="w-4 h-4 text-fuchsia-400" /> {tab === 'couloir' ? 'Arcade — Couloir 0' : 'Arcade — Chambres hantées'}
        </h2>
        {chambres && (
          <div className="flex gap-1 mb-3">
            {(['couloir', 'chambres'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  if (phase === 'play') return;
                  setTab(t);
                }}
                className={`flex-1 py-2 font-mono text-[11px] uppercase tracking-widest border ${tab === t ? (t === 'couloir' ? 'border-fuchsia-600 bg-fuchsia-950/30 text-zinc-100' : 'border-emerald-600 bg-emerald-950/30 text-zinc-100') : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
              >
                {t === 'couloir' ? '🏃 Couloir 0' : '🚪 Chambres hantées'}
              </button>
            ))}
          </div>
        )}
        {tab === 'chambres' && chambres ? (
          <ChambresGame username={username} loadBoard={chambres.loadBoard} submit={chambres.submit} />
        ) : (
        <div className="flex flex-col md:flex-row gap-4 items-center md:items-start">
          {/* the cabinet */}
          <div className="relative shrink-0 p-3 rounded-t-[28px] bg-gradient-to-b from-fuchsia-950 via-zinc-900 to-zinc-950 border-2 border-fuchsia-800/60">
            <div className="text-center font-mono text-[10px] tracking-[0.4em] text-fuchsia-300 mb-2 [text-shadow:0_0_8px_#e879f9]">★ COULOIR 0 ★</div>
            <div className="relative" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <canvas ref={canvas} width={W} height={H} className="block w-[270px] sm:w-[320px] h-auto border-4 border-black rounded-md [image-rendering:pixelated] touch-none" />
              {/* CRT scanlines */}
              <div className="pointer-events-none absolute inset-1 rounded bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.25)_0px,rgba(0,0,0,0.25)_1px,transparent_1px,transparent_3px)]" />
              {phase !== 'play' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 font-mono">
                  {phase === 'title' ? (
                    <>
                      <div className="text-2xl text-fuchsia-300 tracking-widest [text-shadow:0_0_10px_#e879f9]">COULOIR 0</div>
                      <div className="mt-3 text-[11px] text-zinc-300 leading-relaxed">
                        Il est derrière toi.
                        <br />
                        Ne t'arrête pas.
                      </div>
                      <div className="mt-4 text-[10px] text-zinc-400 leading-relaxed">
                        ← → changer de couloir
                        <br />↓ glisser sous les rideaux
                        <br />
                        💊 +10 · 🔋 lampe
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xl text-red-400 tracking-widest [text-shadow:0_0_10px_#f87171]">IL T'A EU</div>
                      <div className="mt-2 text-3xl text-zinc-100">{last?.score ?? 0}</div>
                      {last?.res ? (
                        <div className="mt-2 text-[11px] text-zinc-300 leading-relaxed">
                          {last.res.record && <div className="text-amber-300">★ Nouveau record ! ★</div>}
                          {last.res.gain > 0 ? <div className="text-amber-300">{`+${last.res.gain} pièces`}</div> : <div className="text-zinc-500">{last.res.today >= last.res.cap ? 'Plafond de pièces du jour atteint' : 'Pas de pièces cette fois'}</div>}
                        </div>
                      ) : last?.err ? (
                        <div className="mt-2 text-[11px] text-red-400">{last.err}</div>
                      ) : (
                        <div className="mt-2 text-[11px] text-zinc-500">…</div>
                      )}
                    </>
                  )}
                  <button onClick={start} className="mt-5 px-5 py-2 border-2 border-fuchsia-500 text-fuchsia-200 text-xs tracking-[0.3em] uppercase hover:bg-fuchsia-950/60 animate-pulse">
                    {phase === 'title' ? 'Insérer une pièce' : 'Rejouer'}
                  </button>
                  <div className="mt-2 text-[9px] text-zinc-500">[Espace] pour jouer</div>
                </div>
              )}
            </div>
            {/* touch buttons */}
            <div className="mt-2 grid grid-cols-3 gap-2 md:hidden">
              <button onClick={() => move(-1)} className="py-3 bg-zinc-900 border border-fuchsia-900 text-fuchsia-200 font-mono">←</button>
              <button onClick={slide} className="py-3 bg-zinc-900 border border-fuchsia-900 text-fuchsia-200 font-mono">↓</button>
              <button onClick={() => move(1)} className="py-3 bg-zinc-900 border border-fuchsia-900 text-fuchsia-200 font-mono">→</button>
            </div>
          </div>
          {/* scores */}
          <div className="flex-1 w-full min-w-0 font-mono">
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="border border-zinc-800 bg-black/40 p-2">
                <div className="text-[9px] uppercase tracking-widest text-zinc-500">Ton record</div>
                <div className="text-lg text-zinc-100">{best}</div>
              </div>
              <div className="border border-zinc-800 bg-black/40 p-2">
                <div className="text-[9px] uppercase tracking-widest text-zinc-500">Pièces du jour</div>
                <div className="text-lg text-amber-300">
                  {Math.min(today.n, cap)}/{cap}
                </div>
              </div>
            </div>
            <div className="text-[10px] text-zinc-500 mb-3 leading-relaxed">{`1 pièce tous les 25 points, jusqu'à ${cap} pièces par jour.`}</div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-fuchsia-300 flex items-center gap-2 mb-2">
              <Trophy className="w-3.5 h-3.5" /> Meilleurs scores
            </div>
            <ol className="space-y-1">
              {board.length === 0 && <li className="text-[11px] text-zinc-600">Personne n'a encore joué. Sois le premier !</li>}
              {board.map((b, i) => (
                <li key={b.username} className={`flex items-center justify-between text-[12px] px-2 py-1 border ${b.username.toLowerCase() === username.toLowerCase() ? 'border-fuchsia-700 bg-fuchsia-950/30' : 'border-zinc-900 bg-black/30'}`}>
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
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// The game itself
// ---------------------------------------------------------------------------
function step(g: Game, dt: number) {
  g.t += dt;
  // faster and faster (stunned: slowed down)
  const target = Math.min(26, 9 + g.t * 0.22);
  g.speed += (target * (g.stun > 0 ? 0.45 : 1) - g.speed) * Math.min(1, dt * 2.5);
  const run = g.speed * dt;
  g.dist += run;
  g.doors = (g.doors + run) % 6;
  g.stun = Math.max(0, g.stun - dt);
  g.slide = Math.max(0, g.slide - dt);
  g.laneX += (g.lane - g.laneX) * Math.min(1, dt * 14);
  g.shake = Math.max(0, g.shake - dt * 2);
  g.flash = Math.max(0, g.flash - dt * 2);
  // the lamp runs down
  g.battery = Math.max(0, g.battery - dt * 2.6);
  // he gets closer when you're slow, falls back when you run well
  g.zero = Math.max(0.05, Math.min(1, g.zero + (g.stun > 0 ? 0.05 : -0.012) * dt * 10));
  if (g.zero >= 1) g.over = true;
  if (g.zero > 0.7 && Math.random() < dt * 0.6) sound.playMonsterFootstep(2, 0, true);

  // spawn
  g.spawn -= dt;
  if (g.spawn <= 0) {
    g.spawn = Math.max(0.42, 1.15 - g.t * 0.008) * (0.8 + Math.random() * 0.4);
    const free = [0, 1, 2];
    const n = g.t > 25 && Math.random() < 0.45 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const lane = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      const r = Math.random();
      const kind: Kind = r < 0.3 ? 'gurney' : r < 0.52 ? 'chair' : r < 0.7 ? 'curtain' : 'pill';
      // a curtain hangs across the whole corridor
      if (kind === 'curtain') {
        for (const l of [0, 1, 2]) g.things.push({ kind, lane: l, d: FAR });
        break;
      }
      g.things.push({ kind, lane, d: FAR });
    }
    // a pill trail or a battery in a free lane
    if (free.length && Math.random() < 0.55) {
      const lane = free[Math.floor(Math.random() * free.length)];
      const kind: Kind = g.battery < 60 && Math.random() < 0.35 ? 'battery' : 'pill';
      for (let k = 0; k < (kind === 'pill' ? 3 : 1); k++) g.things.push({ kind, lane, d: FAR + 2.5 + k * 2 });
    }
  }

  for (const th of g.things) {
    th.d -= run;
    if (th.hit || th.d > 0.9 || th.d < -0.6) continue;
    if (th.lane !== Math.round(g.laneX)) continue;
    if (th.kind === 'pill') {
      th.hit = true;
      g.pills++;
      sound.playItemPickup();
    } else if (th.kind === 'battery') {
      th.hit = true;
      g.battery = Math.min(100, g.battery + 45);
      sound.playFlashlightToggle(true);
    } else if (th.kind === 'curtain' && g.slide > 0) {
      // slid under
    } else {
      // crash! He catches up
      for (const o of g.things) if (o.kind === th.kind && Math.abs(o.d - th.d) < 0.1) o.hit = true;
      th.hit = true;
      if (g.stun > 0) {
        g.over = true;
      } else {
        g.stun = 1.6;
        g.zero = Math.min(1, g.zero + 0.32);
        g.shake = 1;
        g.flash = 1;
        sound.playDoorSlam();
        if (g.zero > 0.6) sound.playMonsterChaseRoar();
      }
    }
  }
  g.things = g.things.filter((t) => t.d > -2 && !(t.hit && t.kind !== 'gurney' && t.kind !== 'chair' && t.kind !== 'curtain'));
}

function draw(c: CanvasRenderingContext2D, g: Game) {
  c.save();
  if (g.shake > 0) c.translate((Math.random() - 0.5) * 10 * g.shake, (Math.random() - 0.5) * 10 * g.shake);
  // background: dark corridor
  c.fillStyle = '#07060a';
  c.fillRect(-10, -10, W + 20, H + 20);
  const wallL = (d: number) => xAt(-0.5, d) - LANE * 0.55 * proj(d);
  const wallR = (d: number) => xAt(2.5, d) + LANE * 0.55 * proj(d);
  const ceil = (d: number) => HORIZON - (BOTTOM - HORIZON) * proj(d) * 0.95;
  // floor
  c.fillStyle = '#1a1a1e';
  c.beginPath();
  c.moveTo(wallL(FAR), yAt(FAR));
  c.lineTo(wallR(FAR), yAt(FAR));
  c.lineTo(wallR(0), yAt(0));
  c.lineTo(wallL(0), yAt(0));
  c.fill();
  // walls
  c.fillStyle = '#2a3430';
  for (const side of [-1, 1]) {
    const wx = side < 0 ? wallL : wallR;
    c.beginPath();
    c.moveTo(wx(FAR), yAt(FAR));
    c.lineTo(wx(FAR), ceil(FAR));
    c.lineTo(wx(0), ceil(0));
    c.lineTo(wx(0), yAt(0));
    c.fill();
  }
  // floor tiles and doors scrolling by
  c.strokeStyle = '#303036';
  c.lineWidth = 1;
  for (let d = 6 - g.doors; d < FAR; d += 2) {
    c.beginPath();
    c.moveTo(wallL(d), yAt(d));
    c.lineTo(wallR(d), yAt(d));
    c.stroke();
  }
  for (let d = 6 - g.doors; d < FAR; d += 6) {
    for (const side of [-1, 1]) {
      const wx = side < 0 ? wallL : wallR;
      const x0 = wx(d);
      const x1 = wx(d + 1.6);
      c.fillStyle = '#4a3a2a';
      c.beginPath();
      c.moveTo(x0, yAt(d));
      c.lineTo(x0, yAt(d) - (yAt(d) - ceil(d)) * 0.72);
      c.lineTo(x1, yAt(d + 1.6) - (yAt(d + 1.6) - ceil(d + 1.6)) * 0.72);
      c.lineTo(x1, yAt(d + 1.6));
      c.fill();
    }
  }
  // lane lines
  c.strokeStyle = 'rgba(180,170,120,0.18)';
  c.setLineDash([6, 10]);
  for (const l of [0.5, 1.5]) {
    c.beginPath();
    c.moveTo(xAt(l, FAR), yAt(FAR));
    c.lineTo(xAt(l, 0), yAt(0));
    c.stroke();
  }
  c.setLineDash([]);

  // things, far to near
  const sorted = g.things.filter((t) => t.d > -1 && !(t.hit && (t.kind === 'pill' || t.kind === 'battery'))).sort((a, b) => b.d - a.d);
  for (const th of sorted) {
    const p = proj(th.d);
    const x = xAt(th.lane, th.d);
    const y = yAt(th.d);
    const s = LANE * p;
    c.globalAlpha = th.d > visibleDist(g) ? Math.max(0, 1 - (th.d - visibleDist(g)) / 4) : 1;
    if (th.kind === 'gurney') {
      c.fillStyle = '#8a9298';
      c.fillRect(x - s * 0.42, y - s * 0.5, s * 0.84, s * 0.12);
      c.fillStyle = '#d8d8d0';
      c.fillRect(x - s * 0.4, y - s * 0.62, s * 0.8, s * 0.13);
      c.fillStyle = '#50585e';
      for (const lx of [-0.36, 0.36]) c.fillRect(x + lx * s - 1, y - s * 0.38, Math.max(2, s * 0.04), s * 0.38);
      if (th.hit) {
        c.fillStyle = 'rgba(200,30,30,0.5)';
        c.fillRect(x - s * 0.4, y - s * 0.62, s * 0.8, s * 0.13);
      }
    } else if (th.kind === 'chair') {
      c.strokeStyle = '#a0a8ae';
      c.lineWidth = Math.max(1, s * 0.04);
      c.beginPath();
      c.arc(x, y - s * 0.2, s * 0.2, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#3a4a6a';
      c.fillRect(x - s * 0.22, y - s * 0.55, s * 0.44, s * 0.3);
      c.fillRect(x - s * 0.22, y - s * 0.85, s * 0.08, s * 0.35);
    } else if (th.kind === 'curtain') {
      const top = ceil(th.d);
      c.fillStyle = '#6a8a7e';
      c.fillRect(x - s * 0.5, top, s, (y - top) * 0.55);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 5; i++) c.fillRect(x - s * 0.5 + (i * s) / 5, top, s * 0.06, (y - top) * 0.55);
    } else if (th.kind === 'pill') {
      c.fillStyle = '#ff5ad0';
      c.beginPath();
      c.ellipse(x - s * 0.06, y - s * 0.25, s * 0.08, s * 0.06, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(x + s * 0.06, y - s * 0.25, s * 0.08, s * 0.06, 0, 0, Math.PI * 2);
      c.fill();
    } else if (th.kind === 'battery') {
      c.fillStyle = '#ffd23a';
      c.fillRect(x - s * 0.09, y - s * 0.42, s * 0.18, s * 0.3);
      c.fillStyle = '#20200a';
      c.fillRect(x - s * 0.04, y - s * 0.46, s * 0.08, s * 0.05);
    }
  }
  c.globalAlpha = 1;

  // darkness: the lamp's cone shrinks with the battery
  const px = xAt(g.laneX, 0.4);
  const reach = 60 + (g.battery / 100) * 260;
  const dark = c.createRadialGradient(px, BOTTOM - 120, 10, px, BOTTOM - 120, reach);
  dark.addColorStop(0, 'rgba(0,0,0,0)');
  dark.addColorStop(0.6, 'rgba(0,0,0,0.35)');
  dark.addColorStop(1, 'rgba(0,0,0,0.96)');
  c.fillStyle = dark;
  c.fillRect(0, 0, W, H);

  // the runner (seen from behind)
  const py = BOTTOM - 6;
  const sl = g.slide > 0;
  c.fillStyle = '#c8c0b0';
  if (sl) {
    c.fillRect(px - 20, py - 18, 40, 16);
    c.fillStyle = '#e8d0b8';
    c.beginPath();
    c.arc(px, py - 24, 9, 0, Math.PI * 2);
    c.fill();
  } else {
    const bob = Math.sin(g.t * 18) * 3;
    c.fillRect(px - 11, py - 52 + bob, 22, 30);
    c.fillStyle = '#4a4a52';
    c.fillRect(px - 10, py - 22, 8, 20 + bob);
    c.fillRect(px + 2, py - 22, 8, 20 - bob);
    c.fillStyle = '#e8d0b8';
    c.beginPath();
    c.arc(px, py - 60 + bob, 9, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3a2a1a';
    c.beginPath();
    c.arc(px, py - 63 + bob, 9, Math.PI, 0);
    c.fill();
  }

  // he's behind you: red edges and his hands reaching in
  const z = g.zero;
  if (z > 0.35) {
    const red = c.createLinearGradient(0, H, 0, H - 200);
    red.addColorStop(0, `rgba(160,0,0,${(z - 0.35) * 1.2})`);
    red.addColorStop(1, 'rgba(160,0,0,0)');
    c.fillStyle = red;
    c.fillRect(0, 0, W, H);
  }
  if (z > 0.55) {
    const reachH = (z - 0.55) * 260;
    c.fillStyle = '#1a1210';
    for (const side of [-1, 1]) {
      const hx = W / 2 + side * (120 - (z - 0.55) * 120);
      c.beginPath();
      c.moveTo(hx - 16, H);
      c.lineTo(hx - 10, H - reachH);
      for (let f = 0; f < 4; f++) c.lineTo(hx - 8 + f * 6, H - reachH - 18 - (f % 2) * 8);
      c.lineTo(hx + 14, H - reachH);
      c.lineTo(hx + 18, H);
      c.fill();
    }
  }
  if (g.flash > 0) {
    c.fillStyle = `rgba(255,255,255,${g.flash * 0.35})`;
    c.fillRect(0, 0, W, H);
  }
  c.restore();

  // HUD
  c.font = 'bold 14px monospace';
  c.fillStyle = '#f5d0fe';
  c.textAlign = 'left';
  c.fillText(`${score(g)}`, 10, 22);
  c.font = '10px monospace';
  c.fillStyle = '#a1a1aa';
  c.fillText(`${Math.floor(g.dist)} m · 💊 ${g.pills}`, 10, 36);
  // battery
  c.strokeStyle = '#71717a';
  c.strokeRect(W - 70, 12, 56, 12);
  c.fillStyle = g.battery > 30 ? '#facc15' : '#ef4444';
  c.fillRect(W - 68, 14, (52 * g.battery) / 100, 8);
  c.fillRect(W - 14, 15, 3, 6);
  // how close he is
  c.fillStyle = '#3f0d0d';
  c.fillRect(10, H - 14, W - 20, 6);
  c.fillStyle = '#ef4444';
  c.fillRect(10, H - 14, (W - 20) * g.zero, 6);
  c.font = '9px monospace';
  c.fillStyle = '#fca5a5';
  c.fillText('LE PATIENT ZÉRO', 10, H - 18);
}

const visibleDist = (g: Game) => 8 + (g.battery / 100) * 22;
