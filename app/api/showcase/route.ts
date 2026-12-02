import { readDay } from "@/lib/daily";
import { after } from "next/server";
import { loadAnalysisRecord } from "@/lib/analysisRecord";
import { refreshCalibration } from "@/lib/calibration";
import { db, supabaseConfigured } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Chiffres réels de l'accueil : sélections de l'IA vérifiées (7 derniers jours), dernières réussites,
// et nombre de comptes (montré seulement à partir de 100 : en dessous, on n'affiche rien plutôt qu'un faux chiffre).
export async function GET() {
  // Vrais résultats des analyses (7 derniers jours) : pronostic principal juste ou non.
  const rows = await loadAnalysisRecord(10).catch(() => []);
  // Une fois par semaine : recalcul des taux de réussite réels qui guident le pari conseillé.
  after(() => refreshCalibration().catch(() => null));
  const week = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const recent = rows.filter((r) => r.day >= week && r.status === "settled");
  const won = recent.filter((r) => r.outcome_ok).length;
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
    wins: rows
      .filter((r) => r.status === "settled" && r.outcome_ok)
      .sort((a, b) => Number(b.score_ok) - Number(a.score_ok) || b.day.localeCompare(a.day))
      .slice(0, 3)
      .map((r) => ({ match: r.match, competition: r.competition, selection: r.score_ok ? `${r.predicted} · score exact trouvé` : r.predicted, score: r.final_score })),
  }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
}
