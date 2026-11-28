import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, X, Crosshair, Maximize } from 'lucide-react';
import type { ReplayData, ReplayEvent } from '../game/Engine';

/**
 * 📼 « Revoir la partie »: the game seen from above. Your path (blue), the
 * creatures (red, brighter when they chase you) and the hot moments: when one
 * almost got you, the chases, where you hid, how it ended.
 */
interface Props {
  data: ReplayData;
  onClose: () => void;
}

const EV: Record<ReplayEvent['kind'], { emoji: string; label: string; color: string }> = {
  close: { emoji: '😱', label: 'Il t\'a frôlé !', color: '#ef4444' },
  chase: { emoji: '🏃', label: 'Poursuite', color: '#f97316' },
  hide: { emoji: '🗄️', label: 'Caché', color: '#22c55e' },
  death: { emoji: '💀', label: 'Attrapé', color: '#dc2626' },
  escape: { emoji: '🚪', label: 'Sortie !', color: '#facc15' },
};
const SPEEDS = [1, 2, 4, 8];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const ReplayViewer: React.FC<Props> = ({ data, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(4);
  const [follow, setFollow] = useState(true);
  const tRef = useRef(0);
  tRef.current = t;
  const { frames, events, duration } = data;
  const end = Math.max(duration, frames[frames.length - 1]?.t ?? 0);

  // hot moments first: close calls, then the rest in order
  const moments = useMemo(() => events.filter((e) => e.kind !== 'hide' || events.length < 25), [events]);

  // the whole path's bounds (to show everything at once)
  const bounds = useMemo(() => {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const f of frames) {
      minX = Math.min(minX, f.x);
      maxX = Math.max(maxX, f.x);
      minZ = Math.min(minZ, f.z);
      maxZ = Math.max(maxZ, f.z);
    }
    return { minX: minX - 8, minZ: minZ - 8, maxX: maxX + 8, maxZ: maxZ + 8 };
  }, [frames]);

  // playback
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const nt = Math.min(end, tRef.current + dt * speed);
      setT(nt);
      if (nt >= end) setPlaying(false);
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, end]);

  // index of the frame at time t (frames are in order)
  const frameAt = (time: number) => {
    let lo = 0, hi = frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (frames[mid].t <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  // drawing
  useEffect(() => {
    const c = canvas.current;
    if (!c || !frames.length) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const i = frameAt(t);
    const a = frames[i];
    const b = frames[Math.min(frames.length - 1, i + 1)];
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    const me = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: a.y };
    // view: follow you, or the whole game
    let scale: number, cx: number, cz: number;
    if (follow) {
      scale = Math.min(W, H) / 38;
      cx = me.x;
      cz = me.z;
    } else {
      scale = Math.min(W / (bounds.maxX - bounds.minX), H / (bounds.maxZ - bounds.minZ));
      cx = (bounds.minX + bounds.maxX) / 2;
      cz = (bounds.minZ + bounds.maxZ) / 2;
    }
    const sx = (x: number) => W / 2 + (x - cx) * scale;
    const sy = (z: number) => H / 2 + (z - cz) * scale;
    g.fillStyle = '#0b0908';
    g.fillRect(0, 0, W, H);
    // walls of the floor you're on (feet + 0.3 m → + 1.8 m)
    const feet = me.y - 1.7;
    const wl = data.walls;
    for (let w = 0; w < wl.length; w += 6) {
      if (wl[w + 5] < feet + 0.3 || wl[w + 4] > feet + 1.8) continue;
      const x0 = sx(wl[w]);
      const z0 = sy(wl[w + 1]);
      const x1 = sx(wl[w + 2]);
      const z1 = sy(wl[w + 3]);
      if (x1 < 0 || z1 < 0 || x0 > W || z0 > H) continue;
      g.fillStyle = wl[w + 5] - wl[w + 4] >= 1.5 ? '#cbbba0' : '#5e4f40';
      g.fillRect(x0, z0, Math.max(1, x1 - x0), Math.max(1, z1 - z0));
    }
    // the whole path (faint), then what's been walked so far (bright)
    const path = (from: number, to: number, color: string, width: number) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.beginPath();
      let pen = false;
      for (let j = from; j <= to; j++) {
        const f = frames[j];
        const same = Math.abs(f.y - me.y) < 2;
        if (!same) {
          pen = false;
          continue;
        }
        if (!pen) g.moveTo(sx(f.x), sy(f.z));
        else g.lineTo(sx(f.x), sy(f.z));
        pen = true;
      }
      g.stroke();
    };
    path(0, frames.length - 1, 'rgba(56,189,248,0.15)', 2);
    path(0, i, 'rgba(56,189,248,0.85)', 3);
    // the creatures' trails over the last 6 seconds, and where they are now
    const from = frameAt(t - 6);
    for (let j = from; j <= i; j++) {
      const f = frames[j];
      const age = (t - f.t) / 6;
      for (let q = 0; q < f.m.length; q += 4) {
        if (Math.abs(f.m[q + 2] - feet) > 2.5) continue;
        g.fillStyle = f.m[q + 3] ? `rgba(239,68,68,${0.5 * (1 - age)})` : `rgba(161,98,98,${0.35 * (1 - age)})`;
        g.beginPath();
        g.arc(sx(f.m[q]), sy(f.m[q + 1]), 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }
    const fm = a.m;
    const fn = b.m.length === fm.length ? b.m : fm;
    for (let q = 0; q < fm.length; q += 4) {
      if (Math.abs(fm[q + 2] - feet) > 2.5) continue;
      const x = fm[q] + (fn[q] - fm[q]) * k;
      const z = fm[q + 1] + (fn[q + 1] - fm[q + 1]) * k;
      const chase = fm[q + 3] === 1;
      g.fillStyle = chase ? '#ef4444' : '#9f5050';
      g.shadowColor = '#ff0000';
      g.shadowBlur = chase ? 14 : 0;
      g.beginPath();
      g.arc(sx(x), sy(z), chase ? 7 : 5.5, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    }
    // the hot moments already reached
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '16px sans-serif';
    for (const e of events) {
      if (e.t > t || Math.abs(e.y - me.y) > 2 || e.kind === 'chase') continue;
      g.fillText(EV[e.kind].emoji, sx(e.x), sy(e.z) - 12);
    }
    // you
    g.fillStyle = a.h ? '#22c55e' : '#38bdf8';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(sx(me.x), sy(me.z), 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }, [t, follow, data, frames, events, bounds]);

  // the hot moment playing now (flash a banner)
  const live = [...events].reverse().find((e) => e.t <= t && t - e.t < 2.2 && e.kind !== 'hide');

  return (
    <div className="fixed inset-0 z-[70] bg-black/95 flex flex-col p-3 gap-2 text-zinc-200">
      <div className="flex items-center gap-2">
        <h2 className="font-game outl text-[20px] text-red-500 flex-1">📼 REVOIR LA PARTIE</h2>
        <button onClick={() => setFollow((f) => !f)} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 font-mono text-[11px] uppercase tracking-widest flex items-center gap-1.5">
          {follow ? <Maximize className="w-4 h-4" /> : <Crosshair className="w-4 h-4" />}
          {follow ? 'Vue entière' : 'Suivre'}
        </button>
        <button onClick={onClose} className="p-1.5 text-zinc-400 hover:text-white" aria-label="Fermer">
          <X className="w-6 h-6" />
        </button>
      </div>
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-2">
        <div className="relative flex-1 min-h-[220px] border border-zinc-800">
          <canvas ref={canvas} className="absolute inset-0 w-full h-full" />
          {live && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-4 py-1.5 font-game outl text-[18px]" style={{ background: '#000c', color: EV[live.kind].color, border: `2px solid ${EV[live.kind].color}` }}>
              {EV[live.kind].emoji} {EV[live.kind].label}
            </div>
          )}
          <div className="absolute bottom-2 left-2 flex gap-3 text-[10px] font-mono bg-black/70 px-2 py-1">
            <span className="text-sky-400">● Toi</span>
            <span className="text-green-500">● Caché</span>
            <span className="text-red-500">● Créature</span>
          </div>
        </div>
        <div className="md:w-64 max-h-40 md:max-h-none overflow-y-auto border border-zinc-800 p-2">
          <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-zinc-500 mb-1.5">Moments chauds</div>
          {moments.length === 0 && <div className="text-xs text-zinc-500 italic">Une partie bien tranquille…</div>}
          {moments.map((e, n) => (
            <button
              key={n}
              onClick={() => {
                setT(Math.max(0, e.t - 2));
                setPlaying(true);
              }}
              className={`w-full text-left px-2 py-1 text-xs flex items-center gap-2 hover:bg-zinc-800 ${Math.abs(e.t - t) < 2 ? 'bg-zinc-800' : ''}`}
            >
              <span className="font-mono text-zinc-500 w-9">{fmt(e.t)}</span>
              <span>{EV[e.kind].emoji}</span>
              <span style={{ color: EV[e.kind].color }}>{EV[e.kind].label}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => {
            if (t >= end) setT(0);
            setPlaying((p) => !p);
          }}
          className="p-2 bg-red-700 hover:bg-red-600 text-white"
          aria-label={playing ? 'Pause' : 'Lecture'}
        >
          {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
        </button>
        <input type="range" min={0} max={end} step={0.1} value={t} onChange={(e) => setT(Number(e.target.value))} className="flex-1 accent-red-600" />
        <span className="font-mono text-xs text-zinc-400 w-24 text-right">
          {fmt(t)} / {fmt(end)}
        </span>
        <div className="flex">
          {SPEEDS.map((s) => (
            <button key={s} onClick={() => setSpeed(s)} className={`px-2 py-1.5 font-mono text-[11px] ${speed === s ? 'bg-red-700 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'}`}>
              x{s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
