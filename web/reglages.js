// Réglages communs de L’Établi — fichier IDENTIQUE dans chaque app (comme holdingai.js).
// Référence : holdingai-compte/web/reglages.js; règle : compétence etabli-reglages (6 décembre 2026).
// Ne pas modifier dans une seule app : un changement se reporte partout.
//
// Les six blocs, dans l’ordre et avec les mêmes mots : Mon profil, Mon forfait, Facturation,
// Annuler mon abonnement (seulement si payant), Confidentialité, Déconnecter. Puis « Ajouter à l’écran d’accueil »
// (facultatif, jamais obligatoire : Francois, 9 décembre 2026; étapes dans installer.js), puis « Réglage de <l’app> ».
// Titres et boutons toujours au singulier (Francois, 16 décembre 2026; charte U13).
// Rien n’est gardé ici : tout vient du compte commun (holdingai.js, forfait_actif, fonction paiement)
// et de la base de l’app (mes_donnees, mon_utilisation).
//
//   Reglages.monter(element, {
//     app: "fanion",                      // slug de la table apps du compte
//     nom: "Le Fanion", feminin: false,   // « Le Fanion est gratuit. » / « La Voûte est gratuite. »
//     tu: true,                           // voix du guide de l’app (tu ou vous)
//     base: { url, cle, jeton },          // base Supabase de l’app (clé publique) : mes_donnees, mon_utilisation;
//                                         // jeton : facultatif, si l’app a sa propre session (sinon le jeton du compte)
//     surDeconnexion: () => {},           // après HoldingAI.deconnexion() (défaut : retour à l’accueil de l’app)
//     propres: (el) => {} ou "<html>",    // les réglages propres à l’app, sous « Réglage de <l’app> » (facultatif;
//                                         // une app qui garde ses réglages dans sa page met plutôt son propre titre après)
//     notifications: true,                // seulement si l’app envoie des notifications (sur iPhone : écran d’accueil requis)
//     effacer: async ({ apres }) => {},   // seulement si l’app a déjà une fonction serveur d’effacement testée et approuvée.
//                                         // apres absent ou null : effacer tout de suite (« Effacer », ou « Annuler » au gratuit);
//                                         // apres = date ISO : effacer à cette date, fin de la période payée (« Annuler » au payant),
//     effacerApres: true,                 // seulement si o.effacer sait planifier l'effacement à une date (sinon, au payant,
//                                         // « Annuler » arrête l'abonnement et dit que les données restent);
//                                         // sinon, l’effacement se demande par courriel (texte affiché d’emblée)
//   });
//   Reglages.oublier()                    // vide la mémoire (forfait, factures) : à appeler après un paiement
(function () {
  "use strict";
  const COMPTE = "https://wwakxuzuhmdmweluafiz.supabase.co";
  const CLE_COMPTE = "sb_publishable_OyU2dc38EwE-kS8qdbkqpg_w2g-rTYd";
  const PAGE_COMPTE = "https://compte.letabli.ai/compte";
  const COURRIEL = "bonjour@letabli.ai";
  const MEMOIRE_MS = 5 * 60 * 1000;
  const ACTIFS = ["active", "trialing", "past_due"];
  let memoire = {};

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dateFr = (d) => { if (!d) return ""; const x = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? d + "T12:00:00" : (typeof d === "number" && d < 1e12 ? d * 1000 : d));
    return isNaN(x) ? "" : x.toLocaleDateString("fr-CA", { day: "numeric", month: "short", year: "numeric" }); };
  const argent = (cents, devise) => (Number(cents || 0) / 100).toLocaleString("fr-CA", { style: "currency", currency: String(devise || "cad").toUpperCase() });
  const nb = (n) => Number(n).toLocaleString("fr-CA");
  const maj = (s) => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
  const tel = (p) => { const d = String(p || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(p || ""); };
  const PERIODES = { mois: "par mois", an: "par année", annee: "par année", year: "par année", month: "par mois" };

  // ---------- Appels ----------
  async function jeton() { return window.HoldingAI ? HoldingAI.jeton() : null; }
  async function rpc(url, cle, fonction, corps, jetonApp) {
    const t = jetonApp ? await jetonApp() : await jeton(); if (!t) throw Object.assign(new Error("non_connecte"), { code: 401 });
    const r = await fetch(`${url}/rest/v1/rpc/${fonction}`, { method: "POST",
      headers: { "Content-Type": "application/json", apikey: cle, Authorization: "Bearer " + t }, body: JSON.stringify(corps || {}) });
    if (r.status === 404) return undefined;                 // fonction pas encore offerte par cette base
    if (!r.ok) throw Object.assign(new Error("indisponible"), { code: r.status });
    return r.json();
  }
  async function paiement(corps) {
    const t = await jeton(); if (!t) throw new Error("non_connecte");
    const r = await fetch(`${COMPTE}/functions/v1/paiement`, { method: "POST",
      headers: { "Content-Type": "application/json", apikey: CLE_COMPTE, Authorization: "Bearer " + t }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) throw new Error("indisponible");
    return d;
  }
  function memo(cle, f) {
    const m = memoire[cle];
    if (m && Date.now() - m.t < MEMOIRE_MS) return m.p;
    const p = f().catch((e) => { delete memoire[cle]; throw e; });
    memoire[cle] = { t: Date.now(), p };
    return p;
  }

  // ---------- Style (une fois; l’app peut régler --rg-accent, --rg-fond, --rg-bord) ----------
  function style() {
    if (document.getElementById("rg-style")) return;
    const s = document.createElement("style"); s.id = "rg-style";
    s.textContent = `
.rg{display:flex;flex-direction:column;gap:14px;max-width:720px;margin:0 auto;width:100%;box-sizing:border-box}
.rg *{box-sizing:border-box}
.rg [hidden]{display:none!important}
.rg-bloc{background:var(--rg-fond,transparent);border:1px solid var(--rg-bord,rgba(127,127,127,.28));border-radius:var(--rg-rayon,14px);padding:16px 18px}
.rg-bloc h2,.rg-propres>h2{font-size:1.05rem;margin:0 0 8px;font-weight:700;line-height:1.3}
.rg-propres>h2{margin-top:10px}
.rg p{margin:0 0 8px;line-height:1.45}
.rg p:last-child{margin-bottom:0}
.rg .rg-doux{opacity:.72;font-size:.92em}
.rg .rg-chiffre{font-family:"DM Mono",ui-monospace,SFMono-Regular,Menlo,monospace;font-variant-numeric:tabular-nums}
.rg-ligne{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap}
.rg-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.rg-btn{appearance:none;font:inherit;font-size:.95rem;min-height:44px;padding:10px 16px;border-radius:999px;border:1px solid var(--rg-accent,currentColor);background:transparent;color:var(--rg-accent,inherit);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;text-align:center;line-height:1.2}
.rg-btn.rg-plein{background:var(--rg-accent,currentColor);color:var(--rg-sur-accent,#fff);border-color:var(--rg-accent,currentColor)}
.rg-btn:disabled{opacity:.55;cursor:default}
.rg-btn:focus-visible{outline:3px solid var(--rg-accent,currentColor);outline-offset:2px}
.rg-lien{color:var(--rg-accent,inherit);text-decoration:underline;text-underline-offset:2px;background:none;border:0;padding:0;font:inherit;cursor:pointer}
.rg ol{margin:8px 0;padding-left:22px}.rg ol li{margin:6px 0;line-height:1.45}
.rg-factures{list-style:none;margin:8px 0 0;padding:0}
.rg-factures li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--rg-bord,rgba(127,127,127,.2))}
.rg-factures a{margin-left:12px;color:var(--rg-accent,inherit)}
.rg-jauge{height:8px;border-radius:99px;background:rgba(127,127,127,.2);overflow:hidden;margin:4px 0 6px}
.rg-jauge span{display:block;height:100%;background:var(--rg-accent,currentColor)}
.rg-confirmer{margin-top:10px;padding:12px;border-radius:10px;background:rgba(127,127,127,.1)}
.rg-avis{font-size:.92em}.rg-avis:empty{display:none}
@media (max-width:520px){.rg-actions .rg-btn{flex:1 1 100%}.rg-bloc{padding:14px}}
`;
    document.head.appendChild(s);
  }

  // ---------- Textes selon la voix ----------
  function mots(o) {
    const tu = o.tu !== false;
    const de = /^(le|la|les)\s/i.test(o.nom) ? o.nom.replace(/^Le\s/i, "du ").replace(/^La\s/i, "de La ").replace(/^Les\s/i, "des ") : "de " + o.nom;
    return {
      tu, de,
      ton: tu ? "ton" : "votre", tes: tu ? "tes" : "vos", tvous: tu ? "te" : "vous",
      // Phrases d'explication sous les titres (Francois, 7 décembre 2026)
      expliqueFactures: `${tu ? "Tes" : "Vos"} reçus et ${tu ? "ton" : "votre"} prochain paiement pour ${o.nom}. Le paiement passe par Stripe : ${o.nom} ne voit jamais ${tu ? "ta" : "votre"} carte.`,
      expliqueFacturesGratuit: `Ici, ${tu ? "tu verras tes" : "vous verrez vos"} reçus et ${tu ? "ton" : "votre"} prochain paiement si ${tu ? "tu prends" : "vous prenez"} un forfait payant.`,
      gratuit: `${o.nom} est ${o.feminin ? "gratuite" : "gratuit"}.`,
    };
  }

  // ---------- Rendu ----------
  async function monter(el, o) {
    if (!el) return;
    o = Object.assign({ tu: true, feminin: /^La\s/i.test((o && o.nom) || "") }, o || {});
    style();
    if (/[?&]paiement=/.test(location.search)) memoire = {};   // retour de Stripe : relire le forfait et les factures
    const m = mots(o);
    const lienCompte = `${PAGE_COMPTE}?app=${encodeURIComponent(o.app)}`;
    let etatForfait = { paye: false, fin: "" };
    el.classList.add("rg");
    el.innerHTML = `
      <section class="rg-bloc" data-rg="profil"><h2>Mon profil</h2><p class="rg-doux">Un instant…</p></section>
      <section class="rg-bloc" data-rg="forfait"><h2>Mon forfait</h2><p class="rg-doux">Un instant…</p></section>
      <section class="rg-bloc" data-rg="factures"><h2>Facturation</h2><p class="rg-doux">Un instant…</p></section>
      <section class="rg-bloc" data-rg="annuler" hidden><h2>Annuler mon abonnement</h2></section>
      <section class="rg-bloc" data-rg="donnees"><h2>Confidentialité</h2>
        <p class="rg-doux">Ce que ${m.tu ? "tu crées" : "vous créez"} dans ${esc(o.nom)} ${m.tu ? "t’appartient" : "vous appartient"}.</p>
        <p>${m.tu ? "Télécharge" : "Téléchargez"} tout ce que ${esc(o.nom)} garde à ${m.tu ? "ton" : "votre"} nom, dans un fichier lisible.</p>
        <div class="rg-actions">
          <button type="button" class="rg-btn" data-rg-action="telecharger">Télécharger</button>
          <button type="button" class="rg-btn" data-rg-action="quitter">Quitter</button>
        </div>
        <div data-rg-zone="quitter"></div>
        ${typeof o.effacer === "function"
          ? `<div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="effacer">Effacer</button></div><div data-rg-zone="effacer"></div>`
          : `<p class="rg-doux" style="margin-top:10px">Pour effacer ${m.tes} données ${esc(m.de)}, ${m.tu ? "écris" : "écrivez"} à
          <a class="rg-lien" href="mailto:${COURRIEL}?subject=${encodeURIComponent("Effacer mes données " + m.de)}">${COURRIEL}</a>.</p>`}
        <p class="rg-avis" role="status" data-rg-avis="donnees"></p>
      </section>
      <section class="rg-bloc" data-rg="deconnexion"><h2>Déconnecter</h2>
        <p class="rg-doux">${m.tu ? "Tes" : "Vos"} données restent dans ${m.ton} compte.</p>
        <div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="deconnexion">Déconnecter</button></div>
      </section>
      <section class="rg-bloc" data-rg="installer" hidden></section>
      ${o.propres ? `<section class="rg-propres"><h2>Réglage ${esc(m.de)}</h2><div data-rg-propres></div></section>` : ""}`;
    const $ = (s) => el.querySelector(s);
    const bloc = (n) => el.querySelector(`[data-rg="${n}"]`);
    const avis = (n, t) => { const a = el.querySelector(`[data-rg-avis="${n}"]`); if (a) a.textContent = t || ""; };

    if (window.Installer && Installer.rubrique) Installer.rubrique(bloc("installer"), { nom: o.nom, tu: m.tu, notifications: o.notifications === true });

    if (o.propres) {
      const z = $("[data-rg-propres]");
      if (typeof o.propres === "function") o.propres(z); else z.innerHTML = o.propres;
    }

    // Boutons
    el.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-rg-action]"); if (!b || !el.contains(b)) return;
      const a = b.dataset.rgAction;
      if (a === "portail") return ouvrirPortail(b);
      if (a === "telecharger") return telecharger(b);
      if (a === "quitter") return confirmer($('[data-rg-zone="quitter"]'),
        `${m.tu ? "Tu iras" : "Vous irez"} dans ${m.ton} compte pour retirer l’accès ${esc(m.de)}. ${esc(o.nom)} ne recevra plus rien de ${m.ton} compte; ${m.tes} données ${esc(m.de)} restent là tant que ${m.tu ? "tu ne demandes" : "vous ne demandez"} pas de les effacer.`,
        "Continuer", () => { location.href = lienCompte; });
      if (a === "effacer") return confirmer($('[data-rg-zone="effacer"]'),
        `Tout ce que ${esc(o.nom)} garde à ${m.ton} nom disparaît, sans retour possible. ${maj(m.ton)} compte reste, pour ${m.tes} autres apps.`,
        "Effacer", async () => { try { await o.effacer(); } catch (err) { avis("donnees", `L’effacement n’a pas fonctionné. ${m.tu ? "Réessaie" : "Réessayez"} dans un instant.`); } });
      if (a === "changer") {
        const z = $('[data-rg-zone="changer"]'); if (!z) return;
        const forfaits = etatForfait.paye || typeof o.forfaits === "function";
        // « Annuler » efface vraiment les données (Francois, 18 déc. 2026 : « Oui, efface-les ») : offert seulement si l'app
        // fournit o.effacer (sa fonction serveur testée), ou au payant (l'abonnement s'arrête chez Stripe dans tous les cas).
        const annuler = etatForfait.paye || typeof o.effacer === "function";
        if (!forfaits && !annuler) { z.innerHTML = `<p class="rg-doux">${m.tu ? "Tu es" : "Vous êtes"} au forfait gratuit.</p>`; return; }
        z.innerHTML = `<div class="rg-confirmer"><div class="rg-actions">${forfaits ? `<button type="button" class="rg-btn" data-rg-action="forfaits">Forfaits</button>` : ""}${annuler ? `<button type="button" class="rg-btn" data-rg-action="annuler">Annuler</button>` : ""}</div><div data-rg-zone="annuler"></div></div>`;
        return;
      }
      if (a === "forfaits") return etatForfait.paye ? ouvrirPortail(b) : o.forfaits();
      if (a === "annuler") {
        // Au payant, l'effacement à la fin de la période n'est promis que si l'app sait le planifier (effacerApres: true)
        const efface = typeof o.effacer === "function" && (!etatForfait.paye || o.effacerApres === true);
        const perte = efface
          ? `${m.tu ? "Toutes tes" : "Toutes vos"} données ${esc(m.de)} seront perdues, sans retour possible. ${m.tu ? "Télécharge" : "Téléchargez"} une copie avant, dans Confidentialité.`
          : `${maj(m.tes)} données ${esc(m.de)} restent; pour les effacer, ${m.tu ? "écris" : "écrivez"} à ${COURRIEL}.`;
        return confirmer($('[data-rg-zone="annuler"]'),
          etatForfait.paye
            ? `${maj(m.ton)} forfait reste actif jusqu’au ${esc(etatForfait.fin || "dernier jour payé")}. Ensuite, ${perte.charAt(0).toLowerCase() + perte.slice(1)} ${m.tu ? "Tu confirmeras" : "Vous confirmerez"} sur la page sécurisée de Stripe.`
            : perte,
          "Annuler", async () => {
            // o.effacer({ apres }) : apres = null → effacer maintenant; apres = date ISO → l'app efface à cette date (fin de la période payée)
            if (efface) {
              try { await o.effacer({ apres: etatForfait.paye ? (etatForfait.finIso || null) : null }); }
              catch (err) { avis("donnees", `L’effacement n’a pas fonctionné. ${m.tu ? "Réessaie" : "Réessayez"} dans un instant.`); return; }
            }
            if (etatForfait.paye) return ouvrirPortail(b);
            memoire = {}; location.href = lienCompte;   // au compte : retirer l'accès de l'app
          });
      }
      if (a === "deconnexion") {
        try { HoldingAI.deconnexion(); } catch (err) { /* rien */ }
        memoire = {};
        if (typeof o.surDeconnexion === "function") o.surDeconnexion(); else location.href = location.origin + "/";
      }
    });

    function confirmer(zone, texte, oui, faire) {
      if (!zone) return;
      zone.innerHTML = `<div class="rg-confirmer" role="alertdialog" aria-live="polite"><p>${texte}</p>
        <div class="rg-actions"><button type="button" class="rg-btn rg-plein" data-c="oui">${esc(oui)}</button><button type="button" class="rg-btn" data-c="non">Garder</button></div></div>`;
      zone.querySelector('[data-c="oui"]').onclick = (e) => { e.stopPropagation(); faire(); };
      zone.querySelector('[data-c="non"]').onclick = (e) => { e.stopPropagation(); zone.innerHTML = ""; };
      zone.querySelector('[data-c="oui"]').focus();
    }
    async function ouvrirPortail(b) {
      b.disabled = true;
      try { const d = await paiement({ action: "gerer", retour: location.href }); if (d.url) { memoire = {}; location.href = d.url; return; } throw new Error(); }
      catch (err) { avis("factures", `La page de paiement ne répond pas. ${m.tu ? "Réessaie" : "Réessayez"} dans un instant, ou ouvre${m.tu ? "" : "z"} ${m.ton} compte.`); }
      b.disabled = false;
    }
    async function telecharger(b) {
      b.disabled = true; avis("donnees", "Un instant…");
      try {
        const d = o.base && o.base.url ? await rpc(o.base.url, o.base.cle, "mes_donnees", { p_app: o.app }, o.base.jeton) : undefined;
        if (d === undefined) { avis("donnees", `${o.nom} n’offre pas encore le téléchargement ici. ${m.tu ? "Écris" : "Écrivez"} à ${COURRIEL} : on ${m.tvous} l’envoie.`); }
        else {
          const blob = new Blob([JSON.stringify({ app: o.nom, exporte_le: new Date().toISOString(), donnees: d }, null, 2)], { type: "application/json" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
          a.download = `mes-donnees-${o.app}-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          avis("donnees", "C’est téléchargé.");
        }
      } catch (err) { avis("donnees", err.code === 401 ? `${m.tu ? "Reconnecte-toi" : "Reconnectez-vous"}, puis ${m.tu ? "réessaie" : "réessayez"}.` : `Le téléchargement n’a pas fonctionné. ${m.tu ? "Réessaie" : "Réessayez"} dans un instant.`); }
      b.disabled = false;
    }

    // 1. Mon profil
    const session = window.HoldingAI ? await HoldingAI.session().catch(() => null) : null;
    if (!el.isConnected) return;
    bloc("profil").innerHTML = `<h2>Mon profil</h2>
      ${session ? `<div class="rg-ligne"><span>Prénom et nom</span><b>${esc(session.nom || "—")}</b></div>
      <div class="rg-ligne"><span>Cellulaire</span><b class="rg-chiffre">${esc(tel(session.phone) || "—")}</b></div>`
      : `<p>${m.tu ? "Tu n’es" : "Vous n’êtes"} pas connecté sur cet appareil.</p>`}
      <div class="rg-actions"><a class="rg-btn" href="${esc(lienCompte)}">Modifier</a></div>`;

    // 2. Mon forfait (+ utilisation), 3. Factures, 4. Annuler
    let f = { forfait: "gratuit" };
    try { if (session) f = (await memo("forfait:" + o.app, () => rpc(COMPTE, CLE_COMPTE, "forfait_actif", { p_app: o.app }))) || f; } catch (err) { f = { forfait: "gratuit", erreur: true }; }
    let u = [];
    try { if (session && o.base && o.base.url) { const r = await memo("util:" + o.app, () => rpc(o.base.url, o.base.cle, "mon_utilisation", { p_app: o.app }, o.base.jeton)); u = (Array.isArray(r) ? r : r ? [r] : []).filter((x) => x && typeof x.utilise === "number"); } } catch (err) { u = []; }
    if (!el.isConnected) return;
    const paye = f.forfait && f.forfait !== "gratuit" && ACTIFS.includes(f.statut);
    const fin = dateFr(f.fin_periode);
    const utilisation = u.map((x) => {
      const pc = x.plafond ? Math.min(100, Math.round((x.utilise / x.plafond) * 100)) : 0;
      return `<p><span class="rg-chiffre">${nb(x.utilise)}</span>${x.plafond ? ` sur <span class="rg-chiffre">${nb(x.plafond)}</span>` : ""} ${esc(x.unite || "")} ${esc(x.libelle || "ce mois-ci")}</p>
        ${x.plafond ? `<div class="rg-jauge" role="progressbar" aria-valuemin="0" aria-valuemax="${x.plafond}" aria-valuenow="${x.utilise}"><span style="width:${pc}%"></span></div>` : ""}
        ${x.renouvelle_le ? `<p class="rg-doux">Repart à zéro le <span class="rg-chiffre">${esc(dateFr(x.renouvelle_le))}</span>.</p>` : ""}`;
    }).join("");
    bloc("forfait").innerHTML = `<h2>Mon forfait</h2>
      ${paye ? `<div class="rg-ligne"><b>${esc(maj(f.forfait))}</b><span>${esc(PERIODES[f.periode] || "")}</span></div>
        <p class="rg-doux">${f.annule_fin_periode ? (fin ? `Votre forfait reste actif jusqu’au <span class="rg-chiffre">${esc(fin)}</span>.` : "Votre forfait se termine bientôt.")
          : f.statut === "trialing" ? (fin ? `Essai gratuit jusqu’au <span class="rg-chiffre">${esc(fin)}</span>.` : "Essai gratuit.")
          : f.statut === "past_due" ? `Le dernier paiement n’a pas passé. ${m.tu ? "Vérifie ta" : "Vérifiez votre"} carte dans « Moyen de paiement ».`
          : fin ? `Renouvelé le <span class="rg-chiffre">${esc(fin)}</span>.` : ""}</p>`
        : `<p><b>Gratuit</b></p>`}
      ${utilisation}
      ${f.erreur ? `<p class="rg-doux">Le compte ne répond pas pour l’instant : le forfait affiché peut être incomplet.</p>` : ""}
      ${paye && f.annule_fin_periode
        ? `<div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="portail">Reprendre</button></div>`
        : `<div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="changer">Changer</button></div><div data-rg-zone="changer"></div>`}`;
    // « Changer » (Francois, 17 déc. 2026) : on y change de forfait ou on annule. Annuler dit clairement que les données sont perdues.
    etatForfait = { paye, fin, finIso: f.fin_periode || null };

    if (!paye) {
      bloc("factures").innerHTML = `<h2>Facturation</h2><p class="rg-doux">${esc(m.expliqueFacturesGratuit)}</p><p>Aucun paiement : ${esc(m.gratuit)}</p><p class="rg-avis" role="status" data-rg-avis="factures"></p>`;
      return;
    }
    // L'annulation est maintenant dans « Changer » (bloc Mon forfait) ; l'ancien bloc « Annuler mon abonnement » reste caché.
    const an = bloc("annuler"); an.hidden = true;
    if (false) {
    an.innerHTML = f.annule_fin_periode
      ? `<h2>Annuler mon abonnement</h2><p>Votre forfait reste actif jusqu’au <span class="rg-chiffre">${esc(fin)}</span>.</p>
         <div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="portail">Reprendre</button></div>`
      : `<h2>Annuler mon abonnement</h2><p class="rg-doux">${m.tu ? "Tu gardes" : "Vous gardez"} ${m.ton} forfait jusqu’à la fin de la période payée${fin ? `, le <span class="rg-chiffre">${esc(fin)}</span>` : ""}.</p>
         <div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="annuler" data-rg-texte="${esc(`${m.tu ? "Tu iras" : "Vous irez"} sur la page sécurisée de Stripe pour confirmer. ${maj(m.ton)} forfait reste actif jusqu’au ${fin || "dernier jour payé"}; ensuite, ${o.nom} revient au forfait gratuit. Rien n’est effacé.`)}">Annuler</button></div>
         <div data-rg-zone="annuler"></div>`;
    }
    // Factures : lues chez Stripe (fonction paiement, action factures), seulement les lignes de cette app.
    let F = null;
    try { F = await memo("factures", () => paiement({ action: "factures" })); } catch (err) { F = null; }
    if (!el.isConnected) return;
    const deLApp = (l) => (l || []).filter((x) => String(x.app || "").toLowerCase() === String(o.app).toLowerCase());
    const factures = F ? deLApp(F.factures) : [], prochain = F ? deLApp(F.prochains)[0] : null;
    bloc("factures").innerHTML = `<h2>Facturation</h2><p class="rg-doux">${esc(m.expliqueFactures)}</p>
      ${prochain ? `<p>Prochain paiement : <span class="rg-chiffre">${esc(dateFr(prochain.date))}</span>, <b class="rg-chiffre">${esc(argent(prochain.total, prochain.devise))}</b>.</p>`
        : F ? `<p class="rg-doux">Aucun paiement à venir.</p>` : `<p class="rg-doux">${fin && !f.annule_fin_periode ? `Prochain paiement : <span class="rg-chiffre">${esc(fin)}</span>.` : "Les reçus ne se chargent pas pour l’instant."}</p>`}
      ${factures.length ? `<ul class="rg-factures">${factures.map((x) => `<li><span><span class="rg-chiffre">${esc(dateFr(x.date))}</span> · <span class="rg-chiffre">${esc(argent(x.total, x.devise))}</span></span>
        <span>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">Reçu</a>` : ""}${x.pdf ? `<a href="${esc(x.pdf)}" target="_blank" rel="noopener">PDF</a>` : ""}</span></li>`).join("")}</ul>` : ""}
      <div class="rg-actions"><button type="button" class="rg-btn" data-rg-action="portail">Gérer</button></div>
      <p class="rg-avis" role="status" data-rg-avis="factures"></p>`;
  }

  window.Reglages = { monter, oublier() { memoire = {}; } };
})();
