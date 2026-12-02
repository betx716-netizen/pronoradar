// Taux de réussite RÉELS par type de pari, recalculés chaque semaine à partir des matchs joués (bilan public).
// Ils remplacent la chance annoncée par l'IA pour choisir « le pari conseillé ».
import { bucketOf, familyOf } from "./families";
import type { MarketPick } from "./schemas";
import { legState } from "./settle";
import { db, supabaseConfigured } from "./supabase";

export type { Calibration } from "./families";
import type { Calibration } from "./families";

const KEY = "advice_calibration";
let cache: { at: number; value: Calibration | null } | null = null;

export async function loadCalibration(): Promise<Calibration | null> {
  if (cache && Date.now() - cache.at < 3600_000) return cache.value;
  if (!supabaseConfigured()) return null;
  const { data } = await db().from("app_settings").select("value").eq("key", KEY).maybeSingle();
  cache = { at: Date.now(), value: (data?.value as Calibration) ?? null };
  return cache.value;
}

/** Recalcule les taux à partir de tous les matchs de football réglés. À lancer au plus une fois par semaine. */
export async function refreshCalibration(force = false): Promise<Calibration | null> {
  const current = await loadCalibration();
  if (!force && current && Date.now() - new Date(current.at).getTime() < 7 * 86400000) return current;
  const { data: rows } = await db()
    .from("analysis_record")
    .select("match_id, final_score")
    .eq("status", "settled");
  const scores = new Map((rows ?? []).map((r) => [r.match_id as string, r.final_score as string]));
  const ids = [...scores.keys()];
  const tally = new Map<string, { n: number; won: number }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await db()
      .from("daily_matches")
      .select("id, home:fixture->>home, away:fixture->>away, sport:fixture->>sport, picks:result->picks")
      .in("id", ids.slice(i, i + 100));
    for (const m of (data ?? []) as { id: string; home: string; away: string; sport: string; picks: MarketPick[] | null }[]) {
      if (m.sport !== "football") continue;
      const [h, a] = (scores.get(m.id) ?? "").split("-").map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(a)) continue;
      const live = { homeScore: h, awayScore: a, state: "post" } as Parameters<typeof legState>[3];
      for (const p of m.picks ?? []) {
        const fam = familyOf(p);
        const b = bucketOf(p.probability);
        if (!fam || !b) continue;
        const st = legState(p, m.home, m.away, live);
        if (st !== "won" && st !== "lost") continue;
        const k = `${fam}|${b}`;
        const t = tally.get(k) ?? { n: 0, won: 0 };
        t.n++;
        if (st === "won") t.won++;
        tally.set(k, t);
      }
    }
  }
  const segments: Calibration["segments"] = {};
  for (const [k, t] of tally) if (t.n >= 40) segments[k] = { n: t.n, real: Math.round((t.won / t.n) * 100) };
  const value: Calibration = { at: new Date().toISOString(), segments };
  await db().from("app_settings").upsert({ key: KEY, value, updated_at: new Date().toISOString() });
  cache = { at: Date.now(), value };
  return value;
}
