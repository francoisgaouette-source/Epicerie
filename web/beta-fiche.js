// La fiche bêta du Commis : tout ce qui est propre au Commis dans l'enveloppe bêta commune (enveloppe.letabli.ai, dépôt letabli-enveloppe).
// BROUILLON du 13 décembre 2026 : PAS ENCORE CHARGÉE. Branchement prévu le jeudi 17 décembre, après le oui de Francois pour l'adresse :
// worker/beta.js importe serveur.js, la page charge cette fiche puis l'enveloppe; app.js appelle EnveloppeBeta.prise({ …outils }, params).
// D'ici là, web/beta.js (l'ancienne porte) reste en place avec tous ses filets.
// Textes acceptés par Francois le 13 décembre 2026 : equipe-produit/produits/commis/beta-accueil-2026-12-13.md.
(function () {
  "use strict";
  const BASE = "ziexohcbdaisjosfqxwi"; // « Le Commis bêta » (base d'essai)
  const apres = (ctx, t) => new Date(t).getTime() >= ctx.debut - 120000;
  const outils = (ctx) => ctx.app || {};
  const lire = (ctx, cle, f) => ctx.une(cle, async () => { const { data, error } = await f(outils(ctx).sb); if (error) throw error; return data || []; });

  window.BETA_FICHE = {
    // Identité
    app: "commis", nom: "Le Commis", tu: false,
    guide: { nom: "Catherine", portrait: "https://compte.letabli.ai/personnages/catherine.webp" },
    couleurs: { principale: "#575E21", fond: "#F6F1E4", guide: "#22231a", action: "#C4511B", titre: "Fraunces,Georgia,serif" },
    exemples: ["Julie", "Marc", "Sylvie", "Denis", "Chantal"],
    // Adresses
    adresse: "beta.lecommis.ai", vraie: "https://app.lecommis.ai/", base: BASE,
    // Envois à simuler, en plus de ceux que l'enveloppe connaît (mêmes filets que web/beta.js)
    envois: [/\/functions\/v1\/envoyer\b/, /\/functions\/v1\/paiement\b/, /\/achat\.html/, /(buy|checkout|billing)\.stripe\.com/],
    sansVisite: ["ajouter", "lien", "liste"],
    premierGeste: "#in-liste",

    // Le monde d'essai (fonctions de la base d'essai seulement : supabase/beta/monde-essai.sql)
    monde: {
      // Première visite : le foyer fictif « Foyer de <prénom> ». Après le départ (monde vierge), plus jamais : la personne crée son foyer.
      async accueillir(E, session) {
        if (E.garde("depart") === "vide") return false;
        const d = await E.rpc("beta_accueillir", { p_prenom: (session && session.nom) || "" });
        return !!(d && d.nouveau);
      },
      async recommencer(E) { await E.rpc("beta_recommencer"); E.garde("depart", null); return true; },
      // Le départ : tout le foyer d'essai est effacé, l'app s'ouvre vide comme pour un nouvel utilisateur (règle de Francois, 13 décembre 2026)
      async vierge(E) { await E.rpc("beta_recommencer"); E.garde("depart", "vide"); return true; },
    },

    // L'app prête ses outils ({ sb, state, vue, showView }) : sans eux, les missions ne se vérifient jamais
    prise(app, params, E) { E.outils = app; return false; },

    programme: {
      version: "pilote-1",
      // Un seul rôle : pas de question, celui-ci d'office
      roles: { organisateur: "Faire l’épicerie et les soupers du foyer" },
      // Pas de vidéo : les phrases animées de l'enveloppe; plus tard une animation de Catherine (engin 20 du Fanion), décision du 14 décembre 2026
      video: {
        src: "", sousTitres: "", affiche: "",
        titre: "Une minute avec Catherine",
        titreResume: "Le Commis en bref",
        resume: [
          "Bonjour, moi c’est Catherine, votre commis d’épicerie.",
          "Dites-moi ce que vous avez : je vous trouve un souper pour ce soir, même avec un frigo presque vide.",
          "Ce qui manque va sur la liste de toute la maison, rangée par rayon.",
          "Et je vois venir ce qui va manquer, avant que vous tombiez à court.",
        ],
        invitation: "Essayez d’abord dans la maison fictive (rien ne part), ou allez droit à vos premiers pas.",
        apres: "À vous de jouer",
      },
      // L'animation d'accueil (au lieu d'une vidéo, Francois, 14 décembre 2026). Elle ne joue que si Francois l'approuve dans la console
      // (table animations du compte commun, app « commis », clé « accueil »); sinon, la présentation en bulles. Seulement ce qui marche au bêta.
      animation: {
        cle: "accueil", titre: "Le Commis, l’idée",
        scenes: [
          { texte: "Bonjour, moi c’est Catherine, votre commis d’épicerie.", image: "https://compte.letabli.ai/personnages/catherine.webp", effet: "apparait" },
          { texte: "17 h. Vous êtes deux, vous avez 20 minutes, et une courgette à passer.", effet: "glisse" },
          { texte: "Je vous propose un premier choix et deux options, avec ce que vous avez à la maison.", effet: "glisse" },
          { texte: "Plus de poulet? Vous avez des pois chiches : on fait le souper avec ça.", effet: "glisse" },
          { texte: "Ce qui manque va sur la liste de toute la maison, rangée par rayon.", effet: "glisse" },
          { texte: "« Cuisiner » : la maison se met à jour, et les restes sont notés pour demain.", effet: "glisse" },
          { texte: "Dites-moi ce que vous avez. On trouve votre souper.", image: "https://compte.letabli.ai/personnages/catherine.webp", effet: "zoom" },
        ],
      },
      // Les 3 questions de sortie (acceptées le 13 décembre 2026); la 2e est propre au Commis (clé « commis-aide »)
      questions: [
        ["expliquer", "Comment expliqueriez-vous Le Commis à un ami?"],
        ["commis-aide", "Qu’est-ce qui vous a le plus aidé : la liste, le souper ou Filmer?"],
        ["hesite", "Où avez-vous hésité ou décidé d’arrêter?"],
      ],
      // Le parcours d'arrivée commun en 7 étapes (approuvé par Francois le 16 décembre 2026, « on fait ça »), pour le bêta du 2 janvier 2027.
      // L'enveloppe (branche « parcours » de letabli-enveloppe) reprend l'accueil, les bénéfices et l'animation de cette fiche.
      // Les mots de l'app : foyer, lieu, Liste, Achats, Inventaire, Spécial. L'inventaire reste facultatif (règle du 11 décembre 2026).
      parcours: {
        objectifs: "Chaque soir, la même question : qu’est-ce qu’on mange, et qu’est-ce qui manque? Le Commis y répond avec ce que vous avez déjà, et garde une seule liste pour toute la maison.",
        concepts: [
          ["Foyer", "Les personnes qui partagent la maison : chacun voit et remplit la même liste."],
          ["Lieu", "Maison, chalet… Chaque lieu a ses épiceries et ce qu’on y garde."],
          ["Liste", "Ce qu’il faut acheter, rangé par rayon, à jour pour tout le monde."],
          ["Achats", "Les produits que vous achetez d’habitude, avec leur prix à chaque épicerie."],
          ["Inventaire", "Ce que vous avez à la maison. Facultatif : Catherine s’en sert si vous le remplissez."],
          ["Spécial", "Les rabais des circulaires du jeudi sur vos produits, dans vos épiceries."],
        ],
        fonctions: [
          ["Trouver mon souper", "Catherine propose un premier choix et deux options avec ce que vous avez, en 20 minutes s’il le faut."],
          ["Une liste pour la maison", "Chacun ajoute de son côté; la liste se range par rayon et vous suit à l’épicerie."],
          ["Catherine prévoit", "Elle voit venir ce qui va manquer, par le rythme de vos achats, même sans inventaire."],
          ["Les spéciaux du jeudi", "Les rabais sur ce que vous achetez vraiment, et où c’est le moins cher."],
          ["Ajouter par photo", "Une facture ou une photo du frigo : Catherine note les produits pour vous."],
        ],
      },
      benefices: [
        { titre: "Le souper, réglé à 17 h", texte: "Un premier choix et deux options avec ce que vous avez, en 20 minutes s’il le faut." },
        { titre: "Une liste pour toute la maison", texte: "Chacun ajoute de son côté; la liste se range par rayon et vous suit à l’épicerie." },
        { titre: "Ce qui va manquer, prévu", texte: "Catherine voit venir le lait ou le papier avant qu’il en manque, et les spéciaux du jeudi vous attendent." },
      ],
      missions: {
        organisateur: [
          { id: "liste", titre: "Faites votre liste", premier: true, valeur: "meaningful_action",
            resultat: "Trois articles sont sur la liste de la maison, rangés par rayon.",
            indice: "Ouvrez Liste et écrivez trois articles, par exemple « bananes », « café », « lait ». Regardez-les se ranger par rayon.",
            bravo: "Votre liste est faite, rangée par rayon. C’est votre premier succès!",
            async reussie(ctx) {
              const l = await lire(ctx, "epicerie", (sb) => sb.from("epicerie").select("cree").gte("cree", new Date(ctx.debut - 120000).toISOString()).limit(50));
              return l.filter((r) => apres(ctx, r.cree)).length >= 3;
            } },
          { id: "souper", titre: "Trouvez votre souper", valeur: "meaningful_action",
            resultat: "Un souper est cuisiné : la maison est mise à jour, et les restes notés s’il y en a.",
            indice: "À l’Accueil, carte Souper, touchez « Trouver » : choisissez 20 minutes, puis « Cuisiner » sur l’idée qui vous plaît. C’est un essai : la maison fictive se met à jour.",
            bravo: "Bon appétit! La maison est à jour.",
            async reussie(ctx) {
              const depuis = new Date(ctx.debut - 120000).toISOString();
              const m = await lire(ctx, "mvt-souper", (sb) => sb.from("mouvements").select("cree").eq("source", "souper").gte("cree", depuis).limit(1));
              if (m.length) return true;
              const r = await lire(ctx, "restes", (sb) => sb.from("produits").select("cree").ilike("nom", "Restes :%").gte("cree", depuis).limit(1));
              return r.length > 0;
            } },
          { id: "filmer", titre: "Filmez votre garde-manger", facultative: true, valeur: "meaningful_action",
            resultat: "Des articles reconnus par Catherine sont ajoutés à ce que vous avez.",
            indice: "Touchez ＋, puis « Filmer mon garde-manger » : quelques secondes de votre frigo, bien éclairé. Cochez ce qui est juste, puis « Ajouter ».",
            bravo: "C’est classé. Catherine s’en servira pour vos soupers.",
            async reussie(ctx) {
              const m = await lire(ctx, "mvt-filmer", (sb) => sb.from("mouvements").select("cree").eq("source", "filmer").gte("cree", new Date(ctx.debut - 120000).toISOString()).limit(1));
              return m.length > 0;
            } },
        ],
      },
      // Le résumé des missions va en haut de l'Accueil; la vue courante fait relire les missions
      ancre() { const A = (window.EnveloppeBeta || {}).outils; return A && A.vue && A.vue() === "accueil" ? document.getElementById("v-accueil") : null; },
      vue() { const A = (window.EnveloppeBeta || {}).outils; return A && A.vue ? A.vue() : ""; },
    },
  };
})();
