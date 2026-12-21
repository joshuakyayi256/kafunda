"use client";

import React, { useEffect, useState } from "react";
import { useScrollLock } from "@/lib/useScrollLock";

const AgeVerification = () => {
    const [isVisible, setIsVisible] = useState(false);
    const [isRejected, setIsRejected] = useState(false);

    useEffect(() => {
        // Check local storage after component mounts to prevent hydration errors
        const isVerified = localStorage.getItem("kafunda_age_verified");
        if (!isVerified) {
            // Defer state update to avoid synchronous cascade error
            setTimeout(() => setIsVisible(true), 0);
        }
    }, []);

    // Page can't scroll behind the gate (shared, counted lock — released the
    // moment the gate closes, even if another overlay is involved).
    useScrollLock(isVisible);

    const handleVerify = () => {
        localStorage.setItem("kafunda_age_verified", "true");
        setIsVisible(false);
    };

    const handleReject = () => {
        setIsRejected(true);
    };

    if (!isVisible) return null;

    return (
        <div className="k-pop-overlay fixed inset-0 z-999 flex items-center justify-center bg-zinc-950/80 backdrop-blur-md px-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="age-title"
                className="k-pop-panel relative w-full max-w-sm overflow-hidden rounded-3xl bg-white ring-1 ring-black/5"
            >
                {/* Brand header */}
                <div className="relative overflow-hidden bg-linear-to-br from-kafunda-green to-kafunda-green-deep px-5 pt-6 pb-7 text-center text-white">
                    <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-kafunda-mustard/30 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-14 -left-12 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
                    <div className="relative mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/15 ring-1 ring-white/30">
                        <span className="text-2xl font-bold tracking-tight">18+</span>
                    </div>
                    <p className="relative mt-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-white/75">
                        Kafunda Wines &amp; Spirits
                    </p>
                </div>

                <div className="px-5 pt-5 pb-5 text-center">
                    <h2 id="age-title" className="text-xl font-bold tracking-tight text-zinc-900">
                        Are you of legal drinking age?
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
                        You must be 18 or older to enter this site and buy alcohol in Uganda.
                    </p>

                    {isRejected ? (
                        <div role="alert" className="k-pop-panel mt-5 rounded-2xl bg-red-50 px-4 py-3.5 text-sm font-medium text-kafunda-crimson">
                            Sorry, you must be 18+ to enter.
                            <button
                                type="button"
                                onClick={() => setIsRejected(false)}
                                className="mx-auto mt-2 block min-h-11 px-3 text-xs font-semibold text-zinc-600 underline underline-offset-2 hover:text-zinc-900"
                            >
                                Tapped by mistake? Go back
                            </button>
                        </div>
                    ) : (
                        <div className="mt-5 grid grid-cols-2 gap-2.5">
                            <button
                                onClick={handleReject}
                                className="h-12 rounded-xl border border-gray-200 bg-white text-sm font-medium text-zinc-700 transition-[background-color,transform] hover:bg-gray-50 active:scale-[0.97]"
                            >
                                I&apos;m under 18
                            </button>
                            <button
                                onClick={handleVerify}
                                autoFocus
                                className="h-12 rounded-xl bg-kafunda-green text-sm font-semibold text-white transition-[background-color,transform] hover:bg-kafunda-green-deep active:scale-[0.97] focus:outline-none focus-visible:ring-4 focus-visible:ring-kafunda-green/25"
                            >
                                Yes, I&apos;m 18+
                            </button>
                        </div>
                    )}

                    <p className="mt-4 text-[10.5px] text-zinc-400">
                        By entering, you agree to our{" "}
                        <a href="/terms" className="underline hover:text-zinc-600">Terms</a> and{" "}
                        <a href="/privacy" className="underline hover:text-zinc-600">Privacy Policy</a>.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default AgeVerification;
