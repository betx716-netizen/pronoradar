"use client";

import type { CouponLeg } from "@/lib/coupon";
import { legKey, toggleLeg, useMyCoupon } from "@/lib/myCoupon";

/** Bouton « + Coupon » d'un pari : l'ajoute à Mon coupon ou l'enlève. */
export function AddToCoupon({ leg }: { leg: CouponLeg }) {
  const legs = useMyCoupon();
  const on = legs.some((l) => legKey(l) === legKey(leg));
  return (
    <button
      onClick={() => toggleLeg(leg)}
      className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition active:scale-95 ${on ? "border-accent bg-accent text-on-accent" : "border-accent bg-accent-soft text-accent"}`}
    >
      {on ? "✓ Ajouté" : "+ Coupon"}
    </button>
  );
}
