"use client";

import { useEffect, useState } from "react";

// Cache partagé : chaque logo n'est demandé qu'une fois, puis gardé dans le navigateur.
const KEY = "pronoradar.logos.v2";
const memory = new Map<string, Promise<string | null>>();

function stored(): Record<string, string | null> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

function fetchLogo(name: string, sport: string): Promise<string | null> {
  // Clé par sport hors football : « Miami Heat » (NBA) et un club de foot homonyme ne se mélangent pas.
  const k = sport === "football" ? name : `${sport}:${name}`;
  const cached = stored();
  // Seuls les logos trouvés sont gardés : un échec est retenté à la visite suivante.
  if (cached[k]) return Promise.resolve(cached[k]);
  if (!memory.has(k)) {
    memory.set(
      k,
      fetch(`/api/logo?name=${encodeURIComponent(name)}&sport=${sport}`)
        .then((r) => r.json())
        .then((d: { url: string | null }) => {
          try {
            if (d.url) localStorage.setItem(KEY, JSON.stringify({ ...stored(), [k]: d.url }));
          } catch {}
          // Échec (serveur encore en train de charger les annuaires) : on pourra redemander plus tard.
          if (!d.url) setTimeout(() => memory.delete(k), 30_000);
          return d.url;
        })
        .catch(() => {
          setTimeout(() => memory.delete(k), 30_000);
          return null;
        }),
    );
  }
  return memory.get(k)!;
}

const COLORS = ["#60a5fa", "#fb923c", "#3ddc97", "#f2c35b", "#c084fc", "#f87171", "#2dd4bf"];
const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || n.slice(0, 2).toUpperCase();

/** Logo de l'équipe ; à défaut (tennis, logo introuvable), un rond coloré avec les initiales. */
export function TeamLogo({ name, sport = "football", size = 24 }: { name: string; sport?: string; size?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (sport === "tennis") return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    fetchLogo(name, sport).then((u) => {
      if (!alive) return;
      setUrl(u);
      // Pas trouvé du premier coup : un second essai 35 secondes plus tard.
      if (!u) retry = setTimeout(() => fetchLogo(name, sport).then((v) => alive && setUrl(v)), 35_000);
    });
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [name, sport]);

  if (url && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className="shrink-0 object-contain" style={{ width: size, height: size }} />;
  }
  const color = COLORS[[...name].reduce((h, c) => h + c.charCodeAt(0), 0) % COLORS.length];
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-black"
      style={{ width: size, height: size, background: color, fontSize: size * 0.4 }}
    >
      {initials(name)}
    </span>
  );
}
