import { readDay } from "@/lib/daily";
import { loadRecord } from "@/lib/record";
import { db, supabaseConfigured } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Chiffres réels de l'accueil : sélections de l'IA vérifiées (7 derniers jours), dernières réussites,
// et nombre de comptes (montré seulement à partir de 100 : en dessous, on n'affiche rien plutôt qu'un faux chiffre).
export async function GET() {
  const records = await loadRecord(10).catch(() => []);
  const seen = new Set<string>();
  const legs: { day: string; match: string; competition: string; selection: string; state: string; score: string | null }[] = [];
  for (const r of records.sort((a, b) => b.day.localeCompare(a.day)))
    for (const l of r.legs) {
      const k = `${l.match}|${l.selection}`;
      if (seen.has(k)) continue;
      seen.add(k);
      legs.push({ day: r.day, match: l.match, competition: l.competition, selection: l.selection, state: String(l.state), score: l.score });
    }
  const week = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const recent = legs.filter((l) => l.day >= week && (l.state === "won" || l.state === "lost"));
  const won = recent.filter((l) => l.state === "won").length;
  let accounts: number | null = null;
  if (supabaseConfigured()) {
    const { count } = await db().from("profiles").select("id", { count: "exact", head: true });
    if ((count ?? 0) >= 100) accounts = count ?? null;
  }
  // Vrais matchs du jour (affiche seulement : équipes, compétition, heure ; jamais le pronostic).
  const day = await readDay().catch(() => null);
  const matches = (day?.matches ?? [])
    .sort((a, b) => a.position - b.position)
    .slice(0, 30)
    .map((m) => ({ home: m.fixture.home, away: m.fixture.away, competition: m.fixture.competition, time: m.fixture.time ?? null, sport: m.fixture.sport }));
  return Response.json({
    accounts,
    matches,
    week: { won, settled: recent.length },
    wins: legs.filter((l) => l.state === "won").slice(0, 3),
  }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
