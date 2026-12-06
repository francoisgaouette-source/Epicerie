// Console HoldingAI : pont déployé DANS les projets du Commis, du Tiroir, du Gousset, du Seuil et de La Voûte (projet commun),
// de HoldingAI Compte et du Fanion (même fichier).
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
//   Le Fanion, banque de terrains (sortie de l'app le 6 décembre 2026, gérée ici) :
//     { action: "terrains" } → { terrains, demandes } (lecture); { action: "terrain_photos", demande? | terrain? } → { photos }
//     { action: "terrain_enregistrer", terrain, demande? } → crée ou corrige un terrain; avec demande : l'approuve (gestion)
//     { action: "terrain_refuser", demande } → la demande est refusée (gestion)
//     { action: "terrain_retirer", id, retire } → retiré de la banque pour tous, ou remis (gestion)
// Déployer avec verify_jwt = false : le jeton vient du projet du Commis, la vérification est faite ici.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const COMMIS_URL = "https://gandliltstmtfsmsjaew.supabase.co";
const COMMIS_CLE = "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP"; // clé publique
const ORIGINES = /^https:\/\/(console\.letabli\.ai|[a-z0-9-]+\.francois-gaouette\.workers\.dev)$/;
const UUID = /^[0-9a-f-]{36}$/i;
const PROJETS: Record<string, string> = { gandliltstmtfsmsjaew: "commis", inhheqccvhwybmcdboip: "tiroir", jdgflxesnaiumxodrkzd: "gousset", wuvpckyktoukttkbdzql: "seuil", wwakxuzuhmdmweluafiz: "compte", iuoaiambosdpsvsymupz: "fanion" };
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
    if (APP === "fanion" && action === "terrains") {
      const [te, de] = await Promise.all([db.from("terrains").select("id, data").limit(2000),
        db.from("terrains_proposes").select("id, groupe, statut, data").eq("statut", "propose").limit(300)]);
      if (te.error || de.error) return json({ erreur: (te.error || de.error)!.message }, 500);
      // Les photos de la carte restent à part (lues à l'ouverture d'une demande) : seulement leur nombre ici
      const demandes = (de.data || []).map((x) => {
        const { photos, ...d } = (x.data || {}) as Record<string, unknown>;
        return { ...d, id: x.id, groupe: x.groupe, statut: x.statut, n_photos: Array.isArray(photos) ? photos.length : 0 };
      });
      return json({ terrains: (te.data || []).map((x) => ({ ...(x.data || {}), id: x.id })), demandes, role });
    }
    if (APP === "fanion" && action === "terrain_photos") {
      if (b.demande) {
        const { data } = await db.from("terrains_proposes").select("data").eq("id", String(b.demande)).maybeSingle();
        return json({ photos: ((data?.data || {}) as Record<string, unknown>).photos || [] });
      }
      const { data } = await db.from("cartes_terrains").select("photos").eq("course_id", String(b.terrain || "")).maybeSingle();
      return json({ photos: data?.photos || [] });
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
    if (APP === "fanion" && action === "terrain_enregistrer") {
      const t = terrainValide(b.terrain);
      if (typeof t === "string") return json({ erreur: t }, 400);
      let dem: Record<string, unknown> | null = null;
      if (b.demande) {
        const { data } = await db.from("terrains_proposes").select("id, statut, data").eq("id", String(b.demande)).maybeSingle();
        if (!data) return json({ erreur: "Demande introuvable." }, 404);
        if (data.statut !== "propose") return json({ erreur: "Cette demande est déjà traitée." }, 409);
        dem = data.data as Record<string, unknown>;
        if (dem.type === "maj" && dem.courseId && !t.id) t.id = String(dem.courseId);
      }
      const maintenant = Date.now();
      const nouveau = !t.id;
      if (nouveau) t.id = `${slugTerrain(String(t.name))}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: avant } = await db.from("terrains").select("data").eq("id", t.id).maybeSingle();
      // On garde ce que la console ne montre pas (photo, source de la carte, date de création…)
      const ancien = (avant?.data || {}) as Record<string, unknown>;
      const photos = dem && Array.isArray(dem.photos) ? dem.photos as unknown[] : [];
      const data = { ...ancien, ...t, createdAt: ancien.createdAt || maintenant, updatedAt: maintenant,
        ...(dem ? { verifieLe: maintenant, approuveLe: ancien.approuveLe || maintenant } : {}), ...(photos.length ? { photosCarte: photos.length } : {}) };
      // Photo enlevée, et la fiche préparée par Samuel une fois acceptée ou refusée
      for (const k of ["photo", "photoSource"]) if ((data as Record<string, unknown>)[k] === null) delete (data as Record<string, unknown>)[k];
      if (b.sansFiche) delete (data as Record<string, unknown>).ficheProposee;
      const { error } = await db.from("terrains").upsert({ id: t.id, data });
      if (error) return json({ erreur: error.message }, 500);
      if (photos.length) await db.from("cartes_terrains").upsert({ course_id: t.id, photos, cree: maintenant });
      if (dem) await db.from("terrains_proposes").update({ statut: "approuve", data: { ...dem, statut: "approuve", decideLe: maintenant, decideUid: "console", courseId: t.id } }).eq("id", String(b.demande));
      await noter("terrain", String(t.name), { geste: dem ? "approuve" : nouveau ? "ajoute" : "corrige", id: t.id });
      return json({ ok: true, terrain: data });
    }
    if (APP === "fanion" && action === "terrain_refuser") {
      const { data } = await db.from("terrains_proposes").select("statut, data").eq("id", String(b.demande || "")).maybeSingle();
      if (!data) return json({ erreur: "Demande introuvable." }, 404);
      const d = data.data as Record<string, unknown>;
      const { error } = await db.from("terrains_proposes").update({ statut: "refuse", data: { ...d, statut: "refuse", decideLe: Date.now(), decideUid: "console" } }).eq("id", String(b.demande));
      if (error) return json({ erreur: error.message }, 500);
      await noter("terrain", String(((d.course || {}) as Record<string, unknown>).name || b.demande), { geste: "refuse" });
      return json({ ok: true });
    }
    if (APP === "fanion" && action === "terrain_retirer") {
      const id = String(b.id || "");
      const { data } = await db.from("terrains").select("data").eq("id", id).maybeSingle();
      if (!data) return json({ erreur: "Terrain introuvable." }, 404);
      const d = { ...(data.data as Record<string, unknown>), retire: !!b.retire, updatedAt: Date.now() };
      if (!b.retire) delete (d as Record<string, unknown>).retire;
      const { error } = await db.from("terrains").update({ data: d }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      await noter("terrain", String(d.name || id), { geste: b.retire ? "retire" : "remis" });
      return json({ ok: true });
    }
    return json({ erreur: "Action inconnue." }, 400);
  } catch (e) {
    console.error(action, String(e));
    return json({ erreur: "L'app ne répond pas. Réessayez dans un instant." }, 502);
  }
});

// ---------- Le Fanion : vérification d'un terrain envoyé par la console ----------
const slugTerrain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "terrain";
const texte = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
// deno-lint-ignore no-explicit-any
function terrainValide(x: any): Record<string, unknown> | string {
  if (!x || typeof x !== "object") return "Terrain manquant.";
  const name = texte(x.name, 120); if (name.length < 2) return "Donnez le nom du terrain.";
  const holes = Array.isArray(x.holes) ? x.holes : [];
  if (holes.length !== 9 && holes.length !== 18) return "Il faut 9 ou 18 trous.";
  const h = holes.map((y: { par?: unknown; si?: unknown }) => ({ par: Number(y?.par), si: Number(y?.si) }));
  const n = h.findIndex((y: { par: number }) => !Number.isInteger(y.par) || y.par < 3 || y.par > 6);
  if (n >= 0) return `Trou ${n + 1} : la normale va de 3 à 6.`;
  const sis = h.map((y: { si: number }) => y.si);
  if (sis.some((v: number) => !Number.isInteger(v) || v < 1 || v > 18) || new Set(sis).size !== sis.length) return "Handicaps des trous : chaque nombre une seule fois (1 = le plus difficile).";
  const tees = (Array.isArray(x.tees) ? x.tees : []).slice(0, 10).map((t: { name?: unknown; rating?: unknown; slope?: unknown }) => {
    const r = Number(String(t?.rating ?? "").replace(",", ".")), s = Number(t?.slope);
    return { name: texte(t?.name, 30), rating: Number.isFinite(r) && r > 0 ? r : "", slope: Number.isFinite(s) && s > 0 ? s : "" };
  }).filter((t: { name: string }) => t.name);
  if (!tees.length) return "Ajoutez au moins un tertre.";
  const bad = tees.find((t: { rating: number | string; slope: number | string }) => (t.rating !== "" && (Number(t.rating) < 50 || Number(t.rating) > 90)) || (t.slope !== "" && (Number(t.slope) < 55 || Number(t.slope) > 155)));
  if (bad) return `Tertre ${bad.name} : évaluation entre 50 et 90, slope entre 55 et 155.`;
  const id = x.id == null || x.id === "" ? "" : texte(x.id, 80);
  if (id && !/^[\w-]+$/.test(id)) return "Identifiant invalide.";
  const site = texte(x.site, 200), region = texte(x.region, 80);
  return { ...(id ? { id } : {}), name, city: texte(x.city, 80), ...(region ? { region } : {}), ...(site ? { site } : {}),
    descriptif: texte(x.descriptif, 400), sim: !!x.sim, holes: h, tees, ...photoValide(x) };
}
// La photo du terrain : une image JPEG réduite par la console (comme dans l'app), ou null pour l'enlever
// deno-lint-ignore no-explicit-any
function photoValide(x: any): Record<string, unknown> {
  if (x.photo === null) return { photo: null, photoSource: null };
  if (typeof x.photo !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.photo) || x.photo.length > 600e3) return {};
  const ps = x.photoSource && typeof x.photoSource === "object" ? x.photoSource : null;
  const lien = (u: unknown) => /^https?:\/\//i.test(String(u || "")) ? texte(u, 500) : "";
  return { photo: x.photo, photoSource: ps ? { page: lien(ps.page), domaine: texte(ps.domaine, 80), credit: texte(ps.credit, 120) } : null };
}

