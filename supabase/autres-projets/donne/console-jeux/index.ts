// La Donne : circuit d'ajout de jeux, géré depuis la console de L'Établi (14 décembre 2026, demande de Francois).
// Déployée DANS le projet de La Donne (d'abord la base d'essai du bêta). Même circuit que les Terrains du Fanion :
// recu → banque → creation → produit → publie, ou ecarte. Aucun secret à ajouter : la fonction utilise la clé de service
// de son propre projet et vérifie la personne auprès du projet de la console (RPC console_suis_admin, jeton de la console).
//   { action: "circuit" }                         → { jeux, existants, role } (les demandes des organisateurs entrent à « recu »)
//   { action: "ajouter", nom, site? }             → un jeu ajouté par l'équipe, à « banque » (gestion)
//   { action: "etape", id, etape }                → recu | banque | creation | ecarte (gestion)
//   { action: "fiche", id, fiche, prep }          → la fiche préparée par l'agent; « produit » si rien ne manque (gestion)
//   { action: "corriger", id, note }              → retour à « creation » avec la demande de corrections (gestion)
//   { action: "publier", id }                     → le jeu entre dans l'app (table jeux, « approuve ») (gestion)
//   { action: "retirer", id }                     → le jeu sort de l'app et revient à « produit » (gestion)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CONSOLE_URL = "https://gandliltstmtfsmsjaew.supabase.co";
const CONSOLE_CLE = "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP"; // clé publique
const ORIGINES = /^https:\/\/(console\.letabli\.ai|[a-z0-9-]+\.francois-gaouette\.workers\.dev)$/;
const UUID = /^[0-9a-f-]{36}$/i;
const KINDS = ["Cartes", "Dominos", "Dés", "Société"];
const ETAPES = ["recu", "banque", "creation", "ecarte"];
const t = (v: unknown, n: number) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, n).trim();
const n = (v: unknown, a: number, z: number) => { const k = Math.round(Number(v)); return Number.isFinite(k) ? Math.min(z, Math.max(a, k)) : null; };

