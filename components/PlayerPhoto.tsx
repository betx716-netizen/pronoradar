"use client";

import { useEffect, useState } from "react";

// Photos des joueurs, demandées une fois puis gardées dans le navigateur.
const KEY = "pronoradar.players.v1";
const memory = new Map<string, Promise<string | null>>();

function stored(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function usePlayerPhoto(name: string, sport = "football") {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const k = `${sport}:${name}`;
    const hit = stored()[k];
    if (hit) return setUrl(hit);
    if (!memory.has(k))
      memory.set(
        k,
        fetch(`/api/player-photo?name=${encodeURIComponent(name)}&sport=${sport}`)
          .then((r) => r.json())
          .then((d: { url: string | null }) => {
            try {
              if (d.url) localStorage.setItem(KEY, JSON.stringify({ ...stored(), [k]: d.url }));
            } catch {}
            if (!d.url) setTimeout(() => memory.delete(k), 30_000);
            return d.url;
          })
          .catch(() => {
            setTimeout(() => memory.delete(k), 30_000);
            return null;
          }),
      );
    let alive = true;
    memory.get(k)!.then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [name, sport]);
  return url;
}

/** Photo du joueur en arrière-plan (à droite, fondue dans la carte). */
export function PlayerBackdrop({ name, sport, className = "", side = "right" }: { name: string; sport?: string; className?: string; side?: "left" | "right" }) {
  const url = usePlayerPhoto(name, sport);
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      aria-hidden
      loading="lazy"
      className={`pointer-events-none absolute bottom-0 h-full w-auto max-w-[55%] object-contain object-bottom opacity-90 grayscale contrast-125 ${
        side === "left" ? "left-0 [mask-image:linear-gradient(to_right,black_45%,transparent)]" : "right-0 [mask-image:linear-gradient(to_left,black_55%,transparent)]"
      } ${className}`}
    />
  );
}
