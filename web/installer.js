// installer.js — « Ajouter à l'écran d'accueil », commun à toutes les apps de L'Établi.
// Règle de Francois (9 décembre 2026) : aucune app n'oblige à s'installer. Elle marche au complet dans le navigateur,
// connexion comprise ; les Réglages montrent comment l'ajouter à l'écran d'accueil (reglages.js appelle Installer.rubrique).
// Règle de Francois (17 décembre 2026) : l'app s'installe seulement sur téléphone et tablette, jamais sur un ordinateur.
// Sur ordinateur, on retire le manifeste (le navigateur n'offre plus « Installer ») et la rubrique dit d'utiliser le téléphone.
// Garder ce fichier IDENTIQUE dans toutes les apps.
//
//   Installer.rubrique(element, { nom, tu, notifications }) → les étapes pour cet appareil (iPhone, Android, les deux sur ordinateur).
//     notifications : true si l'app envoie des notifications (sur iPhone, elles demandent l'écran d'accueil).
//   Installer.demander() et Installer.verifier() : anciens passages obligés ; ils laissent toujours continuer.
(function () {
  "use strict";
  const ua = navigator.userAgent || "";
  const estIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const estAndroid = /Android/i.test(ua);
  const estMobile = estIOS || estAndroid || /Mobi|Tablet|Silk|Kindle/i.test(ua);
  const estOrdi = !estMobile;
  if (estOrdi) document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove());
  // Navigateurs intégrés (Facebook, Instagram, Messenger, TikTok, LinkedIn…) : ils ne peuvent pas installer d'app
  const estIntegre = /FBAN|FBAV|Instagram|Messenger|Line\/|TikTok|LinkedInApp|Snapchat|Pinterest/i.test(ua);
  const estSafariIOS = estIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const installee = () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || window.navigator.standalone === true;

  let invite = null; // Android : la fenêtre d'installation que Chrome garde pour nous
  const boutons = () => document.querySelectorAll("[data-inst-bouton]");
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); if (estOrdi) return; invite = e; boutons().forEach((b) => { b.hidden = false; }); });
  window.addEventListener("appinstalled", () => { invite = null; boutons().forEach((b) => { b.hidden = true; });
    document.querySelectorAll("[data-inst-message]").forEach((m) => { m.hidden = false; }); });

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const partageIOS = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="vertical-align:-4px"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function etapes(o) {
    const T = o.tu, z = T ? "" : "z", nom = esc(o.nom);
    const iphone = `<ol><li>Ouvre${z} cette page dans <b>Safari</b>.</li><li>Touche${z} le bouton <b>Partager</b> ${partageIOS}.</li><li>Choisi${T ? "s" : "ssez"} <b>« Sur l’écran d’accueil »</b> ; s’il n’est pas visible, fai${T ? "s" : "tes"} glisser la liste vers le haut.</li><li>Touche${z} <b>Ajouter</b>.</li></ol>
<p class="rg-doux">La première fois, l’icône peut ${T ? "te" : "vous"} demander de ${T ? "te" : "vous"} reconnecter.</p>
${o.notifications ? `<p class="rg-doux">Sur iPhone et iPad, les notifications ${/^La\s/i.test(o.nom) ? "de " + nom : esc("de " + o.nom).replace(/^de Le /, "du ")} marchent seulement une fois l’app sur l’écran d’accueil.</p>` : ""}`;
    const android = `<button type="button" class="rg-btn" data-inst-bouton hidden>Installer ${nom}</button><ol><li>Dans <b>Chrome</b>, touche${z} le menu <b>⋮</b>, en haut à droite.</li><li>Choisi${T ? "s" : "ssez"} <b>« Installer l’application »</b> ou <b>« Ajouter à l’écran d’accueil »</b>.</li></ol>`;
    if (estIntegre) return `<p>${T ? "Tu as ouvert" : "Vous avez ouvert"} le lien dans une autre app. Pour l’ajouter, touche${z} les trois points <b>⋯</b>, puis <b>« Ouvrir dans le navigateur »</b>.</p>`;
    if (estIOS) return estSafariIOS ? iphone.replace(/<li>Ouvre.*?<\/li>/, "") : iphone;
    if (estAndroid) return android;
    return `<p>Sur un ordinateur, ${nom} s’utilise dans le navigateur. Pour l’avoir sur ${T ? "ton" : "votre"} écran d’accueil, ouvre${z} ce lien sur ${T ? "ton" : "votre"} téléphone ou ${T ? "ta" : "votre"} tablette.</p>`;
  }

  window.Installer = {
    estMobile, estOrdi, installee,
    demander() { return true; },
    verifier() { return true; },
    rubrique(el, o) {
      if (!el) return;
      o = Object.assign({ tu: true, nom: "l’app" }, o || {});
      if (installee()) { el.hidden = true; return; }
      el.innerHTML = estOrdi ? `<h2>Ajouter à l’écran d’accueil</h2>${etapes(o)}` : `<h2>Ajouter à l’écran d’accueil</h2>
<p class="rg-doux">C’est facultatif : ${esc(o.nom)} marche aussi dans le navigateur. Sur l’écran d’accueil, ${o.tu ? "tu l’ouvres" : "vous l’ouvrez"} d’un seul toucher.</p>
${etapes(o)}<p role="status" data-inst-message hidden>C’est installé. ${o.tu ? "Tu trouveras" : "Vous trouverez"} l’icône sur ${o.tu ? "ton" : "votre"} écran d’accueil.</p>`;
      const b = el.querySelector("[data-inst-bouton]");
      if (b) {
        b.hidden = !invite;
        b.addEventListener("click", async () => { if (!invite) return; const i = invite; invite = null; b.hidden = true; i.prompt(); try { await i.userChoice; } catch (e) { /* rien */ } });
      }
      el.hidden = false;
    },
  };
})();
