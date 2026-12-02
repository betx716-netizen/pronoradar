"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnalysisView } from "@/components/AnalysisView";
import { Onboarding, PAYWALL_FLAG, loadPrefs } from "@/components/Onboarding";
import { MyCoupon } from "@/components/MyCoupon";
import { useMyCoupon } from "@/lib/myCoupon";
import { BetTracker } from "@/components/BetTracker";
import { ResultsGrid } from "@/components/ResultsGrid";
import { OddsButton } from "@/components/OddsButton";
import { TopPicks } from "@/components/TopPicks";
import { TopScorers } from "@/components/TopScorers";
import { DailyCoupons, type DailyResult } from "@/components/DailyCoupons";
import { TeamLogo } from "@/components/TeamLogo";
import { LeagueLogo } from "@/components/LeagueLogo";
import { Icon, type IconName } from "@/components/Icon";
import { HeroBanner } from "@/components/HeroBanner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SettingsPanel } from "@/components/SettingsPanel";
import { ScrollRow } from "@/components/ScrollRow";
import { Paywall } from "@/components/app/Paywall";
import { FREE_ANALYSES_LABEL } from "@/lib/plans";
import { AccountView, prefetchAccount } from "@/components/app/AccountView";
import { Sheet } from "@/components/app/Sheet";
import { usePasswordRecovery, useSession } from "@/lib/session";
import { ChangePassword } from "@/components/app/ChangePassword";
import { INFO_PAGES } from "@/lib/legal";
import { LeagueFilter } from "@/components/LeagueFilter";
import { MaintenanceScreen, fetchMaintenance, type MaintenanceState } from "@/components/Maintenance";
import { useReferralCapture } from "@/components/app/Referral";
import { LiveBoard, LiveDot } from "@/components/LiveBoard";
import { findLive, sameTeam, useLiveScores, type LiveMatch } from "@/lib/live";

const findPriorAnalysis = (history: AnalysisResult[], home: string, away: string) =>
  history.find((r) => sameTeam(r.analysis.match.home, home) && sameTeam(r.analysis.match.away, away)) ?? null;
import { isValueBet } from "@/lib/value";
import {
  PremiumError,
  QuotaError,
  UnauthorizedError,
  api,
  callStreaming,
  loadFavorites,
  loadHistory,
  saveFavorites,
  saveHistory,
} from "@/lib/client";
import { fixtureId, runPool, type Job } from "@/lib/jobs";
import { LEAGUES, MAX_LEAGUES, MODES } from "@/lib/leagues";
import type {
  AnalysisMode,
  AnalysisResult,
  Fixture,
  ServicesStatus,
  Sport,
  Usage,
} from "@/lib/schemas";

const MAX_HISTORY = 60;
const CONCURRENCY = 2;
const CONFIRM_ABOVE_MATCHES = 30;
const COUPON_HISTORY_HOURS = 7 * 24;
// Une analyse reste affichée tant que son match n'est pas passé : jusqu'à la fin du jour du match (heure de Paris).
// Sans date connue, elle reste 2 jours.
function matchOver(r: AnalysisResult, now: number) {
  const date = r.analysis.match.date;
  const end =
    date && /^\d{4}-\d{2}-\d{2}/.test(date)
      ? new Date(`${date.slice(0, 10)}T23:59:59+02:00`).getTime()
      : NaN;
  return Number.isFinite(end)
    ? now > end
    : now - new Date(r.createdAt).getTime() > 2 * 86400_000;
}

// Championnats chargés à la première visite, avant que l'utilisateur ait choisi les siens.
const DEFAULT_FAVORITES: Record<Sport, string[]> = {
  football: ["Ligue des Champions", "Ligue 1", "Premier League"],
  tennis: ["ATP", "WTA"],
  hockey: ["NHL"],
  basketball: ["NBA"],
};

type Tab = "matchs" | "direct" | "analyses" | "coupon" | "suivi";
type LeagueFixtures = {
  status: "loading" | "done" | "error";
  fixtures: Fixture[];
  error?: string;
  notes?: string[];
};
type Quotas = { odds: number | null; apiFootball: number | null };

const inputClass =
  "w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-base outline-none placeholder:text-muted focus:border-accent";

// Probabilités implicites des cotes 1/N/2, marge retirée, pour l'aperçu des cartes de match.
function impliedPercents(f: Fixture) {
  const o = f.odds;
  if (!o) return null;
  const inv = [1 / o.home, o.draw ? 1 / o.draw : 0, 1 / o.away];
  const total = inv.reduce((s, x) => s + x, 0);
  return inv.map((x) => Math.round((x / total) * 100));
}

