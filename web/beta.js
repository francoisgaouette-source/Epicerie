// beta.js — la version bêta du Commis (beta.lecommis.ai), réservée aux testeurs (décision de Francois, 9 décembre 2026).
// Le serveur du bêta (worker/beta.js) ajoute ce fichier à la page ; sur app.lecommis.ai, il n'est jamais chargé.
// - Seuls les testeurs bêta (code de testeur actif, créé dans la console de L'Établi) passent la porte.
//   Les autres voient « réservé aux testeurs », avec : me connecter (ou créer mon compte), puis entrer mon code. Pas de lien vers app.lecommis.ai, fermée jusqu'à la fin du bêta.
// - Une pastille « BÊTA » reste en haut : elle ouvre un menu pour recommencer le foyer d'essai et pour donner son avis.
// - Rien ne part pour vrai : textos, courriels, partages, WhatsApp et paiements sont simulés (filet ici), y compris la fenêtre « Envoyer » de L'Établi
//   et le portail Stripe des Réglages.
// - Tout est bidon : le bêta a sa propre base (« Le Commis bêta », config.js), où chaque testeur a son foyer d'essai
//   (« Foyer de <prénom> », avec Julie, deux lieux, des produits, des spéciaux et une liste), créé à sa première visite
//   par beta_accueillir() et remis à neuf par « Recommencer ».
// - « Comme une nouvelle personne » (décembre 2026) : l'app fait comme si le testeur n'avait pas de compte (le tour du garde-manger),
//   puis il crée un foyer vide, sans le monde d'essai. Le code de testeur reste exigé. Retenu sur l'appareil (beta.depart) :
//   "essai" (sans compte), puis "vide" (vrai compte, foyer vide à créer ou créé) ; "plein" : refaire la maison remplie.
(function () {
  "use strict";
  if (!/^beta\.|\.workers\.dev$|^localhost$/.test(location.hostname)) return;
  const VRAIE = "https://app.lecommis.ai/";
  const VERT = "#575E21";
  const POLICE = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
  const css = `#beta-porte{position:fixed;inset:0;z-index:2147483100;background:#F6F1E4;color:#22231a;overflow:auto;
font:16px/1.5 ${POLICE};padding:calc(32px + env(safe-area-inset-top)) 20px 32px}
#beta-porte .in{max-width:440px;margin:0 auto}#beta-porte h1{font:800 28px/1.15 Fraunces,Georgia,serif;color:${VERT};margin:8px 0 12px}
#beta-porte .etiq{display:inline-block;background:${VERT};color:#fff;font-weight:700;font-size:13px;letter-spacing:.08em;border-radius:99px;padding:3px 12px}
#beta-porte .carte{background:#fff;border-radius:14px;padding:16px 18px;margin:16px 0}
#beta-porte button,#beta-porte a.b{display:block;box-sizing:border-box;width:100%;min-height:50px;margin:10px 0 0;border:0;border-radius:12px;background:${VERT};color:#fff;
font:600 17px/50px ${POLICE};text-align:center;text-decoration:none;cursor:pointer}
#beta-porte a.b.sec{background:#fff;color:${VERT};border:1.5px solid ${VERT}}
#beta-porte input{box-sizing:border-box;width:100%;min-height:48px;border:1.5px solid #cfc6b5;border-radius:10px;padding:0 12px;font:600 18px ${POLICE};text-transform:uppercase;letter-spacing:.06em}
#beta-porte .err{color:#A3271F;margin:8px 0 0}#beta-porte p{margin:8px 0}
#beta-pastille{position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483000;background:#fff;color:${VERT};
border:2px solid ${VERT};border-radius:99px;padding:6px 16px;font:800 14px/1.2 ${POLICE};letter-spacing:.06em;
box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:pointer;white-space:nowrap}
#beta-menu{position:fixed;top:calc(52px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483001;width:min(320px,calc(100vw - 24px));background:#fff;color:#22231a;
border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:10px;font:15px/1.35 ${POLICE}}
#beta-menu button{display:block;width:100%;text-align:left;background:none;border:0;border-radius:10px;padding:9px 10px;cursor:pointer;font:inherit;color:inherit}
#beta-menu button:hover{background:#F6F1E4}#beta-menu b{display:block}#beta-menu small{color:#6b665e}
#beta-menu .n{margin:6px 8px 4px;font-size:12px;color:#6b665e}`;
  // Le vrai compte, pour la porte : pendant l'essai « nouvelle personne », l'app, elle, ne voit pas de compte (avant que app.js démarre)
  const DEPART = "beta.depart";
  const depart = () => { try { return localStorage.getItem(DEPART); } catch (e) { return null; } };
  const noterDepart = (v) => { try { v ? localStorage.setItem(DEPART, v) : localStorage.removeItem(DEPART); } catch (e) { /* rien */ } };
  const H = window.HoldingAI || null, vraiJeton = H && H.jeton.bind(H), vraieSession = H && H.session.bind(H), vraiTesteur = H && H.testeur.bind(H);
  const enEssai = !!H && depart() === "essai" && !H.estRetour();
  if (enEssai) {
    H.session = async () => null;
    H.jeton = async () => null;
    H.demarrer = async () => ({ session: null, erreur: null, redirection: false });
    H.connecter = async () => { // « Garder ma liste » : ici, une vraie personne créerait son compte
      const d = porte(`<div class="carte"><p><b>Bêta :</b> ici, une nouvelle personne créerait son compte avec son cellulaire. Vous en avez déjà un : on continue avec.</p></div><button type="button" id="beta-suite">Continuer</button>`);
      d.querySelector("#beta-suite").addEventListener("click", () => { noterDepart("vide"); location.reload(); });
    };
  }
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function porte(html) {
    let d = document.getElementById("beta-porte");
    if (!d) {
      d = document.createElement("div"); d.id = "beta-porte"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
      (document.body || document.documentElement).appendChild(d);
    }
    d.innerHTML = `<div class="in"><span class="etiq">BÊTA</span><h1>Le Commis, version bêta</h1>${html}</div>`;
    document.documentElement.style.overflow = "hidden";
    return d;
  }
  // La base d'essai « Le Commis bêta » (config.js) : chaque testeur y a son foyer d'essai, créé à sa première visite.
  // Renvoie true si la page se recharge (foyer tout juste créé ou effacé).
  async function monde(fonction, args) {
    try {
      const C = window.EPICERIE_CONFIG || {}, tok = await vraiJeton();
      if (!tok || !/ziexohcbdaisjosfqxwi/.test(C.supabaseUrl || "")) return false;
      const r = await fetchVrai(C.supabaseUrl + "/rest/v1/rpc/" + fonction, { method: "POST",
        headers: { "Content-Type": "application/json", apikey: C.supabaseAnonKey, Authorization: "Bearer " + tok }, body: JSON.stringify(args || {}) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && (d.nouveau || fonction === "beta_recommencer")) { location.reload(); return true; }
    } catch (e) { /* rien : l'app reste utilisable */ }
    return false;
  }
  // Le testeur a-t-il déjà un foyer d'essai ? (en cas de doute : oui, on ne change rien)
  async function aUnFoyer() {
    try {
      const C = window.EPICERIE_CONFIG || {}, tok = await vraiJeton();
      if (!tok || !/ziexohcbdaisjosfqxwi/.test(C.supabaseUrl || "")) return true;
      const r = await fetchVrai(C.supabaseUrl + "/rest/v1/membres?select=id&limit=1", { headers: { apikey: C.supabaseAnonKey, Authorization: "Bearer " + tok } });
      const d = await r.json();
      return !r.ok || !Array.isArray(d) || d.length > 0;
    } catch (e) { return true; }
  }
  // Recommencer : efface le foyer d'essai et ce que l'appareil a retenu. nouveau : comme une nouvelle personne, sinon la maison déjà remplie.
  async function recommencer(nouveau) {
    try { Object.keys(localStorage).filter((k) => /^(commis\.tour$|accueil\.|prep\.|demarrer\.|liste-active$|lieu-actif$)/.test(k)).forEach((k) => localStorage.removeItem(k)); sessionStorage.removeItem("lieu-demande"); } catch (e) { /* rien */ }
    const avant = depart(); noterDepart(nouveau ? "essai" : "plein");
    if (await monde("beta_recommencer")) return true;
    noterDepart(avant); return false;
  }
  function choisirDepart(prenom) {
    const d = porte(`<div class="carte"><p>Comment voulez-vous essayer Le Commis?</p></div>
<button type="button" data-d="neuf">Comme une nouvelle personne</button><p>Vous partez de zéro : le tour du garde-manger, puis votre propre foyer.</p>
<button type="button" data-d="plein">Avec une maison déjà remplie</button><p>Un foyer inventé, avec des produits, une liste et des spéciaux.</p>`);
    d.querySelector("[data-d=neuf]").addEventListener("click", () => { noterDepart("essai"); location.reload(); });
    d.querySelector("[data-d=plein]").addEventListener("click", async () => { noterDepart(null); if (!(await monde("beta_accueillir", { p_prenom: prenom }))) ouvrir(); });
  }
  function ouvrir() {
    const d = document.getElementById("beta-porte"); if (d) d.remove();
    document.documentElement.style.overflow = "";
    if (document.getElementById("beta-pastille")) return;
    const b = document.createElement("button");
    b.id = "beta-pastille"; b.type = "button"; b.setAttribute("aria-expanded", "false");
    b.textContent = "BÊTA ▾";
    b.title = "Version bêta : recommencer le foyer d'essai, ou donner votre avis.";
    const menu = document.createElement("div");
    menu.id = "beta-menu"; menu.hidden = true;
    menu.innerHTML = `<button type="button" data-recommencer><b>↺ Recommencer le foyer d'essai</b><small>Efface tout et remet le foyer fictif à neuf</small></button>
<button type="button" data-recommencer="neuf"><b>Essayer comme une nouvelle personne</b><small>Efface tout : le tour du garde-manger, puis un foyer vide</small></button>
<button type="button" data-avis><b>🎙️ Donner mon avis</b><small>Dites ce qui accroche, l'équipe le lit</small></button>
<p class="n">Bêta : tout est bidon. Le foyer, Julie, les produits et les spéciaux sont fictifs, et textos, courriels et partages sont simulés. Rien ne touche aux vrais foyers.</p>`;
    b.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; b.setAttribute("aria-expanded", String(!menu.hidden)); });
    document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) { menu.hidden = true; b.setAttribute("aria-expanded", "false"); } });
    menu.addEventListener("click", async (e) => {
      const a = e.target.closest("[data-avis]"), r = e.target.closest("[data-recommencer]");
      if (r && confirm("Effacer votre foyer d'essai et repartir à neuf ? (Seulement sur le bêta.)")) {
        const b2 = r.querySelector("b"), mot = b2.textContent; b2.textContent = "Un instant…";
        if (!(await recommencer(r.dataset.recommencer === "neuf"))) { b2.textContent = mot; alert("Ça n'a pas marché. Réessayez dans un moment."); }
        return;
      }
      if (a) {
        menu.hidden = true;
        if (window.HoldingAIPorte && HoldingAIPorte.avisVocal) HoldingAIPorte.avisVocal({ app: "le-commis", nomApp: "Le Commis (bêta)" });
        else alert("Pour donner votre avis : l'ampoule 💡 en haut de l'app.");
      }
    });
    document.body.appendChild(b); document.body.appendChild(menu);
  }

  // Filet de sécurité : rien ne part pour vrai depuis le bêta
  function pasVrai(texte) {
    const t = document.createElement("div"); t.textContent = texte; t.setAttribute("role", "status");
    t.style.cssText = `position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483002;background:#22231a;color:#fff;padding:10px 16px;border-radius:10px;font:15px/1.3 ${POLICE};max-width:calc(100vw - 32px)`;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
  }
  const fetchVrai = window.fetch.bind(window);
  try { Object.defineProperty(navigator, "share", { configurable: true, value: async () => { pasVrai("Bêta : partage simulé, rien n'est parti."); } }); } catch (e) { /* rien */ }
  document.addEventListener("click", (e) => {
    // WhatsApp aussi (13 décembre 2026) : le message serait prêt à partir de la vraie app WhatsApp
    const a = e.target.closest && e.target.closest('a[href^="sms:"], a[href^="mailto:"], a[href^="https://wa.me/"], a[href^="https://api.whatsapp.com/"], a[href^="whatsapp:"]');
    if (a) { e.preventDefault(); e.stopPropagation(); const h = a.getAttribute("href") || "";
      pasVrai(h.startsWith("sms:") ? "Bêta : texto simulé, rien n'est parti." : h.startsWith("mailto:") ? "Bêta : courriel simulé, rien n'est parti." : "Bêta : WhatsApp simulé, rien n'est parti."); }
  }, true);
  // Envoi par L'Établi (porte.js → compte.letabli.ai/functions/v1/envoyer) : la fenêtre « Envoyer » ou « Inviter quelqu'un »
  // pourrait envoyer un vrai texto ou courriel au nom du testeur. Dans le bêta, le service répond « pas prêt » : la fenêtre
  // retombe sur les liens sms:/mailto: et le partage, simulés plus haut. Un envoi demandé quand même est simulé (13 décembre 2026).
  window.fetch = function (entree, init) {
    const url = String((entree && entree.url) || entree || "");
    if (/\/functions\/v1\/envoyer(\?|$)/.test(url)) {
      let corps = {}; try { corps = JSON.parse((init && init.body) || "{}"); } catch (e) { /* rien */ }
      const etat = corps.action === "etat";
      if (!etat) pasVrai(corps.canal === "courriel" ? "Bêta : courriel simulé, rien n'est parti." : "Bêta : texto simulé, rien n'est parti.");
      return Promise.resolve(new Response(JSON.stringify(etat ? { texto: false, courriel: false } : { ok: true, simule: true }),
        { status: 200, headers: { "Content-Type": "application/json" } }));
    }
    // Paiement (13 décembre 2026) : le portail Stripe du compte commun (« Gérer », « Annuler » dans Réglages) agirait sur le vrai
    // forfait du testeur. Dans le bêta, on le simule; la lecture des factures reste permise (rien n'y change).
    if (/\/functions\/v1\/paiement(\?|$)/.test(url)) {
      let corps = {}; try { corps = JSON.parse((init && init.body) || "{}"); } catch (e) { /* rien */ }
      if (corps.action !== "factures") {
        pasVrai("Bêta : paiement simulé, rien n'a changé.");
        return Promise.resolve(new Response(JSON.stringify({ url: location.href.split("#")[0] + "#beta-paiement-simule" }),
          { status: 200, headers: { "Content-Type": "application/json" } }));
      }
    }
    return fetchVrai(entree, init);
  };
  // Liens d'achat (page d'achat du site, Stripe) : simulés aussi
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/achat.html"], a[href*="buy.stripe.com"], a[href*="checkout.stripe.com"], a[href*="billing.stripe.com"]');
    if (a) { e.preventDefault(); e.stopPropagation(); pasVrai("Bêta : paiement simulé, rien n'a changé."); }
  }, true);

  // Au retour de la page de connexion, l'adresse porte ?code=…&state=… : l'app échange le code contre les jetons un peu plus tard
  const revient = /[?&]state=/.test(location.search) && /[?&](code|error)=/.test(location.search);

  function demanderConnexion() {
    const d = porte(`<div class="carte"><p>Cette version sert à essayer les nouveautés avant tout le monde. Elle est réservée aux testeurs invités par l'équipe.</p>
<p>Vous avez reçu un code de testeur ? Touchez « Continuer » : créez votre compte avec votre cellulaire (ou connectez-vous), puis entrez votre code.</p></div><button type="button" id="beta-connexion">Continuer</button>`);
    d.querySelector("#beta-connexion").addEventListener("click", () => { HoldingAI.connecter().catch(() => { porte(`<div class="carte"><p>Le compte ne répond pas. Réessayez dans un moment.</p></div>`); }); });
  }
  function demanderCode(erreur) {
    const d = porte(`<div class="carte"><p>Cette version est réservée aux testeurs. Si l'équipe vous a donné un code de testeur, entrez-le ici (une seule fois).</p>
<input id="beta-code" type="text" autocapitalize="characters" autocomplete="off" placeholder="ex. BETA-7K2Q" aria-label="Code de testeur">
${erreur ? `<p class="err">${esc(erreur)}</p>` : ""}<button type="button" id="beta-activer">Activer mon code</button></div>`);
    const champ = d.querySelector("#beta-code");
    const activer = async () => {
      try { const t = await HoldingAI.activerTesteur(champ.value); if (t && t.testeur) { location.reload(); } else demanderCode("Ce code n'est pas actif."); }
      catch (e) { demanderCode(e && e.message ? e.message : "Code refusé."); }
    };
    d.querySelector("#beta-activer").addEventListener("click", activer);
    champ.addEventListener("keydown", (e) => { if (e.key === "Enter") activer(); });
  }

  async function verifier() {
    porte(`<div class="carte"><p>Un instant…</p></div>`);
    // holdingai.js se charge avant ce fichier ; on attend la fin d'un retour de connexion éventuel
    for (let i = 0; i < 50 && !window.HoldingAI; i++) await new Promise((r) => setTimeout(r, 100));
    if (!window.HoldingAI) { porte(`<div class="carte"><p>Le compte ne répond pas. Réessayez dans un moment.</p></div>`); return; }
    let session = null;
    for (let i = 0; i < (revient ? 60 : 1); i++) {
      try { session = await vraieSession(); } catch (e) { /* rien */ }
      if (session) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!session) { if (enEssai) { noterDepart(null); location.reload(); return; } return demanderConnexion(); }
    // testeur() demande le jeton de HoldingAI à l'intérieur de son fichier : il marche aussi pendant l'essai « nouvelle personne »
    const t = await vraiTesteur();
    if (!t || !t.testeur) return demanderCode();
    if (depart() === "plein") { noterDepart(null); if (!(await monde("beta_accueillir", { p_prenom: session.nom || "" }))) ouvrir(); return; }
    if (depart() || await aUnFoyer()) return ouvrir();
    choisirDepart(session.nom || "");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", verifier); else verifier();
})();
