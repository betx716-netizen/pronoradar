import { loadKeyOverrides } from "@/lib/keys";
import { appOrigin } from "@/lib/kick";
import { findPlan } from "@/lib/plans";
import { PaymentError, createPayment, saspayConfigured } from "@/lib/saspay";
import { getViewer, unauthorized } from "@/lib/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Démarre un paiement SasPay et renvoie l'adresse de la page de paiement.
export async function POST(req: Request) {
  await loadKeyOverrides();
  const viewer = await getViewer(req);
  if (!viewer) return unauthorized();
  if (!saspayConfigured()) return Response.json({ error: "Le paiement en ligne n'est pas encore disponible." }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { plan?: string } | null;
  const plan = findPlan(body?.plan ?? "");
  if (!plan) return Response.json({ error: "Choisis une offre." }, { status: 400 });
  try {
    return Response.json(await createPayment({ userId: viewer.id, email: viewer.email, plan, origin: appOrigin(req) }));
  } catch (e) {
    return Response.json({ error: e instanceof PaymentError ? e.message : "Paiement impossible pour le moment." }, { status: 502 });
  }
}
