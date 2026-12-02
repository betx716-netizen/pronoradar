// « Le pari conseillé » de PronoRadar : un seul pari par analyse, choisi pour gagner ET rapporter.
// Pas le plus évident (cote 1,10 sans intérêt) ni le plus risqué : le meilleur rapport chance × cote
// parmi les paris solides (60 % et plus), réglables au score final, en évitant les paris sur un joueur.
import type { MarketPick } from "./schemas";
import { isValueBet } from "./value";

const SETTLEABLE = ["resultat", "double_chance", "buts", "les_deux_marquent", "buts_equipe", "handicap", "rembourse", "resultat_buts", "resultat_btts", "sans_encaisser", "mi_temps", "points", "points_equipe"];

export function advicePick(picks: MarketPick[] | null | undefined): { pick: MarketPick; alternatives: MarketPick[] } | null {
  const ok = (picks ?? []).filter((p) => SETTLEABLE.includes(p.category) && p.reliability !== "fragile" && p.odds >= 1.3 && p.probability >= 60);
  if (!ok.length) return null;
  // Espérance de gain (chance × cote), avec un bonus quand notre chance dépasse celle de la cote (value bet).
  const score = (p: MarketPick) => (p.probability / 100) * p.odds + (isValueBet(p) ? 0.05 : 0) + (p.oddsSource === "bookmaker" ? 0.02 : 0);
  const sorted = [...ok].sort((a, b) => score(b) - score(a));
  const pick = sorted[0];
  const alternatives = sorted.filter((p) => p.category !== pick.category).slice(0, 2);
  return { pick, alternatives };
}
