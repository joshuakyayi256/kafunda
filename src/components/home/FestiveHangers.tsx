/**
 * Hanging Christmas ornaments (Dec 2026).
 *
 * Small decorations on strings that hang from just under the top bar into
 * the empty bone-coloured margins either side of the festive hero, gently
 * swinging. Only on wide screens, where those margins exist; purely
 * decorative (aria-hidden, no pointer events), pure CSS animation.
 */

type Kind = "bauble" | "star" | "bell" | "cane" | "snowflake" | "gift" | "tree";

type Hanger = {
  kind: Kind;
  left: string;  // position across the margin
  len: number;   // string length (px)
  size: number;  // ornament size (px)
  dur: number;   // swing duration (s)
  delay: number; // swing delay (s)
  color: string;
};

const LEFT: Hanger[] = [
  { kind: "star",      left: "14%", len: 46,  size: 34, dur: 3.4, delay: 0,    color: "#e0a82e" },
  { kind: "bauble",    left: "34%", len: 120, size: 38, dur: 4.1, delay: -1.2, color: "#c8362b" },
  { kind: "snowflake", left: "52%", len: 70,  size: 30, dur: 3.7, delay: -0.6, color: "#9aa7b5" },
  { kind: "gift",      left: "70%", len: 170, size: 36, dur: 4.5, delay: -2.1, color: "#228f22" },
  { kind: "bell",      left: "86%", len: 92,  size: 34, dur: 3.2, delay: -1.6, color: "#e0a82e" },
];

const RIGHT: Hanger[] = [
  { kind: "bell",      left: "14%", len: 84,  size: 34, dur: 3.5, delay: -0.8, color: "#e0a82e" },
  { kind: "tree",      left: "30%", len: 150, size: 38, dur: 4.3, delay: -1.9, color: "#228f22" },
  { kind: "cane",      left: "48%", len: 56,  size: 36, dur: 3.3, delay: -0.3, color: "#c8362b" },
  { kind: "bauble",    left: "66%", len: 112, size: 36, dur: 4.0, delay: -2.4, color: "#228f22" },
  { kind: "star",      left: "84%", len: 40,  size: 30, dur: 3.6, delay: -1.1, color: "#e0a82e" },
];

function Ornament({ kind, color, size }: { kind: Kind; color: string; size: number }) {
  const common = { width: size, height: size, viewBox: "0 0 40 40", fill: "none" } as const;
  switch (kind) {
    case "bauble":
      return (
        <svg {...common}>
          <rect x="16" y="2" width="8" height="6" rx="1.5" fill="#d4af37" />
          <circle cx="20" cy="23" r="15" fill={color} />
          <path d="M6.5 20c4 3 23 3 27 0M6 26c4.5 3 23.5 3 28 0" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" />
          <circle cx="14" cy="17" r="3.2" fill="#fff" fillOpacity=".45" />
        </svg>
      );
    case "star":
      return (
        <svg {...common}>
          <path d="M20 3l4.9 10.4 11.1 1.4-8.2 7.8 2.1 11.2L20 28.3l-9.9 5.5 2.1-11.2L4 14.8l11.1-1.4L20 3z" fill={color} />
          <path d="M20 9l2.6 5.6 5.9.8" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "bell":
      return (
        <svg {...common}>
          <path d="M20 4c-6.5 0-10.5 5-10.5 12v7L6 29h28l-3.5-6v-7C30.5 9 26.5 4 20 4z" fill={color} />
          <circle cx="20" cy="33" r="3.5" fill="#c8362b" />
          <path d="M14 14c.6-3 2.6-5 5-5.6" stroke="#fff" strokeOpacity=".6" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8 29h24" stroke="#fff" strokeOpacity=".35" strokeWidth="1.4" />
        </svg>
      );
    case "cane":
      return (
        <svg {...common}>
          <path d="M14 38V13a7 7 0 0114 0v3" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
          <path d="M14 38V13a7 7 0 0114 0v3" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray="4 4" />
        </svg>
      );
    case "snowflake":
      return (
        <svg {...common} stroke={color} strokeWidth="2.4" strokeLinecap="round">
          <path d="M20 4v32M6.1 12l27.8 16M6.1 28l27.8-16" />
          <path d="M16 7l4 4 4-4M16 33l4-4 4 4M7 17l5.4-1.5L11 10M33 23l-5.4 1.5L29 30M7 23l5.4 1.5L11 30M33 17l-5.4-1.5L29 10" />
        </svg>
      );
    case "gift":
      return (
        <svg {...common}>
          <rect x="5" y="15" width="30" height="21" rx="2.5" fill={color} />
          <rect x="3" y="10" width="34" height="7" rx="2" fill={color} />
          <path d="M20 10v26" stroke="#e0a82e" strokeWidth="4" />
          <path d="M20 10c-3-6-10-6-9-1.5.8 2.8 9 1.5 9 1.5zm0 0c3-6 10-6 9-1.5-.8 2.8-9 1.5-9 1.5z" fill="#e0a82e" />
        </svg>
      );
    case "tree":
      return (
        <svg {...common}>
          <path d="M20 3l8 11h-4l7 10h-5l7 10H7l7-10H9l7-10h-4l8-11z" fill={color} />
          <rect x="17" y="34" width="6" height="5" rx="1" fill="#8b5a2b" />
          <circle cx="16" cy="20" r="1.8" fill="#e0a82e" />
          <circle cx="24" cy="26" r="1.8" fill="#c8362b" />
          <circle cx="18" cy="30" r="1.8" fill="#fff" />
          <circle cx="23" cy="15" r="1.6" fill="#c8362b" />
        </svg>
      );
  }
}

function Side({ items, side }: { items: Hanger[]; side: "left" | "right" }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute top-0 hidden h-80 min-[1400px]:block ${
        side === "left" ? "right-full" : "left-full"
      }`}
      style={{ width: "max(0px, calc((100vw - 80rem) / 2 - 8px))" }}
    >
      {items.map((h, i) => (
        <div
          key={i}
          className="festive-hanger absolute top-0 flex flex-col items-center"
          style={{
            left: h.left,
            animationDuration: `${h.dur}s`,
            animationDelay: `${h.delay}s`,
          }}
        >
          <span className="block w-px bg-zinc-400/70" style={{ height: h.len }} />
          <span className="-mt-px block h-1.5 w-1.5 rounded-full border border-zinc-400/80" />
          <span className="-mt-0.5 block">
            <Ornament kind={h.kind} color={h.color} size={h.size} />
          </span>
        </div>
      ))}
    </div>
  );
}

export default function FestiveHangers() {
  return (
    <>
      <Side items={LEFT} side="left" />
      <Side items={RIGHT} side="right" />
    </>
  );
}
