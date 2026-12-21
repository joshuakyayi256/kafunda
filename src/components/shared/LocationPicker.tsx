"use client";

/**
 * LocationPicker — Mapbox pin-drop for checkout delivery quotes
 * -------------------------------------------------------------
 * Search (Mapbox Geocoding, Uganda-biased) + draggable pin + "use my
 * location". Emits the chosen coordinates and a human-readable label.
 *
 * Requires:  npm i mapbox-gl
 * Env:       NEXT_PUBLIC_MAPBOX_TOKEN  (pk. token, domain-restricted)
 *
 * Degrades gracefully — if the map can't load, search and "Locate me" stay,
 * and the parent is told (onMapDown) so an order without a pin is still
 * possible, with the fee confirmed by phone.
 */

import { useEffect, useRef, useState } from "react";
import type { Map as MapboxMap, Marker } from "mapbox-gl";
import { Crosshair, Loader2, MapPin, Search } from "lucide-react";
import "mapbox-gl/dist/mapbox-gl.css";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "";
const KAMPALA: [number, number] = [32.5825, 0.3476]; // lng, lat

export interface PickedLocation {
  lat: number;
  lng: number;
}

interface Suggestion {
  id: string;
  placeName: string;
  center: [number, number]; // lng, lat
}

/**
 * Mapbox ranks "Mukono, near Ntinda road" style matches above Ntinda itself.
 * Places actually called what was typed come first, then nearest to the city.
 */
function rankPlaces<T extends { text?: string; center: [number, number] }>(places: T[], query: string): T[] {
  const q = query.toLowerCase();
  const named = (p: T) => ((p.text ?? "").toLowerCase().startsWith(q) ? 0 : 1);
  const away = (p: T) => Math.hypot(p.center[0] - KAMPALA[0], p.center[1] - KAMPALA[1]);
  return [...places].sort((a, b) => named(a) - named(b) || away(a) - away(b));
}

