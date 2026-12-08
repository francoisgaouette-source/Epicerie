/* Le Commis — maquettes cliquables (compétence etabli-ui-appareils, gabarit tiré du Fanion).
   Proposition du 8 décembre 2026 ; fiche : docs/etabli/ui-appareils.md. Rien ici ne touche à l'app ni à la base de données.
   Toutes les données sont des EXEMPLES (prix, spéciaux, membres) : le même foyer sur les trois appareils. */
(function () {
  'use strict';

  // ---------------- 1. L'app ----------------
  const APP = {
    nom: 'Le Commis',
    symbole: 'symbole.svg',
    etabli: 'etabli-symbole.svg',
    guide: { nom: 'Catherine', role: 'votre commis', portrait: 'https://compte.letabli.ai/personnages/catherine.webp' },
    cle: 'proto-commis-v1',
    roles: {
      proprio: { nom: 'Propriétaire du foyer', moi: 'Francois', gerer: true },
      membre: { nom: 'Membre du foyer', moi: 'Julie', gerer: false }
    },
    moments: { vide: 'Nouveau foyer', avant: 'Avant l’épicerie', magasin: 'À l’épicerie', retour: 'Au retour' },
    // Produits avant Liste (décision de Francois, 8 déc. 2026) : on fait la liste à partir de ce qu'on a et de ce qu'on n'a plus
    entrees: [['accueil', '🏠', 'Accueil'], ['produits', '🏷️', 'Produits'], ['liste', '🛒', 'Liste'], ['lieu', '🧺', 'Inventaire'],
      ['speciaux', '📣', 'Spéciaux'], ['recettes', '🍲', 'Recettes'], ['reglages', '⚙️', 'Réglages']],
    test: [['ordi', 'Ordinateur : ouvrir la liste « Épicerie du samedi ».'],
      ['mobile', 'Téléphone : cocher deux articles (ils sont cochés sur l’ordinateur aussi).'],
      ['remettre', 'Inventaire : déclarer un produit terminé, puis le remettre dans la liste.'],
      ['ipad', 'iPad : ouvrir une recette et ajouter ce qui manque.'],
      ['foyer', 'Réglages : ouvrir « Mon foyer ».'],
      ['idee', '💡 : la fenêtre s’ouvre sans quitter l’app.']]
  };
  const TAILLES = { ordi: [1280, 800], 'ipad-l': [1180, 820], 'ipad-p': [820, 1180], split: [1180, 820], mobile: [390, 844] };

  // ---------------- 2. Le foyer de référence (exemples) ----------------
  const ARTICLES = [
    ['Bananes', 'Fruits et légumes', 1.79], ['Pommes Cortland', 'Fruits et légumes', 4.99], ['Carottes', 'Fruits et légumes', 2.49],
    ['Brocoli', 'Fruits et légumes', 2.99], ['Laitue romaine', 'Fruits et légumes', 2.79], ['Lait 2 %', 'Produits laitiers', 6.29],
    ['Yogourt nature', 'Produits laitiers', 4.49], ['Cheddar fort', 'Produits laitiers', 7.99], ['Pain de blé entier', 'Boulangerie', 3.99],
    ['Hauts de cuisse de poulet', 'Viandes', 12.49], ['Riz basmati', 'Épicerie', 6.99], ['Huile d’olive', 'Épicerie', 6.92]
  ];
  const RAYONS = ['Fruits et légumes', 'Produits laitiers', 'Boulangerie', 'Viandes', 'Épicerie', 'Surgelés'];
  const PRODUITS = [
    { id: 'lait', nom: 'Lait 2 %', format: '2 L', prix: [6.29, 5.99, 6.49], min: 1, rayon: 'Produits laitiers' },
    { id: 'beurre', nom: 'Beurre', format: '454 g', prix: [5.99, 5.49, 6.29], min: 1, rayon: 'Produits laitiers' },
    { id: 'oeufs', nom: 'Œufs gros', format: '12', prix: [4.79, 4.49, 4.99], min: 1, rayon: 'Produits laitiers' },
    { id: 'cheddar', nom: 'Cheddar fort', format: '400 g', prix: [7.99, 7.49, 5.99], min: 0, rayon: 'Produits laitiers' },
    { id: 'poulet', nom: 'Hauts de cuisse de poulet', format: '1 kg', prix: [12.49, 9.99, 12.99], min: 0, rayon: 'Viandes' },
    { id: 'riz', nom: 'Riz basmati', format: '2 kg', prix: [6.99, 6.49, 7.29], min: 1, rayon: 'Épicerie' },
    { id: 'pates', nom: 'Pâtes penne', format: '900 g', prix: [2.49, 1.99, 2.29], min: 2, rayon: 'Épicerie' },
    { id: 'huile', nom: 'Huile d’olive', format: '1 L', prix: [6.92, 7.49, 8.99], min: 1, rayon: 'Épicerie' },
    { id: 'cafe', nom: 'Café moulu', format: '340 g', prix: [11.49, 9.99, 7.99], min: 1, rayon: 'Épicerie' },
    { id: 'pois', nom: 'Petits pois', format: '750 g', prix: [2.99, 2.79, 3.19], min: 1, rayon: 'Surgelés' },
    { id: 'saumon', nom: 'Filets de saumon', format: '4 × 113 g', prix: [11.99, 10.99, 12.49], min: 0, rayon: 'Surgelés' }
  ];
  const EPICERIES = ['IGA', 'Maxi', 'Metro'];
  // Conseils de la comparaison du panier : le même article moins cher ailleurs cette semaine (exemples)
  const CONSEILS = [{ id: 'poulet', nom: 'Hauts de cuisse de poulet', court: 'le poulet', ep: 'Maxi', avant: 12.49, apres: 9.99 },
    { id: 'lait', nom: 'Lait 2 %', court: 'le lait', ep: 'Maxi', avant: 6.29, apres: 5.99 },
    { id: 'riz', nom: 'Riz basmati', court: 'le riz', ep: 'Maxi', avant: 6.99, apres: 6.49, hausse: 0.50 }];
  const RECETTES = [
    { id: 'poulet-brocoli', titre: 'Poulet et brocoli sur la plaque', min: 35, coll: 'Soupers en 30 minutes',
      ing: [['Hauts de cuisse de poulet', '500 g', 'liste'], ['Brocoli', '1 tête', 'liste'], ['Huile d’olive', '2 c. à soupe', 'ok'], ['Ail', '2 gousses', 'verifier'], ['Citron', '1', 'manque'], ['Riz basmati', '1 tasse', 'ok']],
      etapes: ['Préchauffer le four à 220 °C.', 'Couper le brocoli en bouquets ; hacher l’ail.', 'Mélanger poulet, brocoli, huile et ail sur la plaque ; saler.', 'Cuire 25 minutes ; arroser de jus de citron.', 'Servir sur le riz.'] },
    { id: 'penne-pois', titre: 'Penne aux petits pois et parmesan', min: 20, coll: 'À partir du garde-manger',
      ing: [['Pâtes penne', '250 g', 'ok'], ['Petits pois', '1 tasse', 'ok'], ['Beurre', '2 c. à soupe', 'ok'], ['Parmesan', '½ tasse', 'manque']],
      etapes: ['Cuire les pâtes ; ajouter les pois 2 minutes avant la fin.', 'Égoutter, ajouter le beurre et le parmesan.'] },
    { id: 'saumon-riz', titre: 'Saumon, riz et carottes rôties', min: 30, coll: 'Soupers en 30 minutes',
      ing: [['Filets de saumon', '2', 'ok'], ['Riz basmati', '1 tasse', 'ok'], ['Carottes', '3', 'liste'], ['Huile d’olive', '1 c. à soupe', 'ok']],
      etapes: ['Rôtir les carottes 20 minutes à 220 °C.', 'Cuire le saumon 12 minutes avec les carottes.', 'Servir avec le riz.'] }
  ];

  function etatDepart(moment, garde) {
    const g = garde || {};
    const coches = { vide: 0, avant: 2, magasin: 7, retour: 12 }[moment];
    const s = { appareil: 'ordi', role: 'proprio', horsLigne: false, ...g, moment, ecran: g.ecran || 'accueil', ui: {}, attente: [], test: g.test || {},
      liste: moment === 'vide' ? [] : ARTICLES.map(([nom, rayon, prix], i) => ({ id: 'a' + i, nom, rayon, prix, fait: i < coches })),
      lieu: moment === 'vide' ? [] : [
        { id: 'lait', r: 'Frigo', q: 1 }, { id: 'beurre', r: 'Frigo', q: 2 }, { id: 'oeufs', r: 'Frigo', q: 1, date: 'dans 2 jours' },
        { id: 'riz', r: 'Garde-manger', q: 1 }, { id: 'pates', r: 'Garde-manger', q: 3 }, { id: 'huile', r: 'Garde-manger', q: 1 },
        { id: 'pois', r: 'Congélateur', q: 2 }, { id: 'saumon', r: 'Congélateur', q: 1 }],
      remettre: null, produit: 'lait', recette: null, portions: 4, reglage: null, specAjoutes: [],
      // ★ dans Produits : les produits dont Catherine guette les spéciaux, avec un prix cible facultatif (exemples)
      surveille: { poulet: null, cheddar: 6.50, cafe: null }, epiceries: ['IGA', 'Maxi', 'Metro'],
      listes: ['Épicerie du samedi', 'Repas de la semaine', 'Chalet'], listeProd: 'Épicerie du samedi', autresListes: { 'Repas de la semaine': ['Riz basmati'], 'Chalet': ['Café moulu', 'Œufs gros'] } };
    return s;
  }

  // ---------------- État partagé entre appareils ----------------
  let S; try { S = JSON.parse(localStorage.getItem(APP.cle)); } catch (e) { S = null; }
  if (!S || !S.moment || !S.liste) S = etatDepart('avant');
  if (!S.surveille) S.surveille = { poulet: null, cheddar: 6.50, cafe: null };
  if (!S.epiceries) S.epiceries = ['IGA', 'Maxi', 'Metro'];
  // Les listes se créent dans Produits ; « Épicerie du samedi » est la liste détaillée de la maquette, les autres gardent seulement des noms
  if (!S.listes) S.listes = ['Épicerie du samedi', 'Repas de la semaine', 'Chalet'];
  if (!S.listeProd) S.listeProd = 'Épicerie du samedi';
  if (!S.autresListes) S.autresListes = { 'Repas de la semaine': ['Riz basmati'], 'Chalet': ['Café moulu', 'Œufs gros'] };
  const sauver = () => localStorage.setItem(APP.cle, JSON.stringify(S));
  const maj = () => { sauver(); rendre(); };
  const R = () => APP.roles[S.role];
  const etroit = () => S.appareil === 'mobile' || S.appareil === 'split';
  const unVolet = () => etroit() || S.appareil === 'ipad-p';
  const garde = () => ({ appareil: S.appareil, role: S.role, horsLigne: S.horsLigne, test: S.test });

  // ---------------- Petits morceaux ----------------
  const guide = texte => `<div class="samuel"><img src="${APP.guide.portrait}" alt=""><p><b class="qui">${APP.guide.nom} · ${APP.guide.role}</b>${texte}</p></div>`;
  const pastille = (txt, cls = '') => `<span class="pastille ${cls}">${txt}</span>`;
  const $$ = n => n.toFixed(2).replace('.', ',') + ' $';
  const chiffre = t => `<span class="chiffre">${t}</span>`;
  const prod = id => PRODUITS.find(p => p.id === id);
  function fenetre(html) { document.getElementById('app').insertAdjacentHTML('beforeend', `<div class="voile" data-a="fermer"><div class="fenetre" role="dialog" aria-modal="true">${html}</div></div>`); }
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.getElementById('app').appendChild(d); setTimeout(() => d.remove(), 2600); }
  const total = () => S.liste.reduce((t, a) => t + a.prix, 0);
  const dansListe = nom => S.liste.some(a => a.nom === nom && !a.fait);
  const vide = (titre, txt, bouton) => `<div class="carte vide"><b>${titre}</b><p class="sous-titre">${txt}</p>${bouton || ''}</div>`;

  // Spéciaux du jeudi pour ce foyer : [id du produit, nom, épicerie, prix du spécial, prix régulier, raison] (exemples)
  function specPourMoi() {
    const SPEC = [['poulet', 'Hauts de cuisse de poulet', 'Maxi', 9.99, 12.49], ['cheddar', 'Cheddar fort', 'Metro', 5.99, 7.99],
      ['yogourt', 'Yogourt nature', 'IGA', 3.49, 4.49], ['cafe', 'Café moulu', 'Metro', 7.99, 11.49]];
    const raison = (id, prix) => {
      if (id in S.surveille) { const c = S.surveille[id]; if (c == null) return '★ Vous le surveillez'; return prix <= c ? `★ Sous votre prix cible (${$$(c)})` : null; }
      return 'Vous l’achetez souvent';
    };
    return SPEC.map(s => [...s, raison(s[0], s[3])]).filter(s => s[5] && S.epiceries.includes(s[2]));
  }

  // Le « spécial du siècle » : au moins 30 % de rabais et le plus bas prix vu depuis un an (exemple : le café au Metro)
  const PLUS_BAS_UN_AN = { cafe: true };
  const specDuSiecle = () => specPourMoi().find(s => (s[4] - s[3]) / s[4] >= 0.30 && PLUS_BAS_UN_AN[s[0]]);

  // Produits : ajouter des articles de quatre façons (Facture, Photo, Manuel, Web), sans titre, comme dans l'app
  function ajoutFacons() {
    const F = [['facture', 'Facture'], ['photo', 'Photo'], ['manuel', 'Manuel'], ['web', 'Web']], f = S.ui.facon;
    const corps = {
      facture: `<p class="sous-titre">Photographiez le reçu : tous vos achats d’un coup, avec leur prix.</p><button class="btn principal" data-a="facture">📷 Prendre la facture en photo</button>`,
      photo: `<p class="sous-titre">Le Commis reconnaît le produit, sa marque et son format.</p><button class="btn principal" data-a="envoye" data-v="📷 Maquette : la photo reconnaît le produit.">📷 Prendre une photo</button>`,
      manuel: `<div class="rangee"><input class="champ" id="nom-produit" placeholder="Ex. lait 2 % 2 L" aria-label="Nom du produit"><button class="btn principal" data-a="produit-ecrit">Ajouter</button></div><p class="sous-titre">La catégorie se remplit toute seule.</p>`,
      web: `<p class="sous-titre">Sur le site de votre épicerie, copiez le lien de la page du produit et collez-le ici. Au téléphone : « Partager », puis « Le Commis ».</p><div class="rangee"><input class="champ" placeholder="Collez le lien du produit" aria-label="Lien du produit"><button class="btn principal" data-a="envoye" data-v="Produit ajouté depuis le web.">Ajouter</button></div>`
    };
    return `<div class="facons" role="tablist" aria-label="Ajouter des articles">${F.map(([k, t]) => `<button class="facon ${f === k ? 'choisie' : ''}" role="tab" aria-selected="${f === k}" data-a="facon" data-v="${k}">${t}</button>`).join('')}</div>
      ${f ? `<div class="carte facon-corps">${corps[f]}</div>` : ''}`;
  }

  // Catherine prévoit : à partir de ce que le foyer achète et mange, elle annonce ce qui va manquer, avant que ça manque (exemples)
  const PREVISIONS = [['Lait 2 %', 'jeudi', 'vous en buvez environ 2 L par 4 jours'], ['Café moulu', 'dans 6 jours', 'un sac dure environ 3 semaines chez vous'], ['Beurre', 'la semaine prochaine', 'il en reste 2, vous en prenez un par semaine']];
  // La liste qui se fait toute seule : samedi à 7 h, Catherine ajoute ce qu'elle prévoit ; on garde ou on retire
  const CATH_AJOUTS = ['Lait 2 %', 'Bananes', 'Pain de blé entier', 'Yogourt nature'];
  // La liste qui suit les allées : l'ordre du trajet dans le magasin choisi, de l'entrée à la caisse (exemples)
  const ALLEES = {
    Maxi: [['Fruits et légumes', 'Entrée'], ['Boulangerie', 'Allée 2'], ['Épicerie', 'Allées 5 à 8'], ['Surgelés', 'Allée 11'], ['Viandes', 'Fond du magasin'], ['Produits laitiers', 'Fond, à gauche']],
    IGA: [['Fruits et légumes', 'Entrée'], ['Viandes', 'Mur de droite'], ['Produits laitiers', 'Fond du magasin'], ['Épicerie', 'Allées 3 à 9'], ['Boulangerie', 'Allée 10'], ['Surgelés', 'Allée 12']],
    Metro: [['Boulangerie', 'Entrée'], ['Fruits et légumes', 'Allée 1'], ['Épicerie', 'Allées 4 à 10'], ['Produits laitiers', 'Allée 12'], ['Viandes', 'Fond du magasin'], ['Surgelés', 'Allée 14']]
  };
  const APPRIS = { semaines: 3, sur: 4 }; // plus le foyer se sert du Commis, plus les prévisions sont justes
  function cartePrevisions(complete) {
    const vues = PREVISIONS.filter(p => !dansListe(p[0]));
    const pc = Math.round(APPRIS.semaines / APPRIS.sur * 100);
    return `<div class="carte prevoit"><div class="prevoit-tete"><img src="${APP.guide.portrait}" alt=""><div><b>Catherine prévoit pour vous</b><small>Ce qui va manquer, avant que ça manque.</small></div></div>
      ${vues.length ? `<ul class="prevoit-liste">${vues.map(([nom, quand, pourquoi]) => `<li><div><b>${nom}</b> : vous en manquerez <b>${quand}</b>${complete ? `<small>${pourquoi}</small>` : ''}</div><button class="btn petit-btn" data-a="ajout-liste" data-v="${nom}">🛒 Ajouter</button></li>`).join('')}</ul>
        <button class="btn principal" data-a="prevoit-tout">Tout ajouter à la liste</button>` : '<p class="sous-titre">Tout ce qui va manquer bientôt est déjà dans la liste.</p>'}
      <div class="apprend"><div class="apprend-barre"><span style="width:${pc}%"></span></div><small>Catherine apprend vos habitudes : ${APPRIS.semaines} semaines sur ${APPRIS.sur}. Plus vous vous servez du Commis (factures, listes, « Qu’avez-vous mangé? »), plus ses prévisions sont justes.</small></div></div>`;
  }

  // ---------------- 3. Les écrans ----------------
  const ECRANS = {
    accueil: () => {
      if (S.moment === 'vide') return `<div class="page"><h2 class="ecran">Bienvenue, ${R().moi}</h2>
        ${guide('Commencez par vos produits : prenez une facture en photo, et je les ajoute tous d’un coup. Ensuite, vous mettez dans la liste ce qui manque.')}
        <div style="height:14px"></div><div class="grille ${etroit() ? '' : 'g2'}">${vide('Vos produits', 'Facture, photo, manuel ou web : ajoutez ce que vous achetez d’habitude.', '<button class="btn principal" data-a="demarrer">Ajouter mes produits</button>')}
        ${vide('Votre premier inventaire', 'Maison, chalet : ce que vous avez, par rangement.', '<button class="btn" data-a="aller" data-v="lieu">Remplir l’inventaire</button>')}</div></div>`;
      // Accueil en trois tuiles, une par question de tous les jours : À acheter, À la maison, Ce soir.
      // Dessous, trois petites cartes : spéciaux, économies, et noter ce qu'on a mangé (l'ancienne « Ma journée »).
      const restants = S.liste.filter(a => !a.fait).length, souper = RECETTES[0];
      const epuises = PRODUITS.filter(q => stockDe(q.id) === 0).length;
      const nbSpec = specPourMoi().filter(s => !dansListe(s[1]) && !S.specAjoutes.includes(s[1])).length;
      const tuile = (ic, titre, gros, detail, bouton, a, v, vedette) => `<div class="tuile ${vedette ? 'vedette' : ''}"><div class="tuile-tete"><span aria-hidden="true">${ic}</span>${titre}</div>
        <p class="tuile-gros">${gros}</p><p class="tuile-detail">${detail}</p><button class="btn ${vedette ? 'principal' : ''} plein" data-a="${a}" ${v ? `data-v="${v}"` : ''}>${bouton}</button></div>`;
      const acheter = S.moment === 'retour'
        ? tuile('🛒', 'À acheter', 'C’est fait', `Panier : ${chiffre($$(total()))}, ${chiffre('4,16 $')} de moins que la dernière fois.`, 'Ranger les achats', 'aller', 'lieu', true)
        : tuile('🛒', 'À acheter', `${chiffre(restants)} articles`, `Épicerie du samedi · environ ${chiffre($$(total()))}`, S.moment === 'magasin' ? 'Continuer l’épicerie' : 'Ouvrir la liste', 'aller', 'liste', true);
      const maison = tuile('🏠', 'À la maison', 'Œufs gros', `À manger en premier : ils passent date dans 2 jours. ${epuises ? chiffre(epuises) + ' produits épuisés.' : ''}`, 'Voir ce qu’on a', 'aller', 'lieu');
      const soir = tuile('🍽️', 'Ce soir', souper.titre, `${chiffre(souper.min + ' min')} · tout est à la maison ou dans la liste.`, 'Voir la recette', 'recette', souper.id);
      // Trois petites cartes, chacune avec un gros chiffre ou une question, et toute la carte se touche
      const mini = (ic, gros, txt, a, v, ton) => `<button class="mini ${ton}" data-a="${a}" ${v ? `data-v="${v}"` : ''}><span class="mini-ic" aria-hidden="true">${ic}</span><span class="mini-gros">${gros}</span><span class="mini-txt">${txt}</span></button>`;
      const bande = `<div class="minis ${etroit() ? '' : 'trois-tuiles'}">
        ${nbSpec ? mini('🏷️', chiffre(nbSpec), `spécia${nbSpec > 1 ? 'ux' : 'l'} pour vous cette semaine`, 'aller', 'speciaux', 'orange') : mini('🏷️', '0', 'spécial cette semaine', 'aller', 'speciaux', 'orange')}
        ${mini('💰', chiffre('23,40 $'), 'économisés ce mois-ci', 'economies', '', 'vert')}
        ${mini('🍳', 'Qu’avez-vous mangé?', 'Notez-le en 10 secondes : le frigo reste à jour.', 'journee', '', 'creme')}</div>
        <button class="bilan-bande" data-a="bilan"><span aria-hidden="true">📊</span><span><b>Votre bilan de novembre est prêt</b><small>42,10 $ économisés · 2 produits jetés de moins qu’en octobre</small></span><span class="rang-fl" aria-hidden="true">›</span></button>`;
      const ds = specDuSiecle(), dsFait = ds && (dansListe(ds[1]) || S.specAjoutes.includes(ds[1]));
      const siecle = ds && !(S.ui.siecleFerme) ? `<div class="siecle"><div class="siecle-tete">🔥 Le spécial du siècle</div>
        <p class="siecle-gros">${ds[1]} à ${chiffre($$(ds[3]))} au ${ds[2]}</p>
        <p class="siecle-detail">Au lieu de ${chiffre($$(ds[4]))} : ${chiffre('−' + Math.round((ds[4] - ds[3]) / ds[4] * 100) + ' %')}. Le plus bas prix vu depuis un an. Jusqu’au mercredi 16 décembre.</p>
        <div class="rangee">${dsFait ? pastille('Dans la liste', 'ok') : `<button class="btn principal" data-a="ajout-liste" data-v="${ds[1]}">Ajouter à la liste</button>`}<button class="btn" data-a="partager-spec" data-v="${ds[0]}">↗ Partager</button><button class="lien petit pousse" data-a="siecle-fermer">Masquer</button></div></div>` : '';
      return `<div class="page accueil2"><h2 class="ecran">Bonjour, ${R().moi}</h2><p class="sous-titre">Mardi 8 décembre</p>${siecle}${cartePrevisions(!etroit())}
        <div class="tuiles ${etroit() ? '' : 'trois-tuiles'}">${acheter}${maison}${soir}</div>${bande}</div>`;
    },

    liste: () => {
      if (S.appareil === 'ordi') S.test.ordi = true;
      if (!S.liste.length) return `<div class="page">${vide('« Épicerie du samedi » est vide', 'Dans Produits, touchez 🛒 Ajouter devant ce qui manque : les autres membres le verront aussitôt.', '<button class="btn principal" data-a="aller" data-v="produits">Aller dans Produits</button>')}</div>`;
      const coches = S.liste.filter(a => a.fait).length;
      // Ordre : par rayon, ou par allées du magasin choisi (à l'épicerie, c'est l'ordre des allées par défaut)
      const ordre = S.ui.ordre || (S.moment === 'magasin' ? 'Maxi' : 'rayon');
      const suite = ordre === 'rayon' ? RAYONS.map(r => [r, '']) : ALLEES[ordre];
      const choixOrdre = `<div class="filtres ordre-liste"><span class="choix-liste-tete">Trier :</span><button class="puce ${ordre === 'rayon' ? 'choisie' : ''}" data-a="ordre" data-v="rayon">Par rayon</button>${Object.keys(ALLEES).map(e => `<button class="puce ${ordre === e ? 'choisie' : ''}" data-a="ordre" data-v="${e}">📍 Allées du ${e}</button>`).join('')}</div>
        ${ordre !== 'rayon' ? `<p class="trajet">📍 La liste suit votre trajet au ${ordre}, de l’entrée à la caisse. L’écran reste allumé pendant l’épicerie.</p>` : ''}`;
      const rayons = suite.filter(([r]) => S.liste.some(a => a.rayon === r)).map(([r, allee]) => {
        const items = S.liste.filter(a => a.rayon === r), ouvert = !(S.ui.ferme || []).includes(r);
        return `<div class="rayon"><button class="rayon-tete" data-a="rayon" data-v="${r}" aria-expanded="${ouvert}">${ouvert ? '▾' : '▸'} ${allee ? `<span class="allee">${allee}</span> ` : ''}${r} <span class="chiffre">(${items.length})</span></button>
          ${ouvert ? `<ul class="cases">${items.map(a => `<li><button class="case ${a.fait ? 'coche' : ''}" data-a="cocher" data-v="${a.id}" aria-pressed="${a.fait}"><span class="boite">${a.fait ? '✓' : ''}</span><span class="nom">${a.nom}</span>${CATH_AJOUTS.includes(a.nom) && !S.ui.cathOk ? '<span class="par-cath" title="Ajouté par Catherine">✨</span>' : ''}
            ${S.attente.includes(a.id) ? pastille('En attente de synchronisation', 'sync') : ''}<span class="pousse chiffre">${$$(a.prix)}</span></button></li>`).join('')}</ul>` : ''}</div>`;
      }).join('');
      const ajoutsCath = S.liste.filter(a => CATH_AJOUTS.includes(a.nom) && !a.fait);
      const prepare = !S.ui.cathOk && ajoutsCath.length ? `<div class="prepare"><img src="${APP.guide.portrait}" alt=""><div><b>✨ J’ai préparé cette liste samedi à 7 h, d’après vos habitudes.</b>
        <p>J’ai ajouté ${chiffre(ajoutsCath.length)} article${ajoutsCath.length > 1 ? 's' : ''}. Retirez ce que vous ne voulez pas :</p>
        <div class="puces-cath">${ajoutsCath.map(a => `<span class="puce-cath">${a.nom}<button data-a="retirer-cath" data-v="${a.id}" aria-label="Retirer ${a.nom}">×</button></span>`).join('')}</div>
        <button class="btn principal" data-a="cath-ok">C’est bon</button></div></div>` : '';
      const tete = `<div class="dossier-tete"><div><h2 class="ecran">Épicerie du samedi</h2><div class="sous-titre">Samedi 12 déc. · ${chiffre(S.liste.length)} articles · ${chiffre(coches)} cochés</div></div>
        </div>${prepare}${choixOrdre}`;
      // Comparaison du panier : combien, d'où vient la différence, et comment économiser encore (exemples)
      const choix = S.choixEpicerie || [];
      const gainChoix = CONSEILS.filter(c => choix.includes(c.id)).reduce((t, c) => t + (c.avant - c.apres), 0);
      const autres = total() - 64.21 + gainChoix; // articles ajoutés ou retirés depuis la liste de départ
      const ecart = total() - 68.37;
      const signe = x => (x < 0 ? '−' : '+') + $$(Math.abs(x));
      const ligne = (txt, detail, x) => `<div class="calc"><span>${txt}${detail ? `<small>${detail}</small>` : ''}</span>${chiffre(signe(x))}</div>`;
      const restants = CONSEILS.filter(c => !choix.includes(c.id) && S.liste.some(a => a.nom === c.nom && !a.fait));
      const comparer = `<div class="carte douce comparer"><h3>Comparaison du panier</h3>
        <div class="calc"><span>Ce panier<small>prix de votre liste, aux épiceries choisies</small></span>${chiffre($$(total()))}</div>
        <div class="calc"><span>Panier précédent<small>facture lue le 5 décembre</small></span>${chiffre('68,37 $')}</div>
        <div class="calc ecart"><span>${ecart < 0 ? 'Vous économisez' : 'Vous payez de plus'}</span>${chiffre($$(Math.abs(ecart)))}</div>
        <h4>D’où vient la différence</h4>
        ${ligne('Spéciaux de la semaine', 'cheddar chez Metro −2,00 $, yogourt chez IGA −1,00 $', -3.00)}
        ${ligne('Prix qui ont baissé', 'pommes −1,50 $, lait −0,96 $, carottes −0,50 $, bananes −0,20 $', -3.16)}
        <div class="calc hausse"><span>Prix qui ont monté<small>huile d’olive +1,20 $, riz basmati +0,50 $, pain +0,30 $</small></span>${chiffre('+2,00 $')}</div>
        ${gainChoix ? ligne('Vos choix d’épicerie', CONSEILS.filter(c => choix.includes(c.id)).map(c => `${c.court} au ${c.ep}`).join(', '), -gainChoix) : ''}
        ${Math.abs(autres) >= 0.005 ? ligne(autres > 0 ? 'Articles ajoutés à la liste' : 'Articles retirés', '', autres) : ''}
        <h4>Pour économiser encore</h4>
        ${restants.length ? `<ul class="conseils">${restants.map(c => `<li><span><b>${c.nom}</b> au ${c.ep} : ${chiffre($$(c.apres))} au lieu de ${chiffre($$(c.avant))}${c.hausse ? ` <span class="a-monte">a monté de ${$$(c.hausse)} au IGA</span>` : ''}</span><button class="btn" data-a="choisir-epicerie" data-v="${c.id}">Prendre au ${c.ep} · −${$$(c.avant - c.apres)}</button></li>`).join('')}</ul>`
          : '<p class="sous-titre">Votre liste a déjà les meilleurs prix connus. Bravo!</p>'}
        ${guide(restants.length ? `En prenant ${restants.map(c => c.court).join(' et ')} au ${restants[0].ep}, vous économiseriez encore ${$$(restants.reduce((t, c) => t + c.avant - c.apres, 0))}.` : 'Rien de plus à gagner cette semaine avec les prix que je connais.')}</div>`;
      const listes = `<div class="carte"><h3>Listes récentes</h3><ul class="liste">${S.listes.map(l => `<li>${l === SAMEDI ? `<b>${l}</b>` : l}</li>`).join('')}</ul><p class="sous-titre">Pour créer une liste : Produits, « ＋ Nouvelle liste ».</p></div>`;
      if (unVolet()) return `<div class="page">${tete}${rayons}<div style="height:12px"></div>${comparer}</div>`;
      if (S.appareil === 'ipad-l') return `<div class="page">${tete}<div class="grille g2 large-gauche"><div>${rayons}</div><div>${comparer}</div></div></div>`;
      return `<div class="page">${tete}<div class="grille trois"><div>${listes}</div><div>${rayons}</div><div>${comparer}</div></div></div>`;
    },

    lieu: () => {
      if (!S.lieu.length) return `<div class="page">${vide('Rien en réserve pour l’instant', 'Ajoutez vos produits dans Produits (facture, photo, manuel ou web) : je les range ici pour vous.', '<button class="btn principal" data-a="aller" data-v="produits">Aller dans Produits</button>')}</div>`;
      const rangs = ['Frigo', 'Garde-manger', 'Congélateur'];
      const choix = S.ui.rangement || 'Frigo';
      const bloc = r => `<div class="carte"><h3>${r}</h3><ul class="liste">${S.lieu.filter(x => x.r === r && (x.q > 0 || x.id === S.remettre)).map(x => {
        const p = prod(x.id);
        return `<li class="lieu-ligne"><div><b>${p.nom}</b><div class="sous-titre">${p.format}${x.date ? ' · ' + pastille('Passe date ' + x.date, 'attente') : ''}</div></div>
          <span class="pousse pm-groupe"><button class="pm" data-a="moins" data-v="${x.id}" aria-label="Moins de ${p.nom}">−</button><span class="chiffre q">${x.q}</span><button class="pm" data-a="plus" data-v="${x.id}" aria-label="Plus de ${p.nom}">+</button></span>
          ${x.q > 0 ? `<button class="lien petit" data-a="termine" data-v="${x.id}">Il n’y en a plus</button>` : ''}
          ${S.remettre === x.id ? `<div class="question-remettre"><b>« ${p.nom} » est terminé.</b> Le remettre dans « Épicerie du samedi »?<div class="rangee"><button class="btn principal" data-a="remettre-oui" data-v="${x.id}">Oui, l’ajouter à la liste</button><button class="btn" data-a="remettre-non">Non</button></div></div>` : ''}</li>`;
      }).join('') || '<li class="sous-titre">Rien ici.</li>'}</ul></div>`;
      // Les endroits où se trouvent les inventaires : on les voit tous en haut, et on choisit celui qu'on regarde
      const endroits = S.lieux || ['Maison', 'Chalet'], ici = endroits.includes(S.endroit) ? S.endroit : 'Maison';
      const CHALET = [['Café moulu', '340 g', 1, 'Garde-manger'], ['Pâtes penne', '900 g', 2, 'Garde-manger'], ['Beurre', '454 g', 1, 'Frigo'], ['Pois verts', '750 g', 1, 'Congélateur']];
      const nb = e => e === 'Maison' ? S.lieu.filter(x => x.q > 0).length : e === 'Chalet' ? CHALET.length : 0;
      const icone = e => e === 'Maison' ? '🏠' : e === 'Chalet' ? '🌲' : '📦';
      const tete = `<div class="dossier-tete"><div><h2 class="ecran">Inventaire</h2><div class="sous-titre">Ce que vous avez, lieu par lieu.</div></div></div>
        <div class="endroits">${endroits.map(e => `<button class="endroit ${e === ici ? 'choisi' : ''}" data-a="endroit" data-v="${e}" aria-pressed="${e === ici}"><span aria-hidden="true">${icone(e)}</span><b>${e}</b><small>${nb(e)} produit${nb(e) > 1 ? 's' : ''}</small></button>`).join('')}
        <button class="endroit ajout" data-a="reglage-foyer"><span aria-hidden="true">＋</span><b>${unVolet() ? 'Autre' : 'Un autre lieu'}</b><small>dans Réglages</small></button></div>`;
      if (ici !== 'Maison') {
        const items = ici === 'Chalet' ? CHALET : [];
        const blocA = r => `<div class="carte"><h3>${r}</h3><ul class="liste">${items.filter(x => x[3] === r).map(x => `<li><div><b>${x[0]}</b><div class="sous-titre">${x[1]}</div></div><span class="pousse chiffre">${x[2]}</span></li>`).join('') || '<li class="sous-titre">Rien ici.</li>'}</ul></div>`;
        if (!items.length) return `<div class="page">${tete}${vide(`Rien dans « ${ici} » pour l’instant`, 'Ajoutez des produits dans Produits, puis rangez-les ici.', '<button class="btn principal" data-a="aller" data-v="produits">Aller dans Produits</button>')}<div class="grille ${unVolet() ? '' : 'g3'} haut-marge">${rangementsDe(ici).map(blocA).join('')}</div></div>`;
        if (unVolet()) return `<div class="page">${tete}<div class="pile">${rangs.map(blocA).join('')}</div></div>`;
        return `<div class="page">${tete}<div class="grille g3">${rangs.map(blocA).join('')}</div></div>`;
      }
      if (unVolet()) return `<div class="page">${tete}<div class="onglets" role="tablist">${rangs.map(r => `<button role="tab" data-a="rangement" data-v="${r}" aria-selected="${choix === r}">${r}</button>`).join('')}</div>${bloc(choix)}</div>`;
      return `<div class="page">${tete}<div class="grille g3">${rangs.map(bloc).join('')}</div></div>`;
    },

    produits: () => {
      const p = prod(S.produit) || PRODUITS[0];
      const meilleur = q => Math.min(...q.prix);
      // À la maison : ce qu'il reste dans le lieu ; « Je n'en ai plus » : 0 ; « Sous le minimum » : moins que le minimum
      const maison = q => { const x = S.lieu.find(l => l.id === q.id); return x ? x.q : 0; };
      const ou = q => { const x = S.lieu.find(l => l.id === q.id && l.q > 0); return x ? x.r : ''; };
      const etatMaison = q => maison(q) > 0 ? `${chiffre(maison(q))} <span class="sous-titre">${ou(q)}</span>` : pastille('Je n’en ai plus', 'non');
      const etoile = (q, long) => `<button class="etoile ${q.id in S.surveille ? 'on' : ''}" data-a="surveiller" data-v="${q.id}" aria-pressed="${q.id in S.surveille}" title="Surveiller ses spéciaux">${q.id in S.surveille ? '★' : '☆'}${long ? (q.id in S.surveille ? ' Spéciaux surveillés' : ' Surveiller ses spéciaux') : ''}</button>`;
      const etatListe = q => dansListeChoisie(q.nom) ? pastille('Dans la liste', 'ok') : `<button class="btn petit-btn" data-a="ajout-prod-liste" data-v="${q.nom}">🛒 Ajouter</button>`;
      const filtre = S.ui.filtreProd || 'tous';
      const FILTRES = { tous: ['Tous', () => true], plus: ['Je n’en ai plus', q => maison(q) === 0], bas: ['Sous le minimum', q => maison(q) < q.min] };
      const vus = PRODUITS.filter(FILTRES[filtre][1]);
      const aAjouter = PRODUITS.filter(q => maison(q) === 0 && !dansListeChoisie(q.nom));
      const puces = `<div class="filtres">${Object.entries(FILTRES).map(([k, [t, f]]) => `<button class="puce ${filtre === k ? 'choisie' : ''}" data-a="filtre-prod" data-v="${k}">${t} <span class="chiffre">${PRODUITS.filter(f).length}</span></button>`).join('')}</div>`;
      const toutAjouter = aAjouter.length ? `<div class="bandeau-ajout"><span>${chiffre(aAjouter.length)} produit${aAjouter.length > 1 ? 's' : ''} que vous n’avez plus ne ${aAjouter.length > 1 ? 'sont' : 'est'} pas dans « ${S.listeProd} ».</span><button class="btn principal" data-a="ajouter-epuises">🛒 Tout ajouter</button></div>` : '';
      const choixListe = `<div class="choix-liste"><span class="choix-liste-tete">Ajouter à :</span>${S.listes.map(l => `<button class="puce ${S.listeProd === l ? 'choisie' : ''}" data-a="liste-prod" data-v="${l}">${l}</button>`).join('')}<button class="puce nouvelle" data-a="creer-liste">＋ Nouvelle liste</button></div>`;
      const fiche = `<div class="carte"><h3>${p.nom}</h3><p class="sous-titre">${p.format} · rayon ${p.rayon} · minimum ${chiffre(p.min)}</p>
        <p>À la maison : ${etatMaison(p)}</p>
        <div class="surveiller-bloc">${etoile(p, true)}${p.id in S.surveille ? `<label class="cible">Prix cible (facultatif) <input class="champ court" id="cible-${p.id}" inputmode="decimal" value="${S.surveille[p.id] != null ? String(S.surveille[p.id].toFixed(2)).replace('.', ',') : ''}" placeholder="ex. 6,50"></label><button class="btn" data-a="cible" data-v="${p.id}">Enregistrer</button>
          <p class="sous-titre">${S.surveille[p.id] != null ? `Catherine vous montre ses spéciaux seulement sous ${$$(S.surveille[p.id])}.` : 'Sans prix cible, Catherine vous montre tous ses spéciaux.'}</p>` : '<p class="sous-titre">Touchez ★ pour que Catherine guette ses spéciaux chaque jeudi.</p>'}</div>
        <ul class="liste">${EPICERIES.map((e, i) => `<li>${e}<span class="pousse">${chiffre($$(p.prix[i]))} ${p.prix[i] === meilleur(p) ? pastille('Meilleur prix', 'ok') : ''}</span></li>`).join('')}</ul>
        <div class="rangee">${dansListe(p.nom) ? pastille('Dans la liste', 'ok') : `<button class="btn principal" data-a="ajout-liste" data-v="${p.nom}">🛒 Ajouter à la liste</button>`}${unVolet() ? '<button class="btn" data-a="fiche-fermer">Retour aux produits</button>' : ''}</div></div>`;
      if (unVolet() && S.ui.fiche) return `<div class="page">${fiche}</div>`;
      const tableau = unVolet()
        ? `<div class="carte"><input class="champ" placeholder="Chercher un produit" aria-label="Chercher un produit"><ul class="liste">${vus.map(q => `<li class="prod-ligne">${etoile(q)}<div><a href="#" class="lien" data-a="produit" data-v="${q.id}">${q.nom}</a><div class="sous-titre">À la maison : ${etatMaison(q)}</div></div><span class="pousse">${etatListe(q)}</span></li>`).join('')}</ul></div>`
        : `<div class="carte"><table class="tableau"><thead><tr><th title="Surveiller les spéciaux">★</th><th>Produit</th><th>À la maison</th>${EPICERIES.map(e => `<th class="num">${e}</th>`).join('')}<th class="num">Min.</th><th>Liste</th></tr></thead><tbody>
          ${vus.map(q => `<tr class="${q.id === p.id ? 'choisi' : ''}" data-a="produit" data-v="${q.id}"><td>${etoile(q)}</td><td><b>${q.nom}</b><div class="sous-titre">${q.format}</div></td><td>${etatMaison(q)}</td>${q.prix.map(x => `<td class="num chiffre ${x === meilleur(q) ? 'meilleur' : ''}">${$$(x)}</td>`).join('')}<td class="num chiffre">${q.min}</td><td>${etatListe(q)}</td></tr>`).join('')}</tbody></table></div>`;
      const tete = `<div class="dossier-tete"><div><h2 class="ecran">Produits</h2><div class="sous-titre">Tout ce que vous achetez d’habitude, avec ce qu’il en reste à la maison.</div></div></div>${ajoutFacons()}`;
      if (unVolet()) return `<div class="page">${tete}${choixListe}${toutAjouter}${puces}${tableau}</div>`;
      // Ordinateur : le tableau en pleine largeur ; la fiche du produit choisi s'ouvre au-dessus
      return `<div class="page">${tete}${choixListe}${toutAjouter}${S.ui.fiche ? `<div class="fiche-haut">${fiche.replace('<div class="rangee">', '<div class="rangee"><button class="btn" data-a="fiche-fermer">Fermer la fiche</button>')}</div>` : ''}${puces}${tableau}</div>`;
    },

    // Spéciaux : une seule liste. Chaque carte dit pourquoi elle est là.
    speciaux: () => {
      const vus = specPourMoi();
      const cartes = vus.map(([id, nom, ep, prix, reg, pourquoi]) => `<div class="carte spec ${specDuSiecle() && specDuSiecle()[0] === id ? 'du-siecle' : ''}">${specDuSiecle() && specDuSiecle()[0] === id ? '<span class="raison feu">🔥 Le spécial du siècle</span> ' : ''}<span class="raison">${pourquoi}</span><h3>${nom}</h3><p>${ep} · ${chiffre($$(prix))} <s class="chiffre">${$$(reg)}</s> <span class="eco-moins">−${$$(reg - prix)}</span></p>
        <div class="rangee spec-actions">${dansListe(nom) || S.specAjoutes.includes(nom) ? pastille('Déjà dans la liste', 'ok') : `<button class="btn principal" data-a="ajout-liste" data-v="${nom}">Ajouter à la liste</button>`}<button class="btn" data-a="partager-spec" data-v="${id}">↗ Partager</button></div></div>`).join('');
      return `<div class="page"><h2 class="ecran">Spéciaux de la semaine</h2><p class="sous-titre">Ce que Catherine a trouvé dans les circulaires du jeudi 10 décembre pour vos produits (exemples).</p>
        ${vus.length ? `<div class="grille ${etroit() ? '' : 'g3'}">${cartes}</div>` : vide('Rien pour vous cette semaine', 'Catherine regarde de nouveau jeudi prochain.')}
        <p class="rappel">Pour surveiller un autre produit : touchez ★ dans <a href="#" class="lien" data-a="aller" data-v="produits">Produits</a>. Les épiceries se choisissent dans <a href="#" class="lien" data-a="reglage-epiceries">Réglages</a>.</p></div>`;
    },

    recettes: () => {
      const r = RECETTES.find(x => x.id === S.recette);
      const carteR = x => { const m = x.ing.filter(i => i[2] === 'manque' && !dansListe(i[0])).length; return `<div class="carte recette" data-a="recette" data-v="${x.id}"><h3>${x.titre}</h3><p>${chiffre(x.min + ' min')} · ${x.coll}</p>${m ? pastille(m + ' ingrédient' + (m > 1 ? 's' : '') + ' manque' + (m > 1 ? 'nt' : ''), 'attente') : pastille('Tout est à la maison', 'ok')}</div>`; };
      const liste = `<div class="filtres"><button class="puce choisie">Toutes</button><button class="puce">Soupers en 30 minutes</button><button class="puce">À partir du garde-manger</button><button class="puce">Mes favoris</button></div>
        <div class="grille ${etroit() ? '' : 'g3'}">${RECETTES.map(carteR).join('')}</div>`;
      if (!r) return `<div class="page"><h2 class="ecran">Recettes</h2><p class="sous-titre">25 recettes, classées selon ce que vous avez à la maison.</p>${liste}</div>`;
      if (S.appareil.startsWith('ipad')) S.test.ipadVu = true;
      const statut = i => (i[2] === 'manque' || i[2] === 'liste') && dansListe(i[0]) ? 'liste' : i[2];
      const etat = { ok: pastille('On a', 'ok'), verifier: pastille('À vérifier', 'attente'), manque: pastille('Manque', 'non'), liste: pastille('Dans la liste', 'sync') };
      const ing = `<div class="carte"><h3>Ingrédients · <span class="portions"><button class="pm" data-a="portions" data-v="-2" aria-label="Moins de portions">−</button> ${chiffre(S.portions)} portions <button class="pm" data-a="portions" data-v="2" aria-label="Plus de portions">+</button></span></h3>
        <ul class="liste">${r.ing.map(i => `<li>${i[0]} <span class="sous-titre">${i[1]}</span><span class="pousse">${etat[statut(i)]}</span></li>`).join('')}</ul>
        ${r.ing.some(i => statut(i) === 'manque') ? '<button class="btn principal plein" data-a="ajouter-manque">Ajouter ce qui manque à la liste</button>' : pastille('Tout est prévu', 'ok')}</div>`;
      const etapes = `<div class="carte"><h3>Étapes</h3><ol class="etapes">${r.etapes.map(e => `<li>${e}</li>`).join('')}</ol></div>`;
      const tete = `<div class="dossier-tete"><div><button class="lien" data-a="recettes-liste">← Recettes</button><h2 class="ecran">${r.titre}</h2><div class="sous-titre">${chiffre(r.min + ' min')} · ${r.coll} · ☆ Favori</div></div></div>`;
      if (unVolet()) return `<div class="page">${tete}${ing}<div style="height:12px"></div>${etapes}</div>`;
      return `<div class="page">${tete}<div class="grille g2">${ing}${etapes}</div>${guide('Le brocoli et le poulet sont déjà dans votre liste du samedi ; il manque seulement le citron.')}</div>`;
    },

    reglages: () => {
      // Pas de « Mon profil » : le nom et le cellulaire sont dans le compte commun de L'Établi (comme Le Fanion)
      const SECTIONS = [['foyer', 'Mon foyer'], ['epiceries', 'Mes épiceries'],['rappel', 'Notifications'], ['forfait', 'Mon forfait'], ['factures', 'Factures et paiements'], ['beta', 'Testeur bêta']];
      const choix = (S.reglage === 'profil' ? 'foyer' : S.reglage) || (unVolet() ? null : 'foyer');
      if (choix === 'foyer') S.test.foyer = true;
      const corps = {
        foyer: `<div class="tete-section"><h3>Mon foyer</h3>${R().gerer ? '<button class="btn principal" data-a="inviter-membre">Inviter un membre</button>' : ''}</div><ul class="liste"><li><b>Francois</b><span class="pousse">${pastille('Propriétaire du foyer')}</span></li><li>Julie<span class="pousse">${pastille('Membre')}</span></li><li>Léa<span class="pousse">${pastille('Invitée · en attente', 'attente')}</span></li></ul>
          ${R().gerer ? '' : '<p class="sous-titre">Seul Francois, propriétaire du foyer, peut inviter ou retirer un membre.</p>'}
          <h3 class="haut-marge">Lieux</h3><ul class="liste">${(S.lieux || ['Maison', 'Chalet']).map(l => `<li><div><b>${l}</b><div class="sous-titre">${rangementsDe(l).join(' · ')}</div></div></li>`).join('')}</ul>
          <button class="btn" data-a="creer-lieu">＋ Créer un lieu</button><p class="sous-titre">Un lieu, c’est un endroit où vous gardez de la nourriture : maison, chalet, roulotte. Chacun a ses rangements et son inventaire.</p>`,
        epiceries: `<h3>Mes épiceries</h3><p class="sous-titre">Catherine lit les circulaires de ces épiceries chaque jeudi et compare leurs prix dans Produits.</p>
          <ul class="liste">${S.epiceries.map(e => `<li>${e}<span class="pousse"><button class="btn petit-btn" data-a="retirer-epicerie" data-v="${e}">Retirer</button></span></li>`).join('')}</ul>
          <button class="btn" data-a="ajouter-epicerie">＋ Ajouter une épicerie</button><p class="rappel">Une épicerie n’est pas dans la liste? Demandez-la par l’ampoule 💡.</p>`,
        rappel: `<h3>Notifications</h3>
          <label class="interrupteur"><input type="checkbox" checked> <span><b>Le jeudi de Catherine</b>, à 8 h : vos spéciaux et la liste du samedi prête</span></label>
          <div class="notif-apercu"><div class="notif-app"><img src="${APP.guide.portrait}" alt=""> Le Commis · jeudi 8 h</div><b>Catherine a lu les circulaires 🗞️</b><p>3 spéciaux pour vous, dont le café à −30 %. Votre liste du samedi est prête.</p></div>
          <label class="interrupteur"><input type="checkbox" checked> <span><b>Le soir</b>, à 21 h : « Qu’avez-vous mangé? »</span></label>
          <label class="interrupteur"><input type="checkbox" checked> <span><b>Le 1er du mois</b> : votre bilan du mois</span></label>
          <p class="sous-titre">Une seule notification par sujet, jamais plus. Tout se règle ici.</p>`,
        forfait: `<h3>Mon forfait</h3><p>Essai gratuit : ${chiffre('30 jours')}, puis ${chiffre('19,99 $')} par année pour tout le foyer (avant taxes).</p>${R().gerer ? '<button class="btn principal">Acheter</button>' : '<p class="sous-titre">Francois, propriétaire du foyer, s’occupe de l’achat.</p>'}`,
        factures: `<h3>Factures et paiements</h3>${vide('Aucune facture pour l’instant', 'Vos reçus apparaîtront ici après l’achat.')}`,
        beta: `<h3>Testeur bêta</h3><button class="btn">J’ai un code de testeur</button>`
      };
      const menu = `<div class="carte"><ul class="liste menu-reglages">${SECTIONS.map(([k, t]) => `<li><a href="#" class="lien ${choix === k ? 'choisi' : ''}" data-a="reglage" data-v="${k}">${t}</a></li>`).join('')}
        <li><a href="#" class="lien" data-a="votre-compte">Votre compte ↗</a></li><li><a href="#" class="lien" data-a="deconnexion">Se déconnecter</a></li></ul></div>`;
      const tete = `<h2 class="ecran">Réglages</h2><p class="sous-titre">Un seul compte pour toutes les apps de L’Établi. ${R().moi} ${R().moi === 'Francois' ? 'Gaouette' : 'Tremblay'} · Essai gratuit</p>`;
      if (unVolet()) return `<div class="page">${tete}${choix ? `<button class="lien" data-a="reglage" data-v="">← Réglages</button><div class="carte">${corps[choix]}</div>` : menu}</div>`;
      return `<div class="page">${tete}<div class="grille menu-section">${menu}<div class="carte">${corps[choix]}</div></div></div>`;
    }
  };

  // ---------------- 4. Les actions ----------------
  const rangementsDe = l => (S.rangementsDe || {})[l] || ['Frigo', 'Garde-manger', 'Congélateur'];
  const SAMEDI = 'Épicerie du samedi';
  const dansListeChoisie = nom => S.listeProd === SAMEDI ? dansListe(nom) : (S.autresListes[S.listeProd] || []).includes(nom);
  const ajouterAListeChoisie = nom => {
    if (S.listeProd === SAMEDI) return ajouterAListe(nom);
    const l = S.autresListes[S.listeProd] = S.autresListes[S.listeProd] || [];
    if (l.includes(nom)) { toast(`« ${nom} » est déjà dans « ${S.listeProd} ».`); return; }
    l.push(nom); toast(`🛒 « ${nom} » ajouté à « ${S.listeProd} ».`);
  };
  const ajouterAListe = nom => {
    if (dansListe(nom)) { toast(`« ${nom} » est déjà dans la liste.`); return; }
    const p = PRODUITS.find(x => x.nom === nom);
    S.liste.push({ id: 'n' + Date.now() + Math.random().toString(36).slice(2, 5), nom, rayon: p ? p.rayon : 'Épicerie', prix: p ? Math.min(...p.prix) : 3, fait: false });
    if (S.horsLigne) S.attente.push(S.liste[S.liste.length - 1].id);
    toast(`🛒 « ${nom} » ajouté à « Épicerie du samedi ».`);
  };
  const stockDe = id => { const x = S.lieu.find(l => l.id === id); return x ? x.q : 0; };
  const rangDe = id => { const x = S.lieu.find(l => l.id === id); return x ? x.r : ''; };
  // Avant d'ajouter : si on en a encore à la maison, on le dit et on demande
  function verifierPuisAjouter(noms) {
    const trouve = nom => PRODUITS.find(p => p.nom.toLowerCase() === nom.toLowerCase() || p.nom.toLowerCase().startsWith(nom.toLowerCase()));
    const reste = [], directs = [];
    noms.forEach(n => { const p = trouve(n); if (p && stockDe(p.id) > 0 && !dansListe(p.nom)) reste.push(p); else directs.push(p ? p.nom : n); });
    directs.forEach(ajouterAListe);
    if (!reste.length) return;
    document.querySelectorAll('.voile').forEach(x => x.remove()); sauver(); rendre();
    fenetre(`<h3>Vous en avez encore</h3><ul class="liste">${reste.map(p => `<li><b>${p.nom}</b><span class="pousse">${pastille('Il en reste ' + stockDe(p.id) + ' · ' + rangDe(p.id), 'attente')}</span></li>`).join('')}</ul>
      ${guide(reste.length > 1 ? 'Vous en avez encore à la maison. Je les ajoute quand même?' : `Il vous reste ${stockDe(reste[0].id)} « ${reste[0].nom} » (${rangDe(reste[0].id).toLowerCase()}). Je l’ajoute quand même?`)}
      <div class="rangee haut-marge"><button class="btn" data-a="fermer">Non, j’en ai assez</button><button class="btn principal pousse" data-a="ajout-quand-meme" data-v="${reste.map(p => p.nom).join('|')}">Oui, l’ajouter</button></div>`);
    return false;
  }
  const A = {
    aller: v => { S.ecran = v; if (v === 'recettes') S.recette = null; if (v === 'reglages' && unVolet()) S.reglage = null; S.ui.fiche = false; },
    demarrer: () => { const g = garde(); g.ecran = 'produits'; S = etatDepart('avant', g); toast('Facture lue : 11 produits ajoutés.'); },
    cocher: v => { const a = S.liste.find(x => x.id === v); a.fait = !a.fait; if (S.horsLigne && !S.attente.includes(v)) S.attente.push(v);
      if (S.appareil === 'mobile' && a.fait) { S.ui.cochesMobile = (S.ui.cochesMobile || 0) + 1; if (S.ui.cochesMobile >= 2) S.test.mobile = true; } },
    'choisir-epicerie': v => { const c = CONSEILS.find(x => x.id === v); const a = S.liste.find(x => x.nom === c.nom); if (a) a.prix = c.apres; S.choixEpicerie = [...(S.choixEpicerie || []), v]; toast(`« ${c.nom} » : au ${c.ep} (${$$(c.apres)}). Économie : ${$$(c.avant - c.apres)}.`); },
    // Créer un lieu : on lui donne un nom et on choisit ses rangements (on enlève ceux qui ne servent pas, on ajoute les siens)
    'creer-lieu': () => {
      const case_ = (r, coche) => `<label class="case-rangement"><input type="checkbox" value="${r}" ${coche ? 'checked' : ''}> ${r}</label>`;
      fenetre(`<h3>Créer un lieu</h3><label class="etiquette" for="nom-lieu">Nom du lieu</label><input class="champ" id="nom-lieu" placeholder="Ex. Chalet, roulotte, chez grand-maman">
        <p class="etiquette">Ses rangements</p><p class="sous-titre">Où les choses sont rangées dans ce lieu. Décochez ceux qui ne servent pas, ajoutez les vôtres.</p>
        <div id="rangements-nouveaux" class="rangements-choix">${['Frigo', 'Garde-manger', 'Congélateur'].map(r => case_(r, true)).join('')}${['Cave', 'Armoire de la cuisine'].map(r => case_(r, false)).join('')}</div>
        <div class="rangee"><input class="champ" id="autre-rangement" placeholder="Autre rangement (ex. Bar)" aria-label="Autre rangement"><button class="btn" data-a="rangement-ajoute">＋ Ajouter</button></div>
        <div class="rangee haut-marge"><button class="btn" data-a="fermer">Annuler</button><button class="btn principal pousse" data-a="lieu-cree">Créer le lieu</button></div>`);
      setTimeout(() => { const i = document.getElementById('nom-lieu'); if (i) i.focus(); }, 30); return false;
    },
    'rangement-ajoute': () => { const i = document.getElementById('autre-rangement'); const r = i && i.value.trim(); if (!r) return false;
      document.getElementById('rangements-nouveaux').insertAdjacentHTML('beforeend', `<label class="case-rangement"><input type="checkbox" value="${r}" checked> ${r}</label>`); i.value = ''; i.focus(); return false; },
    'lieu-cree': () => { const i = document.getElementById('nom-lieu'); const n = (i && i.value.trim()) || 'Roulotte';
      const rangs = [...document.querySelectorAll('#rangements-nouveaux input:checked')].map(x => x.value);
      if (!rangs.length) { toast('Choisissez au moins un rangement.'); return false; }
      S.lieux = [...(S.lieux || ['Maison', 'Chalet']), n]; S.rangementsDe = { ...(S.rangementsDe || {}), [n]: rangs }; toast(`« ${n} » créé, avec ${rangs.length} rangement${rangs.length > 1 ? 's' : ''}.`); },
    rayon: v => { const f = S.ui.ferme || []; S.ui.ferme = f.includes(v) ? f.filter(x => x !== v) : [...f, v]; },
    // Ajouter un article : on cherche d'abord dans Produits, et on dit ce qu'il en reste à la maison
    ajouter: () => {
      fenetre(`<h3>Ajouter un article</h3><input class="champ" id="nouvel-article" placeholder="Ex. lait 2 %, bananes, café" aria-label="Article" autocomplete="off">
        <div id="suggestions" class="suggestions"></div><div class="rangee"><button class="btn" data-a="fermer">Annuler</button><button class="btn principal pousse" data-a="ajout-saisi">Ajouter</button></div>`);
      const i = document.getElementById('nouvel-article'), box = document.getElementById('suggestions');
      const montrer = () => { const t = i.value.trim().toLowerCase(); const r = PRODUITS.filter(p => !t || p.nom.toLowerCase().includes(t)).slice(0, 5);
        box.innerHTML = `<p class="sous-titre">${t ? 'Dans vos produits :' : 'Vos produits que vous n’avez plus :'}</p>` + (t ? r : PRODUITS.filter(p => stockDe(p.id) === 0)).map(p => `<button class="suggestion" data-a="ajout-produit" data-v="${p.nom}"><b>${p.nom}</b><span class="pousse">${stockDe(p.id) > 0 ? pastille('Il en reste ' + stockDe(p.id) + ' · ' + rangDe(p.id), 'attente') : pastille('Je n’en ai plus', 'non')}${dansListe(p.nom) ? ' ' + pastille('Déjà dans la liste', 'ok') : ''}</span></button>`).join(''); };
      i.addEventListener('input', montrer); montrer(); setTimeout(() => i.focus(), 30); return false;
    },
    'ajout-produit': v => verifierPuisAjouter([v]),
    'ajout-saisi': () => { const i = document.getElementById('nouvel-article'); const t = (i && i.value.trim()) || 'Café moulu'; return verifierPuisAjouter(t.split(',').map(x => x.trim()).filter(Boolean)); },
    'ajout-quand-meme': v => { v.split('|').forEach(ajouterAListe); },
    'ajouter-epuises': () => { PRODUITS.filter(q => stockDe(q.id) === 0 && !dansListeChoisie(q.nom)).forEach(q => ajouterAListeChoisie(q.nom)); },
    'ajout-prod-liste': v => ajouterAListeChoisie(v),
    'liste-prod': v => { S.listeProd = v; },
    'creer-liste': () => { fenetre(`<h3>Nouvelle liste</h3><input class="champ" id="nom-liste" placeholder="Ex. Costco du mois, Party de Noël" aria-label="Nom de la liste"><p class="sous-titre">Tout le foyer la voit. Ensuite, touchez 🛒 Ajouter devant les produits.</p><div class="rangee"><button class="btn" data-a="fermer">Annuler</button><button class="btn principal pousse" data-a="liste-creee">Créer la liste</button></div>`); setTimeout(() => { const i = document.getElementById('nom-liste'); if (i) i.focus(); }, 30); return false; },
    'liste-creee': () => { const i = document.getElementById('nom-liste'); const n = (i && i.value.trim()) || 'Party de Noël'; if (!S.listes.includes(n)) S.listes.push(n); S.autresListes[n] = S.autresListes[n] || []; S.listeProd = n; toast(`Liste « ${n} » créée.`); },
    'filtre-prod': v => { S.ui.filtreProd = v; },
    surveiller: v => { if (v in S.surveille) { delete S.surveille[v]; toast(`« ${prod(v).nom} » n’est plus surveillé.`); } else { S.surveille[v] = null; toast(`★ Catherine guettera les spéciaux de « ${prod(v).nom} ».`); } },
    cible: v => { const i = document.getElementById('cible-' + v); const n = parseFloat(((i && i.value) || '').replace(',', '.')); S.surveille[v] = isNaN(n) ? null : n; toast(isNaN(n) ? 'Prix cible retiré.' : `Prix cible : ${$$(n)}.`); },
    'reglage-epiceries': () => { S.ecran = 'reglages'; S.reglage = 'epiceries'; },
    'retirer-epicerie': v => { S.epiceries = S.epiceries.filter(e => e !== v); toast(`« ${v} » retirée.`); },
    'ajouter-epicerie': () => { const autres = ['Provigo', 'Super C', 'Costco', 'Adonis'].filter(e => !S.epiceries.includes(e));
      fenetre(`<h3>Ajouter une épicerie</h3><ul class="liste">${autres.map(e => `<li>${e}<span class="pousse"><button class="btn petit-btn" data-a="epicerie-ajoutee" data-v="${e}">Ajouter</button></span></li>`).join('')}</ul><p class="rappel">Elle n’y est pas? Demandez-la par l’ampoule 💡.</p><div class="rangee"><button class="btn" data-a="fermer">Fermer</button></div>`); return false; },
    'epicerie-ajoutee': v => { S.epiceries.push(v); toast(`« ${v} » ajoutée.`); },
    // Partager un spécial avec quelqu'un hors du foyer : le message montre le spécial et invite à essayer Le Commis
    'partager-spec': v => { const sp = specPourMoi().find(x => x[0] === v); if (!sp) return; const [, nom, ep, prix, reg] = sp;
      fenetre(`<h3>Partager ce spécial</h3><p class="sous-titre">Voici ce que la personne recevra :</p>
        <div class="apercu-message">🏷️ ${nom} à ${$$(prix)} au ${ep} cette semaine (au lieu de ${$$(reg)}). Trouvé par Le Commis, qui lit les circulaires du jeudi pour moi. Essaie-le 60 jours gratuitement : https://lecommis.ai/?de=${R().moi.toLowerCase()}</div>
        <p class="sous-titre">Avec ce lien, la personne essaie Le Commis 60 jours gratuitement, comme « Offrir 60 jours ».</p>
        <div class="rangee"><button class="btn" data-a="fermer">Annuler</button><button class="btn pousse" data-a="envoye" data-v="Lien du spécial copié.">Copier le lien</button><button class="btn principal" data-a="envoye" data-v="Message prêt dans vos textos.">Envoyer par texto</button></div>`); return false; },
    endroit: v => { S.endroit = v; },
    'reglage-foyer': () => { S.ecran = 'reglages'; S.reglage = 'foyer'; },
    facon: v => { S.ui.facon = S.ui.facon === v ? null : v; },
    'produit-ecrit': () => { const i = document.getElementById('nom-produit'); const n = (i && i.value.trim()) || 'Lait 2 % 2 L'; S.ui.facon = null; toast(`« ${n} » ajouté à vos produits.`); },
    'prevoit-tout': () => { PREVISIONS.filter(p => !dansListe(p[0])).forEach(p => ajouterAListe(p[0])); },
    'retirer-cath': v => { const a = S.liste.find(x => x.id === v); S.liste = S.liste.filter(x => x.id !== v); toast(`« ${a.nom} » retiré. Catherine s’en souviendra.`); },
    'cath-ok': () => { S.ui.cathOk = true; toast('Parfait. Catherine refera la liste samedi prochain.'); },
    bilan: () => { const l = (t, n, o, bien) => `<li><span>${t}</span><span class="pousse chiffre">${n}</span><span class="bilan-fl ${bien ? 'bien' : ''}">${o}</span></li>`;
      fenetre(`<h3>Votre bilan de novembre</h3>${guide('Beau mois! Vous avez payé moins cher et jeté moins. Mes prévisions ont été justes 9 fois sur 10.')}
        <ul class="liste bilan">${l('Économisé', '42,10 $', '▲ 18,70 $ de plus qu’en octobre', true)}${l('Produits jetés', '1', '▼ 2 de moins', true)}${l('Spéciaux pris', '7', '▲ 3 de plus', true)}${l('Prévisions justes', '9 sur 10', '▲ elle apprend', true)}${l('Panier moyen', '61,80 $', '▼ 4,30 $', true)}</ul>
        <div class="rangee haut-marge"><button class="btn" data-a="fermer">Fermer</button><button class="btn principal pousse" data-a="envoye" data-v="Image du bilan prête à partager.">↗ Partager mon bilan</button></div>`); return false; },
    ordre: v => { S.ui.ordre = v; },
    'siecle-fermer': () => { S.ui.siecleFerme = true; },
    'ajout-liste': v => { ajouterAListe(v); if (!S.specAjoutes.includes(v)) S.specAjoutes.push(v); },
    termine: v => { S.lieu.find(x => x.id === v).q = 0; S.remettre = dansListe(prod(v).nom) ? null : v; toast(`« ${prod(v).nom} » est terminé.`); },
    'remettre-oui': v => { ajouterAListe(prod(v).nom); S.remettre = null; S.test.remettre = true; },
    'remettre-non': () => { S.remettre = null; toast('D’accord. Il reste dans l’onglet Produits.'); },
    plus: v => { S.lieu.find(x => x.id === v).q++; if (S.remettre === v) S.remettre = null; },
    moins: v => { const x = S.lieu.find(y => y.id === v); x.q = Math.max(0, x.q - 1); },
    rangement: v => { S.ui.rangement = v; },
    produit: v => { S.produit = v; S.ui.fiche = true; },
    'fiche-fermer': () => { S.ui.fiche = false; },
    recette: v => { S.ecran = 'recettes'; S.recette = v; },
    'recettes-liste': () => { S.recette = null; },
    portions: v => { S.portions = Math.min(8, Math.max(2, S.portions + Number(v))); },
    'ajouter-manque': () => { const r = RECETTES.find(x => x.id === S.recette); r.ing.filter(i => i[2] === 'manque' && !dansListe(i[0])).forEach(i => ajouterAListe(i[0])); if (S.appareil.startsWith('ipad')) S.test.ipad = true; },
    reglage: v => { S.reglage = v || null; },
    'inviter-membre': () => { fenetre(`<h3>Inviter un membre du foyer</h3><input class="champ" placeholder="Cellulaire" aria-label="Cellulaire"><p class="sous-titre">Voici ce que la personne recevra :</p><div class="apercu-message">${R().moi} t’invite dans son foyer sur Le Commis : la liste d’épicerie partagée de la maison. https://app.lecommis.ai/…</div><div class="rangee"><button class="btn" data-a="fermer">Annuler</button><button class="btn principal pousse" data-a="envoye" data-v="Invitation envoyée (maquette : rien n’est envoyé).">Envoyer</button></div>`); return false; },
    'votre-compte': () => { toast('Ouvre compte.letabli.ai/compte?app=le-commis (forfait, factures, confidentialité).'); return false; },
    deconnexion: () => { toast('Maquette : la déconnexion passe par votre compte.'); return false; },
    facture: () => { toast('📷 Maquette : la facture ajoute vos achats dans Produits et les range à la maison.'); return false; },
    journee: () => { fenetre(`<h3>Qu’avez-vous mangé aujourd’hui?</h3>${guide('Pour commencer, je me fie à ce qu’un foyer de 3 personnes mange d’habitude ; mes propositions seront justes après environ deux semaines.')}<ul class="liste"><li>Lait 2 %<span class="pousse chiffre">½</span></li><li>Pain de blé entier<span class="pousse chiffre">¼</span></li></ul><div class="rangee"><button class="btn" data-a="fermer">Plus tard</button><button class="btn principal pousse" data-a="envoye" data-v="Journée notée.">Confirmer</button></div>`); return false; },
    idee: v => { if (v === 'idee') S.test.idee = true; sauver(); rendreTest();
      fenetre(`<div class="aide-haut"><img src="${APP.guide.portrait}" alt=""><div><b>${v === 'idee' ? 'Une idée pour Le Commis?' : 'Une question? Un problème?'}</b><small>${v === 'idee' ? 'On lit toutes les idées' : 'On répond à tous les messages'}</small></div></div>
        <label class="etiquette" for="aide-msg">${v === 'idee' ? 'Qu’est-ce qui vous complique la vie?' : 'Que se passe-t-il?'}</label><textarea class="champ" id="aide-msg" rows="4"></textarea>
        <div class="rangee"><button class="btn" data-a="fermer">Annuler</button><button class="btn principal pousse" data-a="envoye" data-v="Merci! Vous la retrouvez dans votre compte (maquette : rien n’est envoyé).">Envoyer</button></div>
        <p class="sous-titre">Notre réponse arrivera dans votre compte, avec un texto pour vous avertir.</p>`); return false; },
    catherine: () => { fenetre(`${guide(S.ecran === 'liste' ? 'Le poulet est 2,50 $ moins cher au Maxi cette semaine. Je le garde dans la liste?' : 'Je peux vous proposer trois soupers avec ce que vous avez, ou ajouter des articles à la liste.')}<input class="champ" placeholder="Écrivez à Catherine" aria-label="Message à Catherine"><div class="rangee"><button class="btn" data-a="fermer">Fermer</button></div>`); return false; },
    economies: () => {
      // Même calcul que l'app (economieDe) : prix régulier du spécial, ou prix habituel connu dans ce magasin, moins le prix payé sur la facture
      const E = [['Hauts de cuisse de poulet', 'Maxi', 'en spécial', 9.99, 12.49, 1, '5 déc.'], ['Filets de saumon', 'Maxi', 'sous le prix habituel', 10.49, 12.99, 1, '5 déc.'],
        ['Cheddar fort', 'Metro', 'en spécial', 5.99, 7.99, 2, '5 déc.'], ['Café moulu', 'IGA', 'en spécial', 7.99, 11.49, 2, '28 nov.'],
        ['Yogourt nature', 'IGA', 'en spécial', 3.49, 4.49, 3, '28 nov.'], ['Petits pois', 'Metro', 'en spécial', 1.99, 3.19, 2, '21 nov.'],
        ['Beurre', 'Maxi', 'sous le prix habituel', 4.99, 5.99, 2, '14 nov.']];
      const tot = E.reduce((t, e) => t + (e[4] - e[3]) * e[5], 0);
      fenetre(`<h3>Économies du mois : ${chiffre($$(tot))}</h3>
        <div class="grille g3 eco-chiffres"><div><b class="chiffre">${$$(tot)}</b><small>ce mois-ci</small></div><div><b class="chiffre">187,65 $</b><small>en 2026</small></div><div><b class="chiffre">42</b><small>articles sous le prix</small></div></div>
        <ul class="liste">${E.map(([nom, ep, src, paye, ref, q, date]) => `<li><div><b>${nom}</b> <span class="sous-titre">· ${ep} · ${date}</span><div class="sous-titre">${src} · payé ${chiffre($$(paye))} au lieu de ${chiffre($$(ref))}${q > 1 ? ' × ' + q : ''}</div></div><span class="pousse chiffre eco-moins">−${$$((ref - paye) * q)}</span></li>`).join('')}</ul>
        <p class="sous-titre">Calcul : prix régulier du spécial, ou prix habituel connu dans ce magasin, moins le prix payé sur la facture lue en photo. Chiffres d’exemple.</p>
        <div class="rangee"><button class="btn principal pousse" data-a="fermer">Fermer</button></div>`); return false;
    },
    envoye: v => toast(v),
    fermer: () => {}
  };

  // ======================================================================
  // L'outil (repris du gabarit ; l'en-tête montre le logo de l'app sur ordinateur)
  // ======================================================================
  function nav() {
    const a = (e, ico, txt) => `<a href="#" data-a="aller" data-v="${e}" ${S.ecran === e ? 'aria-current="page"' : ''}><span class="ico">${ico}</span><span>${txt}</span></a>`;
    if (S.appareil !== 'ordi' && S.appareil !== 'ipad-l') return `<nav class="nav" aria-label="Menu">${APP.entrees.map(([e, i, t]) => a(e, i, t)).join('')}</nav>`;
    return `<nav class="nav" aria-label="Menu"><div class="marque"><img src="${APP.symbole}" alt=""><span><b>${APP.nom}</b><small>Fait à L’Établi</small></span></div>
      ${APP.entrees.slice(0, -1).map(([e, i, t]) => a(e, i, t)).join('')}<div class="bas">${a(...APP.entrees[APP.entrees.length - 1])}</div></nav>`;
  }
  function haut() {
    const compte = `<button class="compte-rond" data-a="aller" data-v="reglages" title="Réglages"><img src="${APP.etabli}" alt="Réglages"></button>`;
    const icones = `<button class="icone-btn" data-a="idee" data-v="idee" title="Une idée?" aria-label="Une idée?">💡</button><button class="icone-btn" data-a="idee" data-v="question" title="Questions et problèmes" aria-label="Questions et problèmes">?</button>`;
    if (unVolet()) return `<header class="haut barre-couleur" aria-label="${APP.nom}"><span class="pousse"></span>${icones}${compte}</header>`; // la couleur seulement, comme sur ordinateur
    const titre = { accueil: 'Accueil', liste: 'Liste', lieu: 'Inventaire', produits: 'Produits', speciaux: 'Spéciaux', recettes: 'Recettes', reglages: 'Réglages' }[S.ecran];
    // Standard de L'Établi (comme Le Fanion) : la barre du haut ne porte que la couleur de l'app ; 💡, ? et le rond à droite
    return `<header class="haut barre-couleur" aria-label="${titre}"><span class="pousse"></span>${icones}${compte}</header>`;
  }
  function bandeau() {
    if (S.horsLigne) return `<div class="bandeau horsligne" role="status">📶 Connexion interrompue. Vos saisies restent sur cet appareil.${S.attente.length ? ` <b>${S.attente.length} en attente de synchronisation.</b>` : ''}</div>`;
    if (S.syncMsg) { const m = S.syncMsg; S.syncMsg = null; return `<div class="bandeau sync" role="status">✓ ${m}</div>`; }
    return '';
  }
  function rendre() {
    ajusterCadre();
    const app = document.getElementById('app');
    app.className = S.appareil;
    app.innerHTML = nav() + haut() + `<main class="corps">${bandeau()}${(ECRANS[S.ecran] || ECRANS.accueil)()}</main>` +
      `<button class="bouton-catherine" data-a="catherine" aria-label="Parler à Catherine, votre commis"><img src="${APP.guide.portrait}" alt=""></button>`;
    rendreTest(); sauver();
  }
  function ajusterCadre() {
    const [w, h] = TAILLES[S.appareil], cadre = document.getElementById('cadre'), ecran = document.getElementById('ecran'), zone = document.getElementById('zone'), app = document.getElementById('app');
    cadre.className = 'proto-cadre ' + (S.appareil === 'ordi' ? 'ordi' : S.appareil === 'mobile' ? 'mobile' : 'ipad') + (S.appareil === 'split' ? ' split' : '');
    ecran.style.width = w + 'px'; ecran.style.height = h + 'px';
    if (S.appareil === 'split') { if (!ecran.querySelector('.autre-app')) ecran.insertAdjacentHTML('beforeend', '<div class="autre-app">Autre app</div>'); app.style.width = '700px'; app.style.flex = 'none'; }
    else { const x = ecran.querySelector('.autre-app'); if (x) x.remove(); app.style.width = ''; app.style.flex = ''; }
    app.style.setProperty('--haut-ecran', S.appareil === 'mobile' ? '22px' : '0px');
    app.style.setProperty('--bas-ecran', S.appareil === 'mobile' ? '14px' : '0px');
    const pad = S.appareil === 'ordi' ? 34 : S.appareil === 'mobile' ? 28 : 24;
    cadre.style.transform = `scale(${Math.min(1, (zone.clientWidth - 10) / (w + pad), (zone.clientHeight - 10) / (h + pad))})`;
    document.querySelectorAll('[data-appareil]').forEach(b => b.setAttribute('aria-pressed', b.dataset.appareil === S.appareil));
    document.getElementById('choix-role').value = S.role; document.getElementById('choix-moment').value = S.moment; document.getElementById('choix-horsligne').checked = S.horsLigne;
  }
  function rendreTest() {
    document.getElementById('test').innerHTML = `<h2>Test de réception</h2><ol>${APP.test.map(([k, t]) => `<li class="${S.test[k] ? 'fait' : ''}">${t}</li>`).join('')}</ol>
      <button data-t="debut">Commencer le test</button><p>Les états se changent en haut : vue (propriétaire ou membre), moment, connexion interrompue. Prix, spéciaux et membres : exemples.</p>`;
    document.querySelector('[data-t="debut"]').onclick = () => { S = etatDepart('avant', { appareil: 'ordi', role: 'proprio' }); maj(); };
  }

  document.getElementById('app').addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el) return;
    if (el.classList.contains('voile') && e.target !== el) return;
    e.preventDefault();
    const f = A[el.dataset.a]; if (!f) return;
    const r = f(el.dataset.v, el);
    if (r !== false) { document.querySelectorAll('.voile, .menu-flottant').forEach(x => x.remove()); maj(); }
  });
  document.title = `${APP.nom} — maquettes`; document.getElementById('proto-titre').textContent = `${APP.nom} · maquettes`;
  document.getElementById('choix-role').innerHTML = Object.entries(APP.roles).map(([k, r]) => `<option value="${k}">${r.nom} (${r.moi})</option>`).join('');
  document.getElementById('choix-moment').innerHTML = Object.entries(APP.moments).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  document.querySelectorAll('[data-appareil]').forEach(b => b.onclick = () => { S.appareil = b.dataset.appareil; maj(); });
  document.getElementById('choix-role').onchange = e => { S.role = e.target.value; maj(); };
  document.getElementById('choix-moment').onchange = e => { const g = garde(); g.ecran = S.ecran; S = etatDepart(e.target.value, g); maj(); };
  document.getElementById('choix-horsligne').onchange = e => { S.horsLigne = e.target.checked; if (!S.horsLigne && S.attente.length) { S.syncMsg = `Connexion revenue : ${S.attente.length} élément(s) synchronisé(s).`; S.attente = []; } maj(); };
  document.getElementById('reinit').onclick = () => { S = etatDepart('avant', { appareil: S.appareil, role: S.role }); maj(); };
  window.addEventListener('resize', ajusterCadre);

  window.protoApp = { etat: () => S, regler: o => { Object.assign(S, o); rendre(); }, moment: m => { S = etatDepart(m, garde()); rendre(); },
    moments: Object.keys(APP.moments), roles: Object.keys(APP.roles), appareils: Object.keys(TAILLES),
    vues: [...Object.keys(ECRANS).map(e => ({ ecran: e })), { ecran: 'recettes', recette: 'poulet-brocoli' }, { ecran: 'produits', ui: { fiche: true } },
      ...['foyer', 'epiceries', 'forfait', 'factures'].map(r => ({ ecran: 'reglages', reglage: r }))] };
  rendre();
})();
