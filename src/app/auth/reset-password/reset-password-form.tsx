"use client";

import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

export default function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const token = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") : null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) { setStatus("Ce lien de récupération est incomplet ou expiré. Demandez un nouveau lien."); return; }
    if (password.length < 8) { setStatus("Choisissez un mot de passe de 8 caractères minimum."); return; }
    if (password !== confirm) { setStatus("Les deux mots de passe ne correspondent pas."); return; }
    setPending(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });\n      if (result.error) throw new Error(result.error.message || "Le lien de récupération est invalide ou expiré.");
      setStatus("Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Le lien a expiré. Demandez-en un nouveau.");
    } finally { setPending(false); }
  }

  return (
    <main className="authPage">
      <section className="authCard">
        <Link href="/" className="brand">SENSTYLE<span>.</span></Link>
        <h1>Réinitialiser le mot de passe</h1>
        <p>Choisissez un nouveau mot de passe pour retrouver l’accès à votre compte.</p>
        <form className="register" onSubmit={submit}>
          <label>Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} /></label>
          <label>Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)} /></label>
          <button className="primary" disabled={pending}>{pending ? "Enregistrement…" : "Modifier le mot de passe"}</button>
          {status && <p role="status">{status}</p>}
        </form>
        <Link href="/">Retour à SENSTYLE</Link>
      </section>
    </main>
  );
}
