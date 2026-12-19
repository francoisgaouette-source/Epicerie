import { ADRESSES } from "../supabase/functions/console/betas.ts";
// Le Commis sur Cloudflare : sert web/ selon l'adresse (app, site, console).
// Chaque adresse reçoit son dossier, ses en-têtes et son cache.

const SITES = {
  "lecommis.ai": "/site",
  "console.letabli.ai": "/console",
};
// Pour tester sur l'adresse workers.dev : ?hote=lecommis.ai ou ?hote=console.letabli.ai (mémorisé dans un témoin)
const TEST = /\.workers\.dev$|^localhost$/;

const CSP_CONSOLE = "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net https://static.cloudflareinsights.com; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://lefanion.ai https://gandliltstmtfsmsjaew.supabase.co; connect-src 'self' https://cloudflareinsights.com https://lefanion.ai https://iuoaiambosdpsvsymupz.supabase.co https://yeunemayvjikivhykzjg.supabase.co https://ziexohcbdaisjosfqxwi.supabase.co https://gandliltstmtfsmsjaew.supabase.co https://inhheqccvhwybmcdboip.supabase.co https://jdgflxesnaiumxodrkzd.supabase.co https://wuvpckyktoukttkbdzql.supabase.co https://wwakxuzuhmdmweluafiz.supabase.co https://ptfnaoqmzslteegvjrwc.supabase.co; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; " +
  // Aperçus des animations à approuver (onglet Comptes) : seulement les apps de L'Établi
  "frame-src https://app.lefanion.ai https://app.lechange.ai https://app.legousset.ai https://app.lepourquoi.ai https://app.lecommis.ai https://app.leseuil.ai https://app.leplumeau.ai https://app.levestibule.ai https://app.letiroir.ai https://app.lavoute.ai https://app.ladonne.ai https://app.lanostalgie.ai https://app.lescale.ai https://app.ledebours.ai;";

