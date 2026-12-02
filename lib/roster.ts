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
// Coupes : l'équipe est cherchée dans la compétition, puis dans les championnats du pays (1re et 2e division).
const CUP_LEAGUES: Record<string, string[]> = {
  "ger.dfb_pokal": ["ger.1", "ger.2"],
  "fra.coupe_de_france": ["fra.1", "fra.2"],
  "ita.coppa_italia": ["ita.1", "ita.2"],
  "esp.copa_del_rey": ["esp.1", "esp.2"],
  "eng.fa": ["eng.1", "eng.2"],
  "eng.league_cup": ["eng.1", "eng.2"],
  "por.taca.portugal": ["por.1"],
  "ned.cup": ["ned.1"],
};

export function teamRoster(sport: Sport, competition: string, team: string): Promise<string[] | null> {
  const slug = SLUGS[competition];
  const paths = sport === "football" ? (slug ? [slug, ...(CUP_LEAGUES[slug] ?? [])].map((x) => `soccer/${x}`) : []) : PATHS[sport]?.[competition] ? [PATHS[sport]![competition]] : [];
  if (!paths.length) return Promise.resolve(null);
  const key = `${paths[0]}|${team}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        let found: { path: string; id: string } | null = null;
        for (const path of paths) {
          const d = await json(`${BASE}/${path}/teams`);
          const teams: { team: { id: string; displayName: string; shortDisplayName?: string } }[] = d?.sports?.[0]?.leagues?.[0]?.teams ?? [];
          const t = teams.find((x) => sameTeam(x.team.displayName, team) || (x.team.shortDisplayName && sameTeam(x.team.shortDisplayName, team)));
          if (t) {
            found = { path, id: t.team.id };
            break;
          }
        }
        if (!found) return null;
        const r = await json(`${BASE}/${found.path}/teams/${found.id}/roster`);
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
