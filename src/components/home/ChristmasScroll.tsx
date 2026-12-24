"use client";

/**
 * ChristmasScroll: festive layer over the homepage while the Christmas offer runs.
 *  - A light snowfall is always drifting.
 *  - Scrolling shakes more snow loose, plus a few gifts, trees, stars and bells,
 *    and the flakes drift with the scroll direction.
 *  - Halfway down the page, Santa's sleigh flies across once.
 * One canvas, pointer-events none, so it never blocks a tap. Nothing renders
 * for prefers-reduced-motion, and the loop pauses while the tab is hidden.
 */

import { useEffect, useRef, useState } from "react";

type Bit = {
  x: number; y: number; vx: number; vy: number;
  r: number; rot: number; vr: number; a: number;
  emoji?: string;
};

const EMOJIS = ["🎁", "🎄", "⭐", "🔔", "🍾", "❄️"];
const BASE_FLAKES = 28;
const MAX_BITS = 140;

export default function ChristmasScroll() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sleigh, setSleigh] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const bits: Bit[] = [];
    const flake = (top = false): Bit => ({
      x: Math.random() * w,
      y: top ? -10 : Math.random() * h,
      vx: (Math.random() - 0.5) * 0.3,
      vy: 0.4 + Math.random() * 0.8,
      r: 1.2 + Math.random() * 2.2,
      rot: 0, vr: 0,
      a: 0.5 + Math.random() * 0.4,
    });
    for (let i = 0; i < BASE_FLAKES; i++) bits.push(flake());

    let lastY = window.scrollY;
    let wind = 0;
    let sleighShown = false;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      wind = Math.max(-3, Math.min(3, wind - dy * 0.02));
      // More scrolling → more snow, and now and then a festive emoji.
      const extra = Math.min(6, Math.floor(Math.abs(dy) / 25));
      for (let i = 0; i < extra && bits.length < MAX_BITS; i++) {
        const b = flake(true);
        b.y = -10 - Math.random() * 40;
        if (Math.random() < 0.12) {
          b.emoji = EMOJIS[(Math.random() * EMOJIS.length) | 0];
          b.r = 13 + Math.random() * 8;
          b.vy = 1 + Math.random() * 1.2;
          b.vr = (Math.random() - 0.5) * 0.06;
          b.a = 0.95;
        }
        bits.push(b);
      }
      const max = document.documentElement.scrollHeight - h;
      if (!sleighShown && max > 0 && y / max > 0.45) {
        sleighShown = true;
        setSleigh(true);
      }
    };

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      wind *= 0.95;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.x += b.vx + wind * (b.emoji ? 0.4 : 1);
        b.y += b.vy;
        b.rot += b.vr;
        if (b.y > h + 30) {
          // Base flakes recycle to the top; scroll extras fall away.
          if (!b.emoji && i < BASE_FLAKES) Object.assign(b, flake(true));
          else bits.splice(i, 1);
          continue;
        }
        if (b.x < -30) b.x = w + 20;
        else if (b.x > w + 30) b.x = -20;
        ctx.globalAlpha = b.a;
        if (b.emoji) {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.font = `${b.r}px serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(b.emoji, 0, 0);
          ctx.restore();
        } else {
          ctx.fillStyle = "#dbe9f4";
          ctx.shadowColor = "rgba(120,140,160,0.6)";
          ctx.shadowBlur = 2;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-30 h-full w-full"
      />
      {sleigh && (
        <div
          aria-hidden
          className="xmas-sleigh pointer-events-none fixed left-0 top-[22%] z-30 select-none whitespace-nowrap text-3xl md:text-4xl"
          onAnimationEnd={() => setSleigh(false)}
        >
          🦌🦌🛷🎅
        </div>
      )}
    </>
  );
}
