// Familles de paris suivies par le bilan (module sans accès serveur : utilisable dans le navigateur).
import type { MarketPick } from "./schemas";

export type Calibration = { at: string; segments: Record<string, { n: number; real: number }> };

/** Famille d'un pari : « buts|plus|1.5 », « double_chance », « les_deux_marquent|oui »… (null si non suivi). */
export function familyOf(p: MarketPick): string | null {
  const s = p.selection.toLowerCase();
  if (p.category === "buts") {
    const m = s.match(/(plus|moins) de (\d+)[,.](\d)/);
    return m ? `buts|${m[1]}|${m[2]}.${m[3]}` : null;
  }
  if (p.category === "les_deux_marquent") return `btts|${/non/.test(s) ? "non" : "oui"}`;
  if (["double_chance", "rembourse", "resultat"].includes(p.category)) return p.category;
  return null;
}
export const bucketOf = (prob: number) => (prob >= 75 ? "75+" : prob >= 65 ? "65-74" : prob >= 55 ? "55-64" : null);

