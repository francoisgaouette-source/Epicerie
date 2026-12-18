// Le Commis : circuit des recettes, géré depuis la console de L'Établi (Francois, 18 décembre 2026 : « Console, puis tout le monde »).
// Le même circuit que La Donne (console-jeux) : recu → banque → creation → produit → publie, ou ecarte.
// Déployée dans la base du Commis (d'abord la base d'essai du bêta). Elle vérifie la personne auprès du projet de la console
// (RPC console_suis_admin, avec le jeton de la console) et écrit avec la clé de service de sa propre base.
//   { action: "circuit" }                   → { jeux, existants, role }   (« jeux » : le nom que lit le moteur commun de la console)
//   { action: "ajouter", nom, site? }       → une recette ajoutée par l'équipe, à « banque » (gestion)
//   { action: "etape", id, etape }          → recu | banque | creation | ecarte (gestion)
//   { action: "fiche", id, fiche, prep }    → la fiche préparée par l'agent; « produit » si rien ne manque (gestion)
//   { action: "corriger", id, note }        → retour à « creation » avec la demande de corrections (gestion)
//   { action: "publier", id }               → la recette entre dans recettes_catalogue : tous les foyers la voient (gestion)
//   { action: "retirer", id }               → la recette sort de l'app et revient à « produit » (gestion)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CONSOLE_URL = "https://gandliltstmtfsmsjaew.supabase.co";
const CONSOLE_CLE = "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP"; // clé publique
const ORIGINES = /^https:\/\/(console\.letabli\.ai|[a-z0-9-]+\.francois-gaouette\.workers\.dev)$/;
const UUID = /^[0-9a-f-]{36}$/i;
const ETAPES = ["recu", "banque", "creation", "ecarte"];
const COLLECTIONS = ["30min", "garde-manger", "restants", "speciaux", "vege"];
const t = (v: unknown, n: number) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, n).trim();
const nb = (v: unknown, a: number, z: number) => { const k = Math.round(Number(v)); return Number.isFinite(k) ? Math.min(z, Math.max(a, k)) : 0; };
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "recette";