export default function LocationPicker({
  onChange,
  onMapDown,
  initial,
}: {
  /** Fires whenever the pin settles somewhere new. */
  onChange: (loc: PickedLocation, label: string) => void;
  /** The map can't load (true), or it recovered (false). */
  onMapDown?: (down: boolean) => void;
  /** Start on this spot (a returning customer's last delivery pin). The parent
   *  already knows it, so onChange does not fire for it. */
  initial?: (PickedLocation & { label?: string }) | null;
}) {
  const initialRef = useRef(initial);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  /** A located spot that arrived before the map finished loading. */
  const pendingPinRef = useRef<[number, number] | null>(null);
  /** Increments per pin move — stale address lookups are ignored. */
  const commitSeqRef = useRef(0);

  const [mapFailed, setMapFailed] = useState(!TOKEN);
  const [label, setLabel] = useState(initial?.label ?? "");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState("");
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState("");

  // Keep the latest onChange without re-initialising the map.
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const onMapDownRef = useRef(onMapDown);
  useEffect(() => { onMapDownRef.current = onMapDown; }, [onMapDown]);
  useEffect(() => { onMapDownRef.current?.(mapFailed); }, [mapFailed]);

  // ── Commit a pin position: notify parent + reverse-geocode a label ─────────
  async function commit(lng: number, lat: number) {
    const seq = ++commitSeqRef.current;
    setGeoError(""); // a place is set: "location is blocked" no longer matters
    onChangeRef.current({ lat, lng }, ""); // fee quote can start immediately
    setLabel("Finding the address…");

    const name = (await exactAddress(lat, lng)) || (await mapboxAddress(lat, lng)) || "Pinned location";
    // The pin may have moved again while we were looking this one up.
    if (seq !== commitSeqRef.current) return;
    setLabel(name);
    onChangeRef.current({ lat, lng }, name);
  }

  /** Building / street / area from OpenStreetMap (via our API) — detailed in Kampala. */
  async function exactAddress(lat: number, lng: number): Promise<string | null> {
    try {
      const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
      const data = (await res.json()) as { label?: string | null };
      return data.label || null;
    } catch {
      return null;
    }
  }

  /** Fallback: Mapbox (often only the town in Uganda). */
  async function mapboxAddress(lat: number, lng: number): Promise<string | null> {
    try {
      // No `limit`: Mapbox rejects limit + several types on reverse lookups.
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json` +
        `?access_token=${TOKEN}&country=ug&types=poi,address,neighborhood,locality,place`
      );
      const data = await res.json();
      const raw: string = data?.features?.[0]?.place_name || "";
      return raw.replace(/,\s*Uganda$/i, "").trim() || null;
    } catch {
      return null;
    }
  }

  // ── Initialise the map once ─────────────────────────────────────────────────
  useEffect(() => {
    if (!TOKEN || !containerRef.current) return;
    let cancelled = false;
    // One missing map tile on weak data is normal. Only give up on the map if
    // it hasn't drawn at all by now; it can still recover after that.
    const slow = setTimeout(() => setMapFailed(true), 20_000);

    (async () => {
      try {
        const mapboxgl = (await import("mapbox-gl")).default;
        if (cancelled || !containerRef.current) return;
        mapboxgl.accessToken = TOKEN;

        const start = initialRef.current;
        const startAt: [number, number] = start ? [start.lng, start.lat] : KAMPALA;
        const map = new mapboxgl.Map({
          container: containerRef.current,
          style: "mapbox://styles/mapbox/streets-v12",
          center: startAt,
          zoom: start ? 16 : 11,
          attributionControl: false,
          cooperativeGestures: true, // one finger scrolls the page, two move the map
        });
        map.addControl(new mapboxgl.AttributionControl({ compact: true }));
        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");

        const marker = new mapboxgl.Marker({ draggable: true, color: "#1b7a43" })
          .setLngLat(startAt);
        // No pin until a place is chosen: one sitting on the city centre looks already set.
        if (start) marker.addTo(map);

        marker.on("dragend", () => {
          const p = marker.getLngLat();
          commit(p.lng, p.lat);
        });
        map.on("click", (e) => {
          marker.setLngLat(e.lngLat).addTo(map);
          commit(e.lngLat.lng, e.lngLat.lat);
        });
        map.on("load", () => {
          clearTimeout(slow);
          setMapFailed(false);
        });
        map.on("error", (e) => console.warn("[LocationPicker] Map error:", e.error?.message));

        mapRef.current = map;
        markerRef.current = marker;

        // "My location" answered before the map was up — apply it now.
        if (pendingPinRef.current) {
          const [lng, lat] = pendingPinRef.current;
          pendingPinRef.current = null;
          marker.setLngLat([lng, lat]).addTo(map);
          map.jumpTo({ center: [lng, lat], zoom: 16 });
        }
      } catch (err) {
        console.error("[LocationPicker] Map failed to load:", err);
        if (!cancelled) setMapFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(slow);
      markerRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // ── Search-as-you-type (debounced) ──────────────────────────────────────────
  useEffect(() => {
    if (!TOKEN) return;
    const q = query.trim();
    setSearchNote("");
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    setSearching(true);
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json` +
          `?access_token=${TOKEN}&country=ug&proximity=${KAMPALA[0]},${KAMPALA[1]}` +
          `&types=poi,address,neighborhood,locality,place&autocomplete=true&limit=5`,
          { signal: ctrl.signal }
        );
        if (!res.ok) throw new Error(`Search failed (${res.status})`);
        const data = await res.json();
        if (!data?.features?.length) {
          setSearchNote(`We couldn't find "${q}". Try a nearby area or landmark, or tap Locate me.`);
        }
        setSuggestions(
          rankPlaces<{ id: string; text?: string; place_name: string; center: [number, number] }>(
            data?.features || [], q
          ).map((f) => ({
            id: f.id,
            placeName: f.place_name,
            center: f.center,
          }))
        );
      } catch {
        if (ctrl.signal.aborted) return; // they're still typing
        setSuggestions([]);
        setSearchNote("Search isn't working right now. Tap Locate me, or type your address below.");
      }
      setSearching(false);
    }, 350);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [query]);

  function pickSuggestion(s: Suggestion) {
    commitSeqRef.current++; // cancel any in-flight pin lookup
    setQuery("");
    setSuggestions([]);
    setGeoError("");
    setLabel(s.placeName);
    const [lng, lat] = s.center;
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLngLat([lng, lat]).addTo(mapRef.current);
      mapRef.current.flyTo({ center: [lng, lat], zoom: 15, duration: 900 });
    } else {
      pendingPinRef.current = [lng, lat];
    }
    onChangeRef.current({ lat, lng }, s.placeName);
  }

  /** Move the pin to a spot and quote it. Queues the spot if the map is still loading. */
  function placePin(lng: number, lat: number) {
    if (!mapRef.current || !markerRef.current) {
      pendingPinRef.current = [lng, lat];
    } else {
      markerRef.current.setLngLat([lng, lat]).addTo(mapRef.current);
      mapRef.current.flyTo({ center: [lng, lat], zoom: 16, duration: 900 });
    }
    commit(lng, lat);
  }

  /**
   * GPS first; if it times out or has no fix (common indoors / on cheaper
   * phones), retry with network location, which answers in a second or two.
   * Each failure gets a message that says what to actually do.
   */
  function useMyLocation() {
    setGeoError("");
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setGeoError("Location only works on the secure (https) site. Search or tap the map instead.");
      return;
    }
    if (!navigator.geolocation) {
      setGeoError("Location is not available in this browser. Search or tap the map instead.");
      return;
    }
    setLocating(true);

    const onSuccess = (pos: GeolocationPosition) => {
      setLocating(false);
      const { latitude: lat, longitude: lng } = pos.coords;
      // Rough Uganda bounding box — a VPN or desktop IP location can land abroad.
      if (lat < -1.6 || lat > 4.3 || lng < 29.5 || lng > 35.1) {
        setGeoError("Your location looks outside Uganda. Please search your area or tap the map.");
        return;
      }
      placePin(lng, lat);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setLocating(false);
      setGeoError(
        err.code === err.PERMISSION_DENIED
          ? "Location is blocked. Allow location for this site in your browser settings, or just search your area / tap the map."
          : "We couldn't get a fix on your location. Please search your area or tap the map."
      );
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) return onFinalError(err);
        // Timeout / unavailable → fall back to faster, network-based location.
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 15_000,
          maximumAge: 5 * 60_000,
        });
      },
      { enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 }
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Search + locate */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // "Go" picks the first place. It must never send the order form.
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (suggestions[0] && !searching) pickSuggestion(suggestions[0]);
            }}
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search your area, building or landmark"
            placeholder="Search your area, building or landmark..."
            className="w-full h-11 pl-10 pr-4 text-base sm:text-sm bg-gray-50 border border-gray-200 rounded-xl text-zinc-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-red/20 focus:border-primary-red transition-all"
          />
          {(suggestions.length > 0 || searching) && (
            <div className="absolute z-20 left-0 right-0 top-12 bg-white border border-gray-100 rounded-xl overflow-hidden">
              {searching && (
                <div className="px-3.5 py-2.5 text-xs text-zinc-400 flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…
                </div>
              )}
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pickSuggestion(s)}
                  className="w-full text-left min-h-11 px-3.5 py-2.5 text-xs font-medium text-zinc-700 hover:bg-gray-50 flex items-start gap-2.5 transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5 text-kafunda-green mt-0.5 shrink-0" />
                  <span className="line-clamp-2">{s.placeName}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="h-11 px-2.5 sm:px-3.5 rounded-xl border border-kafunda-green/40 bg-kafunda-green-tint/50 hover:border-kafunda-green text-kafunda-green-deep text-xs font-bold uppercase tracking-wide flex items-center gap-1.5 transition-colors disabled:opacity-60 shrink-0"
        >
          {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
          <span>{locating ? "Finding…" : "Locate me"}</span>
        </button>
      </div>

      {searchNote && <p role="status" className="text-xs font-semibold text-amber-800">{searchNote}</p>}

      {mapFailed && (
        <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3.5 py-3 text-xs font-medium text-zinc-600">
          The map isn&apos;t loading. {TOKEN ? "Search your area or tap" : "Tap"} Locate me, or just type your
          address below and we&apos;ll confirm the delivery fee by phone.
        </p>
      )}

      {/* Map: stays mounted while hidden, so it can still finish loading */}
      <div
        ref={containerRef}
        className={`h-60 w-full rounded-xl overflow-hidden border border-gray-200 ${mapFailed ? "hidden" : ""}`}
        aria-label="Delivery location map, drag the pin to your exact spot"
      />

      {/* Current pin label / errors */}
      {label && (
        <p className="text-[11px] text-zinc-500 font-medium flex items-start gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-kafunda-green mt-px shrink-0" />
          <span className="line-clamp-2">{label}</span>
        </p>
      )}
      {geoError && (
        <p role="alert" className="text-xs text-red-600 font-semibold">{geoError}</p>
      )}
      {!mapFailed && (
        <p className="text-[11px] text-zinc-500">
          {label
            ? "Not quite right? Drag the green pin, or tap the map, to your exact gate."
            : "Tap the map to drop a pin on your exact gate."}
        </p>
      )}
    </div>
  );
}