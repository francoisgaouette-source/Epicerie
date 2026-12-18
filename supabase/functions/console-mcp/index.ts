// Console › ChatGPT (Francois, 18 décembre 2026) : ChatGPT lit la console par MCP, niveau 1, lecture seulement.
// Adresse publique : https://mcp.letabli.ai (Worker « console-mcp », dossier worker-mcp/) qui relaie ici /register, /token et /mcp.
// Connexion OAuth 2.1 avec PKCE (S256) : ChatGPT s'inscrit (/register), Francois approuve dans la console (action « mcp.autoriser »),
// puis ChatGPT échange le code contre un jeton (/token). On ne garde que l'empreinte (SHA-256) des codes et des jetons.
// Niveau 1 : statuts et fonctions des apps, trouvailles (sans l'adresse de l'expéditeur), liste du matin. Jamais les briefs.
// Échanges (Francois, 18 décembre 2026) : ChatGPT dépose des trouvailles et des propositions, commente les dossiers et soumet
// une proposition à la décision de Francois. Il ne peut jamais approuver, dépenser ni publier : seul Francois décide, dans la console.
// Plafonds : 200 appels par jour, dont au plus 30 dépôts (trouvailles, propositions, contributions).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const BASE = "https://mcp.letabli.ai";
const RESSOURCE = `${BASE}/mcp`;
const CONSOLE = "https://console.letabli.ai";
const PLAFOND_JOUR = 200;
const PLAFOND_ECRITURES = 30;
const DUREE_ACCES = 3600; // secondes
const DUREE_RENOUV = 30 * 864e5; // millisecondes
const REDIRECTIONS = [/^https:\/\/chatgpt\.com\/connector_platform_oauth_redirect$/, /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{1,120}$/];
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
// Les apps de L'Établi (Réception IA n'en fait pas partie); leurs fonctions sont publiques sur console.letabli.ai/fonctions/
const APPS = ["echange", "gousset", "pourquoi", "commis", "fanion", "seuil", "plumeau", "vestibule", "tiroir", "voute", "donne", "nostalgie", "escale", "debours", "coupdemain", "remise", "bobine", "accord"];

const empreinte = async (x: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)))].map((o) => o.toString(16).padStart(2, "0")).join("");
const b64url = (o: Uint8Array) => btoa(String.fromCharCode(...o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hasard = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const json = (d: unknown, status = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...h } });
const erreurOAuth = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);
const nonConnecte = () => json({ error: "invalid_token", error_description: "Connexion requise." }, 401,
  { "WWW-Authenticate": `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource"` });

// ---------- /register : inscription dynamique (RFC 7591), seulement pour les adresses de retour de ChatGPT
async function inscrire(req: Request, admin: SupabaseClient) {
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return erreurOAuth("invalid_client_metadata", "Corps JSON attendu."); }
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String) : [];
  if (!uris.length || uris.length > 5 || !uris.every((u) => REDIRECTIONS.some((r) => r.test(u))))
    return erreurOAuth("invalid_redirect_uri", "Seul ChatGPT peut se connecter à cette console.");
  // Garde-fou : au plus 20 inscriptions par jour
  const { count } = await admin.from("console_mcp_clients").select("client_id", { count: "exact", head: true }).gte("cree", new Date(Date.now() - 864e5).toISOString());
  if ((count || 0) >= 20) return erreurOAuth("invalid_client_metadata", "Trop d'inscriptions aujourd'hui.", 429);
  const client_id = "chatgpt_" + hasard(24);
  const nom = String(b.client_name || "ChatGPT").slice(0, 120);
  const { error } = await admin.from("console_mcp_clients").insert({ client_id, nom, redirect_uris: uris });
  if (error) return erreurOAuth("server_error", "Inscription impossible.", 500);
  return json({ client_id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: nom, redirect_uris: uris,
    token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201);
}

