"use client";

import { useState } from "react";
import { CATEGORY_LABELS, clubAlreadyIn } from "@/lib/coupon";
import { addBet } from "@/lib/history";
import { clearMyCoupon, legKey, removeLeg, useMyCoupon } from "@/lib/myCoupon";
import { ShareCouponButton } from "./ShareCoupon";

/** Mon coupon : composé par l'utilisateur avec « + Coupon » dans les analyses. */
export function MyCoupon({ onTrack, onBrowse }: { onTrack: () => void; onBrowse: () => void }) {
  const legs = useMyCoupon();
  const [saved, setSaved] = useState(false);
  const total = Math.round(legs.reduce((t, l) => t * l.pick.odds, 1) * 100) / 100;
  const chance = legs.reduce((t, l) => t * (l.pick.probability / 100), 1) * 100;
  const sameMatch = legs.some((l, i) => clubAlreadyIn(l.match, legs.slice(0, i)));

  if (!legs.length)
    return (
      <section className="rounded-3xl border border-dashed border-border p-8 text-center">
        <p className="font-display text-3xl">Ton coupon est vide</p>
        <p className="mx-auto mt-2 max-w-sm text-muted">
          Ouvre une analyse, puis touche <b className="text-accent">+ Coupon</b> sur les paris qui te plaisent. Ils s&apos;ajoutent ici.
        </p>
        <button onClick={onBrowse} className="mt-5 rounded-2xl bg-accent px-6 py-3 font-bold text-on-accent">
          Voir les analyses
        </button>
      </section>
    );

  return (
    <section className="mx-auto max-w-xl">
      <div className="mb-3 flex items-end justify-between">
        <div>
          <p className="text-[0.6875rem] font-extrabold tracking-[0.2em] text-accent">MON COUPON</p>
          <h2 className="font-display text-4xl leading-none">
            {legs.length} sélection{legs.length > 1 ? "s" : ""}
          </h2>
        </div>
        <button onClick={clearMyCoupon} className="text-sm font-semibold text-muted underline">
          Tout effacer
        </button>
      </div>
      <div className="rounded-3xl bg-[#f3f7f4] p-4 text-[#0a1410]">
        {legs.map((l) => (
          <div key={legKey(l)} className="flex items-center gap-3 border-b border-dashed border-[#c9d6cf] py-3 last:border-0">
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-snug">{l.pick.selection}</p>
              <p className="truncate text-xs text-[#5c6f66]">
                {l.match} · {CATEGORY_LABELS[l.pick.category]} · {Math.round(l.pick.probability)} %
              </p>
            </div>
            <span className="font-extrabold tabular-nums">{l.pick.odds.toFixed(2)}</span>
            <button onClick={() => removeLeg(legKey(l))} aria-label="Retirer" className="grid h-7 w-7 place-items-center rounded-full bg-[#e2ebe6] text-sm">
              ✕
            </button>
          </div>
        ))}
        <div className="mt-3 flex items-end justify-between">
          <span className="text-[0.6875rem] font-extrabold uppercase tracking-wider text-[#5c6f66]">
            Cote totale
            <br />
            Chance estimée {chance < 1 ? chance.toFixed(2) : chance.toFixed(0)} %
          </span>
          <b className="font-display text-5xl leading-none text-[#15803d]">{total.toFixed(2)}</b>
        </div>
      </div>
      {sameMatch && <p className="mt-3 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn-text">⚠ Plusieurs sélections du même match : elles sont liées, beaucoup de bookmakers les refusent dans un même coupon.</p>}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <ShareCouponButton title="Mon coupon" legs={legs} totalOdds={total} className="w-full" />
        <button
          onClick={() => {
            addBet({ profile: "perso", legs, totalOdds: total, probability: chance, stake: 0 });
            setSaved(true);
            clearMyCoupon();
            onTrack();
          }}
          className="rounded-2xl bg-accent py-3 font-bold text-on-accent"
        >
          {saved ? "Suivi ✓" : "Suivre ce coupon"}
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Les probabilités viennent des analyses : aucun pari n&apos;est sûr. Joue de façon responsable.</p>
    </section>
  );
}
