// Console HoldingAI : pont déployé DANS les projets du Commis, du Tiroir, du Gousset, du Seuil et de La Voûte (projet commun)
// et de HoldingAI Compte (même fichier).
// Aucun secret à ajouter : la fonction utilise la clé de service de son propre projet, et vérifie la personne
// auprès du projet du Commis (RPC console_suis_admin avec le jeton de la console). Le journal passe par console_noter.
//   { action: "tout" }                                   → données de l'app (console_donnees) + rôle
//   Le Tiroir  : { action: "foyer", id, geste: "activer" | "retirer", paiement? } → forfait 12 mois (gestion)
//   Le Gousset : { action: "demande", id, statut: "approved" | "declined" | "pending" } → demande d'accès (gestion)
//   Le Seuil et La Voûte : lecture seulement (« tout »)
//   HoldingAI Compte : { action: "statut_app", slug, statut: "beta" | null } → « Bêta » affiché dans l'app (gestion)
//   HoldingAI Compte, testeurs bêta : « tout » ajoute testeurs (console_testeurs);
//     { action: "testeurs_creer", nombre, prefixe } et { action: "testeur_actif", code, actif } (gestion) → { ok, crees?, testeurs }
//   HoldingAI Compte, avis de vive voix des testeurs : « tout » ajoute avis_testeurs (console_avis_testeurs);
//     { action: "avis_statut", id, statut: "nouveau" | "fait" | "ecarte" } (gestion)
//   HoldingAI Compte, animations à approuver : « tout » ajoute animations (console_animations);
//     { action: "animation_decider", id, statut: "approuvee" | "refusee" | "a_approuver", note? } (gestion)
//   HoldingAI Compte, idées et questions de la petite fenêtre commune (💡 et ?) : « tout » ajoute idees (table public.idees, lue ici
//     avec la clé de service : la table reste en dépôt seulement pour le public);
//     { action: "idee_statut", id, statut: "recue" | "etudiee" | "prevue" | "faite" | "non" } (gestion) → statut traduit pour la table
//   { action: "viralite" }                               → console_viralite() du projet (Commis, Gousset, Tiroir, HoldingAI Compte)
// Déployer avec verify_jwt = false : le jeton vient du projet du Commis, la vérification est faite ici.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const COMMIS_URL = "https://gandliltstmtfsmsjaew.supabase.co";
const COMMIS_CLE = "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP"; // clé publique
const ORIGINES = /^https:\/\/(console\.letabli\.ai|[a-z0-9-]+\.francois-gaouette\.workers\.dev)$/;
const UUID = /^[0-9a-f-]{36}$/i;
const PROJETS: Record<string, string> = { gandliltstmtfsmsjaew: "commis", inhheqccvhwybmcdboip: "tiroir", jdgflxesnaiumxodrkzd: "gousset", wuvpckyktoukttkbdzql: "seuil", wwakxuzuhmdmweluafiz: "compte" };
const APP = Object.entries(PROJETS).find(([ref]) => (Deno.env.get("SUPABASE_URL") || "").includes(ref))?.[1] || "inconnu";