// ---------- /token : code → jeton, ou renouvellement
async function nouveauxJetons(admin: SupabaseClient, uid: string, client_id: string) {
  const acces = "mcp_" + hasard(), renouv = "mcpr_" + hasard();
  const { error } = await admin.from("console_mcp_jetons").insert({ admin: uid, client_id, empreinte_acces: await empreinte(acces), empreinte_renouv: await empreinte(renouv),
    fin_acces: new Date(Date.now() + DUREE_ACCES * 1000).toISOString(), fin_renouv: new Date(Date.now() + DUREE_RENOUV).toISOString() });
  if (error) throw new Error(error.message);
  return json({ access_token: acces, token_type: "Bearer", expires_in: DUREE_ACCES, refresh_token: renouv, scope: "console.lire console.proposer" });
}
async function jeton(req: Request, admin: SupabaseClient) {
  const f = new URLSearchParams(await req.text());
  const client_id = f.get("client_id") || "";
  const { data: client } = await admin.from("console_mcp_clients").select("client_id").eq("client_id", client_id).maybeSingle();
  if (!client) return erreurOAuth("invalid_client", "Client inconnu.", 401);
  const sorte = f.get("grant_type");
  if (sorte === "authorization_code") {
    const code = f.get("code") || "", verif = f.get("code_verifier") || "";
    const { data: c } = await admin.from("console_mcp_codes").select("*").eq("empreinte", await empreinte(code)).maybeSingle();
    if (!c || c.utilise || c.client_id !== client_id || Date.now() - Date.parse(c.cree) > 10 * 60e3) return erreurOAuth("invalid_grant", "Code invalide ou expiré.");
    if (c.redirect_uri !== f.get("redirect_uri")) return erreurOAuth("invalid_grant", "Adresse de retour différente.");
    const attendu = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verif))));
    if (!verif || attendu !== c.defi) return erreurOAuth("invalid_grant", "Vérification PKCE refusée.");
    const res = f.get("resource");
    if (res && res !== RESSOURCE && res !== BASE) return erreurOAuth("invalid_target", "Ressource inconnue.");
    // Un code ne sert qu'une fois
    const { data: pris } = await admin.from("console_mcp_codes").update({ utilise: new Date().toISOString() }).eq("empreinte", c.empreinte).is("utilise", null).select("empreinte");
    if (!pris?.length) return erreurOAuth("invalid_grant", "Code déjà utilisé.");
    if (!(await estProprio(admin, c.admin))) return erreurOAuth("invalid_grant", "Ce compte n'a plus accès à la console.");
    return nouveauxJetons(admin, c.admin, client_id);
  }
  if (sorte === "refresh_token") {
    const r = f.get("refresh_token") || "";
    const { data: j } = await admin.from("console_mcp_jetons").select("id, admin, client_id, fin_renouv, retire").eq("empreinte_renouv", await empreinte(r)).maybeSingle();
    if (!j || j.retire || j.client_id !== client_id || Date.parse(j.fin_renouv) < Date.now()) return erreurOAuth("invalid_grant", "Connexion retirée ou expirée.");
    if (!(await estProprio(admin, j.admin))) return erreurOAuth("invalid_grant", "Ce compte n'a plus accès à la console.");
    // Rotation : l'ancien jeton cesse de fonctionner
    await admin.from("console_mcp_jetons").update({ retire: new Date().toISOString() }).eq("id", j.id);
    return nouveauxJetons(admin, j.admin, client_id);
  }
  return erreurOAuth("unsupported_grant_type", "Type de demande non pris en charge.");
}
async function estProprio(admin: SupabaseClient, uid: string) {
  const { data } = await admin.from("console_admins").select("role").eq("user_id", uid).maybeSingle();
  return data?.role === "proprio";
}

