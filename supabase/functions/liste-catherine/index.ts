// La liste préparée par Catherine, le samedi matin.
//  - POST {action:"preparer"} + en-tête x-cron : appelé par pg_cron le samedi (12 h et 13 h UTC; seul l'appel de 8 h à Montréal agit).
//    Pour chaque foyer actif qui n'a pas coupé « liste_samedi » (table config), chaque lieu : ajoute à la première liste du lieu
//    ce qui va manquer d'ici 7 jours ou ce qui est sous le minimum, avec par = "catherine". Ne retire rien, n'ajoute pas un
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
const ecartJours = (a: string, b: string) => (new Date(a).getTime() - new Date(b).getTime()) / 86400000;

type Mvt = { produit_id: string; lieu_id: string; type: string; quantite: number | null; jour: string };
type Prod = { id: string; nom: string; lieux: string[] | null };
type Inv = { produit_id: string; lieu_id: string; stock: number | null; minimum: number | null };

// Ce qui va manquer dans un lieu (même règle que l'Accueil)
function prevoir(prods: Prod[], inv: Inv[], mvts: Mvt[], lid: string, auj: string) {
  const parProd = new Map<string, { conso: Mvt[]; achat: Mvt[] }>();
  mvts.filter((r) => r.lieu_id === lid).forEach((r) => {
    const m = parProd.get(r.produit_id) || { conso: [], achat: [] };
    (r.type === "conso" ? m.conso : m.achat).push(r); parProd.set(r.produit_id, m);
  });
  const invDe = new Map(inv.filter((r) => r.lieu_id === lid).map((r) => [r.produit_id, r]));
  const out: { nom: string; jours: number }[] = [];
  for (const p of prods) {
    if (Array.isArray(p.lieux) && p.lieux.length && !p.lieux.includes(lid)) continue;
    const r = invDe.get(p.id); const stock = Number(r?.stock || 0); const minimum = r?.minimum;
    const m = parProd.get(p.id);
    let parJour = 0;
    if (m && m.conso.length >= 3) {
      const js = m.conso.map((x) => x.jour).sort(); const duree = Math.max(7, ecartJours(auj, js[0]));
      parJour = m.conso.reduce((t, x) => t + Number(x.quantite || 0), 0) / duree;
    } else if (m && m.achat.length >= 2) {
      const js = [...new Set(m.achat.map((x) => x.jour))].sort(); const duree = ecartJours(js[js.length - 1], js[0]);
      const tot = m.achat.filter((x) => x.jour !== js[js.length - 1]).reduce((t, x) => t + Math.max(0, Number(x.quantite || 0)), 0);
      if (duree >= 2 && tot > 0) parJour = tot / duree;
    }
    if (parJour > 0) { const jours = Math.floor(stock / parJour); if (jours <= 7) out.push({ nom: p.nom, jours }); }
    else if (minimum != null && stock <= Number(minimum)) out.push({ nom: p.nom, jours: stock > 0 ? 3 : 0 });
  }
  return out.sort((a, b) => a.jours - b.jours);
}

async function pousserFoyer(foyerId: string, payload: Record<string, unknown>) {
  const { data: k } = await admin.from("push_cles").select("nom, valeur");
  const m = new Map((k || []).map((r) => [r.nom, r.valeur]));
  if (!m.get("vapid_public") || !m.get("vapid_private")) return 0;
  webpush.setVapidDetails("mailto:notre-epicerie@example.com", m.get("vapid_public")!, m.get("vapid_private")!);
  const { data: subs } = await admin.from("abonnements").select("id, endpoint, p256dh, auth").eq("foyer_id", foyerId);
  let ok = 0;
  for (const s of subs || []) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600 }); ok++; }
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
      admin.from("inventaire").select("produit_id, lieu_id, stock, minimum").eq("foyer_id", f.id),
      admin.from("mouvements").select("produit_id, lieu_id, type, quantite, jour").eq("foyer_id", f.id).in("type", ["conso", "achat"]).gte("jour", depuis),
      admin.from("epicerie").select("nom, liste_id").eq("foyer_id", f.id).eq("fait", false),
    ]);
    const ajouts: { foyer_id: string; nom: string; liste_id: string; par: string; qte: string }[] = [];
    const parLieu: Record<string, string[]> = {};
    for (const l of lieux.data || []) {
      const liste = (listes.data || []).find((x) => x.lieu_id === l.id);
      if (!liste) continue;
      const deja = new Set((enCours.data || []).filter((e) => e.liste_id === liste.id).map((e) => norm(e.nom)));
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
