// Vraies cotes de bookmakers pour les marchés secondaires d'un match (The Odds API, requête par match) :
// toutes les lignes de buts (1,5 / 2,5 / 3,5…), les deux équipes marquent, remboursé si nul.
// Utilisées pour le pari conseillé : il ne s'appuie que sur des cotes réelles.
import { get, hasOddsApi } from "./odds";
import type { MarketPick, OddsSummary } from "./schemas";

type Outcome = { name: string; price: number; point?: number; description?: string };
type EventOdds = { home_team: string; away_team: string; bookmakers: { key: string; markets: { key: string; outcomes: Outcome[] }[] }[] };

export type ExtraOdds = {
  totals: Map<string, number>; // « over|1.5 » → cote moyenne
  btts: { yes: number | null; no: number | null };
  dnb: { home: number | null; away: number | null };
};

let remaining: number | null = null;
// En dessous de ce nombre de crédits restants, on ne dépense plus rien pour les marchés secondaires.
const RESERVE = Number(process.env.ODDS_EXTRA_RESERVE ?? 150);

export async function fetchExtraOdds(odds: OddsSummary | null | undefined): Promise<ExtraOdds | null> {
  if (!odds?.eventId || !odds.sportKey || !hasOddsApi() || !odds.sportKey.startsWith("soccer_")) return null;
  if (remaining !== null && remaining < RESERVE) return null;
  try {
    const r = await get<EventOdds>(`/sports/${odds.sportKey}/events/${odds.eventId}/odds`, {
      regions: "eu",
      markets: "alternate_totals,btts,draw_no_bet",
      oddsFormat: "decimal",
    });
    remaining = r.remaining ?? remaining;
    const e = r.data;
    const acc = new Map<string, number[]>();
    const push = (k: string, v: number) => acc.set(k, [...(acc.get(k) ?? []), v]);
    for (const b of e.bookmakers ?? [])
      for (const m of b.markets)
        for (const o of m.outcomes) {
          if (m.key === "alternate_totals" && o.point !== undefined) push(`${o.name.toLowerCase()}|${o.point}`, o.price);
          if (m.key === "btts") push(`btts|${o.name.toLowerCase()}`, o.price);
          if (m.key === "draw_no_bet") push(`dnb|${o.name === e.home_team ? "home" : o.name === e.away_team ? "away" : "x"}`, o.price);
        }
    const avg = (k: string) => {
      const v = acc.get(k);
      return v?.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 100) / 100 : null;
    };
    const totals = new Map<string, number>();
    for (const k of acc.keys()) if (/^(over|under)\|/.test(k)) totals.set(k, avg(k)!);
    return { totals, btts: { yes: avg("btts|yes"), no: avg("btts|no") }, dnb: { home: avg("dnb|home"), away: avg("dnb|away") } };
  } catch {
    return null;
  }
}

/** Remplace les cotes estimées par l'IA par les vraies cotes quand elles existent. */
export function applyExtraOdds(picks: MarketPick[], extra: ExtraOdds | null, home: string, away: string, sameTeam: (a: string, b: string) => boolean) {
  if (!extra) return picks;
  return picks.map((p) => {
    const s = p.selection.toLowerCase();
    let real: number | null = null;
    if (p.category === "buts") {
      const m = s.match(/(plus|moins) de (\d+)[,.](\d)/);
      if (m) real = extra.totals.get(`${m[1] === "plus" ? "over" : "under"}|${Number(`${m[2]}.${m[3]}`)}`) ?? null;
    } else if (p.category === "les_deux_marquent") real = /non/.test(s) ? extra.btts.no : extra.btts.yes;
    else if (p.category === "rembourse") {
      const team = p.selection.replace(/\s*\(.*$/, "");
      real = sameTeam(team, home) ? extra.dnb.home : sameTeam(team, away) ? extra.dnb.away : null;
    }
    return real ? { ...p, odds: real, oddsSource: "bookmaker" as const } : p;
  });
}
