// Bilan public des ANALYSES de l'IA : pour chaque match analysé le matin, on vérifie après le match
// si le pronostic principal (1-N-2) était juste, si le score exact était trouvé, et si le pari le plus sûr est passé.
// Les résultats sont gardés dans la table analysis_record ; rien n'est effacé.
import type { MarketPick } from "./schemas";
import { advicePick } from "./advice";
import { loadCalibration } from "./calibration";
import { RECORD_START, scoresLoader } from "./record";
import { findLive, legState } from "./settle";
import { db, supabaseConfigured } from "./supabase";

export type AnalysisRow = {
  match_id: string;
  day: string;
  match: string;
  competition: string;
  predicted: string;
  predicted_score: string | null;
  safe_pick: string | null;
  final_score: string | null;
  outcome_ok: boolean | null;
  score_ok: boolean | null;
  safe_state: string | null;
  status: "pending" | "settled" | "unverifiable";
  advice_pick?: string | null;
  advice_odds?: number | null;
  advice_state?: string | null;
  advice_done?: boolean;
};

// Paris « sûrs » réglables avec le seul score final.
const SAFE_CATS = ["resultat", "double_chance", "buts", "les_deux_marquent", "buts_equipe", "handicap", "rembourse"];
const norm = (s: string) => s.replace(/\s/g, "").replace(/[–:]/g, "-");

type Raw = {
  id: string;
  day: string;
  home: string;
  away: string;
  competition: string;
  date: string | null;
  outcome: "home" | "draw" | "away";
  score: string | null;
  picks: MarketPick[] | null;
};

/** Règle les analyses pas encore tranchées, puis renvoie le bilan des `days` derniers jours (plus récent d'abord). */
export async function loadAnalysisRecord(days = 45): Promise<AnalysisRow[]> {
  if (!supabaseConfigured()) return [];
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const since = from > RECORD_START ? from : RECORD_START;
  const [{ data: saved }, { data: raw }] = await Promise.all([
    db().from("analysis_record").select("*").gte("day", since),
    db()
      .from("daily_matches")
      .select(
        "id, day, home:fixture->>home, away:fixture->>away, competition:fixture->>competition, date:fixture->>date, outcome:result->analysis->ai_analysis->>predicted_outcome, score:result->analysis->ai_analysis->>score_prediction, picks:result->picks",
      )
      .eq("status", "done")
      .gte("day", since)
      .lte("day", new Date().toISOString().slice(0, 10)),
  ]);
  const done = new Map(((saved ?? []) as AnalysisRow[]).map((r) => [r.match_id, r]));
  const scores = scoresLoader();
  const cal = await loadCalibration().catch(() => null);
  const updates: (AnalysisRow & { updated_at: string })[] = [];
  for (const m of (raw ?? []) as Raw[]) {
    const prev = done.get(m.id);
    // Déjà tranché (et le pari conseillé déjà réglé) : rien à refaire.
    if ((prev && prev.status !== "pending" && prev.advice_done) || !m.outcome) continue;
    const date = m.date?.slice(0, 10) || m.day;
    const live = findLive(await scores(m.competition, date), m.home, m.away);
    const advice = advicePick(m.picks, cal)?.pick ?? null;
    const safe = (m.picks ?? []).filter((p) => SAFE_CATS.includes(p.category)).sort((a, b) => b.probability - a.probability)[0] ?? null;
    const row: AnalysisRow = {
      match_id: m.id,
      day: m.day,
      match: `${m.home} – ${m.away}`,
      competition: m.competition,
      predicted: m.outcome === "draw" ? "Match nul" : `Victoire ${m.outcome === "home" ? m.home : m.away}`,
      predicted_score: m.score,
      safe_pick: safe?.selection ?? null,
      final_score: null,
      outcome_ok: null,
      score_ok: null,
      safe_state: null,
      status: "pending",
      advice_pick: advice?.selection ?? null,
      advice_odds: advice?.odds ?? null,
      advice_state: null,
      advice_done: false,
    };
    if (live?.state === "post" && live.homeScore != null && live.awayScore != null) {
      const h = live.homeScore;
      const a = live.awayScore;
      const real = h > a ? "home" : h < a ? "away" : "draw";
      row.final_score = `${h}-${a}`;
      row.outcome_ok = real === m.outcome;
      // L'IA donne parfois deux scores (« 1-0 ou 1-1 ») : trouvé si l'un des deux est le bon.
      row.score_ok = m.score ? m.score.split(/\s*(?:ou|\/|,)\s*/i).some((x) => norm(x) === `${h}-${a}`) : null;
      row.safe_state = safe ? legState(safe, m.home, m.away, live) : null;
      row.advice_state = advice ? legState(advice, m.home, m.away, live) : null;
      row.advice_done = true;
      row.status = "settled";
    } else {
      // Match introuvable ou jamais terminé 2 jours après : impossible à vérifier.
      const age = Date.now() - new Date(`${date}T23:59:00Z`).getTime();
      if (age > 2 * 86400000) {
        row.status = "unverifiable";
        row.advice_done = true;
      }
    }
    done.set(m.id, row);
    updates.push({ ...row, updated_at: new Date().toISOString() });
  }
  for (let i = 0; i < updates.length; i += 200) await db().from("analysis_record").upsert(updates.slice(i, i + 200), { onConflict: "match_id" });
  return [...done.values()].sort((a, b) => b.day.localeCompare(a.day) || a.match.localeCompare(b.match));
}

export function analysisStats(rows: AnalysisRow[]) {
  const s = rows.filter((r) => r.status === "settled");
  const safe = s.filter((r) => r.safe_state === "won" || r.safe_state === "lost");
  return {
    settled: s.length,
    outcomeOk: s.filter((r) => r.outcome_ok).length,
    scoreOk: s.filter((r) => r.score_ok).length,
    safeTotal: safe.length,
    safeOk: safe.filter((r) => r.safe_state === "won").length,
    adviceTotal: s.filter((r) => r.advice_state === "won" || r.advice_state === "lost").length,
    adviceOk: s.filter((r) => r.advice_state === "won").length,
    // Cote moyenne des paris conseillés gagnés : ce qu'ils rapportent vraiment (sans parler d'argent).
    adviceAvgOdds:
      Math.round((s.filter((r) => r.advice_state === "won").reduce((t, r) => t + Number(r.advice_odds ?? 0), 0) / Math.max(1, s.filter((r) => r.advice_state === "won").length)) * 100) / 100,
  };
}
