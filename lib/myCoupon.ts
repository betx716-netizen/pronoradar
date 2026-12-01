"use client";
// « Mon coupon » : les paris que l'utilisateur choisit lui-même dans les analyses, gardés sur l'appareil.
import { useSyncExternalStore } from "react";
import type { CouponLeg } from "./coupon";

const KEY = "pronoradar.myCoupon.v1";
const listeners = new Set<() => void>();
let cache: CouponLeg[] | null = null;
const EMPTY: CouponLeg[] = [];

function read(): CouponLeg[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(v) ? v : [];
  } catch {
    cache = [];
  }
  return cache;
}
function write(legs: CouponLeg[]) {
  cache = legs;
  try {
    localStorage.setItem(KEY, JSON.stringify(legs));
  } catch {}
  listeners.forEach((l) => l());
}

export const legKey = (l: { match: string; pick: { selection: string } }) => `${l.match}|${l.pick.selection}`;

export function useMyCoupon() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => EMPTY,
  );
}

export function toggleLeg(leg: CouponLeg) {
  const legs = read();
  const k = legKey(leg);
  write(legs.some((l) => legKey(l) === k) ? legs.filter((l) => legKey(l) !== k) : [...legs, leg]);
}
export const removeLeg = (k: string) => write(read().filter((l) => legKey(l) !== k));
export const clearMyCoupon = () => write([]);
