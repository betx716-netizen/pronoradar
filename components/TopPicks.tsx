"use client";

import type { AnalysisResult } from "@/lib/schemas";
import { edge, isValueBet } from "@/lib/value";
import { AddToCoupon } from "./AddToCoupon";
import { ScrollRow } from "./ScrollRow";
import { SectionTitle } from "./SectionTitle";
import { TeamLogo } from "./TeamLogo";

/** Bandeau défilant des meilleurs paris du moment : value bets d'abord, puis les plus probables à cote intéressante. */
export function TopPicks({ results, onOpen }: { results: AnalysisResult[]; onOpen: (r: AnalysisResult) => void }) {
  const items = results
    .flatMap((r) =>
      (r.picks ?? [])
        .filter((p) => p.odds >= 1.3 && p.probability >= 45)
        .map((p) => ({ r, p, score: (isValueBet(p) ? 100 : 0) + (edge(p) ?? 0) + p.probability * Math.log(p.odds) })),
    )
    .sort((a, b) => b.score - a.score)
    // Un seul pari par match dans le bandeau.
    .filter((x, i, all) => all.findIndex((y) => y.r === x.r) === i)
    .slice(0, 10);

  if (items.length === 0) return null;

  return (
    <section className="mb-7">
      <SectionTitle kicker="🔥 SÉLECTION DE L'IA" title="Meilleurs paris du moment" hint="Touche un match pour l'analyse" />
      <ScrollRow className="-mx-4 snap-x snap-mandatory gap-3 px-4 pb-2 sm:mx-0 sm:px-12">
        {items.map(({ r, p }) => {
          const m = r.analysis.match;
          const match = `${m.home} – ${m.away}`;
          const value = isValueBet(p);
          const pct = Math.round(p.probability);
          return (
            <article
              key={match}
              className={`fade-in relative w-[17rem] shrink-0 snap-start rounded-3xl border p-4 ${value ? "border-accent/60 bg-gradient-to-br from-accent-soft to-surface" : "border-border bg-surface"}`}
            >
              <button onClick={() => onOpen(r)} className="block w-full text-left">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[0.6875rem] font-bold uppercase tracking-wide text-muted">{m.competition}</p>
                  {value && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[0.625rem] font-black text-on-accent">VALUE +{edge(p)!.toFixed(0)} %</span>}
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {[m.home, m.away].map((t) => (
                      <p key={t} className="flex items-center gap-2 truncate text-sm font-bold">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/95">
                          <TeamLogo name={t} sport={m.sport} size={18} />
                        </span>
                        <span className="truncate">{t}</span>
                      </p>
                    ))}
                  </div>
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--accent) 0 ${pct}%, var(--surface-3) 0)` }}>
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-surface text-xs font-extrabold">{pct} %</span>
                  </div>
                </div>
              </button>
              <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{p.selection}</p>
                  <p className="text-xs text-muted">Cote {p.odds.toFixed(2)}</p>
                </div>
                <AddToCoupon leg={{ match, competition: m.competition, date: m.date ?? null, pick: p }} />
              </div>
            </article>
          );
        })}
      </ScrollRow>
    </section>
  );
}
