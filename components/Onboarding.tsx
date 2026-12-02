"use client";

import { useEffect, useState } from "react";
import { INFO_PAGES } from "@/lib/legal";
import { LoginForm } from "./app/LoginForm";
import { LeagueLogo } from "./LeagueLogo";
import { TeamLogo } from "./TeamLogo";

// Parcours d'arrivée façon « quiz » : accueil avec les vrais résultats de l'IA, équipes favorites, championnats,
// analyse automatique, aperçu flouté de son analyse, création du compte. Après l'inscription, l'app ouvre le paiement VIP.
export const PREFS_KEY = "pronoradar.prefs";
export const PAYWALL_FLAG = "pronoradar.onboardPaywall";
export type Prefs = { teams: string[]; leagues: string[]; auto: boolean };

export function loadPrefs(): Prefs | null {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
    return p && Array.isArray(p.teams) && Array.isArray(p.leagues) ? p : null;
  } catch {
    return null;
  }
}

const POPULAR = ["Real Madrid", "Barcelona", "Paris Saint-Germain", "Liverpool", "Manchester City", "Manchester United", "Arsenal", "Chelsea", "Bayern Munich"];
const SHORT: Record<string, string> = { Barcelona: "FC Barcelone", "Paris Saint-Germain": "PSG", "Manchester City": "Man City", "Manchester United": "Man United", "Bayern Munich": "Bayern" };
const LEAGUES = ["Premier League", "Ligue 1", "LaLiga", "Ligue des Champions", "Serie A", "Bundesliga", "Ligue Europa", "Liga Portugal", "Coupe de France", "NHL"];

type Showcase = {
  accounts: number | null;
  week: { won: number; settled: number };
  wins: { match: string; competition: string; selection: string; score: string | null }[];
  matches?: { home: string; away: string; competition: string; time: string | null; sport: string }[];
};