// ---------- Les outils (niveau 1, lecture seulement)
type Outil = { name: string; title: string; description: string; ecrit?: boolean; inputSchema: Record<string, unknown>; lancer: (a: Record<string, unknown>, admin: SupabaseClient) => Promise<unknown> };
const texte = (v: unknown, nom: string, max: number) => { const t = String(v ?? "").trim(); if (!t) throw new Error(`« ${nom} » est requis.`); if (t.length > max) throw new Error(`« ${nom} » dépasse ${max} caractères.`); return t; };
const SORTES = ["idee", "recommandation", "cahier", "animation", "mandat"];
const CONTRIBUTIONS = ["commentaire", "analyse", "objection", "recommandation"];
const appOuRien = (v: unknown) => { if (v === undefined || v === null || v === "") return null; const k = String(v); if (!APPS.includes(k)) throw new Error("App inconnue."); return k; };
const entier = (v: unknown, min: number, max: number, defaut: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : defaut; };
const OUTILS: Outil[] = [
  { name: "lister_apps", title: "Lister les apps de L'Établi",
    description: "Les apps de L'Établi, avec la date de leur liste de fonctions et le nombre de fonctions par état (en ligne, bêta, à venir). Donnez « app » pour avoir le détail des fonctions d'une seule app.",
    inputSchema: { type: "object", properties: { app: { type: "string", enum: APPS, description: "Une seule app, pour le détail de ses fonctions" } }, additionalProperties: false },
    lancer: async (a) => {
      const lire = async (k: string) => { const r = await fetch(`${CONSOLE}/fonctions/${k}.json`); return r.ok ? await r.json() : null; };
      if (a.app) {
        const k = String(a.app); if (!APPS.includes(k)) throw new Error("App inconnue.");
        const d = await lire(k); if (!d) return { app: k, fonctions: null, note: "La liste des fonctions de cette app n'est pas encore faite." };
        return { app: k, maj: d.maj, themes: (d.themes || []).map((t: { titre: string; fonctions: { nom: string; quoi: string; etat: string }[] }) => ({ titre: t.titre, fonctions: (t.fonctions || []).map((f) => ({ nom: f.nom, quoi: f.quoi, etat: f.etat })) })) };
      }
      const toutes = await Promise.all(APPS.map(async (k) => {
        const d = await lire(k).catch(() => null);
        if (!d) return { app: k, fonctions: null };
        const etats: Record<string, number> = {};
        for (const t of d.themes || []) for (const f of t.fonctions || []) etats[f.etat] = (etats[f.etat] || 0) + 1;
        return { app: k, maj: d.maj, fonctions_par_etat: etats };
      }));
      return { apps: toutes };
    } },
  { name: "lire_liste_du_matin", title: "Lire la liste du matin de Claude",
    description: "La liste que Claude publie chaque matin à 7 h dans la console : le travail de développement par app et ce qui attend la décision de Francois. La plus récente d'abord.",
    inputSchema: { type: "object", properties: { nombre: { type: "integer", minimum: 1, maximum: 7, default: 1 } }, additionalProperties: false },
    lancer: async (a, admin) => {
      const { data, error } = await admin.from("console_developpement").select("cree, par, texte").order("cree", { ascending: false }).limit(entier(a.nombre, 1, 7, 1));
      if (error) throw new Error(error.message);
      return { listes: data || [] };
    } },
  { name: "lire_trouvailles", title: "Lire les trouvailles",
    description: "Les trouvailles de Communication › Trouvaille : liens repérés par Francois, avec l'analyse de Claude (résumé, concepts, idées pour les apps). États : nouvelle, analysee, retenue, utilisee, ecartee.",
    inputSchema: { type: "object", properties: {
      statut: { type: "string", enum: ["nouvelle", "analysee", "retenue", "utilisee", "ecartee"] },
      app: { type: "string", description: "Clé de l'app (ex. fanion, commis)" },
      limite: { type: "integer", minimum: 1, maximum: 50, default: 20 } }, additionalProperties: false },
    lancer: async (a, admin) => {
      let q = admin.from("console_trouvailles").select("id, cree, app, titre, texte, liens, statut, destination, analyse_ia").order("cree", { ascending: false }).limit(entier(a.limite, 1, 50, 20));
      if (a.statut) q = q.eq("statut", String(a.statut));
      if (a.app) q = q.eq("app", String(a.app));
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      // Ni l'adresse de l'expéditeur, ni les pièces jointes, ni le brief de développement (niveau 1)
      return { trouvailles: (data || []).map((t) => ({ ...t, texte: String(t.texte || "").slice(0, 1500),
        liens: ((t.liens || []) as { url: string; titre?: string }[]).slice(0, 5).map((l) => ({ url: l.url, titre: l.titre })) })) };
    } },
  { name: "lire_propositions", title: "Lire les propositions et leur état",
    description: "Les dossiers d'échange de la console : idées, recommandations, cahiers des charges, scénarios d'animation et mandats proposés par ChatGPT, Claude ou Francois, avec leur état (ouverte, a_approuver, approuvee, refusee, realisee, retiree) et le nombre de contributions. Pour suivre l'avancement de vos propositions, filtrez par auteur « chatgpt ».",
    inputSchema: { type: "object", properties: {
      statut: { type: "string", enum: ["ouverte", "a_approuver", "approuvee", "refusee", "realisee", "retiree"] },
      auteur: { type: "string", enum: ["chatgpt", "claude", "francois"] },
      app: { type: "string", enum: APPS }, limite: { type: "integer", minimum: 1, maximum: 50, default: 20 } }, additionalProperties: false },
    lancer: async (a, admin) => {
      let q = admin.from("console_propositions").select("id, cree, maj, auteur, sorte, app, titre, statut, decision_le, decision_note").order("maj", { ascending: false }).limit(entier(a.limite, 1, 50, 20));
      if (a.statut) q = q.eq("statut", String(a.statut));
      if (a.auteur) q = q.eq("auteur", String(a.auteur));
      if (a.app) q = q.eq("app", appOuRien(a.app));
      const { data, error } = await q; if (error) throw new Error(error.message);
      const ids = (data || []).map((p) => p.id);
      const { data: c } = ids.length ? await admin.from("console_contributions").select("proposition, auteur").in("proposition", ids) : { data: [] };
      return { propositions: (data || []).map((p) => ({ ...p, contributions: (c || []).filter((x) => x.proposition === p.id).length })) };
    } },
  { name: "lire_dossier", title: "Lire un dossier et son historique",
    description: "Le dossier complet d'une proposition (ou d'une trouvaille) : le texte, l'état, la décision de Francois s'il y en a une, et tout l'historique des contributions de ChatGPT, de Claude et de Francois, du plus ancien au plus récent. Donnez « proposition » ou « trouvaille » (son identifiant).",
    inputSchema: { type: "object", properties: { proposition: { type: "string", format: "uuid" }, trouvaille: { type: "string", format: "uuid" } }, additionalProperties: false },
    lancer: async (a, admin) => {
      const cle = a.proposition ? "proposition" : a.trouvaille ? "trouvaille" : null;
      if (!cle) throw new Error("Donnez « proposition » ou « trouvaille ».");
      const id = String(a[cle]);
      const { data: d, error } = cle === "proposition"
        ? await admin.from("console_propositions").select("id, cree, maj, auteur, sorte, app, titre, texte, statut, decision_le, decision_note").eq("id", id).maybeSingle()
        : await admin.from("console_trouvailles").select("id, cree, app, titre, texte, statut, analyse_ia").eq("id", id).maybeSingle();
      if (error || !d) throw new Error("Dossier introuvable.");
      const { data: c } = await admin.from("console_contributions").select("cree, auteur, sorte, texte").eq(cle, id).order("cree", { ascending: true }).limit(200);
      return { dossier: d, contributions: c || [] };
    } },
  { name: "deposer_trouvaille", title: "Déposer une trouvaille", ecrit: true,
    description: "Dépose une trouvaille dans la console (Communication › Trouvaille) : un lien, une source ou un fait repéré, utile à une app. Elle arrive « nouvelle »; Francois ou Claude décident de l'analyser et de l'utiliser.",
    inputSchema: { type: "object", required: ["titre", "texte"], properties: {
      titre: { type: "string", maxLength: 200 }, texte: { type: "string", maxLength: 8000, description: "Ce que c'est et pourquoi c'est utile" },
      liens: { type: "array", maxItems: 5, items: { type: "object", required: ["url"], properties: { url: { type: "string", format: "uri" }, titre: { type: "string", maxLength: 200 } } } },
      app: { type: "string", enum: APPS, description: "L'app concernée, si vous la connaissez" } }, additionalProperties: false },
    lancer: async (a, admin) => {
      const liens = (Array.isArray(a.liens) ? a.liens : []).slice(0, 5).map((l: { url?: string; titre?: string }) => {
        const u = String(l?.url || ""); if (!/^https?:\/\//i.test(u) || u.length > 2000) throw new Error("Lien invalide."); return { url: u, titre: l?.titre ? String(l.titre).slice(0, 200) : undefined };
      });
      const { data, error } = await admin.from("console_trouvailles").insert({ app: appOuRien(a.app) || "aclasser", aiguillage: "manuel", de: "chatgpt",
        titre: texte(a.titre, "titre", 200), texte: texte(a.texte, "texte", 8000), liens }).select("id").single();
      if (error) throw new Error(error.message);
      return { trouvaille: data.id, etat: "nouvelle" };
    } },
  { name: "proposer", title: "Soumettre une proposition", ecrit: true,
    description: "Ouvre un dossier d'échange : une idée, une recommandation stratégique, un cahier des charges, un scénario d'animation ou un mandat. Il part « ouvert » : Claude peut l'analyser et le challenger. Pour demander la décision de Francois, utilisez ensuite « soumettre_pour_decision ». Rien n'est approuvé ni lancé sans lui.",
    inputSchema: { type: "object", required: ["sorte", "titre", "texte"], properties: {
      sorte: { type: "string", enum: SORTES, description: "idee, recommandation, cahier (cahier des charges), animation (scénario d'animation), mandat" },
      titre: { type: "string", maxLength: 200 }, texte: { type: "string", maxLength: 40000 },
      app: { type: "string", enum: APPS } }, additionalProperties: false },
    lancer: async (a, admin) => {
      if (!SORTES.includes(String(a.sorte))) throw new Error("Sorte inconnue.");
      const { data, error } = await admin.from("console_propositions").insert({ auteur: "chatgpt", sorte: String(a.sorte), app: appOuRien(a.app),
        titre: texte(a.titre, "titre", 200), texte: texte(a.texte, "texte", 40000) }).select("id, statut").single();
      if (error) throw new Error(error.message);
      return { proposition: data.id, etat: data.statut };
    } },
  { name: "contribuer", title: "Commenter un dossier", ecrit: true,
    description: "Ajoute une contribution à un dossier (proposition ou trouvaille) : un commentaire, une analyse, une objection ou une recommandation. Sert à répondre aux analyses de Claude et à challenger ses propositions. L'historique est gardé tel quel : une contribution ne se modifie pas.",
    inputSchema: { type: "object", required: ["sorte", "texte"], properties: {
      proposition: { type: "string", format: "uuid" }, trouvaille: { type: "string", format: "uuid" },
      sorte: { type: "string", enum: CONTRIBUTIONS }, texte: { type: "string", maxLength: 20000 } }, additionalProperties: false },
    lancer: async (a, admin) => {
      if (!CONTRIBUTIONS.includes(String(a.sorte))) throw new Error("Sorte inconnue.");
      const cle = a.proposition ? "proposition" : a.trouvaille ? "trouvaille" : null;
      if (!cle || (a.proposition && a.trouvaille)) throw new Error("Donnez « proposition » ou « trouvaille », pas les deux.");
      const id = String(a[cle]);
      const { data: d } = await admin.from(cle === "proposition" ? "console_propositions" : "console_trouvailles").select("id").eq("id", id).maybeSingle();
      if (!d) throw new Error("Dossier introuvable.");
      const { data, error } = await admin.from("console_contributions").insert({ [cle]: id, auteur: "chatgpt", sorte: String(a.sorte), texte: texte(a.texte, "texte", 20000) }).select("id").single();
      if (error) throw new Error(error.message);
      if (cle === "proposition") await admin.from("console_propositions").update({ maj: new Date().toISOString() }).eq("id", id);
      return { contribution: data.id };
    } },
  { name: "soumettre_pour_decision", title: "Soumettre une proposition à Francois", ecrit: true,
    description: "Demande la décision de Francois sur une proposition ouverte de ChatGPT : elle paraît dans « À décider » de la console. Seul Francois peut l'approuver ou la refuser. Ajoutez une note courte : ce qu'il doit décider et pourquoi maintenant.",
    inputSchema: { type: "object", required: ["proposition", "note"], properties: {
      proposition: { type: "string", format: "uuid" }, note: { type: "string", maxLength: 2000 } }, additionalProperties: false },
    lancer: async (a, admin) => {
      const id = String(a.proposition || "");
      const { data: p } = await admin.from("console_propositions").select("id, auteur, statut").eq("id", id).maybeSingle();
      if (!p) throw new Error("Proposition introuvable.");
      if (p.auteur !== "chatgpt") throw new Error("ChatGPT ne peut soumettre que ses propres propositions.");
      if (p.statut !== "ouverte") throw new Error(`Cette proposition est déjà « ${p.statut} ».`);
      const note = texte(a.note, "note", 2000);
      await admin.from("console_contributions").insert({ proposition: id, auteur: "chatgpt", sorte: "recommandation", texte: `Soumis à la décision de Francois : ${note}` });
      const { error } = await admin.from("console_propositions").update({ statut: "a_approuver", maj: new Date().toISOString() }).eq("id", id).eq("statut", "ouverte");
      if (error) throw new Error(error.message);
      return { proposition: id, etat: "a_approuver" };
    } },
];
const decrire = (o: Outil) => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, annotations: { readOnlyHint: !o.ecrit, destructiveHint: false, openWorldHint: false } });

