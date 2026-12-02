// Paiement des abonnements avec SasPay (mobile money et carte, Afrique de l'Ouest).
// Règle de sécurité : on ne croit jamais le webhook ni le retour du navigateur. Seule la réponse de l'API SasPay
// (qui revérifie elle-même auprès de l'opérateur) active l'abonnement, et seulement si le montant est le bon.
import { createHmac, timingSafeEqual } from "node:crypto";
import { newTransactionId } from "./cinetpay";
import { readKey } from "./env";
import type { Plan } from "./plans";
import { db } from "./supabase";

const API = () => (readKey("SASPAY_SECRET_KEY").startsWith("sk_test_") ? "https://sandbox-api.saspay.me/api/v1" : "https://api.saspay.me/api/v1");
export const saspayConfigured = () => Boolean(readKey("SASPAY_SECRET_KEY"));

export class PaymentError extends Error {}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${readKey("SASPAY_SECRET_KEY")}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: { message?: string } } | null;
  if (!res.ok || !body?.success || !body.data) throw new PaymentError(body?.error?.message ?? `SasPay a répondu ${res.status}`);
  return body.data;
}

export async function createPayment(opts: { userId: string; email: string; plan: Plan; origin: string }) {
  const id = newTransactionId();
  const { error } = await db().from("payments").insert({ id, user_id: opts.userId, plan: opts.plan.id, amount: opts.plan.price, days: opts.plan.days, method: "SasPay" });
  if (error) throw new PaymentError("Impossible d'enregistrer le paiement. Réessaie.");
  try {
    const s = await call<{ id: string; checkout_url: string }>("/checkout-sessions/", {
      method: "POST",
      body: JSON.stringify({
        amount: opts.plan.price.toFixed(2),
        currency: "XOF",
        country: "CI",
        description: `PronoRadar VIP ${opts.plan.label}`,
        customer_email: opts.email.endsWith("@tel.pronoradar.app") ? "client@pronoradar.app" : opts.email,
        customer_name: "Client PronoRadar",
        return_url: `${opts.origin}/api/pay/return?id=${id}`,
        metadata: { payment_id: id },
      }),
    });
    await db().from("payments").update({ details: { saspay_session: s.id } }).eq("id", id);
    return { id, url: s.checkout_url };
  } catch (e) {
    await db().from("payments").update({ status: "refused", details: { error: String(e) } }).eq("id", id);
    throw e instanceof PaymentError ? e : new PaymentError("SasPay est injoignable pour le moment. Réessaie.");
  }
}

/** Vérifie un paiement auprès de SasPay et active l'abonnement s'il est payé avec le bon montant. */
export async function settlePayment(id: string): Promise<{ status: string; premiumUntil: string | null }> {
  const { data: pay } = await db().from("payments").select("id, status, amount, user_id, details").eq("id", id).maybeSingle();
  if (!pay) return { status: "unknown", premiumUntil: null };
  if (pay.status === "accepted") {
    const { data: p } = await db().from("profiles").select("premium_until").eq("id", pay.user_id).maybeSingle();
    return { status: "accepted", premiumUntil: p?.premium_until ?? null };
  }
  const session = (pay.details as { saspay_session?: string } | null)?.saspay_session;
  if (!session || !["pending", "refused"].includes(pay.status)) return { status: pay.status, premiumUntil: null };
  const st = await call<{ status?: string; transaction_status?: string }>(`/checkout-sessions/${encodeURIComponent(session)}/status/`);
  if (st.status === "PAID" || st.transaction_status === "SUCCESS") {
    const full = await call<{ amount?: string | number; currency?: string }>(`/checkout-sessions/${encodeURIComponent(session)}/`);
    const paid = Number(full.amount ?? NaN);
    if (!(paid >= pay.amount) || (full.currency && full.currency !== "XOF")) {
      await db().from("payments").update({ status: "refused", details: { ...(pay.details as object), check: full } }).eq("id", id);
      return { status: "refused", premiumUntil: null };
    }
    const { data: until } = await db().rpc("activate_payment", { p_id: id, p_method: "SasPay", p_details: { saspay: st } });
    return { status: "accepted", premiumUntil: (until as string | null) ?? null };
  }
  // Une tentative ratée (solde insuffisant, code faux…) ne clôt pas la session : le client peut réessayer sur la même page.
  // On ne refuse que si la session elle-même est en échec ou terminée ; un paiement refusé reste revérifié ensuite.
  if (["FAILED", "CANCELLED", "EXPIRED"].includes(st.status ?? "")) {
    await db().from("payments").update({ status: "refused", details: { ...(pay.details as object), saspay: st } }).eq("id", id).eq("status", "pending");
    return { status: "refused", premiumUntil: null };
  }
  // Garde la trace du dernier statut vu chez SasPay (utile pour comprendre un paiement bloqué).
  await db().from("payments").update({ details: { ...(pay.details as object), saspay: st } }).eq("id", id);
  return { status: "pending", premiumUntil: null };
}

/** Signature du webhook : HMAC-SHA256 de « timestamp.corps brut », horodatage à 5 minutes près. */
export function verifyWebhook(raw: string, signature: string | null, timestamp: string | null) {
  const secret = readKey("SASPAY_WEBHOOK_SECRET");
  if (!secret || !signature || !timestamp) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
