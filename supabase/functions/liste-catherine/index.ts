// La liste préparée par Catherine, le samedi matin.
//  - POST {action:"preparer"} + en-tête x-cron : appelé par pg_cron le samedi (12 h et 13 h UTC; seul l'appel de 8 h à Montréal agit).
//    Pour chaque foyer actif qui n'a pas coupé « liste_samedi » (table config), chaque lieu : ajoute à la première liste du lieu
//    ce qui va probablement manquer bientôt ou ce qui est sous le minimum, avec par = "catherine". Ne retire rien, n'ajoute pas un
//    article déjà sur la liste. Puis une notification « Catherine a préparé votre liste ».
//  - {essai:true} : n'ajoute rien et n'envoie rien; renvoie ce qui serait ajouté (option foyer: id pour un seul foyer).
// Même calcul que « Catherine prévoit pour vous » sur l'Accueil (web/app.js, chargerPrevisions). Aucun appel à l'IA.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const norm = (s: unknown) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const jourMtl = (decalage = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(Date.now() - decalage * 86400000));
const heureMtl = () => Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "America/Toronto" }).format(new Date()));
const jourSemaineMtl = () => new Intl.DateTimeFormat("en-CA", { weekday: "short", timeZone: "America/Toronto" }).format(new Date()); // « Sat »

type Mvt = { produit_id: string; lieu_id: string; type: string; quantite: number | null; jour: string; source: string | null; cree: string | null };
type Prod = { id: string; nom: string; lieux: string[] | null };
type Inv = { produit_id: string; lieu_id: string; stock: number | null; minimum: number | null; espace_id: string | null };

