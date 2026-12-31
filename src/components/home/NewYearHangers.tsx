/**
 * "2027" hanging on strings from the bottom of the nav bar, gently swinging
 * (.ny-swing in globals.css), in the shop's red, green and black. Sits in the
 * empty top-right of NewYearHero at every size; very wide screens also get
 * stars and balls in the margins beside the banner. Decoration only: hidden
 * from screen readers, never catches a tap, scrolls away with the banner.
 */

const RED = "#c8362b";
const GREEN = "#228f22";
const BLACK = "#141414";
const GOLD = "#fcd34d";

/** String lengths are short on phones so the tags clear the "New Year" line. */
const DIGITS = [
  { digit: "2", color: RED, string: "h-3.5 sm:h-10 lg:h-14", dur: 3.4, delay: 0 },
  { digit: "0", color: BLACK, string: "h-7 sm:h-18 lg:h-26", dur: 4.1, delay: -1.2 },
  { digit: "2", color: GREEN, string: "h-4.5 sm:h-12 lg:h-16", dur: 3.7, delay: -2.3 },
  { digit: "7", color: RED, string: "h-8 sm:h-20 lg:h-30", dur: 4.4, delay: -0.7 },
];

const swing = (dur: number, delay: number) => ({ animationDuration: `${dur}s`, animationDelay: `${delay}s` });

type Ornament = { star?: boolean; left: string; len: number; size: number; color: string; dur: number; delay: number };

const LEFT: Ornament[] = [
  { star: true, left: "18%", len: 60, size: 34, color: RED, dur: 3.5, delay: -0.4 },
  { left: "46%", len: 150, size: 36, color: GREEN, dur: 4.3, delay: -1.8 },
  { star: true, left: "72%", len: 96, size: 30, color: BLACK, dur: 3.8, delay: -2.6 },
];
const RIGHT: Ornament[] = [
  { left: "14%", len: 110, size: 34, color: RED, dur: 4, delay: -1.1 },
  { star: true, left: "42%", len: 56, size: 32, color: GREEN, dur: 3.4, delay: -2.2 },
  { left: "70%", len: 160, size: 32, color: BLACK, dur: 4.5, delay: -0.6 },
];

function Margin({ items, side }: { items: Ornament[]; side: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute top-0 hidden h-60 min-[1500px]:block ${side}`}
      style={{ width: "calc((100vw - 80rem) / 2 - 16px)" }}
    >
      {items.map((o) => (
        <div key={o.left} className="ny-swing absolute top-0 flex flex-col items-center" style={{ left: o.left, ...swing(o.dur, o.delay) }}>
          <span className="w-px bg-zinc-400" style={{ height: o.len }} />
          <svg width={o.size} height={o.size} viewBox="0 0 40 40">
            {o.star ? (
              <path d="M20 2l5.3 11.2 12.2 1.6-8.9 8.4 2.2 12.2L20 29.5 9.2 35.4l2.2-12.2-8.9-8.4 12.2-1.6z" fill={o.color} />
            ) : (
              <>
                <rect x="16" y="0" width="8" height="6" rx="1.5" fill={GOLD} />
                <circle cx="20" cy="22" r="17" fill={o.color} />
                <path d="M4 19c6 4 26 4 32 0M4 26c6 4 26 4 32 0" stroke={GOLD} strokeWidth="1.8" fill="none" />
              </>
            )}
          </svg>
        </div>
      ))}
    </div>
  );
}

export default function NewYearHangers() {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute right-5 top-0 z-10 flex items-start gap-1.5 sm:right-10 sm:gap-2.5 lg:right-16 lg:gap-3.5">
        {DIGITS.map((d, i) => (
          <div key={i} className="ny-swing flex flex-col items-center" style={swing(d.dur, d.delay)}>
            <span className={`w-0.5 bg-amber-300 ${d.string}`} />
            <span
              className="flex h-9.5 w-7 items-center justify-center rounded-md border-2 border-amber-300 text-2xl font-black leading-none text-white sm:h-16 sm:w-12 sm:rounded-xl sm:text-4xl lg:h-21 lg:w-16 lg:text-6xl"
              style={{ backgroundColor: d.color }}
            >
              {d.digit}
            </span>
          </div>
        ))}
      </div>
      <Margin items={LEFT} side="right-full" />
      <Margin items={RIGHT} side="left-full" />
    </>
  );
}