// ---------- /mcp : JSON-RPC (Streamable HTTP, réponses JSON, sans session)
async function mcp(req: Request, admin: SupabaseClient) {
  if (req.method !== "POST") return json({ error: "Méthode non permise" }, 405, { Allow: "POST" });
  const brut = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!brut) return nonConnecte();
  const { data: j } = await admin.from("console_mcp_jetons").select("id, admin, fin_acces, retire").eq("empreinte_acces", await empreinte(brut)).maybeSingle();
  if (!j || j.retire || Date.parse(j.fin_acces) < Date.now() || !(await estProprio(admin, j.admin))) return nonConnecte();
  let m: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try { m = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalide" } }, 400); }
  if (Array.isArray(m)) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Lots non pris en charge" } }, 400);
  const rep = (result: unknown) => json({ jsonrpc: "2.0", id: m.id ?? null, result });
  const err = (code: number, message: string) => json({ jsonrpc: "2.0", id: m.id ?? null, error: { code, message } });
  if (m.id === undefined) return new Response(null, { status: 202 }); // notifications (ex. notifications/initialized)
  await admin.from("console_mcp_jetons").update({ dernier_appel: new Date().toISOString() }).eq("id", j.id);
  if (m.method === "initialize") {
    const demandee = String(m.params?.protocolVersion || "");
    return rep({ protocolVersion: VERSIONS.includes(demandee) ? demandee : VERSIONS[0], capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "console-letabli", title: "Console de L'Établi", version: "1.1.0" },
      instructions: "Console de L'Établi. ChatGPT est le partenaire stratégique, Claude le partenaire opérationnel, Francois le seul décideur. Vous pouvez lire, déposer des trouvailles, proposer (idée, recommandation, cahier des charges, scénario d'animation, mandat), commenter et challenger les analyses de Claude, puis soumettre une proposition à Francois. Vous ne pouvez jamais approuver, dépenser ni publier. Écrivez en français du Québec." });
  }
  if (m.method === "ping") return rep({});
  if (m.method === "tools/list") return rep({ tools: OUTILS.map(decrire) });
  if (m.method === "tools/call") {
    const nom = String(m.params?.name || ""), o = OUTILS.find((x) => x.name === nom);
    if (!o) return err(-32602, "Outil inconnu.");
    // Plafond : 200 appels d'outil par jour, notés un par un
    const { count } = await admin.from("console_mcp_appels").select("id", { count: "exact", head: true }).eq("admin", j.admin).gte("cree", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= PLAFOND_JOUR) return rep({ isError: true, content: [{ type: "text", text: `Plafond de ${PLAFOND_JOUR} appels par jour atteint. Réessayez demain.` }] });
    if (o.ecrit) {
      const { count: ecr } = await admin.from("console_mcp_appels").select("id", { count: "exact", head: true }).eq("admin", j.admin).in("outil", OUTILS.filter((x) => x.ecrit).map((x) => x.name)).gte("cree", new Date(Date.now() - 864e5).toISOString());
      if ((ecr || 0) >= PLAFOND_ECRITURES) return rep({ isError: true, content: [{ type: "text", text: `Plafond de ${PLAFOND_ECRITURES} dépôts par jour atteint. Réessayez demain.` }] });
    }
    await admin.from("console_mcp_appels").insert({ jeton: j.id, admin: j.admin, outil: nom });
    try {
      const r = await o.lancer((m.params?.arguments || {}) as Record<string, unknown>, admin);
      return rep({ content: [{ type: "text", text: JSON.stringify(r) }], structuredContent: r });
    } catch (e) { return rep({ isError: true, content: [{ type: "text", text: (e as Error).message }] }); }
  }
  return err(-32601, "Méthode inconnue.");
}

Deno.serve(async (req) => {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const chemin = new URL(req.url).pathname.replace(/\/+$/, "");
  try {
    if (chemin.endsWith("/register") && req.method === "POST") return await inscrire(req, admin);
    if (chemin.endsWith("/token") && req.method === "POST") return await jeton(req, admin);
    if (chemin.endsWith("/mcp")) return await mcp(req, admin);
    return json({ erreur: "Adresse inconnue." }, 404);
  } catch (e) {
    console.error(e);
    return json({ erreur: "Erreur du serveur." }, 500);
  }
});
