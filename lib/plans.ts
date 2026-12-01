// Offres et limites de l'accès gratuit. Partagé par le serveur (contrôle d'accès) et l'interface (affichage).
// Pour changer un prix ou une durée, il suffit de modifier ce fichier. CinetPay exige un montant multiple de 5.

export type PlanId = "semaine" | "mois";

export type Plan = {
  id: PlanId;
  label: string;
  days: number;
  price: number; // FCFA
  perDay: string;
  badge?: string;
};

export const PLANS: Plan[] = [
  { id: "semaine", label: "1 semaine", days: 7, price: 3500, perDay: "500 F / jour" },
  { id: "mois", label: "1 mois", days: 30, price: 10000, perDay: "≈ 333 F / jour", badge: "Le plus choisi" },
];

export const findPlan = (id: string) => PLANS.find((p) => p.id === id) ?? null;

// Ce que voit un visiteur gratuit : le coupon le plus sûr du jour et le pronostic principal de quelques matchs.
export const FREE_COUPONS = ["x2"] as const;
export const FREE_MATCH_TIPS = 3;
// Compte gratuit connecté : analyses qu'il peut lancer lui-même chaque jour (voir lib/user.ts).
export const FREE_ANALYSES_LABEL = "1 analyse gratuite par jour";

export const PREMIUM_PERKS = [
  "Tous les matchs disponibles débloqués : tu choisis ceux que tu veux analyser",
  "Score exact, buteurs probables, probabilités et scénarios",
  "Jusqu'à 15 analyses par jour, sur tous les matchs disponibles (gratuit : 1 par jour)",
  "Compose ton propre coupon à partir des analyses",
  "Analyse en direct pendant les matchs",
];

export const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} F`;

// Paiement manuel : le client envoie le montant sur ce numéro, puis saisit la référence reçue par SMS.
export const MANUAL_PAYMENT = {
  number: "07 59 35 86 62",
  whatsapp: "2250759358662",
  methods: [
    { id: "wave", label: "Wave", hint: "Ouvre Wave, touche « Envoyer », saisis le numéro et le montant." },
    { id: "orange", label: "Orange Money", hint: "Compose le #144#, choisis le transfert d'argent, saisis le numéro et le montant." },
  ],
} as const;
export type ManualMethod = (typeof MANUAL_PAYMENT.methods)[number]["id"];