Deno.serve(async (req: Request) => {
  const origine = req.headers.get("Origin") || "";
  const CORS: Record<string, string> = {
    "Access-Control-Allow-Origin": ORIGINES.test(origine) ? origine : "https://console.letabli.ai",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);

  const jeton = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return json({ erreur: "Connexion requise." }, 401);
  const commis = (fn: string, args: Record<string, unknown> = {}) =>
    fetch(`${COMMIS_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: COMMIS_CLE, Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const r = await commis("console_suis_admin");
  if (r.status === 401) return json({ erreur: "Connexion requise." }, 401);
  const role = r.ok ? await r.json() : null;
  if (!role) return json({ erreur: "Ce compte n'a pas accès à la console." }, 403);
  const noter = (geste: string, cible: string, detail: Record<string, unknown> = {}) =>
    commis("console_noter", { p_app: APP, p_action: `${APP}.${geste}`, p_cible: cible, p_detail: detail }).catch(() => null);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const action = String(b.action || "");

  try {
    if (action === "tout") {
      const { data, error } = await db.rpc("console_donnees");
      if (error) return json({ erreur: error.message }, 500);
      if (APP === "compte") {
        // Testeurs bêta : lus à part, pour que le reste s'affiche même si la table n'existe pas encore
        const [t, av, an, id] = await Promise.all([db.rpc("console_testeurs"), db.rpc("console_avis_testeurs"), db.rpc("console_animations"),
          db.from("idees").select("id, cree_le, probleme, contexte, frequence, solution_actuelle, prenom, courriel, visibilite, statut, source").order("cree_le", { ascending: false }).limit(500)]);
        return json({ ...data, role, testeurs: t.error ? null : t.data, testeurs_erreur: t.error ? t.error.message : null,
          avis_testeurs: av.error ? null : av.data, avis_testeurs_erreur: av.error ? av.error.message : null,
          animations: an.error ? null : an.data, animations_erreur: an.error ? an.error.message : null,
          idees: id.error ? null : id.data, idees_erreur: id.error ? id.error.message : null });
      }
      return json({ ...data, role });
    }
    if (action === "viralite") {
      const { data, error } = await db.rpc("console_viralite");
      if (error) return json({ erreur: error.message }, 500);
      return json(data);
    }
    if (role !== "proprio" && role !== "gestion") return json({ erreur: "Votre accès permet seulement de consulter." }, 403);

    if (APP === "tiroir" && action === "foyer") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Foyer invalide." }, 400);
      const { data: f } = await db.from("carnet_foyers").select("nom, paye_jusqua").eq("id", id).maybeSingle();
      if (!f) return json({ erreur: "Foyer introuvable." }, 404);
      let paye: string | null = null;
      if (b.geste === "activer") {
        const depart = new Date(Math.max(Date.now(), f.paye_jusqua ? new Date(f.paye_jusqua).getTime() : 0));
        depart.setFullYear(depart.getFullYear() + 1); paye = depart.toISOString();
      } else if (b.geste !== "retirer") return json({ erreur: "Geste inconnu." }, 400);
      const { error } = await db.from("carnet_foyers").update({ paye_jusqua: paye }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      if (b.paiement && Number.isInteger(Number(b.paiement))) await db.from("console_paiements").update({ active: true }).eq("id", Number(b.paiement));
      await noter("foyer", f.nom || id, { geste: b.geste, jusqua: paye });
      return json({ ok: true, paye_jusqua: paye });
    }
    if (APP === "compte" && action === "statut_app") {
      const slug = String(b.slug || ""); if (!/^[a-z0-9-]{2,40}$/.test(slug)) return json({ erreur: "App invalide." }, 400);
      const statut = b.statut === "beta" ? "beta" : null;
      const { data, error } = await db.rpc("console_statut_app", { p_slug: slug, p_statut: statut });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "App introuvable." : error.message }, 400);
      await noter("statut", data.nom, { statut: statut || "disponible" });
      return json({ ok: true, app: data });
    }
    if (APP === "compte" && (action === "testeurs_creer" || action === "testeur_actif")) {
      let crees: string[] | null = null;
      if (action === "testeurs_creer") {
        const nombre = Number(b.nombre); if (!Number.isInteger(nombre) || nombre < 1 || nombre > 100) return json({ erreur: "Entre 1 et 100 codes à la fois." }, 400);
        const prefixe = String(b.prefixe || "BETA").trim().toUpperCase(); if (!/^[A-Z0-9]{2,12}$/.test(prefixe)) return json({ erreur: "Le début du code : 2 à 12 lettres ou chiffres, sans espace." }, 400);
        const { data, error } = await db.rpc("console_testeurs_creer", { p_nombre: nombre, p_prefixe: prefixe, p_nom: "Testeur" });
        if (error) return json({ erreur: error.message }, 500);
        crees = data; await noter("testeurs", `${nombre} codes`, { prefixe, codes: data });
      } else {
        const code = String(b.code || ""); if (!/^[A-Z0-9]{2,12}-[A-Z0-9]{4,8}$/.test(code)) return json({ erreur: "Code invalide." }, 400);
        const { data, error } = await db.rpc("console_testeur_actif", { p_code: code, p_actif: !!b.actif });
        if (error) return json({ erreur: /introuvable/.test(error.message) ? "Code introuvable." : error.message }, 400);
        await noter("testeur", data.code, { actif: data.actif, nom: data.nom });
      }
      const { data: testeurs, error } = await db.rpc("console_testeurs");
      if (error) return json({ erreur: error.message }, 500);
      return json({ ok: true, crees, testeurs });
    }
    if (APP === "compte" && action === "avis_statut") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Avis invalide." }, 400);
      const statut = String(b.statut || ""); if (!["nouveau", "fait", "ecarte"].includes(statut)) return json({ erreur: "État invalide." }, 400);
      const { data, error } = await db.rpc("console_avis_statut", { p_id: id, p_statut: statut });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "Avis introuvable." : error.message }, 400);
      await noter("avis_testeur", id, { statut });
      return json({ ok: true, avis: data });
    }
    if (APP === "compte" && action === "animation_decider") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Animation invalide." }, 400);
      const statut = String(b.statut || ""); if (!["approuvee", "refusee", "a_approuver"].includes(statut)) return json({ erreur: "État invalide." }, 400);
      const note = b.note == null ? null : String(b.note).slice(0, 2000);
      const { data, error } = await db.rpc("console_animation_decider", { p_id: id, p_statut: statut, p_note: note });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "Animation introuvable." : error.message }, 400);
      await noter("animation", `${data.app} · ${data.titre}`, { statut, note });
      return json({ ok: true, animation: data });
    }
    if (APP === "compte" && action === "idee_statut") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Idée invalide." }, 400);
      // États de la console → états de la table idees
      const ETATS: Record<string, string> = { recue: "recue", etudiee: "a_explorer", prevue: "en_developpement", faite: "disponible", non: "non_retenue" };
      const statut = ETATS[String(b.statut || "")]; if (!statut) return json({ erreur: "État invalide." }, 400);
      const { data, error } = await db.from("idees").update({ statut }).eq("id", id).select("source").maybeSingle();
      if (error) return json({ erreur: error.message }, 500);
      if (!data) return json({ erreur: "Idée introuvable." }, 404);
      await noter("idee", id, { statut, source: data.source });
      return json({ ok: true });
    }
    if (APP === "gousset" && action === "demande") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Demande invalide." }, 400);
      const statut = String(b.statut || ""); if (!["approved", "declined", "pending"].includes(statut)) return json({ erreur: "État invalide." }, 400);
      const { data, error } = await db.from("access_requests").update({ status: statut }).eq("id", id).select("email").maybeSingle();
      if (error) return json({ erreur: error.message }, 500);
      if (!data) return json({ erreur: "Demande introuvable." }, 404);
      await noter("demande", data.email, { statut });
      return json({ ok: true });
    }
    return json({ erreur: "Action inconnue." }, 400);
  } catch (e) {
    console.error(action, String(e));
    return json({ erreur: "L'app ne répond pas. Réessayez dans un instant." }, 502);
  }
});
