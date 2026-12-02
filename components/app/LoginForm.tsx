"use client";

import { useState } from "react";
import { MANUAL_PAYMENT } from "@/lib/plans";
import { confirmWithCode, isEmail, resendConfirmation, sendPasswordReset, signIn, signUp } from "@/lib/session";

/** Connexion ou création de compte avec le numéro de téléphone (sans SMS) ou un email (lien de confirmation). */
export function LoginForm({ intro, defaultMode = "signup", onDone }: { intro?: string; defaultMode?: "signup" | "login"; onDone?: () => void }) {
  const [mode, setMode] = useState<"signup" | "login">(defaultMode);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [awaiting, setAwaiting] = useState(false);

  async function checkCode() {
    setBusy(true);
    setError(null);
    try {
      await confirmWithCode(phone, code);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }
  const byEmail = isEmail(phone);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (mode === "signup" && password !== confirm) return setError("Les deux mots de passe ne sont pas identiques.");
    setBusy(true);
    try {
      if (mode === "signup") {
        if ((await signUp(phone, password)) === "confirm") {
          setInfo(`Compte créé. Un email vient d'être envoyé à ${phone.trim()} : saisis le code qu'il contient, ou clique sur son lien (regarde aussi dans les spams).`);
          setAwaiting(true);
          setPassword("");
          setConfirm("");
          setMode("login");
          setBusy(false);
          return;
        }
      } else await signIn(phone, password);
      onDone?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Compte email pas encore confirmé : on propose directement de saisir le code reçu.
      if (byEmail && /confirm/i.test(msg)) {
        setAwaiting(true);
        setInfo("Ton compte n'est pas encore confirmé. Saisis le code reçu par email, ou renvoie-le.");
      } else setError(msg);
    }
    setBusy(false);
  }

  const input = "w-full rounded-2xl border-2 border-border bg-surface px-4 py-3 outline-none focus:border-accent";
  const help = `Bonjour, j'ai oublié le mot de passe de mon compte PronoRadar (numéro : ${phone || "…"}).`;

  async function resend() {
    setBusy(true);
    try {
      await resendConfirmation(phone);
      setError(null);
      setInfo("Nouvel email de confirmation envoyé (code et lien).");
      setAwaiting(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  async function askReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (byEmail) {
        await sendPasswordReset(phone);
        setForgotSent(true);
        setBusy(false);
        return;
      }
      const res = await fetch("/api/auth/forgot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const d = await res.json().catch(() => null);
      if (!res.ok) throw new Error(d?.error ?? "Demande impossible. Réessaie.");
      setForgotSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    setBusy(false);
  }

  if (forgot) {
    return (
      <form onSubmit={askReset} className="space-y-3">
        <p className="text-[0.9375rem] font-semibold">Mot de passe oublié</p>
        {forgotSent ? (
          <>
            {byEmail ? (
              <p className="rounded-2xl bg-success-soft p-3 text-[0.9375rem] text-success">
                Si un compte existe pour {phone.trim()}, un lien pour choisir un nouveau mot de passe vient d&apos;être envoyé par email (regarde aussi dans les spams).
              </p>
            ) : (
            <>
            <p className="rounded-2xl bg-success-soft p-3 text-[0.9375rem] text-success">
              Demande envoyée. Tu vas recevoir ton nouveau mot de passe sur WhatsApp au {phone}. Tu pourras ensuite le changer dans Mon compte.
            </p>
            <a
              href={`https://wa.me/${MANUAL_PAYMENT.whatsapp}?text=${encodeURIComponent(help)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full rounded-full bg-[#1f9d55] py-3 text-center font-semibold text-white"
            >
              Nous écrire sur WhatsApp
            </a>
            </>
            )}
          </>
        ) : (
          <>
            <p className="text-[0.875rem] text-muted">
              Saisis le numéro ou l&apos;email de ton compte. Avec un email, tu reçois un lien pour choisir un nouveau mot de passe ; avec un numéro, un nouveau mot de passe sur WhatsApp.
            </p>
            <label className="block">
              <span className="mb-1 block text-[0.875rem] font-medium">Numéro ou email</span>
              <input autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07 00 00 00 00 ou nom@email.com" className={input} required />
            </label>
            {error && <p className="text-[0.875rem] text-danger">{error}</p>}
            <button disabled={busy} className="w-full rounded-full bg-accent py-3.5 font-semibold text-white disabled:opacity-60">
              {busy ? "Envoi…" : byEmail ? "Recevoir le lien par email" : "Recevoir un nouveau mot de passe"}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            setForgot(false);
            setForgotSent(false);
            setMode("login");
            setError(null);
          }}
          className="w-full py-2 text-[0.875rem] font-medium text-muted"
        >
          Retour à la connexion
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex rounded-full bg-surface-3 p-1 text-[0.9375rem] font-semibold" role="tablist">
        {(
          [
            ["signup", "Créer un compte"],
            ["login", "Se connecter"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`flex-1 rounded-full py-2 ${mode === m ? "bg-surface shadow-sm" : "text-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {intro && <p className="text-[0.9375rem] text-muted">{intro}</p>}
      <label className="block">
        <span className="mb-1 block text-[0.875rem] font-medium">Numéro de téléphone ou email</span>
        <input
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="07 00 00 00 00 ou nom@email.com"
          className={input}
          required
        />
        {mode === "signup" && byEmail && <span className="mt-1 block text-[0.8125rem] text-muted">Un lien de confirmation te sera envoyé par email.</span>}
      </label>
      <label className="block">
        <span className="mb-1 flex items-baseline justify-between text-[0.875rem] font-medium">
          Mot de passe
          <button type="button" onClick={() => setShow(!show)} className="text-[0.8125rem] font-semibold text-accent">
            {show ? "Masquer" : "Afficher"}
          </button>
        </span>
        <input
          type={show ? "text" : "password"}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "signup" ? "Au moins 6 caractères" : ""}
          minLength={6}
          className={input}
          required
        />
      </label>
      {mode === "signup" && (
        <label className="block">
          <span className="mb-1 block text-[0.875rem] font-medium">Confirme le mot de passe</span>
          <input type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={6} className={input} required />
        </label>
      )}
      {error && (
        <p className="text-[0.875rem] text-danger">
          {error}
          {/confirm/i.test(error) && byEmail && (
            <button type="button" onClick={resend} className="ml-1 font-semibold underline">
              Renvoyer le lien
            </button>
          )}
        </p>
      )}
      {mode === "signup" && (
        <p className="text-[0.8125rem] text-muted">
          En créant un compte, tu confirmes avoir 18 ans ou plus et accepter les{" "}
          <a href="/cgu" target="_blank" className="underline">
            conditions d&apos;utilisation
          </a>{" "}
          et la{" "}
          <a href="/confidentialite" target="_blank" className="underline">
            politique de confidentialité
          </a>
          .
        </p>
      )}
      {info && (
        <div className="rounded-2xl bg-success-soft p-3 text-[0.9375rem] text-success">
          <p>{info}</p>
          {awaiting && byEmail && (
            <div className="mt-3 flex gap-2">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="Code à 6 chiffres"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border-2 border-border bg-surface px-3 py-2 text-lg tracking-[0.3em] text-text outline-none focus:border-accent"
              />
              <button type="button" onClick={checkCode} disabled={busy || code.replace(/\D/g, "").length < 6} className="rounded-xl bg-accent px-4 font-bold text-on-accent disabled:opacity-50">
                Valider
              </button>
            </div>
          )}
          {byEmail && (
            <button type="button" onClick={resend} disabled={busy} className="mt-2 font-semibold underline disabled:opacity-60">
              Pas reçu ? Renvoyer l'email
            </button>
          )}
        </div>
      )}
      <button disabled={busy} className="w-full rounded-full bg-accent py-3.5 font-semibold text-white disabled:opacity-60">
        {busy ? "Un instant…" : mode === "signup" ? "Créer mon compte" : "Me connecter"}
      </button>
      <button
        type="button"
        onClick={() => {
          setForgot(true);
          setError(null);
        }}
        className="w-full rounded-full border-2 border-border py-3 text-[0.9375rem] font-semibold text-muted"
      >
        Mot de passe oublié ?
      </button>
    </form>
  );
}
