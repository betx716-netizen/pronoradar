/** Titre de section de l'accueil : petit sur-titre vert et titre en capitales. */
export function SectionTitle({ kicker, title, hint }: { kicker: string; title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <p className="text-[0.6875rem] font-extrabold tracking-[0.2em] text-accent">{kicker}</p>
        <h2 className="font-display text-3xl leading-none">{title}</h2>
      </div>
      {hint && <span className="pb-1 text-right text-xs text-muted">{hint}</span>}
    </div>
  );
}