// >>> PRÉVISION — bloc identique dans web/app.js et supabase/functions/liste-catherine/index.ts (vérifié par outils/tester-prevoir.mjs)
// p : { stock, minimum } dans un lieu (stock null : pas d'inventaire, on se fie aux achats seulement); mvts : les mouvements de ce produit dans ce lieu (60 jours); auj : « AAAA-MM-JJ ».
// Rend { connu, jours, genre, rythme, depuis } : connu = on en sait assez pour se prononcer; jours = null quand rien à annoncer.
// Ce que la personne vient de dire (tour du garde-manger, + / −, soirées notées, minimum) passe avant l'estimation par les achats.
function prevoirProduit(p: any, mvts: any, auj: any) {
  const ecart = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
  const q = (r) => Number(r.quantite || 0);
  const stock = Number(p.stock || 0), minimum = p.minimum == null ? null : Number(p.minimum);
  const dits = mvts.filter((r) => r.type === "correction").sort((a, b) => (a.jour + (a.cree || "")).localeCompare(b.jour + (b.cree || "")));
  const dit = dits[dits.length - 1] || null;
  const bas = minimum != null && stock <= minimum;
  // « J'en ai » ou + / − depuis hier : on le croit, rien à annoncer
  const vientDeDire = (dit && q(dit) > 0 && ecart(auj, dit.jour) < 2) || mvts.some((r) => r.source === "plus" && q(r) > 0 && ecart(auj, r.jour) < 2);
  if (vientDeDire && stock > 0 && !bas) return { connu: true, jours: null };
  if (bas) return { connu: true, jours: stock > 0 ? 3 : 0, genre: "minimum" };
  // Les soirées notées : au moins trois, dont une récente
  const conso = mvts.filter((r) => r.type === "conso").sort((a, b) => a.jour.localeCompare(b.jour));
  if (p.stock != null && conso.length >= 3 && ecart(auj, conso[conso.length - 1].jour) <= 21) {
    const parJour = conso.reduce((t, r) => t + q(r), 0) / Math.max(7, ecart(auj, conso[0].jour));
    if (parJour > 0) { const jours = Math.floor(stock / parJour + 1e-9); return { connu: true, jours: jours <= 7 ? jours : null, genre: "soirs" }; }
  }
  // Sinon, le rythme d'achat : la famille rachète quand il n'en reste plus. L'inventaire monte à chaque achat sans redescendre,
  // alors on compte le temps passé depuis le dernier achat (ou depuis ce que la personne a dit).
  const parJourAchat = new Map();
  mvts.filter((r) => r.type === "achat").forEach((r) => parJourAchat.set(r.jour, (parJourAchat.get(r.jour) || 0) + q(r)));
  const achats = [...parJourAchat].filter((x) => x[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
  if (achats.length < 2) return { connu: false, jours: null };
  const n = achats.length, dernier = achats[n - 1][0], qDernier = achats[n - 1][1], duree = ecart(dernier, achats[0][0]);
  if (duree < 2) return { connu: false, jours: null }; // deux achats de suite : ce n'est pas un rythme
  const parJour = achats.slice(0, n - 1).reduce((t, x) => t + x[1], 0) / duree, cycle = qDernier / parJour;
  let repere = dernier, base = qDernier;
  if (dit && dit.jour >= dernier) { repere = dit.jour; base = dit.source === "tour" ? Math.min(q(dit), qDernier) : q(dit); }
  const depuis = ecart(auj, repere), estime = base - parJour * depuis, reste = p.stock == null ? estime : Math.min(stock, estime);
  if ((stock > 0 || p.stock == null) && depuis > Math.max(21, 3 * Math.max(cycle, base / parJour))) return { connu: false, jours: null }; // plus acheté depuis longtemps : on ne sait plus
  const jours = Math.max(0, Math.floor(reste / parJour + 1e-9));
  const seuil = Math.min(7, Math.max(1, Math.round(cycle * 0.3))); // un achat de la semaine s'annonce deux jours d'avance
  return { connu: true, jours: jours <= seuil ? jours : null, genre: "achats", rythme: Math.max(1, Math.round(duree / (n - 1))), depuis: ecart(auj, dernier) };
}
// <<< PRÉVISION

// Ce qui va probablement manquer dans un lieu (même règle que l'Accueil)
function prevoir(prods: Prod[], inv: Inv[], mvts: Mvt[], lid: string, auj: string) {
  const parProd = new Map<string, Mvt[]>();
  mvts.filter((r) => r.lieu_id === lid).forEach((r) => { const m = parProd.get(r.produit_id) || []; m.push(r); parProd.set(r.produit_id, m); });
  const invDe = new Map(inv.filter((r) => r.lieu_id === lid).map((r) => [r.produit_id, r]));
  const out: { nom: string; jours: number }[] = [];
  for (const p of prods) {
    if (Array.isArray(p.lieux) && p.lieux.length && !p.lieux.includes(lid)) continue;
    const r = invDe.get(p.id);
    const v = prevoirProduit({ stock: r && (r.espace_id || Number(r.stock) > 0 || r.minimum != null) ? Number(r.stock || 0) : null, minimum: r?.minimum ?? null }, parProd.get(p.id) || [], auj);
    if (v.jours !== null) out.push({ nom: p.nom, jours: v.jours });
  }
  return out.sort((a, b) => a.jours - b.jours);
}

// Envoyée depuis la base d'essai (bêta) : le titre le dit, pour que le testeur ne la confonde pas avec la vraie app (13 décembre 2026)
const BETA = (Deno.env.get("SUPABASE_URL") || "").includes("ziexohcbdaisjosfqxwi");
const marquerBeta = (p: Record<string, unknown>) => BETA ? { ...p, title: "Bêta du Commis · " + String(p.title || "Le Commis") } : p;

async function pousserFoyer(foyerId: string, payload: Record<string, unknown>) {
  const { data: k } = await admin.from("push_cles").select("nom, valeur");
  const m = new Map((k || []).map((r) => [r.nom, r.valeur]));
  if (!m.get("vapid_public") || !m.get("vapid_private")) return 0;
  webpush.setVapidDetails("mailto:notre-epicerie@example.com", m.get("vapid_public")!, m.get("vapid_private")!);
  const { data: subs } = await admin.from("abonnements").select("id, endpoint, p256dh, auth").eq("foyer_id", foyerId);
  let ok = 0;
  for (const s of subs || []) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(marquerBeta(payload)), { TTL: 3600 }); ok++; }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await admin.from("abonnements").delete().eq("id", s.id); }
  }
  return ok;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  let body: { action?: string; essai?: boolean; foyer?: string } = {};
  try { body = await req.json(); } catch { /* vide */ }
  const { data: cron } = await admin.from("push_cles").select("valeur").eq("nom", "cron").maybeSingle();
  const x = req.headers.get("x-cron") || "";
  if (!x || !cron?.valeur || x !== cron.valeur) return json({ erreur: "Non autorisé" }, 401);
  if (body.action !== "preparer") return json({ erreur: "Action inconnue" }, 400);
  if (!body.essai && (jourSemaineMtl() !== "Sat" || heureMtl() !== 8)) return json({ ignore: `pas samedi 8 h (${jourSemaineMtl()}, ${heureMtl()} h)` });

  const auj = jourMtl(), depuis = jourMtl(60), maintenant = new Date();
  let fq = admin.from("foyers").select("id, nom, essai_fin, paye_jusqua");
  if (body.foyer) fq = fq.eq("id", body.foyer);
  const { data: foyers } = await fq;
  const resultat: Record<string, unknown>[] = [];
  for (const f of foyers || []) {
    const actif = (f.essai_fin && new Date(f.essai_fin) > maintenant) || (f.paye_jusqua && new Date(f.paye_jusqua) > maintenant);
    if (!actif) continue;
    const { data: cfg } = await admin.from("config").select("liste_samedi").eq("foyer_id", f.id).maybeSingle();
    if (cfg && cfg.liste_samedi === false) continue;
    const [lieux, listes, prods, inv, mvts, enCours] = await Promise.all([
      admin.from("lieux").select("id, nom, ordre").eq("foyer_id", f.id).order("ordre"),
      admin.from("listes").select("id, nom, ordre, lieu_id").eq("foyer_id", f.id).order("ordre"),
      admin.from("produits").select("id, nom, lieux").eq("foyer_id", f.id),
      admin.from("inventaire").select("produit_id, lieu_id, stock, minimum, espace_id").eq("foyer_id", f.id),
      admin.from("mouvements").select("produit_id, lieu_id, type, quantite, jour, source, cree").eq("foyer_id", f.id).in("type", ["conso", "achat", "correction"]).gte("jour", depuis).limit(10000),
      admin.from("epicerie").select("nom, liste_id").eq("foyer_id", f.id).eq("fait", false),
    ]);
    const ajouts: { foyer_id: string; nom: string; liste_id: string; par: string; qte: string }[] = [];
    const parLieu: Record<string, string[]> = {};
    for (const l of lieux.data || []) {
      const liste = (listes.data || []).find((x) => x.lieu_id === l.id);
      if (!liste) continue;
      // Déjà dans une liste de ce lieu (pas seulement la première) : on ne le double pas
      const duLieu = new Set((listes.data || []).filter((x) => x.lieu_id === l.id).map((x) => x.id));
      const deja = new Set((enCours.data || []).filter((e) => duLieu.has(e.liste_id)).map((e) => norm(e.nom)));
      const manque = prevoir((prods.data || []) as Prod[], (inv.data || []) as Inv[], (mvts.data || []) as Mvt[], l.id, auj)
        .filter((x) => !deja.has(norm(x.nom)));
      manque.forEach((x) => { deja.add(norm(x.nom)); ajouts.push({ foyer_id: f.id, nom: x.nom, liste_id: liste.id, par: "catherine", qte: "" }); });
      if (manque.length) parLieu[`${l.nom} → ${liste.nom}`] = manque.map((x) => x.nom);
    }
    const r: Record<string, unknown> = { foyer: f.nom, ajouts: parLieu, total: ajouts.length };
    if (!body.essai && ajouts.length) {
      const { error } = await admin.from("epicerie").insert(ajouts);
      if (error) { r.erreur = error.message; resultat.push(r); continue; }
      r.notifies = await pousserFoyer(f.id, { title: "Catherine a préparé votre liste",
        body: `${ajouts.length} article${ajouts.length > 1 ? "s" : ""} ajouté${ajouts.length > 1 ? "s" : ""} pour la semaine. Gardez ou retirez d'un geste.`, url: "./#liste", tag: "samedi" });
    }
    resultat.push(r);
  }
  return json({ essai: !!body.essai, foyers: resultat });
});
