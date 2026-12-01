// installer.js — l'écran « Mets l'app sur ton écran d'accueil », commun à toutes les apps de L'Établi.
// Règles de Francois : sur téléphone et tablette, l'app s'utilise depuis son icône sur l'écran d'accueil (28 novembre 2026),
// mais le premier essai se fait dans le navigateur, sans compte ni installation (« résultat d'abord », 29 novembre 2026). Sur ordinateur, elle s'ouvre normalement dans le navigateur. Les liens reçus par des
// invités (une tâche, une fiche, un lien privé) restent utilisables sans installer : l'app le dit avec `exception`.
// Garder ce fichier IDENTIQUE dans toutes les apps ; chaque app ne change que les réglages passés à Installer.verifier().
//
//   Installer.demander({ nom, personnage, portrait, marque, douce, tu, raison }) → au moment de créer son compte après l'essai :
//     true si on peut continuer (ordinateur ou app installée), sinon l'écran s'affiche avec « Revenir à l'essai ».
//   Installer.verifier({ nom, personnage, portrait, marque, douce, tu, exception })
//     → true si l'app peut continuer, false si l'écran d'installation est affiché (l'app s'arrête là).
//   nom : « Le Coup de main » · personnage : « Emma » · portrait : URL du visage · marque / douce : couleurs de l'app
//   tu : true si le personnage tutoie, false s'il vouvoie · exception : true pour laisser passer (lien d'invité, etc.)
(function () {
  "use strict";
  const ua = navigator.userAgent || "";
  const estIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const estAndroid = /Android/i.test(ua);
  const estMobile = estIOS || estAndroid || /Mobi|Tablet|Silk|Kindle/i.test(ua);
  // Navigateurs intégrés (Facebook, Instagram, Messenger, TikTok, LinkedIn…) : ils ne peuvent pas installer d'app
  const estIntegre = /FBAN|FBAV|Instagram|Messenger|Line\/|TikTok|LinkedInApp|Snapchat|Pinterest/i.test(ua);
  const estSafariIOS = estIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const installee = () => window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || window.navigator.standalone === true;

  // Lien « Ajouter à mon écran d'accueil » du site (?ecran-accueil=tu|vous, 1er décembre 2026) : on montre les étapes
  // tout de suite, même pendant l'essai, avec un bouton « Plus tard ». Le paramètre est retiré de l'adresse.
  let duSite = null;
  try {
    const u = new URL(location.href);
    if (u.searchParams.has("ecran-accueil")) {
      duSite = u.searchParams.get("ecran-accueil") === "vous" ? "vous" : "tu";
      u.searchParams.delete("ecran-accueil");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    }
  } catch (e) { /* rien */ }
  let affiche = false;

  let invite = null; // Android : la fenêtre d'installation que Chrome garde pour nous
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; const b = document.getElementById("inst-bouton"); if (b) b.hidden = false; });
  window.addEventListener("appinstalled", () => { const m = document.getElementById("inst-message"); if (m) m.hidden = false; const b = document.getElementById("inst-bouton"); if (b) b.hidden = true; });

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const partageIOS = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="vertical-align:-4px"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function etapes(o) {
    const T = o.tu;
    if (estIntegre) return `<p>${T ? "Tu as ouvert" : "Vous avez ouvert"} le lien dans une autre app. Touche${T ? "" : "z"} les trois points <b>⋯</b>, puis <b>« Ouvrir dans le navigateur »</b> (${estIOS ? "Safari" : "Chrome"}). L'étape suivante s'affichera là.</p>`;
    if (estIOS && !estSafariIOS) return `<p>Sur iPhone et iPad, l'ajout à l'écran d'accueil se fait dans <b>Safari</b>. Copie${T ? "" : "z"} l'adresse de cette page et ouvre${T ? "-la" : "z-la"} dans Safari.</p>`;
    if (estIOS) return `<ol><li>Touche${T ? "" : "z"} le bouton <b>Partager</b> ${partageIOS} en bas de l'écran (ou en haut, sur iPad).</li><li>Choisi${T ? "s" : "ssez"} <b>« Sur l'écran d'accueil »</b>. S'il n'est pas visible, fai${T ? "s" : "tes"} glisser la liste vers le haut.</li><li>Touche${T ? "" : "z"} <b>Ajouter</b>, puis ouvre${T ? "" : "z"} ${esc(o.nom)} depuis sa nouvelle icône.</li></ol>`;
    return `<button id="inst-bouton" class="inst-btn" type="button" hidden>Installer ${esc(o.nom)}</button><ol><li>Touche${T ? "" : "z"} le menu <b>⋮</b> de Chrome, en haut à droite.</li><li>Choisi${T ? "s" : "ssez"} <b>« Installer l'application »</b> ou <b>« Ajouter à l'écran d'accueil »</b>.</li><li>Ouvre${T ? "" : "z"} ${esc(o.nom)} depuis sa nouvelle icône.</li></ol>`;
  }

  function afficher(o) {
    if (document.getElementById("inst")) return;
    affiche = true;
    const T = o.tu;
    const st = document.createElement("style");
    st.textContent = `#inst{position:fixed;inset:0;z-index:2147483000;background:${o.douce};color:#1d1b18;overflow:auto;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:calc(24px + env(safe-area-inset-top)) 20px calc(32px + env(safe-area-inset-bottom))}
#inst .in{max-width:440px;margin:0 auto}#inst .tete{display:flex;align-items:center;gap:12px;margin-bottom:18px}
#inst .tete img{width:64px;height:64px;border-radius:50%;object-fit:cover;background:#fff;border:2px solid #fff;flex:none}
#inst h1{font:800 26px/1.15 Fraunces,Georgia,serif;color:${o.marque};margin:0}
#inst .bulle{background:#fff;border-radius:16px 16px 16px 4px;padding:14px 16px;margin:0 0 16px;box-shadow:0 2px 10px rgba(0,0,0,.08)}
#inst .bulle p{margin:0}#inst .carte{background:#fff;border-radius:14px;padding:6px 18px 14px}
#inst ol{margin:10px 0 0;padding-left:22px}#inst li{margin:10px 0}#inst p{margin:10px 0}
#inst .inst-btn{display:block;width:100%;min-height:50px;margin:14px 0 4px;border:0;border-radius:12px;background:${o.marque};color:#fff;font:600 17px inherit;font-family:inherit;cursor:pointer}
#inst .ok{background:#e3f1e8;border-radius:12px;padding:12px 14px;margin-top:14px}#inst .petit{font-size:13px;color:#6b665e;text-align:center;margin-top:18px}`;
    document.head.appendChild(st);
    const d = document.createElement("div");
    d.id = "inst"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "inst-titre");
    d.innerHTML = `<div class="in"><div class="tete">${o.portrait ? `<img src="${esc(o.portrait)}" alt="${esc(o.personnage || "")}">` : ""}<h1 id="inst-titre">${T ? "Mets" : "Mettez"} ${esc(o.nom)} sur ${T ? "ton" : "votre"} écran d'accueil</h1></div>
<div class="bulle"><p>${o.raison ? esc(o.raison) + " " : (o.personnage ? `C'est ${esc(o.personnage)}. ` : "")}${esc(o.nom)} s'utilise comme une vraie app, depuis son icône. ${T ? "Ça prend dix secondes, et tu" : "Ça prend dix secondes, et vous"} ${T ? "me retrouves" : "me retrouvez"} d'un seul toucher. Rien à télécharger dans un magasin d'apps.</p></div>
<div class="carte">${etapes(o)}<div id="inst-message" class="ok" hidden>C'est installé. Ouvre${T ? "" : "z"} ${esc(o.nom)} depuis ${T ? "ton" : "votre"} écran d'accueil.</div></div>
${o.fermable ? `<button id="inst-fermer" class="inst-btn" type="button" style="background:#fff;color:${o.marque};border:1.5px solid ${o.marque}">${esc(o.fermer || "Revenir à l'essai")}</button>` : ""}
<p class="petit">Sur un ordinateur, ${esc(o.nom)} s'ouvre directement dans le navigateur.</p></div>`;
    document.body.appendChild(d);
    const b = document.getElementById("inst-bouton");
    if (b) {
      if (invite) b.hidden = false;
      b.addEventListener("click", async () => { if (!invite) return; invite.prompt(); try { await invite.userChoice; } catch (e) { /* rien */ } invite = null; b.hidden = true; });
    }
    const f = document.getElementById("inst-fermer");
    if (f) f.addEventListener("click", () => { d.remove(); st.remove(); document.documentElement.style.overflow = ""; });
    document.documentElement.style.overflow = "hidden";
  }

  // Venu du site : si l'app n'a pas encore montré l'écran (essai sans compte), on le montre avec les infos de la page
  if (duSite && estMobile && !installee()) {
    setTimeout(() => {
      if (affiche || document.getElementById("inst")) return;
      const meta = (n) => { const m = document.querySelector(`meta[name="${n}"]`); return m ? m.getAttribute("content") : ""; };
      const nom = meta("apple-mobile-web-app-title") || meta("application-name") || document.title.split(/\s[·:|-]\s/)[0];
      afficher({ nom, tu: duSite === "tu", marque: meta("theme-color") || "#26221d", douce: "#f2eadb", fermable: true, fermer: "Plus tard" });
    }, 1500);
  }

  window.Installer = {
    estMobile, installee,
    verifier(o) {
      o = o || {};
      if (o.exception || !estMobile || installee()) return true;
      afficher(Object.assign({ tu: true, marque: "#26221d", douce: "#f2eadb" }, o));
      return false;
    },
    // « Résultat d'abord » (29 novembre 2026) : l'essai se fait dans le navigateur, sans compte ni installation.
    // Au moment de garder le résultat (créer son compte), on demande l'écran d'accueil sur téléphone, avec un bouton
    // « Revenir à l'essai ». Renvoie true si on peut continuer tout de suite (ordinateur, ou app déjà installée).
    demander(o) {
      o = o || {};
      if (!estMobile || installee()) return true;
      afficher(Object.assign({ tu: true, marque: "#26221d", douce: "#f2eadb", fermable: true }, o));
      return false;
    },
  };
})();
