/** En-tête de l'accueil (connecté) : statut VIP, analyses restantes aujourd'hui et l'essentiel du jour. */
export function HeroBanner({
  matches,
  analyses,
  values,
  loading,
  premium,
  quota,
  onUnlock,
}: {
  matches: number;
  analyses: number;
  values: number;
  loading: boolean;
  premium: boolean;
  quota: { used: number; limit: number | null } | null;
  onUnlock: () => void;
}) {
  const left = quota && quota.limit !== null ? Math.max(0, quota.limit - quota.used) : null;
  const pct = quota && quota.limit ? Math.min(100, (quota.used / quota.limit) * 100) : 0;
  const stats = [
    { label: "Matchs aujourd'hui", value: loading && !matches ? "…" : matches },
    { label: "Analyses prêtes", value: analyses },
    { label: "Value bets", value: values },
  ];
  return (
    <section
      className="fade-in relative mb-6 overflow-hidden rounded-3xl border border-white/5 p-5 text-white"
      style={{ background: "radial-gradient(120% 90% at 100% 0%, rgba(34,197,94,0.35), transparent 55%), #0d1210" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.25em] text-accent">{premium ? "★ Membre VIP" : "Compte gratuit"}</p>
          <p className="mt-1 font-display text-[2.1rem] leading-[0.95]">
            Quel match
            <br />
            <span className="text-accent">on analyse ?</span>
          </p>
        </div>
        {left !== null && (
          <div className="grid h-[4.5rem] w-[4.5rem] shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--accent) 0 ${100 - pct}%, rgba(255,255,255,.12) 0)` }}>
            <div className="grid h-14 w-14 place-items-center rounded-full bg-[#0d1210] text-center leading-none">
              <span className="font-display text-2xl">{left}</span>
              <span className="text-[0.5625rem] text-white/60">restante{left > 1 ? "s" : ""}</span>
            </div>
          </div>
        )}
      </div>
      <p className="mt-2 text-sm text-white/70">
        {premium
          ? `Choisis tes matchs ci-dessous, puis touche Analyser.${quota?.limit ? ` ${quota.limit} analyses par jour.` : ""}`
          : "1 analyse gratuite par jour. Le VIP débloque tous les matchs, les buteurs et les scénarios."}
      </p>
      {!premium && (
        <button onClick={onUnlock} className="mt-3 w-full rounded-2xl bg-accent py-3 font-bold text-on-accent shadow-[0_8px_24px_-8px_var(--accent)]">
          Passer VIP
        </button>
      )}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl bg-white/[0.07] p-3">
            <dd className="font-display text-3xl leading-none tabular-nums">{s.value}</dd>
            <dt className="mt-1 text-[0.6875rem] leading-tight text-white/60">{s.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
