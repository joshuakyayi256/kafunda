"use client";

/**
 * Celebration: confetti burst plus a "Congratulations!" card, shown once when
 * an order is placed or a payment is confirmed. The card closes on its own
 * after a few seconds, or on tap. With prefers-reduced-motion the card
 * still shows, without confetti.
 */

import { useEffect, useRef, useState } from "react";

const COLORS = ["#228f22", "#e0383e", "#f5c518", "#ffffff", "#1f9a3a", "#c9a227"];
const DURATION_MS = 4200;

type Piece = {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number; rot: number; vr: number; color: string;
};

export default function Celebration({ title = "Congratulations!", message }: { title?: string; message?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const close = setTimeout(() => setOpen(false), DURATION_MS);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => clearTimeout(close);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return () => clearTimeout(close);

    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pieces: Piece[] = [];
    const burst = (x: number, dir: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const angle = (-Math.PI / 2) + dir * (0.25 + Math.random() * 0.6);
        const speed = 9 + Math.random() * 9;
        pieces.push({
          x, y: h,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
          color: COLORS[(Math.random() * COLORS.length) | 0],
        });
      }
    };
    burst(0, 1, 90);
    burst(w, -1, 90);
    const second = setTimeout(() => { burst(w * 0.25, 0.3, 50); burst(w * 0.75, -0.3, 50); }, 450);

    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const fade = Math.max(0, Math.min(1, (DURATION_MS + 800 - (t - start)) / 1000));
      ctx.globalAlpha = fade;
      for (const p of pieces) {
        p.vy += 0.28;           // gravity
        p.vx *= 0.985;          // air
        p.vy = Math.min(p.vy, 5);
        p.x += p.vx + Math.sin((t + p.rot * 500) / 300) * 0.6;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2)));
        ctx.restore();
      }
      if (fade > 0) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(tick);
    return () => { clearTimeout(close); clearTimeout(second); cancelAnimationFrame(raf); };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />
      {open && (
        <div
          className="k-pop-overlay fixed inset-0 z-[59] flex items-center justify-center bg-black/30 px-6"
          onClick={() => setOpen(false)}
          role="status"
        >
          <div className="k-pop-panel congrats-card w-full max-w-xs rounded-3xl bg-white px-6 py-7 text-center shadow-2xl">
            <div className="congrats-emoji text-5xl" aria-hidden>🎉</div>
            <p className="mt-3 text-2xl font-black tracking-tight text-kafunda-green">{title}</p>
            {message && <p className="mt-2 text-sm font-medium leading-relaxed text-zinc-500">{message}</p>}
            <p className="mt-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Tap to continue</p>
          </div>
        </div>
      )}
    </>
  );
}