// Toujours le jour et la date (« Lundi 19 octobre »), sans « aujourd'hui » ni « demain » qui peuvent tromper.
function dayLabel(date: string) {
  const d = new Date(`${date}T12:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  const name = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Pari « résultat » prêt pour le panier, à partir des cotes réelles du match.
function resultLeg(f: Fixture, selection: string, odds: number, pct: number) {
  return {
    match: `${f.home} – ${f.away}`,
    competition: f.competition,
    date: f.date,
    pick: {
      category: "resultat" as const,
      selection,
      probability: pct,
      odds,
      oddsSource: "bookmaker" as const,
      basis: "cotes" as const,
      reasoning: "",
    },
  };
}

function MatchCard({
  f,
  checked,
  onToggle,
  live,
  sport,
}: {
  f: Fixture;
  checked: boolean;
  onToggle: () => void;
  live?: LiveMatch | null;
  sport: Sport;
}) {
  const pct = impliedPercents(f);
  // Pas de nul : tennis, basket, hockey.
  const tennis = sport !== "football" || (f.odds ? f.odds.draw === null : false);
  const playing = live && live.state !== "pre" ? live : null;
  const fav = pct ? pct.indexOf(Math.max(...pct)) : -1;

  // Carte compacte façon PronoBot : heure à gauche, les deux équipes empilées, cotes 1-N-2, rond de sélection.
  const row = (name: string, score: number | null) => (
    <div className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/95">
        <TeamLogo name={name} sport={sport} size={24} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-bold">{name}</span>
      {score !== null && <span className="font-display text-2xl leading-none tabular-nums">{score}</span>}
    </div>
  );

  return (
    <li className="fade-in">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={checked}
        className={`w-full rounded-3xl border bg-surface p-3.5 text-left transition active:scale-[0.99] ${
          checked ? "border-accent shadow-[0_0_0_1px_var(--accent)_inset,0_10px_30px_-12px_var(--accent)]" : "border-border"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-12 shrink-0 text-center">
            {playing ? (
              <span className={`flex flex-col items-center text-[0.6875rem] font-extrabold ${playing.state === "in" ? "text-danger" : "text-muted"}`}>
                {playing.state === "in" && <LiveDot />}
                {playing.state === "in" ? playing.clock : "Fini"}
              </span>
            ) : (
              <span className="font-display text-xl leading-none tabular-nums">{f.time ?? "—"}</span>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2 border-l border-border pl-3">
            {row(f.home, playing ? playing.homeScore : null)}
            {row(f.away, playing ? playing.awayScore : null)}
          </div>
          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 text-sm font-extrabold transition ${
              checked ? "border-accent bg-accent text-on-accent" : "border-border text-transparent"
            }`}
          >
            ✓
          </span>
        </div>
        {f.odds && pct && (
          <div className="mt-3 flex gap-1.5">
            {(
              [
                ["1", f.odds.home, pct[0]],
                ...(!tennis && f.odds.draw ? [["N", f.odds.draw, pct[1]]] : []),
                ["2", f.odds.away, pct[2]],
              ] as [string, number, number][]
            ).map(([label, odd, p], i) => {
              const top = (tennis ? [0, 2][i] : i) === fav;
              return (
                <span key={label} className={`flex flex-1 items-center justify-between rounded-xl px-2.5 py-1.5 text-xs ${top ? "bg-accent-soft text-accent" : "bg-surface-2 text-muted"}`}>
                  <b>{label}</b>
                  <span className="font-bold tabular-nums text-text">{odd.toFixed(2)}</span>
                  <span className="tabular-nums">{p}%</span>
                </span>
              );
            })}
          </div>
        )}
      </button>
    </li>
  );
}

function App() {
  const [tab, setTab] = useState<Tab>("matchs");
  const myCoupon = useMyCoupon();
  const [sport, setSport] = useState<Sport>("football");
  const [leagues, setLeagues] = useState<string[]>([]);
  const [byLeague, setByLeague] = useState<Record<string, LeagueFixtures>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<AnalysisMode>("rapide");

  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const [autoCoupons, setAutoCoupons] = useState(0);
  // Championnats choisis pour les analyses et les coupons (vide = tous), gardés sur l'appareil.
  const [leagueFilter, setLeagueFilterState] = useState<string[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("pronoradar.leagueFilter") ?? "[]");
      if (Array.isArray(v)) setLeagueFilterState(v.filter((x) => typeof x === "string"));
    } catch {}
  }, []);
  const setLeagueFilter = (next: string[]) => {
    setLeagueFilterState(next);
    try {
      localStorage.setItem("pronoradar.leagueFilter", JSON.stringify(next));
    } catch {}
  };
  const stopRef = useRef(false);
  // Annule les analyses en cours quand on appuie sur « Arrêter ».
  const abortRef = useRef<AbortController | null>(null);

  const [manualOpen, setManualOpen] = useState(false);
  const [manual, setManual] = useState({
    home: "",
    away: "",
    competition: "",
    date: "",
  });
  const [needPassword, setNeedPassword] = useState(false);
  // Comptes et Premium.
  const session = useSession();
  // Lien de parrainage (?ref=…) : gardé jusqu'à la création du compte, puis transmis au serveur.
  useReferralCapture(Boolean(session.email));
  useEffect(() => {
    if (session.email) prefetchAccount(session.email);
  }, [session.email]);
  // Arrivée par le lien « mot de passe oublié » reçu par email : on propose tout de suite le nouveau mot de passe.
  const [recovering, endRecovery] = usePasswordRecovery();
  const [me, setMe] = useState<{ premium: boolean; admin: boolean; premiumUntil: string | null; analyses?: { used: number; limit: number | null } } | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [account, setAccount] = useState(false);
  const [accountKey, setAccountKey] = useState(0);
  useEffect(() => {
    if (!session.ready) return;
    if (!session.email) return setMe(null);
    api<{ premium: boolean; admin: boolean; premiumUntil: string | null; analyses?: { used: number; limit: number | null } }>("/api/me")
      .then(setMe)
      .catch(() => setMe(null));
  }, [session.ready, session.email, accountKey]);
  const premium = me?.premium ?? false;
  // Retour de la page de paiement SasPay (?paiement=accepted|pending|refused) : message clair, puis statut rechargé.
  const [payNotice, setPayNotice] = useState<string | null>(null);
  useEffect(() => {
    const st = new URLSearchParams(window.location.search).get("paiement");
    if (!st) return;
    setPayNotice(
      st === "accepted"
        ? "✅ Paiement reçu : ton VIP est activé. Bonne analyse !"
        : st === "refused"
          ? "❌ Le paiement n'a pas abouti. Tu n'as pas été débité, tu peux réessayer."
          : "⏳ Paiement en cours de confirmation : ton VIP s'activera tout seul dans quelques instants.",
    );
    window.history.replaceState(null, "", window.location.pathname);
    const t = setInterval(() => setAccountKey((k) => k + 1), 8000);
    setTimeout(() => clearInterval(t), 60000);
    return () => clearInterval(t);
  }, []);
  // Fin du parcours d'arrivée : le nouvel inscrit voit tout de suite l'offre VIP (une seule fois).
  useEffect(() => {
    if (!me) return;
    try {
      if (localStorage.getItem(PAYWALL_FLAG)) {
        localStorage.removeItem(PAYWALL_FLAG);
        if (!me.premium) setPaywall(true);
      }
    } catch {}
  }, [me]);
  const unlock = () => (session.email ? setPaywall(true) : setAccount(true));
  const [error, setError] = useState<string | null>(null);
  const [quotas, setQuotas] = useState<Quotas>({
    odds: null,
    apiFootball: null,
  });
  const [services, setServices] = useState<ServicesStatus | null>(null);

  const [detail, setDetail] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisResult[]>([]);

  // Les analyses restent affichées 2 heures (même après rechargement), puis passent dans l'historique.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const isRecent = (r: AnalysisResult) => !matchOver(r, now);
  const [analysesClearedAt, setAnalysesClearedAt] = useState(0);
  useEffect(() => {
    const saved = loadHistory<AnalysisResult>();
    setHistory(saved);
    // Une analyse retirée de la liste ne revient pas au rechargement : seules les plus récentes que l'effacement réapparaissent.
    let cleared = 0;
    try {
      cleared =
        Number(localStorage.getItem("pronoradar.analysesClearedAt")) || 0;
    } catch {}
    setAnalysesClearedAt(cleared);
    const recent = saved.filter(
      (r) =>
        new Date(r.createdAt).getTime() > cleared && !matchOver(r, Date.now()),
    );
    setJobs((prev) =>
      prev.length
        ? prev
        : recent.map((r) => {
            const fixture: Fixture = {
              home: r.analysis.match.home,
              away: r.analysis.match.away,
              competition: r.analysis.match.competition,
              date: r.analysis.match.date ?? "",
              time: null,
              stage: null,
              odds: null,
              apiFootballId: null,
            };
            return {
              id: fixtureId(fixture),
              fixture,
              status: "done" as const,
              message: "Terminé",
              result: r,
            };
          }),
    );
  }, []);
  // Analyses faites le matin par le serveur pour les coupons du jour : versées dans l'onglet Analyses
  // (et donc disponibles pour les coupons de l'IA et le générateur manuel), sans écraser une analyse plus récente.
  const importDaily = useCallback((items: DailyResult[]) => {
    const key = (r: AnalysisResult) => `${r.analysis.match.competition}|${r.analysis.match.home}|${r.analysis.match.away}`;
    setJobs((prev) => {
      const have = new Set(prev.map((j) => j.id));
      const added = items.flatMap(({ fixture, result }) => {
        const { sport: _sport, ...f } = fixture;
        const id = fixtureId(f);
        return have.has(id) ? [] : [{ id, fixture: f, status: "done" as const, message: "Analysé par l'IA ce matin", result }];
      });
      return added.length ? [...prev, ...added] : prev;
    });
    setHistory((prev) => {
      const known = new Set(prev.map(key));
      const fresh = items.map((i) => i.result).filter((r) => !known.has(key(r)));
      if (!fresh.length) return prev;
      const next = [...prev, ...fresh].slice(0, MAX_HISTORY);
      saveHistory(next);
      return next;
    });
  }, []);
  // Date à laquelle le coupon a été vidé : les analyses plus anciennes n'y entrent plus (elles restent dans l'historique).
  const [couponClearedAt, setCouponClearedAt] = useState(0);
  useEffect(() => {
    try {
      setCouponClearedAt(
        Number(localStorage.getItem("pronoradar.couponClearedAt")) || 0,
      );
    } catch {}
  }, []);
  function clearCoupon() {
    const now = Date.now();
    setCouponClearedAt(now);
    try {
      localStorage.setItem("pronoradar.couponClearedAt", String(now));
    } catch {}
  }
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then(setServices)
      .catch(() => {});
  }, []);
  // À l'ouverture : tout le programme de football de la semaine se charge d'un coup (affichage : le jour choisi).
  useEffect(() => {
    loadWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    document.body.style.overflow = detail ? "hidden" : "";
  }, [detail]);

  // Football : programme de la semaine pour tous les championnats, sans sélection manuelle.
  const [weekMode, setWeekMode] = useState(false);
  const [weekLoading, setWeekLoading] = useState(false);
  const auto = sport === "football" && weekMode;
  const searching = weekLoading || Object.values(byLeague).some((l) => l.status === "loading");
  const allFixtures = auto
    ? LEAGUES.football.flatMap((l) => byLeague[l.name]?.fixtures ?? [])
    : leagues.flatMap((l) => byLeague[l]?.fixtures ?? []);
  const selectedFixtures = allFixtures.filter((f) =>
    selected.has(fixtureId(f)),
  );
  const gemini = services?.gemini ?? true;
  const doneJobs = jobs.filter((j) => j.status === "done" && j.result);

  // Matchs regroupés par championnat (dans l'ordre choisi), puis par jour.
  // Onglets des jours : d'aujourd'hui au même jour la semaine suivante (8 jours, heure de Paris).
  const weekDays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
    return Array.from({ length: 8 }, (_, i) => fmt.format(new Date(Date.now() + i * 86400000)));
  }, []);
  const countByDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of allFixtures) m.set(f.date, (m.get(f.date) ?? 0) + 1);
    return m;
  }, [allFixtures]);
  // Jour affiché : aujourd'hui par défaut, ou le jour touché dans la barre des jours.
  const [day, setDay] = useState<string | null>(null);
  const activeDay = day ?? weekDays[0];
  // Les championnats qui jouent le jour choisi se sélectionnent tout seuls, dans l'ordre habituel.
  useEffect(() => {
    if (!auto) return;
    setLeagues(LEAGUES.football.map((l) => l.name).filter((l) => (byLeague[l]?.fixtures ?? []).some((f) => f.date === activeDay)));
  }, [auto, byLeague, activeDay]);
  // Nombre de matchs par championnat et par jour (annuaire gratuit, tous les championnats, même non choisis).
  const [dayCounts, setDayCounts] = useState<Record<string, Record<string, number>>>({});
  useEffect(() => {
    fetch("/api/today-leagues")
      .then((r) => r.json())
      .then((d: { days?: Record<string, Record<string, number>> }) => setDayCounts(d.days ?? {}))
      .catch(() => {});
  }, []);
  // Matchs d'un championnat le jour choisi : ses matchs chargés s'il est sélectionné, sinon l'annuaire.
  const countOn = (l: string, d: string) =>
    byLeague[l]?.status === "done" ? (byLeague[l]?.fixtures ?? []).filter((f) => f.date === d).length : dayCounts[d]?.[l];
  // Total du jour pour la barre des jours : tous les championnats de la liste.
  const totalOn = (d: string) => {
    const known = LEAGUES[sport].map((l) => countOn(l.name, d)).filter((n): n is number => n !== undefined);
    return known.length ? known.reduce((a, b) => a + b, 0) : countByDay.get(d) ?? 0;
  };
  const dayCount = countByDay.get(activeDay) ?? 0;
  // Favoris choisis à l'inscription : ils passent en tête (sans rien cacher), si l'utilisateur l'a demandé.
  const [favs, setFavs] = useState<{ teams: string[]; leagues: string[] }>({ teams: [], leagues: [] });
  useEffect(() => {
    const p = loadPrefs();
    if (p?.auto) setFavs({ teams: p.teams, leagues: p.leagues });
  }, []);
  const favTeam = (f: Fixture) => favs.teams.some((t) => sameTeam(t, f.home) || sameTeam(t, f.away));
  // Les championnats qui jouent le jour choisi passent en tête (favoris d'abord) ; ensuite l'ordre habituel.
  const orderedLeagues = useMemo(() => {
    const list = LEAGUES[sport];
    const n = (name: string) =>
      byLeague[name]?.status === "done" ? (byLeague[name]?.fixtures ?? []).filter((f) => f.date === activeDay).length : dayCounts[activeDay]?.[name] ?? 0;
    const fav = (name: string) => Number(favs.leagues.includes(name));
    return list.map((l, i) => ({ l, i, n: n(l.name) })).sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || fav(b.l.name) - fav(a.l.name) || a.i - b.i).map((x) => x.l);
  }, [sport, byLeague, dayCounts, activeDay, favs]);
  const playingElsewhere = orderedLeagues.filter((l) => !leagues.includes(l.name) && (countOn(l.name, activeDay) ?? 0) > 0).length;

  const byLeagueDay = useMemo(
    () =>
      leagues
        .map((l) => {
          const days = new Map<string, Fixture[]>();
          for (const f of [...(byLeague[l]?.fixtures ?? [])].filter((x) => x.date === activeDay).sort((a, b) =>
            Number(favTeam(b)) - Number(favTeam(a)) || (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")),
          )) {
            days.set(f.date, [...(days.get(f.date) ?? []), f]);
          }
          return [l, [...days.entries()]] as const;
        })
        .filter(([, days]) => days.length > 0)
        .sort(([a, da], [b, db]) => {
          const score = (name: string, d: (typeof da)) => Number(d.some(([, fs]) => fs.some(favTeam))) * 2 + Number(favs.leagues.includes(name));
          return score(b, db) - score(a, da);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leagues, byLeague, activeDay, favs],
  );

  // Le coupon puise dans les analyses de la session et dans celles des dernières 48 heures.
  const couponResults = useMemo(() => {
    // Mêmes analyses que celles affichées dans l'onglet Analyses : ni vidées, ni de matchs déjà joués.
    const limit = Math.max(
      Date.now() - COUPON_HISTORY_HOURS * 3600000,
      couponClearedAt,
      analysesClearedAt,
    );
    const seen = new Set<string>();
    // Les matchs déjà joués ne sont plus proposés dans les coupons.
    const recent = (r: AnalysisResult) =>
      new Date(r.createdAt).getTime() >= limit && !matchOver(r, Date.now());
    // Les plus récentes d'abord : une nouvelle analyse d'un match remplace l'ancienne.
    return [...doneJobs.map((j) => j.result!), ...history]
      .filter(recent)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((r) => {
        const key = `${r.analysis.match.competition}|${r.analysis.match.home}|${r.analysis.match.away}`;
        if (seen.has(key) || !r.picks?.length) return false;
        seen.add(key);
        return true;
      });
  }, [doneJobs, history, couponClearedAt, analysesClearedAt]);

  function trackQuotas(u: Usage) {
    setQuotas((q) => ({
      odds: u.oddsRequestsRemaining ?? q.odds,
      apiFootball: u.apiFootballRequestsRemaining ?? q.apiFootball,
    }));
  }

  function handleError(e: unknown) {
    if (e instanceof UnauthorizedError) {
      // Pas connecté : on propose de se connecter ou de créer un compte.
      setAccount(true);
      stopRef.current = true;
    } else if (e instanceof PremiumError) {
      setPaywall(true);
      stopRef.current = true;
    } else if (e instanceof QuotaError) {
      stopRef.current = true;
      setError(e.message);
    } else {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  // Programme de la semaine (source gratuite, tous championnats). En cas d'échec : l'ancien chargement par championnat favori.
  async function loadWeek() {
    setWeekLoading(true);
    setError(null);
    setSelected(new Set());
    try {
      const res = await fetch("/api/week-fixtures");
      const d = (await res.json().catch(() => null)) as { fixtures?: Fixture[] } | null;
      const fixtures = res.ok ? d?.fixtures ?? [] : [];
      if (fixtures.length === 0) throw new Error("vide");
      setByLeague(
        Object.fromEntries(
          LEAGUES.football.map((l) => [l.name, { status: "done", fixtures: fixtures.filter((f) => f.competition === l.name) } as LeagueFixtures]),
        ),
      );
      setWeekMode(true);
    } catch {
      setWeekMode(false);
      const favorites = loadFavorites("football", DEFAULT_FAVORITES.football);
      setLeagues(favorites);
      findFixtures(favorites, "football");
    }
    setWeekLoading(false);
  }

  async function findFixtures(
    list: string[] = leagues,
    forSport: Sport = sport,
  ) {
    if (list.length === 0) return;
    saveFavorites(forSport, list);
    setError(null);
    setSelected(new Set());
    setByLeague(
      Object.fromEntries(
        list.map((l) => [l, { status: "loading", fixtures: [] }]),
      ),
    );
    await Promise.all(
      list.map(async (league) => {
        try {
          const { fixtures, usage, notes } = await callStreaming<{
            fixtures: Fixture[];
            usage?: Usage;
            notes: string[];
          }>(
            "/api/fixtures",
            { sport: forSport, competition: league },
            () => {},
          );
          if (usage) trackQuotas(usage);
          setByLeague((prev) => ({
            ...prev,
            [league]: { status: "done", fixtures, notes },
          }));
        } catch (e) {
          if (e instanceof UnauthorizedError) handleError(e);
          setByLeague((prev) => ({
            ...prev,
            [league]: {
              status: "error",
              fixtures: [],
              error: e instanceof Error ? e.message : String(e),
            },
          }));
        }
      }),
    );
  }

  function switchSport(next: Sport) {
    if (next === sport) return;
    setSport(next);
    setByLeague({});
    if (next === "football") {
      setLeagues([]);
      loadWeek();
      return;
    }
    setWeekMode(false);
    const favorites = loadFavorites(next, DEFAULT_FAVORITES[next]);
    setLeagues(favorites);
    findFixtures(favorites, next);
  }

  function toggleLeague(l: string) {
    // Football : tous les championnats du jour sont déjà affichés ; toucher un championnat amène à ses matchs.
    if (auto) {
      document.getElementById(`ligue-${l}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const next = leagues.includes(l)
      ? leagues.filter((x) => x !== l)
      : leagues.length < MAX_LEAGUES
        ? [...leagues, l]
        : leagues;
    setLeagues(next);
    if (next.length) findFixtures(next);
  }

  function toggleFixture(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const updateJob = (id: string, patch: Partial<Job>) =>
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));

  async function runJobs(toRun: Job[]) {
    let succeeded = 0;
    if (toRun.length === 0) return;
    stopRef.current = false;
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;
    setRunning(true);
    setError(null);
    await runPool(
      toRun,
      CONCURRENCY,
      () => stopRef.current,
      async (job) => {
        updateJob(job.id, { status: "running", message: "Démarrage…" });
        try {
          const result = await callStreaming<AnalysisResult>(
            "/api/analyze",
            {
              sport,
              mode,
              home: job.fixture.home,
              away: job.fixture.away,
              competition: job.fixture.competition,
              date: job.fixture.date,
              odds: job.fixture.odds ?? null,
              apiFootballId: job.fixture.apiFootballId ?? null,
            },
            (message) => updateJob(job.id, { message }),
            signal,
          );
          trackQuotas(result.usage);
          updateJob(job.id, { status: "done", message: "Terminé", result });
          succeeded++;
          setHistory((prev) => {
            // Une nouvelle analyse d'un match remplace l'ancienne dans l'historique.
            const key = (r: AnalysisResult) =>
              `${r.analysis.match.competition}|${r.analysis.match.home}|${r.analysis.match.away}`;
            const next = [
              result,
              ...prev.filter((r) => key(r) !== key(result)),
            ].slice(0, MAX_HISTORY);
            saveHistory(next);
            return next;
          });
        } catch (e) {
          if (signal.aborted) {
            updateJob(job.id, { status: "cancelled", message: "Arrêté" });
            return;
          }
          handleError(e);
          updateJob(job.id, {
            status: e instanceof UnauthorizedError || e instanceof PremiumError ? "pending" : "error",
            message:
              e instanceof UnauthorizedError
                ? "Connecte-toi pour lancer l'analyse"
                : e instanceof PremiumError
                ? e.message
                : e instanceof Error
                  ? e.message
                  : String(e),
          });
        }
      },
    );
    setJobs((prev) =>
      prev.map((j) =>
        j.status === "pending" && stopRef.current
          ? { ...j, status: "cancelled", message: "Non lancé" }
          : j,
      ),
    );
    setRunning(false);
    // Série d'analyses terminée avec au moins un succès : l'IA refait les coupons.
    if (succeeded > 0) setAutoCoupons((k) => k + 1);
    setAccountKey((k) => k + 1); // compteur d'analyses restantes à jour
  }

  function enqueue(fixtures: Fixture[]) {
    const existing = new Set(
      jobs
        .filter((j) => j.status !== "error" && j.status !== "cancelled")
        .map((j) => j.id),
    );
    const fresh: Job[] = fixtures
      .filter((f) => !existing.has(fixtureId(f)))
      .map((f) => ({
        id: fixtureId(f),
        fixture: f,
        status: "pending",
        message: "En attente",
      }));
    const freshIds = new Set(fresh.map((j) => j.id));
    setJobs((prev) => [...prev.filter((j) => !freshIds.has(j.id)), ...fresh]);
    return fresh;
  }

  function launchSelected() {
    if (
      selectedFixtures.length > CONFIRM_ABOVE_MATCHES &&
      !window.confirm(`Analyser ${selectedFixtures.length} matchs ?`)
    )
      return;
    const fresh = enqueue(selectedFixtures);
    setSelected(new Set());
    setTab("analyses");
    runJobs(fresh);
  }

  function launchManual(e: React.FormEvent) {
    e.preventDefault();
    const f: Fixture = {
      ...manual,
      competition: manual.competition || "Match",
      time: null,
      stage: null,
      odds: null,
      apiFootballId: null,
    };
    setTab("analyses");
    runJobs(enqueue([f]));
  }

  function resume() {
    const toRun = jobs
      .filter(
        (j) =>
          j.status === "pending" ||
          j.status === "error" ||
          j.status === "cancelled",
      )
      .map((j) => ({
        ...j,
        status: "pending" as const,
        message: "En attente",
      }));
    setJobs((prev) => prev.map((j) => toRun.find((t) => t.id === j.id) ?? j));
    runJobs(toRun);
  }

  // Scores en direct des championnats de football choisis (gratuit), pour l'onglet Direct et les cartes de match.
  const live = useLiveScores(sport === "football" ? leagues : []);
  const liveCount = live.matches.filter((m) => m.state === "in").length;

  // Analyses visibles : celles en cours et celles terminées depuis moins de 2 heures.
  const visibleJobs = jobs.filter(
    (j) => j.status !== "done" || !j.result || isRecent(j.result),
  );
  const visibleResults = visibleJobs.flatMap((j) =>
    j.status === "done" && j.result ? [j.result] : [],
  );

  // Filtre par championnat : nombre de matchs analysés par championnat, puis analyses et coupons filtrés.
  const competitionOf = (j: { fixture: { competition: string }; result?: AnalysisResult }) => j.result?.analysis.match.competition ?? j.fixture.competition;
  const leagueCounts: Record<string, number> = {};
  for (const c of [...couponResults.map((r) => r.analysis.match.competition), ...visibleJobs.filter((j) => !j.result).map(competitionOf)])
    leagueCounts[c] = (leagueCounts[c] ?? 0) + 1;
  const activeFilter = leagueFilter.filter((l) => l in leagueCounts);
  const inFilter = (c: string) => activeFilter.length === 0 || activeFilter.includes(c);
  const filteredJobs = visibleJobs.filter((j) => inFilter(competitionOf(j)));
  const couponPool = couponResults.filter((r) => inFilter(r.analysis.match.competition));

  const tabs: { id: Tab; label: string; icon: IconName; count?: number }[] = [
    {
      id: "matchs",
      label: "Matchs",
      icon: "matchs",
      count: allFixtures.length || undefined,
    },
    {
      id: "direct",
      label: "Direct",
      icon: "direct",
      count: liveCount || undefined,
    },
    {
      id: "analyses",
      label: "Analyser",
      icon: "analyses",
      count: visibleJobs.length || undefined,
    },
    {
      id: "coupon",
      label: "Coupon",
      icon: "coupon",
      count: myCoupon.length || undefined,
    },
    { id: "suivi", label: "Suivi", icon: "suivi" },
  ];
  const selectionBar = tab === "matchs" && selectedFixtures.length > 0;

  function goTo(t: Tab) {
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen pb-44 lg:pb-32">
      <header className="sticky top-0 z-30 border-b border-border bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <img src="/logo-mark.png" alt="PronoRadar" className="h-9 w-9 rounded-xl bg-black object-cover" />
            <p className="font-display text-[1.6rem] leading-none tracking-wide">
              PRONO<span className="text-accent">RADAR</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <nav className="hidden rounded-2xl border border-border bg-surface p-1 lg:flex" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => goTo(t.id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${tab === t.id ? "bg-accent text-on-accent" : "text-muted hover:text-text"}`}
                >
                  <Icon name={t.icon} className="h-4 w-4" />
                  {t.label}
                  {t.count !== undefined && <span className="rounded-full bg-surface-3 px-1.5 text-[0.6875rem] text-text">{t.count}</span>}
                </button>
              ))}
            </nav>
            {premium ? (
              <span className="rounded-full border border-accent/50 bg-accent-soft px-3 py-1.5 text-xs font-extrabold tracking-wider text-accent">★ VIP</span>
            ) : (
              <button onClick={unlock} className="rounded-full bg-accent px-3.5 py-1.5 text-sm font-bold text-on-accent shadow-[0_6px_18px_-6px_var(--accent)]">
                Passer VIP
              </button>
            )}
            <ThemeToggle />
            {me?.admin && <SettingsPanel services={services} quotas={quotas} />}
            <button onClick={() => setAccount(true)} aria-label="Mon compte" className="grid h-10 w-10 place-items-center rounded-full border-2 border-accent bg-surface text-accent">
              <Icon name="compte" className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6">
        {needPassword && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent bg-surface p-4">
            <p className="text-sm font-semibold">
              Votre session a expiré : reconnectez-vous.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent"
            >
              Se reconnecter
            </button>
          </div>
        )}

        {payNotice && (
          <button onClick={() => setPayNotice(null)} className="mb-4 block w-full rounded-2xl border border-accent bg-accent-soft p-4 text-left font-semibold">
            {payNotice}
          </button>
        )}
        {error && (
          <p
            className="mb-4 rounded-2xl border border-danger/40 bg-surface p-4 text-danger"
            role="alert"
          >
            {error}
          </p>
        )}

        {tab === "matchs" && (
          <section className="fade-in">
            <HeroBanner
              matches={countByDay.get(weekDays[0]) ?? 0}
              analyses={visibleResults.length}
              values={
                visibleResults.filter((r) => r.picks?.some(isValueBet)).length
              }
              loading={searching}
              premium={premium}
              quota={me?.analyses ?? null}
              onUnlock={unlock}
            />
            <DailyCoupons headless onResults={importDaily} onOpen={setDetail} onUnlock={unlock} refreshKey={`${session.email}|${premium}`} />
            {/* Mises en avant de l'accueil : football uniquement (hockey, basket et tennis restent dans leur onglet). */}
            <TopPicks results={visibleResults.filter((r) => r.analysis.match.sport === "football")} onOpen={setDetail} />
            <TopScorers results={visibleResults.filter((r) => r.analysis.match.sport === "football")} onOpen={setDetail} locked={!premium} onUnlock={unlock} />
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  {activeDay === weekDays[0] ? "Matchs du jour" : "Matchs du"}{" "}
                  {activeDay === weekDays[0] ? "" : new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric" }).format(new Date(`${activeDay}T12:00:00`))}
                </h1>
                <p className="text-sm text-muted">
                  {new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${activeDay}T12:00:00`))}
                  {" · "}
                  {dayCount} match{dayCount > 1 ? "s" : ""}{" "}
                  {auto ? `dans ${leagues.length} championnat${leagues.length > 1 ? "s" : ""}` : "dans tes championnats"}. Sélectionnez les rencontres à analyser.
                </p>
              </div>
              <div className="scrollbar-none flex max-w-full overflow-x-auto rounded-xl border border-border bg-surface p-1">
                {(["football", "basketball", "tennis", "hockey"] as Sport[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => switchSport(s)}
                    disabled={running}
                    className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold ${sport === s ? "bg-accent text-on-accent" : "text-muted hover:text-text"}`}
                  >
                    {s === "football" ? "⚽ Football" : s === "basketball" ? "🏀 Basket" : s === "tennis" ? "🎾 Tennis" : "🏒 Hockey"}
                  </button>
                ))}
              </div>
            </div>

            <div className="sticky top-[4.25rem] z-20 -mx-4 mb-5 bg-bg/95 px-4 py-2 backdrop-blur">
              <ScrollRow className="gap-2">
                {weekDays.map((d) => {
                  const date = new Date(`${d}T12:00:00`);
                  const n = totalOn(d);
                  const on = d === activeDay;
                  return (
                    <button
                      key={d}
                      onClick={() => setDay(d)}
                      aria-pressed={on}
                      className={`flex w-16 shrink-0 flex-col items-center rounded-2xl border py-2 transition active:scale-95 ${
                        on ? "border-accent bg-accent text-on-accent" : n ? "border-border bg-surface" : "border-border bg-surface opacity-50"
                      }`}
                    >
                      <span className="text-[0.6875rem] font-semibold uppercase">
                        {d === weekDays[0] ? "Auj." : new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(date).replace(".", "")}
                      </span>
                      <span className="font-display text-2xl leading-none">{date.getDate()}</span>
                      <span className={`text-[0.625rem] ${on ? "text-on-accent/80" : "text-muted"}`}>
                        {n} match{n > 1 ? "s" : ""}
                      </span>
                    </button>
                  );
                })}
              </ScrollRow>
            </div>

            <div className="mb-5">
              <ScrollRow className="-mx-4 gap-2 px-4 pb-1 sm:mx-0 sm:px-12">
                {orderedLeagues.filter(({ name }) => !auto || (countOn(name, activeDay) ?? 0) > 0).map(({ name: l }) => {
                  const on = leagues.includes(l);
                  const lf = byLeague[l];
                  const count = countOn(l, activeDay);
                  return (
                    <button
                      key={l}
                      onClick={() => toggleLeague(l)}
                      disabled={
                        !auto && ((!on && leagues.length >= MAX_LEAGUES) || running)
                      }
                      aria-pressed={on}
                      className={`flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-sm font-medium transition disabled:opacity-40 ${
                        on
                          ? "border-accent bg-accent-soft text-accent"
                          : "border-border bg-surface text-muted hover:text-text"
                      }`}
                    >
                      <LeagueLogo name={l} size={20} />
                      {l}
                      {!(on && lf?.status === "loading") && count !== undefined && (
                        <span
                          className={`ml-1 rounded-full px-1.5 text-xs font-bold tabular-nums ${count > 0 ? "bg-accent text-on-accent" : "bg-surface-3 text-muted"}`}
                          title="Matchs ce jour-là"
                        >
                          {count}
                        </span>
                      )}
                      {on && lf?.status === "loading" && (
                        <span className="ml-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />
                      )}
                    </button>
                  );
                })}
              </ScrollRow>
            </div>

            {leagues
              .map((l) => byLeague[l])
              .some((lf) => lf?.notes?.length || lf?.error) && (
              <div className="mb-4 space-y-1">
                {leagues.map((l) =>
                  [
                    ...(byLeague[l]?.notes ?? []),
                    ...(byLeague[l]?.error ? [byLeague[l].error!] : []),
                  ].map((n) => (
                    <p key={l + n} className="text-xs text-warn-text">
                      {l} : {n}
                    </p>
                  )),
                )}
              </div>
            )}

            {searching && allFixtures.length === 0 ? (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <li key={i} className="skeleton h-36 rounded-2xl" />
                ))}
              </ul>
            ) : byLeagueDay.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center text-muted">
                {searching
                  ? "Chargement des matchs…"
                  : playingElsewhere
                    ? `Aucun match ce jour-là dans tes championnats. ${playingElsewhere} autre${playingElsewhere > 1 ? "s" : ""} championnat${playingElsewhere > 1 ? "s jouent" : " joue"} : touche${playingElsewhere > 1 ? "-les" : "-le"} en tête de la liste ci-dessus.`
                    : auto
                      ? "Aucun match ce jour-là dans les championnats suivis."
                      : "Aucun match ce jour-là dans ces championnats."}
              </div>
            ) : (
              <div className="space-y-10">
                {byLeagueDay.map(([league, days]) => {
                  const ids = days.flatMap(([, fx]) => fx.map(fixtureId));
                  const allOn = ids.every((id) => selected.has(id));
                  return (
                    <section key={league} id={`ligue-${league}`} className="fade-in scroll-mt-40">
                      <div className="sticky top-[9.6rem] z-10 -mx-4 mb-3 flex items-center gap-3 border-b-2 border-accent bg-bg/95 px-4 py-2.5 backdrop-blur">
                        <LeagueLogo name={league} size={32} />
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-[1.65rem] leading-none sm:text-3xl">
                            {league}
                          </h2>
                        </div>
                        {/* Nombre de matchs de ce championnat aujourd'hui. */}
                        <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-center text-xs font-bold leading-tight text-on-accent tabular-nums">
                          {ids.length}
                          <span className="block text-[0.625rem] font-semibold opacity-80">
                            match{ids.length > 1 ? "s" : ""}
                          </span>
                        </span>
                        <button
                          onClick={() =>
                            setSelected((prev) => {
                              const next = new Set(prev);
                              for (const id of ids) {
                                if (allOn) next.delete(id);
                                else next.add(id);
                              }
                              return next;
                            })
                          }
                          className="shrink-0 text-xs font-semibold text-accent"
                        >
                          {allOn ? "Tout désélectionner" : "Tout sélectionner"}
                        </button>
                      </div>
                      <div className="space-y-5">
                        {days.map(([day, fixtures]) => (
                          <div key={day}>
                            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {fixtures.map((f) => (
                                <MatchCard
                                  key={fixtureId(f)}
                                  f={f}
                                  checked={selected.has(fixtureId(f))}
                                  onToggle={() => toggleFixture(fixtureId(f))}
                                  live={findLive(live.matches, f.home, f.away)}
                                  sport={sport}
                                />
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}

            <div className="mt-8 rounded-2xl border border-border bg-surface">
              <button
                onClick={() => setManualOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold"
              >
                Analyser un match qui n&apos;est pas dans la liste
                <span className="text-muted">{manualOpen ? "−" : "+"}</span>
              </button>
              {manualOpen && (
                <form
                  className="grid grid-cols-1 gap-2 border-t border-border p-4 sm:grid-cols-2"
                  onSubmit={launchManual}
                >
                  <input
                    className={inputClass}
                    value={manual.home}
                    onChange={(e) =>
                      setManual({ ...manual, home: e.target.value })
                    }
                    placeholder={
                      sport === "tennis" ? "Joueur 1" : "Équipe à domicile"
                    }
                    aria-label="Équipe ou joueur 1"
                  />
                  <input
                    className={inputClass}
                    value={manual.away}
                    onChange={(e) =>
                      setManual({ ...manual, away: e.target.value })
                    }
                    placeholder={
                      sport === "tennis" ? "Joueur 2" : "Équipe à l'extérieur"
                    }
                    aria-label="Équipe ou joueur 2"
                  />
                  <input
                    className={inputClass}
                    value={manual.competition}
                    onChange={(e) =>
                      setManual({ ...manual, competition: e.target.value })
                    }
                    placeholder="Compétition (facultatif)"
                    aria-label="Compétition"
                  />
                  <input
                    className={inputClass}
                    value={manual.date}
                    onChange={(e) =>
                      setManual({ ...manual, date: e.target.value })
                    }
                    placeholder="Date (facultatif)"
                    aria-label="Date"
                  />
                  <p className="text-xs text-muted sm:col-span-2">
                    {gemini
                      ? "Analyse par l'IA, sans cotes de bookmakers."
                      : "Nécessite l'analyse IA, indisponible pour le moment."}
                  </p>
                  <button
                    disabled={
                      running ||
                      manual.home.trim().length < 2 ||
                      manual.away.trim().length < 2
                    }
                    className="rounded-xl bg-accent py-2.5 font-semibold text-on-accent disabled:opacity-40 sm:col-span-2"
                  >
                    Analyser ce match
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        {tab === "direct" && (
          <section className="fade-in">
            <h1 className="mb-1 text-2xl font-bold tracking-tight">
              Scores en direct
            </h1>
            <p className="mb-5 text-sm text-muted">
              Les matchs de vos championnats de football, en direct.
            </p>
            <LiveBoard
              leagues={sport === "football" ? leagues : []}
              priorFor={(home, away) => {
                const r = findPriorAnalysis(history, home, away);
                return r ? r.analysis.ai_analysis.summary.slice(0, 1500) : null;
              }}
            />
          </section>
        )}

        {tab === "analyses" && (
          <section className="fade-in">
            <h1 className="mb-4 text-2xl font-bold tracking-tight">Analyses</h1>
            <LeagueFilter counts={leagueCounts} selected={activeFilter} onChange={setLeagueFilter} />
            <ResultsGrid
              jobs={filteredJobs}
              running={running}
              onOpen={(j) => j.result && setDetail(j.result)}
              onStop={() => {
                stopRef.current = true;
                abortRef.current?.abort();
              }}
              onResume={resume}
              onClear={() => {
                setJobs([]);
                setAnalysesClearedAt(Date.now());
                try {
                  localStorage.setItem(
                    "pronoradar.analysesClearedAt",
                    String(Date.now()),
                  );
                } catch {}
              }}
            />
            {history.some((r) => !isRecent(r)) && (
              <div className="mt-10">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                    Historique
                  </h2>
                  <button
                    onClick={() => {
                      if (
                        !confirm(
                          "Effacer tout l'historique des analyses ? Les coupons basés dessus seront aussi vidés.",
                        )
                      )
                        return;
                      const keep = history.filter(isRecent);
                      setHistory(keep);
                      saveHistory(keep);
                    }}
                    className="text-xs font-semibold text-muted hover:text-danger"
                  >
                    Effacer l&apos;historique
                  </button>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {history
                    .filter((r) => !isRecent(r))
                    .map((r) => (
                      <li key={r.createdAt + r.analysis.match.home}>
                        <button
                          onClick={() => setDetail(r)}
                          className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3 py-2.5 text-left hover:border-accent/60"
                        >
                          <span className="min-w-0 truncate text-sm font-medium">
                            {r.analysis.match.sport === "tennis" ? "🎾" : r.analysis.match.sport === "hockey" ? "🏒" : r.analysis.match.sport === "basketball" ? "🏀" : "⚽"}{" "}
                            {r.analysis.match.home} – {r.analysis.match.away}
                          </span>
                          <span className="shrink-0 text-xs text-muted">
                            {new Date(r.createdAt).toLocaleDateString("fr-FR")}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tab === "coupon" && (
          <section className="fade-in">
            <MyCoupon onTrack={() => goTo("suivi")} onBrowse={() => goTo("analyses")} />
          </section>
        )}

        {tab === "suivi" && (
          <section className="fade-in">
            <h1 className="text-2xl font-bold tracking-tight">
              Suivi des paris
            </h1>
            <p className="mb-4 text-sm text-muted">
              Vos coupons joués et leurs résultats, pour savoir si les analyses
              rapportent vraiment.
            </p>
            <BetTracker />
          </section>
        )}
      </main>

      {/* Barre du bas : un gros rond vert surélevé glisse (animation) jusqu'à l'onglet actif ; les autres restent petits. */}
      <nav
        className="fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 h-16 rounded-[1.75rem] border border-border bg-surface/90 shadow-[0_10px_34px_-8px_rgba(0,0,0,0.35)] backdrop-blur-xl lg:hidden"
        role="tablist"
      >
        {(() => {
          const i = Math.max(0, tabs.findIndex((t) => t.id === tab));
          return (
            <span
              aria-hidden
              className="pointer-events-none absolute -top-7 h-16 w-16 rounded-full bg-accent shadow-[0_8px_24px_-4px_var(--accent)] ring-4 ring-bg transition-[left] duration-500 ease-[cubic-bezier(.34,1.56,.64,1)]"
              style={{ left: `calc(${((i + 0.5) / tabs.length) * 100}% - 2rem)` }}
            />
          );
        })()}
        <div className="relative flex h-full items-stretch">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                aria-label={t.label}
                onClick={() => goTo(t.id)}
                className="relative flex flex-1 flex-col items-center justify-center gap-0.5 active:scale-95"
              >
                <span className={`flex flex-col items-center transition-all duration-500 ease-[cubic-bezier(.34,1.56,.64,1)] ${active ? "-translate-y-7 text-on-accent" : "text-muted"}`}>
                  <Icon name={t.icon} className={`transition-all duration-500 ${active ? "h-6 w-6" : "h-5 w-5"}`} />
                  <span className={`font-semibold transition-all duration-500 ${active ? "text-[0.625rem] font-extrabold" : "text-[0.6875rem]"}`}>{t.label}</span>
                </span>
                {t.count !== undefined && (
                  <span
                    className={`absolute min-w-4 rounded-full px-1 text-[0.625rem] leading-4 transition-all duration-500 ${active ? "right-[14%] -top-8 bg-text text-bg" : "right-[18%] top-1 bg-accent text-on-accent"}`}
                  >
                    {t.count > 99 ? "99+" : t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {selectionBar && (
        <div className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-bg/90 backdrop-blur-xl lg:bottom-0">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-sm">
              <strong className="text-accent">{selectedFixtures.length}</strong>{" "}
              match{selectedFixtures.length > 1 ? "s" : ""} sélectionné
              {selectedFixtures.length > 1 ? "s" : ""}
              {!premium && (
                <span className="block text-xs text-muted">
                  {session.email ? `Compte gratuit : ${FREE_ANALYSES_LABEL}.` : "Crée un compte gratuit pour 1 analyse par jour."}
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              <div className="flex rounded-xl border border-border bg-surface p-1">
                {(Object.keys(MODES) as AnalysisMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    title={MODES[m].description}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === m ? "bg-surface-3 text-text" : "text-muted"}`}
                  >
                    {MODES[m].label}
                  </button>
                ))}
              </div>
              <button
                onClick={launchSelected}
                disabled={running}
                className="rounded-xl bg-accent px-5 py-2.5 font-bold text-on-accent shadow-lg shadow-accent/20 disabled:opacity-40"
              >
                Analyser →
              </button>
            </div>
          </div>
        </div>
      )}

      {paywall && (
        <Paywall
          signedIn={Boolean(session.email)}
          email={session.email}
          onClose={() => {
            setPaywall(false);
            setAccountKey((k) => k + 1);
          }}
        />
      )}
      <footer className="mx-auto mt-10 max-w-6xl px-4 text-center text-xs text-muted">
        <nav className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-2">
          {INFO_PAGES.map((p) => (
            <a key={p.href} href={p.href} className="hover:text-accent">
              {p.label}
            </a>
          ))}
        </nav>
        Aide à la décision, aucun gain garanti. Les paris comportent des risques : jouez de façon responsable. Réservé aux 18 ans et plus.
      </footer>
      {recovering && (
        <Sheet title="Nouveau mot de passe" onClose={endRecovery}>
          <div className="pb-4">
            <ChangePassword defaultOpen />
          </div>
        </Sheet>
      )}
      {account && (
        <Sheet title={session.email ? "Mon compte" : "Connexion"} onClose={() => setAccount(false)}>
          <div className="pb-4">
            <AccountView
              email={session.email}
              refreshKey={accountKey}
              onUnlock={() => {
                setAccount(false);
                setPaywall(true);
              }}
            />
          </div>
        </Sheet>
      )}

      {detail && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <button
            aria-label="Fermer"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setDetail(null)}
          />
          <div className="drawer relative h-full w-full max-w-3xl overflow-y-auto border-l border-border bg-bg p-4 sm:p-6">
            <button
              onClick={() => setDetail(null)}
              className="mb-4 rounded-lg border border-border px-3 py-1.5 text-sm text-muted hover:text-text"
            >
              ← Fermer
            </button>
            <AnalysisView
              key={detail.createdAt + detail.analysis.match.home}
              result={detail}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// Accès libre : tout le monde voit l'application ; les actions payantes demandent un compte Premium.
// Sans compte connecté : page d'accueil avec inscription (obligatoire). Une fois connecté : l'application.
export default function Home() {
  const session = useSession();
  // Site en travaux : page d'attente pour tous, sauf l'administrateur. Vérifié à l'ouverture puis chaque minute.
  const [works, setWorks] = useState<MaintenanceState | null>(null);
  useEffect(() => {
    if (!session.ready) return;
    let alive = true;
    const check = () => fetchMaintenance().then((m) => alive && setWorks(m));
    check();
    const t = setInterval(check, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [session.ready, session.email]);
  if (works?.on && !works.admin) return <MaintenanceScreen message={works.message} />;
  // Pendant le chargement, la page d'accueil est déjà dans le HTML (lue par Google) mais invisible, pour éviter un flash.
  if (!session.ready)
    return (
      <div className="opacity-0">
        <Onboarding />
      </div>
    );
  if (!session.email) return <Onboarding />;
  return (
    <>
      {works?.on && (
        <div className="sticky top-0 z-50 bg-danger px-4 py-1.5 text-center text-xs font-semibold text-white">
          Site fermé au public (travaux) · tu es le seul à voir l&apos;app
        </div>
      )}
      <App />
    </>
  );
}
