import { loadCalibration } from "@/lib/calibration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Taux de réussite réels par type de pari (publics : ce sont les chiffres du bilan).
export async function GET() {
  return Response.json(await loadCalibration().catch(() => null), { headers: { "Cache-Control": "public, s-maxage=3600" } });
}
