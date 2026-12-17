// Console HoldingAI : pont déployé DANS les projets du Commis, du Tiroir, du Gousset, du Seuil et de La Voûte (projet commun),
// de HoldingAI Compte et du Fanion (même fichier).
// Aucun secret à ajouter : la fonction utilise la clé de service de son propre projet, et vérifie la personne
// auprès du projet du Commis (RPC console_suis_admin avec le jeton de la console). Le journal passe par console_noter.
//   { action: "tout" }                                   → données de l'app (console_donnees) + rôle
//   Le Tiroir  : { action: "foyer", id, geste: "activer" | "retirer", paiement? } → forfait 12 mois (gestion)
//   Le Gousset : { action: "demande", id, statut: "approved" | "declined" | "pending" } → demande d'accès (gestion)
//   Le Seuil et La Voûte : lecture seulement (« tout »)
//   HoldingAI Compte : { action: "statut_app", slug, statut: "dev" | "beta" | "veille" | null (En ligne) } (gestion)
//   HoldingAI Compte, testeurs bêta : « tout » ajoute testeurs (console_testeurs);
//     { action: "testeurs_creer", nombre, prefixe, app? }, { action: "testeur_regler", code, campagne, cohorte, profil, aisance, interne } (gestion)
//   Programme bêta : { action: "beta_programme", app } (lecture) et { action: "beta_aide", code, app, mission, role } (gestion) et { action: "testeur_actif", code, actif } (gestion) → { ok, crees?, testeurs }
//   HoldingAI Compte, avis de vive voix des testeurs : « tout » ajoute avis_testeurs (console_avis_testeurs);
//     { action: "avis_statut", id, statut: "nouveau" | "fait" | "ecarte" } (gestion)
//   HoldingAI Compte, animations à approuver : « tout » ajoute animations (console_animations);
//     { action: "animation_decider", id, statut: "approuvee" | "refusee" | "a_approuver", note? } (gestion)
//   HoldingAI Compte, Banque d'idées et Création des animations (7 décembre 2026) : « tout » ajoute idees_animation;
//     { action: "idee_animation_ecrire", id?, app?, titre, section?, description?, source?, source_detail?, etape? } et
//     { action: "idee_animation_etape", id, etape, note?, animation? } et { action: "idee_animation_scenario", id, scenario } (gestion).
//     Parcours du 9 décembre 2026 : recue → idee (banque) → creation (texte écrit par l'IA) → a_produire → produite
//     → publiee (l'animation liée paraît dans l'app) ou en_attente; ecartee en tout temps.
//   HoldingAI Compte, idées et questions de la petite fenêtre commune (💡 et ?) : « tout » ajoute idees (table public.idees, lue ici
//     avec la clé de service : la table reste en dépôt seulement pour le public);
//     { action: "idee_statut", id, statut: "recue" | "etudiee" | "prevue" | "faite" | "non" } (gestion) → statut traduit pour la table
//   HoldingAI Compte, entonnoir « Bêta en direct » (15 décembre 2026) : { action: "beta_entonnoir" } (lecture) →
//     { maj, apps: [{ app: "fanion"|"commis"|"debours"|"donne", etapes: { code, arrivee, m1, m3, reponses } }], sans_app: { code, arrivee } }
//     Codes distincts, comptes internes exclus. code : codes de l'app; arrivee : code utilisé ou first_login; m1 / m3 : au moins 1 / 3 missions
//     distinctes réussies; reponses : au moins une réponse de sortie; passes (16 déc.) : a choisi « Passer les premiers pas ». Un code sans app compte dans l'app où ses événements arrivent.
//   { action: "viralite" }                               → console_viralite() du projet (Commis, Gousset, Tiroir, HoldingAI Compte)
//   HoldingAI Compte, aiguillage des courriels (10 décembre 2026) : { action: "aiguillage" }
//     → console_aiguillage() : adresses, journal, résumé de 7 jours (proprio et gestion seulement : des objets de courriels)
//   Le Fanion, banque de terrains (sortie de l'app le 6 décembre 2026, gérée ici) :
//     { action: "terrains" } → { terrains, demandes } (lecture); { action: "terrain_photos", demande? | terrain? } → { photos }
//     { action: "terrain_enregistrer", terrain, demande? } → crée ou corrige un terrain; avec demande : l'approuve (gestion)
//     { action: "terrain_refuser", demande } → la demande est refusée (gestion)
//     { action: "terrain_retirer", id, retire } → retiré de la banque pour tous, ou remis (gestion)
//   Le Fanion, répertoire des terrains du Québec préparé par Samuel (6 décembre 2026, table terrains_repertoire) :
//     { action: "repertoire" } → { clubs } (lecture)
//     Cartes de pointage déposées par l'équipe (12 décembre 2026), dépôt privé « cartes-pointage » (gestion) :
//     { action: "repertoire_fichier_envoi", id, nom, type, taille } → { chemin, jeton } pour téléverser directement dans le dépôt
//     { action: "repertoire_fichier_ajoute", id, chemin, nom } → la carte s'ajoute à la fiche du club (data.fichiers)
//     { action: "repertoire_fichier_lien", id, chemin } → { url } valable 10 minutes (pour la voir ou la faire lire par Claude)
//     { action: "repertoire_fichier_retirer", id, chemin } → retirée du dépôt et de la fiche
//     { action: "repertoire_ajouter", region, clubs } → ajoute les clubs trouvés dans une région, sans écraser ceux déjà là (gestion)
//     { action: "repertoire_fiche", id, fiche } → garde la photo, le descriptif, l'accès, l'adresse et le site trouvés (gestion)
//     { action: "repertoire_statut", id, statut: "a_verifier" | "en_banque" | "ecarte", courseId? } (gestion)
//   Le Fanion, fiche de la console (remplace Firebase le 6 décembre 2026) :
//     { action: "fanion" } → { pret, groupes, avis, demandes } (lecture)
//     { action: "avis_etat", id, etat: "publie" | "attente" | "ecarte" }, { action: "groupe_forfait", id, geste: "activer" | "retirer" },
//     { action: "demande_traitee", id } (gestion)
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
        const [t, av, an, ia, id] = await Promise.all([db.rpc("console_testeurs"), db.rpc("console_avis_testeurs"), db.rpc("console_animations"), db.rpc("console_idees_animation"),
          db.from("idees").select("id, cree_le, probleme, contexte, frequence, solution_actuelle, prenom, courriel, visibilite, statut, source").order("cree_le", { ascending: false }).limit(500)]);
        return json({ ...data, role, testeurs: t.error ? null : t.data, testeurs_erreur: t.error ? t.error.message : null,
          avis_testeurs: av.error ? null : av.data, avis_testeurs_erreur: av.error ? av.error.message : null,
          animations: an.error ? null : an.data, animations_erreur: an.error ? an.error.message : null,
          idees_animation: ia.error ? null : ia.data, idees_animation_erreur: ia.error ? ia.error.message : null,
          idees: id.error ? null : id.data, idees_erreur: id.error ? id.error.message : null });
      }
      return json({ ...data, role });
    }
    // Programme bêta (13 décembre 2026) : événements et réponses d'une app, lus par la console (tous les comptes de la console)
    if (APP === "compte" && action === "beta_programme") {
      const app = String(b.app || ""); if (!/^[a-z0-9-]{2,40}$/.test(app)) return json({ erreur: "App invalide." }, 400);
      const { data, error } = await db.rpc("console_beta", { p_app: app });
      if (error) return json({ erreur: error.message }, 500);
      return json(data);
    }
    if (APP === "compte" && action === "beta_entonnoir") {
      const [te, ev, re] = await Promise.all([
        db.from("testeurs").select("code, app, utilise_le, interne").limit(10000),
        db.from("beta_evenements").select("code, app, nom, mission, etape").in("nom", ["first_login", "mission_succeeded", "step_skipped"]).not("code", "is", null).limit(50000),
        db.from("beta_reponses").select("code, app").not("code", "is", null).limit(50000)]);
      const err = te.error || ev.error || re.error; if (err) return json({ erreur: err.message }, 500);
      const NOMS: Record<string, string> = { fanion: "fanion", "le-fanion": "fanion", commis: "commis", "le-commis": "commis", debours: "debours", "le-debours": "debours", donne: "donne", "la-donne": "donne" };
      const nomApp = (a: unknown) => NOMS[String(a || "")] || "";
      const internes = new Set((te.data || []).filter((t) => t.interne).map((t) => t.code));
      const ORDRE = ["fanion", "commis", "debours", "donne"];
      const ens = () => ({ code: new Set<string>(), arrivee: new Set<string>(), missions: new Map<string, Set<string>>(), reponses: new Set<string>(), passes: new Set<string>() });
      const par: Record<string, ReturnType<typeof ens>> = Object.fromEntries(ORDRE.map((a) => [a, ens()]));
      const sans = { code: new Set<string>(), arrivee: new Set<string>() };
      for (const t of te.data || []) {
        if (t.interne) continue;
        const a = nomApp(t.app), cible = a ? par[a] : (t.app ? null : sans);
        if (!cible) continue;
        cible.code.add(t.code); if (t.utilise_le) cible.arrivee.add(t.code);
      }
      for (const e of ev.data || []) {
        const a = nomApp(e.app); if (!a || internes.has(e.code)) continue;
        if (e.nom === "first_login") par[a].arrivee.add(e.code);
        else if (e.nom === "step_skipped") { if (e.etape === "premiers-pas") par[a].passes.add(e.code); }
        else if (e.mission) { const m = par[a].missions.get(e.code) || new Set<string>(); m.add(String(e.mission)); par[a].missions.set(e.code, m); }
      }
      for (const r of re.data || []) { const a = nomApp(r.app); if (a && !internes.has(r.code)) par[a].reponses.add(r.code); }
      const apps = ORDRE.map((a) => { const x = par[a], ms = [...x.missions.values()];
        return { app: a, etapes: { code: x.code.size, arrivee: x.arrivee.size, m1: ms.filter((m) => m.size >= 1).length, m3: ms.filter((m) => m.size >= 3).length, reponses: x.reponses.size, passes: x.passes.size } }; });
      return json({ maj: new Date().toISOString(), apps, sans_app: { code: sans.code.size, arrivee: sans.arrivee.size } });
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
    if (APP === "fanion" && action === "fanion") {
      const [gr, av, de, pa] = await Promise.all([
        db.from("groupes").select("id, owner, plan, paid_until, max_joueurs, n_players, archived, data, created_at").eq("deleted", false).limit(2000),
        db.from("avis").select("*").order("at", { ascending: false }).limit(500),
        db.from("demandes").select("id, data, created_at").order("created_at", { ascending: false }).limit(300),
        db.from("parties").select("group_id, updated_at").order("updated_at", { ascending: false }).limit(5000)]);
      const err = gr.error || av.error || de.error || pa.error; if (err) return json({ erreur: err.message }, 500);
      // Nom du propriétaire de chaque groupe (son joueur)
      const proprios = [...new Set((gr.data || []).map((g) => g.owner).filter(Boolean))];
      const noms: Record<string, string> = {};
      if (proprios.length) { const { data } = await db.from("joueurs").select("id, data").in("id", proprios.slice(0, 1000)); for (const j of data || []) noms[j.id] = String((j.data || {}).name || ""); }
      const parties: Record<string, { n: number; derniere: number }> = {};
      for (const x of pa.data || []) { const p = parties[x.group_id] || (parties[x.group_id] = { n: 0, derniere: 0 }); p.n++; p.derniere = Math.max(p.derniere, new Date(x.updated_at).getTime()); }
      const groupes = (gr.data || []).map((g) => {
        const d = (g.data || {}) as Record<string, unknown>;
        return { id: g.id, nom: String(d.name || g.id), proprio: noms[g.owner] || "", cree: Number(d.createdAt) || new Date(g.created_at).getTime(), joueurs: g.n_players, plan: g.plan || "",
          paye_jusqua: g.paid_until ? Number(g.paid_until) : null, max_joueurs: g.max_joueurs || 0, ref: String(d.ref || ""), archive: g.archived, parties: parties[g.id]?.n ?? 0, derniere_partie: parties[g.id]?.derniere || null };
      }).sort((a, b) => b.cree - a.cree);
      const avis = (av.data || []).map((a) => ({ id: a.uid, cree: Number(a.at) || null, texte: a.text || "", etoiles: a.stars || null, prenom: a.name || "", groupe: a.group_name || "", accord: a.ok === true, publie: a.approved === true, ecarte: a.ecarte === true }));
      const demandes = (de.data || []).filter((x) => !(x.data || {}).done).map((x) => { const d = (x.data || {}) as Record<string, unknown>;
        return { id: x.id, cree: Number(d.at) || new Date(x.created_at).getTime(), nom: String(d.name || ""), lien: String(d.url || ""), texte: String(d.text || ""), groupe: String(d.group || ""), par: String(d.by || "") }; });
      return json({ pret: true, groupes, avis, demandes, role });
    }
    if (APP === "fanion" && action === "terrain_photos") {
      if (b.demande) {
        const { data } = await db.from("terrains_proposes").select("data").eq("id", String(b.demande)).maybeSingle();
        return json({ photos: ((data?.data || {}) as Record<string, unknown>).photos || [] });
      }
      const { data } = await db.from("cartes_terrains").select("photos").eq("course_id", String(b.terrain || "")).maybeSingle();
      return json({ photos: data?.photos || [] });
    }
    if (APP === "fanion" && action === "repertoire") {
      const [{ data, error }, reg] = await Promise.all([db.from("terrains_repertoire").select("id, region, statut, data, cree, maj").limit(3000),
        db.from("terrains_prep_reglage").select("pause").eq("id", 1).maybeSingle()]);
      if (error) return json({ erreur: error.message }, 500);
      return json({ clubs: (data || []).map((x) => ({ ...(x.data || {}), avant: undefined, id: x.id, region: x.region, statut: x.statut, cree: x.cree, maj: x.maj })), role,
        preparation: reg.error ? null : { pause: !!reg.data?.pause } });
    }
    // Banque des jeux du Fanion (17 décembre 2026) : le même circuit que les terrains. Samuel (serveur du Fanion, tâche de chaque minute)
    // cherche chaque jeu sur le web et écrit sa fiche au format des animations; « Publier » la met dans la page Jeu de l'app.
    if (APP === "fanion" && action === "jeux_circuit") {
      const { data, error } = await db.from("jeux_repertoire").select("id, statut, data, cree, maj").limit(500);
      if (error) return json({ erreur: error.message }, 500);
      return json({ jeux: (data || []).map(jeuCircuit), role });
    }
    if (role !== "proprio" && role !== "gestion") return json({ erreur: "Votre accès permet seulement de consulter." }, 403);

    if (APP === "compte" && action === "aiguillage") {
      const { data, error } = await db.rpc("console_aiguillage");
      if (error) return json({ erreur: error.message }, 500);
      return json(data);
    }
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
      const statut = ["dev", "beta", "veille"].includes(b.statut) ? b.statut : null; // vide = En ligne
      const { data, error } = await db.rpc("console_statut_app", { p_slug: slug, p_statut: statut });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "App introuvable." : error.message }, 400);
      await noter("statut", data.nom, { statut: statut || "en_ligne" });
      return json({ ok: true, app: data });
    }
    if (APP === "compte" && (action === "testeurs_creer" || action === "testeur_actif")) {
      let crees: string[] | null = null;
      if (action === "testeurs_creer") {
        const nombre = Number(b.nombre); if (!Number.isInteger(nombre) || nombre < 1 || nombre > 100) return json({ erreur: "Entre 1 et 100 codes à la fois." }, 400);
        const prefixe = String(b.prefixe || "BETA").trim().toUpperCase(); if (!/^[A-Z0-9]{2,12}$/.test(prefixe)) return json({ erreur: "Le début du code : 2 à 12 lettres ou chiffres, sans espace." }, 400);
        // L'app du code (13 décembre 2026) : une étiquette et le lien à envoyer; le code ouvre toujours toutes les apps
        const app = String(b.app || "").trim(); if (app && !/^[a-z-]{2,30}$/.test(app)) return json({ erreur: "App invalide." }, 400);
        const { data, error } = await db.rpc("console_testeurs_creer", { p_nombre: nombre, p_prefixe: prefixe, p_nom: "Testeur", p_app: app || null });
        if (error) return json({ erreur: /app_invalide/.test(error.message) ? "Cette app n'existe pas dans le compte." : error.message }, error.message.includes("app_invalide") ? 400 : 500);
        crees = data; await noter("testeurs", `${nombre} codes`, { prefixe, app: app || null, codes: data });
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
    // Réglages d'un code testeur (campagne, cohorte, profil, aisance, interne) et aide de l'animateur notée à la main
    if (APP === "compte" && action === "testeur_regler") {
      const code = String(b.code || ""); if (!/^[A-Z0-9]{2,12}-[A-Z0-9]{4,8}$/.test(code)) return json({ erreur: "Code invalide." }, 400);
      const cle = (v: unknown) => String(v ?? "").trim().toLowerCase();
      const campagne = cle(b.campagne), profil = cle(b.profil), aisance = cle(b.aisance), cohorte = String(b.cohorte ?? "").trim().slice(0, 40);
      if (campagne && !/^[a-z0-9-]{2,40}$/.test(campagne)) return json({ erreur: "Campagne : lettres, chiffres et tirets (ex. pilote-19-dec)." }, 400);
      if (profil && !/^[a-z0-9-]{2,40}$/.test(profil)) return json({ erreur: "Profil invalide." }, 400);
      if (aisance && !["a-l-aise", "moyenne", "peu-a-l-aise"].includes(aisance)) return json({ erreur: "Aisance invalide." }, 400);
      const { error } = await db.rpc("console_testeur_regler", { p_code: code, p_campagne: campagne, p_cohorte: cohorte, p_profil: profil, p_aisance: aisance, p_interne: !!b.interne });
      if (error) return json({ erreur: /code_inconnu/.test(error.message) ? "Code introuvable." : error.message }, 400);
      await noter("testeur", code, { geste: "reglages", campagne, cohorte, profil, aisance, interne: !!b.interne });
      const { data: testeurs, error: e2 } = await db.rpc("console_testeurs");
      if (e2) return json({ erreur: e2.message }, 500);
      return json({ ok: true, testeurs });
    }
    if (APP === "compte" && action === "beta_aide") {
      const code = String(b.code || ""), app = String(b.app || ""), mission = String(b.mission || ""), r = String(b.role || "");
      if (!/^[A-Z0-9]{2,12}-[A-Z0-9]{4,8}$/.test(code) || !/^[a-z0-9-]{2,40}$/.test(app) || !/^[a-z0-9-]{2,40}$/.test(mission)) return json({ erreur: "Aide invalide." }, 400);
      const { error } = await db.rpc("console_beta_aide", { p_code: code, p_app: app, p_mission: mission, p_role: ["organisateur", "participant"].includes(r) ? r : null });
      if (error) return json({ erreur: /code_inconnu/.test(error.message) ? "Ce code n'est pas encore utilisé." : error.message }, 400);
      await noter("beta", code, { geste: "aide_animateur", app, mission });
      const { data, error: e2 } = await db.rpc("console_beta", { p_app: app });
      if (e2) return json({ erreur: e2.message }, 500);
      return json(data);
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
    if (APP === "compte" && action === "idee_animation_ecrire") {
      const id = b.id == null || b.id === "" ? null : String(b.id); if (id && !UUID.test(id)) return json({ erreur: "Idée invalide." }, 400);
      const titre = String(b.titre || "").trim().slice(0, 200); if (!titre) return json({ erreur: "Le titre manque." }, 400);
      const section = String(b.section || "").trim(); if (section && !["Règles", "Académie", "Étiquette", "Laboratoire", "Histoire", "Jeux"].includes(section)) return json({ erreur: "Section invalide." }, 400);
      const app = String(b.app || "fanion").trim().slice(0, 40);
      const source = ["trouvaille", "membre", "equipe"].includes(String(b.source)) ? String(b.source) : "equipe";
      const etapeNeuve = ["recue", "idee", "creation"].includes(String(b.etape)) ? String(b.etape) : "recue";
      const { data, error } = await db.rpc("console_idee_animation_ecrire", { p_id: id, p_app: app, p_titre: titre, p_section: section || null, p_description: String(b.description || "").slice(0, 4000) || null,
        p_source: source, p_source_detail: String(b.source_detail || "").slice(0, 300) || null, p_etape: etapeNeuve });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "Idée introuvable." : error.message }, 400);
      await noter("idee_animation", `${data.app} · ${data.titre}`, { geste: id ? "corrigee" : "ajoutee" });
      return json({ ok: true, idee: data });
    }
    if (APP === "compte" && action === "idee_animation_etape") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Idée invalide." }, 400);
      const etape = String(b.etape || ""); if (!["recue", "idee", "creation", "a_produire", "produite", "en_attente", "publiee", "ecartee"].includes(etape)) return json({ erreur: "Étape invalide." }, 400);
      const animation = b.animation ? String(b.animation) : null; if (animation && !UUID.test(animation)) return json({ erreur: "Animation invalide." }, 400);
      const note = b.note == null ? null : String(b.note).slice(0, 2000);
      const { data, error } = await db.rpc("console_idee_animation_etape", { p_id: id, p_etape: etape, p_note: note, p_animation: animation });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "Idée introuvable." : /animation_manquante/.test(error.message) ? "Choisissez d'abord l'animation produite." : error.message }, 400);
      await noter("idee_animation", `${data.app} · ${data.titre}`, { etape, note: note || undefined });
      return json({ ok: true, idee: data });
    }
    if (APP === "compte" && action === "idee_animation_scenario") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Idée invalide." }, 400);
      const { data, error } = await db.rpc("console_idee_animation_scenario", { p_id: id, p_scenario: String(b.scenario || "").slice(0, 8000) });
      if (error) return json({ erreur: /introuvable/.test(error.message) ? "Idée introuvable." : error.message }, 400);
      return json({ ok: true, idee: data });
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
    if (APP === "fanion" && action === "avis_etat") {
      const id = String(b.id || ""); if (!/^[\w-]{1,80}$/.test(id)) return json({ erreur: "Avis invalide." }, 400);
      const e = String(b.etat || ""); if (!["publie", "attente", "ecarte"].includes(e)) return json({ erreur: "État invalide." }, 400);
      const { data: a } = await db.from("avis").select("ok, name, group_name").eq("uid", id).maybeSingle();
      if (!a) return json({ erreur: "Avis introuvable." }, 404);
      if (e === "publie" && a.ok !== true) return json({ erreur: "Le joueur n'a pas accepté que son avis soit affiché." }, 400);
      const ch: Record<string, unknown> = { approved: e === "publie" };
      if (e === "ecarte" || e === "attente") ch.ecarte = e === "ecarte";
      let { error } = await db.from("avis").update(ch).eq("uid", id);
      // Sans la colonne « ecarte » (pas encore ajoutée) : publier et retirer marchent quand même
      if (error && /ecarte/.test(error.message)) {
        if (e === "ecarte") return json({ erreur: "« Écarter » n'est pas encore activé pour Le Fanion : il manque la colonne ecarte dans la table avis." }, 400);
        ({ error } = await db.from("avis").update({ approved: e === "publie" }).eq("uid", id));
      }
      if (error) return json({ erreur: error.message }, 500);
      await noter("avis", `${a.name || ""}, ${a.group_name || ""}`, { etat: e });
      return json({ ok: true });
    }
    if (APP === "fanion" && action === "groupe_forfait") {
      const id = String(b.id || ""); if (!/^[\w-]{1,80}$/.test(id)) return json({ erreur: "Groupe invalide." }, 400);
      const { data: g } = await db.from("groupes").select("plan, paid_until, data").eq("id", id).maybeSingle();
      if (!g) return json({ erreur: "Groupe introuvable." }, 404);
      const nom = String((g.data || {}).name || id);
      if (b.geste === "activer") {
        const base = g.plan === "groupe" && Number(g.paid_until) > Date.now() ? Number(g.paid_until) : Date.now();
        const fin = Math.round(base + 365 * 864e5);
        const { error } = await db.from("groupes").update({ plan: "groupe", paid_until: fin }).eq("id", id);
        if (error) return json({ erreur: error.message }, 500);
        await noter("groupe", nom, { geste: "activer", paye_jusqua: new Date(fin).toISOString(), raison: String(b.raison || "").slice(0, 200) });
      } else if (b.geste === "retirer") {
        const { error } = await db.from("groupes").update({ plan: "", paid_until: null }).eq("id", id);
        if (error) return json({ erreur: error.message }, 500);
        await noter("groupe", nom, { geste: "retirer", avant: g.paid_until || null });
      } else return json({ erreur: "Geste invalide." }, 400);
      return json({ ok: true });
    }
    if (APP === "fanion" && action === "demande_traitee") {
      const id = String(b.id || ""); if (!UUID.test(id)) return json({ erreur: "Demande invalide." }, 400);
      const { data: d } = await db.from("demandes").select("data").eq("id", id).maybeSingle();
      if (!d) return json({ erreur: "Demande introuvable." }, 404);
      const { error } = await db.from("demandes").update({ data: { ...(d.data || {}), done: true } }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      await noter("demande", String((d.data || {}).name || id), { geste: "traitee" });
      return json({ ok: true });
    }
    if (APP === "fanion" && action === "repertoire_ajouter") {
      const region = texte(b.region, 80); if (region.length < 2) return json({ erreur: "Région manquante." }, 400);
      const recus = (Array.isArray(b.clubs) ? b.clubs : []).slice(0, 150).map(clubValide).filter(Boolean) as Record<string, unknown>[];
      if (!recus.length) return json({ ok: true, ajoutes: 0, completes: 0 });
      // Un même club ne revient pas deux fois : on le reconnaît à son nom, peu importe la ville écrite (Saint-Luc ou
      // Saint-Jean-sur-Richelieu) ou la région où Samuel l'avait d'abord mis (9 décembre 2026)
      const { data: deja, error: e1 } = await db.from("terrains_repertoire").select("id, region, data").limit(5000);
      if (e1) return json({ erreur: e1.message }, 500);
      const avant = new Map((deja || []).map((x) => [x.id, (x.data || {}) as Record<string, unknown>]));
      const regionAvant = new Map((deja || []).map((x) => [x.id, String(x.region)]));
      const parNom = new Map((deja || []).map((x) => [nomClub(String(((x.data || {}) as Record<string, unknown>).nom || "")), x.id]));
      for (const c of recus) { const autre = parNom.get(nomClub(String(c.nom))); if (autre) c.id = autre; else parNom.set(nomClub(String(c.nom)), String(c.id)); }
      const maintenant = new Date().toISOString();
      let ajoutes = 0, completes = 0;
      const lignes = new Map<string, Record<string, unknown>>();
      for (const c of recus) {
        const { id, region: laSienne, ...d } = c, vieux = avant.get(String(id));
        // La région vérifiée par Samuel pour ce club, sinon celle qu'on cherchait
        const ici = REGIONS_QC.includes(String(laSienne)) ? String(laSienne) : region;
        if (!vieux) { ajoutes += lignes.has(String(id)) ? 0 : 1; lignes.set(String(id), { id, region: ici, data: d, maj: maintenant }); continue; }
        // Déjà dans le répertoire : on ne fait que remplir les champs encore vides
        const neuf: Record<string, unknown> = { ...vieux };
        for (const k of ["ville", "adresse", "site", "acces"]) if (!neuf[k] && d[k]) neuf[k] = d[k];
        // Samuel a vérifié la région de ce club : il change de région si on l'avait mal placé (Pinegrove sous Montréal)
        const deplace = REGIONS_QC.includes(String(laSienne)) && regionAvant.get(String(id)) !== laSienne ? String(laSienne) : null;
        if (deplace || JSON.stringify(neuf) !== JSON.stringify(vieux)) { completes++; lignes.set(String(id), { id, region: deplace, data: neuf, maj: maintenant }); }
      }
      // upsert sans toucher au statut : les clubs déjà vérifiés ou écartés le restent
      const nouveaux = [...lignes.values()].filter((l) => !avant.has(String(l.id))), changes = [...lignes.values()].filter((l) => avant.has(String(l.id)));
      if (nouveaux.length) { const { error } = await db.from("terrains_repertoire").insert(nouveaux); if (error) return json({ erreur: error.message }, 500); }
      for (const l of changes) await db.from("terrains_repertoire").update({ data: l.data, maj: maintenant, ...(l.region ? { region: l.region } : {}) }).eq("id", String(l.id));
      await noter("repertoire", region, { geste: "region", ajoutes, completes });
      return json({ ok: true, ajoutes, completes });
    }
    if (APP === "fanion" && action === "repertoire_fiche") {
      const id = texte(b.id, 90);
      const { data } = await db.from("terrains_repertoire").select("data").eq("id", id).maybeSingle();
      if (!data) return json({ erreur: "Club introuvable dans le répertoire." }, 404);
      // deno-lint-ignore no-explicit-any
      const f: any = b.fiche && typeof b.fiche === "object" ? b.fiche : {};
      const lien = (u: unknown) => /^https?:\/\/[^\s<>"]+$/i.test(String(u || "")) ? texte(u, 600) : "";
      const p = f.photo && typeof f.photo === "object" && lien(f.photo.url) ? { url: lien(f.photo.url), vue: lien(f.photo.vue), page: lien(f.photo.page), domaine: texte(f.photo.domaine, 80), credit: texte(f.photo.credit, 120) } : null;
      const vieux = data.data as Record<string, unknown>;
      const acces = accesValide(f.acces), adresse = texte(f.adresse, 160), site = lien(f.site) ? texte(f.site, 200) : "";
      const neuf = { ...vieux, descriptif: texte(f.descriptif, 400), photo: p, notes: texte(f.notes, 400),
        sources: (Array.isArray(f.sources) ? f.sources : []).map(lien).filter(Boolean).slice(0, 6), ficheLe: Date.now(),
        // Ce que Samuel lit sur le site du club passe avant la liste de la région
        ...(acces ? { acces } : {}), ...(adresse ? { adresse } : {}), ...(site ? { site } : {}) };
      const { error } = await db.from("terrains_repertoire").update({ data: neuf, maj: new Date().toISOString() }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      return json({ ok: true, club: { ...neuf, id } });
    }
    if (APP === "fanion" && action.startsWith("jeux_")) {
      const id = texte(b.id, 90), quoi = action.slice(5);
      const lire = async () => (await db.from("jeux_repertoire").select("id, statut, data, cree, maj").eq("id", id).maybeSingle()).data;
      const ecrire = async (maj: Record<string, unknown>) => {
        const { data, error } = await db.from("jeux_repertoire").update({ ...maj, maj: new Date().toISOString() }).eq("id", id).select("id, statut, data, cree, maj").single();
        if (error) throw new Error(error.message);
        return jeuCircuit(data);
      };
      if (quoi === "ajouter") {
        const nom = texte(b.nom, 80); if (nom.length < 3) return json({ erreur: "Donnez le nom du jeu." }, 400);
        const site = texte(b.site, 300), cle = nom.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
        const nouvel = `ajout-${cle}-${crypto.randomUUID().slice(0, 4)}`;
        const { data, error } = await db.from("jeux_repertoire").insert({ id: nouvel, data: { nom, site, etape: "banque", sources: ["console"] } }).select("id, statut, data, cree, maj").single();
        if (error) return json({ erreur: error.message }, 500);
        await noter("jeu", nom, { geste: "ajout" });
        return json({ ok: true, jeu: jeuCircuit(data) });
      }
      const x = await lire(); if (!x) return json({ erreur: "Jeu introuvable." }, 404);
      const d = { ...(x.data as Record<string, unknown>) }, nom = String(d.nom || id);
      if (quoi === "etape") {
        const e = String(b.etape || "");
        if (!["recu", "banque", "creation", "produit", "ecarte"].includes(e)) return json({ erreur: "Étape invalide." }, 400);
        const jeu = await ecrire(e === "ecarte" ? { statut: "ecarte" } : { statut: "a_verifier", data: { ...d, etape: e } });
        await noter("jeu", nom, { geste: "etape", etape: e });
        return json({ ok: true, jeu });
      }
      // « Créer » ou « Refaire » : Samuel (re)prépare la fiche à la prochaine minute; la note dit quoi corriger
      if (quoi === "preparer" || quoi === "corriger") {
        if (x.statut === "publie") return json({ erreur: "Retirez d'abord le jeu de l'app." }, 400);
        const note = String(b.note || "").trim().slice(0, 1500);
        if (quoi === "corriger" && note.length < 3) return json({ erreur: "Écrivez ce qu'il faut corriger." }, 400);
        const { prep: _p, correction: _c, ...reste } = d;
        const jeu = await ecrire({ statut: "a_verifier", data: { ...reste, etape: "creation", ...(note ? { correction: { note, le: Date.now() } } : {}) } });
        await noter("jeu", nom, { geste: quoi, note: note.slice(0, 300) });
        return json({ ok: true, jeu });
      }
      if (quoi === "publier") {
        const f = (d.fiche || {}) as Record<string, unknown>;
        if (!f.but || !Array.isArray(f.etapes) || f.etapes.length < 3) return json({ erreur: "La fiche n'est pas complète." }, 400);
        const jeu = await ecrire({ statut: "publie", data: { ...d, etape: "publie", publie_le: Date.now() } });
        await noter("jeu", nom, { geste: "publier" });
        return json({ ok: true, jeu });
      }
      if (quoi === "retirer") {
        const jeu = await ecrire({ statut: "a_verifier", data: { ...d, etape: "produit" } });
        await noter("jeu", nom, { geste: "retirer" });
        return json({ ok: true, jeu });
      }
      return json({ erreur: "Action inconnue." }, 400);
    }
    if (APP === "fanion" && action === "repertoire_statut") {
      const id = texte(b.id, 90), statut = String(b.statut || "");
      if (!["a_verifier", "en_banque", "ecarte"].includes(statut)) return json({ erreur: "Statut inconnu." }, 400);
      const { data } = await db.from("terrains_repertoire").select("data").eq("id", id).maybeSingle();
      if (!data) return json({ erreur: "Club introuvable dans le répertoire." }, 404);
      const d = { ...(data.data as Record<string, unknown>) };
      if (statut === "en_banque" && b.courseId) d.courseId = texte(b.courseId, 80);
      const { error } = await db.from("terrains_repertoire").update({ statut, data: d, maj: new Date().toISOString() }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      await noter("repertoire", String(d.nom || id), { geste: statut });
      return json({ ok: true });
    }
    // Préparation des cartes en arrière-plan (9 décembre 2026) : pause, ou « refaire » des clubs (retour à « à préparer »)
    if (APP === "fanion" && action === "repertoire_prep_pause") {
      const { error } = await db.from("terrains_prep_reglage").upsert({ id: 1, pause: !!b.pause, maj: new Date().toISOString() });
      if (error) return json({ erreur: error.message }, 500);
      await noter("repertoire", "préparation", { geste: b.pause ? "pause" : "reprise" });
      return json({ ok: true });
    }
    if (APP === "fanion" && action === "repertoire_refaire") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map((x: unknown) => texte(x, 90)).filter(Boolean).slice(0, 300);
      const { data, error } = await db.from("terrains_repertoire").select("id, data").in("id", ids).eq("statut", "a_verifier");
      if (error) return json({ erreur: error.message }, 500);
      for (const x of data || []) {
        const { prep: _p, carte: _c, ...reste } = (x.data || {}) as Record<string, unknown>;
        await db.from("terrains_repertoire").update({ data: reste, maj: new Date().toISOString() }).eq("id", x.id);
      }
      return json({ ok: true, n: (data || []).length });
    }
    // Contenu › Terrains (10 décembre 2026) : le même parcours que les animations
    if (APP === "fanion" && action === "repertoire_etape") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map((x: unknown) => texte(x, 90)).filter(Boolean).slice(0, 100), etape = String(b.etape || "");
      if (!["recu", "banque", "creation", "attente", "produit"].includes(etape)) return json({ erreur: "Étape invalide." }, 400);
      const { data, error } = await db.from("terrains_repertoire").select("id, data").in("id", ids).eq("statut", "a_verifier");
      if (error) return json({ erreur: error.message }, 500);
      for (const x of data || []) {
        const { error: e2 } = await db.from("terrains_repertoire").update({ data: { ...(x.data || {}), etape }, maj: new Date().toISOString() }).eq("id", x.id);
        if (e2) return json({ erreur: e2.message }, 500);
      }
      await noter("repertoire", `${(data || []).length} club(s)`, { geste: "etape", etape });
      return json({ ok: true, n: (data || []).length });
    }
    // « Demander des corrections » : Samuel reprend la fiche avec la note; la carte actuelle reste en place pendant ce temps
    if (APP === "fanion" && action === "repertoire_corriger") {
      const id = texte(b.id, 90), note = String(b.note || "").trim().slice(0, 1500);
      if (note.length < 3) return json({ erreur: "Écrivez ce qu'il faut corriger." }, 400);
      const { data } = await db.from("terrains_repertoire").select("data, statut").eq("id", id).maybeSingle();
      if (!data || data.statut !== "a_verifier") return json({ erreur: "Club introuvable ou déjà publié." }, 404);
      const { prep: _p, ...reste } = (data.data || {}) as Record<string, unknown>;
      const { error } = await db.from("terrains_repertoire").update({ data: { ...reste, etape: "creation", correction: { note, le: Date.now() } }, maj: new Date().toISOString() }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      await noter("repertoire", String(reste.nom || id), { geste: "correction", note: note.slice(0, 300) });
      return json({ ok: true });
    }
    // Carte corrigée à la main dans la console, avant de mettre le club dans l'app
    if (APP === "fanion" && action === "repertoire_carte") {
      const id = texte(b.id, 90);
      const { data } = await db.from("terrains_repertoire").select("data, statut").eq("id", id).maybeSingle();
      if (!data || data.statut !== "a_verifier") return json({ erreur: "Club introuvable ou déjà traité." }, 404);
      const t = terrainValide({ ...((b.parcours || {}) as Record<string, unknown>), name: (data.data as Record<string, unknown>).nom });
      if (typeof t === "string") return json({ erreur: t }, 400);
      const vieux = data.data as Record<string, unknown>, carte = { ...((vieux.carte || {}) as Record<string, unknown>) };
      const liste = Array.isArray(carte.parcours) ? [...carte.parcours as unknown[]] : [];
      const i = Math.max(0, Math.min(Number(b.index) || 0, liste.length));
      liste[i] = { nom: texte(((b.parcours || {}) as Record<string, unknown>).nom, 60), trous: (t.holes as unknown[]).length, holes: t.holes, tees: t.tees };
      carte.parcours = liste; carte.sources = [...new Set([...(Array.isArray(carte.sources) ? carte.sources as string[] : []), "console"])];
      const prep = { ...((vieux.prep || {}) as Record<string, unknown>), etat: "complete", manque: [], corrige: Date.now() };
      const { error } = await db.from("terrains_repertoire").update({ data: { ...vieux, carte, prep }, maj: new Date().toISOString() }).eq("id", id);
      if (error) return json({ erreur: error.message }, 500);
      return json({ ok: true });
    }
    // Cartes de pointage déposées par l'équipe : dépôt privé, aucun accès public; rien ne paraît dans l'app avant la publication du terrain
    if (APP === "fanion" && action.startsWith("repertoire_fichier_")) {
      const id = texte(b.id, 90), DEPOT = "cartes-pointage";
      const { data: ligne } = await db.from("terrains_repertoire").select("data").eq("id", id).maybeSingle();
      if (!ligne) return json({ erreur: "Club introuvable." }, 404);
      const fiche = (ligne.data || {}) as Record<string, unknown>, fichiers = Array.isArray(fiche.fichiers) ? [...fiche.fichiers as Record<string, unknown>[]] : [];
      const chemin = texte(b.chemin, 200), sien = chemin.startsWith(id.replace(/[^a-zA-Z0-9_-]/g, "_") + "/");
      if (action === "repertoire_fichier_envoi") {
        const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
        const type = texte(b.type, 40), taille = Number(b.taille);
        if (!TYPES[type]) return json({ erreur: "Une photo (JPEG, PNG, WebP) ou un PDF seulement." }, 400);
        if (!(taille > 0 && taille <= 10485760)) return json({ erreur: "Le fichier dépasse 10 Mo." }, 400);
        if (fichiers.length >= 12) return json({ erreur: "Ce club a déjà 12 cartes : retirez-en une d'abord." }, 400);
        const c = `${id.replace(/[^a-zA-Z0-9_-]/g, "_")}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${TYPES[type]}`;
        const { data, error } = await db.storage.from(DEPOT).createSignedUploadUrl(c);
        if (error || !data) return json({ erreur: error ? error.message : "Envoi impossible." }, 500);
        return json({ chemin: c, jeton: data.token });
      }
      if (!sien) return json({ erreur: "Carte introuvable." }, 404);
      if (action === "repertoire_fichier_ajoute") {
        const dossier = chemin.slice(0, chemin.lastIndexOf("/")), nomF = chemin.slice(chemin.lastIndexOf("/") + 1);
        const { data: l } = await db.storage.from(DEPOT).list(dossier, { search: nomF, limit: 5 });
        const o = (l || []).find((x) => x.name === nomF); if (!o) return json({ erreur: "Le fichier n'est pas arrivé : recommencez." }, 400);
        if (!fichiers.some((f) => f.chemin === chemin)) fichiers.push({ chemin, nom: texte(b.nom, 60) || `Carte ${fichiers.length + 1}`, type: (o.metadata as Record<string, unknown> | null)?.mimetype || "", le: Date.now() });
        const { error } = await db.from("terrains_repertoire").update({ data: { ...fiche, fichiers }, maj: new Date().toISOString() }).eq("id", id);
        if (error) return json({ erreur: error.message }, 500);
        await noter("repertoire", String(fiche.nom || id), { geste: "carte_deposee" });
        return json({ fichiers });
      }
      if (!fichiers.some((f) => f.chemin === chemin)) return json({ erreur: "Carte introuvable." }, 404);
      if (action === "repertoire_fichier_lien") {
        const { data, error } = await db.storage.from(DEPOT).createSignedUrl(chemin, 600);
        if (error || !data) return json({ erreur: error ? error.message : "Lien impossible." }, 500);
        return json({ url: data.signedUrl });
      }
      if (action === "repertoire_fichier_retirer") {
        await db.storage.from(DEPOT).remove([chemin]);
        const reste = fichiers.filter((f) => f.chemin !== chemin);
        const { error } = await db.from("terrains_repertoire").update({ data: { ...fiche, fichiers: reste }, maj: new Date().toISOString() }).eq("id", id);
        if (error) return json({ erreur: error.message }, 500);
        return json({ fichiers: reste });
      }
      return json({ erreur: "Action inconnue." }, 400);
    }
    // « Mettre dans l'app » : chaque club coché devient un terrain par parcours complet (avec ses verges); le club passe « dans l'app »
    if (APP === "fanion" && action === "repertoire_vers_app") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map((x: unknown) => texte(x, 90)).filter(Boolean).slice(0, 100);
      const { data, error } = await db.from("terrains_repertoire").select("id, region, statut, data").in("id", ids).eq("statut", "a_verifier");
      if (error) return json({ erreur: error.message }, 500);
      const faits: string[] = [], refuses: { id: string; raison: string }[] = [];
      for (const x of data || []) {
        const c = (x.data || {}) as Record<string, unknown>, carte = (c.carte || {}) as Record<string, unknown>;
        const liste = Array.isArray(carte.parcours) ? carte.parcours as Record<string, unknown>[] : [];
        const terrains: Record<string, unknown>[] = [];
        let raison = liste.length ? "" : "Pas de carte de pointage.";
        for (const p of liste) {
          const nomP = texte(p.nom, 60), plusieurs = liste.length > 1;
          const t = terrainValide({ name: plusieurs && nomP && !String(c.nom).toLowerCase().includes(nomP.toLowerCase()) ? `${c.nom} – ${nomP}` : c.nom,
            city: c.ville, region: x.region, site: c.site, adresse: c.adresse, acces: c.acces, descriptif: c.descriptif, holes: p.holes, tees: p.tees });
          if (typeof t === "string") { raison = raison || `${nomP || "Parcours"} : ${t}`; continue; }
          terrains.push(t);
        }
        if (!terrains.length) { refuses.push({ id: x.id, raison: raison || "Carte incomplète." }); continue; }
        const maintenant = Date.now(), courseIds: string[] = [];
        // Un club retiré de l'app puis publié de nouveau reprend ses terrains (même identifiant), au lieu d'en créer des doubles
        const { data: anciens, error: e3 } = await db.from("terrains").select("id, data").eq("data->carteSource->>repertoire", x.id);
        if (e3) { refuses.push({ id: x.id, raison: e3.message }); continue; }
        for (const t of terrains) {
          const vieux = (anciens || []).find((o) => (o.data as Record<string, unknown>)?.retire && (o.data as Record<string, unknown>).name === t.name);
          if (vieux) {
            const neuf: Record<string, unknown> = { ...(vieux.data as Record<string, unknown>), ...Object.fromEntries(Object.entries(t).filter(([, v]) => v !== "" && v != null)), id: vieux.id, updatedAt: maintenant, verifieLe: maintenant };
            delete neuf.retire;
            const { error: e4 } = await db.from("terrains").update({ data: neuf }).eq("id", vieux.id);
            if (e4) { raison = e4.message; continue; }
            courseIds.push(String(vieux.id));
            continue;
          }
          t.id = `${slugTerrain(String(t.name))}-${Math.random().toString(36).slice(2, 6)}`;
          const source = { repertoire: x.id, sources: carte.sources || [], ...(carte.chronogolf ? { chronogolf: carte.chronogolf } : {}), ...(carte.fichier ? { fichier: carte.fichier } : {}) };
          const { error: e2 } = await db.from("terrains").insert({ id: t.id, data: { ...t, createdAt: maintenant, updatedAt: maintenant, verifieLe: maintenant, carteSource: source } });
          if (e2) { raison = e2.message; continue; }
          courseIds.push(String(t.id));
        }
        if (!courseIds.length) { refuses.push({ id: x.id, raison }); continue; }
        await db.from("terrains_repertoire").update({ statut: "en_banque", data: { ...c, courseId: courseIds[0], courseIds }, maj: new Date().toISOString() }).eq("id", x.id);
        await noter("terrain", String(c.nom), { geste: "repertoire_vers_app", ids: courseIds });
        faits.push(x.id);
      }
      return json({ ok: true, faits, refuses });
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
// Un jeu de la banque, tel que le circuit de la console l'affiche (étape, fiche, ce qui manque)
function jeuCircuit(x: { id: string; statut: string; data: unknown; cree: string; maj: string }) {
  const d = (x.data || {}) as Record<string, any>, f = d.fiche as Record<string, any> | undefined, p = (d.prep || {}) as Record<string, any>;
  const etape = x.statut === "publie" ? "publie" : x.statut === "ecarte" ? "ecarte" : String(d.etape || "banque");
  const manque = !f ? [] : [!f.but && "le but", !(Array.isArray(f.etapes) && f.etapes.length >= 3) && "les étapes", !(Array.isArray(f.argent) && f.argent.length) && "l'argent",
    f.confiance === "basse" && "une confiance suffisante"].filter(Boolean);
  const doutes = [f && f.ecarts ? "Usage ailleurs : " + f.ecarts : "", p.etat === "erreur" ? "Erreur : " + (p.note || "") : ""].filter(Boolean);
  return { id: x.id, nom: d.nom, site: d.site || "", f: d.f || "", etape, statut: x.statut, maj: x.maj, cree: x.cree, correction: d.correction || null, demande: d.demande || null,
    app: d.app || null, fiche: f ? { ...f, kind: d.extra ? "En plus du jeu" : d.app ? "Jeu de partie" : "Demandé" } : null,
    prep: { etat: p.etat || (etape === "creation" ? "attente" : ""), note: p.etat === "erreur" ? "" : p.note || "", doutes, manque } };
}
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
  const tees = (Array.isArray(x.tees) ? x.tees : []).slice(0, 10).map((t: { name?: unknown; rating?: unknown; slope?: unknown; yards?: unknown }) => {
    const r = Number(String(t?.rating ?? "").replace(",", ".")), s = Number(t?.slope);
    // Verges de chaque trou (9 décembre 2026) : gardées seulement si chaque trou en a une plausible
    const y = Array.isArray(t?.yards) ? (t!.yards as unknown[]).map((v) => Math.round(Number(v))) : [];
    const yards = y.length === h.length && y.every((v) => Number.isFinite(v) && v >= 40 && v <= 750) ? y : null;
    return { name: texte(t?.name, 30), rating: Number.isFinite(r) && r > 0 ? r : "", slope: Number.isFinite(s) && s > 0 ? s : "", ...(yards ? { yards } : {}) };
  }).filter((t: { name: string }) => t.name);
  if (!tees.length) return "Ajoutez au moins un tertre.";
  const bad = tees.find((t: { rating: number | string; slope: number | string }) => (t.rating !== "" && (Number(t.rating) < 50 || Number(t.rating) > 90)) || (t.slope !== "" && (Number(t.slope) < 55 || Number(t.slope) > 155)));
  if (bad) return `Tertre ${bad.name} : évaluation entre 50 et 90, slope entre 55 et 155.`;
  const id = x.id == null || x.id === "" ? "" : texte(x.id, 80);
  if (id && !/^[\w-]+$/.test(id)) return "Identifiant invalide.";
  const site = texte(x.site, 200), region = texte(x.region, 80), adresse = texte(x.adresse, 160), acces = accesValide(x.acces);
  return { ...(id ? { id } : {}), name, city: texte(x.city, 80), ...(region ? { region } : {}), ...(site ? { site } : {}), ...(adresse ? { adresse } : {}), ...(acces ? { acces } : {}),
    descriptif: texte(x.descriptif, 400), sim: !!x.sim, holes: h, tees, ...photoValide(x) };
}
// Accès d'un club : public, semi-privé ou privé ("" si on ne sait pas)
const accesValide = (a: unknown) => ["public", "semi_prive", "prive"].includes(String(a)) ? String(a) : "";
// Un club trouvé par Samuel dans une région (répertoire des terrains du Québec)
// deno-lint-ignore no-explicit-any
function clubValide(c: any): Record<string, unknown> | null {
  if (!c || typeof c !== "object") return null;
  const nom = texte(c.nom, 90); if (nom.length < 3) return null;
  const ville = texte(c.ville, 60), site = /^https?:\/\/[^\s<>"]+$/i.test(String(c.site || "")) ? texte(c.site, 200) : "";
  const parcours = (Array.isArray(c.parcours) ? c.parcours : []).slice(0, 6).map((p: { nom?: unknown; trous?: unknown }) => ({ nom: texte(p?.nom, 60), trous: Number(p?.trous) === 9 ? 9 : Number(p?.trous) === 27 ? 27 : Number(p?.trous) === 36 ? 36 : 18 }));
  return { id: `${slugTerrain(nom)}-${slugTerrain(ville || "qc")}`.slice(0, 90), nom, ville, region: texte(c.region, 80), adresse: texte(c.adresse, 160), site, acces: accesValide(c.acces), parcours };
}
// Nom d'un club pour reconnaître un doublon : sans accents, sans « Club de golf », « Golf », « Le », « Country Club »…
const nomClub = (n: string) => n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\([^)]*\)/g, " ")
  .replace(/\b(club|de|du|des|golf|le|la|les|l|country|cc|gc|inc)\b/g, " ").replace(/[^a-z0-9]+/g, "").slice(0, 60) || n;
const REGIONS_QC = ["Abitibi-Témiscamingue", "Bas-Saint-Laurent", "Cantons-de-l’Est", "Centre-du-Québec", "Charlevoix", "Chaudière-Appalaches", "Côte-Nord", "Gaspésie", "Lanaudière", "Laurentides", "Laval", "Mauricie", "Montérégie", "Montréal", "Outaouais", "Québec (Capitale-Nationale)", "Saguenay–Lac-Saint-Jean"];
// La photo du terrain : une image JPEG réduite par la console (comme dans l'app), ou null pour l'enlever
// deno-lint-ignore no-explicit-any
function photoValide(x: any): Record<string, unknown> {
  if (x.photo === null) return { photo: null, photoSource: null };
  if (typeof x.photo !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.photo) || x.photo.length > 600e3) return {};
  const ps = x.photoSource && typeof x.photoSource === "object" ? x.photoSource : null;
  const lien = (u: unknown) => /^https?:\/\//i.test(String(u || "")) ? texte(u, 500) : "";
  return { photo: x.photo, photoSource: ps ? { page: lien(ps.page), domaine: texte(ps.domaine, 80), credit: texte(ps.credit, 120) } : null };
}

