// Effectifs officiels actuels (ESPN) : sert à écarter les joueurs qui ne sont plus au club.
// L'IA peut citer un joueur de mémoire (ex. un attaquant transféré) : on ne garde un pari joueur que s'il figure dans l'effectif du jour.
import { SLUGS } from "./espn";
import { sameTeam } from "./settle";
import type { Sport } from "./schemas";

const BASE = "https://site.api.espn.com/apis/site/v2/sports";
const PATHS: Partial<Record<Sport, Record<string, string>>> = {
  hockey: { NHL: "hockey/nhl" },
  basketball: { NBA: "basketball/nba" },
};
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const cache = new Map<string, Promise<string[] | null>>();

async function json(url: string) {
  const r = await fetch(url, { next: { revalidate: 6 * 3600 }, signal: AbortSignal.timeout(6000) });
  return r.ok ? r.json() : null;
}

/** Noms des joueurs de l'effectif actuel d'une équipe, ou null si l'effectif n'est pas disponible. */
export function teamRoster(sport: Sport, competition: string, team: string): Promise<string[] | null> {
  const path = sport === "football" ? (SLUGS[competition] ? `soccer/${SLUGS[competition]}` : null) : PATHS[sport]?.[competition] ?? null;
  if (!path) return Promise.resolve(null);
  const key = `${path}|${team}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        const d = await json(`${BASE}/${path}/teams`);
        const teams: { team: { id: string; displayName: string; shortDisplayName?: string } }[] = d?.sports?.[0]?.leagues?.[0]?.teams ?? [];
        const t = teams.find((x) => sameTeam(x.team.displayName, team) || (x.team.shortDisplayName && sameTeam(x.team.shortDisplayName, team)));
        if (!t) return null;
        const r = await json(`${BASE}/${path}/teams/${t.team.id}/roster`);
        // Football : liste à plat ; NBA/NHL : regroupée par poste.
        const raw: { displayName?: string; fullName?: string; items?: { displayName?: string }[] }[] = r?.athletes ?? [];
        const names = raw.flatMap((a) => (a.items ? a.items.map((i) => i.displayName ?? "") : [a.displayName ?? a.fullName ?? ""])).filter(Boolean);
        return names.length >= 10 ? names : null;
      })().catch(() => null),
    );
  }
  return cache.get(key)!;
}

/** Vrai si le joueur cité (« Mohamed Salah buteur ») est dans l'un des effectifs. Nom de famille suffisant. */
export function inRoster(selection: string, rosters: string[][]): boolean {
  const who = plain(selection.replace(/\s+(buteur|passeur|marque|plus de|moins de|premier).*$/i, ""));
  if (!who) return true;
  const parts = who.split(" ");
  const last = parts[parts.length - 1];
  return rosters.some((r) =>
    r.some((n) => {
      const p = plain(n);
      return p === who || p.endsWith(` ${last}`) || p.split(" ").includes(last) || who.includes(p);
    }),
  );
}