const STEPS = 6;

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [teams, setTeams] = useState<string[]>([]);
  const [leagues, setLeagues] = useState<string[]>([]);
  const [auto, setAuto] = useState(true);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Showcase | null>(null);

  useEffect(() => {
    fetch("/api/showcase")
      .then((r) => r.json())
      .then(setShow)
      .catch(() => {});
    const p = loadPrefs();
    if (p) {
      setTeams(p.teams);
      setLeagues(p.leagues);
      setAuto(p.auto);
    }
  }, []);

  const save = (next: Partial<Prefs> = {}) => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ teams, leagues, auto, ...next }));
    } catch {}
  };
  const go = (n: number) => {
    save();
    setStep(n);
    window.scrollTo(0, 0);
  };
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const addTeam = () => {
    const t = query.trim();
    if (t.length > 1 && !teams.includes(t)) setTeams([...teams, t]);
    setQuery("");
  };
  const rate = show && show.week.settled >= 5 ? Math.round((show.week.won / show.week.settled) * 100) : null;
  // Le vrai match du jour montré à l'avant-dernière étape : celui d'une équipe favorite, sinon d'un championnat choisi, sinon le premier.
  const low = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const plays = (t: string, m: { home: string; away: string }) => [m.home, m.away].some((x) => low(x).includes(low(t)) || low(t).includes(low(x)));
  const list = show?.matches ?? [];
  const real = list.find((m) => teams.some((t) => plays(t, m))) ?? list.find((m) => leagues.some((l) => low(m.competition).includes(low(l)))) ?? list[0] ?? null;
  const mainTeam = teams[0] ?? "ton équipe";

  // Le bouton du bas est rendu hors de l'écran animé (une animation à transform casserait le « fixed »).
  let action: { label: string; onClick: () => void; disabled?: boolean } | null = null;
  const cta = (label: string, onClick: () => void, disabled = false) => {
    action = { label, onClick, disabled };
    return null;
  };
  const bottom = (label: string, onClick: () => void, disabled = false) => (
    <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-bg via-bg/95 to-transparent px-4 pb-5 pt-8">
      <button
        onClick={onClick}
        disabled={disabled}
        className="mx-auto block w-full max-w-md rounded-2xl bg-accent py-4 text-[1.0625rem] font-bold text-on-accent shadow-[0_10px_30px_-10px_var(--accent)] transition active:scale-[0.98] disabled:opacity-40"
      >
        {label}
      </button>
    </div>
  );
  const kicker = (t: string) => <p className="text-[0.6875rem] font-extrabold tracking-[0.2em] text-accent">{t}</p>;
  const title = (t: React.ReactNode) => <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.05]">{t}</h1>;

  return (
    <div className="min-h-dvh bg-[radial-gradient(120%_50%_at_50%_0%,var(--accent-soft),transparent_70%)]">
      <main className="mx-auto max-w-md px-4 pb-36 pt-6">
        {step > 0 && (
          <div className="mb-8 flex items-center gap-3">
            <button onClick={() => setStep(step - 1)} aria-label="Retour" className="text-2xl leading-none text-muted">
              ‹
            </button>
            <div className="h-1.5 flex-1 rounded-full bg-border">
              <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${(step / STEPS) * 100}%` }} />
            </div>
            <span className="text-xs font-bold text-muted">
              {step} / {STEPS}
            </span>
          </div>
        )}

        <div key={step} className="fade-in">
          {step === 0 && (
            <>
              <div className="mb-6 flex items-center justify-between">
                <span className="font-display text-xl font-extrabold">
                  Prono<span className="text-accent">Radar</span>
                </span>
                <button onClick={() => go(5)} className="text-sm font-semibold text-muted underline">
                  J&apos;ai déjà un compte
                </button>
              </div>
              {kicker("IA · FOOTBALL · HOCKEY")}
              {title(
                <>
                  L&apos;IA qui analyse
                  <br />
                  <span className="text-accent">tes matchs.</span>
                </>,
              )}
              <p className="mt-3 text-muted">Score exact, buteurs probables, scénarios du match : une analyse complète, puis c&apos;est toi qui composes ton coupon.</p>
              <div className="relative mt-6 overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-accent-soft to-surface p-5 text-center">
                <span className="absolute left-3 top-3 rounded-full bg-surface px-2 py-0.5 text-[0.625rem] font-bold uppercase tracking-wider text-muted">Exemple</span>
                <p className="text-xs text-muted">Premier League · 21:00</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="flex w-20 flex-col items-center gap-1 text-xs font-bold">
                    <TeamLogo name="Arsenal" size={44} />
                    Arsenal
                  </span>
                  <span className="font-display text-5xl tracking-wider">2-1</span>
                  <span className="flex w-20 flex-col items-center gap-1 text-xs font-bold">
                    <TeamLogo name="Chelsea" size={44} />
                    Chelsea
                  </span>
                </div>
                <span className="mt-3 inline-block rounded-full border border-accent bg-accent-soft px-3 py-1 text-[0.6875rem] font-extrabold text-accent">🏆 VICTOIRE ARSENAL</span>
                <div className="mt-3 flex justify-center gap-2 text-[0.6875rem] font-bold">
                  {["Analyse", "Probabilités", "Joueurs", "Scénarios"].map((t, i) => (
                    <span key={t} className={`rounded-full px-2.5 py-1 ${i === 2 ? "bg-accent text-on-accent" : "bg-surface text-muted"}`}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              {show?.accounts && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-accent/40 px-3 py-1.5 text-sm">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                  <b>{show.accounts.toLocaleString("fr-FR")}</b> <span className="text-muted">parieurs inscrits</span>
                </p>
              )}
              {show && show.wins.length > 0 && (
                <div className="mt-6">
                  <p className="mb-2 text-sm font-semibold text-muted">Dernières sélections de l&apos;IA validées :</p>
                  <div className="space-y-2">
                    {show.wins.map((w) => (
                      <div key={w.match + w.selection} className="rounded-2xl border border-border bg-surface p-3.5">
                        <div className="flex items-center justify-between gap-2 text-[0.9375rem] font-bold">
                          <span className="truncate">{w.match}</span>
                          <span className="shrink-0 text-accent">✓ {w.score ?? ""}</span>
                        </div>
                        <p className="text-sm text-muted">
                          {w.selection} · {w.competition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {rate !== null && (
                <div className="mt-3 flex items-center justify-between rounded-2xl border border-border bg-surface p-3.5">
                  <span className="text-sm text-muted">Sélections justes sur 7 jours</span>
                  <b className="text-xl text-accent">{rate} %</b>
                </div>
              )}
              <ul className="mt-6 space-y-2 text-[0.9375rem]">
                {["Score exact prédit et indice de confiance", "Buteurs probables avec leurs stats", "Probabilités de chaque pari, comparées aux cotes", "Analyse en direct pendant le match"].map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="text-accent">✓</span>
                    {t}
                  </li>
                ))}
              </ul>
              {cta("Voir ce que l'IA prédit pour moi", () => go(1))}
            </>
          )}

          {step === 1 && (
            <>
              {kicker("PERSONNALISATION")}
              {title("Tes équipes favorites ?")}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addTeam();
                }}
                className="mt-5 flex gap-2"
              >
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher une équipe…"
                  className="min-w-0 flex-1 rounded-2xl border border-border bg-surface px-4 py-3 outline-none focus:border-accent"
                />
                {query.trim().length > 1 && <button className="rounded-2xl bg-accent px-4 font-bold text-on-accent">Ajouter</button>}
              </form>
              {teams.filter((t) => !POPULAR.includes(t)).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {teams
                    .filter((t) => !POPULAR.includes(t))
                    .map((t) => (
                      <button key={t} onClick={() => toggle(teams, setTeams, t)} className="rounded-full bg-accent px-3 py-1.5 text-sm font-bold text-on-accent">
                        {t} ✕
                      </button>
                    ))}
                </div>
              )}
              <p className="mb-3 mt-6 text-xs font-extrabold tracking-[0.2em] text-muted">POPULAIRES</p>
              <div className="grid grid-cols-3 gap-x-2 gap-y-5">
                {POPULAR.map((t) => {
                  const on = teams.includes(t);
                  return (
                    <button key={t} onClick={() => toggle(teams, setTeams, t)} className="flex flex-col items-center gap-2 text-center">
                      <span className={`grid h-16 w-16 place-items-center rounded-full bg-surface transition ${on ? "ring-[3px] ring-accent" : "ring-1 ring-border"}`}>
                        <TeamLogo name={t} size={44} />
                      </span>
                      <span className={`text-[0.8125rem] font-bold ${on ? "text-accent" : ""}`}>{SHORT[t] ?? t}</span>
                    </button>
                  );
                })}
              </div>
              {cta(teams.length ? "Continuer" : "Passer", () => go(2))}
            </>
          )}

          {step === 2 && (
            <>
              {kicker("PERSONNALISATION")}
              {title("Tes terrains de jeu ?")}
              <p className="mt-2 text-muted">Ils s&apos;afficheront en premier. Une fois débloqué, tous les matchs disponibles sont à toi : tu choisis ceux que tu veux analyser.</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {LEAGUES.map((l) => {
                  const on = leagues.includes(l);
                  return (
                    <button
                      key={l}
                      onClick={() => toggle(leagues, setLeagues, l)}
                      className={`flex flex-col items-center gap-2 rounded-2xl border bg-surface px-2 py-5 text-sm font-bold transition ${on ? "border-accent shadow-[0_0_0_1px_var(--accent)_inset]" : "border-border"}`}
                    >
                      <LeagueLogo name={l} size={40} />
                      {l}
                    </button>
                  );
                })}
              </div>
              {cta(leagues.length ? `Continuer · ${leagues.length} championnat${leagues.length > 1 ? "s" : ""}` : "Passer", () => go(3))}
            </>
          )}

          {step === 3 && (
            <>
              {kicker("TON IA")}
              {title(
                <>
                  Tes équipes <span className="text-accent">en premier</span> chaque jour ?
                </>,
              )}
              <p className="mt-3 text-muted">
                Chaque jour, tous les matchs disponibles sont prêts à être analysés. On met en tête ceux {teams.length ? `de ${teams.slice(0, 2).map((t) => SHORT[t] ?? t).join(" et ")} et ` : ""}de tes championnats, et c&apos;est toi qui choisis lesquels analyser.
              </p>
              <div className="mt-6 space-y-3">
                {[
                  [true, "Oui, mets mes favoris en avant", "Recommandé"],
                  [false, "Non, montre-moi tout sans tri", ""],
                ].map(([v, label, sub]) => (
                  <button
                    key={String(v)}
                    onClick={() => setAuto(v as boolean)}
                    className={`flex w-full items-center justify-between rounded-2xl border bg-surface p-4 text-left transition ${auto === v ? "border-accent" : "border-border"}`}
                  >
                    <span>
                      <b className="block">{label as string}</b>
                      {sub && <span className="text-sm text-accent">{sub as string}</span>}
                    </span>
                    <span className={`grid h-6 w-6 place-items-center rounded-full border-2 ${auto === v ? "border-accent bg-accent text-on-accent" : "border-border"}`}>{auto === v ? "✓" : ""}</span>
                  </button>
                ))}
              </div>
              {cta("Continuer", () => go(4))}
            </>
          )}

          {step === 4 && (
            <>
              {title(
                <>
                  L&apos;IA travaille <span className="text-accent">déjà</span> pour toi
                </>,
              )}
              <p className="mt-2 text-muted">
                {real ? (
                  <>
                    Analyse en cours sur{" "}
                    <b className="text-text">
                      {real.home} – {real.away}
                    </b>
                    …
                  </>
                ) : (
                  <>Analyse en cours sur le prochain match de {SHORT[mainTeam] ?? mainTeam}…</>
                )}
              </p>
              <div className="mt-5 rounded-3xl border border-border bg-gradient-to-br from-accent-soft to-surface p-5 text-center">
                {real && (
                  <p className="mb-2 text-xs font-semibold text-muted">
                    {real.competition}
                    {real.time ? ` · aujourd'hui ${real.time}` : " · aujourd'hui"}
                  </p>
                )}
                <div className="flex items-center justify-between">
                  {real ? (
                    <span className="flex w-20 flex-col items-center gap-1 text-xs font-bold">
                      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface">
                        <TeamLogo name={real.home} sport={real.sport} size={40} />
                      </span>
                      <span className="line-clamp-2">{real.home}</span>
                    </span>
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-surface">{teams[0] ? <TeamLogo name={teams[0]} size={40} /> : "⚽"}</span>
                  )}
                  <span className="select-none font-display text-4xl font-extrabold blur-md">2-1</span>
                  {real ? (
                    <span className="flex w-20 flex-col items-center gap-1 text-xs font-bold">
                      <span className="grid h-14 w-14 place-items-center rounded-full bg-surface">
                        <TeamLogo name={real.away} sport={real.sport} size={40} />
                      </span>
                      <span className="line-clamp-2">{real.away}</span>
                    </span>
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-surface text-2xl">?</span>
                  )}
                </div>
                {/* Pronostic volontairement masqué : rien de réel n'est envoyé avant le déblocage. */}
                <span className="mt-3 inline-block select-none rounded-full border border-accent px-3 py-1 text-xs font-extrabold text-accent blur-[5px]">VICTOIRE ÉQUIPE</span>
                <div className="mx-auto mt-4 grid h-16 w-16 place-items-center rounded-full" style={{ background: "conic-gradient(var(--accent) 0 72%, var(--border) 0)" }}>
                  <span className="grid h-12 w-12 select-none place-items-center rounded-full bg-surface text-sm font-extrabold blur-[3px]">72 %</span>
                </div>
              </div>
              <div className="mt-3 space-y-2">
                {["Score exact et indice de confiance", "Buteurs probables", "4 scénarios du match"].map((t) => (
                  <div key={t} className="flex items-center justify-between rounded-2xl border border-border bg-surface p-3.5 text-[0.9375rem] font-semibold">
                    <span>🔒 {t}</span>
                    <span className="text-xs font-bold text-accent">VIP</span>
                  </div>
                ))}
              </div>
              {cta("Débloquer mon analyse", () => {
                try {
                  localStorage.setItem(PAYWALL_FLAG, "1");
                } catch {}
                go(5);
              })}
            </>
          )}

          {step === 5 && (
            <>
              {title(
                <span className="block text-center">
                  Crée tes accès
                  <br />
                  pour <span className="text-accent">débloquer</span>
                </span>,
              )}
              <p className="mb-5 mt-2 text-center text-muted">Tu te reconnecteras avec ces identifiants.</p>
              <LoginForm onDone={() => window.scrollTo(0, 0)} />
            </>
          )}
        </div>

        {action && bottom((action as { label: string }).label, (action as { onClick: () => void }).onClick, (action as { disabled?: boolean }).disabled)}
        {step === 0 && (
          <nav className="mt-10 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted">
            {INFO_PAGES.map((p) => (
              <a key={p.href} href={p.href} className="underline">
                {p.label}
              </a>
            ))}
          </nav>
        )}
      </main>
    </div>
  );
}
