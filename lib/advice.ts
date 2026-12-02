// « Le pari conseillé » de PronoRadar : un seul pari par analyse, choisi d'après CE QUI A RÉELLEMENT GAGNÉ.
// La chance annoncée par l'IA est remplacée par le taux de réussite réel de ce type de pari dans notre historique
// (bilan public, matchs de football joués depuis le 28/10/2026, recalculé le 02/12/2026).
import type { MarketPick } from "./schemas";

type Segment = { test: (p: MarketPick, s: string) => boolean; min: number; max: number; real: number };

// Réussite réelle constatée par type de pari et par tranche de chance annoncée (au moins 50 matchs par ligne).
const HISTORY: Segment[] = [
  { test: (p, s) => p.category === "buts" && /plus de 1[,.]5/.test(s), min: 55, max: 75, real: 81 },
  { test: (p, s) => p.category === "buts" && /plus de 1[,.]5/.test(s), min: 75, max: 101, real: 80 },
  { test: (p, s) => p.category === "buts" && /moins de 3[,.]5/.test(s), min: 65, max: 75, real: 84 },
  { test: (p, s) => p.category === "buts" && /moins de 3[,.]5/.test(s), min: 75, max: 101, real: 69 },
  { test: (p, s) => p.category === "buts" && /plus de 2[,.]5/.test(s), min: 55, max: 75, real: 60 },
  { test: (p) => p.category === "double_chance", min: 75, max: 101, real: 80 },
  { test: (p) => p.category === "double_chance", min: 65, max: 75, real: 74 },
  { test: (p) => p.category === "rembourse", min: 65, max: 75, real: 75 },
  { test: (p) => p.category === "resultat", min: 75, max: 101, real: 79 },
  { test: (p) => p.category === "resultat", min: 65, max: 75, real: 72 },
];

// Types de paris qui ont déçu dans l'historique : jamais conseillés.
//  - les deux équipes marquent : 50 % de réussite seulement, quelle que soit la chance annoncée ;
//  - moins de 2,5 buts annoncé entre 55 et 64 % : 31 % de réussite.
const AVOID = (p: MarketPick, s: string) => p.category === "les_deux_marquent" || (p.category === "buts" && /moins de 2[,.]5/.test(s));

/** Chance réelle d'un pari d'après notre historique, ou null si ce type de pari n'a pas assez d'historique. */
export function realChance(p: MarketPick): number | null {
  const s = p.selection.toLowerCase();
  if (AVOID(p, s)) return null;
  return HISTORY.find((h) => h.test(p, s) && p.probability >= h.min && p.probability < h.max)?.real ?? null;
}

export function advicePick(picks: MarketPick[] | null | undefined): { pick: MarketPick; real: number; alternatives: MarketPick[] } | null {
  const scored = (picks ?? [])
    .filter((p) => p.odds >= 1.25 && p.reliability !== "fragile")
    .map((p) => ({ p, real: realChance(p) }))
    .filter((x): x is { p: MarketPick; real: number } => x.real !== null);
  if (!scored.length) return null;
  // Espérance de gain avec la chance RÉELLE (et non celle annoncée) ; petite préférence pour une vraie cote de bookmaker.
  const score = (x: { p: MarketPick; real: number }) => (x.real / 100) * x.p.odds + (x.p.oddsSource === "bookmaker" ? 0.02 : 0);
  const sorted = scored.sort((a, b) => score(b) - score(a));
  const best = sorted[0];
  return { pick: best.p, real: best.real, alternatives: sorted.filter((x) => x.p.category !== best.p.category).slice(0, 2).map((x) => x.p) };
}