// La fiche dans le format des recettes de l'app (recettes.json) : rien d'autre n'est gardé
// deno-lint-ignore no-explicit-any
export function ficheValide(x: any) {
  const f = x && typeof x === "object" ? x : {};
  const tp = f.temps || {}, p = nb(tp.preparation, 0, 600), c = nb(tp.cuisson, 0, 1440);
  const etiquettes = (Array.isArray(f.etiquettes) ? f.etiquettes : []).map((e: unknown) => t(e, 30)).filter((e: string) => ["30min", "vegetarien", "restants"].includes(e));
  // deno-lint-ignore no-explicit-any
  const ingredients = (Array.isArray(f.ingredients) ? f.ingredients : []).slice(0, 40).map((i: any, k: number) => {
    const q = i?.quantite == null || i.quantite === "" ? null : Number(i.quantite);
    return { id: slug(t(i?.libelle, 80)) + "-" + k, libelle: t(i?.libelle, 80), quantite: q != null && Number.isFinite(q) && q > 0 ? Math.round(q * 100) / 100 : null,
      unite: t(i?.unite, 30), preparation: t(i?.preparation, 120) || null, au_gout: !!i?.au_gout, facultatif: !!i?.facultatif, deja_cuit: !!i?.deja_cuit };
  }).filter((i: { libelle: string }) => i.libelle);
  // deno-lint-ignore no-explicit-any
  const substitutions = (Array.isArray(f.substitutions) ? f.substitutions : []).slice(0, 10).map((s: any) => ({ remplace: t(s?.remplace, 80), par: t(s?.par, 120), note: t(s?.note, 200), validee: true }))
    .filter((s: { remplace: string; par: string }) => s.remplace && s.par);
  return {
    titre: t(f.titre, 120), langue: "fr-CA", portions: nb(f.portions, 1, 24) || 4,
    temps: { preparation: p, cuisson: c, total: p + c },
    collection: COLLECTIONS.includes(String(f.collection)) ? String(f.collection) : (p + c > 0 && p + c <= 30 ? "30min" : "garde-manger"),
    etiquettes, ingredients,
    etapes: (Array.isArray(f.etapes) ? f.etapes : []).slice(0, 25).map((e: unknown) => t(e, 1200)).filter(Boolean),
    substitutions, pour_doubler: t(f.pour_doubler, 300) || null,
    provenance: { source: /^https?:\/\//i.test(String(f.provenance?.source || "")) ? t(f.provenance.source, 500) : "", auteur: t(f.provenance?.auteur, 120) || "L’équipe du Commis" },
  };
}
// Ce qui manque pour publier (la même règle que l'encadré de la console)
export function manque(f: ReturnType<typeof ficheValide>) {
  const m: string[] = [];
  if (!f.titre) m.push("le titre");
  if (f.ingredients.length < 2) m.push("les ingrédients");
  if (f.etapes.length < 2) m.push("les étapes");
  if (!f.temps.total) m.push("le temps");
  return m;
}

Deno.serve(async (req: Request) => {
  const origine = req.headers.get("Origin") || "";
  const CORS: Record<string, string> = { "Access-Control-Allow-Origin": ORIGINES.test(origine) ? origine : "https://console.letabli.ai",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);

  const jeton = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return json({ erreur: "Connexion requise." }, 401);
  const consoleRpc = (fn: string, args: Record<string, unknown> = {}) =>
    fetch(`${CONSOLE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: CONSOLE_CLE, Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  const r = await consoleRpc("console_suis_admin");
  if (r.status === 401) return json({ erreur: "Connexion requise." }, 401);
  const role = r.ok ? await r.json() : null;
  if (!role) return json({ erreur: "Ce compte n'a pas accès à la console." }, 403);
  const noter = (geste: string, cible: string, detail: Record<string, unknown> = {}) =>
    consoleRpc("console_noter", { p_app: "commis", p_action: `commis.${geste}`, p_cible: cible, p_detail: detail }).catch(() => null);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const action = String(b.action || "");
  // Ce que lit la console : le texte du courriel et qui l'a envoyée vont dans « demande » (montrée dans la fiche)
  // deno-lint-ignore no-explicit-any
  const sortie = (x: any) => x && ({ ...x, demande: x.texte || x.de ? { de: x.de, texte: x.texte } : null });

  try {
    if (action === "circuit") {
      const [{ data, error }, ex] = await Promise.all([db.from("recettes_circuit").select("*").order("cree", { ascending: true }).limit(2000),
        db.from("recettes_catalogue").select("id, fiche->>titre").limit(2000)]);
      if (error) return json({ erreur: error.message }, 500);
      return json({ jeux: (data || []).map(sortie), existants: (ex.data || []).map((x: Record<string, unknown>) => ({ id: x.id, nom: x.titre, statut: "publie" })), role });
    }
    if (role !== "proprio" && role !== "gestion") return json({ erreur: "Votre accès permet seulement de consulter." }, 403);

    if (action === "ajouter") {
      const nom = t(b.nom, 120); if (!nom) return json({ erreur: "Le nom de la recette manque." }, 400);
      const site = /^https?:\/\//i.test(String(b.site || "")) ? t(b.site, 1000) : null;
      const { data, error } = await db.from("recettes_circuit").insert({ nom, site, etape: "banque" }).select("*").single();
      if (error) return json({ erreur: error.message }, 500);
      await noter("recette_ajouter", nom);
      return json({ ok: true, jeu: sortie(data) });
    }
    const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Recette invalide." }, 400);
    const { data: l, error: e0 } = await db.from("recettes_circuit").select("*").eq("id", id).maybeSingle();
    if (e0) throw e0; if (!l) return json({ erreur: "Recette introuvable." }, 404);
    const maj = async (champs: Record<string, unknown>) => {
      const { data, error } = await db.from("recettes_circuit").update({ ...champs, maj: new Date().toISOString() }).eq("id", id).select("*").single();
      if (error) throw error; return sortie(data);
    };

    if (action === "etape") {
      const etape = String(b.etape || ""); if (!ETAPES.includes(etape)) return json({ erreur: "Étape invalide." }, 400);
      if (l.etape === "publie") return json({ erreur: "Retirez d'abord la recette de l'app." }, 400);
      const jeu = await maj({ etape, ...(etape === "creation" && l.etape !== "creation" ? { prep: { etat: "a_preparer" } } : {}), note: b.note == null ? l.note : t(b.note, 2000) || null });
      await noter("recette_etape", l.nom, { etape });
      return json({ ok: true, jeu });
    }
    if (action === "fiche") {
      if (!["creation", "produit"].includes(l.etape)) return json({ erreur: "Cette recette n'est pas en création." }, 400);
      const fiche = ficheValide(b.fiche), m = manque(fiche), p = (b.prep && typeof b.prep === "object" ? b.prep : {}) as Record<string, unknown>;
      const prep = { etat: m.length ? "incomplet" : "complete", manque: m, doutes: (Array.isArray(p.doutes) ? p.doutes : []).slice(0, 8).map((x) => t(x, 300)).filter(Boolean),
        note: t(p.note, 600), cout: Number(p.cout) || 0, cout_total: (Number(l.prep?.cout_total) || 0) + (Number(p.cout) || 0), le: new Date().toISOString() };
      const jeu = await maj({ fiche, prep, etape: m.length ? "creation" : "produit" });
      await noter("recette_fiche", l.nom, { etat: prep.etat, cout: prep.cout });
      return json({ ok: true, jeu });
    }
    if (action === "corriger") {
      const note = t(b.note, 2000); if (!note) return json({ erreur: "Écrivez ce qu'il faut corriger." }, 400);
      if (l.etape === "publie") return json({ erreur: "Retirez d'abord la recette de l'app." }, 400);
      const jeu = await maj({ correction: { note, le: new Date().toISOString() }, etape: "creation", prep: { ...(l.prep || {}), etat: "a_preparer" } });
      await noter("recette_corriger", l.nom, { note });
      return json({ ok: true, jeu });
    }
    if (action === "publier") {
      if (l.etape !== "produit" || !l.fiche) return json({ erreur: "La fiche n'est pas prête." }, 400);
      const fiche = ficheValide(l.fiche); if (manque(fiche).length) return json({ erreur: "Il manque encore : " + manque(fiche).join(", ") + "." }, 400);
      const rid = l.recette_id || `${slug(fiche.titre)}-${id.slice(0, 5)}`;
      const le = new Date().toISOString();
      const { error } = await db.from("recettes_catalogue").upsert({ id: rid, fiche: { ...fiche, id: rid, revision: 1, etat: "publie", publie_le: le.slice(0, 10) }, publie_le: le });
      if (error) return json({ erreur: error.message }, 500);
      const jeu = await maj({ etape: "publie", recette_id: rid });
      await noter("recette_publier", l.nom, { recette: rid });
      return json({ ok: true, jeu });
    }
    if (action === "retirer") {
      if (l.etape !== "publie" || !l.recette_id) return json({ erreur: "Cette recette n'est pas publiée." }, 400);
      const { error } = await db.from("recettes_catalogue").delete().eq("id", l.recette_id);
      if (error) return json({ erreur: error.message }, 500);
      const jeu = await maj({ etape: "produit" });
      await noter("recette_retirer", l.nom, { recette: l.recette_id });
      return json({ ok: true, jeu });
    }
    return json({ erreur: "Action inconnue." }, 400);
  } catch (e) {
    console.error("console-recettes", e);
    return json({ erreur: (e as Error).message || "Erreur" }, 500);
  }
});
