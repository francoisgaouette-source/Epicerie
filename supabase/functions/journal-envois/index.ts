// Journal des textos envoyés par les apps (Le Fanion d'abord), pour la console de L'Établi (pilote Fanion, 7 décembre 2026).
// Trois appels :
//   1. Le serveur de l'app, AVANT d'envoyer, avec le jeton du membre (compte L'Établi, revérifié ici) :
//        { action: "ouvrir", app, sorte, groupe, offre, nb, simule }  →  { lot, jeton }
//      Le jeton (aléatoire, gardé seulement sous forme d'empreinte) sert d'adresse de retour aux confirmations de Twilio.
//   2. Le serveur de l'app, APRÈS l'envoi : { action: "resultats", lot, jeton, envois: [{ dest, statut, sid, raison, code }] }
//   3. Twilio, plus tard, pour chaque texto (StatusCallback) : formulaire MessageSid, MessageStatus, To, ErrorCode,
//      à l'adresse ?lot=…&j=… donnée au moment de l'envoi.
// Les appels 2 et 3 peuvent arriver dans n'importe quel ordre, et plusieurs fois : console_noter_envoi ne compte
// chaque texto qu'une fois et ne fait jamais reculer un statut. Seuls les 4 derniers chiffres du numéro sont gardés.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const APPS = ["fanion", "lechange"];
const b64u = (s: string) => { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const empreinte = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const court = (v: unknown, max: number) => { const s = String(v ?? "").trim(); return s ? s.slice(0, max) : null; };
const fin4 = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 4 ? d.slice(-4) : null; };