// ---------- État des sites (console › Infra, demande de Francois, 8 décembre 2026) ----------
// La console demande /api/etat-sites : ce Worker visite chaque site et chaque app de L'Établi et dit s'il répond, en combien
// de temps, et quelle version est en ligne (le ?v= du script principal). La liste est fixe ici : on ne visite jamais une
// adresse donnée par la page. Le résultat est gardé 2 minutes, pour que les visites restent rares.
// À tenir à jour avec INFRA dans web/console/console.js.
// Les bêtas viennent de la même liste que le bouton « Bêta » de la console; ceux qui ne répondent pas ne comptent pas comme une panne.
const HOTES = [
  "lecommis.ai", "app.lecommis.ai", "console.letabli.ai", "letabli.ai", "compte.letabli.ai",
  "lavoute.ai", "app.lavoute.ai/app", "leseuil.ai", "app.leseuil.ai", "lanostalgie.ai", "app.lanostalgie.ai",
  "ledebours.ai", "app.ledebours.ai", "lefanion.ai", "app.lefanion.ai", "lechange.ai", "app.lechange.ai",
  "legousset.ai", "app.legousset.ai", "leplumeau.ai", "app.leplumeau.ai", "ladonne.ai", "app.ladonne.ai",
  "letiroir.ai", "app.letiroir.ai", "lepourquoi.ai", "app.lepourquoi.ai", "lescale.ai", "app.lescale.ai",
  "levestibule.ai", "app.levestibule.ai", "lecoupdemain.ai", "app.lecoupdemain.ai", "laremise.ai", "app.laremise.ai",
];
// Servis par ce Worker-ci : s'il répond, eux aussi (un Worker ne se visite pas lui-même)
const ICI = ["lecommis.ai", "app.lecommis.ai", "console.letabli.ai"];
async function visiter(h) {
  if (ICI.includes(h)) return { h, ok: true, code: 200, ms: 0, ici: true, fermee: h === "app.lecommis.ai" && APP_FERMEE };
  const debut = Date.now(), ctl = new AbortController(), minuterie = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch("https://" + h + (h.includes("/") ? "" : "/"), { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "Console-L-Etabli-etat-des-sites" }, cf: { cacheTtl: 0 } });
    const ms = Date.now() - debut;
    let version = "", fermee = false;
    if ((r.headers.get("content-type") || "").includes("text/html")) {
      const html = (await r.text()).slice(0, 300000);
      // Le script principal (app.js, main.js…) d'abord; sinon la plus récente des versions en forme de date (20261209a)
      const m = html.match(/(?:^|["'\/])(?:app|main|index|bundle|console)[\w.-]*\.js\?v=([\w.-]{1,30})/);
      const dates = [...html.matchAll(/\.js\?v=(20\d{6}[a-z]?)/g)].map((x) => x[1]).sort();
      version = m ? m[1] : dates.pop() || "";
      // Page « arrive bientôt » des apps fermées jusqu’à la fin du bêta (12 décembre 2026)
      fermee = /arrive bientôt/i.test(html) && /peaufine/i.test(html);
    } else { try { await r.body?.cancel(); } catch {} }
    if (!version && r.headers.get("last-modified")) version = new Date(r.headers.get("last-modified")).toISOString().slice(0, 10);
    // Une redirection est normale (ex. vers la page de connexion) : le site répond
    return { h, ok: r.status < 400, code: r.status, ms, version, fermee };
  } catch (e) {
    return { h, ok: false, code: 0, ms: Date.now() - debut, erreur: ctl.signal.aborted ? "Aucune réponse en 8 secondes" : String(e && e.message || e).slice(0, 120) };
  } finally { clearTimeout(minuterie); }
}
async function etatSites(request, ctx) {
  const json = (b) => new Response(JSON.stringify(b), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=120" } });
  const cle = new Request("https://console.letabli.ai/api/etat-sites"), cache = caches.default;
  const forcer = new URL(request.url).searchParams.has("frais");
  // « Vérifier de nouveau » refait la tournée, mais pas plus d'une fois par 30 secondes
  const c = await cache.match(cle);
  if (c) { if (!forcer) return c; try { if (Date.now() - Date.parse((await c.clone().json()).quand) < 30000) return c; } catch {} }
  const visiterBeta = async ([app, urls]) => {
    const v = await Promise.all(urls.map((u) => visiter(u.replace(/^https:\/\//, "").replace(/\/$/, ""))));
    return [app, v.find((x) => x.ok)];
  };
  const [sites, betas] = await Promise.all([Promise.all(HOTES.map(visiter)), Promise.all(Object.entries(ADRESSES).map(visiterBeta))]);
  const rep = json({ quand: new Date().toISOString(), sites, betas: Object.fromEntries(betas.filter(([, x]) => x)) });
  ctx.waitUntil(cache.put(cle, rep.clone()));
  return rep;
}

// ---------- Courriels ----------
// Tout ce qui est écrit à une adresse @letabli.ai, @lecommis.ai ou @fanion.ai (et à l’ancienne @holdingai.app, gardée en silence) passe ici (Email Routing, règle « catch-all » de chaque domaine) :
//   1. une copie part vers la boîte personnelle (secret COPIE_COURRIEL, une adresse vérifiée dans Email Routing) ;
//   2. le message est noté dans la console (fonction Supabase « courriel-recu », protégée par le secret COURRIEL_SECRET).
// Les réponses écrites dans la console repartent par /api/envoyer (liaison EMAIL, Cloudflare Email Sending).
const SUPABASE = "https://gandliltstmtfsmsjaew.supabase.co";
const DOMAINES = ["letabli.ai", "holdingai.app", "lecommis.ai", "fanion.ai"];
const MAX_BRUT = 6 * 1024 * 1024; // au-delà, seul le début du message est noté (la copie Gmail reste complète)

async function memeSecret(a, b) {
  if (!a || !b) return false;
  const h = async (x) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function lireBrut(flux, max) {
  const lecteur = flux.getReader(), morceaux = [];
  let n = 0, tronque = false;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    if (n + value.length > max) { morceaux.push(value.subarray(0, max - n)); n = max; tronque = true; await lecteur.cancel().catch(() => {}); break; }
    morceaux.push(value); n += value.length;
  }
  const tout = new Uint8Array(n); let o = 0;
  for (const m of morceaux) { tout.set(m, o); o += m.length; }
  return { tout, tronque };
}
async function recevoir(message, env) {
  // in.letabli.ai (sous-domaine resté chez Cloudflare, 13 décembre 2026) : traité comme letabli.ai (ex. trouvailles@in.letabli.ai)
  const a = String(message.to || "").replace(/@in\.letabli\.ai$/i, "@letabli.ai");
  const { tout, tronque } = await lireBrut(message.raw, MAX_BRUT);
  let copie = false, erreurCopie = "";
  // Une trouvaille (trouvailles@letabli.ai) vient de vous : pas de copie dans votre boîte personnelle
  const trouvaille = /^trouvailles@letabli\.ai$/i.test(a);
  if (env.COPIE_COURRIEL && !trouvaille) {
    try { await message.forward(env.COPIE_COURRIEL); copie = true; } catch (e) { erreurCopie = String(e && e.message || e); console.error("Copie non transmise :", erreurCopie); }
  }
  let note = false;
  if (env.COURRIEL_SECRET) {
    try {
      const r = await fetch(`${SUPABASE}/functions/v1/courriel-recu`, {
        method: "POST", body: tout,
        headers: { "Content-Type": "message/rfc822", "X-Courriel-Secret": env.COURRIEL_SECRET, "X-Enveloppe-De": encodeURIComponent(message.from || ""), "X-Enveloppe-A": encodeURIComponent(a), "X-Tronque": tronque ? "1" : "0", "X-Copie": copie ? "1" : "0" },
      });
      note = r.ok;
      if (!r.ok) console.error("Console :", r.status, (await r.text()).slice(0, 300));
    } catch (e) { console.error("Console injoignable :", String(e && e.message || e)); }
  } else console.error("COURRIEL_SECRET absent : le message n'est pas noté dans la console.");
  // Ni copie ni console : on refuse, pour que l'expéditeur sache que son message n'est pas arrivé
  if (!copie && !note) throw new Error(`Message non remis (${erreurCopie || "console injoignable"})`);
}
async function envoyer(request, env) {
  const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (request.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  if (!env.COURRIEL_SECRET) return json({ erreur: "Secret absent", code: "SECRET_ABSENT" }, 503);
  if (!(await memeSecret(request.headers.get("X-Courriel-Secret"), env.COURRIEL_SECRET))) return json({ erreur: "Refusé" }, 403);
  if (!env.EMAIL) return json({ erreur: "L'envoi de courriels n'est pas activé dans Cloudflare.", code: "ENVOI_INACTIF" }, 501);
  let b; try { b = await request.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const de = String(b.de || "").toLowerCase(), a = String(b.a || "").toLowerCase();
  const ADR = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/;
  if (!ADR.test(de) || !DOMAINES.includes(de.split("@")[1])) return json({ erreur: "Expéditeur invalide" }, 400);
  if (!ADR.test(a)) return json({ erreur: "Destinataire invalide" }, 400);
  const msg = { from: { email: de, name: String(b.nom || "").slice(0, 80) }, to: a, subject: String(b.sujet || "").slice(0, 300), text: String(b.texte || "") };
  const entetes = {};
  for (const k of ["In-Reply-To", "References"]) if (b.entetes && b.entetes[k]) entetes[k] = String(b.entetes[k]).slice(0, 2000);
  try {
    let r;
    try { r = await env.EMAIL.send(Object.keys(entetes).length ? { ...msg, headers: entetes } : msg); }
    catch (e) {
      // Si Cloudflare refuse les en-têtes de fil, on envoie quand même la réponse
      if (!/^E_HEADER/.test(String(e && e.code))) throw e;
      r = await env.EMAIL.send(msg);
    }
    return json({ ok: true, id: (r && r.messageId) || "" });
  } catch (e) {
    console.error("Envoi :", e && e.code, e && e.message);
    return json({ erreur: String(e && e.message || "Envoi refusé"), code: String(e && e.code || "") }, 502);
  }
}

// L'aiguillage : recus+<code>@letabli.ai est l'adresse où chaque personne renvoie ses confirmations, factures et promos.
// Ces courriels ne vont pas à la console : ils passent au Worker « aiguillage », qui les remet aux apps (Le Débours, L'Escale…).
// Cloudflare peut retirer le « +code » de l'enveloppe : on regarde aussi les en-têtes, et l'aiguillage retrouve le code.
// Depuis le 13 décembre 2026, la nouvelle adresse est recus+<code>@in.letabli.ai : le sous-domaine reste chez Cloudflare
// quand letabli.ai passe à Google Workspace. L'ancienne adresse marche tant que le MX de letabli.ai pointe ici.
// Ajouter au Commis par courriel (Francois, 18 décembre 2026) : liste d'épicerie ou recette, lue par Catherine (fonction « ajout-courriel »).
// ajouter@lecommis.ai va à la vraie base; ajouter-beta@lecommis.ai à la base d'essai du bêta, sans courriel de réponse (rien ne part du bêta).
// Ni copie dans la boîte personnelle ni console : c'est une commande, pas une conversation. Secret AJOUT_SECRET, le même dans les deux bases.
const AJOUT_COMMIS = { "ajouter@lecommis.ai": "https://gandliltstmtfsmsjaew.supabase.co", "ajouter-beta@lecommis.ai": "https://ziexohcbdaisjosfqxwi.supabase.co" };
async function ajouterCommis(message, env, a) {
  const auto = /auto-(generated|replied|notified)/i.test(message.headers.get("auto-submitted") || "") || /^(no-?reply|mailer-daemon|postmaster|bounces?)[+@.-]/i.test(message.from || "");
  if (auto) return;
  if (!env.AJOUT_SECRET) return message.setReject("Cette adresse ne reçoit pas encore de courriels. Réessayez bientôt.");
  if (message.rawSize > 12 * 1024 * 1024) return message.setReject("Courriel trop gros : 12 Mo au plus.");
  const brut = await new Response(message.raw).arrayBuffer();
  let d = null;
  try {
    const r = await fetch(`${AJOUT_COMMIS[a]}/functions/v1/ajout-courriel`, { method: "POST", body: brut, headers: { "Content-Type": "message/rfc822", "X-Ajout-Secret": env.AJOUT_SECRET } });
    d = await r.json().catch(() => null);
    if (!r.ok) console.error("Ajout au Commis :", r.status, JSON.stringify(d).slice(0, 300));
  } catch (e) { console.error("Ajout au Commis injoignable :", String(e && e.message || e)); }
  if (d && d.ignore) { console.log("Ajout au Commis ignoré :", d.ignore); return; }
  const reponse = d && d.reponse ? d.reponse : { sujet: "Le Commis : réessayez", texte: "Catherine n'a pas pu lire votre message. Réessayez dans un moment." };
  if (a !== "ajouter@lecommis.ai" || !env.EMAIL) return;   // bêta : rien ne part
  const id = message.headers.get("message-id");
  try {
    await env.EMAIL.send({ from: { email: a, name: "Catherine du Commis" }, to: message.from, subject: reponse.sujet, text: reponse.texte + "\n\nCatherine\nLe Commis",
      ...(id ? { headers: { "In-Reply-To": id, "References": id } } : {}) });
  } catch (e) { console.error("Réponse non envoyée :", String(e && e.message || e)); }
}

const pourAiguillage = (message) => /^recus(\+[a-z0-9]{8})?@(in\.)?letabli\.ai$/i.test(message.to || "");
async function aiguiller(message, env) {
  if (!env.AIGUILLAGE) return message.setReject("Cette adresse ne reçoit pas encore de courriels. Réessayez bientôt.");
  if (message.rawSize > 15 * 1024 * 1024) return message.setReject("Courriel trop gros : 15 Mo au plus.");
  const brut = await new Response(message.raw).arrayBuffer();
  let r = null;
  try {
    r = await env.AIGUILLAGE.fetch("https://aiguillage.interne/courriel", {
      method: "POST", body: brut,
      headers: { "Content-Type": "message/rfc822", "x-a": message.to || "", "x-de": message.from || "" },
    });
  } catch (e) { console.error("Aiguillage injoignable :", String(e && e.message || e)); }
  if (r && r.ok) return;
  const raison = r ? (await r.text()).slice(0, 200) : "";
  if (r) console.error("Aiguillage :", r.status, raison);
  if (r && r.status === 404) return message.setReject("Adresse inconnue. Vérifiez votre adresse de renvoi dans l'app (Le Débours ou L'Escale).");
  if (r && (r.status === 413 || r.status === 422)) return message.setReject(raison);
  message.setReject("Ce courriel n'a pas pu être remis à vos apps. Réessayez dans quelques minutes.");
}

// ---------- App fermée jusqu'à la fin du bêta (décision de Francois, 12 décembre 2026) ----------
// app.lecommis.ai montre une page « arrive bientôt ». Tout le reste est gardé (code, base, comptes, bêta, site, console).
// Pour rouvrir : mettre APP_FERMEE à false et envoyer sur main (ou annuler le commit de fermeture : git revert <commit>).
const APP_FERMEE = true;
const PAGE_FERMEE = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Le Commis arrive bientôt</title><meta name="robots" content="noindex">
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAF3E6;color:#1D1B18;
font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px;box-sizing:border-box;text-align:center}
main{max-width:440px}
.nom{display:inline-block;background:#323915;color:#FAF3E6;border-radius:14px;padding:10px 18px;font-family:Fraunces,Georgia,serif;font-weight:800;font-size:22px}
h1{font-family:Fraunces,Georgia,serif;font-weight:800;font-size:30px;line-height:1.2;margin:28px 0 10px}
p{font-size:18px;color:#6B665E;margin:0 0 28px}
a{display:inline-block;background:#C4511B;color:#fff;text-decoration:none;font-weight:600;border-radius:999px;padding:13px 22px}
small{display:block;margin-top:36px;color:#6B665E;font-size:14px}
</style></head><body><main>
<div class="nom">🛒 Le Commis</div>
<h1>Le Commis arrive bientôt.</h1>
<p>On la peaufine avec nos testeurs.</p>
<a href="https://letabli.ai">Découvrir L’Établi</a>
<small>Fait à L’Établi</small>
</main></body></html>`;
// Les téléphones qui ont l'app installée : ce service worker vide le cache et se retire, pour montrer la page fermée.
const SW_FERMEE = `self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",(e)=>e.waitUntil(caches.keys().then((k)=>Promise.all(k.map((c)=>caches.delete(c)))).then(()=>self.registration.unregister()).then(()=>self.clients.matchAll()).then((cs)=>cs.forEach((c)=>c.navigate(c.url)))));`;
function appFermee(path) {
  if (path === "/sw.js") return new Response(SW_FERMEE, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
  return new Response(PAGE_FERMEE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" } });
}

export default {
  async email(message, env, ctx) {
    const pour = String(message.to || "").toLowerCase();
    if (AJOUT_COMMIS[pour]) return ajouterCommis(message, env, pour);
    if (pourAiguillage(message)) return aiguiller(message, env);
    await recevoir(message, env);
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let host = url.hostname;
    // Adresse tapée avec un point final (« console.letabli.ai. ») : on renvoie vers la même adresse sans le point,
    // sinon elle ne correspond à aucun site et l'app du Commis s'affiche à la place.
    if (host.endsWith(".")) {
      url.hostname = host.replace(/\.+$/, "");
      return Response.redirect(url.toString(), 301);
    }
    if (host === "console.letabli.ai" && url.pathname === "/api/envoyer") return envoyer(request, env);
    if (host === "console.letabli.ai" && url.pathname === "/api/etat-sites" && request.method === "GET") return etatSites(request, ctx);
    // Ancienne adresse de la console : on renvoie vers console.letabli.ai (même chemin, mêmes paramètres)
    if (host === "console.holdingai.app") {
      url.hostname = "console.letabli.ai";
      return Response.redirect(url.toString(), 301);
    }

    // Anciennes adresses d'essai de la V2 et de la V3 (déc. 2026) : la console est maintenant à l'accueil (l'écran choisi, #…, est gardé)
    if (host === "console.letabli.ai" && /^\/v[23](\/|$)/.test(url.pathname)) {
      url.pathname = "/";
      return Response.redirect(url.toString(), 301);
    }

    if (host === "www.lecommis.ai") {
      url.hostname = "lecommis.ai";
      return Response.redirect(url.toString(), 301);
    }

    let testCookie = null;
    if (TEST.test(host)) {
      const q = url.searchParams.get("hote");
      if (q !== null) testCookie = q;
      const c = (request.headers.get("Cookie") || "").match(/(?:^|;\s*)hote=([^;]*)/);
      host = q !== null ? q : (c ? decodeURIComponent(c[1]) : host);
    }

    if (APP_FERMEE && host === "app.lecommis.ai") return appFermee(url.pathname);

    const prefix = SITES[host] || "";
    let path = url.pathname;
    if (prefix && (path === prefix || path.startsWith(prefix + "/"))) path = path.slice(prefix.length) || "/";
    // Un site ne doit pas exposer les fichiers d'un autre : l'app n'a pas accès à /site ni à /console par son adresse.
    if (!prefix && (path.startsWith("/site/") || path === "/site" || path.startsWith("/console/") || path === "/console")) {
      return new Response("Introuvable", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    // Fichiers communs (ex. l'avatar du Commis) : servis tels quels sur toutes les adresses
    let file = path.startsWith("/commun/") ? path : prefix + path;
    if (file.endsWith("/")) file += "index.html";

    const assetUrl = new URL(file, url.origin);
    let res = await env.ASSETS.fetch(new Request(assetUrl, request));
    if (res.status === 404) {
      // Page manquante : renvoie l'accueil du site concerné, avec le code 404
      const home = await env.ASSETS.fetch(new Request(new URL(prefix + "/index.html", url.origin), request));
      res = new Response(home.body, { status: 404, headers: home.headers });
    }

    const h = new Headers(res.headers);
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
    if (path === "/sw.js") h.set("Cache-Control", "no-cache");
    if (prefix === "/console") {
      h.set("X-Robots-Tag", "noindex, nofollow");
      h.set("X-Frame-Options", "DENY");
      h.set("Cache-Control", "no-cache");
      h.set("Content-Security-Policy", CSP_CONSOLE);
    }
    if (testCookie !== null) h.append("Set-Cookie", `hote=${encodeURIComponent(testCookie)}; Path=/; Secure; SameSite=Lax`);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  },
};
