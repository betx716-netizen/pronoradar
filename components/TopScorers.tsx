"use client";

import type { AnalysisResult, MarketPick } from "@/lib/schemas";
import { Icon } from "./Icon";
import { AddToCoupon } from "./AddToCoupon";
import { PlayerBackdrop } from "./PlayerPhoto";
import { parsePlayer } from "./PlayersPanel";
import { SectionTitle } from "./SectionTitle";
import { TeamLogo } from "./TeamLogo";
import { sameTeam } from "@/lib/live";
import { ScrollRow } from "./ScrollRow";

type Scorer = { r: AnalysisResult; p: MarketPick; player: string; team: string | null };

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Équipe du joueur, retrouvée dans les compositions de l'analyse quand elles existent.
function teamOf(r: AnalysisResult, player: string) {
  const l = r.analysis.lineups;
  if (!l) return null;
  const last = normalize(player).split(/\s+/).pop() ?? "";
  const has = (lu: typeof l.home) => [lu.goalkeeper, ...lu.lines.flat()].some((x) => normalize(x).includes(last));
  return has(l.home) ? r.analysis.match.home : has(l.away) ? r.analysis.match.away : null;
}

function ScorerCard({ s, rank, onOpen }: { s: Scorer; rank: number; onOpen: () => void }) {
  const m = s.r.analysis.match;
  const info = parsePlayer(s.p);
  const team = s.team ?? (info.team && (sameTeam(info.team, m.home) ? m.home : sameTeam(info.team, m.away) ? m.away : null));
  const pct = Math.round(s.p.probability);
  return (
    <article
      className="relative w-44 shrink-0 snap-start overflow-hidden rounded-3xl border border-accent/25 p-3.5 text-white"
      style={{ background: "radial-gradient(120% 80% at 80% 10%, rgba(34,197,94,0.28), transparent 60%), #0d1210" }}
    >
      <PlayerBackdrop name={s.player} sport={m.sport} className="-right-8 bottom-auto top-0 h-[92%] max-w-none opacity-60" />
      {/* Fondu vers le bas : la photo reste visible derrière le nom sans gêner les chiffres. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] bg-gradient-to-t from-[#0d1210] via-[#0d1210]/90 to-transparent" />
      <button onClick={onOpen} className="relative block w-full text-left [text-shadow:0_1px_8px_rgba(0,0,0,0.85)]">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-accent px-2 py-0.5 text-[0.6875rem] font-black text-on-accent">#{rank}</span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-white/95">{team ? <TeamLogo name={team} sport={m.sport} size={26} /> : "⚽"}</span>
        </div>
        <p className="mt-3 line-clamp-2 min-h-[2.5rem] font-display text-xl uppercase leading-none">{s.player}</p>
        <p className="mt-1 truncate text-[0.6875rem] text-white/60">{info.goals !== null ? `${info.goals} b · ${info.assists} pd · ` : ""}{m.home} – {m.away}</p>
        <div className="mt-2 flex items-end justify-between">
          <span className="font-display text-3xl leading-none text-accent">{pct} %</span>
          <span className="text-xs text-white/60">cote {s.p.odds.toFixed(2)}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      </button>
      <div className="relative mt-2.5 flex justify-center">
        <AddToCoupon leg={{ match: `${m.home} – ${m.away}`, competition: m.competition, date: m.date ?? null, pick: s.p }} />
      </div>
    </article>
  );
}

// Compte gratuit : seuls les premiers buteurs sont visibles, les autres sont masqués (environ 70 %).
const FREE_SCORERS = 3;

function LockedCard({ rank, onUnlock }: { rank: number; onUnlock?: () => void }) {
  return (
    <button
      onClick={onUnlock}
      className="relative flex w-44 shrink-0 snap-start flex-col items-center justify-center rounded-3xl border border-dashed border-accent/50 p-3 text-center text-white transition active:scale-95"
      style={{ background: "radial-gradient(120% 80% at 80% 10%, rgba(34,197,94,0.28), transparent 60%), #0d1210" }}
    >
      <span className="absolute left-3 top-3 rounded-full bg-white/15 px-2 py-0.5 text-[0.6875rem] font-black">#{rank}</span>
      <Icon name="lock" className="mb-2 h-8 w-8 text-accent" />
      <p className="font-display text-xl uppercase leading-none">Buteur masqué</p>
      <p className="mt-3 rounded-full bg-accent px-3 py-1 text-[0.75rem] font-bold text-on-accent">Débloquer avec VIP</p>
    </button>
  );
}

/** Carrousel des buteurs (et passeurs) les plus probables d'après les analyses en cours. */
export function TopScorers({
  results,
  onOpen,
  locked = false,
  onUnlock,
}: {
  results: AnalysisResult[];
  onOpen: (r: AnalysisResult) => void;
  locked?: boolean;
  onUnlock?: () => void;
}) {
  const scorers: Scorer[] = results
    .flatMap((r) =>
      (r.picks ?? [])
        .filter((p) => p.category === "buteur" || p.category === "buteur_ou_passeur")
        .map((p) => {
          const player = p.selection.replace(/\s+(buteur|passeur).*$/i, "").trim();
          return { r, p, player, team: teamOf(r, player) };
        }),
    )
    .sort((a, b) => b.p.probability - a.p.probability)
    .filter((x, i, all) => all.findIndex((y) => normalize(y.player) === normalize(x.player)) === i)
    .slice(0, 10);

  if (scorers.length === 0) return null;
  return (
    <section className="mb-7">
      <SectionTitle kicker="⚽ JOUEURS DÉCISIFS" title="Top des buteurs" />
      <ScrollRow className="-mx-4 snap-x snap-mandatory gap-3 px-4 pb-2 sm:mx-0 sm:px-12">
        {scorers.map((s, i) =>
          locked && i >= FREE_SCORERS ? (
            <LockedCard key={`locked-${i}`} rank={i + 1} onUnlock={onUnlock} />
          ) : (
            <ScorerCard key={s.player + s.p.category} s={s} rank={i + 1} onOpen={() => onOpen(s.r)} />
          ),
        )}
      </ScrollRow>
    </section>
  );
}
