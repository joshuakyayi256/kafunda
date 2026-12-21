"use client";

/**
 * Offers sign-up popup — turns ad clicks that don't buy today into people
 * you can email (and push) tomorrow. Paid traffic is expensive; most first
 * visits don't convert, so capturing the contact is the cheapest re-sale.
 *
 * Shows once: after 30s browsing, or on exit intent (desktop), never on
 * cart/checkout, never before the age gate is passed, and not again for
 * 7 days after "No thanks" (forever after signing up).
 */

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X, Gift, Loader2, CheckCircle, Mail, ArrowRight, ShieldCheck, Percent, Zap, Truck } from "lucide-react";
import { maybePromptPush } from "@/lib/track";
import { isOverlayOpen } from "@/lib/useScrollLock";

const KEY = "kafunda:offers-popup";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const DELAY_MS = 30_000;

function shouldShow(): boolean {
  try {
    if (localStorage.getItem("kafunda_age_verified") !== "true") return false;
    const v = localStorage.getItem(KEY);
    if (v === "subscribed") return false;
    if (v && Date.now() - Number(v) < SNOOZE_MS) return false;
    return true;
  } catch {
    return false;
  }
}

export default function OffersSignup() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  const blocked = /^\/(cart|checkout|marketing)/.test(pathname ?? "");

  useEffect(() => {
    if (blocked) return;
    let fired = false;
    // Never on top of the cart, search or a quick view: that hides Checkout.
    const show = () => {
      if (fired || isOverlayOpen() || !shouldShow()) return;
      fired = true;
      setOpen(true);
    };
    let timer: ReturnType<typeof setTimeout>;
    const showWhenFree = () => {
      show();
      if (!fired) timer = setTimeout(showWhenFree, 5_000);
    };
    timer = setTimeout(showWhenFree, DELAY_MS);
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !e.relatedTarget) show();
    };
    document.addEventListener("mouseout", onLeave);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mouseout", onLeave);
    };
  }, [blocked]);

  const close = () => {
    setOpen(false);
    try {
      if (localStorage.getItem(KEY) !== "subscribed") localStorage.setItem(KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  // Escape closes the popup (same as "No thanks").
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      try {
        if (localStorage.getItem(KEY) !== "subscribed") localStorage.setItem(KEY, String(Date.now()));
      } catch {
        // ignore
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setState("sending");
    try {
      // Neutral path: ad blockers commonly block URLs containing "subscribe".
      let res: Response;
      try {
        res = await fetch("/api/offers-join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, source: "popup" }),
        });
      } catch {
        throw new Error("Couldn't connect. Check your internet, or pause your ad blocker for this site, and try again.");
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Sign-up failed (error ${res.status}). Please try again.`);
      try { localStorage.setItem(KEY, "subscribed"); } catch { /* ignore */ }
      setState("done");
      maybePromptPush(1200, true);
      setTimeout(() => setOpen(false), 3500);
    } catch (err) {
      setState("idle");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  if (!open || blocked) return null;

  const perks = [
    { icon: Percent, label: "Weekly deals" },
    { icon: Zap, label: "Price drops first" },
    { icon: Truck, label: "1–2 hr delivery" },
  ];

  return (
    <div
      className="k-pop-overlay fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-zinc-950/55 backdrop-blur-sm sm:px-4"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="offers-title"
        className="k-pop-panel k-pop-panel--sheet relative w-full sm:max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white ring-1 ring-black/5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header band: brand gradient, soft glows, gift badge ── */}
        <div className="relative overflow-hidden bg-linear-to-br from-kafunda-green to-kafunda-green-deep px-5 pt-5 pb-6 text-white">
          <div className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-kafunda-mustard/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
          <div className="festive-snow pointer-events-none absolute inset-0 opacity-40" />

          {/* drag handle on phones */}
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/40 sm:hidden" />

          <button
            onClick={close}
            aria-label="Close"
            className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-white/75">Kafunda Insiders</p>
              <h2 id="offers-title" className="text-xl font-bold tracking-tight leading-tight">
                {state === "done" ? "You're on the list 🎉" : "Don't miss a deal"}
              </h2>
            </div>
          </div>
        </div>

        <div className="px-5 pt-4 pb-5">
          {state === "done" ? (
            <div className="flex items-start gap-3 rounded-2xl bg-kafunda-green-tint px-4 py-3.5">
              <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-kafunda-green" />
              <p className="text-sm text-zinc-700">
                Welcome aboard! Watch your inbox for this week&apos;s deals.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm leading-relaxed text-zinc-600">
                Weekly offers, price drops and new arrivals, straight to your inbox.
              </p>

              <ul className="mt-3 grid grid-cols-3 gap-2">
                {perks.map(({ icon: Icon, label }) => (
                  <li
                    key={label}
                    className="flex flex-col items-center gap-1 rounded-xl border border-gray-100 bg-gray-50/70 px-1.5 py-2 text-center"
                  >
                    <Icon className="h-4 w-4 text-kafunda-green" />
                    <span className="text-[10.5px] font-medium leading-tight text-zinc-700">{label}</span>
                  </li>
                ))}
              </ul>

              <form onSubmit={submit} className="mt-4 space-y-2.5">
                <label className="relative block">
                  <span className="sr-only">Email address</span>
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your email address"
                    className="h-12 w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-4 text-base sm:text-sm transition-colors focus:border-kafunda-green focus:bg-white focus:outline-none focus:ring-4 focus:ring-kafunda-green/15"
                  />
                </label>
                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="group flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-kafunda-green text-sm font-semibold text-white transition-[background-color,transform] hover:bg-kafunda-green-deep active:scale-[0.98] disabled:opacity-60"
                >
                  {state === "sending" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      Send me the offers
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-3 flex items-center justify-between">
                <p className="flex items-center gap-1 text-[10.5px] text-zinc-400">
                  <ShieldCheck className="h-3.5 w-3.5" /> 18+ only · Unsubscribe anytime
                </p>
                <button
                  type="button"
                  onClick={close}
                  className="text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-700"
                >
                  No thanks
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
