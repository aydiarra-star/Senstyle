"use client";

import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";
import { regions } from "@/modules/pilot";
import SellerProducts from "@/app/seller-products";

type SellerUser = { id: string; email: string; name?: string | null };
type Mode = "create" | "login" | "verify" | "forgot" | "application";

function throwIfAuthError<T extends { error?: { message?: string } | null }>(result: T, fallback: string): T {
  if (result.error) throw new Error(result.error.message || fallback);
  return result;
}

export default function SellerAccount({ region }: { region: string }) {
  const [mode, setMode] = useState<Mode>("create");
  const [user, setUser] = useState<SellerUser | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otp, setOtp] = useState("");
  const [shop, setShop] = useState("");
  const [selectedRegion, setSelectedRegion] = useState(region);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [showProducts, setShowProducts] = useState(false);

  useEffect(() => {
    let active = true;
    authClient.getSession().then(async ({ data }) => {
      if (!active || !data?.user) return;
      setUser(data.user as SellerUser);
      setMode("application");
      try {
        const response = await fetch("/api/v1/seller/products", { cache: "no-store" });
        if (active && response.ok) setShowProducts(true);
      } catch {}
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  function switchMode(next: Mode) {
    setStatus("");
    setMode(next);
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) { setStatus("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (password !== confirm) { setStatus("Les deux mots de passe ne correspondent pas."); return; }
    setPending(true);
    try {
      throwIfAuthError(await authClient.signUp.email({ email: email.trim().toLowerCase(), name: name.trim(), password }), "Impossible de créer le compte.");
      setMode("verify");
      setStatus("Un code de vérification vient d’être envoyé à votre adresse e-mail.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Impossible de créer le compte. Vérifiez les informations.");
    } finally { setPending(false); }
  }

  async function verifyEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      throwIfAuthError(await authClient.emailOtp.verifyEmail({ email: email.trim().toLowerCase(), otp: otp.trim() }), "Code incorrect ou expiré.");
      const { data } = await authClient.getSession();
      if (data?.user) {
        setUser(data.user as SellerUser);
        setMode("application");
        setStatus("Adresse e-mail vérifiée. Votre compte est actif.");
      } else {
        setMode("login");
        setStatus("Adresse vérifiée. Connectez-vous pour continuer.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Code incorrect ou expiré. Réessayez.");
    } finally { setPending(false); }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      throwIfAuthError(await authClient.signIn.email({ email: email.trim().toLowerCase(), password }), "E-mail ou mot de passe incorrect.");
      const { data } = await authClient.getSession();
      if (data?.user) { setUser(data.user as SellerUser); setMode("application"); setStatus(""); }
      else setStatus("Connexion non confirmée. Vérifiez votre adresse e-mail et réessayez.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "E-mail ou mot de passe incorrect.");
    } finally { setPending(false); }
  }

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      throwIfAuthError(await authClient.requestPasswordReset({
        email: email.trim().toLowerCase(),
        redirectTo: window.location.origin + "/auth/reset-password",
      }), "Impossible d’envoyer l’e-mail de récupération.");
      setStatus("Si un compte correspond à cette adresse, un e-mail de récupération vient d’être envoyé.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Impossible d’envoyer l’e-mail. Réessayez.");
    } finally { setPending(false); }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent) { setStatus("Votre consentement est nécessaire pour traiter la candidature."); return; }
    setPending(true);
    try {
      const response = await fetch("/api/v1/pilote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "vendeur", email: user?.email, shop, region: selectedRegion, consent }),
      });
      if (response.status === 401) { setUser(null); setMode("login"); setStatus("Reconnectez-vous pour envoyer votre candidature."); }
      else if (response.ok) {
        setStatus("Candidature enregistrée. Votre espace vendeur est maintenant accessible ; votre boutique reste en cours d’examen.");
        setShowProducts(true);
      }
      else if (response.status === 409) {
        setStatus("Une candidature existe déjà pour ce compte. Votre espace vendeur est accessible.");
        setShowProducts(true);
      }
      else if (response.status === 422) setStatus("Vérifiez le nom de la boutique, la région et votre consentement.");
      else setStatus("Service indisponible. Réessayez plus tard.");
    } catch {
      setStatus("Vérifiez votre connexion et réessayez.");
    } finally { setPending(false); }
  }

  async function signOut() {
    throwIfAuthError(await authClient.signOut(), "La déconnexion n’a pas abouti.");
    setUser(null);
    setShowProducts(false);
    setPassword("");
    setMode("login");
    setStatus("Vous êtes déconnecté.");
  }

  if (user && mode === "application" && showProducts) {
    return (
      <section className="sellerAuth">
        <p>Connecté avec <strong>{user.email}</strong>.</p>
        <SellerProducts />
        {status && <p role="status">{status}</p>}
        <button type="button" className="authTextButton" onClick={signOut}>Se déconnecter</button>
      </section>
    );
  }

  if (user && mode === "application") {
    return (
      <section className="sellerAuth">
        <h3>Votre compte vendeur</h3>
        <p>Connecté avec <strong>{user.email}</strong>. Votre compte est obligatoire pour déposer une candidature de boutique.</p>
        <p className="authNote">Après l’envoi de votre candidature, votre espace vendeur s’ouvre automatiquement pour ajouter vos premiers produits. La boutique et chaque produit restent soumis à validation.</p>
        <form className="register" onSubmit={submitApplication}>
          <label>Nom de la boutique<input name="shop" required minLength={2} maxLength={100} value={shop} onChange={e=>setShop(e.target.value)} placeholder="Nom de votre boutique" /></label>
          <label>Région<select value={selectedRegion} onChange={e=>setSelectedRegion(e.target.value)}>{regions.map(r=><option key={r} value={r}>{r}</option>)}</select></label>
          <label className="agree"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} />J’accepte que SENSTYLE conserve ces informations et me contacte par e-mail au sujet de ma candidature vendeur.</label>
          <button className="primary" disabled={pending}>{pending ? "Envoi…" : "Envoyer ma candidature"}</button>
        </form>
        <p className="authNote">La création d’un compte ne publie pas automatiquement une boutique. Chaque candidature est examinée par SENSTYLE. Aucun paiement n’est activé en préproduction.</p>
        {status && <p role="status">{status}</p>}
        <button type="button" className="authTextButton" onClick={signOut}>Se déconnecter</button>
      </section>
    );
  }

  return (
    <section className="sellerAuth">
      <h3>{mode === "create" ? "Créer votre compte vendeur" : mode === "login" ? "Se connecter" : mode === "verify" ? "Vérifier votre adresse e-mail" : "Récupérer votre compte"}</h3>
      <p>Un compte SENSTYLE vérifié est obligatoire pour proposer une boutique. L’ouverture reste soumise à validation.</p>
      {mode === "create" && <form className="register" onSubmit={createAccount}>
        <label>Nom complet<input autoComplete="name" required minLength={2} maxLength={100} value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Adresse e-mail<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.sn" /></label>
        <label>Mot de passe<input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} /></label>
        <label>Confirmer le mot de passe<input type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} /></label>
        <p className="authNote">Préproduction : utilisez une adresse et un mot de passe de test. Vérifiez votre e-mail pour activer le compte.</p>
        <button className="primary" disabled={pending}>{pending ? "Création…" : "Créer mon compte"}</button>
      </form>}
      {mode === "verify" && <form className="register" onSubmit={verifyEmail}>
        <label>Adresse e-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Code reçu par e-mail<input inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={8} value={otp} onChange={e=>setOtp(e.target.value)} /></label>
        <button className="primary" disabled={pending}>{pending ? "Vérification…" : "Vérifier mon adresse"}</button>
        <button type="button" className="authTextButton" onClick={async()=>{setPending(true);try{throwIfAuthError(await authClient.emailOtp.sendVerificationOtp({email:email.trim().toLowerCase(),type:"email-verification"}), "Envoi du code impossible.");setStatus("Un nouveau code a été envoyé.");}catch(e){setStatus(e instanceof Error?e.message:"Envoi impossible.");}finally{setPending(false);}}}>Renvoyer le code</button>
      </form>}
      {mode === "login" && <form className="register" onSubmit={signIn}>
        <label>Adresse e-mail<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Mot de passe<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
        <button className="primary" disabled={pending}>{pending ? "Connexion…" : "Se connecter"}</button>
        <button type="button" className="authTextButton" onClick={()=>switchMode("forgot")}>Mot de passe oublié ?</button>
      </form>}
      {mode === "forgot" && <form className="register" onSubmit={requestReset}>
        <label>Adresse e-mail du compte<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <button className="primary" disabled={pending}>{pending ? "Envoi…" : "Recevoir un lien de récupération"}</button>
        <button type="button" className="authTextButton" onClick={()=>switchMode("login")}>Retour à la connexion</button>
      </form>}
      {status && <p role="status">{status}</p>}
      <div className="authSwitch">
        {mode !== "create" && <button type="button" onClick={()=>switchMode("create")}>Créer un compte</button>}
        {mode !== "login" && <button type="button" onClick={()=>switchMode("login")}>J’ai déjà un compte</button>}
      </div>
    </section>
  );
}
