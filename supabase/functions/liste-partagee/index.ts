// Le Commis : « Voici notre liste » — une liste d'épicerie ouverte par un lien, sans compte.
// creer (membre connecté) : fabrique un lien signé valide 7 jours pour une liste du foyer.
// lire / cocher (avec le lien) : montre la liste et permet de cocher; rien d'autre n'est accessible.
// Le lien est signé (HMAC) : impossible d'en fabriquer un pour une autre liste. Aucun secret de plus à configurer :
// la clé de signature est tirée de la clé service_role, qui ne quitte jamais le serveur.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const DUREE_JOURS = 7;
// La base d'essai du bêta (« Le Commis bêta ») donne des liens vers beta.lecommis.ai
const APP = (Deno.env.get("SUPABASE_URL") || "").includes("ziexohcbdaisjosfqxwi") ? "https://beta.lecommis.ai/" : "https://app.lecommis.ai/";
const CATS = ["Fruits et légumes", "Viandes et poissons", "Produits laitiers et œufs", "Boulangerie", "Épicerie sèche",
  "Surgelés", "Boissons", "Collations", "Hygiène et beauté", "Entretien ménager", "Autre"];
const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

// ---------- Signature du lien
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let CLE: CryptoKey | null = null;
async function cle() {
  if (CLE) return CLE;
  const brut = new TextEncoder().encode("liste-partagee:" + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  CLE = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", brut), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return CLE;
}
async function signer(charge: string) { return b64(new Uint8Array(await crypto.subtle.sign("HMAC", await cle(), new TextEncoder().encode(charge)))); }
async function jeton(liste_id: string) {
  const charge = liste_id + "." + Math.floor(Date.now() / 1000 + DUREE_JOURS * 86400).toString(36);
  return charge + "." + await signer(charge);
}
// Rend l'identifiant de la liste si le lien est valide et pas expiré, sinon null
async function verifier(t: unknown): Promise<string | null> {
  const m = /^([0-9a-f-]{36})\.([0-9a-z]+)\.([A-Za-z0-9_-]+)$/.exec(String(t || ""));
  if (!m) return null;
  if (parseInt(m[2], 36) * 1000 < Date.now()) return null;
  const attendu = await signer(m[1] + "." + m[2]);
  if (attendu.length !== m[3].length) return null;
  let diff = 0; for (let i = 0; i < attendu.length; i++) diff |= attendu.charCodeAt(i) ^ m[3].charCodeAt(i);
  return diff === 0 ? m[1] : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  let body: { action?: string; liste_id?: string; t?: string; id?: string; fait?: boolean } = {};
  try { body = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // 1. Un membre fabrique le lien d'une liste de son foyer
  if (body.action === "creer") {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: l } = await sb.from("listes").select("id, nom").eq("id", String(body.liste_id || "")).maybeSingle();
    if (!l) return json({ erreur: "Liste introuvable." }, 403);
    return json({ lien: APP + "liste.html?t=" + await jeton(l.id), nom: l.nom, jours: DUREE_JOURS });
  }

  // 2. Avec le lien : lire ou cocher
  const liste_id = await verifier(body.t);
  if (!liste_id) return json({ erreur: "Ce lien n'est plus valide. Demandez-en un nouveau." }, 403);
  const { data: liste } = await admin.from("listes").select("id, nom, foyer_id, lieu_id").eq("id", liste_id).maybeSingle();
  if (!liste) return json({ erreur: "Cette liste n'existe plus." }, 404);

  if (body.action === "cocher") {
    const fait = !!body.fait;
    const { data: it } = await admin.from("epicerie").select("id, nom, qte, fait").eq("id", String(body.id || "")).eq("liste_id", liste_id).maybeSingle();
    if (!it) return json({ erreur: "Article introuvable." }, 404);
    if (it.fait !== fait) {
      await admin.from("epicerie").update({ fait }).eq("id", it.id);
      // Comme dans l'app : un article acheté entre dans la réserve du lieu de la liste (si le produit a un rangement)
      if (liste.lieu_id) {
        const { data: prods } = await admin.from("produits").select("id, nom, espace_id").eq("foyer_id", liste.foyer_id);
        const p = (prods || []).find((x) => norm(x.nom) === norm(it.nom));
        if (p && p.espace_id) {
          const q = parseFloat(String(it.qte || "").replace(",", ".")), d = (fait ? 1 : -1) * (q > 0 ? q : 1);
          const { data: inv } = await admin.from("inventaire").select("stock").eq("produit_id", p.id).eq("lieu_id", liste.lieu_id).maybeSingle();
          const stock = Math.max(0, Number(inv?.stock || 0) + d);
          await admin.from("inventaire").upsert({ produit_id: p.id, lieu_id: liste.lieu_id, foyer_id: liste.foyer_id, stock, ...(stock === 0 ? { peremption: null } : {}), maj: new Date().toISOString() }, { onConflict: "produit_id,lieu_id" });
        }
      }
    }
    return json({ ok: true });
  }

  // Lire : les articles, rangés par rayon d'après la catégorie des produits du foyer
  const [{ data: arts }, { data: prods }] = await Promise.all([
    admin.from("epicerie").select("id, nom, qte, fait, cree").eq("liste_id", liste_id).order("cree"),
    admin.from("produits").select("nom, categorie").eq("foyer_id", liste.foyer_id),
  ]);
  const cat = new Map((prods || []).map((p) => [norm(p.nom), p.categorie]));
  const articles = (arts || []).slice(0, 300).map((a) => ({ id: a.id, nom: a.nom, qte: a.qte || "", fait: !!a.fait, rayon: cat.get(norm(a.nom)) || "Autre" }));
  return json({ nom: liste.nom, rayons: CATS, articles });
});