// La fiche dans le format des jeux de l'app (normUser de app.js) : rien d'autre n'est gardé
// deno-lint-ignore no-explicit-any
export function ficheValide(x: any) {
  const f = x && typeof x === "object" ? x : {};
  const min = n(f.min, 1, 20), max = n(f.max, 1, 20);
  const sources = (Array.isArray(f.sources) ? f.sources : []).slice(0, 8)
    .map((s: Record<string, unknown>) => ({ titre: t(s?.titre, 120), url: /^https?:\/\//i.test(String(s?.url || "")) ? t(s.url, 500) : "" })).filter((s: { url: string }) => s.url);
  return { name: t(f.name, 60), kind: KINDS.includes(String(f.kind)) ? String(f.kind) : "Cartes", min, max: max && min ? Math.max(min, max) : max,
    time: t(f.time, 30), gear: t(f.gear, 140), score: f.score === "low" || f.score === "high" ? f.score : null, quick: t(f.quick, 220),
    setup: t(f.setup, 4000), play: t(f.play, 4000), end: t(f.end, 4000), tip: t(f.tip, 300), author: "L’équipe de La Donne", sources };
}
// Ce qui manque pour publier (la même règle que l'encadré de la console)
export function manque(f: ReturnType<typeof ficheValide>) {
  const m: string[] = [];
  if (!f.name) m.push("le nom");
  if (!f.min || !f.max) m.push("le nombre de joueurs");
  if (!f.time) m.push("la durée");
  if (!f.gear) m.push("le matériel");
  if (!f.quick) m.push("le résumé en une phrase");
  if (!f.setup) m.push("la mise en place");
  if (!f.play) m.push("le déroulement");
  if (!f.end) m.push("la fin et les points");
  if (!f.sources.length) m.push("au moins une source");
  return m;
}
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 34) || "jeu";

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
    consoleRpc("console_noter", { p_app: "donne", p_action: `donne.${geste}`, p_cible: cible, p_detail: detail }).catch(() => null);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const action = String(b.action || "");
  const ligne = async (id: string) => {
    const { data, error } = await db.from("jeux_circuit").select("*").eq("id", id).maybeSingle();
    if (error) throw error; return data;
  };

  try {
    if (action === "circuit") {
      // Les demandes des organisateurs (jeux_proposes, encore « propose ») entrent dans le circuit à « recu »
      const { data: dem } = await db.from("jeux_proposes").select("id, data, statut").eq("statut", "propose").limit(500);
      const { data: deja } = await db.from("jeux_circuit").select("demande").not("demande", "is", null).limit(5000);
      const lies = new Set((deja || []).map((x) => x.demande));
      const nouveaux = (dem || []).filter((d) => !lies.has(d.id)).map((d) => ({ nom: t(d.data?.nom || d.data?.name, 80) || "Sans nom", site: t(d.data?.site, 500) || null, demande: d.id }));
      if (nouveaux.length) await db.from("jeux_circuit").insert(nouveaux);
      const [{ data, error }, ex] = await Promise.all([db.from("jeux_circuit").select("*").order("cree", { ascending: true }).limit(2000),
        db.from("jeux").select("id, data->>name, statut").limit(2000)]);
      if (error) return json({ erreur: error.message }, 500);
      return json({ jeux: data, existants: (ex.data || []).map((x: Record<string, unknown>) => ({ id: x.id, nom: x.name, statut: x.statut })), role });
    }
    if (role !== "proprio" && role !== "gestion") return json({ erreur: "Votre accès permet seulement de consulter." }, 403);

    if (action === "ajouter") {
      const nom = t(b.nom, 80); if (!nom) return json({ erreur: "Le nom du jeu manque." }, 400);
      const site = /^https?:\/\//i.test(String(b.site || "")) ? t(b.site, 500) : null;
      const { data, error } = await db.from("jeux_circuit").insert({ nom, site, etape: "banque" }).select("*").single();
      if (error) return json({ erreur: error.message }, 500);
      await noter("jeu_ajouter", nom);
      return json({ ok: true, jeu: data });
    }
    const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Jeu invalide." }, 400);
    const l = await ligne(id); if (!l) return json({ erreur: "Jeu introuvable." }, 404);
    const maj = async (champs: Record<string, unknown>) => {
      const { data, error } = await db.from("jeux_circuit").update({ ...champs, maj: new Date().toISOString() }).eq("id", id).select("*").single();
      if (error) throw error; return data;
    };

    if (action === "etape") {
      const etape = String(b.etape || ""); if (!ETAPES.includes(etape)) return json({ erreur: "Étape invalide." }, 400);
      if (l.etape === "publie") return json({ erreur: "Retirez d'abord le jeu de l'app." }, 400);
      if (l.demande && (etape === "ecarte" || l.etape === "ecarte"))
        await db.from("jeux_proposes").update({ statut: etape === "ecarte" ? "refuse" : "propose" }).eq("id", l.demande);
      const jeu = await maj({ etape, ...(etape === "creation" && l.etape !== "creation" ? { prep: { etat: "a_preparer" } } : {}), note: b.note == null ? l.note : t(b.note, 2000) || null });
      await noter("jeu_etape", l.nom, { etape });
      return json({ ok: true, jeu });
    }
    if (action === "fiche") {
      if (!["creation", "produit"].includes(l.etape)) return json({ erreur: "Ce jeu n'est pas en création." }, 400);
      const fiche = ficheValide(b.fiche), m = manque(fiche), p = (b.prep && typeof b.prep === "object" ? b.prep : {}) as Record<string, unknown>;
      const prep = { etat: m.length ? "incomplet" : "complete", manque: m, doutes: (Array.isArray(p.doutes) ? p.doutes : []).slice(0, 8).map((x) => t(x, 300)).filter(Boolean),
        note: t(p.note, 600), cout: Number(p.cout) || 0, cout_total: (Number(l.prep?.cout_total) || 0) + (Number(p.cout) || 0), le: new Date().toISOString() };
      const jeu = await maj({ fiche, prep, etape: m.length ? "creation" : "produit" });
      await noter("jeu_fiche", l.nom, { etat: prep.etat, cout: prep.cout });
      return json({ ok: true, jeu });
    }
    if (action === "corriger") {
      const note = t(b.note, 2000); if (!note) return json({ erreur: "Écrivez ce qu'il faut corriger." }, 400);
      if (l.etape === "publie") return json({ erreur: "Retirez d'abord le jeu de l'app." }, 400);
      const jeu = await maj({ correction: { note, le: new Date().toISOString() }, etape: "creation", prep: { ...(l.prep || {}), etat: "a_preparer" } });
      await noter("jeu_corriger", l.nom, { note });
      return json({ ok: true, jeu });
    }
    if (action === "publier") {
      if (l.etape !== "produit" || !l.fiche) return json({ erreur: "La fiche n'est pas prête." }, 400);
      const fiche = ficheValide(l.fiche); if (manque(fiche).length) return json({ erreur: "Il manque encore : " + manque(fiche).join(", ") + "." }, 400);
      const jeuId = l.jeu_id || `${slug(fiche.name)}-${id.slice(0, 5)}`;
      const { error } = await db.from("jeux").upsert({ id: jeuId, auteur: "equipe", statut: "approuve", data: { ...fiche, id: jeuId, ...(l.site ? { site: l.site } : {}) } });
      if (error) return json({ erreur: error.message }, 500);
      if (l.demande) await db.from("jeux_proposes").update({ statut: "approuve" }).eq("id", l.demande);
      const jeu = await maj({ etape: "publie", jeu_id: jeuId });
      await noter("jeu_publier", l.nom, { jeu: jeuId });
      return json({ ok: true, jeu });
    }
    if (action === "retirer") {
      if (l.etape !== "publie" || !l.jeu_id) return json({ erreur: "Ce jeu n'est pas publié." }, 400);
      const { error } = await db.from("jeux").delete().eq("id", l.jeu_id).eq("auteur", "equipe");
      if (error) return json({ erreur: error.message }, 500);
      const jeu = await maj({ etape: "produit" });
      await noter("jeu_retirer", l.nom, { jeu: l.jeu_id });
      return json({ ok: true, jeu });
    }
    return json({ erreur: "Action inconnue." }, 400);
  } catch (e) {
    console.error("console-jeux", e);
    return json({ erreur: (e as Error).message || "Erreur" }, 500);
  }
});
