import { loadKeyOverrides } from "@/lib/keys";
import { appOrigin } from "@/lib/kick";
import { settlePayment } from "@/lib/saspay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Retour du client après la page SasPay : on revérifie auprès de SasPay, puis on renvoie vers l'app.
export async function GET(req: Request) {
  await loadKeyOverrides();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  let status = "pending";
  if (/^PR[A-Z0-9]+$/.test(id)) status = (await settlePayment(id).catch(() => ({ status: "pending" }))).status;
  return Response.redirect(`${appOrigin(req)}/?paiement=${status}`, 303);
}
