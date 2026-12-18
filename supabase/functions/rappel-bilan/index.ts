// Notifications Web Push du Commis.
//  - POST {action:"cle"} (membre connecté)   -> clé publique VAPID pour s'abonner
//  - POST {action:"test"} (membre connecté)  -> envoie une notification d'essai à ses appareils
//  - POST {action:"envoyer"} + en-tête x-cron  -> appelé par pg_cron; envoie le rappel à 21 h (heure de Montréal)
//  - POST {action:"bilan-mois"} + x-cron       -> appelé par pg_cron le 1er du mois; « Votre bilan est prêt » à 8 h
//  - POST {action:"jeudi", foyers:{id:n}} + x-cron -> appelé par l'agent du jeudi après sa lecture des circulaires
//  - {essai:true} avec bilan-mois ou jeudi : compte les appareils visés sans rien envoyer
// Chaque appareil peut couper le jeudi ou le bilan (abonnements.notif_jeudi, notif_bilan).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

async function cles() {
  const { data } = await admin.from("push_cles").select("nom, valeur");
  const m = new Map((data || []).map((r) => [r.nom, r.valeur]));
  if (!m.get("vapid_public") || !m.get("vapid_private")) {
    const k = webpush.generateVAPIDKeys();
    await admin.from("push_cles").upsert([{ nom: "vapid_public", valeur: k.publicKey }, { nom: "vapid_private", valeur: k.privateKey }]);
    m.set("vapid_public", k.publicKey); m.set("vapid_private", k.privateKey);
  }
  webpush.setVapidDetails("mailto:notre-epicerie@example.com", m.get("vapid_public")!, m.get("vapid_private")!);
  return m;
}

// Membre connecté (par courriel ou par cellulaire) : renvoie son identifiant de compte
async function membreDe(req: Request): Promise<string | null> {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth) return null;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: u } = await sb.auth.getUser();
  const { data } = await sb.from("membres").select("id").limit(1);
  return data && data.length && u?.user?.id ? u.user.id : null;
}

type Abo = { id: string; endpoint: string; p256dh: string; auth: string; foyer_id?: string };
// Envoyée depuis la base d'essai (bêta) : le titre le dit, pour que le testeur ne la confonde pas avec la vraie app (13 décembre 2026)
const BETA = (Deno.env.get("SUPABASE_URL") || "").includes("ziexohcbdaisjosfqxwi");
const marquerBeta = (p: Record<string, unknown>) => BETA ? { ...p, title: "Bêta du Commis · " + String(p.title || "Le Commis") } : p;

async function pousser(subs: Abo[], payload: Record<string, unknown>) {
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(marquerBeta(payload)), { TTL: 3600 });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("abonnements").delete().eq("id", s.id); // abonnement expiré
    }
  }
  return { envoyes: ok, total: subs.length };
}
async function envoyer(userId: string | null, payload: Record<string, unknown>) {
  let q = admin.from("abonnements").select("id, endpoint, p256dh, auth");
  if (userId) q = q.eq("user_id", userId);
  const { data: subs } = await q;
  return pousser((subs || []) as Abo[], payload);
}

const heureMtl = () => Number(new Intl.DateTimeFormat("en-CA", { hour: "numeric", hourCycle: "h23", timeZone: "America/Toronto" }).format(new Date()));
const jourMtl = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date()); // AAAA-MM-JJ

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  let body: { action?: string; essai?: boolean; foyers?: Record<string, number> } = {};
  try { body = await req.json(); } catch { /* vide */ }
  const k = await cles();
  const parCron = () => { const c = req.headers.get("x-cron") || ""; return !!c && c === k.get("cron"); };

  if (body.action === "envoyer") {
    if (!parCron()) return json({ erreur: "Non autorisé" }, 401);
    const heure = heureMtl();
    const { data: cfg } = await admin.from("config").select("bilan_heure, dernier_bilan").eq("id", 1).maybeSingle();
    const cible = Number(cfg?.bilan_heure ?? 21);
    const auj = jourMtl();
    if (heure !== cible) return json({ ignore: `heure ${heure}, rappel prévu à ${cible} h` });
    if (cfg?.dernier_bilan === auj) return json({ ignore: "bilan déjà fait aujourd'hui" });
    const r = await envoyer(null, { title: "Bilan de la journée", body: "Qu'est-ce qui a été consommé aujourd'hui ? Touchez pour mettre la Maison à jour.", url: "./#bilan" });
    return json(r);
  }

  // Le 1er du mois, à 8 h à Montréal (pg_cron appelle à 12 h et 13 h UTC : une seule des deux tombe à 8 h)
  if (body.action === "bilan-mois") {
    if (!parCron()) return json({ erreur: "Non autorisé" }, 401);
    const auj = jourMtl();
    if (!body.essai && (heureMtl() !== 8 || !auj.endsWith("-01"))) return json({ ignore: `pas le 1er à 8 h (${auj}, ${heureMtl()} h)` });
    const passe = MOIS[(Number(auj.slice(5, 7)) + 10) % 12];
    const de = /^[aeiouéèêh]/i.test(passe) ? "d'" : "de ";
    const { data: subs } = await admin.from("abonnements").select("id, endpoint, p256dh, auth").eq("notif_bilan", true);
    if (body.essai) return json({ essai: true, appareils: (subs || []).length, titre: `Votre bilan ${de}${passe} est prêt` });
    return json(await pousser((subs || []) as Abo[], { title: `Votre bilan ${de}${passe} est prêt`, body: "Ce que vous avez économisé, comparé au mois d'avant. Touchez pour le voir.", url: "./#bilan-mois", tag: "bilan-mois" }));
  }

  // Le jeudi, après la lecture des circulaires : chaque foyer reçoit son nombre de spéciaux
  if (body.action === "jeudi") {
    if (!parCron()) return json({ erreur: "Non autorisé" }, 401);
    const foyers = Object.entries(body.foyers || {}).filter(([, n]) => Number(n) > 0);
    if (!foyers.length) return json({ envoyes: 0, total: 0 });
    const { data: subs } = await admin.from("abonnements").select("id, endpoint, p256dh, auth, foyer_id").eq("notif_jeudi", true).in("foyer_id", foyers.map(([id]) => id));
    if (body.essai) return json({ essai: true, appareils: (subs || []).length });
    let envoyes = 0, total = 0;
    for (const [id, n] of foyers) {
      const r = await pousser(((subs || []) as Abo[]).filter((s) => s.foyer_id === id), {
        title: "Catherine a lu les circulaires",
        body: `${n} spécia${n > 1 ? "ux" : "l"} pour vous cette semaine. Touchez pour les voir.`, url: "./#speciaux", tag: "jeudi" });
      envoyes += r.envoyes; total += r.total;
    }
    return json({ envoyes, total });
  }

  const userId = await membreDe(req);
  if (!userId) return json({ erreur: "Accès réservé aux membres." }, 403);
  if (body.action === "cle") return json({ cle: k.get("vapid_public") });
  if (body.action === "test") return json(await envoyer(userId, { title: "Le Commis", body: "Les notifications sont activées sur cet appareil.", url: "./#bilan" }));
  return json({ erreur: "Action inconnue" }, 400);
});
