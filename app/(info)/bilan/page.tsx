import type { Metadata } from "next";
import { analysisStats, loadAnalysisRecord, type AnalysisRow } from "@/lib/analysisRecord";
import { RECORD_START } from "@/lib/record";

export const revalidate = 1800; // recalculé au plus toutes les 30 minutes

export const metadata: Metadata = {
  title: "Bilan public des analyses de l'IA",
  description: "Chaque analyse publiée par l'IA de PronoRadar, vérifiée après le match : pronostic principal, score exact et pari le plus sûr. Rien n'est effacé.",
  alternates: { canonical: "/bilan" },
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const mark = (ok: boolean | null | undefined) => (ok === true ? <span className="font-bold text-success">✓</span> : ok === false ? <span className="font-bold text-danger">✗</span> : <span className="text-muted">–</span>);

export default async function RecordPage() {
  const rows = await loadAnalysisRecord().catch(() => [] as AnalysisRow[]);
  const st = analysisStats(rows);
  // Seuls les matchs terminés sont montrés : avant, ce serait donner gratuitement les analyses VIP du jour.
  const settled = rows.filter((r) => r.status === "settled");
  const days = [...new Set(settled.map((r) => r.day))];
  const waiting = rows.filter((r) => r.status === "pending").length;

  return (
    <>
      <h1>Bilan public de l&apos;IA</h1>
      <p>
        Chaque match analysé par l&apos;IA est vérifié automatiquement après le coup de sifflet final, <strong>juste ou faux</strong>. Rien n&apos;est
        effacé. Bilan tenu depuis le {dayLabel(RECORD_START)}.
      </p>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          ["Pari conseillé gagné", st.adviceOk, st.adviceTotal, `Le pari conseillé de chaque analyse · cote moyenne ${st.adviceAvgOdds.toFixed(2)}`],
          ["Pronostic principal juste", st.outcomeOk, st.settled, "Victoire ou nul annoncé par l'IA"],
          ["Pari le plus sûr gagné", st.safeOk, st.safeTotal, "Le pari le plus probable de chaque analyse"],
          ["Score exact trouvé", st.scoreOk, st.settled, "Le score prédit, au but près"],
        ].map(([label, ok, total, hint]) => (
          <div key={label as string} className="rounded-2xl bg-surface p-4">
            <p className="font-display text-4xl leading-none text-accent">{pct(ok as number, total as number)} %</p>
            <p className="mt-1 text-sm font-semibold">{label}</p>
            <p className="text-xs text-muted">
              {ok}/{total} · {hint}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs">
        {st.settled} matchs vérifiés{waiting ? `, ${waiting} en attente de résultat` : ""}. Une analyse aide à décider : aucun pronostic n&apos;est sûr.
      </p>

      <h2>Jour par jour</h2>
      {days.length === 0 && <p>Les premiers résultats apparaîtront dès la fin des matchs analysés.</p>}
      <div className="space-y-5">
        {days.map((day) => {
          const list = settled.filter((r) => r.day === day);
          const ok = list.filter((r) => r.outcome_ok).length;
          return (
            <section key={day}>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="m-0 capitalize">{dayLabel(day)}</h3>
                <span className="text-sm text-muted">
                  {ok}/{list.length} pronostics justes
                </span>
              </div>
              <div className="overflow-hidden rounded-2xl bg-surface text-sm">
                <table className="w-full">
                  <thead className="bg-surface-2 text-left text-xs text-muted">
                    <tr>
                      <th className="px-3 py-2">Match</th>
                      <th className="px-2 py-2 text-center">Prono</th>
                      <th className="px-2 py-2 text-center">Score</th>
                      <th className="px-2 py-2 text-center">Conseil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {list.map((r) => (
                      <tr key={r.match_id}>
                        <td className="px-3 py-2">
                          <p className="font-semibold">
                            {r.match} <span className="text-muted">({r.final_score})</span>
                          </p>
                          <p className="text-xs text-muted">
                            {r.predicted}
                            {r.predicted_score ? ` · prédit ${r.predicted_score}` : ""}
                            {r.advice_pick ? ` · conseil : ${r.advice_pick} (${Number(r.advice_odds).toFixed(2)})` : ""}
                          </p>
                        </td>
                        <td className="px-2 py-2 text-center">{mark(r.outcome_ok)}</td>
                        <td className="px-2 py-2 text-center">{mark(r.score_ok)}</td>
                        <td className="px-2 py-2 text-center">{mark(r.advice_state === "won" ? true : r.advice_state === "lost" ? false : null)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
