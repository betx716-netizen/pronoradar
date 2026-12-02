// « Le pari conseillé » de PronoRadar : un seul pari par analyse, choisi d'après CE QUI A RÉELLEMENT GAGNÉ,
// et uniquement à une VRAIE cote de bookmaker (jamais une cote estimée par l'IA).
// La chance annoncée par l'IA est remplacée par le taux de réussite réel de ce type de pari (lib/calibration.ts,
// recalculé chaque semaine). Sans table à jour, on se sert des chiffres constatés au 02/12/2026.
import { bucketOf, familyOf, type Calibration } from "./families";
import type { MarketPick } from "./schemas";

// Constaté sur ~500 matchs de football (28/10 → 02/12/2026). Remplacé dès que la table hebdomadaire existe.
const FALLBACK: Calibration["segments"] = {
  "buts|plus|1.5|65-74": { n: 170, real: 81 },
  "buts|plus|1.5|75+": { n: 143, real: 80 },
  "buts|moins|3.5|65-74": { n: 49, real: 84 },
  "buts|moins|3.5|75+": { n: 91, real: 69 },
  "buts|plus|2.5|55-64": { n: 166, real: 58 },
  "buts|moins|2.5|55-64": { n: 77, real: 37 },
  "double_chance|75+": { n: 232, real: 80 },
  "double_chance|65-74": { n: 491, real: 74 },
  "rembourse|65-74": { n: 71, real: 75 },
  "resultat|75+": { n: 28, real: 79 },
  "resultat|65-74": { n: 53, real: 72 },
  "btts|oui|55-64": { n: 245, real: 51 },
};

// En dessous de cette réussite réelle, un type de pari n'est jamais conseillé.
const MIN_REAL = 65;

/** Chance réelle d'un pari d'après l'historique, ou null si ce type de pari n'a pas assez d'historique. */
export function realChance(p: MarketPick, cal?: Calibration | null): number | null {
  const fam = familyOf(p);
  const b = bucketOf(p.probability);
  if (!fam || !b) return null;
  const seg = (cal?.segments ?? FALLBACK)[`${fam}|${b}`] ?? (cal ? FALLBACK[`${fam}|${b}`] : undefined);
  return seg ? seg.real : null;
}

export type Advice = { pick: MarketPick; real: number; alternatives: MarketPick[] };

export function advicePick(picks: MarketPick[] | null | undefined, cal?: Calibration | null): Advice | null {
  const scored = (picks ?? [])
    .filter((p) => p.oddsSource === "bookmaker" && p.odds >= 1.25 && p.reliability !== "fragile")
    .map((p) => ({ p, real: realChance(p, cal) }))
    .filter((x): x is { p: MarketPick; real: number } => x.real !== null && x.real >= MIN_REAL);
  if (!scored.length) return null;
  // Espérance de gain avec la chance RÉELLE et la cote RÉELLE.
  const sorted = scored.sort((a, b) => (b.real / 100) * b.p.odds - (a.real / 100) * a.p.odds);
  const best = sorted[0];
  return { pick: best.p, real: best.real, alternatives: sorted.filter((x) => x.p.category !== best.p.category).slice(0, 2).map((x) => x.p) };
}
