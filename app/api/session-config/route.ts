import { isDemo } from "@/lib/http";
import { loadKeyOverrides } from "@/lib/keys";
import { saspayConfigured } from "@/lib/saspay";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Réglages publics pour la connexion dans le navigateur (clé publishable, faite pour être publique).
// « cinetpay » signale simplement qu'un paiement en ligne (SasPay) est disponible.
export async function GET() {
  await loadKeyOverrides();
  return Response.json({ demo: isDemo(), supabaseUrl: supabaseUrl(), supabaseKey: supabasePublishableKey(), payments: true, cinetpay: saspayConfigured() });
}
