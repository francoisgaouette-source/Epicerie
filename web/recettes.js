// Le Commis : la bibliothèque de recettes (catalogue web/recettes.json, favoris du foyer dans recettes_favoris,
// « On l'a cuisiné » et les notes du foyer dans recettes_journal).
// Monté par app.js avec Recettes.monter(ctx); ctx donne l'accès à la base, à l'état et aux petits outils de l'app.
(function () {
  "use strict";
  // Livres de recettes (19 décembre 2026) : livres = [{ id, nom }], dans = Map(livre_id → Set(recette_id)); « Mon carnet » = les favoris
  let livres = [], dans = new Map(), entreeFichiers = null;
  let ctx = null, base = [], perso = [], catalogue = null, chargement = null, favoris = new Set(), favorisCharges = false, journal = [];
  // Où on est dans la bibliothèque
  const S = { faites: {}, partie: {}, ecran: "biblio", q: "", f30: false, fveg: false, fai: false, fne: false, fpref: false, coll: null, id: null, portions: 2, subs: {}, noter: null, retrait: null, brouillon: null, lecture: "", erreur: "", retour: "biblio", vues: [] };
  const COLL = { "30min": ["⏱", "En 30 minutes"], "garde-manger": ["🥫", "Garde-manger"], restants: ["♻️", "Reste"], speciaux: ["🏷", "Autour du spécial"], vege: ["🥦", "Végétarien"] };
  const BASE = ["sel", "poivre", "eau"]; // jamais « à acheter »
  // Mots qui précisent un ingrédient sans changer ce qu'on cherche à la maison
  const PRECISIONS = new Set(["de", "du", "des", "en", "ou", "avec", "a", "au", "aux", "le", "la", "les", "poitrines", "poitrine", "filets", "filet", "hauts", "cuisse",
    "cuisses", "os", "petites", "petits", "petite", "moyennes", "grandes", "frais", "fraiches", "fraiche", "seche", "sechee", "moulu", "nature", "cuit", "cuite", "cuits",
    "froid", "restants", "roti", "rotis", "hache", "hachee", "maigre", "ferme", "courtes", "rouge", "rouges", "vert", "verts", "vertes", "douce", "conserve", "surgele",
    "surgeles", "melanges", "boite", "rape", "rapee", "penne", "fusilli", "grec", "tranche", "mozzarella", "coriandre"]);

  const n = (s) => ctx.norm(String(s || "")).replace(/œ/g, "oe");
  const sing = (m) => m.replace(/(s|x)$/, "");
  // Des aliments différents qui partagent un mot : on les nomme autrement avant de comparer
  const NOMS = [[/pommes? de terre/g, "patate"], [/patates? douces?/g, "patatedouce"], [/(haricots?|feves?) (verts?|vertes?)/g, "haricotvert"], [/haricots? (rouges?|noirs?|blancs?)/g, "haricot$1"],
    [/(oignons?|echalotes?) (verts?|vertes?)/g, "oignonvert"], [/choux?[- ]fleurs?/g, "choufleur"], [/choux? de bruxelles/g, "chouxdebruxelles"], [/lait de coco/g, "laitcoco"],
    [/fromage a la creme/g, "fromagecreme"], [/creme glacee/g, "cremeglacee"], [/pates? (de|a) /g, "autrepate "], [/beurre d'arachides?/g, "beurrearachide"]];
  const mots = (s) => NOMS.reduce((t, [a, b]) => t.replace(a, b), n(s).replace(/’/g, "'").replace(/\([^)]*\)/g, " ")).split(/[^a-z0-9]+/).filter((m) => m.length > 1 && !PRECISIONS.has(m)).map(sing);
  const fq = (q) => { const e = Math.floor(q + 1e-9), r = Math.round((q - e) * 4); const E = r === 4 ? e + 1 : e, f = ["", "¼", "½", "¾", ""][r]; return E && f ? E + " " + f : E ? String(E) : f || "0"; };

  async function charger() {
    if (catalogue) return catalogue;
    // Les 25 recettes du fichier, puis celles publiées depuis la console (recettes_catalogue, Francois, 18 décembre 2026)
    if (!chargement) chargement = Promise.all([fetch("recettes.json").then((r) => r.json()),
      Promise.resolve(ctx.sb.from("recettes_catalogue").select("fiche").order("publie_le", { ascending: false })).then(({ data }) => data || [], () => [])])
      .then(([d, pub]) => { const fichier = (d.recettes || []).filter((x) => x.etat === "publie"), ids = new Set(fichier.map((x) => x.id));
        base = pub.map((x) => x.fiche).filter((f) => f && f.id && f.titre && !ids.has(f.id)).concat(fichier); return assembler(); });
    return chargement;
  }
  // Les recettes du foyer (table recettes_foyer) d'abord, puis celles du Commis
  const assembler = () => (catalogue = perso.map(composer).concat(base));
  // Une partie peut être remplacée par une recette du foyer (Francois, 19 décembre 2026 : « j'ai ma propre recette [de gratin dauphinois];
  // quand on ajoute une recette avec des composantes que j'ai déjà, on me demande si je veux utiliser la mienne à la place »).
  // fiche.liens = { "<partie>": "<id de la recette du foyer>" | null } (null : garder celle de la recette).
  const nomCle = (x) => n(String(x || "").replace(/\([^)]*\)/g, "")).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  function maRecettePour(partie, r) {
    const c = nomCle(partie); if (c.length < 4) return null;
    return perso.find((x) => x.id !== r.id && !(x.ingredients || []).some((i) => i.partie) && (nomCle(x.titre).includes(c) || c.includes(nomCle(x.titre)))) || null;
  }
  function composer(r) {
    const liens = r.liens || {}, actifs = Object.entries(liens).map(([p, id]) => [p, id && perso.find((x) => x.id === id)]).filter(([, m]) => m);
    if (!actifs.length) return r;
    const k = (r.portions || 4), ings = r.ingredients.slice(), et = r.etapes.slice(), ep = r.etapes.map((x, j) => (r.etapes_parties || [])[j] || "");
    let ingsN = ings, etN = [], epN = [];
    actifs.forEach(([p, m]) => {
      const f = k / (m.portions || 4);
      ingsN = ingsN.filter((i) => (i.partie || "") !== p).concat(m.ingredients.map((i) => ({ ...i, id: "L" + m.rangee.slice(0, 6) + i.id, partie: p, quantite: i.quantite == null ? null : i.quantite * f })));
    });
    et.forEach((x, j) => { if (!actifs.some(([p]) => p === ep[j])) { etN.push(x); epN.push(ep[j]); } });
    actifs.forEach(([p, m]) => { m.etapes.forEach((x) => { etN.push(x); epN.push(p); }); });
    return { ...r, ingredients: ingsN, etapes: etN, etapes_parties: epN, compose: Object.fromEntries(actifs.map(([p, m]) => [p, m])) };
  }
  function vueLiens(r) {
    const esc = ctx.esc, brut = perso.find((x) => x.id === r.id); if (!brut) return "";
    const liens = brut.liens || {}, parties = [...new Set(brut.ingredients.map((i) => i.partie || "").concat(brut.etapes_parties || []).filter(Boolean))];
    return parties.map((p) => {
      const m = liens[p] ? perso.find((x) => x.id === liens[p]) : null;
      if (m) return `<p class="hint rc-lien">« ${esc(p)} » : votre recette « ${esc(m.titre)} ». <button class="link" type="button" data-rc-lien="${esc(p)}" data-vers="">Remettre celle-ci</button></p>`;
      if (p in liens) return "";
      const mien = maRecettePour(p, brut); if (!mien) return "";
      return `<div class="mix rc-lien-q"><p>Vous avez votre recette « <b>${esc(mien.titre)}</b> ». Pour « ${esc(p)} », utiliser la vôtre?</p>
        <div class="row-actions"><button class="btn" type="button" data-rc-lien="${esc(p)}" data-vers="${mien.id}">Utiliser la mienne</button><button class="btn ghost" type="button" data-rc-lien="${esc(p)}" data-vers="non">Garder celle-ci</button></div></div>`;
    }).join("");
  }
  async function lier(partie, vers) {
    const brut = perso.find((x) => x.id === S.id); if (!brut) return;
    const liens = { ...(brut.liens || {}) };
    if (vers === "non") liens[partie] = null; else if (vers) liens[partie] = vers; else delete liens[partie];
    const { data, error } = await ctx.sb.from("recettes_foyer").update({ fiche: { ...brut.brut, liens } }).eq("id", brut.rangee).select("id, fiche, source, cree").single();
    if (error || !data) return ctx.status("Ce changement n'a pas été gardé. Réessayez.");
    const nv = versFiche(data); perso = perso.map((x) => (x.id === nv.id ? nv : x)); assembler(); delete S.faites[S.id]; afficher();
    ctx.status(vers && vers !== "non" ? `« ${partie} » : votre recette est utilisée.` : "C'est noté.");
  }
  function versFiche(x) {
    const f = x.fiche || {}, t = f.temps || {}, p = Number(t.preparation) || 0, c = Number(t.cuisson) || 0;
    return { id: "foyer-" + x.id, rangee: x.id, perso: true, titre: String(f.titre || "Recette"), portions: Math.max(1, Math.round(Number(f.portions)) || 4),
      temps: { preparation: p, cuisson: c, total: p + c }, etiquettes: f.vegetarien ? ["vegetarien"] : [], substitutions: [], provenance: { source: x.source || "" },
      ingredients: (f.ingredients || []).map((i, k) => ({ id: "i" + k, libelle: String(i.libelle || ""), quantite: i.quantite == null ? null : Number(i.quantite), unite: String(i.unite || ""), preparation: String(i.preparation || ""), au_gout: false, facultatif: !!i.facultatif, partie: String(i.partie || "") })),
      liens: f.liens && typeof f.liens === "object" ? f.liens : {}, brut: f,
      etapes: (f.etapes || []).map(String), etapes_parties: (f.etapes || []).map((x, k) => String((f.etapes_parties || [])[k] || "")) };
  }
  const portionsDe = (r) => (r && r.portions) || 2;
  const ouvrirFiche = (id) => aller("fiche", { id, portions: portionsDe((catalogue || []).find((x) => x.id === id)), noter: null, retrait: null });
  const duree = (r) => r.temps.total ? r.temps.total + " min" : "";
  // Les trois lectures partent ensemble; une seule fois, même si la page se redessine en attendant
  let lectureFoyer = null;
  const chargerFavoris = () => lectureFoyer || (lectureFoyer = lireFoyer().finally(() => { lectureFoyer = null; }));
  async function lireFoyer() {
    const lire = async (q) => { try { const { data, error } = await q; return error ? null : data; } catch (e) { return null; } }; // table absente : on continue sans
    const [mien, fav, jour, lv, li] = await Promise.all([
      lire(ctx.sb.from("recettes_foyer").select("id, fiche, source, cree").order("cree", { ascending: false })),
      lire(ctx.sb.from("recettes_favoris").select("recette_id")),
      lire(ctx.sb.from("recettes_journal").select("id, recette_id, membre_id, jour, note, commentaire, cree").order("jour", { ascending: false }).order("cree", { ascending: false })),
      lire(ctx.sb.from("recettes_livres").select("id, nom").order("cree")),
      lire(ctx.sb.from("recettes_livre_items").select("livre_id, recette_id")),
    ]);
    if (lv) livres = lv;
    if (li) { dans = new Map(); li.forEach((x) => { if (!dans.has(x.livre_id)) dans.set(x.livre_id, new Set()); dans.get(x.livre_id).add(x.recette_id); }); }
    if (mien) { perso = mien.map(versFiche); assembler(); }
    if (fav) favoris = new Set(fav.map((x) => x.recette_id));
    if (jour) journal = jour;
    favorisCharges = true;
  }

  // ---------- « On l'a cuisiné » : ce que le foyer a fait de chaque recette
  const aujourdhui = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const jourLocal = (j) => { const [a, m, d] = String(j).split("-").map(Number); return new Date(a, m - 1, d); };
  const joursDepuis = (j) => Math.round((jourLocal(aujourdhui()) - jourLocal(j)) / 864e5);
  function ilYa(j) {
    const d = joursDepuis(j);
    if (d <= 0) return "aujourd'hui"; if (d === 1) return "hier"; if (d < 14) return `il y a ${d} jours`;
    if (d < 60) return `il y a ${Math.round(d / 7)} semaines`; if (d < 365) return `il y a ${Math.round(d / 30)} mois`;
    return "il y a plus d'un an";
  }
  const virgule = (x) => x.toFixed(1).replace(".", ",").replace(",0", "");
  // n : fois cuisinée; moy : moyenne des notes données (null si aucune); dernier : le jour le plus récent
  function historique(id) {
    const es = journal.filter((e) => e.recette_id === id), notes = es.filter((e) => e.note).map((e) => e.note);
    return { es, n: es.length, moy: notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null, dernier: es.length ? es[0].jour : null };
  }
  const prefere = (id) => { const h = historique(id); return favoris.has(id) || (h.moy != null && h.moy >= 4); };
  function resume(h) {
    if (!h.n) return "";
    return [h.moy != null ? "★ " + virgule(h.moy) : "", h.n === 1 ? "faite 1 fois" : `faite ${h.n} fois`, ilYa(h.dernier)].filter(Boolean).join(" · ");
  }
  function nomMembre(mid) {
    const m = (ctx.state.membres || []).find((x) => x.id === mid);
    return m ? String(m.nom || "").trim().split(/\s+/)[0] || "Quelqu'un" : "Quelqu'un";
  }

  // Un de ces mots d'un seul côté : ce n'est pas le même aliment (bouillon de poulet et poulet, sauce tomate et tomate)
  const AUTRE = new Set(["bouillon", "sauce", "soupe", "potage", "ju", "jus", "puree", "compote", "confiture", "chip", "croustille", "craquelin", "biscuit", "poudre", "pizza", "tarte", "gateau", "vinaigrette",
    "marinade", "vinaigre", "salade", "sirop", "saucisse", "croquette", "pepite", "nouille", "jambon", "chocolat", "sesame", "coco", "chiche", "sure", "soya", "lentille", "chien", "chat"].map(sing));
  // Un de ces mots en commun ne suffit pas pour dire « à vérifier »
  const VAGUE = new Set(["sauce", "fromage", "huile", "poudre", "creme", "bouillon", "legume", "pate", "conserve", "assaisonnement"].map(sing));
  // Ce qu'à peu près tout le monde a : ni compté comme un ingrédient qu'on a, ni mis « à acheter »
  const DEBASE = /^(huile(?! de sesame)|ail\b|paprika|cumin|origan|thym|aneth seche|muscade|flocons de piment|poudre de chili)/;
  const resteJours = (p) => p.peremption ? -joursDepuis(String(p.peremption).slice(0, 10)) : null;
  const passeDate = (p) => { const j = resteJours(p); return j != null && j < 0; };
  function correspond(ms, x) {
    const a = new Set(ms);
    for (const m of AUTRE) if (a.has(m) !== x.m.has(m)) return "";
    const commun = ms.filter((m) => x.m.has(m));
    return commun.length === ms.length ? "ok" : commun.some((m) => !VAGUE.has(m)) ? "verifier" : "";
  }

  // Ce qu'on a au lieu ouvert : les produits avec une réserve
  function aLaMaison() { return ctx.state.prod.filter((p) => Number(p.stock || 0) > 0).map((p) => ({ p, m: new Set(mots(p.nom)) })); }
  function libelleDe(r, i) { return S.subs[r.id + ":" + i.id] || i.libelle; }
  // ok : le produit est en réserve; verifier : ressemblant, passé date, ou cru quand il le faut déjà cuit;
  // manque; base (huile, ail, épices); neutre (sel, facultatif, au goût)
  function etat(r, i, maison) {
    const lib = libelleDe(r, i), ms = mots(lib);
    if (i.au_gout || BASE.some((b) => n(lib).startsWith(b)) || !ms.length) return { e: "neutre" };
    let partiel = null;
    for (const x of maison) {
      const c = correspond(ms, x); if (!c) continue;
      const pasCuit = i.deja_cuit && !/cuit|roti|reste/.test(n(x.p.nom));
      if (c === "ok" && !passeDate(x.p) && !pasCuit) return { e: "ok", p: x.p };
      if (!partiel || c === "ok") partiel = x.p;
    }
    if (partiel) return { e: "verifier", p: partiel };
    if (i.facultatif) return { e: "neutre" };
    return { e: DEBASE.test(n(lib)) ? "base" : "manque" };
  }
  function analyse(r, maison) {
    const etats = r.ingredients.map((i) => ({ i, ...etat(r, i, maison) }));
    const manque = etats.filter((x) => x.e === "manque"), verif = etats.filter((x) => x.e === "verifier");
    // Ce qui passe date d'ici 3 jours et que la recette utilise (jamais ce qui est déjà passé date), le plus pressant d'abord
    const urgent = etats.filter((x) => x.e === "ok" && x.p.peremption && resteJours(x.p) <= 3).sort((x, y) => resteJours(x.p) - resteJours(y.p))[0];
    const raisons = [];
    if (urgent) raisons.push(["ok", "À utiliser vite : " + urgent.p.nom.toLowerCase()]);
    // Rien de noté dans l'inventaire : on ne présente pas chaque ingrédient comme un manque
    raisons.push(!maison.length ? ["", `${etats.length} ingrédients`] : manque.length ? ["aver", manque.length === 1 ? "Il vous manque 1 ingrédient" : `Il vous manque ${manque.length} ingrédients`] : verif.length ? ["aver", verif.length === 1 ? "1 ingrédient à vérifier" : `${verif.length} ingrédients à vérifier`] : ["ok", "Vous avez tout"]);
    // Les recettes que le foyer a aimées remontent, surtout si ça fait un moment qu'on ne les a pas faites
    const h = historique(r.id), aimee = h.moy != null ? (h.moy - 3) * 1.5 : 0, oubliee = h.moy != null && h.moy >= 4 && joursDepuis(h.dernier) >= 21 ? 1.5 : 0;
    const score = -manque.length * 3 - verif.length + (urgent ? 3 : 0) + (favoris.has(r.id) || r.perso ? 2 : 0) + aimee + oubliee - r.temps.total / 30;
    return { etats, manque, verif, raisons, score, urgent, oubliee: !!oubliee, h };
  }
  function qte(i, r) {
    if (i.au_gout) return "au goût";
    if (i.quantite == null) return r.perso ? "" : "au goût";
    const q = i.quantite * S.portions / portionsDe(r);
    return (["g", "ml"].includes(i.unite) && q >= 15 ? String(Math.round(q / 5) * 5) : fq(q)) + (i.unite ? " " + i.unite : "");
  }

  // « environ 400 g », « environ 2 tasses » dans la préparation suivent aussi les portions
  const FRAC = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅔": 2 / 3, "⅓": 1 / 3 };
  function prepa(t, r) {
    const k = S.portions / portionsDe(r);
    if (!t || k === 1) return t;
    return t.replace(/(\d+(?:[.,]\d+)?|[¼½¾⅔⅓])\s*(g|ml|tasses?)\b/g, (m, v, u) => {
      const x = (FRAC[v] || Number(v.replace(",", "."))) * k;
      return (u === "g" || u === "ml" ? String(Math.round(x / 5) * 5) : fq(x)) + " " + (u.startsWith("tasse") ? (x > 1 ? "tasses" : "tasse") : u);
    });
  }
  function carte(r, a) {
    const esc = ctx.esc, [ico] = COLL[r.collection] || ["🍽"];
    return `<li><button class="rc-carte" type="button" data-rc-ouvrir="${esc(r.id)}"><span class="rc-pic" aria-hidden="true">${ico}</span>
      <span class="rc-txt"><b>${esc(r.titre)}</b><small>${[duree(r), r.etiquettes.includes("vegetarien") ? "végétarien" : "", r.perso ? "la vôtre" : ""].filter(Boolean).join(" · ")}</small>
      <span>${a.raisons.slice(0, 2).map(([c, t]) => `<span class="rc-chip ${c}">${esc(t)}</span>`).join("")}${(() => { const t = resume(historique(r.id)); return t ? `<span class="rc-chip cuisine">${esc(t)}</span>` : ""; })()}</span></span>
      </button></li>`;
  }

  function vueBiblio(maison) {
    const esc = ctx.esc, q = n(S.q.trim());
    const res = catalogue.map((r) => ({ r, a: analyse(r, maison) }))
      .filter(({ r, a }) => (!q || n(r.titre).includes(q) || r.ingredients.some((i) => n(i.libelle).includes(q)))
        && (!S.f30 || (r.temps.total && r.temps.total <= 30)) && (!S.fveg || r.etiquettes.includes("vegetarien")) && (!S.fai || !a.manque.length) && (!S.coll || r.collection === S.coll)
          && (!S.fne || !historique(r.id).n) && (!S.fpref || prefere(r.id)) && dansLivre(r.id))
      .sort((x, y) => y.a.score - x.a.score);
    // « Livres de recettes » au-dessus de la recherche (Francois, 19 décembre 2026) : Toutes, les livres du foyer, ＋ Livre; « Mon carnet » et ☆ Favori retirés (Francois, 19 décembre 2026)
    // Ajouter une recette comme on ajoute un article (Francois, 19 décembre 2026) : Fichier, Manuel, Web, directement sur Recette
    return `<h2 class="rc-titre">Recette</h2>
      <div class="facons rc-facons" role="group" aria-label="Ajouter une recette"><button class="facon" type="button" data-rc-photos><span aria-hidden="true">📎</span> Fichier</button><button class="facon" type="button" data-rc-ecrire><span aria-hidden="true">✏️</span> Manuel</button><button class="facon" type="button" data-rc-web aria-pressed="${!!S.webOuvert}"><span aria-hidden="true">🌐</span> Web</button></div>
      ${S.webOuvert ? `<div class="rc-lien rc-lien-web"><input id="rc-url" type="url" inputmode="url" placeholder="Collez l'adresse de la recette (https://…)" aria-label="Adresse de la recette" autocomplete="off" value="${ctx.esc(S.url || "")}"><button class="btn" type="button" data-rc-lire-web>Lire</button></div>` : ""}
      ${S.erreur && S.ecran === "biblio" ? `<p class="rc-erreur" role="alert">${ctx.esc(S.erreur)}</p>` : ""}
      ${q || S.f30 || S.fveg || S.fai || S.fne || S.fpref || S.coll ? "" : vueCeSoir(maison)}
      ${vueLivres()}
      <input id="rc-q" class="rc-rech" type="search" placeholder="Chercher un plat ou un ingrédient (ex. brocoli, pâtes)" aria-label="Chercher un plat ou un ingrédient" value="${esc(S.q)}" autocomplete="off">
      <div class="rc-puces" role="group" aria-label="Filtre">
        <button class="rc-puce" type="button" data-rc-f="f30" aria-pressed="${S.f30}">30 min ou moins</button>
        <button class="rc-puce" type="button" data-rc-f="fveg" aria-pressed="${S.fveg}">Végétarien</button>
        <button class="rc-puce" type="button" data-rc-f="fai" aria-pressed="${S.fai}">Avec ce que j'ai</button>
        <button class="rc-puce" type="button" data-rc-f="fpref" aria-pressed="${S.fpref}">Préférée</button>
        <button class="rc-puce" type="button" data-rc-f="fne" aria-pressed="${S.fne}">À essayer</button></div>
      <div class="rc-puces" role="group" aria-label="Collection">${Object.entries(COLL).map(([c, [ico, t]]) => `<button class="rc-puce" type="button" data-rc-coll="${c}" aria-pressed="${S.coll === c}"><span aria-hidden="true">${ico}</span> ${t}</button>`).join("")}</div>
      ${res.length ? `<p class="hint rc-nb">${res.length} recette${res.length > 1 ? "s" : ""}, les plus faciles ce soir en premier</p><ul class="rc-res">${res.map(({ r, a }) => carte(r, a)).join("")}</ul>`
        : `<div class="rc-vide"><p>Aucune recette avec ces choix.</p><button class="btn ghost" type="button" data-rc-vider>Effacer</button><p class="hint">Ou essayez un autre ingrédient.</p></div>`}`;
  }

  // ---------- « Ce soir, Catherine a trouvé » : un souper proposé d'après la réserve, avec le classement de la bibliothèque (aucune IA)
  // Illustrations dessinées une fois (recettes/illustrations.js); les autres recettes prennent la marmite (« generique »)
  const ILLUS = ["omelette-champignons-cheddar", "riz-saute-oeufs-legumes", "pates-tomates-epinards", "poulet-brocoli-plaque", "tacos-dinde-poivrons", "saumon-poele-haricots", "potage-legumes", "chili-haricots-rouges"];
  const illus = (r) => `recettes-img/${ILLUS.includes(r.id) ? r.id : "generique"}.svg`;
  // Les idées du soir : au moins un ingrédient en réserve, et pas cuisinée hier ou aujourd'hui ; jamais un plat de restes sans le reste
  function idees(maison) {
    return catalogue.map((r) => { const a = analyse(r, maison); return { r, a, ok: a.etats.filter((x) => x.e === "ok").length, sur: a.etats.filter((x) => ["ok", "verifier", "manque"].includes(x.e)).length }; })
      .filter((x) => x.ok && !x.a.etats.some((y) => (y.i.deja_cuit || /restant/i.test(y.i.libelle)) && y.e !== "ok") && !(x.a.h.dernier && joursDepuis(x.a.h.dernier) <= 1)).sort((x, y) => y.a.score - x.a.score);
  }
  // Sans rien en réserve : les dix soupers les plus simples, jamais un plat de restes ni ce qu'on vient de manger
  function ideesSimples(maison) {
    return catalogue.map((r) => ({ r, a: analyse(r, maison) }))
      .filter(({ r, a }) => r.collection !== "restants" && !r.ingredients.some((i) => i.deja_cuit || /restant/i.test(i.libelle)) && !(a.h.dernier && joursDepuis(a.h.dernier) <= 1))
      .sort((x, y) => y.a.score - x.a.score).slice(0, 10).map((x) => x.r);
  }
  function raisonDuSoir({ a }) {
    if (a.urgent) {
      const nom = a.urgent.p.nom.charAt(0).toLowerCase() + a.urgent.p.nom.slice(1), j = resteJours(a.urgent.p), tete = n(nom).split(/[^a-z]+/)[0];
      const pl = /[sx]$/.test(tete) && !/^(ananas|couscous|mais|radis|cassis|anchois|noix)$/.test(tete), quand = j <= 0 ? "aujourd'hui" : j === 1 ? "demain" : `dans ${j} jours`;
      return pl ? `Vos ${nom} seront périmés ${quand} : on les utilise.` : `Dans votre réserve, « ${nom} » sera périmé ${quand} : on l'utilise.`;
    }
    if (a.oubliee) return `Vous l'aviez aimée, et vous ne l'avez pas faite depuis ${ilYa(a.h.dernier).replace("il y a ", "")}.`;
    if (!a.manque.length) return a.verif.length ? "Presque tout est déjà chez vous." : "Tout est déjà chez vous.";
    if (a.manque.length <= 3) return `Il manque${a.manque.length <= 2 ? " seulement" : ""} : ${a.manque.map((x) => x.i.libelle.toLowerCase()).join(", ")}.`;
    return "C'est ce qui ressemble le plus à ce que vous avez.";
  }
  // Une seule porte pour le souper (Francois, 14 décembre 2026) : l'ancienne proposition « Ce soir, Catherine a trouvé » cède la place
  // au bouton « Trouver mon souper », le même chemin que l'Accueil (le souper relié de app.js). L'ancienne vue reste ci-dessous, inutilisée.
  function vueCeSoir() {
    return `<section class="rc-soir" aria-labelledby="rc-soir-h"><img src="${illus({ id: "generique" })}" alt="" width="800" height="500"><div class="rc-soir-txt"><h3 id="rc-soir-h">Qu'est-ce qu'on mange ce soir?</h3>
      <p class="rc-soir-raison">Catherine vous trouve un souper avec ce que vous avez, en 20 minutes s'il le faut.</p>
      <div class="rc-soir-btns"><button class="btn" type="button" data-souper-ouvrir>Trouver</button></div></div></section>`;
  }
  function vueCeSoirAncienne(maison) {
    const esc = ctx.esc, L = idees(maison);
    const boite = (c) => `<section class="rc-soir" aria-labelledby="rc-soir-h">${c}</section>`;
    if (!L.length) {
      // Sans inventaire (il est préférable, jamais essentiel) : un souper simple, différent chaque jour
      const S0 = ideesSimples(maison); if (!S0.length) return "";
      const libres = S0.filter((r) => !S.vues.includes(r.id)); if (!libres.length) S.vues = [];
      const choix = libres.length ? libres : S0, r = choix[Math.floor(Date.now() / 86400000) % choix.length];
      return boite(`<img src="${illus(r)}" alt="Illustration" width="800" height="500"><div class="rc-soir-txt" aria-live="polite"><h3 id="rc-soir-h">Ce soir, Catherine propose</h3>
      <p class="rc-soir-titre">${esc(r.titre)}</p>
      ${r.temps.total ? `<p class="hint">⏱ ${r.temps.total} min · ${r.ingredients.length} ingrédients</p>` : ""}
      <p class="rc-soir-raison">Un souper simple, pour vous donner une idée.</p>
      <div class="rc-soir-btns"><button class="btn" type="button" data-rc-onfait="${esc(r.id)}">Choisir</button>${S0.length > 1 ? `<button class="btn ghost" type="button" data-rc-autre="${esc(r.id)}">Changer</button>` : ""}</div>
      <p class="hint"><button class="link" type="button" data-rc-inventaire>Noter</button> (facultatif) : elle choisira selon vos ingrédients.</p></div>`);
    }
    let x = L.find((i) => !S.vues.includes(i.r.id)); if (!x) { S.vues = []; x = L[0]; }
    const r = x.r, base = x.a.etats.filter((i) => i.e === "base").map((i) => i.i.libelle.toLowerCase());
    return boite(`<img src="${illus(r)}" alt="Illustration" width="800" height="500"><div class="rc-soir-txt" aria-live="polite"><h3 id="rc-soir-h">Ce soir, Catherine a trouvé</h3>
      <p class="rc-soir-titre">${esc(r.titre)}</p>
      ${r.temps.total ? `<p class="hint">⏱ ${r.temps.total} min</p>` : ""}
      <p class="rc-soir-raison">${esc(raisonDuSoir(x))}</p>
      <p><b>Vous avez ${x.ok} ingrédient${x.ok > 1 ? "s" : ""} sur ${x.sur}</b>${x.a.verif.length ? `, ${x.a.verif.length} à vérifier` : ""}.${base.length ? ` <span class="hint">De base : ${esc(base.join(", "))}.</span>` : ""}</p>
      <div class="rc-soir-btns"><button class="btn" type="button" data-rc-onfait="${esc(r.id)}">Choisir</button>${L.length > 1 ? `<button class="btn ghost" type="button" data-rc-autre="${esc(r.id)}">Changer</button>` : ""}</div></div>`);
  }

  // Mon carnet : seulement les favoris (Francois, 18 décembre 2026 : « c'est seulement quand je choisis Favori qu'elle va dans Mon carnet »)
  const dansLivre = (id) => !S.livre || (S.livre === "carnet" ? favoris.has(id) : (dans.get(S.livre) || new Set()).has(id));
  function vueLivres() {
    const esc = ctx.esc, nb = (id) => id === "carnet" ? favoris.size : (dans.get(id) || new Set()).size;
    const puce = (id, nom) => `<button class="rc-puce" type="button" data-rc-livre="${id}" aria-pressed="${(S.livre || "") === id}">${nom}${id ? ` <small>${nb(id)}</small>` : ""}</button>`;
    const choisi = livres.find((l) => l.id === S.livre);
    return `<h2 class="rc-livres-titre">Livres de recettes</h2>
      <div class="rc-puces rc-livres" role="group" aria-label="Livre de recettes">${puce("", "Toutes")}${livres.map((l) => puce(l.id, esc(l.nom))).join("")}<button class="rc-puce rc-livre-plus" type="button" data-rc-livre-nouveau>＋ Livre</button></div>
      ${S.nouveauLivre ? `<form class="add rc-livre-form" data-rc-livre-form><input id="rc-livre-nom" maxlength="40" placeholder="Nom du livre (ex. Noël, Soupers rapides)" aria-label="Nom du livre" autocomplete="off"><button class="btn" type="submit">Créer</button><button class="btn ghost" type="button" data-rc-livre-annuler>Annuler</button></form>` : ""}
      ${choisi ? `<p class="hint rc-livre-aide">Ajoutez une recette à « ${esc(choisi.nom)} » depuis sa fiche. <button class="link danger-txt" type="button" data-rc-livre-suppr="${choisi.id}">Supprimer</button></p>` : S.livre === "carnet" && !favoris.size ? `<p class="hint rc-livre-aide">Touchez ☆ Favori sur une recette pour la mettre ici.</p>` : ""}`;
  }
  // Dans la fiche : à quels livres appartient la recette (un toucher l'ajoute ou la retire)
  function vueDansLivres(r) {
    const esc = ctx.esc;
    if (!livres.length) return "";
    return `<div class="rc-dans" role="group" aria-label="Livres de recettes"><span class="hint">Livre :</span>${livres.map((l) => { const on = (dans.get(l.id) || new Set()).has(r.id);
      return `<button class="rc-puce" type="button" data-rc-dans="${l.id}" aria-pressed="${on}">${on ? "✓ " : ""}${esc(l.nom)}</button>`; }).join("")}</div>`;
  }
  async function creerLivre(nom) {
    nom = String(nom || "").trim().slice(0, 40); if (!nom) return;
    if (livres.some((l) => l.nom.toLowerCase() === nom.toLowerCase())) { ctx.status("Ce livre existe déjà."); return; }
    const { data, error } = await ctx.sb.from("recettes_livres").insert({ nom }).select("id, nom").single();
    if (error || !data) { ctx.status("Le livre n'a pas été créé. Réessayez."); return; }
    livres.push(data); S.nouveauLivre = false;
    if (S.ecran === "fiche" && S.id) { await basculerDans(data.id); return; }
    S.livre = data.id; afficher(); ctx.status(`Livre « ${nom} » créé. Ajoutez-y des recettes depuis leur fiche.`);
  }
  async function basculerDans(livreId) {
    const id = S.id, set = dans.get(livreId) || new Set(), avait = set.has(id); dans.set(livreId, set);
    if (avait) set.delete(id); else set.add(id);
    afficher();
    const { error } = avait ? await ctx.sb.from("recettes_livre_items").delete().eq("livre_id", livreId).eq("recette_id", id)
      : await ctx.sb.from("recettes_livre_items").upsert({ livre_id: livreId, recette_id: id }, { onConflict: "livre_id,recette_id", ignoreDuplicates: true });
    if (error) { if (avait) set.add(id); else set.delete(id); afficher(); ctx.status("Le livre n'a pas été mis à jour. Réessayez."); return; }
    const l = livres.find((x) => x.id === livreId); ctx.status(avait ? `Retirée de « ${l.nom} ».` : `Ajoutée à « ${l.nom} ».`);
  }
  const mesRecettes = () => catalogue.filter((r) => favoris.has(r.id));
  function vueMes(maison) {
    const fs = mesRecettes();
    return `<div class="rc-tete"><button class="link" type="button" data-rc-retour>← Recette</button><button class="btn" type="button" data-rc-ajout>＋ Ajouter</button></div><h2>Mon carnet</h2>
      <p class="hint">Vos recettes favorites : tout le foyer les voit.</p>
      ${fs.length ? `<ul class="rc-res">${fs.map((r) => carte(r, analyse(r, maison))).join("")}</ul>` : `<div class="rc-vide"><p>Touchez ☆ sur une recette pour la garder ici, ou ajoutez la vôtre.</p></div>`}`;
  }

  // ---------- Ajouter une recette : une page web, des photos ou à la main. Rien n'est gardé avant « Garder ».
  function vueAjout() {
    const L = S.lecture;
    return `<div class="rc-tete"><button class="link" type="button" data-rc-annuler>← Retour</button></div><h2>Ajouter</h2>
      ${L ? `<div class="rc-ecrit" aria-hidden="true"><img class="rc-ecrit-cath" src="https://compte.letabli.ai/personnages/catherine.webp" alt="" width="96" height="96">
        <svg class="rc-ecrit-livre" viewBox="0 0 220 140" width="220" height="140"><path d="M10 22 Q60 8 110 22 Q160 8 210 22 V128 Q160 114 110 128 Q60 114 10 128 Z" fill="#fff" stroke="#55602A" stroke-width="3"/><path d="M110 22 V128" stroke="#55602A" stroke-width="2"/>
          <text x="60" y="42" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="800" font-size="12" fill="#55602A">Recette</text>
          ${[0, 1, 2, 3].map((k) => `<path class="rc-ecrit-l l${k}" d="M${k < 2 ? 24 : 124} ${k % 2 ? 84 : 62} h72" stroke="#8a8170" stroke-width="3" stroke-linecap="round" fill="none"/>`).join("")}
          <path class="rc-ecrit-l l4" d="M24 104 h50" stroke="#8a8170" stroke-width="3" stroke-linecap="round" fill="none"/>
          <g class="rc-ecrit-plume"><path d="M0 0 L22 -22 L26 -18 L4 4 Z" fill="#D9662F"/><path d="M0 0 L4 4 L-2 6 Z" fill="#1D1B18"/></g></svg></div>
      <div class="rc-vide" role="status"><p><b>${L === "web" ? "Catherine lit la page…" : L === "envoi" ? "Catherine prépare la recette reçue…" : "Catherine lit votre fichier…"}</b></p><p class="hint">Quelques secondes.</p></div>` : `
      ${S.erreur ? `<p class="rc-erreur" role="alert">${ctx.esc(S.erreur)}</p>` : ""}
      <div class="rc-ajout">
        <section><h3>Depuis le web</h3><p class="hint">Collez l'adresse de la page où se trouve la recette.</p>
          <div class="rc-lien"><input id="rc-url" type="url" inputmode="url" placeholder="https://…" aria-label="Adresse de la recette" autocomplete="off" value="${ctx.esc(S.url || "")}"><button class="btn" type="button" data-rc-lire-web>Lire</button></div></section>
        <section><h3>Depuis une photo</h3><p class="hint">Un livre, une fiche de grand-maman, une capture d'écran : jusqu'à 4 photos.</p>
          <button class="btn" type="button" data-rc-photos>Choisir</button><input id="rc-fichiers" type="file" accept="image/*" multiple hidden></section>
        <section><h3>À la main</h3><p class="hint">Écrivez vous-même les ingrédients et les étapes.</p>
          <button class="btn ghost" type="button" data-rc-ecrire>Écrire</button></section>
      </div>`}`;
  }
  async function lire(quoi, corps) {
    S.lecture = quoi; S.erreur = ""; S.ecran = "ajout"; await afficher();
    const jeton = (S.jeton = {}); // si la personne quitte pendant la lecture, on ne la ramène pas de force
    let d = null;
    try { const b = await corps(); const { data, error } = await ctx.sb.functions.invoke("importer-recette", { body: b }); d = error ? null : data; } catch (e) { console.error(e); }
    if (S.jeton !== jeton) return;
    S.lecture = "";
    if (!d || !d.recette) { S.erreur = (d && d.erreur) || "La lecture n'a pas fonctionné. Réessayez dans un instant."; S.ecran = "biblio"; S.webOuvert = quoi === "web"; return afficher(); }
    S.url = "";
    aller("editer", { brouillon: { ...d.recette, source: d.source || null, rangee: null, lue: true, envoi: quoi === "envoi" ? S.envoi : null } });
  }
  const nombre = (v) => { const x = parseFloat(String(v == null ? "" : v).replace(",", ".")); return isFinite(x) && x > 0 ? x : null; };
  const partiesB = (b) => [...new Set(b.ingredients.map((i) => i.partie || "").concat(b.etapes_parties).filter(Boolean))];
  // L'éditeur, une partie à la fois : la recette principale (sans titre), puis chaque partie avec son nom, ses ingrédients et ses étapes
  function vueEditerParties(b, val) {
    const esc = ctx.esc;
    if (!b.etapes_parties || b.etapes_parties.length !== b.etapes.length) b.etapes_parties = b.etapes.map((x, k) => (b.etapes_parties || [])[k] || "");
    if (!b.etapes.length) { b.etapes.push(""); b.etapes_parties.push(""); }
    const ingRang = (i, k) => `<div class="rc-ed-ing"><input data-ed-i="${k}" data-c="quantite" inputmode="decimal" aria-label="Quantité" value="${val(i.quantite)}"><input data-ed-i="${k}" data-c="unite" maxlength="30" aria-label="Unité" value="${esc(i.unite || "")}"><input data-ed-i="${k}" data-c="libelle" maxlength="200" aria-label="Ingrédient" value="${esc(i.libelle + (i.preparation ? ", " + i.preparation : ""))}"><button class="rc-x" type="button" data-rc-ing-x="${k}" aria-label="Retirer cet ingrédient">✕</button></div>`;
    const etRang = (x, k) => `<li class="rc-ed-etape"><span class="rc-num" aria-hidden="true">${k + 1}</span><textarea data-ed-e="${k}" rows="${Math.min(8, Math.max(2, Math.ceil(String(x).length / 70)))}" aria-label="Étape ${k + 1}">${esc(x)}</textarea><button class="rc-x" type="button" data-rc-etape-x="${k}" aria-label="Retirer l'étape ${k + 1}">✕</button></li>`;
    const bloc = (p) => {
      const ings = b.ingredients.map((i, k) => ((i.partie || "") === p ? ingRang(i, k) : "")).join("");
      const ets = b.etapes.map((x, k) => (b.etapes_parties[k] === p ? etRang(x, k) : "")).join("");
      return `<div class="rc-ed-partie">${!p && partiesB(b).length ? `<h4 class="rc-partie">Plat principal</h4>` : ""}${p ? `<label class="rc-ed-partie-nom"><span>Partie (une recette en soi, ex. Gratin dauphinois)</span><input data-ed-partie="${esc(p)}" maxlength="60" value="${esc(p)}"></label>` : ""}
        <h3>Ingrédient</h3><span class="rc-et">Quantité, unité, ingrédient</span>${ings}
        <button class="link" type="button" data-rc-ing-plus data-partie="${esc(p)}">＋ Un ingrédient</button>
        <h3>Étape</h3>${ets ? `<ol class="rc-ed-etapes">${ets}</ol>` : ""}
        <button class="link" type="button" data-rc-etape-plus data-partie="${esc(p)}">＋ Une étape</button></div>`;
    };
    return ["", ...partiesB(b)].map(bloc).join("") + `<button class="btn ghost rc-ed-partie-plus" type="button" data-rc-partie-plus>＋ Une partie</button>`;
  }
  function vueEditer() {
    const esc = ctx.esc, b = S.brouillon; if (!b) { S.ecran = "biblio"; setTimeout(afficher, 0); return ""; }
    const val = (x) => esc(x == null ? "" : String(x).replace(".", ","));
    return `<div class="rc-tete"><button class="link" type="button" data-rc-annuler>← Retour</button></div><h2>${b.rangee ? "Modifier la recette" : b.lue ? "Vérifiez la recette" : "Votre recette"}</h2>
      ${b.lue ? '<p class="hint">Catherine peut se tromper : corrigez ce qui doit l\'être, puis gardez-la.</p>' : ""}
      <div class="rc-ed">
        <label><span>Nom de la recette</span><input data-ed="titre" maxlength="120" value="${esc(b.titre || "")}"></label>
        <div class="rc-ed-nb"><label><span>Portions</span><input data-ed="portions" inputmode="numeric" value="${val(b.portions)}"></label>
          <label><span>Préparation (min)</span><input data-ed="preparation" inputmode="numeric" value="${val(b.temps.preparation || "")}"></label>
          <label><span>Cuisson (min)</span><input data-ed="cuisson" inputmode="numeric" value="${val(b.temps.cuisson || "")}"></label></div>
        <label class="rc-ed-vege"><input type="checkbox" data-ed="vegetarien" ${b.vegetarien ? "checked" : ""}><span>Végétarienne</span></label>
        ${vueEditerParties(b, val)}
        ${S.erreur ? `<p class="rc-erreur" role="alert">${esc(S.erreur)}</p>` : ""}
        <div class="row-actions"><button class="btn" type="button" data-rc-garder>Garder</button><button class="link" type="button" data-rc-annuler>Annuler</button></div>
      </div>`;
  }
  async function garder() {
    const b = S.brouillon, ings = b.ingredients.filter((i) => i.libelle.trim());
    const titre = String(b.titre || "").trim();
    if (!titre || !ings.length) { S.erreur = !titre ? "Donnez un nom à la recette." : "Ajoutez au moins un ingrédient."; return afficher(); }
    const garde = b.etapes.map((e, k) => [e.trim(), (b.etapes_parties || [])[k] || ""]).filter(([e]) => e);
    const fiche = { titre, portions: Math.min(48, Math.max(1, Math.round(nombre(b.portions) || 4))), temps: { preparation: Math.round(nombre(b.temps.preparation) || 0), cuisson: Math.round(nombre(b.temps.cuisson) || 0) }, vegetarien: !!b.vegetarien,
      ingredients: ings.map((i) => ({ libelle: i.libelle.trim(), quantite: nombre(i.quantite), unite: String(i.unite || "").trim(), preparation: i.preparation || "", facultatif: !!i.facultatif, ...(i.partie ? { partie: String(i.partie).trim() } : {}) })), etapes: garde.map(([e]) => e),
      ...(garde.some(([, p]) => p) ? { etapes_parties: garde.map(([, p]) => p.trim()) } : {}),
      ...(b.rangee && (perso.find((x) => x.rangee === b.rangee) || {}).liens ? { liens: perso.find((x) => x.rangee === b.rangee).liens } : {}) };
    const t = ctx.sb.from("recettes_foyer"), q = b.rangee ? t.update({ fiche }).eq("id", b.rangee) : t.insert({ fiche, source: b.source });
    const { data, error } = await q.select("id, fiche, source, cree").single();
    if (error || !data) { S.erreur = "La recette n'a pas été gardée. Réessayez."; return afficher(); }
    const r = versFiche(data); perso = [r].concat(perso.filter((x) => x.id !== r.id)); assembler();
    // Une recette reçue par courriel : le foyer l'a acceptée (elle sort de la carte « Recette reçue par courriel »)
    if (b.envoi) { try { await ctx.sb.rpc("decider_recette_envoyee", { p_id: b.envoi, p_decision: "garde" }); } catch (e) { /* rien */ } if (ctx.surEnvoi) ctx.surEnvoi(); }
    S.brouillon = null; S.erreur = ""; ouvrirFiche(r.id); ctx.status("Gardée avec les recettes, pour tout le foyer. Touchez « ＋ Livre » pour la ranger dans un livre.");
  }
  async function supprimer(r) {
    if (!confirm(`Supprimer « ${r.titre} » pour tout le foyer? On ne pourra pas la reprendre.`)) return;
    const { error } = await ctx.sb.from("recettes_foyer").delete().eq("id", r.rangee);
    if (error) return ctx.status("La recette n'a pas été supprimée. Réessayez.");
    perso = perso.filter((x) => x.id !== r.id); assembler(); aller("biblio"); ctx.status("Recette supprimée.");
  }

  // « ? » et « ⇄ » d'un ingrédient (Francois, 18 décembre 2026) : la photo et la description, ou par quoi le remplacer.
  // Catherine prépare la fiche une seule fois par ingrédient, pour tous les foyers (fonction ingredient-info).
  const infos = new Map();
  async function chargerInfo(nom) {
    const k = nom.toLowerCase().trim(); if (infos.has(k)) return;
    infos.set(k, { attente: true });
    let d = null;
    try { const { data, error } = await ctx.sb.functions.invoke("ingredient-info", { body: { nom } }); d = error ? null : data; } catch (e) { console.error(e); }
    infos.set(k, d && !d.erreur ? d : { erreur: (d && d.erreur) || "Catherine n'a pas pu répondre. Réessayez dans un instant." });
    if (S.info && S.ecran === "fiche") afficher();
  }
  function vueInfo(r, i) {
    if (!S.info || S.info.id !== i.id || S.info.rid !== r.id) return "";
    const esc = ctx.esc, d = infos.get(i.libelle.toLowerCase().trim()) || { attente: true };
    const fermer = `<button class="rc-x rc-info-x" type="button" data-rc-info-fermer aria-label="Fermer">✕</button>`;
    if (d.attente) return `<span class="rc-info" role="status">${fermer}<span class="hint">Catherine regarde…</span></span>`;
    if (S.info.quoi === "quoi") {
      if (d.erreur) return `<span class="rc-info">${fermer}<span class="hint">${esc(d.erreur)}</span></span>`;
      return `<span class="rc-info rc-info-quoi">${fermer}${d.image ? `<img src="${esc(d.image)}" alt="${esc(i.libelle)}" loading="lazy" referrerpolicy="no-referrer">` : ""}
        <span><b>${esc(i.libelle)}</b><span>${esc(d.description)}</span>${d.image_source ? `<small>Photo : <a href="${esc(d.image_source)}" target="_blank" rel="noopener noreferrer">Wikipédia</a></small>` : ""}</span></span>`;
    }
    const propres = r.substitutions.filter((s) => s.remplace === i.id);
    const sub = S.subs[r.id + ":" + i.id];
    const deRecette = propres.map((s) => `<li><button class="rc-sub" type="button" data-rc-sub="${esc(i.id)}" data-par="${esc(s.par)}" aria-pressed="${sub === s.par}">${esc(s.par)}</button>${s.note ? `<small>${esc(s.note)}</small>` : ""}</li>`).join("");
    const deCatherine = (d.remplacements || []).filter((x) => !propres.some((s) => s.par.toLowerCase() === x.par.toLowerCase()))
      .map((x) => `<li><b>${esc(x.par)}</b>${x.note ? `<small>${esc(x.note)}</small>` : ""}</li>`).join("");
    return `<span class="rc-info rc-info-remp">${fermer}<b>Par quoi remplacer ${esc(i.libelle.toLowerCase())}?</b>
      ${deRecette || deCatherine ? `<ul>${deRecette}${deCatherine}</ul>` : `<span class="hint">${d.erreur ? esc(d.erreur) : "Pas de bon remplacement pour celui-là."}</span>`}</span>`;
  }

  // Les étapes en barres (Francois, 18 décembre 2026 : « des barres qu'on peut faire disparaître quand terminé »)
  // Parties d'une recette (Francois, 19 décembre 2026 : « des sous-sections qui sont des recettes en soi, comme le gratin
  // dauphinois dans le magret de canard ») : chaque ingrédient et chaque étape peut porter une partie (« Gratin dauphinois »).
  const partiesDe = (r) => [...new Set(r.ingredients.map((i) => i.partie || "").concat(r.etapes_parties || []).filter(Boolean))];
  function vuePartiesChoix(r) {
    const p = partiesDe(r); if (!p.length) return "";
    const choisie = (S.partie || {})[r.id] || "";
    return `<div class="rc-puces rc-parties" role="group" aria-label="Partie de la recette"><button class="rc-puce" type="button" data-rc-partie="" aria-pressed="${!choisie}">Tout</button>${p.map((x) => `<button class="rc-puce" type="button" data-rc-partie="${ctx.esc(x)}" aria-pressed="${choisie === x}">${ctx.esc(x)}</button>`).join("")}</div>`;
  }
  // Regroupe des éléments (indices) par partie : sans partie d'abord, puis chaque partie sous son titre; la partie choisie seule
  function groupes(r, partiesDesItems, html, enveloppe) {
    const p = partiesDe(r), choisie = (S.partie || {})[r.id] || "";
    if (!p.length) return enveloppe(partiesDesItems.map((x, k) => html(k)).join(""));
    return ["", ...p].filter((x) => !choisie || x === choisie).map((x) => {
      let n = 0; const h = partiesDesItems.map((y, k) => (y === x ? html(k, ++n) : "")).join(""); if (!h) return "";
      return `<h4 class="rc-partie">${ctx.esc(x || "Plat principal")}</h4>` + enveloppe(h);
    }).join("");
  }
  const etapeLi = (x, k, n = k + 1) => `<li><button type="button" class="rc-etape" data-rc-etape-faite="${k}" aria-label="Étape ${n} terminée"><span class="rc-num" aria-hidden="true">${n}</span><span>${ctx.esc(x)}</span><span class="rc-etape-ok" aria-hidden="true">✓</span></button></li>`;
  function vueEtapes(r) {
    const esc = ctx.esc, faites = new Set((S.faites || {})[r.id] || []), reste = r.etapes.map((x, k) => [x, k]).filter(([, k]) => !faites.has(k));
    return `<h3>Étape</h3>${faites.size ? `<p class="hint rc-etapes-fait">${faites.size} sur ${r.etapes.length} terminée${faites.size > 1 ? "s" : ""} · <button class="link" type="button" data-rc-etapes-revoir>Réafficher</button></p>` : `<p class="hint">Touchez une étape quand elle est terminée.</p>`}
      ${reste.length ? groupes(r, r.etapes.map((x, k) => (r.etapes_parties || [])[k] || ""), (k, n) => (faites.has(k) ? "" : etapeLi(r.etapes[k], k, n)), (h) => `<ol class="rc-etapes">${h}</ol>`) : `<p class="rc-etapes-fin">Toutes les étapes sont terminées. Bon appétit!</p>`}`;
  }
  function vueFiche(maison) {
    const esc = ctx.esc, r = catalogue.find((x) => x.id === S.id); if (!r) { S.ecran = "biblio"; return vueBiblio(maison); }
    const a = analyse(r, maison), fav = favoris.has(r.id);
    const TXT = { ok: "À la maison", verifier: "À vérifier", manque: "À acheter", base: "De base : vérifiez qu'il vous en reste", neutre: "" };
    const ing = a.etats.map(({ i, e, p }) => {
      const sub = S.subs[r.id + ":" + i.id], subs = r.substitutions.filter((s) => s.remplace === i.id);
      const note = e === "verifier" && p ? `À vérifier : vous avez « ${p.nom} »${passeDate(p) ? ", passé date" : ""}` : e === "neutre" && i.facultatif ? "Facultatif" : TXT[e];
      const boutons = sub ? `<button class="rc-sub" type="button" data-rc-sub="${esc(i.id)}" data-par="">Revenir à : ${esc(i.libelle.toLowerCase())}</button>`
        : (e === "manque" || e === "verifier") ? subs.map((s) => `<button class="rc-sub" type="button" data-rc-sub="${esc(i.id)}" data-par="${esc(s.par)}">Remplacer par ${esc(s.par.toLowerCase())}${s.note ? " · " + esc(s.note.toLowerCase().replace(/\.$/, "")) : ""}</button>`).join("") : "";
      return `<li class="rc-ing"><span class="rc-etat ${e === "base" ? "neutre" : e}" aria-hidden="true">${{ ok: "✓", verifier: "?", manque: "✕", base: "·", neutre: "·" }[e]}</span>
        <span><b>${esc(qte(i, r))}</b> ${sub ? `<s>${esc(i.libelle)}</s> ${esc(sub)}` : esc(i.libelle)}${i.preparation ? ", " + esc(prepa(i.preparation, r)) : ""}
        ${note || i.deja_cuit ? `<small>${esc(note)}${i.deja_cuit ? (note ? " · " : "") + "restant déjà cuit" : ""}</small>` : ""}${boutons ? `<span class="rc-subs">${boutons}</span>` : ""}${vueInfo(r, i)}</span>
        <span class="rc-ing-aide"><button type="button" class="rc-aide" data-rc-info="${esc(i.id)}" data-quoi="quoi" aria-pressed="${S.info && S.info.id === i.id && S.info.quoi === "quoi"}" aria-label="C'est quoi, ${esc(i.libelle)}?" title="C'est quoi?">?</button><button type="button" class="rc-aide" data-rc-info="${esc(i.id)}" data-quoi="remplacer" aria-pressed="${S.info && S.info.id === i.id && S.info.quoi === "remplacer"}" aria-label="Par quoi remplacer ${esc(i.libelle)}?" title="Par quoi le remplacer?">⇄</button></span></li>`;
    });
    const nb = a.manque.length;
    return `<div class="rc-tete"><button class="link" type="button" data-rc-retour>← Recette</button></div>
      <h2 class="rc-titre">${esc(r.titre)}</h2>
      <p class="hint">${[r.temps.total ? `${r.temps.total} min (préparation ${r.temps.preparation}, cuisson ${r.temps.cuisson})` : "", r.etiquettes.includes("vegetarien") ? "végétarien" : ""].filter(Boolean).join(" · ")}</p>
      <div>${a.raisons.map(([c, t]) => `<span class="rc-chip ${c}">${esc(t)}</span>`).join("")}</div>
      <div class="rc-actions">
        <div class="rc-port" role="group" aria-label="Portions"><button type="button" data-rc-port="${r.perso ? -1 : -2}" aria-label="Une portion de moins">−</button><b>${S.portions} portion${S.portions > 1 ? "s" : ""}</b><button type="button" data-rc-port="${r.perso ? 1 : 2}" aria-label="Une portion de plus">+</button></div>
        <button class="rc-fav" type="button" data-rc-livre-nouveau>＋ Livre</button></div>
      ${S.nouveauLivre ? `<form class="add rc-livre-form" data-rc-livre-form><input id="rc-livre-nom" maxlength="40" placeholder="Nom du livre (ex. Noël, Soupers rapides)" aria-label="Nom du livre" autocomplete="off"><button class="btn" type="submit">Créer</button><button class="btn ghost" type="button" data-rc-livre-annuler>Annuler</button></form>` : ""}
      ${vueDansLivres(r)}
      ${S.portions > 2 && r.pour_doubler ? `<p class="mix rc-doubler">💡 ${esc(r.pour_doubler)}</p>` : ""}
      ${vueLiens(r)}${vuePartiesChoix(r)}
      <h3>Ingrédient</h3>${groupes(r, r.ingredients.map((i) => i.partie || ""), (k) => ing[k], (h) => `<ul class="list rc-ings">${h}</ul>`)}
      <div class="row-actions"><button class="btn" type="button" data-rc-manque ${nb ? "" : "disabled"}>${nb ? `🛒 Ajouter ce qui manque à la liste (${nb})` : a.verif.length ? "Vérifiez ce que vous avez" : "Rien à acheter"}</button>
        <button class="btn ghost" type="button" data-rc-cuisine>🍳 Cuisiner</button></div>
      ${vueCuisine(r)}
      ${vueEtapes(r)}
      ${r.perso ? `${/^https?:\/\//i.test(r.provenance.source) ? `<p class="hint rc-source">Tirée de <a href="${esc(r.provenance.source)}" target="_blank" rel="noopener noreferrer">${esc(r.provenance.source.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0])}</a></p>` : ""}
        <div class="row-actions"><button class="btn ghost" type="button" data-rc-modifier>✎ Modifier</button><button class="link danger-txt" type="button" data-rc-supprimer>Supprimer</button></div>` : `<p class="hint">${esc(r.provenance.source)}.</p>`}`;
  }

  // Sous les boutons : la note à donner juste après « On l'a cuisiné », puis l'historique du foyer pour cette recette
  function vueCuisine(r) {
    const esc = ctx.esc, h = historique(r.id), e = S.noter && journal.find((x) => x.id === S.noter);
    const noter = e ? `<div class="rc-noter" role="group" aria-label="Votre note">
        <p><b>C'est noté pour aujourd'hui.</b> Comment c'était?</p>
        <div class="rc-etoiles">${[1, 2, 3, 4, 5].map((k) => `<button type="button" data-rc-note="${k}" aria-label="${k} étoile${k > 1 ? "s" : ""}" aria-pressed="${(e.note || 0) >= k}">★</button>`).join("")}</div>
        <label class="hint" for="rc-comm">Un mot pour la prochaine fois (facultatif)</label>
        <div class="rc-comm"><input id="rc-comm" type="text" maxlength="500" placeholder="ex. moins de sel, doubler la sauce" value="${esc(e.commentaire || "")}">
        <button class="btn" type="button" data-rc-fini>Terminé</button></div>
        <button class="link" type="button" data-rc-effacer="${esc(e.id)}">Annuler, on ne l'a pas fait</button></div>` : "";
    if (!h.n) return noter + vueRetrait();
    return `${noter}${vueRetrait()}<h3>Dans votre foyer</h3><p class="hint">${esc(resume(h))}</p>
      <ul class="list rc-histo">${h.es.slice(0, 8).map((x) => `<li><span><b>${esc(jourLocal(x.jour).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }))}</b> · ${esc(nomMembre(x.membre_id))}
        ${x.note ? `<span class="rc-note" aria-label="${x.note} sur 5">${"★".repeat(x.note)}<span class="rc-note-vide">${"★".repeat(5 - x.note)}</span></span>` : ""}
        ${x.commentaire ? `<small>« ${esc(x.commentaire)} »</small>` : ""}</span>
        <button class="rc-x" type="button" data-rc-effacer="${esc(x.id)}" aria-label="Retirer cette fois du journal">✕</button></li>`).join("")}</ul>`;
  }

  // Après « On l'a cuisiné » : les produits de la réserve que la recette a utilisés, avec la quantité à retirer.
  // La réserve se compte en unités de produit (2 poitrines, 1 brocoli); la recette, parfois en cuillères ou en grammes.
  // On propose donc : le nombre de la recette quand elle compte des unités, 0 pour une cuillère d'huile ou une pincée
  // (il en reste), et la personne ajuste avant de confirmer. Rien n'est retiré sans son clic.
  function propositionRetrait(r) {
    const vus = new Set(), lignes = [];
    for (const x of analyse(r, aLaMaison()).etats) {
      if (!x.p || (x.e !== "ok" && x.e !== "verifier") || vus.has(x.p.id)) continue;
      vus.add(x.p.id);
      const max = Number(x.p.stock || 0), parUnite = !x.i.unite && Number(x.i.quantite) > 0;
      const q = x.e === "ok" && parUnite ? Math.min(max, Math.ceil(x.i.quantite * S.portions / portionsDe(r) - 1e-9)) : 0;
      lignes.push({ pid: x.p.id, nom: x.p.nom, lib: libelleDe(r, x.i), q, max });
    }
    return lignes;
  }
  function vueRetrait() {
    const esc = ctx.esc, L = S.retrait;
    if (!L) return "";
    if (L.fait) return `<p class="rc-retrait-ok">✓ ${esc(L.fait)}</p>`;
    if (!L.length) return "";
    return `<div class="rc-retrait" role="group" aria-label="Retirer de la réserve">
      <p><b>Retirer de la réserve?</b> Ajustez ce que la recette a pris, puis confirmez.</p>
      <ul class="list">${L.map((x, k) => `<li><span class="name">${esc(x.nom)}<small class="meta">pour « ${esc(x.lib.toLowerCase())} » · ${ctx.fmtQ(x.max)} en réserve</small></span>
        <span class="stock"><button class="sbtn" type="button" data-rc-ret="${k}" data-d="-1" aria-label="Retirer moins de ${esc(x.nom)}" ${x.q <= 0 ? "disabled" : ""}>−</button>
        <span class="sval" aria-label="À retirer">${ctx.fmtQ(x.q)}</span>
        <button class="sbtn" type="button" data-rc-ret="${k}" data-d="1" aria-label="Retirer plus de ${esc(x.nom)}" ${x.q >= x.max ? "disabled" : ""}>+</button></span></li>`).join("")}</ul>
      <div class="row-actions"><button class="btn" type="button" data-rc-ret-ok ${L.some((x) => x.q > 0) ? "" : "disabled"}>Confirmer</button>
        <button class="link" type="button" data-rc-ret-non>Ne rien retirer</button></div></div>`;
  }
  async function retirer() {
    const L = S.retrait; if (!L) return;
    const pris = L.filter((x) => x.q > 0);
    for (const x of pris) await ctx.consommer(x.pid, x.q);
    S.retrait = { fait: pris.length ? `Réserve à jour : ${pris.map((x) => ctx.fmtQ(x.q) + " " + x.nom.toLowerCase()).join(", ")}.` : "" };
    afficher();
  }

  async function cuisine() {
    const moi = ctx.moi ? ctx.moi() : null;
    // Venait-elle de « Ce soir, Catherine a trouvé », aujourd'hui? (pour savoir si la proposition sert)
    let prop = null; try { prop = JSON.parse(localStorage.getItem("recette-proposee") || "null"); } catch (e) { /* rien */ }
    const ligne = { recette_id: S.id, membre_id: moi ? moi.id : null, jour: aujourdhui() };
    if (prop && prop.id === S.id && prop.jour === ligne.jour) ligne.origine = "proposition";
    const noterFois = (l) => ctx.sb.from("recettes_journal").insert(l).select("id, recette_id, membre_id, jour, note, commentaire, cree").single();
    let { data, error } = await noterFois(ligne);
    if (error && ligne.origine && ["PGRST204", "42703"].includes(error.code)) { delete ligne.origine; ({ data, error } = await noterFois(ligne)); } // base pas encore à jour
    if (error || !data) return ctx.status("Ce n'a pas été noté. Réessayez.");
    journal.unshift(data); S.noter = data.id;
    const rec = catalogue.find((x) => x.id === S.id); S.retrait = rec ? propositionRetrait(rec) : null;
    await afficher();
    const z = document.querySelector(".rc-noter"); if (z) z.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  async function modifier(id, champs) {
    const e = journal.find((x) => x.id === id); if (!e) return;
    const avant = { note: e.note, commentaire: e.commentaire }; Object.assign(e, champs);
    const { error } = await ctx.sb.from("recettes_journal").update(champs).eq("id", id);
    if (error) { Object.assign(e, avant); ctx.status("La note n'a pas été enregistrée. Réessayez."); }
    return !error;
  }
  async function effacer(id) {
    const i = journal.findIndex((x) => x.id === id); if (i < 0) return;
    const [e] = journal.splice(i, 1); if (S.noter === id) S.noter = null; afficher();
    const { error } = await ctx.sb.from("recettes_journal").delete().eq("id", id);
    if (error) { journal.splice(i, 0, e); afficher(); ctx.status("Ce n'a pas été retiré. Réessayez."); } else ctx.status("Retiré du journal.");
  }

  async function afficher() {
    const box = document.getElementById("recettes-corps"); if (!box) return;
    if (!catalogue) { box.innerHTML = '<p class="hint">Chargement des recettes…</p>'; try { await charger(); } catch (e) { box.innerHTML = '<p class="hint">Les recettes n\'ont pas pu être chargées. Vérifiez votre connexion.</p>'; return; } }
    if (!favorisCharges) {
      // Base lente : après une seconde et demie, on montre déjà la bibliothèque, puis on la complète
      const p = chargerFavoris();
      const fini = await Promise.race([p.then(() => true), new Promise((r) => setTimeout(r, 1500, false))]);
      if (!fini) p.then(() => { if (["biblio", "mes", "fiche"].includes(S.ecran)) afficher(); });
    }
    // La carte des recettes reçues ne paraît qu'à l'accueil de Recette : « Accepter » ouvre la préparation en haut de la page (18 décembre 2026 : « il ne se passe rien »)
    const env = document.getElementById("recettes-envoyees"); if (env) env.hidden = S.ecran !== "biblio";
    const maison = aLaMaison();
    box.innerHTML = S.ecran === "fiche" ? vueFiche(maison) : S.ecran === "mes" ? vueMes(maison) : S.ecran === "ajout" && S.lecture ? vueAjout() : S.ecran === "editer" ? vueEditer() : vueBiblio(maison);
  }
  function aller(ecran, extra) { Object.assign(S, { ecran }, extra || {}); afficher().then(() => scrollTo(0, 0)); }

  async function basculerFavori() {
    const id = S.id, avait = favoris.has(id);
    if (avait) favoris.delete(id); else favoris.add(id);
    afficher();
    const req = avait ? ctx.sb.from("recettes_favoris").delete().eq("recette_id", id)
      : ctx.sb.from("recettes_favoris").upsert({ recette_id: id }, { onConflict: "foyer_id,recette_id", ignoreDuplicates: true });
    const { error } = await req;
    if (error) { if (avait) favoris.add(id); else favoris.delete(id); afficher(); ctx.status("Le favori n'a pas été enregistré. Réessayez."); }
    else ctx.status(avait ? "Retirée de Mon carnet." : "Ajoutée à Mon carnet, pour tout le foyer.");
  }

  function brancher() {
    const box = document.getElementById("recettes-corps");
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
      if (d.rcOnfait) { try { localStorage.setItem("recette-proposee", JSON.stringify({ id: d.rcOnfait, jour: aujourdhui() })); } catch (e) { /* rien */ } return ouvrirFiche(d.rcOnfait); }
      if (d.rcAutre) { S.vues.push(d.rcAutre); await afficher(); const q = document.querySelector("[data-rc-autre]"); if (q) q.focus({ preventScroll: true }); return; }
      if ("rcInventaire" in d) { ctx.showView("maison"); return scrollTo(0, 0); }
      if (d.rcOuvrir) return ouvrirFiche(d.rcOuvrir);
      if ("rcAjout" in d) { S.webOuvert = true; return aller("biblio", { erreur: "", lecture: "", url: "", brouillon: null }); }
      if ("rcWeb" in d) { S.webOuvert = !S.webOuvert; S.erreur = ""; await afficher(); const u = document.getElementById("rc-url"); if (u) u.focus(); return; }
      if ("rcAnnuler" in d) { const mod = S.brouillon && S.brouillon.rangee, recu = (S.brouillon && S.brouillon.envoi) || S.lecture === "envoi"; S.jeton = null; return aller(mod ? "fiche" : recu ? "biblio" : S.ecran === "editer" ? "ajout" : S.retour === "mes" ? "mes" : "biblio", { brouillon: null, erreur: "", lecture: "" }); }
      if ("rcLireWeb" in d) return lireWeb();
      if ("rcPhotos" in d) return entreeFichiers().click();
      if ("rcEcrire" in d) return aller("editer", { erreur: "", brouillon: { titre: "", portions: 4, temps: { preparation: "", cuisson: "" }, vegetarien: false, ingredients: [1, 2, 3].map(() => ({ libelle: "", quantite: null, unite: "", preparation: "" })), etapes: [], source: null, rangee: null } });
      if ("rcModifier" in d) { const r = perso.find((x) => x.id === S.id) || catalogue.find((x) => x.id === S.id); return aller("editer", { erreur: "", brouillon: { titre: r.titre, portions: r.portions, temps: { ...r.temps }, vegetarien: r.etiquettes.includes("vegetarien"), ingredients: r.ingredients.map((i) => ({ ...i })), etapes: r.etapes.slice(), etapes_parties: r.etapes.map((x, k) => (r.etapes_parties || [])[k] || ""), rangee: r.rangee } }); }
      if ("rcSupprimer" in d) return supprimer(catalogue.find((x) => x.id === S.id));
      if ("rcGarder" in d) { b.disabled = true; return garder(); }
      if (d.rcIngX) { S.brouillon.ingredients.splice(Number(d.rcIngX), 1); return afficher(); }
      if (d.rcEtapeX) { S.brouillon.etapes.splice(Number(d.rcEtapeX), 1); S.brouillon.etapes_parties.splice(Number(d.rcEtapeX), 1); return afficher(); }
      if ("rcEtapePlus" in d) { const B = S.brouillon; B.etapes.push(""); B.etapes_parties.push(d.partie || ""); await afficher(); const t = document.querySelectorAll("[data-ed-e]"); if (t.length) t[t.length - 1].focus(); return; }
      // La fiche : une étape touchée est terminée et disparaît; « Réafficher » les ramène
      if (d.rcEtapeFaite != null) { const f = (S.faites[S.id] = S.faites[S.id] || []); f.push(Number(d.rcEtapeFaite)); return afficher(); }
      if ("rcEtapesRevoir" in d) { delete S.faites[S.id]; return afficher(); }
      if (d.rcLien != null) return lier(d.rcLien, d.vers);
      if (d.rcPartie != null) { S.partie[S.id] = d.rcPartie; return afficher(); }
      if ("rcPartiePlus" in d) { const B = S.brouillon, noms = new Set(partiesB(B)); let n = "Partie " + (noms.size + 1); while (noms.has(n)) n += "+";
        B.ingredients.push({ libelle: "", quantite: null, unite: "", preparation: "", partie: n }); B.etapes.push(""); B.etapes_parties.push(n); await afficher();
        const t = document.querySelectorAll("[data-ed-partie]"); if (t.length) { t[t.length - 1].focus(); t[t.length - 1].select(); } return; }
      if (d.rcInfo) {
        const r = catalogue.find((x) => x.id === S.id), i = r && r.ingredients.find((x) => x.id === d.rcInfo); if (!i) return;
        S.info = S.info && S.info.id === i.id && S.info.quoi === d.quoi ? null : { id: i.id, rid: r.id, quoi: d.quoi };
        if (S.info) chargerInfo(i.libelle);
        return afficher();
      }
      if ("rcInfoFermer" in d) { S.info = null; return afficher(); }
      if ("rcIngPlus" in d) { const B = S.brouillon, k = B.ingredients.length; B.ingredients.push({ libelle: "", quantite: null, unite: "", preparation: "", partie: d.partie || "" }); await afficher(); const q = document.querySelector(`[data-ed-i="${k}"][data-c="quantite"]`); if (q) q.focus(); return; }
      if ("rcCuisine" in d) { b.disabled = true; return cuisine(); }
      if (d.rcNote) { const k = Number(d.rcNote), e = journal.find((x) => x.id === S.noter); if (e && await modifier(e.id, { note: e.note === k ? null : k })) afficher(); return; }
      if ("rcFini" in d) {
        const c = (document.getElementById("rc-comm") || {}).value || "", e = journal.find((x) => x.id === S.noter);
        if (e && c.trim() !== (e.commentaire || "") && !(await modifier(e.id, { commentaire: c.trim().slice(0, 500) || null }))) return;
        S.noter = null; afficher(); return ctx.status("Merci! C'est dans l'historique de la recette.");
      }
      if (d.rcRet) { const x = S.retrait && S.retrait[Number(d.rcRet)]; if (x) { x.q = Math.min(x.max, Math.max(0, x.q + Number(d.d))); afficher(); } return; }
      if ("rcRetOk" in d) { b.disabled = true; return retirer(); }
      if ("rcRetNon" in d) { S.retrait = null; return afficher(); }
      if (d.rcEffacer) return effacer(d.rcEffacer);
      if ("rcMes" in d) { S.livre = null; return aller("biblio"); }
      if (d.rcLivre != null) { S.livre = d.rcLivre || null; return afficher(); }
      if ("rcLivreNouveau" in d) { S.nouveauLivre = !S.nouveauLivre; await afficher(); const i = document.getElementById("rc-livre-nom"); if (i) i.focus(); return; }
      if ("rcLivreAnnuler" in d) { S.nouveauLivre = false; return afficher(); }
      if (d.rcDans) return basculerDans(d.rcDans);
      if (d.rcLivreSuppr) {
        const l = livres.find((x) => x.id === d.rcLivreSuppr); if (!l) return;
        if (!confirm(`Supprimer le livre « ${l.nom} »? Les recettes restent dans Toutes.`)) return;
        const { error } = await ctx.sb.from("recettes_livres").delete().eq("id", l.id);
        if (error) return ctx.status("Le livre n'a pas été supprimé. Réessayez.");
        livres = livres.filter((x) => x.id !== l.id); dans.delete(l.id); S.livre = null; afficher(); return ctx.status("Livre supprimé.");
      }
      if ("rcRetour" in d) return aller("biblio");
      if (d.rcF) { S[d.rcF] = !S[d.rcF]; return afficher(); }
      if (d.rcColl) { S.coll = S.coll === d.rcColl ? null : d.rcColl; return afficher(); }
      if ("rcVider" in d) { Object.assign(S, { f30: false, fveg: false, fai: false, fne: false, fpref: false, coll: null, q: "" }); return afficher(); }
      if (d.rcPort) { const pr = (catalogue.find((x) => x.id === S.id) || {}).perso; S.portions = Math.min(pr ? 48 : 8, Math.max(pr ? 1 : 2, S.portions + Number(d.rcPort))); return afficher(); }
      if ("rcFav" in d) return basculerFavori();
      if (d.rcSub) { const k = S.id + ":" + d.rcSub; if (d.par) S.subs[k] = d.par; else delete S.subs[k]; return afficher(); }
      if ("rcManque" in d) {
        const r = catalogue.find((x) => x.id === S.id), a = analyse(r, aLaMaison());
        const noms = a.manque.map(({ i }) => libelleDe(r, i));
        b.disabled = true;
        const nb = await ctx.ajouterListe(noms);
        ctx.status(nb ? `${nb} ingrédient${nb > 1 ? "s" : ""} ajouté${nb > 1 ? "s" : ""} à « ${ctx.nomListe()} » : ${noms.join(", ").toLowerCase()}.` : "Ces ingrédients sont déjà sur la liste.");
        return afficher();
      }
    });
    function lireWeb() {
      const url = (document.getElementById("rc-url").value || "").trim(); S.url = url;
      if (!url) return document.getElementById("rc-url").focus();
      return lire("web", async () => ({ url }));
    }
    box.addEventListener("submit", (e) => { if (!e.target.closest("[data-rc-livre-form]")) return; e.preventDefault(); creerLivre((document.getElementById("rc-livre-nom") || {}).value); });
    box.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "rc-url") { e.preventDefault(); lireWeb(); } });
    // Le champ de fichiers vit hors de la page Recette : celle-ci se redessine souvent, et un champ remplacé pendant que le choix
    // est ouvert ne prévient plus personne (« Fichier ne fonctionne pas », Francois, 19 décembre 2026). Photos et PDF.
    let champFichiers = null;
    entreeFichiers = () => {
      if (champFichiers) return champFichiers;
      champFichiers = Object.assign(document.createElement("input"), { type: "file", multiple: true, hidden: true, accept: "image/*,application/pdf,.pdf" });
      document.body.appendChild(champFichiers);
      champFichiers.addEventListener("change", (e) => {
        const fs = [...e.target.files].slice(0, 4); e.target.value = ""; if (!fs.length) return;
        const pdf = fs.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name)), img = fs.filter((f) => !pdf.includes(f));
        if (pdf.some((f) => f.size > 10e6)) { S.erreur = "Ce PDF est trop lourd (10 Mo au plus)."; return afficher(); }
        const b64 = (f) => new Promise((ok, non) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = non; r.readAsDataURL(f); });
        lire("photos", async () => ({ images: await Promise.all(img.map(async (f) => (await ctx.shrink(f, 1600)).b64)), pdfs: await Promise.all(pdf.slice(0, 2).map(b64)) }));
      });
      return champFichiers;
    };
    box.addEventListener("input", (e) => {
      // Le formulaire d'une recette : chaque frappe est gardée dans le brouillon, pour survivre à un rafraîchissement
      const c = e.target.dataset, B = S.brouillon;
      if (B && c.ed) {
        const v = e.target.value;
        if (c.ed === "vegetarien") B.vegetarien = e.target.checked; else if (c.ed === "etapes") B.etapes = v.split("\n");
        else if (c.ed === "preparation" || c.ed === "cuisson") B.temps[c.ed] = v; else B[c.ed] = v;
        return;
      }
      if (B && c.edE != null) { B.etapes[Number(c.edE)] = e.target.value; return; }
      if (B && c.edPartie != null) { const avant = c.edPartie, apres = e.target.value.slice(0, 60); if (!apres.trim()) return;
        B.ingredients.forEach((i) => { if ((i.partie || "") === avant) i.partie = apres; }); B.etapes_parties = B.etapes_parties.map((x) => (x === avant ? apres : x)); c.edPartie = apres; return; }
      if (B && c.edI != null) {
        const i = B.ingredients[Number(c.edI)]; if (!i) return;
        if (c.c !== "libelle") i[c.c] = e.target.value;
        else { const [l, ...p] = e.target.value.split(","); i.libelle = l.trim(); i.preparation = p.join(",").trim(); }
        return;
      }
      if (e.target.id !== "rc-q") return;
      S.q = e.target.value; const pos = e.target.selectionStart;
      afficher().then(() => { const q = document.getElementById("rc-q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } });
    });
  }

  window.Recettes = {
    monter(c) { ctx = c; brancher(); },
    ouvrir(id) { if (id) ouvrirFiche(id); else aller("biblio"); },
    // Accepter une recette reçue par courriel : Catherine la met en fiche, la personne la vérifie puis la garde
    lireEnvoi(id) { S.envoi = id; S.ecran = "ajout"; scrollTo(0, 0); return lire("envoi", async () => ({ envoi: id })); },
    rafraichir() { if (document.getElementById("v-recettes") && !document.getElementById("v-recettes").hidden) afficher(); },
    oublierFavoris() { favoris = new Set(); journal = []; perso = []; livres = []; dans = new Map(); assembler(); favorisCharges = false; },
  };
})();
