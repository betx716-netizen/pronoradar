import { db } from "@/lib/supabase";
import { settlePayment, verifyWebhook } from "@/lib/saspay";
import { loadKeyOverrides } from "@/lib/keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Webhook SasPay. La signature est vérifiée, puis chaque paiement concerné est revérifié auprès de l'API.
export async function POST(req: Request) {
  await loadKeyOverrides();
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers.get("x-webhook-signature"), req.headers.get("x-webhook-timestamp"))) return Response.json({ error: "signature" }, { status: 401 });
  const body = JSON.parse(raw) as { event?: string; data?: { metadata?: { payment_id?: string } } };
  if (!body.event?.startsWith("transaction.")) return Response.json({ ok: true });
  const direct = body.data?.metadata?.payment_id;
  let ids: string[] = [];
  if (direct && /^PR[A-Z0-9]+$/.test(direct)) ids = [direct];
  else {
    // L'événement ne porte pas notre identifiant : on revérifie les paiements SasPay en attente des dernières 24 h.
    const { data } = await db().from("payments").select("id").in("status", ["pending", "refused"]).eq("method", "SasPay").gte("created_at", new Date(Date.now() - 86400_000).toISOString()).limit(30);
    ids = (data ?? []).map((p) => p.id);
  }
  for (const id of ids) await settlePayment(id).catch((e) => console.error("SasPay", id, e));
  return Response.json({ ok: true });
}
