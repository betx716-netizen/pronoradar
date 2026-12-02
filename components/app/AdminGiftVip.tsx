"use client";

import { useState } from "react";
import { api } from "@/lib/client";

const CHOICES = [7, 30, 90, 365];

/** Administrateur : offrir le VIP à un compte sans paiement (ou le retirer). */
export function AdminGiftVip() {
  const [login, setLogin] = useState("");
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(d: number) {
    if (!login.trim()) return setNote({ ok: false, text: "Saisis le numéro ou l'email du compte." });
    if (d === 0 && !confirm(`Retirer le VIP de ${login.trim()} ?`)) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await api<{ premiumUntil: string | null }>("/api/admin/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login, days: d }) });
      setNote({
        ok: true,
        text: r.premiumUntil ? `VIP offert à ${login.trim()} jusqu'au ${new Date(r.premiumUntil).toLocaleDateString("fr-FR")}.` : `VIP retiré à ${login.trim()}.`,
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : String(err) });
    }
    setBusy(false);
  }

  return (
    <section className="space-y-3 rounded-3xl bg-surface p-5">
      <h3 className="font-display text-xl font-bold">Offrir le VIP</h3>
      <p className="text-sm text-muted">Sans paiement. La personne doit déjà avoir créé son compte. Les jours s&apos;ajoutent à un VIP en cours.</p>
      <input
        value={login}
        onChange={(e) => setLogin(e.target.value)}
        placeholder="Numéro ou email du compte"
        autoCapitalize="none"
        aria-label="Numéro ou email du compte"
        className="w-full rounded-2xl border-2 border-border bg-surface-2 px-4 py-2.5 outline-none focus:border-accent"
      />
      <div className="grid grid-cols-4 gap-2">
        {CHOICES.map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} className={`rounded-xl py-2 text-sm font-bold ${days === d ? "bg-accent text-on-accent" : "bg-surface-2 text-muted"}`}>
            {d === 365 ? "1 an" : `${d} j`}
          </button>
        ))}
      </div>
      {note && <p className={`text-[0.875rem] ${note.ok ? "text-success" : "text-danger"}`}>{note.text}</p>}
      <button type="button" onClick={() => send(days)} disabled={busy} className="w-full rounded-full bg-accent py-2.5 font-semibold text-on-accent disabled:opacity-60">
        {busy ? "…" : `Offrir ${days === 365 ? "1 an" : `${days} jours`} de VIP`}
      </button>
      <button type="button" onClick={() => send(0)} disabled={busy} className="w-full text-sm font-semibold text-muted underline">
        Retirer le VIP de ce compte
      </button>
    </section>
  );
}
