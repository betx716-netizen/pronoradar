import { z } from "zod";

export const SportSchema = z.enum(["football", "tennis", "hockey", "basketball"]);
export type Sport = z.infer<typeof SportSchema>;

// "home" = équipe à domicile / joueur 1, "away" = équipe à l'extérieur / joueur 2.
// "draw" n'existe qu'au football.
export const OutcomeSchema = z.enum(["home", "draw", "away"]);
export type Outcome = z.infer<typeof OutcomeSchema>;

export const SourceTypeSchema = z.enum([
  "bookmaker",
  "exchange",
  "stats_model",
  "tipster",
  "media",
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const SourceSchema = z.object({
  name: z.string().describe("Nom du site ou de l'auteur (ex : Forebet, L'Équipe, Betclic)"),
  url: z.string().describe("URL de la page où le pronostic a été trouvé, ou chaîne vide si inconnue"),
  type: SourceTypeSchema,
  pick: z
    .enum(["home", "draw", "away", "none"])
    .describe("Issue principale pronostiquée par la source ; 'none' si elle ne tranche pas"),
  prob_home: z.number().nullable().describe("Probabilité en % donnée par la source, sinon null"),
  prob_draw: z.number().nullable(),
  prob_away: z.number().nullable(),
  odds_home: z.number().nullable().describe("Cote décimale, uniquement pour bookmaker/exchange"),
  odds_draw: z.number().nullable(),
  odds_away: z.number().nullable(),
  other_tips: z
    .array(z.string())
    .describe("Autres pronostics de la source (score exact, buts, sets, jeux…)"),
  reasoning: z.string().describe("Résumé en une ou deux phrases de l'argument de la source"),
  published: z.string().nullable().describe("Date de publication si connue"),
});
export type Source = z.infer<typeof SourceSchema>;

export const MarketCategorySchema = z.enum([
  "resultat",
  "double_chance",
  "buts",
  "les_deux_marquent",
  "corners",
  "fautes",
  "cartons",
  "sets",
  "jeux",
  "rembourse",
  "mi_temps",
  "mi_temps_fin",
  "handicap",
  "score_exact",
  "buts_equipe",
  "resultat_buts",
  "resultat_btts",
  "tirs_cadres",
  "hors_jeu",
  "premier_set",
  "handicap_jeux",
  "score_sets",
  "tie_break",
  "buteur",
  "passeur",
  "buteur_ou_passeur",
  "buts_1re_mt",
  "mi_temps_prolifique",
  "sans_encaisser",
  "ecart",
  "marque_deux_mt",
  "gagne_une_mt",
  "premier_but",
  "pair_impair",
  "penalty",
  "carton_rouge",
  "aces",
  "doubles_fautes",
  "btts_periodes",
  "buts_periode",
  "marque_chaque_periode",
  "points",
  "points_equipe",
  "points_joueur",
]);
export type MarketCategory = z.infer<typeof MarketCategorySchema>;

// Estimation de l'IA pour un marché secondaire (buts, corners, fautes…).
export const MarketEstimateSchema = z.object({
  category: MarketCategorySchema,
  selection: z.string().describe("Pari précis, ex : 'Plus de 2,5 buts', 'Moins de 9,5 corners', 'Plus de 22,5 fautes'"),
  probability: z.number().describe("Probabilité estimée en % que ce pari soit gagnant"),
  expected_value: z.number().nullable().describe("Nombre moyen attendu (buts, corners, fautes, cartons…) si pertinent"),
  reasoning: z.string().describe("Justification courte : moyennes des équipes, style de jeu, arbitre…"),
  reliability: z
    .enum(["fiable", "moyenne", "fragile"])
    .describe("Solidité de l'estimation : fiable (données solides), moyenne, fragile (peu de données ou forte variance)"),
});
export type MarketEstimate = z.infer<typeof MarketEstimateSchema>;

// Composition probable d'une équipe : formation et joueurs ligne par ligne.
export const LineupSchema = z.object({
  formation: z.string().describe("Système de jeu, ex : '4-3-3', '4-4-2', '3-5-2'"),
  goalkeeper: z.string().describe("Gardien titulaire probable, au format « numéro nom », ex : '1 Gianluigi Donnarumma'"),
  lines: z
    .array(z.array(z.string()))
    .describe(
      "Joueurs de champ ligne par ligne, de la défense à l'attaque, de gauche à droite (ex. 4-3-3 : [[4 défenseurs], [3 milieux], [3 attaquants]]), chacun au format « numéro nom », ex : '10 Ousmane Dembélé'",
    ),
  kit: z
    .object({ shirt: z.string().describe("Couleur principale du maillot, en hexadécimal, ex : '#004170'"), detail: z.string().describe("Couleur secondaire (manches, bandes), en hexadécimal") })
    .nullable()
    .describe("Couleurs du maillot que l'équipe porte habituellement"),
  doubts: z.array(z.string()).describe("Joueurs incertains ou absents notables"),
  status: z.enum(["officielle", "probable"]).describe("officielle si le onze de départ a été annoncé par le club, sinon probable"),
  source: z.string().describe("Site où cette composition a été trouvée (ex : 'L'Équipe', 'site officiel du club'), jamais vide"),
});
export type Lineup = z.infer<typeof LineupSchema>;

export const PastGameSchema = z.object({
  date: z.string().nullable().describe("AAAA-MM-JJ"),
  home: z.string(),
  away: z.string(),
  score: z.string().describe("Ex : '2-1' (buts domicile-extérieur)"),
  competition: z.string().nullable(),
});
export type PastGame = z.infer<typeof PastGameSchema>;

export const AnalysisSchema = z.object({
  match: z.object({
    sport: SportSchema,
    competition: z.string(),
    home: z.string().describe("Équipe à domicile ou joueur 1"),
    away: z.string().describe("Équipe à l'extérieur ou joueur 2"),
    date: z.string().nullable(),
    venue_or_surface: z.string().nullable().describe("Stade (football) ou surface (tennis)"),
  }),
  sources: z.array(SourceSchema),
  secondary_trends: z
    .array(
      z.object({
        market: z.string().describe("Ex : 'Plus de 2,5 buts', 'Les deux équipes marquent', 'Match en 3 sets'"),
        verdict: z.string().describe("Ce qui ressort, ex : 'Oui pour 6 sources sur 8'"),
        sources_count: z.number(),
      }),
    )
    .describe("Tendances sur les marchés secondaires, quand plusieurs sources en parlent"),
  context: z.object({
    form_home: z.string(),
    form_away: z.string(),
    absences: z.array(z.string()).describe("Blessés, suspendus, incertains"),
    head_to_head: z.string(),
    key_facts: z.array(z.string()).describe("Statistiques et faits marquants"),
    recent_home: z
      .array(PastGameSchema)
      .describe("Football : les 5 derniers matchs joués par l'équipe à domicile, du plus récent au plus ancien ; vide si inconnus")
      .optional(),
    recent_away: z.array(PastGameSchema).describe("Idem pour l'équipe à l'extérieur").optional(),
    h2h_games: z
      .array(PastGameSchema)
      .describe("Les 5 dernières confrontations directes entre les deux, du plus récent au plus ancien ; vide si inconnues")
      .optional(),
  }),
  ai_analysis: z.object({
    prob_home: z.number().describe("Probabilité en % estimée par l'IA"),
    prob_draw: z.number().describe("0 au tennis"),
    prob_away: z.number(),
    predicted_outcome: OutcomeSchema,
    score_prediction: z.string().describe("Score (football) ou sets (tennis) le plus probable"),
    confidence: z.enum(["faible", "moyenne", "élevée"]),
    key_factors: z.array(z.string()),
    risks: z.array(z.string()).describe("Ce qui pourrait faire mentir le pronostic"),
    consensus_comment: z
      .string()
      .describe("Ce qui ressort des pronostics recensés et où l'IA est d'accord ou non avec eux"),
    summary: z.string().describe("Synthèse finale en un paragraphe"),
  }),
  lineups: z
    .object({ home: LineupSchema, away: LineupSchema })
    .nullable()
    .describe("Compositions probables des deux équipes (football), null si introuvables ou au tennis"),
  markets: z
    .array(MarketEstimateSchema)
    .describe(
      "Football : nombre de buts (plus/moins 1,5, 2,5 et 3,5), les deux équipes marquent, corners (plus/moins 8,5 à 10,5), fautes (plus/moins 20,5 à 24,5), cartons (plus/moins 3,5 ou 4,5), résultat à la mi-temps (mi_temps), mi-temps/fin de match (mi_temps_fin), handicap européen ou asiatique (handicap), 2 ou 3 scores exacts les plus probables (score_exact), buts de chaque équipe (buts_equipe, ex : 'PSG plus de 1,5 buts'), résultat + plus/moins 2,5 buts (resultat_buts), résultat + les deux marquent (resultat_btts), tirs cadrés (tirs_cadres), hors-jeu (hors_jeu), les 3 buteurs les plus probables, une ligne par joueur (buteur, ex : 'Kylian Mbappé buteur'), avec sa probabilité de marquer au moins un but ; les 2 passeurs décisifs les plus probables (passeur, ex : 'Ousmane Dembélé passeur décisif') ; et les 2 joueurs les plus probables pour « buteur ou passeur décisif » (buteur_ou_passeur) ; buts en 1re mi-temps (buts_1re_mt, ex : 'Plus de 0,5 but en 1re mi-temps'), mi-temps la plus prolifique (mi_temps_prolifique, ex : '2e mi-temps la plus prolifique'), victoire ou match sans encaisser (sans_encaisser, ex : 'PSG ne prend pas de but'), écart de buts (ecart, ex : 'PSG gagne par 2 buts d\'écart ou plus'), équipe qui marque dans les deux mi-temps (marque_deux_mt), équipe qui gagne au moins une mi-temps (gagne_une_mt), équipe qui marque le premier but (premier_but), nombre de buts pair ou impair (pair_impair), penalty dans le match (penalty, oui/non), carton rouge (carton_rouge, oui/non). Tennis : nombre de sets, nombre de jeux, vainqueur du 1er set (premier_set), handicap jeux (handicap_jeux), score exact en sets (score_sets), au moins un tie-break (tie_break), aces (aces, ex : 'Plus de 12,5 aces'), doubles fautes (doubles_fautes). Hockey (NHL) : vainqueur prolongation comprise (resultat), total de buts (buts, ex : 'Plus de 5,5 buts'), puck line (handicap, ex : 'Toronto -1,5'), les deux équipes marquent dans chaque période ou dans une période donnée (btts_periodes, ex : 'Les deux équipes marquent dans chaque période', 'Les deux équipes marquent en 2e période'), buts dans une période (buts_periode, ex : 'Plus de 1,5 buts en 1re période'), équipe qui marque dans chaque période (marque_chaque_periode, ex : 'Toronto marque dans chaque période'), les 4 ou 5 buteurs les plus en forme (buteur, ex : 'Auston Matthews buteur'), et 'X marque ou fait une passe' (buteur_ou_passeur). Une ligne par pari, en choisissant le côté le plus probable.",
    ),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export const FixturesSchema = z.object({
  fixtures: z.array(
    z.object({
      home: z.string().describe("Équipe à domicile ou joueur 1"),
      away: z.string().describe("Équipe à l'extérieur ou joueur 2"),
      competition: z.string(),
      date: z.string().describe("Date au format AAAA-MM-JJ"),
      time: z.string().nullable().describe("Heure de Paris HH:MM si connue"),
      stage: z.string().nullable().describe("Journée, tour, phase…"),
    }),
  ),
});

// Résumé des cotes d'un match (moyenne des bookmakers, marge incluse).
export const OddsSummarySchema = z.object({
  bookmakers: z.number(),
  home: z.number(),
  draw: z.number().nullable(),
  away: z.number(),
  exchange: z
    .object({ name: z.string(), home: z.number(), draw: z.number().nullable(), away: z.number() })
    .nullable(),
  // Ligne de buts (ou de jeux au tennis) la plus proposée, avec les cotes moyennes plus / moins.
  totals: z.object({ point: z.number(), over: z.number(), under: z.number() }).nullable().optional(),
  // Identifiants The Odds API du match : servent à aller chercher les autres marchés (lignes de buts, les deux marquent…).
  eventId: z.string().nullable().optional(),
  sportKey: z.string().nullable().optional(),
});
export type OddsSummary = z.infer<typeof OddsSummarySchema>;

// Un match à analyser, avec les identifiants des API qui le connaissent.
export const FixtureSchema = FixturesSchema.shape.fixtures.element.extend({
  odds: OddsSummarySchema.nullable().optional(),
  apiFootballId: z.number().nullable().optional(),
});
export type Fixture = z.infer<typeof FixtureSchema>;

export const AnalysisModeSchema = z.enum(["rapide", "complete"]);
export type AnalysisMode = z.infer<typeof AnalysisModeSchema>;

export const AnalyzeRequestSchema = z.object({
  sport: SportSchema,
  mode: AnalysisModeSchema.optional().default("complete"),
  home: z.string().trim().min(2).max(80),
  away: z.string().trim().min(2).max(80),
  competition: z.string().trim().max(80).optional().default(""),
  date: z.string().trim().max(40).optional().default(""),
  odds: OddsSummarySchema.nullable().optional(),
  apiFootballId: z.number().nullable().optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const FixturesRequestSchema = z.object({
  sport: SportSchema,
  competition: z.string().trim().min(2).max(80),
});

// Consommation des quotas gratuits : affichée pour surveiller les limites.
export type Usage = {
  geminiRequests: number;
  webSearches: number;
  oddsRequestsRemaining: number | null;
  apiFootballRequestsRemaining: number | null;
};

export type ConsultedPage = { title: string; url: string };

export type AnalysisResult = {
  analysis: Analysis;
  consensus: import("./consensus").Consensus;
  consultedPages: ConsultedPage[];
  usage: Usage;
  createdAt: string;
  mode?: AnalysisMode;
  picks?: MarketPick[]; // tous les paris proposés pour ce match, prêts pour le coupon
  engine?: "ia" | "calcul"; // "calcul" : sans Gemini, à partir des cotes et d'API-Football
  notice?: string; // explique pourquoi l'analyse a été calculée sans IA (quota Gemini atteint…)
  offline?: boolean; // rédigée sans recherche web : actualité (entraîneurs, effectifs, absences) non vérifiée
  demo?: boolean;
};

// Un pari proposé, avec sa probabilité et la cote (bookmaker si connue, sinon cote juste estimée).
export type MarketPick = {
  category: MarketCategory;
  selection: string;
  probability: number;
  odds: number;
  oddsSource: "bookmaker" | "estimée";
  basis: "cotes" | "cotes + IA" | "estimation IA" | "calcul";
  reasoning: string;
  reliability?: "fiable" | "moyenne" | "fragile";
};

// Services configurés sur le serveur (clés présentes).
export type ServicesStatus = { gemini: boolean; odds: boolean; apiFootball: boolean; demo: boolean; backupAI?: boolean; backupSearch?: boolean; statsLimited?: boolean };

// Événements envoyés au navigateur pendant l'analyse (une ligne JSON par événement).
export type StreamEvent =
  | { type: "progress"; message: string }
  | { type: "result"; data: unknown }
  | { type: "error"; message: string; code?: "quota" };
