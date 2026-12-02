import { DeleteError, deleteAccountByLogin } from "@/lib/accountDelete";
import { isDemo } from "@/lib/http";
import { normalizePhone, phoneLogin } from "@/lib/phone";
import { db } from "@/lib/supabase";
import { demoStore, getViewer } from "@/lib/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Administrateur : remet un nouveau mot de passe à un client qui a oublié le sien (aucun email ni SMS n'existe).
export async function POST(req: Request) {
  const viewer = await getViewer(req);
  if (!viewer?.admin) return Response.json({ error: "Réservé à l'administrateur." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { phone?: string; password?: string } | null;
  const phone = normalizePhone(body?.phone ?? "");
  const password = body?.password ?? "";
  if (!phone) return Response.json({ error: "Numéro invalide." }, { status: 400 });
  if (password.length < 6) return Response.json({ error: "Au moins 6 caractères." }, { status: 400 });

  if (isDemo()) {
    if (!demoStore().users.has(phone)) return Response.json({ error: "Aucun compte avec ce numéro." }, { status: 404 });
    demoStore().users.set(phone, password);
    return Response.json({ ok: true });
  }
  const { data: profile } = await db().from("profiles").select("id").or(`phone.eq.${phone},email.eq.${phoneLogin(phone)}`).maybeSingle();
  if (!profile) return Response.json({ error: "Aucun compte avec ce numéro." }, { status: 404 });
  const { error } = await db().auth.admin.updateUserById(profile.id, { password });
  if (error) return Response.json({ error: "Impossible de changer le mot de passe." }, { status: 502 });
  return Response.json({ ok: true });
}

// Administrateur : supprime définitivement le compte d'un client (numéro ou email).
export async function DELETE(req: Request) {
  const viewer = await getViewer(req);
  if (!viewer?.admin) return Response.json({ error: "Réservé à l'administrateur." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { login?: string } | null;
  try {
    await deleteAccountByLogin(String(body?.login ?? ""));
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Erreur." }, { status: e instanceof DeleteError ? e.status : 500 });
  }
}

// Administrateur : offre le VIP à un compte (numéro ou email) pour un nombre de jours, sans paiement.
// days = 0 retire le VIP. Chaque don est noté dans les paiements (méthode « Offert », 0 F) pour garder une trace.
export async function PATCH(req: Request) {
  const viewer = await getViewer(req);
  if (!viewer?.admin) return Response.json({ error: "Réservé à l'administrateur." }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { login?: string; days?: number } | null;
  const login = String(body?.login ?? "").trim().toLowerCase();
  const days = Math.round(Number(body?.days));
  if (!Number.isFinite(days) || days < 0 || days > 3650) return Response.json({ error: "Nombre de jours invalide (0 à 3650)." }, { status: 400 });
  const email = login.includes("@") ? login : (() => {
    const p = normalizePhone(login);
    return p ? phoneLogin(p) : "";
  })();
  if (!email) return Response.json({ error: "Saisis un numéro ou un email." }, { status: 400 });
  let { data: profile } = await db().from("profiles").select("id, premium_until").eq("email", email).maybeSingle();
  if (!profile) {
    // Compte créé mais jamais ouvert : pas encore de profil. On le retrouve dans les comptes, puis on crée son profil.
    const { data: list } = await db().auth.admin.listUsers({ perPage: 1000 });
    const user = list?.users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (user) {
      await db().from("profiles").upsert({ id: user.id, email }, { onConflict: "id" });
      profile = { id: user.id, premium_until: null };
    }
  }
  if (!profile) return Response.json({ error: "Aucun compte trouvé. La personne doit d'abord créer son compte." }, { status: 404 });
  const now = Date.now();
  const base = Math.max(now, profile.premium_until ? new Date(profile.premium_until).getTime() : 0);
  const until = days === 0 ? new Date(now).toISOString() : new Date(base + days * 86400000).toISOString();
  const { error } = await db().from("profiles").update({ premium_until: until }).eq("id", profile.id);
  if (error) return Response.json({ error: "Impossible de modifier le VIP." }, { status: 502 });
  if (days > 0)
    await db().from("payments").insert({ id: `GIFT${now.toString(36).toUpperCase()}`, user_id: profile.id, plan: "offert", amount: 0, days, status: "accepted", method: "Offert", paid_at: new Date().toISOString(), details: { by: viewer.email } });
  return Response.json({ ok: true, premiumUntil: days === 0 ? null : until });
}