// Compte L'Établi (HoldingAI Compte) : jeton signé, vérifié avec ses clés publiques
const HAI_ISS = "https://wwakxuzuhmdmweluafiz.supabase.co/auth/v1";
let CLES: JsonWebKey[] | null = null, CLES_A = 0;
async function cles() {
  if (CLES && Date.now() - CLES_A < 3600e3) return CLES;
  const r = await fetch(HAI_ISS + "/.well-known/jwks.json");
  CLES = (await r.json()).keys || []; CLES_A = Date.now(); return CLES!;
}
async function membre(tok: string): Promise<string> {
  const [h, p, sig] = tok.split("."); if (!sig) throw new Error("jeton manquant");
  const tete = JSON.parse(new TextDecoder().decode(b64u(h))), corps = JSON.parse(new TextDecoder().decode(b64u(p)));
  if (corps.iss !== HAI_ISS) throw new Error("jeton inconnu");
  // deno-lint-ignore no-explicit-any
  const jwk: any = (await cles()).find((k: any) => k.kid === tete.kid); if (!jwk) throw new Error("clé inconnue");
  const ec = jwk.kty === "EC";
  const cle = await crypto.subtle.importKey("jwk", jwk, ec ? { name: "ECDSA", namedCurve: jwk.crv || "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify(ec ? { name: "ECDSA", hash: "SHA-256" } : "RSASSA-PKCS1-v1_5", cle, b64u(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok || corps.exp < Date.now() / 1000 || !corps.sub) throw new Error("jeton invalide");
  return String(corps.sub);
}

// Raisons d'échec de Twilio, en mots simples (https://www.twilio.com/docs/api/errors)
const RAISONS: Record<string, string> = {
  "21211": "Numéro invalide",
  "21408": "Pays non permis pour l’envoi",
  "21610": "La personne a répondu STOP : elle ne reçoit plus nos textos",
  "21614": "Ce numéro n’est pas un cellulaire",
  "30003": "Téléphone éteint ou hors réseau",
  "30004": "Le texto a été bloqué par la personne",
  "30005": "Numéro inconnu ou plus en service",
  "30006": "Ligne fixe, ou opérateur qui refuse les textos",
  "30007": "Bloqué par l’opérateur (filtre anti-pourriel)",
  "30008": "Erreur de l’opérateur, raison inconnue",
  "30034": "Le numéro d’envoi n’est pas encore enregistré auprès des opérateurs",
};
export const raison = (code: string | null, brut: string | null) => (code && RAISONS[code]) || brut || (code ? `Erreur Twilio ${code}` : null);
// Statut Twilio → statut du journal (null : étape intermédiaire sans intérêt)
export const statutTwilio = (s: string) => ({ delivered: "livre", undelivered: "echoue", failed: "echoue", sent: "envoye", queued: "envoye", accepted: "envoye", sending: "envoye" } as Record<string, string>)[s] || null;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const url = new URL(req.url);
  const lotValide = async (lot: unknown, jeton: unknown) => {
    if (!UUID.test(String(lot || "")) || String(jeton || "").length < 20) return null;
    const { data } = await db.from("console_envoi_lots").select("id, jeton_hash, nb, expediteur").eq("id", String(lot)).maybeSingle();
    if (!data || data.jeton_hash !== await empreinte(String(jeton))) return null;
    return data;
  };

  // 3. Confirmation de Twilio (formulaire)
  if (url.searchParams.has("lot")) {
    const l = await lotValide(url.searchParams.get("lot"), url.searchParams.get("j"));
    if (!l) return new Response("", { status: 403 });
    let f: FormData; try { f = await req.formData(); } catch { return new Response("", { status: 400 }); }
    const st = statutTwilio(String(f.get("MessageStatus") || ""));
    const dest = fin4(f.get("To"));
    if (st && dest) {
      const code = court(f.get("ErrorCode"), 20);
      const { error } = await db.rpc("console_noter_envoi", { p_lot: l.id, p_dest: dest, p_statut: st, p_sid: court(f.get("MessageSid"), 64), p_raison: st === "echoue" ? raison(code, null) : null, p_code: code });
      if (error) { console.error("confirmation", error.message); return new Response("", { status: 500 }); }
    }
    return new Response(null, { status: 204 });
  }

  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }

  // 1. Ouvrir un lot (avant l'envoi)
  if (b.action === "ouvrir") {
    let uid: string;
    try { uid = await membre((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "")); }
    catch { return json({ erreur: "Connexion requise." }, 401); }
    const app = String(b.app || "");
    if (!APPS.includes(app)) return json({ erreur: "App inconnue." }, 400);
    const nb = Math.max(0, Math.min(100, Number(b.nb) || 0));
    // Garde-fou : au plus 30 lots par membre et par heure (le serveur de l'app en permet 10)
    const { count } = await db.from("console_envoi_lots").select("id", { count: "exact", head: true }).eq("expediteur", uid).gte("cree", new Date(Date.now() - 3600e3).toISOString());
    if ((count || 0) >= 30) return json({ erreur: "Trop d’envois notés." }, 429);
    const jeton = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const { data, error } = await db.from("console_envoi_lots").insert({
      app, sorte: b.sorte === "invitation" ? "invitation" : "texto", expediteur: uid,
      groupe: court(b.groupe, 80), offre: court(b.offre, 80), nb, simule: b.simule === true, jeton_hash: await empreinte(jeton),
    }).select("id").single();
    if (error) { console.error("ouvrir", error.message); return json({ erreur: "Non noté." }, 500); }
    return json({ lot: data.id, jeton });
  }

  // 2. Résultats de l'envoi
  if (b.action === "resultats") {
    const l = await lotValide(b.lot, b.jeton);
    if (!l) return json({ erreur: "Lot inconnu." }, 403);
    const envois = (Array.isArray(b.envois) ? b.envois : []).slice(0, Math.max(l.nb, 1)) as Record<string, unknown>[];
    let notes = 0;
    for (const e of envois) {
      const dest = fin4(e.dest);
      const st = ["envoye", "echoue", "simule"].includes(String(e.statut)) ? String(e.statut) : null;
      if (!dest || !st) continue;
      const code = court(e.code, 20);
      const { error } = await db.rpc("console_noter_envoi", { p_lot: l.id, p_dest: dest, p_statut: st, p_sid: court(e.sid, 64), p_raison: st === "echoue" ? raison(code, court(e.raison, 300)) : null, p_code: code });
      if (error) console.error("resultat", error.message); else notes++;
    }
    return json({ ok: true, notes });
  }
  return json({ erreur: "Action inconnue." }, 400);
});
