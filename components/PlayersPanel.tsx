"use client";

import type { CouponLeg } from "@/lib/coupon";
import { CATEGORY_LABELS } from "@/lib/coupon";
import { sameTeam } from "@/lib/live";
import type { MarketPick } from "@/lib/schemas";
import { AddToCoupon } from "./AddToCoupon";
import { PlayerBackdrop } from "./PlayerPhoto";
import { TeamLogo } from "./TeamLogo";

const CATS = ["buteur", "buteur_ou_passeur", "passeur", "premier_but"];

// La justification d'un pari joueur commence par « Équipe · 9 b · 6 pd · raison » (consigne donnée à l'IA).
export function parsePlayer(p: MarketPick) {
  const m = p.reasoning.match(/^\s*([^·]{2,40}?)\s*·\s*(?:(\d+)\s*b\s*·\s*(\d+)\s*pd\s*·?)?\s*([\s\S]*)$/);
  return m ? { team: m[1].trim(), goals: m[2] ?? null, assists: m[3] ?? null, why: m[4].trim() } : { team: null, goals: null, assists: null, why: p.reasoning };
}
const playerName = (p: MarketPick) => p.selection.replace(/\s+(buteur|passeur|marque ou fait une passe|buteur ou passeur|marque le premier but|premier buteur).*$/i, "").trim();

/** Onglet Joueurs : buteurs et passeurs probables, rangés par équipe, avec buts et passes de la saison. */
export function PlayersPanel({ picks, home, away, sport, toLeg }: { picks: MarketPick[]; home: string; away: string; sport: string; toLeg: (p: MarketPick) => CouponLeg }) {
  const list = picks.filter((p) => CATS.includes(p.category)).map((p) => ({ p, ...parsePlayer(p) }));
  const side = (t: string | null) => (t && sameTeam(t, home) ? "home" : t && sameTeam(t, away) ? "away" : null);
  const groups: [string, typeof list][] = [
    [home, list.filter((x) => side(x.team) === "home")],
    [away, list.filter((x) => side(x.team) === "away")],
    ["Autres joueurs", list.filter((x) => !side(x.team))],
  ];
  return (
    <div className="space-y-4">
      {groups
        .filter(([, l]) => l.length)
        .map(([team, l]) => {
          const best = Math.max(...l.map((x) => x.p.probability));
          return (
            <section key={team} className="rounded-2xl border border-border bg-surface p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
                {team !== "Autres joueurs" && <TeamLogo name={team} sport={sport} size={22} />}
                {team}
              </h3>
              <ul className="space-y-3">
                {[...l]
                  .sort((a, b) => b.p.probability - a.p.probability)
                  .map((x) => (
                    <li key={x.p.selection} className="relative -mx-2 overflow-hidden rounded-2xl px-2 py-1.5">
                      <PlayerBackdrop name={playerName(x.p)} sport={sport} side="left" className="opacity-30" />
                      <div className="relative flex min-h-12 items-center gap-3 pl-1">
                        <div className="min-w-0 flex-1">
                          <p className={`truncate font-bold ${x.p.probability === best ? "text-accent" : ""}`}>{playerName(x.p)}</p>
                          <p className="text-xs text-muted">
                            {CATEGORY_LABELS[x.p.category as keyof typeof CATEGORY_LABELS]}
                            {x.goals !== null && ` · ${x.goals} b · ${x.assists} pd cette saison`}
                            {` · cote ${x.p.odds.toFixed(2)}`}
                          </p>
                        </div>
                        <span className="font-display text-2xl tabular-nums">{Math.round(x.p.probability)} %</span>
                        <AddToCoupon leg={toLeg(x.p)} />
                      </div>
                      <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                        <div className={`h-full rounded-full ${x.p.probability === best ? "bg-accent" : "bg-muted/50"}`} style={{ width: `${x.p.probability}%` }} />
                      </div>
                      {x.why && <p className="relative mt-1 text-xs text-muted">{x.why}</p>}
                    </li>
                  ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
}
