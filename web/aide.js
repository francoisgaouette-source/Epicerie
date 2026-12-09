// aide.js — commun à toutes les apps de L'Établi (garder ce fichier identique partout ; seul Aide.regler change d'une app à l'autre).
// La petite fenêtre « Une idée? » (ampoule) et « Questions et problèmes » (point d'interrogation) : on écrit, on envoie,
// et on reste dans l'app. Les messages vont dans la table « idees » du compte commun (dépôt seulement, aucune lecture publique).
// Depuis le 7 décembre 2026 (décision de Francois) : il faut être connecté. Plus de prénom ni de courriel à écrire : le message est
// envoyé avec le jeton du compte (HoldingAI.jeton()), il se retrouve dans « Votre compte » (onglet de l'app, Mes idées et questions),
// et la réponse de l'équipe y arrive, annoncée par un texto. Version de référence : web/aide.js du dépôt holdingai-compte.
//   Aide.regler({ app: "Le Coup de main", slug: "le-coup-de-main", source: "app.lecoupdemain.ai", marque: "#3D5A73", tu: true, portrait: "guide.webp" });
//   slug : celui de la table apps du compte (lien « Voir dans mon compte » vers compte.letabli.ai/compte?app=<slug>).
//   exemples : { idee: "…", question: "…" } : un exemple tiré de l’app, montré dans la case (demande de Francois, 8 décembre 2026) ;
//     sans exemples, la phrase générale.
//   installer : les mêmes réglages que Installer.demander({ nom, personnage, portrait, marque, douce, tu, raison }) dans l’app ;
//     « Continuer » montre d’abord l’écran d’accueil sur téléphone (règle « Résultat d’abord »). Sans installer : connexion directe.
// La fenêtre parle au nom de l'app : son nom dans le titre, le portrait de son guide (portrait), et seulement ce qu'on a
// touché (idée ou question), sans onglet vers l'autre (demande de Francois, 3 décembre 2026).
//   Aide.ouvrir("idee") ou Aide.ouvrir("question"), ou un bouton avec data-aide="idee" / data-aide="question".
(function () {
  "use strict";
  var API = "https://wwakxuzuhmdmweluafiz.supabase.co/rest/v1/idees";
  var CLE = "sb_publishable_OyU2dc38EwE-kS8qdbkqpg_w2g-rTYd";
  var PHILIPPE = "https://compte.letabli.ai/personnages/philippe.webp";
  var R = { app: "", source: location.host, marque: "#3D5A73", tu: true, portrait: "" };
  var MIN = 20; // la table idees exige 20 caractères ou plus
  var HAI = function () { return window.HoldingAI || null; };
  var fen = null, retour = null;

  function css() {
    if (document.getElementById("aide-css")) return;
    var s = document.createElement("style"); s.id = "aide-css";
    s.textContent =
      ".aide-fond{position:fixed;inset:0;z-index:1000;background:rgba(20,20,20,.45);display:flex;align-items:flex-end;justify-content:center}" +
      "@media(min-width:700px){.aide-fond{align-items:center}}" +
      ".aide-boite{background:#FFFDF8;color:#22201C;width:100%;max-width:520px;max-height:92vh;overflow:auto;border-radius:20px 20px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 20px 60px rgba(0,0,0,.3);font:16px/1.45 -apple-system,system-ui,'Segoe UI',sans-serif}" +
      "@media(min-width:700px){.aide-boite{border-radius:20px}}" +
      ".aide-haut{display:flex;align-items:center;gap:12px;margin-bottom:12px}.aide-haut img{width:48px;height:48px;border-radius:50%;object-fit:cover;flex:none}" +
      ".aide-haut b{display:block;font:800 20px/1.15 Fraunces,Georgia,serif}.aide-haut small{color:#6A6359}" +
      ".aide-x{margin-left:auto;width:44px;height:44px;border:0;background:none;font-size:26px;line-height:1;cursor:pointer;color:#6A6359;border-radius:50%}" +
      ".aide-onglets{display:flex;gap:6px;margin:4px 0 14px}.aide-onglets button{flex:1;min-height:44px;border:1px solid #E6DCC6;background:#fff;border-radius:999px;font:600 15px inherit;cursor:pointer;color:#22201C}" +
      ".aide-onglets button[aria-selected=true]{background:var(--aide-marque);border-color:var(--aide-marque);color:#fff}" +
      ".aide-boite label{display:block;font-weight:600;font-size:14px;margin:10px 0 4px}" +
      ".aide-boite textarea,.aide-boite input{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border:1px solid #E6DCC6;border-radius:10px;background:#fff;color:inherit}" +
      ".aide-boite textarea{min-height:110px;resize:vertical}.aide-rang{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:420px){.aide-rang{grid-template-columns:1fr}}" +
      ".aide-envoyer{margin-top:14px;width:100%;min-height:48px;border:0;border-radius:12px;background:#C4511B;color:#fff;font:700 18px Fraunces,Georgia,serif;cursor:pointer}.aide-envoyer:disabled{opacity:.6}" +
      ".aide-note{font-size:13px;color:#6A6359;margin:10px 0 0}.aide-pot{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}" +
      ".aide-merci{text-align:center;padding:18px 4px}.aide-merci a{display:inline-block;margin-top:10px;font-weight:600;color:var(--aide-marque)}.aide-merci b{display:block;font:800 22px Fraunces,Georgia,serif;margin-bottom:6px}" +
      "@media(prefers-reduced-motion:no-preference){.aide-boite{animation:aide-in .2s ease-out}@keyframes aide-in{from{transform:translateY(16px);opacity:0}}}";
    document.head.appendChild(s);
  }
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function textes(genre) {
    var tu = R.tu;
    return genre === "idee"
      ? { titre: "Une idée pour " + (R.app || "l’app") + "?", sous: "On lit toutes les idées", lab: tu ? "Qu’est-ce qui te complique la vie?" : "Qu’est-ce qui vous complique la vie?",
          ph: (tu ? "Raconte" : "Racontez") + " la situation, pas le logiciel. Ex. : « " + ((R.exemples && R.exemples.idee) || "Chaque printemps, on cherche qui a prêté la remorque.") + " »", bouton: "Envoyer mon idée", contexte: "" }
      : { titre: "Une question? Un problème?", sous: "On répond à tous les messages", lab: tu ? "Qu’est-ce qui se passe?" : "Que se passe-t-il?",
          ph: "Ex. : « " + ((R.exemples && R.exemples.question) || "Un bouton ne répond pas sur mon iPhone.") + " »", bouton: "Envoyer", contexte: "Question ou pépin" }; // contexte : étiquette interne de la console, jamais affichée (ne pas la changer)
  }
  function fermer() { if (!fen) return; fen.remove(); fen = null; document.removeEventListener("keydown", touche); if (retour && retour.focus) retour.focus(); }
  function touche(e) { if (e.key === "Escape") fermer(); }
  // Pas connecté : on propose « Continuer » (le compte commun), puis la personne revient et écrit.
  function connexion(genre) {
    var T = textes(genre), tu = R.tu;
    fen.querySelector(".aide-haut b").textContent = T.titre;
    fen.querySelector(".aide-haut small").textContent = T.sous;
    fen.querySelector(".aide-contenu").innerHTML =
      '<p>' + (tu ? "Connecte-toi d’abord : ton message ira dans ton compte, et tu y recevras notre réponse, avec un texto pour t’avertir."
        : "Connectez-vous d’abord : votre message ira dans votre compte, et vous y recevrez notre réponse, avec un texto pour vous avertir.") + '</p>' +
      '<button type="button" class="aide-envoyer">Continuer</button>' +
      '<p class="aide-note">Un seul compte pour toutes les apps de L’Établi.</p>';
    var b = fen.querySelector(".aide-envoyer");
    b.onclick = function () {
      // « Résultat d’abord » : sur téléphone, d’abord l’écran d’accueil (installer.js), comme le bouton de connexion de l’app.
      if (R.installer && window.Installer && !window.Installer.demander(R.installer)) { fermer(); return; }
      b.disabled = true; HAI().connecter().catch(function () { b.disabled = false; }); };
    setTimeout(function () { b.focus(); }, 30);
  }
  function rendre(genre) {
    var T = textes(genre);
    fen.querySelector(".aide-contenu").innerHTML =
      '<form class="aide-form" novalidate>' +
        '<label for="aide-msg">' + esc(T.lab) + '</label><textarea id="aide-msg" maxlength="2000" required placeholder="' + esc(T.ph) + '"></textarea>' +
        '<div class="aide-pot" aria-hidden="true"><input id="aide-site" type="text" tabindex="-1" autocomplete="off"></div>' +
        '<button class="aide-envoyer" type="submit">' + esc(T.bouton) + '</button>' +
        '<p class="aide-note">' + (R.tu ? "Notre réponse arrivera dans ton compte, avec un texto pour t’avertir." : "Notre réponse arrivera dans votre compte, avec un texto pour vous avertir.") + '</p></form>';
    fen.querySelector(".aide-haut b").textContent = T.titre;
    fen.querySelector(".aide-haut small").textContent = T.sous;
    var f = fen.querySelector(".aide-form"), msg = fen.querySelector("#aide-msg");
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = function (id) { return fen.querySelector(id).value.trim(); };
      if (v("#aide-site")) return; // pot de miel : un robot a rempli le champ caché
      if (v("#aide-msg").length < MIN) { msg.focus(); msg.setCustomValidity((R.tu ? "Écris-en un peu plus, s’il te plaît." : "Écrivez-en un peu plus, s’il vous plaît.")); msg.reportValidity(); msg.setCustomValidity(""); return; }
      var b = f.querySelector("button[type=submit]"); b.disabled = true; b.textContent = "Envoi…";
      var texte = v("#aide-msg"), jeton = null;
      // Le jeton du compte : l'idée est enregistrée au nom de la personne (colonne auteur). Session perdue entre-temps : on reconnecte.
      Promise.resolve(HAI() ? HAI().jeton() : null).then(function (t) {
        jeton = t; if (HAI() && !t) { connexion(genre); throw "connexion"; }
        return HAI() && HAI().session ? HAI().session().catch(function () { return null; }) : null;
      }).then(function (s) {
        return fetch(API, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE, Authorization: "Bearer " + (jeton || CLE), Prefer: "return=minimal" },
          body: JSON.stringify({ probleme: texte, contexte: T.contexte, prenom: (s && s.nom ? String(s.nom).slice(0, 60) : null), visibilite: "privee", source: R.source }) });
      })
        .then(function (r) { if (!r.ok) throw new Error(r.status);
          var lien = "https://compte.letabli.ai/compte?app=" + encodeURIComponent(R.slug || "");
          fen.querySelector(".aide-contenu").innerHTML = '<div class="aide-merci" role="status"><b>Merci!</b>' + (genre === "idee" ? (R.tu ? "On a bien reçu ton idée." : "On a bien reçu votre idée.") : "C’est bien reçu.") +
            ' ' + (R.tu ? "Tu la retrouves dans ton compte, et notre réponse y arrivera." : "Vous la retrouvez dans votre compte, et notre réponse y arrivera.") +
            (R.slug ? '<br><a href="' + esc(lien) + '">' + (R.tu ? "Voir dans mon compte" : "Voir dans mon compte") + '</a>' : "") +
            '</div><button type="button" class="aide-envoyer">Revenir à ' + esc(R.app || "l’app") + '</button>';
          fen.querySelector(".aide-merci + .aide-envoyer").onclick = fermer; })
        .catch(function (err) { if (err === "connexion") return; b.disabled = false; b.textContent = T.bouton; alert((R.tu ? "L’envoi n’a pas fonctionné. Réessaie dans un instant, ou écris à bonjour@letabli.ai." : "L’envoi n’a pas fonctionné. Réessayez dans un instant, ou écrivez à bonjour@letabli.ai.")); });
    };
    setTimeout(function () { msg.focus(); }, 30);
  }
  function ouvrir(genre) {
    css(); if (fen) fermer(); retour = document.activeElement;
    fen = document.createElement("div"); fen.className = "aide-fond";
    fen.style.setProperty("--aide-marque", R.marque);
    fen.innerHTML = '<div class="aide-boite" role="dialog" aria-modal="true" aria-labelledby="aide-titre"><div class="aide-haut"><img src="' + esc(R.portrait || PHILIPPE) + '" alt=""><div><b id="aide-titre"></b><small></small></div>' +
      '<button type="button" class="aide-x" aria-label="Fermer">×</button></div><div class="aide-contenu"></div></div>';
    fen.addEventListener("click", function (e) { if (e.target === fen) fermer(); });
    fen.querySelector(".aide-x").onclick = fermer;
    document.addEventListener("keydown", touche);
    document.body.appendChild(fen);
    var g = genre === "question" ? "question" : "idee";
    // Sans holdingai.js (ne devrait pas arriver) : la fenêtre fonctionne comme avant, sans compte.
    if (!HAI()) return rendre(g);
    rendre(g);
    HAI().jeton().then(function (t) { if (!t && fen) connexion(g); }).catch(function () { if (fen) connexion(g); });
  }
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest("[data-aide]"); if (!el) return;
    e.preventDefault(); ouvrir(el.dataset.aide);
  });
  window.Aide = { regler: function (o) { for (var k in o) R[k] = o[k]; }, ouvrir: ouvrir, fermer: fermer };
})();
