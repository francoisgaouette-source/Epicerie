(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const cfg = window.EPICERIE_CONFIG || {};
  // « Offrir 60 jours » : retiré tant que tout est gratuit (Francois, 14 décembre 2026). Remettre à true quand l'abonnement reviendra.
  const OFFRIR_60_JOURS = false;
  // Compte HoldingAI : la base du Commis reconnaît le jeton HoldingAI (Third-Party Auth). Plus de connexion propre au Commis.
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { accessToken: async () => (await HoldingAI.jeton()) || null });
  async function sessionHAI() {
    const s = await HoldingAI.session(); if (!s || !s.uid) return null;
    return { user: { id: s.uid, email: s.email || null, phone: s.phone || null, nom: s.nom || "", created_at: null } };
  }
  async function deconnecter() { HoldingAI.deconnexion(); current = null; await onSession(null); }

  const DEFAULT_STORES = ["IGA", "Metro", "Maxi", "Super C", "Provigo"];
  const CATS = ["Fruits et légumes", "Viandes et poissons", "Produits laitiers et œufs", "Boulangerie", "Épicerie sèche",
    "Surgelés", "Boissons", "Collations", "Hygiène et beauté", "Entretien ménager", "Autre"];
  // Ajout simple : « lait 2 % 2 L » → nom « Lait 2 % », format « 2 L » ; la catégorie est devinée d'après le nom
  function separerFormat(txt) {
    const t = String(txt || "").trim().replace(/\s+/g, " ");
    const m = t.match(/\s((?:\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|mg|ml|cl|l|lb|lbs|oz|un|unités?|pqt|sacs?|boîtes?|douz(?:aine)?s?))$/i);
    const nom = (m ? t.slice(0, m.index) : t).trim();
    return { nom: nom ? nom.charAt(0).toUpperCase() + nom.slice(1) : "", format: m ? m[1].replace(/\s*([x×])\s*/i, " x ").replace(/(\d)\s*(?=[a-zA-Zé])/, "$1 ") : "" };
  }
  const MOTS_CAT = [
    ["Fruits et légumes", "pomme banane orange citron lime fraise framboise bleuet raisin melon ananas mangue avocat poire peche prune kiwi tomate laitue salade epinard chou brocoli carotte celeri concombre courgette poivron oignon ail patate champignon persil coriandre basilic fruit legume radis betterave courge asperge haricot"],
    ["Viandes et poissons", "poulet boeuf porc veau agneau dinde jambon bacon saucisse steak viande hache filet poisson saumon thon crevette morue tilapia truite pepperoni salami charcuterie cotelette"],
    ["Produits laitiers et œufs", "lait creme beurre fromage yogourt yaourt oeuf oeufs cheddar mozzarella parmesan feta cottage kefir margarine"],
    ["Boulangerie", "pain baguette bagel croissant muffin tortilla pita brioche gateau tarte biscuit naan"],
    ["Surgelés", "surgele surgeles congele congeles glace frites"],
    ["Boissons", "jus eau the biere vin boisson soda kombucha"],
    ["Collations", "chips croustilles craquelin craquelins chocolat bonbon bonbons noix amande amandes arachides popcorn barre barres granola"],
    ["Hygiène et beauté", "savon shampoing shampooing dentifrice brosse deodorant mouchoir mouchoirs rasoir lotion couche couches papier-hygienique"],
    ["Entretien ménager", "detergent lessive javel nettoyant essuie-tout poubelle eponge vaisselle assouplissant aluminium pellicule"],
    ["Épicerie sèche", "sirop pates pate riz farine sucre sel poivre huile vinaigre cereale cereales gruau conserve soupe sauce ketchup moutarde mayonnaise epice epices levure miel confiture lentilles pois quinoa bouillon cafe spaghetti macaroni"],
  ];
  // Expressions qui l'emportent sur les mots seuls (« beurre d'arachide » n'est pas un produit laitier)
  const EXPR_CAT = [["beurre d'arachide", "Épicerie sèche"], ["savon a vaisselle", "Entretien ménager"], ["sirop d'erable", "Épicerie sèche"], ["sirop d erable", "Épicerie sèche"], ["papier hygienique", "Hygiène et beauté"], ["creme glacee", "Surgelés"], ["lait d'amande", "Boissons"], ["lait d'avoine", "Boissons"], ["creme solaire", "Hygiène et beauté"], ["sac a poubelle", "Entretien ménager"], ["sacs a poubelle", "Entretien ménager"], ["pomme de terre", "Fruits et légumes"], ["pommes de terre", "Fruits et légumes"], ["fruits de mer", "Viandes et poissons"], ["pizza", "Surgelés"]];
  function devinerCategorie(nom) {
    const n = " " + String(nom || "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ") + " ";
    for (const [e, cat] of EXPR_CAT) if (n.includes(" " + e)) return cat;
    // Le premier mot reconnu l'emporte : « sauce tomate » → épicerie, « tomates cerises » → légumes
    for (const w of n.trim().split(" ")) {
      const formes = [w, w.replace(/s$/, ""), w.replace(/x$/, "")];
      for (const [cat, mots] of MOTS_CAT) if (formes.some((f) => f.length > 1 && (" " + mots + " ").includes(" " + f + " "))) return cat;
    }
    return "Autre";
  }
  const state = { liste: [], listes: [], lieux: [], inv: [], spec: [], offres: [], offresMasquees: new Set(), prod: [], espaces: [], panier: [], eco: [], attente: [], config: null, membres: [], email: null };
  let openProd = null, search = "", channel = null, filtre = "tous";
  let editListe = null, brouillonListe = null; // article de la liste en cours de correction
  const surveilles = () => state.prod.filter((p) => p.surveiller && dansLieu(p));

  // ---------- utils
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const num = (v) => { if (v == null || v === "") return null; const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null; };
  const money = (n) => (typeof n === "number" && isFinite(n)) ? n.toFixed(2).replace(".", ",") + " $" : "";
  const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  // Message bref en haut de la page : il part tout seul, et quand on change de page. Rouge seulement si quelque chose a échoué.
  let statusLe = 0, statusFin = 0;
  const status = (m) => {
    const el = $("#status"); el.textContent = m || ""; statusLe = Date.now(); clearTimeout(statusFin);
    el.classList.toggle("ok", !/pas été|n'a pas|n'ont pas|Réessayez|impossible|erreur/i.test(m || ""));
    if (m && !/…$/.test(m)) statusFin = setTimeout(() => { el.textContent = ""; }, 8000);
  };
  // Épiceries du lieu ouvert (chaque lieu a les siennes) ; à défaut, celles du foyer
  const lieuCourant = () => state.lieux.find((x) => x.id === idLieu());
  const stores = () => { const l = lieuCourant(); if (l && Array.isArray(l.magasins)) return l.magasins;
    return (state.config && Array.isArray(state.config.magasins) && state.config.magasins.length) ? state.config.magasins : DEFAULT_STORES; };
  async function majMagasins(liste) {
    const l = lieuCourant(); if (!l) return false;
    l.magasins = liste; render();
    const ok = await run(sb.from("lieux").update({ magasins: liste }).eq("id", l.id));
    if (!ok) scheduleReload("lieux"); return ok;
  }
  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
    return isNaN(d) ? esc(iso) : d.toLocaleDateString("fr-CA", { day: "numeric", month: "long" });
  }
  const emptyBox = (t, x) => `<div class="empty"><strong>${t}</strong>${x}</div>`;
  const chiffres = (t) => String(t || "").replace(/\D/g, "");
  const tel10 = (t) => { const d = chiffres(t); return d.length === 11 && d[0] === "1" ? d.slice(1) : d; };
  const fmtTel = (t) => { const d = tel10(t); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}` : (t || ""); };
  const e164 = (t) => { const d = tel10(t); return d.length === 10 ? "+1" + d : ""; };
  const memeContact = (m, id) => !!id && ((m.email && m.email.toLowerCase() === String(id).toLowerCase()) || (m.telephone && chiffres(id).length >= 10 && tel10(m.telephone) === tel10(id)));
  const estMoi = (m) => !!m && ((state.userEmail && m.email && m.email.toLowerCase() === state.userEmail.toLowerCase()) || (state.userPhone && m.telephone && tel10(m.telephone) === tel10(state.userPhone)));
  const nameOf = (par) => {
    if (!par) return "";
    if (par === "catherine") return "Catherine";
    const m = state.membres.find((x) => memeContact(x, par));
    if (m && estMoi(m)) return "toi";
    return (m && m.nom) || "";
  };

  // ---------- photos
  const urls = new Map(); // chemin -> URL signée
  let fetchingUrls = false;
  const photoOf = (item, pm) => item.photo || (pm && (pm.get(norm(item.nom)) || {}).photo) || null;
  async function ensureUrls(paths) {
    const need = [...new Set(paths.filter((p) => p && !urls.has(p)))];
    if (!need.length || fetchingUrls) return;
    fetchingUrls = true;
    try {
      const { data } = await sb.storage.from("photos").createSignedUrls(need, 60 * 60 * 24 * 7);
      (data || []).forEach((d) => { if (d.signedUrl) urls.set(d.path, d.signedUrl); });
      need.forEach((p) => { if (!urls.has(p)) urls.set(p, ""); });
    } catch (e) { console.error(e); }
    fetchingUrls = false;
    render();
  }
  const thumb = (path, alt) => path
    ? `<img class="thumb" src="${esc(urls.get(path) || "")}" alt="${esc(alt)}" data-zoom="${esc(path)}" loading="lazy">`
    : "";

  // Réduit la photo (max 1280 px, JPEG) avant l'envoi
  async function shrink(file, maxPx) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) {
      src = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
    }
    const w = src.width, h = src.height, k = Math.min(1, (maxPx || 1280) / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    const b64 = c.toDataURL("image/jpeg", 0.82).split(",")[1];
    return { blob, b64 };
  }
  async function uploadPhoto(blob, dossier) {
    const path = `${state.foyer ? state.foyer.id + "/" : ""}${dossier ? dossier + "/" : ""}${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    return path;
  }

  // ---------- prices
  function priceAt(p, store) {
    const e = p && p.prix && p.prix[store]; if (!e) return null;
    const sp = num(e.special), reg = num(e.reg);
    if (sp != null && (!e.finSpecial || e.finSpecial >= today())) return { val: sp, special: true, reg, fin: e.finSpecial };
    if (reg != null) return { val: reg, special: false, reg };
    return null;
  }
  // Quand le prix régulier change, on garde l'ancien (regAvant) et la date (regChange) : « a monté » dans la Liste
  function avecAncienPrix(p, store, entree) {
    const ancien = num(p && p.prix && p.prix[store] && p.prix[store].reg);
    if (ancien != null && entree.reg != null && Math.abs(ancien - entree.reg) >= 0.01) return { ...entree, regAvant: ancien, regChange: today() };
    return entree;
  }
  // Le prix régulier a monté dans ce magasin depuis moins de 60 jours : { avant, apres }
  function hausse(p, store) {
    const e = p && p.prix && p.prix[store]; if (!e) return null;
    const av = num(e.regAvant), ap = num(e.reg);
    if (av == null || ap == null || ap <= av || !e.regChange) return null;
    if ((new Date(today()) - new Date(e.regChange)) / 864e5 > 60) return null;
    return { avant: av, apres: ap };
  }
  function bestOf(p) {
    let best = null;
    for (const s of stores()) { const pr = priceAt(p, s); if (pr && (!best || pr.val < best.val)) best = { ...pr, store: s }; }
    return best;
  }
  // Un produit appartient à un ou plusieurs lieux (p.lieux) ; sans lieu inscrit, il est partout
  const dansLieu = (p, lid) => !Array.isArray(p.lieux) || !p.lieux.length || p.lieux.includes(lid || idLieu());
  const prodLieu = () => state.prod.filter((p) => dansLieu(p));
  async function ajouterAuLieu(p, lid) {
    lid = lid || idLieu(); if (!p || !lid || dansLieu(p, lid) && Array.isArray(p.lieux) && p.lieux.length) return true;
    p.lieux = [...new Set([...(Array.isArray(p.lieux) ? p.lieux : []), lid])];
    const { error } = await sb.from("produits").update({ lieux: p.lieux }).eq("id", p.id);
    if (error) { console.error(error); scheduleReload("produits"); return false; }
    return true;
  }
  const prodMap = () => { const m = new Map(); state.prod.forEach((p) => m.set(norm(p.nom), p)); return m; };

  // ---------- tabs
  let view = "accueil"; // l'app s'ouvre toujours sur l'Accueil
  let arriveTour = false; // vient de faire le tour sans compte : on lui montre sa liste avant de demander ses épiceries
  let remettreId = null; // voir questionRemettre (onglet Lieu)
  function showView(v) {
    remettreId = null;
    $("#compte").hidden = true; // Réglages est une page : en choisir une autre le ferme
    if (v !== view && Date.now() - statusLe > 1000) status("");
    if (arriveTour && v !== "liste") { arriveTour = false; setTimeout(verifierEpiceries, 300); }
    // « Gérer les lieux » et « Gérer les rangements » restent cachés, sauf quand on vient d'« Ajouter un rangement »
    document.querySelectorAll("#gerer-lieux, #gerer-espaces").forEach((d) => d.classList.remove("montrer"));
    view = v;
    if (v === "recettes") chargerEnvoyees();
    document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.view === v)));
    document.querySelectorAll(".view").forEach((s) => (s.hidden = s.id !== "v-" + v));
    // Menu latéral (ordinateur) et barre d'onglets du bas (téléphone) : même choix que les onglets
    document.querySelectorAll("[data-nav-view]").forEach((b) => { const on = b.dataset.navView === v; b.classList.toggle("actif", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    document.body.dataset.vue = v;
    if (v === "recettes" && window.Recettes) Recettes.rafraichir();
    if (v === "accueil") { try { chargerPrevisions(); } catch (e) { /* avant le chargement */ } } // ce qu'on vient de noter compte tout de suite
    if (v !== "produits") document.body.classList.remove("ajout-ouvert");
    try { renderMenuLieux(); } catch (e) { /* avant le chargement */ }
    try { localStorage.setItem("vue", v); } catch (e) {}
  }
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showView(t.dataset.view)));
  document.querySelectorAll("[data-nav-view]").forEach((b) => b.addEventListener("click", () => { showView(b.dataset.navView); scrollTo(0, 0); }));
  // Sous « Lieu » dans le menu de gauche : un bouton par lieu (Maison, Chalet…), (le ＋ à côté de « Lieu » en crée un).
  function renderMenuLieux() {
    const box = $("#ml-lieux"); if (!box) return;
    const act = idLieu(), surLieu = view === "maison";
    box.innerHTML = lieuxTries().map((l) => `<button type="button" class="ml-sous${surLieu && l.id === act ? " actif" : ""}" data-ml-lieu="${l.id}">${esc(l.nom)}</button>`).join("");
    // Sous « Mes articles » : les mêmes lieux, pour voir les articles de chacun
    const box2 = $("#ml-art-lieux");
    const box4 = $("#ml-liste-lieux");
    if (box4) box4.innerHTML = lieuxTries().map((l) => `<button type="button" class="ml-sous${view === "liste" && l.id === act ? " actif" : ""}" data-ml-liste-lieu="${l.id}">${esc(l.nom)}</button>`).join("");
    const dl = $("#dl-sp-prod"); if (dl) dl.innerHTML = state.prod.filter((p) => dansLieu(p) && !p.surveiller).map((p) => `<option value="${esc(p.nom)}"></option>`).join("");
    const box3 = $("#ml-spec-lieux");
    if (box3) box3.innerHTML = lieuxTries().map((l) => `<button type="button" class="ml-sous${view === "speciaux" && l.id === act ? " actif" : ""}" data-ml-spec-lieu="${l.id}">${esc(l.nom)}</button>`).join("");
    if (box2) box2.innerHTML = lieuxTries().map((l) => `<button type="button" class="ml-sous${view === "produits" && l.id === act ? " actif" : ""}" data-ml-art-lieu="${l.id}">${esc(l.nom)}</button>`).join("");
  }
  $("#ml-liste-lieux").addEventListener("click", (e) => {
    const l = e.target.closest("[data-ml-liste-lieu]");
    if (l) { showView("liste"); choisirLieu(l.dataset.mlListeLieu); scrollTo(0, 0); }
  });
  // « Ce que vous voulez acheter à bon prix » : les articles choisis (★ sans prix cible), et la liste pour en choisir d'autres
  let spChoixOuvert = false;
  function choixBonPrix() {
    const ici = state.prod.filter((p) => dansLieu(p)).sort((x, y) => norm(x.nom).localeCompare(norm(y.nom)));
    const choisis = ici.filter((p) => p.surveiller && p.prix_cible == null);
    const autres = ici.filter((p) => !p.surveiller);
    return `<div class="sp-choix">
      <div class="sp-choisis">${choisis.length ? choisis.map((p) => `<button class="fchip on" type="button" data-sp-retirer="${p.id}" aria-label="Ne plus surveiller ${esc(p.nom)}">★ ${esc(p.nom)} <span aria-hidden="true">✕</span></button>`).join("") : '<span class="hint">Aucun article choisi pour l\'instant.</span>'}</div>
      <details class="sp-choisir" id="sp-choisir" ${spChoixOuvert ? "open" : ""}><summary>＋ Choisir un article</summary>
        ${autres.length ? `<input type="search" id="in-sp-filtre" class="field" placeholder="Filtrer vos articles" aria-label="Filtrer vos articles" autocomplete="off">
        <div class="sp-cands">${autres.map((p) => `<button class="fchip" type="button" data-sp-choisir="${p.id}" data-nom="${esc(norm(p.nom))}">☆ ${esc(p.nom)}</button>`).join("")}</div>`
          : '<p class="hint">Tous vos articles de ce lieu sont déjà surveillés. Ajoutez-en un nouveau plus haut.</p>'}
      </details></div>`;
  }
  document.addEventListener("toggle", (e) => { if (e.target && e.target.id === "sp-choisir") spChoixOuvert = e.target.open; }, true);
  document.addEventListener("input", (e) => {
    if (e.target.id !== "in-sp-filtre") return;
    const q = norm(e.target.value);
    document.querySelectorAll("[data-sp-choisir]").forEach((b) => { b.hidden = !!q && !b.dataset.nom.includes(q); });
  });
  document.addEventListener("click", async (e) => {
    const c = e.target.closest("[data-sp-choisir]"), x = e.target.closest("[data-sp-retirer]");
    if (!c && !x) return;
    const p = state.prod.find((y) => y.id === (c ? c.dataset.spChoisir : x.dataset.spRetirer)); if (!p) return;
    p.surveiller = !!c; if (c) p.prix_cible = null;
    render();
    await run(sb.from("produits").update(c ? { surveiller: true, prix_cible: null } : { surveiller: false }).eq("id", p.id),
      c ? `★ « ${p.nom} » : Catherine guettera ses rabais chaque jeudi.` : `« ${p.nom} » n'est plus surveillé.`);
  });
  // Mes spéciaux : ajouter un article à surveiller (★), avec un prix cible facultatif; l'article est créé s'il n'existe pas
  document.querySelector("[data-sp-ajout-ouvrir]").addEventListener("click", () => {
    showView("speciaux"); const i = $("#in-sp-nom"); i.scrollIntoView({ block: "center" }); i.focus();
  });
  $("#f-sp-ajout").addEventListener("submit", async (e) => {
    e.preventDefault();
    const brut = $("#in-sp-nom").value.trim(); if (!brut) return;
    const cTxt = $("#in-sp-cible").value.trim(), cible = cTxt ? num(cTxt) : null;
    if (cTxt && !(cible > 0)) { status("Le prix cible doit être un montant, par exemple 8,99."); return; }
    const { nom, format } = separerFormat(brut); if (!nom) return;
    let p = state.prod.find((x) => norm(x.nom) === norm(nom));
    if (p) { if (!dansLieu(p)) await ajouterAuLieu(p); }
    else {
      const row = { nom, format: format || "", categorie: devinerCategorie(nom), lieux: [idLieu()].filter(Boolean) };
      const { data, error } = await sb.from("produits").insert(row).select("*").single();
      if (error || !data) { console.error(error); status("L'article n'a pas pu être ajouté. Réessayez."); return; }
      state.prod.push(data); p = data;
    }
    p.surveiller = true; p.prix_cible = cible;
    $("#in-sp-nom").value = ""; $("#in-sp-cible").value = ""; render();
    await run(sb.from("produits").update({ surveiller: true, prix_cible: cible }).eq("id", p.id),
      cible != null ? `★ « ${p.nom} » : Catherine guettera ses rabais sous ${money(cible)}.` : `★ « ${p.nom} » : Catherine guettera ses rabais chaque jeudi.`);
  });
  $("#ml-spec-lieux").addEventListener("click", (e) => {
    const l = e.target.closest("[data-ml-spec-lieu]");
    if (l) { showView("speciaux"); choisirLieu(l.dataset.mlSpecLieu); scrollTo(0, 0); }
  });
  $("#ml-art-lieux").addEventListener("click", (e) => {
    const l = e.target.closest("[data-ml-art-lieu]");
    if (l) { showView("produits"); choisirLieu(l.dataset.mlArtLieu); scrollTo(0, 0); }
  });
  $("#ml-lieux").addEventListener("click", (e) => {
    const l = e.target.closest("[data-ml-lieu]");
    if (l) { showView("maison"); choisirLieu(l.dataset.mlLieu); scrollTo(0, 0); return; }
    if (e.target.closest("[data-ml-ajout-lieu]")) ouvrirAjoutLieu();
  });
  // Écran Lieu : « Enlever un rangement » montre la liste des rangements, avec ✕ pour en supprimer un
  document.querySelector("[data-enlever-rangement]").addEventListener("click", () => {
    const d = $("#gerer-espaces"); d.classList.add("montrer"); d.open = true; d.scrollIntoView({ block: "start" });
  });
  // Sous « Mes listes » dans le menu de gauche : « Ajouter une liste » ouvre le champ du nom de la nouvelle liste
  document.querySelector("[data-ml-ajout-liste]").addEventListener("click", () => {
    showView("liste"); listeEnEdition = true; renderListes();
    setTimeout(() => { const i = $("#in-nouvelle-liste"); i.scrollIntoView({ block: "center" }); i.focus(); }, 30);
  });
  // Sous « Mes articles » : « Lire une facture » ouvre l'appareil photo (étiquette du champ) et affiche Mes articles, où arrive le panier
  // ---------- Ajouter des articles : facture, photo, nom écrit, ou depuis le web (lien de la page du produit)
  const fermerAjout = () => { $("#ajout-feuille").hidden = true; };
  // Sur ordinateur, le champ d'ajout de Mes articles est caché; on le montre quand la personne choisit la photo ou le nom
  const montrerChampAjout = () => { showView("produits"); document.body.classList.add("ajout-ouvert"); };
  // Le choix « Depuis le web » remplace les quatre façons par ses explications; « Retour » les remontre
  const choixVisibles = (oui) => { document.querySelector("#ajout-feuille .af-grille").hidden = !oui; document.querySelector("#ajout-feuille .af-intro").hidden = !oui; $("#af-web").hidden = oui; };
  function ouvrirAjout() { choixVisibles(true); $("#ajout-feuille").hidden = false; }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-ajout-ouvrir]")) { ouvrirAjout(); return; }
    if (e.target.closest("[data-ajout-fermer]") || e.target === $("#ajout-feuille")) { fermerAjout(); return; }
    if (e.target.closest("[data-ajout-retour]")) { choixVisibles(true); return; }
    const c = e.target.closest("[data-ajout-choix]"); if (!c) return;
    const k = c.dataset.ajoutChoix;
    if (k === "filmer") { fermerAjout(); ouvrirFilmer(); return; }
    if (k === "facture") { showView("produits"); fermerAjout(); return; } // l'étiquette ouvre l'appareil photo
    if (k === "photo") { montrerChampAjout(); fermerAjout(); return; }
    if (k === "nom") { montrerChampAjout(); fermerAjout(); setTimeout(() => { const i = $("#in-pnom"); i.scrollIntoView({ block: "center" }); i.focus(); }, 30); return; }
    if (k === "web") { choixVisibles(false); setTimeout(() => $("#in-ajout-lien").focus(), 30); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#ajout-feuille").hidden) fermerAjout(); });
  // ---------- « Filmer mon garde-manger » (bêta, décision de Francois du 13 décembre 2026)
  // Version simple : choisir le rangement, filmer ~10 s (ou 1 à 5 photos). Le téléphone garde au plus 10 images nettes et
  // différentes (la vidéo ne part jamais); la fonction « filmer » les lit et rend ce qu'elle reconnaît : 🟢 sûr, 🟠 à confirmer.
  // La personne coche, corrige, retire, puis « Ajouter à ce qu'on a ». Un article déjà à la maison n'est jamais augmenté tout seul.
  // Ensuite, un geste mène au souper (le souper relié tient compte de ce qui vient d'être ajouté).
  // Pas encore : dates d'expiration, codes-barres, doublons fins, « refilmer pour mettre à jour ».
  const FILMER_MAX = 10;
  let filmer = { rangement: "frigo", articles: [], fait: false };
  if (cfg.beta) {
    const c = document.querySelector(".af-filmer"); if (c) c.hidden = false;
    const intro = document.querySelector("#ajout-feuille .af-intro"); if (intro) intro.textContent = "Cinq façons, au choix. L'article s'ajoute au lieu ouvert.";
  }
  const fermerFilmer = () => { $("#filmer-feuille").hidden = true; };
  function ouvrirFilmer() {
    filmer = { rangement: filmer.rangement, articles: [], fait: false };
    $("#fi-depart").hidden = false; $("#fi-etat").textContent = ""; $("#fi-resultats").innerHTML = "";
    $("#filmer-feuille").hidden = false;
  }
  // Une image réduite (au plus 1024 px), en JPEG; null si elle est presque noire
  function cadreJpeg(src, w, h) {
    if (!w || !h) return null;
    const k = Math.min(1, 1024 / Math.max(w, h)), c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext("2d"); g.drawImage(src, 0, 0, c.width, c.height);
    // Empreinte 16 × 16 en gris : pour écarter les images noires et celles presque pareilles à la précédente
    const e = document.createElement("canvas"); e.width = 16; e.height = 16;
    const ge = e.getContext("2d"); ge.drawImage(c, 0, 0, 16, 16);
    const px = ge.getImageData(0, 0, 16, 16).data, gris = [];
    for (let i = 0; i < px.length; i += 4) gris.push((px[i] + px[i + 1] + px[i + 2]) / 3);
    const moy = gris.reduce((a, b) => a + b, 0) / gris.length;
    if (moy < 18) return null;
    return { data: c.toDataURL("image/jpeg", 0.72), gris };
  }
  const ecart = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  async function imagesDeVideo(fichier) {
    const url = URL.createObjectURL(fichier);
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "auto"; v.src = url;
    try {
      await new Promise((ok, ko) => { v.onloadeddata = ok; v.onerror = () => ko(new Error("lecture")); setTimeout(() => ko(new Error("delai")), 20000); });
      try { await v.play(); v.pause(); } catch (e) { /* iPhone : certaines vidéos refusent de jouer sans geste; on cherche quand même */ }
      const duree = isFinite(v.duration) && v.duration > 0 ? v.duration : 10;
      const n = Math.min(FILMER_MAX + 4, Math.max(4, Math.round(duree / 0.8)));
      const out = [];
      for (let k = 0; k < n; k++) {
        v.currentTime = Math.min(duree - 0.05, duree * (k + 0.5) / n);
        await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 4000); });
        const c = cadreJpeg(v, v.videoWidth, v.videoHeight);
        if (c && !(out.length && ecart(c.gris, out[out.length - 1].gris) < 6)) out.push(c);
      }
      // Trop d'images : on en garde FILMER_MAX, réparties sur toute la vidéo
      const garde = out.length <= FILMER_MAX ? out : Array.from({ length: FILMER_MAX }, (_, i) => out[Math.round(i * (out.length - 1) / (FILMER_MAX - 1))]);
      return garde.map((x) => x.data);
    } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
  }
  async function imagesDePhotos(fichiers) {
    const out = [];
    for (const f of [...fichiers].slice(0, 5)) {
      try { const b = await createImageBitmap(f); const c = cadreJpeg(b, b.width, b.height); if (c) out.push(c.data); b.close && b.close(); }
      catch (e) { console.error(e); }
    }
    return out;
  }
  async function lireImages(images) {
    if (!images.length) { $("#fi-etat").textContent = "Les images sont trop sombres ou illisibles. Réessayez avec plus de lumière."; $("#fi-depart").hidden = false; return; }
    $("#fi-depart").hidden = true;
    $("#fi-etat").textContent = `Catherine regarde ${images.length} image${images.length > 1 ? "s" : ""}… (10 à 20 secondes)`;
    const deja = aLaMaisonTout().map((p) => p.nom).slice(0, 150);
    try {
      const { data, error } = await sb.functions.invoke("filmer", { body: { images, rangement: filmer.rangement, deja } });
      let msg = data && data.erreur;
      if (error && !msg) { try { msg = (await error.context.json()).erreur; } catch (err) { /* réponse illisible */ } }
      if (error || !data || !Array.isArray(data.articles)) { $("#fi-etat").textContent = msg || "Pas de réponse pour l'instant. Réessayez dans un moment."; $("#fi-depart").hidden = false; return; }
      $("#fi-etat").textContent = "";
      filmer.remarque = data.remarque || "";
      filmer.articles = data.articles.map((a) => {
        const p = a.deja ? state.prod.find((x) => x.nom === a.deja) : null;
        const chez = p && dansLieu(p) && Number(p.stock || 0) > 0;
        return { ...a, produit: p || null, chez, coche: a.confiance === "sure" && !chez };
      });
      renderFilmer();
    } catch (err) { console.error(err); $("#fi-etat").textContent = "Pas de réponse pour l'instant. Vérifiez votre connexion."; $("#fi-depart").hidden = false; }
  }
  // Ce qui est noté dans le foyer (tous les produits, pour reconnaître « déjà à la maison » par le nom)
  const aLaMaisonTout = () => state.prod.filter((p) => !/^restes :/i.test(p.nom));
  function renderFilmer() {
    const l = filmer.articles, nb = l.filter((a) => a.coche).length;
    if (filmer.fait) return;
    if (!l.length) {
      $("#fi-resultats").innerHTML = `<p class="fi-honnete">Catherine n'a reconnu aucun article. ${esc(filmer.remarque || "Essayez avec plus de lumière, plus lentement, ou une tablette à la fois.")}</p>
        <div class="fi-fin"><button class="btn" type="button" data-filmer-refaire>Refilmer</button></div>`;
      return;
    }
    $("#fi-resultats").innerHTML = `<p><b>Catherine a reconnu ${l.length} article${l.length > 1 ? "s" : ""}.</b> Décochez ce qui n'est pas là, corrigez les noms au besoin.</p>
      <p class="fi-honnete">Catherine se trompe parfois : vérifiez avant d'ajouter. Elle n'invente pas ce qu'elle ne voit pas bien; ce qui manque, ajoutez-le à la main.${filmer.remarque ? " " + esc(filmer.remarque) : ""}</p>
      <div class="fi-legende"><span><i class="fi-point"></i> Reconnu</span><span><i class="fi-point fi-orange"></i> À confirmer</span></div>
      <ul class="fi-liste">${l.map((a, i) => `<li class="${a.coche ? "" : "fi-off"}">
        <input type="checkbox" data-fi-coche="${i}"${a.coche ? " checked" : ""} aria-label="Ajouter ${esc(a.nom)}">
        <i class="fi-point${a.confiance === "sure" ? "" : " fi-orange"}" title="${a.confiance === "sure" ? "Reconnu" : "À confirmer"}"></i>
        <input class="fi-nom" data-fi-nom="${i}" value="${esc(a.nom)}" maxlength="80" aria-label="Nom de l'article">
        ${a.chez ? `<span class="fi-badge">déjà à la maison</span>` : `<select class="fi-q" data-fi-q="${i}" aria-label="Quantité">${[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => `<option${n === a.quantite ? " selected" : ""}>${n}</option>`).join("")}</select>`}
      </li>`).join("")}</ul>
      <div class="fi-fin"><button class="btn so-go" type="button" data-filmer-ajouter${nb ? "" : " disabled"}>Ajouter (${nb})</button>
        <button class="link" type="button" data-filmer-refaire>Refilmer</button></div>`;
  }
  async function ajouterFilmer(b) {
    const lid = idLieu(); if (!lid) return;
    const choix = filmer.articles.filter((a) => a.coche && a.nom.trim());
    if (!choix.length) return;
    b.disabled = true; b.textContent = "Ajout en cours…";
    const trouver = (nom) => state.prod.find((p) => norm(p.nom) === norm(nom));
    const nouveaux = [...new Map(choix.filter((a) => !trouver(a.nom)).map((a) => [norm(a.nom), { nom: a.nom.trim(), categorie: CATS.includes(a.categorie) ? a.categorie : "Autre", lieux: [lid] }])).values()];
    if (nouveaux.length) {
      const { data, error } = await sb.from("produits").insert(nouveaux).select("*");
      if (error && error.code !== "23505") { console.error(error); status("L'ajout n'a pas marché. Vérifiez votre connexion et réessayez."); b.disabled = false; renderFilmer(); return; }
      if (data) state.prod.push(...data); else await load("produits");
    }
    const MOTS = { frigo: /frig/, congelateur: /cong/, garde_manger: /garde|armoire|placard|pantry/, tiroir: /tiroir/ };
    const places = state.espaces.filter((x) => x.lieu_id === lid).sort((x, y) => (x.ordre || 0) - (y.ordre || 0));
    const espace = (places.find((x) => MOTS[filmer.rangement].test(norm(x.nom))) || {}).id || null;
    const lignes = [];
    for (const a of choix) {
      const p = trouver(a.nom); if (!p) continue;
      if (!dansLieu(p) || !(Array.isArray(p.lieux) && p.lieux.length)) await ajouterAuLieu(p, lid);
      const r = state.inv.find((x) => x.produit_id === p.id && x.lieu_id === lid);
      if (r && Number(r.stock || 0) > 0) continue; // déjà là : jamais d'augmentation automatique
      lignes.push({ produit_id: p.id, lieu_id: lid, espace_id: (r && r.espace_id) || espace, stock: a.quantite || 1, minimum: r ? r.minimum : null, peremption: null });
    }
    if (lignes.length) {
      const maj = new Date().toISOString();
      const { error } = await sb.from("inventaire").upsert(lignes.map((l) => ({ ...l, maj })), { onConflict: "produit_id,lieu_id" });
      if (error) { console.error(error); status("L'ajout n'a pas marché. Vérifiez votre connexion et réessayez."); b.disabled = false; renderFilmer(); return; }
      try { await sb.from("mouvements").insert(lignes.map((l) => ({ produit_id: l.produit_id, lieu_id: lid, type: "correction", quantite: l.stock, source: "filmer", jour: today() }))); } catch (e) { /* jamais bloquant */ }
      previsionsPerimees();
    }
    await load("inventaire"); appliquerLieu(); render();
    filmer.fait = true;
    const deja = choix.length - lignes.length;
    $("#fi-resultats").innerHTML = `<p class="fi-honnete"><b>C'est classé.</b> ${lignes.length} article${lignes.length > 1 ? "s" : ""} ajouté${lignes.length > 1 ? "s" : ""} à « ${esc(nomLieu(lid))} »${deja ? `; ${deja} déjà noté${deja > 1 ? "s" : ""}, sans changement` : ""}.</p>
      <div class="fi-fin"><button class="btn so-go" type="button" data-filmer-souper>🍽️ Trouver</button>
        <button class="btn ghost" type="button" data-filmer-refaire>Filmer un autre rangement</button>
        <button class="link" type="button" data-filmer-fermer>Terminer</button></div>`;
    status(`${lignes.length} article${lignes.length > 1 ? "s" : ""} ajouté${lignes.length > 1 ? "s" : ""} à la maison.`);
  }
  $("#in-filmer-video").addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    $("#fi-depart").hidden = true; $("#fi-resultats").innerHTML = ""; $("#fi-etat").textContent = "Le téléphone choisit les meilleures images…";
    let images = [];
    try { images = await imagesDeVideo(f); } catch (err) { console.error(err); }
    if (!images.length) { $("#fi-etat").textContent = "Cette vidéo n'a pas pu être lue sur ce téléphone. Essayez « Prendre 1 à 5 photos »."; $("#fi-depart").hidden = false; return; }
    lireImages(images);
  });
  $("#in-filmer-photos").addEventListener("change", async (e) => {
    const fs = e.target.files ? [...e.target.files] : []; e.target.value = ""; if (!fs.length) return;
    $("#fi-depart").hidden = true; $("#fi-resultats").innerHTML = ""; $("#fi-etat").textContent = "Préparation des photos…";
    lireImages(await imagesDePhotos(fs));
  });
  $("#filmer-feuille").addEventListener("change", (e) => {
    const c = e.target.closest("[data-fi-coche]"); if (c) { filmer.articles[Number(c.dataset.fiCoche)].coche = c.checked; renderFilmer(); return; }
    const q = e.target.closest("[data-fi-q]"); if (q) { filmer.articles[Number(q.dataset.fiQ)].quantite = Number(q.value) || 1; return; }
  });
  $("#filmer-feuille").addEventListener("input", (e) => {
    const n = e.target.closest("[data-fi-nom]"); if (n) filmer.articles[Number(n.dataset.fiNom)].nom = n.value;
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-filmer-ouvrir]")) { ouvrirFilmer(); return; }
    if ($("#filmer-feuille").hidden) return;
    if (e.target.closest("[data-filmer-fermer]") || e.target === $("#filmer-feuille")) { fermerFilmer(); return; }
    const r = e.target.closest("[data-rangement]");
    if (r) { filmer.rangement = r.dataset.rangement; document.querySelectorAll("[data-rangement]").forEach((x) => { const on = x === r; x.classList.toggle("on", on); x.setAttribute("aria-pressed", String(on)); }); return; }
    if (e.target.closest("[data-filmer-refaire]")) { ouvrirFilmer(); return; }
    const a = e.target.closest("[data-filmer-ajouter]"); if (a) { ajouterFilmer(a); return; }
    if (e.target.closest("[data-filmer-souper]")) { fermerFilmer(); ouvrirSouper(); return; }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#filmer-feuille").hidden) fermerFilmer(); });
  document.addEventListener("click", async (e) => {
    const f = e.target.closest("[data-facon]");
    if (f) {
      const k = f.dataset.facon; // Facture et Photo : l'étiquette ouvre l'appareil photo
      if (k === "photo") montrerChampAjout();
      if (k === "manuel") { montrerChampAjout(); setTimeout(() => { const i = $("#in-pnom"); i.scrollIntoView({ block: "center" }); i.focus(); }, 30); }
      if (k === "web") { ouvrirAjout(); choixVisibles(false); setTimeout(() => $("#in-ajout-lien").focus(), 30); }
      return;
    }
    const pl = e.target.closest("[data-prod-liste]"); if (pl) { choisirListe(pl.dataset.prodListe); return; }
    if (e.target.closest("[data-prod-nouvelle-liste]")) { const fo = $("#f-prod-liste"); fo.hidden = !fo.hidden; if (!fo.hidden) $("#in-prod-liste").focus(); return; }
    const ta = e.target.closest("[data-tout-ajouter]");
    if (ta) {
      const lid = idListeActive(); if (!lid || !epuisesAAjouter.length) return;
      const lignes = epuisesAAjouter.map((p) => ({ nom: p.nom, liste_id: lid }));
      ta.disabled = true;
      if (await run(sb.from("epicerie").insert(lignes), `${lignes.length} article${lignes.length > 1 ? "s ajoutés" : " ajouté"} à « ${nomListe(lid)} ».`)) scheduleReload("epicerie");
      else ta.disabled = false;
    }
  });
  $("#f-prod-liste").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-prod-liste").value.trim(); if (!nom) return;
    if (listesTriees().some((x) => norm(x.nom) === norm(nom))) { status(`La liste « ${nom} » existe déjà ici.`); return; }
    const ordre = Math.max(0, ...state.listes.map((x) => x.ordre || 0)) + 1;
    const { data, error } = await sb.from("listes").insert({ nom, ordre, lieu_id: idLieu() }).select("*").single();
    if (error || !data) { status("La liste n'a pas pu être créée. Réessayez."); return; }
    state.listes.push(data); $("#in-prod-liste").value = ""; $("#f-prod-liste").hidden = true; choisirListe(data.id);
    status(`Liste « ${nom} » créée : touchez 🛒 pour y mettre des produits.`);
  });

  // ---------- « Envoyer cette liste » : un lien de 7 jours pour quelqu'un sans compte, qui peut cocher au magasin
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-liste-partager]"); if (!b) return;
    const lid = idListeActive(); if (!lid) return;
    b.disabled = true;
    try {
      const { data, error } = await sb.functions.invoke("liste-partagee", { body: { action: "creer", liste_id: lid } });
      if (error || !data || !data.lien) { status("Le lien n'a pas pu être créé. Réessayez dans un moment."); return; }
      const texte = `Voici notre liste « ${data.nom} » : ${data.lien}\nCochez au fur et à mesure, on le voit aussitôt à la maison.`;
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        try { await navigator.share({ title: "Notre liste", text: texte }); } catch (err) { /* partage annulé */ }
      } else {
        try { await navigator.clipboard.writeText(texte); status(`Lien copié : collez-le dans un texto ou un courriel. Il marche ${data.jours} jours, sans compte.`); }
        catch (err) { window.prompt("Copiez ce lien :", data.lien); }
      }
    } catch (err) { console.error(err); status("Le lien n'a pas pu être créé. Vérifiez votre connexion."); }
    finally { b.disabled = false; }
  });

  // ---------- « Qu'est-ce qu'on mange ce soir? » : le souper relié (bêta, 13 décembre 2026)
  // Catherine reçoit le temps, le nombre de personnes, ce qui passe date bientôt, ce qui est noté à la maison (lieu ouvert,
  // y compris ce que « Filmer mon garde-manger » a ajouté) et ce qu'on écrit. Ça marche aussi avec une maison vide.
  // Elle rend un premier choix et deux options : temps, ce qu'on a, ce qu'il faut vérifier, ce qui manque.
  // On peut remplacer un ingrédient (poulet → pois chiches), ajouter ce qui manque à la liste (un geste, donc avec accord),
  // et « On l'a cuisiné » enlève ce qui a servi de la maison et note les restes (à finir dans 3 jours).
  let soupers = [];
  let souperOuvert = null; // { i, mode: "remplacer" | "cuisine" }
  const fermerSouper = () => { $("#souper-feuille").hidden = true; };
  const aLaMaison = () => prodLieu().filter((p) => Number(p.stock || 0) > 0);
  function ouvrirSouper() {
    const exp = bientot(), dejaExp = new Set(exp.map((p) => p.id));
    const maison = aLaMaison().filter((p) => !dejaExp.has(p.id));
    $("#so-finir").innerHTML = (exp.length ? `<p class="ex-label">À finir bientôt :</p><div class="so-chips">${exp.slice(0, 12).map((p) =>
      `<label class="fchip on so-chip"><input type="checkbox" value="${esc(p.nom)}" checked> ${esc(p.nom)}</label>`).join("")}</div>` : "") +
      `<p class="so-maison">${maison.length
        ? `🏠 Catherine tient compte de ce que vous avez à la maison (${maison.length} produit${maison.length > 1 ? "s" : ""}).`
        : "🏠 Rien n'est noté à la maison : Catherine propose des soupers simples, avec peu d'achats. Vous pouvez aussi écrire ce que vous avez."}</p>`;
    const pers = lsGet("souper.personnes"); if (pers) $("#so-personnes").value = pers;
    $("#so-etat").textContent = "";
    renderSoupers();
    $("#souper-feuille").hidden = false;
  }
  // Un nom de recette → le produit de la maison qui lui correspond (nom exact, sinon l'un contient l'autre)
  function produitPour(nom) {
    const n = norm(nom); if (!n) return null;
    const l = aLaMaison();
    return l.find((p) => norm(p.nom) === n) || l.find((p) => { const q = norm(p.nom); return q.length > 2 && (n.includes(q) || q.includes(n)); }) || null;
  }
  function renderSoupers() {
    const lid = idListeActive(), nomL = lid ? nomListe(lid) : "la liste";
    const pers = Number($("#so-personnes").value) || 2;
    $("#so-resultats").innerHTML = soupers.map((s, i) => {
      const ouvert = souperOuvert && souperOuvert.i === i ? souperOuvert.mode : "";
      const ingr = [...new Set([...(s.utilise || []), ...(s.a_verifier || []), ...(s.manque || [])])];
      const utilises = [...new Map((s.utilise || []).map(produitPour).filter(Boolean).map((p) => [p.id, p])).values()];
      const restes = Math.max(0, (Number(s.portions) || 0) - pers);
      return `<article class="so-carte${i === 0 ? " so-premier" : ""}">
      <p class="so-rang">${i === 0 ? "⭐ Premier choix" : "Autre option"}</p>
      <h3>${esc(s.titre)}</h3>
      <p class="so-meta">⏱ ${Number(s.minutes) || "?"} min · ${Number(s.portions) || "?"} portion${Number(s.portions) > 1 ? "s" : ""}</p>
      <p>${esc(s.pourquoi)}</p>
      ${(s.utilise || []).length ? `<p class="so-a"><b>Vous avez :</b> ${s.utilise.map(esc).join(", ")}</p>` : ""}
      ${(s.a_verifier || []).length ? `<p class="so-v"><b>À vérifier :</b> ${s.a_verifier.map(esc).join(", ")}</p>` : ""}
      ${(s.manque || []).length ? `<p class="so-m"><b>À acheter :</b> ${s.manque.map(esc).join(", ")}</p>
        <button class="btn ghost so-manque" type="button" data-souper-manque="${i}"${s.ajoute ? " disabled" : ""}>${s.ajoute ? "✓ Ajouté à « " + esc(nomL) + " »" : "＋ Ajouter ce qui manque à « " + esc(nomL) + " »"}</button>`
        : `<p class="so-m">✓ Rien à acheter.</p>`}
      <details class="so-etapes"><summary>Préparation</summary><ol>${(s.etapes || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ol></details>
      <div class="so-actions">
        <button class="link" type="button" data-souper-mode="remplacer" data-i="${i}" aria-expanded="${ouvert === "remplacer"}">🔁 Remplacer un ingrédient</button>
        <button class="link" type="button" data-souper-mode="cuisine" data-i="${i}" aria-expanded="${ouvert === "cuisine"}"${s.cuisine ? " disabled" : ""}>${s.cuisine ? "✓ Cuisiné" : "🍳 Cuisiner"}</button>
      </div>
      ${ouvert === "remplacer" ? `<div class="so-panneau">
        <label>Remplacer <select id="so-rem-a">${ingr.map((x) => `<option>${esc(x)}</option>`).join("")}</select></label>
        <label>par <input id="so-rem-par" type="text" autocomplete="off" placeholder="Ex. pois chiches" maxlength="60"></label>
        <button class="btn" type="button" data-souper-remplacer="${i}">Refaire</button>
      </div>` : ""}
      ${ouvert === "cuisine" ? `<div class="so-panneau">
        ${utilises.length ? `<p class="ex-label">Ce qui a servi (on enlève 1 de chaque à la maison) :</p>
        <div class="so-chips">${utilises.map((p) => `<label class="fchip on so-chip"><input type="checkbox" data-souper-utilise="${p.id}" checked> ${esc(p.nom)} <span class="so-q">(${fmtQ(p.stock)})</span></label>`).join("")}</div>`
        : `<p class="hint">Aucun produit de la maison n'a servi : rien à enlever.</p>`}
        <label class="so-restes">Restes <select id="so-restes">${[0, 1, 2, 3, 4, 5, 6, 8].map((n) => `<option value="${n}"${n === Math.min(restes, 8) ? " selected" : ""}>${n ? n + " portion" + (n > 1 ? "s" : "") : "aucun"}</option>`).join("")}</select></label>
        <button class="btn" type="button" data-souper-cuisine="${i}">Confirmer</button>
      </div>` : ""}
    </article>`; }).join("");
  }
  async function demanderSouper(corps) {
    const { data, error } = await sb.functions.invoke("soupers", { body: corps });
    let msg = data && data.erreur;
    if (error && !msg) { try { msg = (await error.context.json()).erreur; } catch (err) { /* réponse illisible */ } }
    return { data: error ? null : data, msg };
  }
  function corpsSouper() {
    const aFinir = [...document.querySelectorAll("#so-finir input:checked")].map((x) => x.value);
    const exp = new Set(aFinir.map(norm));
    return { personnes: Number($("#so-personnes").value), minutes: Number($("#so-minutes").value), ingredients: $("#so-ingredients").value.trim(),
      a_finir: aFinir, maison: aLaMaison().map((p) => p.nom).filter((n) => !exp.has(norm(n))).slice(0, 80) };
  }
  $("#f-souper").addEventListener("submit", async (e) => {
    e.preventDefault();
    const corps = corpsSouper();
    lsSet("souper.personnes", String(corps.personnes));
    const btn = e.target.querySelector(".so-go"); btn.disabled = true;
    $("#so-etat").textContent = "Catherine cherche votre souper…"; soupers = []; souperOuvert = null; renderSoupers();
    try {
      const { data, msg } = await demanderSouper(corps);
      if (!data || !Array.isArray(data.soupers)) { $("#so-etat").textContent = msg || "Pas de réponse pour l'instant. Réessayez dans un moment."; return; }
      soupers = data.soupers; $("#so-etat").textContent = "";
      renderSoupers();
      $("#so-resultats").scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (err) { console.error(err); $("#so-etat").textContent = "Pas de réponse pour l'instant. Vérifiez votre connexion."; }
    finally { btn.disabled = false; }
  });
  async function remplacerIngredient(i, b) {
    const s = soupers[i], ingredient = $("#so-rem-a").value, par = $("#so-rem-par").value.trim();
    if (!s || !ingredient) return;
    if (!par) { $("#so-rem-par").focus(); return; }
    b.disabled = true; b.textContent = "Catherine refait le souper…";
    try {
      const { data, msg } = await demanderSouper({ ...corpsSouper(), remplacer: { souper: s, ingredient, par } });
      if (!data || !data.souper) { status(msg || "Le remplacement n'a pas marché. Réessayez dans un moment."); b.disabled = false; b.textContent = "Refaire"; return; }
      soupers[i] = data.souper; souperOuvert = null; renderSoupers();
      status(`« ${ingredient} » remplacé par « ${par} ».`);
    } catch (err) { console.error(err); status("Pas de réponse pour l'instant. Vérifiez votre connexion."); b.disabled = false; b.textContent = "Refaire"; }
  }
  async function souperCuisine(i, b) {
    const s = soupers[i], lid = idLieu(); if (!s || !lid) return;
    b.disabled = true;
    const ids = [...document.querySelectorAll("[data-souper-utilise]:checked")].map((x) => x.dataset.souperUtilise);
    const nbRestes = Number(($("#so-restes") || {}).value || 0);
    const conso = [];
    for (const id of ids) {
      const p = state.prod.find((x) => x.id === id); if (!p) continue;
      const q = Math.min(1, Number(p.stock || 0)); if (q <= 0) continue;
      await ajusterStock(id, -q); conso.push({ produit_id: id, lieu_id: lid, type: "conso", quantite: q, source: "souper", jour: today() });
    }
    if (conso.length) { try { await sb.from("mouvements").insert(conso); } catch (e) { /* le registre ne bloque jamais */ } previsionsPerimees(); }
    if (nbRestes > 0) {
      const nom = `Restes : ${String(s.titre || "souper").slice(0, 60)}`;
      let p = state.prod.find((x) => norm(x.nom) === norm(nom));
      if (!p) {
        const { data, error } = await sb.from("produits").insert({ nom, categorie: "Autre", format: "portions", lieux: [lid] }).select("*");
        if (error && error.code !== "23505") { console.error(error); status("Les restes n'ont pas été notés. Vérifiez votre connexion."); b.disabled = false; return; }
        if (data && data[0]) { p = data[0]; state.prod.push(p); } else { await load("produits"); p = state.prod.find((x) => norm(x.nom) === norm(nom)); }
      }
      if (p) {
        const d = new Date(); d.setDate(d.getDate() + 3);
        const peremption = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        p.stock = Number(p.stock || 0) + nbRestes; p.peremption = peremption;
        await majInv(p.id, { stock: p.stock, peremption });
      }
    }
    s.cuisine = true; souperOuvert = null; render(); renderSoupers();
    status(`Bon appétit! ${conso.length ? `${conso.length} produit${conso.length > 1 ? "s" : ""} mis à jour à la maison` : "Rien à enlever à la maison"}${nbRestes ? `, ${nbRestes} portion${nbRestes > 1 ? "s" : ""} de restes à finir d'ici 3 jours` : ""}.`);
  }
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-souper-ouvrir]")) { ouvrirSouper(); return; }
    if (e.target.closest("[data-journee-ouvrir]")) { ouvrirBilan(); return; }
    if (e.target.closest("[data-recettes-ouvrir]")) { showView("recettes"); Recettes.ouvrir(); return; }
    if (e.target.closest("[data-souper-fermer]") || e.target === $("#souper-feuille")) { fermerSouper(); return; }
    const mo = e.target.closest("[data-souper-mode]");
    if (mo) { const i = Number(mo.dataset.i), m = mo.dataset.souperMode; souperOuvert = souperOuvert && souperOuvert.i === i && souperOuvert.mode === m ? null : { i, mode: m }; renderSoupers(); if (m === "remplacer" && souperOuvert) setTimeout(() => $("#so-rem-par") && $("#so-rem-par").focus(), 30); return; }
    const rb = e.target.closest("[data-souper-remplacer]"); if (rb) { remplacerIngredient(Number(rb.dataset.souperRemplacer), rb); return; }
    const cb = e.target.closest("[data-souper-cuisine]"); if (cb) { souperCuisine(Number(cb.dataset.souperCuisine), cb); return; }
    const b = e.target.closest("[data-souper-manque]"); if (!b) return;
    const s = soupers[Number(b.dataset.souperManque)]; const lid = idListeActive(); if (!s || !lid) return;
    const deja = new Set(state.liste.filter((i) => !i.fait && i.liste_id === lid).map((i) => norm(i.nom)));
    const lignes = s.manque.filter((n) => !deja.has(norm(n))).map((nom) => ({ nom, liste_id: lid }));
    b.disabled = true;
    const ok = !lignes.length || await run(sb.from("epicerie").insert(lignes), `Pour « ${s.titre} » : ${lignes.length} article${lignes.length > 1 ? "s" : ""} ajouté${lignes.length > 1 ? "s" : ""} à « ${nomListe(lid)} ».`);
    if (ok) { s.ajoute = true; if (lignes.length) scheduleReload("epicerie"); else status("Tout est déjà sur la liste."); }
    else b.disabled = false;
    renderSoupers();
  });
  $("#so-resultats").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "so-rem-par") { e.preventDefault(); const b = document.querySelector("[data-souper-remplacer]"); if (b) b.click(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#souper-feuille").hidden) fermerSouper(); });
  // Le nom d'un produit à partir de sa page web : le titre de la page, sinon les mots de l'adresse (ex. …/lait-2--/p/… → « Lait 2 »)
  function nomDepuisWeb(titre, lien) {
    let t = String(titre || "").replace(/\s+/g, " ").trim();
    t = t.split(/\s[|–—]\s|\s-\s/)[0].trim();
    if (t && !/^https?:/i.test(t)) return t.charAt(0).toUpperCase() + t.slice(1);
    let u; try { u = new URL(lien || titre); } catch (err) { return ""; }
    const morceaux = u.pathname.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
    const iP = morceaux.indexOf("p");
    let cand = iP > 0 ? morceaux[iP - 1] : morceaux.filter((x) => /[a-zà-ÿ]{3}/i.test(x) && x.includes("-")).sort((x, y) => y.length - x.length)[0] || "";
    cand = cand.replace(/\.[a-z]+$/i, "").replace(/[-_]+/g, " ").replace(/\b\d{6,}\b/g, "").replace(/\s+/g, " ").trim();
    return cand ? cand.charAt(0).toUpperCase() + cand.slice(1) : "";
  }
  // Prépare le champ d'ajout avec le nom trouvé : la personne vérifie, puis touche « Ajouter »
  function preparerAjoutWeb(titre, lien) {
    const nom = nomDepuisWeb(titre, lien);
    if (!nom) { status("Je n'ai pas trouvé le nom du produit dans ce lien. Écrivez-le à la main."); montrerChampAjout(); return; }
    montrerChampAjout(); fermerAjout();
    const i = $("#in-pnom"); i.value = nom; i.dispatchEvent(new Event("input", { bubbles: true }));
    setTimeout(() => { i.scrollIntoView({ block: "center" }); i.focus(); }, 30);
    status(`« ${nom} » est prêt à ajouter. Corrigez le nom au besoin, puis touchez « Ajouter ».`);
  }
  $("#f-ajout-lien").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#in-ajout-lien").value.trim(); if (!v) return; preparerAjoutWeb("", v); $("#in-ajout-lien").value = ""; });
  // Arrivée depuis le web : bouton de favoris (?ajouter=…&lien=…) ou partage Android (?titre=…&texte=…&lien=…), traité une fois connecté
  {
    const q = new URLSearchParams(location.search);
    if (q.has("ajouter") || q.has("titre") || q.has("texte")) {
      const texte = q.get("texte") || "", lien = q.get("lien") || (texte.match(/https?:\/\/\S+/) || [""])[0];
      try { sessionStorage.setItem("ajout-web", JSON.stringify({ titre: q.get("ajouter") || q.get("titre") || texte.replace(/https?:\/\/\S+/, "").trim(), lien })); } catch (err) {}
      history.replaceState(null, "", location.pathname + location.hash);
    }
  }
  function traiterAjoutWeb() {
    let x = null; try { x = JSON.parse(sessionStorage.getItem("ajout-web") || "null"); sessionStorage.removeItem("ajout-web"); } catch (err) {}
    if (x) preparerAjoutWeb(x.titre, x.lien);
  }
  // Téléphone : le gros bouton à portée du pouce mène au champ d'ajout de la liste
  $("#ajouter-pouce").addEventListener("click", () => { showView("liste"); const i = $("#in-liste"); i.scrollIntoView({ block: "center" }); i.focus(); });
  showView(view);

  // ---------- Accueil (maquettes de décembre 2026) : Bonjour, le spécial du siècle, « Catherine prévoit pour vous »,
  // trois tuiles (À acheter, À la maison, Ce soir) et trois petites cartes (spéciaux, économies, « Qu'avez-vous mangé? »).
  // Les prévisions viennent du registre des mouvements (ce qu'on mange et ce qu'on achète) : rien n'est calculé par l'IA.
  let previsions = { cle: "", quand: 0, liste: [], semaines: 0, suivis: 0, connus: 0 };
  // >>> PRÉVISION — bloc identique dans web/app.js et supabase/functions/liste-catherine/index.ts (vérifié par outils/tester-prevoir.mjs)
  // p : { stock, minimum } dans un lieu (stock null : pas d'inventaire, on se fie aux achats seulement); mvts : les mouvements de ce produit dans ce lieu (60 jours); auj : « AAAA-MM-JJ ».
  // Rend { connu, jours, genre, rythme, depuis } : connu = on en sait assez pour se prononcer; jours = null quand rien à annoncer.
  // Ce que la personne vient de dire (tour du garde-manger, + / −, soirées notées, minimum) passe avant l'estimation par les achats.
  function prevoirProduit(p, mvts, auj) {
    const ecart = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
    const q = (r) => Number(r.quantite || 0);
    const stock = Number(p.stock || 0), minimum = p.minimum == null ? null : Number(p.minimum);
    const dits = mvts.filter((r) => r.type === "correction").sort((a, b) => (a.jour + (a.cree || "")).localeCompare(b.jour + (b.cree || "")));
    const dit = dits[dits.length - 1] || null;
    const bas = minimum != null && stock <= minimum;
    // « J'en ai » ou + / − depuis hier : on le croit, rien à annoncer
    const vientDeDire = (dit && q(dit) > 0 && ecart(auj, dit.jour) < 2) || mvts.some((r) => r.source === "plus" && q(r) > 0 && ecart(auj, r.jour) < 2);
    if (vientDeDire && stock > 0 && !bas) return { connu: true, jours: null };
    if (bas) return { connu: true, jours: stock > 0 ? 3 : 0, genre: "minimum" };
    // Les soirées notées : au moins trois, dont une récente
    const conso = mvts.filter((r) => r.type === "conso").sort((a, b) => a.jour.localeCompare(b.jour));
    if (p.stock != null && conso.length >= 3 && ecart(auj, conso[conso.length - 1].jour) <= 21) {
      const parJour = conso.reduce((t, r) => t + q(r), 0) / Math.max(7, ecart(auj, conso[0].jour));
      if (parJour > 0) { const jours = Math.floor(stock / parJour + 1e-9); return { connu: true, jours: jours <= 7 ? jours : null, genre: "soirs" }; }
    }
    // Sinon, le rythme d'achat : la famille rachète quand il n'en reste plus. L'inventaire monte à chaque achat sans redescendre,
    // alors on compte le temps passé depuis le dernier achat (ou depuis ce que la personne a dit).
    const parJourAchat = new Map();
    mvts.filter((r) => r.type === "achat").forEach((r) => parJourAchat.set(r.jour, (parJourAchat.get(r.jour) || 0) + q(r)));
    const achats = [...parJourAchat].filter((x) => x[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
    if (achats.length < 2) return { connu: false, jours: null };
    const n = achats.length, dernier = achats[n - 1][0], qDernier = achats[n - 1][1], duree = ecart(dernier, achats[0][0]);
    if (duree < 2) return { connu: false, jours: null }; // deux achats de suite : ce n'est pas un rythme
    const parJour = achats.slice(0, n - 1).reduce((t, x) => t + x[1], 0) / duree, cycle = qDernier / parJour;
    let repere = dernier, base = qDernier;
    if (dit && dit.jour >= dernier) { repere = dit.jour; base = dit.source === "tour" ? Math.min(q(dit), qDernier) : q(dit); }
    const depuis = ecart(auj, repere), estime = base - parJour * depuis, reste = p.stock == null ? estime : Math.min(stock, estime);
    if ((stock > 0 || p.stock == null) && depuis > Math.max(21, 3 * Math.max(cycle, base / parJour))) return { connu: false, jours: null }; // plus acheté depuis longtemps : on ne sait plus
    const jours = Math.max(0, Math.floor(reste / parJour + 1e-9));
    const seuil = Math.min(7, Math.max(1, Math.round(cycle * 0.3))); // un achat de la semaine s'annonce deux jours d'avance
    return { connu: true, jours: jours <= seuil ? jours : null, genre: "achats", rythme: Math.max(1, Math.round(duree / (n - 1))), depuis: ecart(auj, dernier) };
  }
  // <<< PRÉVISION
  // Ce qu'on vient de noter rend le calcul périmé, même s'il est en train de se faire (no)
  function previsionsPerimees() { previsions.quand = 0; previsions.no = (previsions.no || 0) + 1; }
  async function chargerPrevisions() {
    if (!state.userId) return; // avant la connexion, rien n'est prêt
    const lid = idLieu(); if (!lid) return;
    const cle = lid + "|" + state.prod.length;
    if (previsions.cle === cle && Date.now() - previsions.quand < 10 * 60000) return;
    previsions = { ...previsions, cle, quand: Date.now() };
    const no = previsions.no;
    const jour = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    let rows = [];
    try {
      const { data, error } = await sb.from("mouvements").select("produit_id, type, quantite, jour, source, cree").in("type", ["conso", "achat", "correction"]).eq("lieu_id", lid).gte("jour", jour(60)).limit(5000);
      if (!error && Array.isArray(data)) rows = data;
    } catch (e) { /* pas de registre : Catherine apprend encore */ }
    // Combien de semaines, sur les 4 dernières, ont des soirées notées ou des achats : c'est ce que Catherine a appris
    const semaines = new Set(rows.filter((r) => r.type !== "correction" && r.jour >= jour(28)).map((r) => Math.floor((Date.now() - new Date(r.jour)) / (7 * 86400000)))).size;
    // L'avis se demande seulement après un vrai usage (comme Le Fanion après une partie) : des achats ou des soirées notés deux semaines différentes
    if (semaines >= 2 && !lsGet("avis.utilise." + state.userId)) { lsSet("avis.utilise." + state.userId, "1"); try { renderAvis(); } catch (e) {} }
    const parProd = new Map();
    rows.forEach((r) => { const m = parProd.get(r.produit_id) || []; m.push(r); parProd.set(r.produit_id, m); });
    const liste = [], auj = today(); let suivis = 0, connus = 0;
    state.prod.filter((p) => dansLieu(p)).forEach((p) => {
      suivis++;
      const v = prevoirProduit({ stock: p.espace_id || Number(p.stock) > 0 || p.minimum != null ? p.stock : null, minimum: p.minimum }, parProd.get(p.id) || [], auj);
      if (v.connu) connus++;
      if (v.jours === null) return;
      const ilYA = v.depuis === 0 ? "aujourd'hui" : v.depuis === 1 ? "hier" : `il y a ${v.depuis} jours`;
      const pourquoi = v.genre === "minimum" ? `sous votre minimum de ${fmtQ(p.minimum)}` : v.genre === "soirs" ? "selon ce que vous notez le soir"
        : `vous en achetez ${v.rythme === 1 ? "presque chaque jour" : `environ aux ${v.rythme} jours`}; dernier achat ${ilYA}`;
      liste.push({ p, jours: v.jours, genre: v.genre, pourquoi });
    });
    liste.sort((a, b) => a.jours - b.jours);
    previsions = { cle, quand: previsions.no === no ? Date.now() : 0, no: previsions.no, liste, semaines, suivis, connus };
    if (view === "accueil") renderAccueil();
  }
  // « probablement » : ce sont des estimations. Sous le minimum, c'est l'inventaire qui le dit.
  const phraseManque = (x) => x.genre === "minimum" ? (x.jours > 0 ? "il en reste <b>peu</b>" : "il n'en reste <b>plus</b>")
    : x.jours <= 0 ? "vous n'en avez <b>probablement plus</b>" : `vous en manquerez <b>probablement ${quandManque(x.jours)}</b>`;
  // Rien à annoncer : on dit pourquoi, sans jamais promettre que rien ne va manquer quand on manque de données
  function rienAPrevoir() {
    const { liste, connus, suivis } = previsions, autres = suivis - connus;
    if (liste.length) return "Ce qui va probablement manquer est déjà dans votre liste.";
    if (!connus) return "J'apprends vos habitudes. Cochez vos achats dans la liste ou lisez vos factures : après deux achats d'un même produit, je pourrai prévoir le prochain.";
    if (autres > 0) return `Rien à signaler pour ${connus === 1 ? "le seul produit que je connais" : `les ${connus} produits que je connais`} assez. Pour ${autres === 1 ? "l'autre" : `les ${autres} autres`}, je n'ai pas encore vu assez d'achats.`;
    return "Rien ne devrait manquer dans les prochains jours, d'après vos habitudes.";
  }
  const quandManque = (j) => j <= 0 ? "maintenant" : j === 1 ? "demain" : j < 7 ? "dans " + j + " jours" : "la semaine prochaine";
  // Les offres des épiceries du lieu, sans ce que le foyer a masqué ni ce qui paraît déjà dans ses spéciaux
  const motsProduit = (t) => norm(t).split(/[^a-z0-9%]+/).filter((m) => m.length > 1).map((m) => m.replace(/[sx]$/, ""));
  const memeProduit = (court, long) => { const c = motsProduit(court), l = new Set(motsProduit(long)); return c.length > 0 && c.every((m) => l.has(m)); };
  function offresDuLieu() {
    const mags = new Set(stores().map(norm)), auj = today();
    const masques = [...state.offresMasquees, ...state.spec.filter((s) => s.ignore).map((s) => norm(s.item))];
    const montres = [...state.spec.filter((s) => !s.ignore && mags.has(norm(s.magasin)) && (!s.fin || s.fin >= auj)).map((s) => ({ nom: s.item, magasin: s.magasin })),
      ...state.prod.filter((p) => dansLieu(p)).flatMap((p) => Object.entries(p.prix || {}).filter(([, e]) => e && num(e.special) != null && (!e.finSpecial || e.finSpecial >= auj)).map(([magasin]) => ({ nom: p.nom, magasin })))];
    return (state.offres || []).filter((o) => mags.has(norm(o.magasin)) && o.fin >= auj && num(o.prix) > 0 && num(o.prix_reg) > num(o.prix))
      .filter((o) => !masques.some((m) => m === norm(o.produit) || memeProduit(m, o.produit)))
      .filter((o) => !montres.some((s) => norm(s.magasin) === norm(o.magasin) && memeProduit(s.nom, o.produit)))
      .sort((a, b) => num(a.prix) / num(a.prix_reg) - num(b.prix) / num(b.prix_reg));
  }
  const offreConnue = (o) => state.prod.some((p) => dansLieu(p) && memeProduit(p.nom, o.produit));
  // Le spécial du siècle : au moins 30 % sous le prix régulier, avec une date de fin, dans une épicerie du lieu. On choisit parmi les
  // spéciaux des produits ★ (table speciaux) et les rabais des autres produits (produits.prix). Même règle pour l'Accueil et l'onglet Spécial.
  // Jamais de faux rabais : il faut que le prix courant et le spécial visent le même article. C'est sûr quand l'agent l'a confirmé
  // (prix[magasin].offre, au même prix que le spécial) ou quand le produit a un format; un nom vague (« Salade ») ne suffit pas.
  function candidatsSiecle() {
    const mags = new Set(stores().map(norm)), auj = today(), pm = prodMap();
    const entree = (p, mag) => { const k = p && Object.keys(p.prix || {}).find((m) => norm(m) === norm(mag)); return k ? p.prix[k] : null; };
    const offreDe = (e, prix) => e && e.offre && num(e.offre.prix) === prix && num(e.offre.reg) > 0 ? e.offre : null;
    const autreFormat = (t) => /format|diff[ée]r|équivalent|au kilo|par kg/i.test(t || "");
    const sur = (p, detail) => p ? !!String(p.format || "").trim() && !autreFormat(detail) : !!String(detail || "").trim() && !autreFormat(detail);
    const cands = [];
    state.spec.filter((s) => !s.ignore && mags.has(norm(s.magasin))).forEach((s) => {
      const p = pm.get(norm(s.item)); if (p && !dansLieu(p)) return;
      const prix = num(s.prix), o = offreDe(entree(p, s.magasin), prix);
      if (o || sur(p, s.detail)) cands.push({ id: String(s.id), nom: s.item, magasin: s.magasin, prix, reg: o ? num(o.reg) : num(s.prix_reg), fin: s.fin, detail: s.detail, p, spec: s });
    });
    const nomsSpec = new Set(state.spec.filter((s) => mags.has(norm(s.magasin)) && (!s.fin || s.fin >= auj)).map((s) => norm(s.item))); // masqué : on ne le ramène pas par l'autre porte
    state.prod.filter((p) => dansLieu(p) && !p.surveiller && !nomsSpec.has(norm(p.nom))).forEach((p) => Object.entries(p.prix || {}).forEach(([mag, e]) => {
      if (!e || num(e.special) == null || !mags.has(norm(mag))) return;
      const prix = num(e.special), o = offreDe(e, prix);
      if (o || sur(p, "")) cands.push({ id: "p:" + p.id + ":" + mag, nom: p.nom, magasin: mag, prix, reg: o ? num(o.reg) : num(e.reg), fin: e.finSpecial, detail: (o && o.detail) || "", p, spec: null });
    }));
    // Les offres hors de ses produits : l'agent a vérifié le prix courant du même format, sinon elles ne sont pas enregistrées
    offresDuLieu().forEach((o) => cands.push({ id: "o:" + o.id, nom: o.produit, magasin: o.magasin, prix: num(o.prix), reg: num(o.prix_reg), fin: o.fin,
      detail: [o.format, o.detail].filter(Boolean).join(", "), p: null, spec: null, offre: o, raison: offreConnue(o) ? "Gros rabais de la circulaire." : "Pas dans vos produits, mais gros rabais." }));
    return cands.filter((c) => c.fin && c.fin >= auj && c.prix > 0 && c.reg > 0 && (c.reg - c.prix) / c.reg >= 0.30)
      .filter((c) => !prixVus(c).some((x) => x.courant && x.prix < c.prix))
      .sort((a, b) => a.prix / a.reg - b.prix / b.reg);
  }
  // Les autres prix connus du même produit : spéciaux gardés, prix par épicerie et prix payés sur les factures
  function prixVus(c) {
    const vus = [], auj = today(), mags = new Set(stores().map(norm)), meme = (t) => norm(t) === norm(c.nom);
    const ajoute = (prix, mag, courant) => { if (num(prix) > 0) vus.push({ prix: num(prix), courant: !!courant && mags.has(norm(mag)) }); };
    state.spec.forEach((s) => { if (meme(s.item) && !(norm(s.magasin) === norm(c.magasin) && num(s.prix) === c.prix)) ajoute(s.prix, s.magasin, !s.fin || s.fin >= auj); });
    state.prod.filter((p) => meme(p.nom)).forEach((p) => Object.entries(p.prix || {}).forEach(([m, e]) => {
      if (!e) return;
      const ici = norm(m) === norm(c.magasin), valide = !e.finSpecial || e.finSpecial >= auj;
      ajoute(e.reg, m, !ici && !(valide && num(e.special) != null)); ajoute(e.regAvant, m, false);
      if (!ici) ajoute(e.special, m, valide);
    }));
    (state.eco || []).forEach((x) => { if (meme(x.nom) || (c.p && x.produit_id === c.p.id)) ajoute(x.prix_paye, x.magasin, false); });
    return vus;
  }
  // « Le meilleur prix que j'ai vu » : seulement si on a vu d'autres prix que le prix barré, et aucun plus bas
  const meilleurPrixVu = (c) => { if (c.offre) return false; const v = prixVus(c).filter((x) => x.prix !== c.reg); return v.length > 0 && v.every((x) => x.prix >= c.prix); };
  const sieclesFermes = () => { try { return (sessionStorage.getItem("siecle-ferme") || "").split("|").filter(Boolean); } catch (e) { return []; } };
  // Un spécial à partager, qu'il vienne de la table speciaux (id) ou d'un produit sans ★ (« p:<produit>:<magasin> »)
  function specAPartager(id) {
    const s = state.spec.find((x) => String(x.id) === id); if (s) return s;
    const c = candidatsSiecle().find((x) => x.id === id);
    if (c) return { item: c.nom, magasin: c.magasin, prix: c.prix, prix_reg: c.reg, fin: c.fin };
    const of = id.startsWith("o:") && state.offres.find((x) => "o:" + x.id === id);
    if (of) return { item: of.produit, magasin: of.magasin, prix: of.prix, prix_reg: of.prix_reg, fin: of.fin };
    const m = /^p:([^:]+):(.+)$/.exec(id), p = m && state.prod.find((x) => x.id === m[1]), e = p && p.prix && p.prix[m[2]];
    return e && num(e.special) != null ? { item: p.nom, magasin: m[2], prix: num(e.special), prix_reg: null, fin: e.finSpecial || null } : null;
  }
  // ---------- Bilan du mois (maquettes de déc. 2026) : du 1er au 7, une bande sur l'Accueil; la fenêtre compare le mois passé
  // au mois d'avant, avec ce que l'app garde déjà (economies, mouvements). Rien de calculé par l'IA, aucune table de plus.
  const MOIS_NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const moisDe = (decalage) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + decalage); return { cle: d.toISOString().slice(0, 7), nom: MOIS_NOMS[d.getMonth()] }; };
  const deMois = (nom) => (/^[aeiouéèêh]/i.test(nom) ? "d'" : "de ") + nom;
  let bilanMois = null; // { mois, avant, eco, ecoAvant, spec, specAvant, sous, sousAvant, soirs, soirsAvant }
  async function calculerBilanMois() {
    const m = moisDe(-1), a = moisDe(-2);
    const ecoDe = (cle) => state.eco.filter((e) => String(e.date_achat || "").startsWith(cle));
    const somme = (l) => l.reduce((t, e) => t + (num(e.montant) || 0), 0);
    let mv = [];
    try {
      const { data, error } = await sb.from("mouvements").select("type, jour").eq("type", "conso").gte("jour", a.cle + "-01");
      if (!error && Array.isArray(data)) mv = data;
    } catch (e) { /* pas de registre : on compte 0 soirée */ }
    const soirs = (cle) => new Set(mv.filter((r) => String(r.jour || "").startsWith(cle)).map((r) => r.jour)).size;
    const em = ecoDe(m.cle), ea = ecoDe(a.cle);
    bilanMois = { mois: m.nom, avant: a.nom, eco: somme(em), ecoAvant: somme(ea),
      spec: em.filter((e) => e.source === "special").length, specAvant: ea.filter((e) => e.source === "special").length,
      sous: em.length, sousAvant: ea.length, soirs: soirs(m.cle), soirsAvant: soirs(a.cle) };
    return bilanMois;
  }
  // La bande de l'Accueil : du 1er au 7 du mois, tant qu'on ne l'a pas fermée pour ce mois
  function bandeBilanMois() {
    if (!state.userId || new Date().getDate() > 7) return "";
    const m = moisDe(-1);
    if (lsGet("bilan-mois-ferme." + state.userId) === m.cle) return "";
    const eco = state.eco.filter((e) => String(e.date_achat || "").startsWith(m.cle)).reduce((t, e) => t + (num(e.montant) || 0), 0);
    return `<div class="bilan-bande"><button class="bilan-bande-go" type="button" data-bilan-mois><span aria-hidden="true">📊</span><span><b>Votre bilan ${deMois(m.nom)} est prêt</b><small>${eco > 0 ? money(eco) + " économisés · touchez pour voir le détail" : "Touchez pour voir le détail"}</small></span><span aria-hidden="true">›</span></button>
      <button class="bilan-bande-x" type="button" data-bilan-mois-fermer aria-label="Cacher le bilan">✕</button></div>`;
  }
  async function ouvrirBilanMois() {
    const b = await calculerBilanMois();
    const ecart = (n, av, unite, plusBien) => {
      const d = n - av; if (!av && !n) return '<span class="bm-fl">—</span>';
      if (Math.abs(d) < 0.005) return '<span class="bm-fl">pareil</span>';
      const bien = plusBien ? d > 0 : d < 0;
      return `<span class="bm-fl${bien ? " bien" : ""}">${d > 0 ? "▲" : "▼"} ${unite === "$" ? money(Math.abs(d)) : Math.abs(d)} ${d > 0 ? "de plus" : "de moins"}</span>`;
    };
    const ligne = (t, n, o) => `<li><span>${t}</span><b class="mono">${n}</b>${o}</li>`;
    const phrase = b.eco > b.ecoAvant ? `Beau mois! Vous avez économisé ${money(b.eco - b.ecoAvant)} de plus qu'en ${b.avant}.`
      : b.eco > 0 ? `Vous avez économisé ${money(b.eco)} en ${b.mois}. Lisez vos factures : chaque rabais compte.`
      : `Lisez vos factures en ${moisDe(0).nom} : je noterai chaque article payé sous son prix habituel.`;
    $("#bilan-mois-corps").innerHTML = `<div class="bm-cath"><img src="https://compte.letabli.ai/personnages/catherine.webp" alt="" width="44" height="44"><p>${esc(phrase)}</p></div>
      <ul class="bm-liste">
        ${ligne("Économisé", money(b.eco) || "0,00 $", ecart(b.eco, b.ecoAvant, "$", true))}
        ${ligne("Spéciaux pris", b.spec, ecart(b.spec, b.specAvant, "", true))}
        ${ligne("Articles payés sous le prix", b.sous, ecart(b.sous, b.sousAvant, "", true))}
        ${ligne("Soirées « Qu'avez-vous mangé? »", b.soirs, ecart(b.soirs, b.soirsAvant, "", true))}
      </ul>
      <p class="hint">Comparé ${deMois(b.avant).replace(/^de /, "à ").replace(/^d'/, "à ")}. Calculé avec vos factures lues et vos soirées notées.</p>`;
    $("#bilan-mois-titre").textContent = `Votre bilan ${deMois(b.mois)}`;
    $("#bilan-mois").hidden = false;
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-bilan-mois]")) { ouvrirBilanMois(); return; }
    if (e.target.closest("[data-bilan-mois-fermer]")) { lsSet("bilan-mois-ferme." + state.userId, moisDe(-1).cle); renderAccueil(); return; }
    if (e.target.closest("[data-bilan-mois-x]") || e.target === $("#bilan-mois")) { $("#bilan-mois").hidden = true; return; }
    if (e.target.closest("[data-bilan-mois-partager]")) {
      $("#bilan-mois").hidden = true;
      offrirBilan = bilanMois; ouvrirOffrir("bilan");
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#bilan-mois").hidden) $("#bilan-mois").hidden = true; });

  function renderAccueil() {
    const box = $("#accueil-corps"); if (!box) return;
    const h = new Date().getHours(), salut = h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
    const nom = prenom((moiMembre() || {}).nom);
    const dateTxt = new Date().toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" });
    const lid = idListeActive();
    const aAcheter = state.liste.filter((i) => !i.fait && (i.liste_id === lid || (!i.liste_id && lid === (listesTriees()[0] || {}).id)));
    const exp = bientot();
    const epuises = state.prod.filter((p) => dansLieu(p) && p.minimum != null && Number(p.stock || 0) === 0).length;
    // L'inventaire est préférable, jamais essentiel : son absence n'est pas un problème
    const sansInventaire = !epuises && !state.inv.some((r) => r.lieu_id === idLieu() && Number(r.stock || 0) > 0);
    const magsLieu = new Set(stores().map(norm));
    const spec = state.spec.filter((s) => !s.ignore && magsLieu.has(norm(s.magasin)) && (!s.fin || s.fin >= today()));
    const quand = (p) => { const j = joursAvant(p.peremption); return j < 0 ? "déjà périmé" : j === 0 ? "périmé aujourd'hui" : j === 1 ? "périmé demain" : "périmé dans " + j + " jours"; };
    const pluriel = (n, un, plus) => n > 1 ? plus : un;
    // 1. Le spécial du siècle
    const tous = candidatsSiecle(), fermes = sieclesFermes(), ds = tous.find((c) => !fermes.includes(c.id)) || null;
    const aDesMagasins = stores().length > 0, litCirculaires = !state.foyer || state.foyer.circulaires !== false;
    const rienSiecle = tous.length ? "" : `<section class="acc-siecle-vide"><span aria-hidden="true">🔥</span><p>${aDesMagasins ? `Pas de spécial du siècle cette semaine.${litCirculaires ? " Je relis les circulaires chaque jeudi." : ""}` : "Choisissez vos épiceries dans Réglage : je chercherai le spécial du siècle."}</p></section>`;
    const siecle = ds ? `<section class="acc-siecle"><div class="acc-siecle-tete">🔥 Le spécial du siècle</div>
      <p class="acc-siecle-gros">${esc(ds.nom)} à ${money(ds.prix)} chez ${esc(ds.magasin)}</p>
      <p class="acc-siecle-detail">${ds.offre ? `${ds.offre.exemple ? "[Exemple] " : ""}${ds.raison} ` : ""}${ds.detail ? esc(ds.detail.replace(/\.\s*$/, "")) + ". " : ""}Au lieu de ${money(ds.reg)} : −${Math.round((1 - ds.prix / ds.reg) * 100)} %.${meilleurPrixVu(ds) ? " Le meilleur prix que j'ai vu pour ce produit." : ""}${ds.fin ? " Jusqu'au " + new Date(ds.fin + "T12:00").toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", month: "long" }) + "." : ""}</p>
      <div class="acc-siecle-actions">${dansListe(ds.nom, lid) ? '<span class="acc-siecle-ok">✓ Dans la liste</span>' : `<button class="btn" type="button" data-siecle-ajout="${esc(ds.id)}">Ajouter</button>`}
        <button class="btn ghost" type="button" data-acc-vue="speciaux">Ouvrir</button>
        <button class="btn ghost" type="button" data-spshare="${esc(ds.id)}">↗ Partager</button>
        <button class="acc-siecle-x" type="button" data-siecle-fermer="${esc(ds.id)}" aria-label="Cacher ce spécial">✕</button></div></section>` : rienSiecle;
    // 2. Catherine prévoit pour vous
    const prevus = previsions.liste.filter((x) => !dansListeLieu(x.p)), vues = prevus.slice(0, 4), autres = prevus.slice(4); // les mêmes noms que la liste du samedi
    const pc = Math.round(Math.min(4, previsions.semaines) / 4 * 100);
    const prevoit = `<section class="acc-prevoit"><div class="acc-prevoit-tete"><img src="https://compte.letabli.ai/personnages/catherine.webp" alt="" width="48" height="48"><div><b>Catherine prévoit pour vous</b><small>Ce qui va manquer, avant que ça manque.</small></div></div>
      ${vues.length ? `<ul class="acc-prevoit-liste">${vues.map((x) => `<li><div><b>${esc(x.p.nom)}</b> : ${phraseManque(x)}<small>${esc(x.pourquoi)}</small></div><button class="btn ghost" type="button" data-prevoit-ajout="${x.p.id}">🛒 Ajouter</button></li>`).join("")}</ul>${autres.length ? `<p class="hint">Aussi à prévoir : ${autres.map((x) => esc(x.p.nom)).join(", ")}.</p>` : ""}
        ${vues.length > 1 ? '<button class="btn" type="button" data-prevoit-tout>Ajouter</button>' : ""}`
        : `<p class="hint">${rienAPrevoir()}</p>`}
      <div class="acc-apprend"><div class="acc-apprend-barre"><span style="width:${pc}%"></span></div><small>Catherine apprend vos habitudes : ${Math.min(4, previsions.semaines)} semaine${previsions.semaines > 1 ? "s" : ""} sur 4. Plus vous vous servez du Commis (factures, listes, « Qu'avez-vous mangé? »), plus ses prévisions sont justes.</small></div></section>`;
    // 3. Les trois tuiles
    const tuile = (ic, titre, gros, detail, bouton, attr, vedette) => `<section class="acc-tuile${vedette ? " vedette" : ""}"><div class="acc-tuile-tete"><span aria-hidden="true">${ic}</span>${titre}</div>
      <p class="acc-tuile-gros">${gros}</p><p class="acc-tuile-detail">${detail}</p><button class="btn${vedette ? "" : " ghost"} acc-tuile-btn" type="button" ${attr}>${bouton}</button></section>`;
    const t1 = tuile("🛒", "À acheter", aAcheter.length ? `${aAcheter.length} ${pluriel(aAcheter.length, "article", "articles")}` : "La liste est vide",
      aAcheter.length ? `« ${esc(nomListe(lid))} » : ${aAcheter.slice(0, 3).map((i) => esc(i.nom)).join(", ")}${aAcheter.length > 3 ? "…" : ""}` : "Ajoutez ce qui manque depuis vos produits.", "Ouvrir", 'data-acc-vue="liste"', true);
    const t2 = tuile("🏠", "À la maison", exp.length ? esc(exp[0].nom) : sansInventaire ? "Rien de noté" : "Tout est frais",
      (exp.length ? `À manger en premier : ${quand(exp[0])}.${exp.length > 1 ? ` Et ${exp.length - 1} autre${exp.length > 2 ? "s" : ""}.` : ""}` : sansInventaire ? "Et c'est correct : tout le reste marche sans ça." : "Rien ne sera périmé d'ici 3 jours.") + (epuises ? ` ${epuises} ${pluriel(epuises, "produit épuisé", "produits épuisés")}.` : ""),
      "Ouvrir", 'data-acc-vue="maison"');
    const t3 = tuile("🍽️", "Ce soir", "Qu'est-ce qu'on mange?", exp.length ? `Un souper avec ce qui sera bientôt périmé (${exp.length}), en 20 minutes s'il le faut.` : "Un souper avec ce que vous avez à la maison, en 20 minutes s'il le faut.", "Trouver", "data-souper-ouvrir").replace('<button class="btn', `<button class="acc-recettes-lien" type="button" data-recettes-ouvrir>📖 Ouvrir</button><button class="btn`); // au-dessus du bouton; au téléphone, Recettes n'est pas dans la barre du bas
    // 4. Les trois petites cartes
    const mois = today().slice(0, 7), ecoMois = state.eco.filter((e) => String(e.date_achat || "").startsWith(mois)).reduce((t, e) => t + (num(e.montant) || 0), 0);
    const mini = (ic, gros, txt, attr, ton) => `<button class="acc-mini ${ton}" type="button" ${attr}><span class="acc-mini-ic" aria-hidden="true">${ic}</span><span class="acc-mini-gros">${gros}</span><span class="acc-mini-txt">${txt}</span></button>`;
    const journeeFaite = (state.config || {}).dernier_bilan === today();
    box.innerHTML = `<div class="acc-salut"><h2>${salut}${nom ? ", " + esc(nom) : ""}</h2><p>${dateTxt.charAt(0).toUpperCase() + dateTxt.slice(1)}</p></div>
      ${siecle}${prevoit}
      <div class="acc-tuiles">${t1}${t2}${t3}</div>
      <div class="acc-minis">
        ${mini("🏷️", String(spec.length), `${pluriel(spec.length, "spécial", "spéciaux")} pour vous cette semaine`, 'data-acc-vue="speciaux"', "orange")}
        ${mini("💰", money(ecoMois) || "0,00 $", "économisés ce mois-ci", "data-acc-eco", "vert")}
        ${mini("🍳", "Qu'avez-vous mangé?", journeeFaite ? "Noté aujourd'hui. Touchez pour corriger." : "Notez-le en 10 secondes : le frigo reste à jour.", "data-journee-ouvrir", "creme")}
      </div>${bandeBilanMois()}`;
    chargerPrevisions();
  }
  // Préparer la maison : 1) les lieux, 2) les rangements de chaque lieu, 3) le rappel du soir. Une étape à la fois;
  // la carte disparaît quand les trois sont réglées. Ce qui est confirmé est gardé sur l'appareil, par personne.
  const prepCle = (k) => `prep.${k}.${state.userId || ""}`;
  function etapesPrep() {
    const ls = lieuxTries();
    const rang = (l) => state.espaces.filter((x) => x.lieu_id === l.id).sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((x) => x.nom);
    return [
      { k: "lieux", done: lsGet(prepCle("lieux")) === "1", t: "Lieu",
        d: `Chaque endroit où vous gardez de la nourriture : la maison, le chalet, un condo… Vous avez : <b>${ls.map((l) => esc(l.nom)).join(", ") || "aucun lieu"}</b>.`,
        boutons: `<button class="btn ghost" type="button" data-prep-ajout="lieu">＋ Ajouter</button><button class="btn" type="button" data-prep-ok="lieux">Terminer</button>` },
      { k: "rangements", done: lsGet(prepCle("rangements")) === "1", t: "Le rangement de chaque lieu",
        d: `Frigo, garde-manger, congélateur, armoire… pour savoir où chaque produit est rangé.<ul class="prep-rang">${ls.map((l) => `<li><b>${esc(l.nom)}</b> : ${rang(l).map(esc).join(", ") || "aucun rangement"}</li>`).join("")}</ul>`,
        boutons: `<button class="btn ghost" type="button" data-prep-ajout="rangement">＋ Ajouter</button><button class="btn" type="button" data-prep-ok="rangements">Terminer</button>` },
      { k: "rappel", done: rappelActif || lsGet(prepCle("rappel")) === "non", t: "Le rappel du soir",
        d: "Voulez-vous une notification chaque soir à 21 h pour noter ce qui a été mangé dans la journée? Trente secondes, et l'inventaire reste juste.",
        boutons: `<button class="btn" type="button" data-prep-rappel="oui">Activer</button><button class="btn ghost" type="button" data-prep-rappel="non">Passer</button>` },
      // Puis les autres étapes de « Bien démarrer » (écran d'accueil, produits, réserves, liste, spéciaux); le rappel est déjà posé plus haut
      ...etapesDemarrer().filter((x) => x.k !== "rappel").map((x) => ({ k: x.k, done: x.done, t: esc(x.t), d: esc(x.d),
        boutons: `<button class="btn" type="button" data-prep-act="${x.k}">${esc(x.b)}</button>` })),
    ];
  }
  function prepAccueil() {
    if (!state.userId) return "";
    const st = etapesPrep(), n = st.filter((x) => x.done).length;
    if (n === st.length) return "";
    const next = st.find((x) => !x.done);
    return `<section class="prep" aria-labelledby="prep-titre">
      <div class="prep-tete"><h2 id="prep-titre">Préparer votre maison</h2><span class="onb-count">${n} / ${st.length}</span></div>
      <ol class="prep-liste">${st.map((x) => `<li class="${x.done ? "done" : x === next ? "next" : ""}"><span class="onb-dot">${x.done ? "✓" : ""}</span>
        <div><b>${x.t}</b>${x === next ? `<div class="prep-texte">${x.d}</div><div class="prep-actions">${x.boutons}</div>` : ""}</div></li>`).join("")}</ol>
    </section>`;
  }
  function ouvrirAjoutLieu() { ouvrirCreerLieu(); }
  function ouvrirAjoutRangement() {
    showView("maison"); const d = $("#gerer-espaces"); if (d) { d.classList.add("montrer"); d.open = true; }
    setTimeout(() => { const i = $("#in-espace"); i.scrollIntoView({ block: "center" }); i.focus(); }, 30);
  }
  document.addEventListener("click", async (e) => {
    const pa = e.target.closest("[data-prep-ajout]"); if (pa) { pa.dataset.prepAjout === "lieu" ? ouvrirAjoutLieu() : ouvrirAjoutRangement(); return; }
    const po = e.target.closest("[data-prep-ok]"); if (po) { lsSet(prepCle(po.dataset.prepOk), "1"); renderAccueil(); return; }
    const pact = e.target.closest("[data-prep-act]"); if (pact) { const x = etapesDemarrer().find((y) => y.k === pact.dataset.prepAct); if (x) x.act(); return; }
    const pr = e.target.closest("[data-prep-rappel]");
    if (pr) {
      if (pr.dataset.prepRappel === "non") { lsSet(prepCle("rappel"), "non"); renderAccueil(); return; }
      pr.disabled = true; await activerRappel(); renderAccueil(); return;
    }
    const v = e.target.closest("[data-acc-vue]"); if (v) { showView(v.dataset.accVue); scrollTo(0, 0); return; }
    const pa1 = e.target.closest("[data-prevoit-ajout]"), pt = e.target.closest("[data-prevoit-tout]");
    if (pa1 || pt) {
      const lid = idListeActive(); if (!lid) return;
      const ps = pt ? previsions.liste.filter((x) => !dansListeLieu(x.p)).map((x) => x.p) : [state.prod.find((p) => p.id === pa1.dataset.prevoitAjout)].filter(Boolean);
      const lignes = ps.filter((p) => !dansListe(p.nom, lid)).map((p) => ({ nom: p.nom, liste_id: lid }));
      if (!lignes.length) return;
      (pa1 || pt).disabled = true;
      if (await run(sb.from("epicerie").insert(lignes), `${lignes.length > 1 ? lignes.length + " articles ajoutés" : "« " + lignes[0].nom + " » ajouté"} à « ${nomListe(lid)} ».`)) scheduleReload("epicerie");
      else (pa1 || pt).disabled = false;
      return;
    }
    const sa = e.target.closest("[data-siecle-ajout]");
    if (sa) {
      const sp = specAPartager(sa.dataset.siecleAjout), lid = idListeActive(); if (!sp || !lid) return;
      sa.disabled = true;
      if (await run(sb.from("epicerie").insert({ nom: sp.item, liste_id: lid }), `« ${sp.item} » ajouté à « ${nomListe(lid)} ».`)) scheduleReload("epicerie");
      else sa.disabled = false;
      return;
    }
    const sf = e.target.closest("[data-siecle-fermer]"); if (sf) { try { sessionStorage.setItem("siecle-ferme", [...sieclesFermes(), sf.dataset.siecleFermer].join("|")); } catch (err) {} renderAccueil(); return; }
    if (e.target.closest("[data-acc-eco]")) { const d = $("#economies details"); if (d) d.open = true; $("#economies").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (e.target.closest("[data-acc-ajouter]")) { showView("liste"); const i = $("#in-liste"); i.scrollIntoView({ block: "center" }); i.focus(); }
  });

  // ---------- render
  // ---------- plusieurs listes
  let listeActive = null;
  try { listeActive = localStorage.getItem("liste-active"); } catch (e) {}
  const listesTriees = () => state.listes.filter((l) => !l.lieu_id || l.lieu_id === idLieu() || !state.lieux.some((x) => x.id === l.lieu_id)).sort((a, b) => (a.ordre - b.ordre) || String(a.cree).localeCompare(String(b.cree)));
  const idListeActive = () => { const l = state.listes.find((x) => x.id === listeActive) || listesTriees()[0]; return l ? l.id : null; };
  const nomListe = (id) => (state.listes.find((x) => x.id === id) || {}).nom || "la liste";
  const listeDe = (p) => (p && p.liste_id && listesTriees().some((l) => l.id === p.liste_id)) ? p.liste_id : idListeActive();
  // L'article non coché de ce produit dans une liste du lieu ouvert (s'il y en a un)
  const dansListeLieu = (p) => { const ids = new Set(listesTriees().map((l) => l.id)); return state.liste.find((i) => !i.fait && ids.has(i.liste_id) && norm(i.nom) === norm(p.nom)); };
  const dansListe = (nom, lid) => state.liste.some((i) => !i.fait && i.liste_id === lid && norm(i.nom) === norm(nom));
  // Les recettes envoyées par courriel : où elles en sont (reçue, en relecture, publiée), au haut de Recette
  async function chargerEnvoyees() {
    const box = $("#recettes-envoyees"); if (!box) return;
    let rs = [];
    try { const { data, error } = await sb.rpc("mes_recettes_envoyees"); if (!error) rs = data || []; } catch (e) { /* rien */ }
    if (!rs.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<article class="att env"><div class="att-tete"><span class="att-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 6h18v12H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m3 7 9 6 9-6"/></svg></span>
      <div><h3>Recette reçue par courriel</h3><p class="att-meta">Acceptez-la pour l’ajouter aux recettes du foyer : Catherine la met en fiche, vous la vérifiez.</p></div></div>
      <ul class="env-liste">${rs.map((r) => `<li><span class="env-nom">${esc(r.nom)}</span><span class="env-gestes"><button class="btn ghost" type="button" data-env-voir="${esc(r.id)}" aria-expanded="false">Voir</button><button class="btn ghost" type="button" data-env-non="${esc(r.id)}">Refuser</button><button class="btn" type="button" data-env-ok="${esc(r.id)}">Accepter</button></span></li>`).join("")}</ul></article>`;
  }
  $("#recettes-envoyees").addEventListener("click", async (e) => {
    // « Voir » : le texte reçu, sous la recette, avant de décider (Francois, 18 décembre 2026)
    const voir = e.target.closest("[data-env-voir]");
    if (voir) {
      const li = voir.closest("li"), deja = li.querySelector(".env-texte");
      if (deja) { deja.remove(); voir.setAttribute("aria-expanded", "false"); voir.textContent = "Voir"; return; }
      voir.disabled = true;
      const { data, error } = await sb.rpc("voir_recette_envoyee", { p_id: voir.dataset.envVoir });
      voir.disabled = false;
      const d = !error && data && data[0];
      const bloc = document.createElement("div"); bloc.className = "env-texte";
      bloc.innerHTML = d && (d.texte || d.site) ? `${d.texte ? `<p>${esc(d.texte)}</p>` : ""}${d.site && /^https?:\/\//i.test(d.site) ? `<a href="${esc(d.site)}" target="_blank" rel="noopener noreferrer">Ouvrir la page de la recette</a>` : ""}` : `<p class="hint">Le texte de cette recette n'est pas disponible.</p>`;
      li.appendChild(bloc); voir.setAttribute("aria-expanded", "true"); voir.textContent = "Fermer";
      return;
    }
    const ok = e.target.closest("[data-env-ok]"), non = e.target.closest("[data-env-non]"); if (!ok && !non) return;
    if (ok) { if (window.Recettes && Recettes.lireEnvoi) Recettes.lireEnvoi(ok.dataset.envOk); return; }
    non.disabled = true;
    const { data, error } = await sb.rpc("decider_recette_envoyee", { p_id: non.dataset.envNon, p_decision: "refuse" });
    if (error || !data) { status("La recette n'a pas été retirée. Réessayez."); non.disabled = false; return; }
    status("Recette refusée."); chargerEnvoyees();
  });

  // Reçu par courriel (ajouter@lecommis.ai) : les articles attendent l'accord du foyer avant d'entrer dans une liste
  // (Francois, 18 décembre 2026 : « il faudrait approuver avant »; puis « le UI n'est pas beau » et « la liste reçue a disparu »).
  // Chaque article est une pastille (touchée = retirée); on choisit la liste, ou on en crée une, avant d'ajouter.
  const att = { retires: new Set(), liste: {}, nom: {}, ouvert: new Set() };
  const NOUVELLE = "__nouvelle";
  // Par défaut, la liste affichée à l'écran (Francois, 18 décembre 2026 : « ajouter n'a pas été dans la bonne liste »)
  const attListeDefaut = (b) => idListeActive() || (b.liste_id && listesTriees().some((l) => l.id === b.liste_id) ? b.liste_id : (listesTriees()[0] || {}).id);
  const attDest = (b) => att.liste[b.id] === NOUVELLE || listesTriees().some((l) => l.id === att.liste[b.id]) ? att.liste[b.id] : attListeDefaut(b);
  function attChoisis(b) {
    const dest = attDest(b), vus = new Set();
    return (b.articles || []).map((a, k) => ({ ...a, k, deja: dest !== NOUVELLE && dansListe(a.nom, dest) }))
      .filter((a) => !a.deja && !att.retires.has(b.id + ":" + a.k)).filter((a) => { const n = norm(a.nom); if (vus.has(n)) return false; vus.add(n); return true; });
  }
  function renderAttente() {
    const box = $("#ajouts-attente"); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.matches("input")) return; // on tape le nom d'une nouvelle liste
    box.innerHTML = state.attente.map((b) => {
      const arts = Array.isArray(b.articles) ? b.articles : [], dest = attDest(b), ouvert = att.ouvert.has(b.id) || arts.length <= 16;
      const qui = (state.membres.find((m) => m.email && b.de && m.email.toLowerCase() === b.de.toLowerCase()) || {}).nom || b.par || "";
      const heure = b.cree ? new Date(b.cree).toLocaleTimeString("fr-CA", { hour: "numeric", minute: "2-digit" }).replace(":", " h ") : "";
      const n = attChoisis(b).length;
      const pastille = (a, k) => {
        const deja = dest !== NOUVELLE && dansListe(a.nom, dest), on = !deja && !att.retires.has(b.id + ":" + k);
        return `<button type="button" class="att-art${deja ? " deja" : ""}" data-att-art="${esc(b.id)}:${k}" aria-pressed="${on}" ${deja ? `disabled title="Déjà dans « ${esc(nomListe(dest))} »"` : ""}>
          <span class="att-coche" aria-hidden="true">${deja ? "✓" : on ? "✓" : "＋"}</span><span class="att-nom">${esc(a.nom)}</span>${deja ? `<span class="att-qte">déjà là</span>` : a.qte ? `<span class="att-qte">${esc(a.qte)}</span>` : ""}</button>`;
      };
      return `<article class="att" data-attente="${esc(b.id)}">
        <div class="att-tete"><span class="att-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M3 6h18v12H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="m3 7 9 6 9-6"/></svg></span>
          <div><h3>Reçu par courriel</h3><p class="att-meta">${[qui && `De ${esc(qui)}`, b.sujet && `« ${esc(b.sujet)} »`, heure && `à ${esc(heure)}`].filter(Boolean).join(" · ")}</p></div></div>
        <p class="att-aide">${arts.length} article${arts.length > 1 ? "s" : ""}${ouvert ? "" : `, dont ${arts.length - 12} cachés`}. Touchez un article pour le retirer.</p>
        <div class="att-arts">${arts.map((a, k) => (ouvert || k < 12 ? pastille(a, k) : "")).join("")}${ouvert ? "" : `<button type="button" class="att-plus" data-att-plus="${esc(b.id)}" aria-label="Afficher les ${arts.length - 12} autres articles">Afficher</button>`}</div>
        ${(b.recettes || []).length ? `<p class="att-rec">📖 ${b.recettes.length > 1 ? `${b.recettes.length} recettes reçues aussi` : "Une recette reçue aussi"} : ${b.recettes.map(esc).join(", ")}. L’équipe les relit, puis elles paraîtront dans Recette.</p>` : ""}
        <div class="att-dest"><label for="att-l-${esc(b.id)}">Dans la liste</label>
          <select id="att-l-${esc(b.id)}" data-att-liste="${esc(b.id)}">${listesTriees().map((l) => `<option value="${esc(l.id)}" ${l.id === dest ? "selected" : ""}>${esc(l.nom)}</option>`).join("")}<option value="${NOUVELLE}" ${dest === NOUVELLE ? "selected" : ""}>＋ Nouvelle liste</option></select>
          ${dest === NOUVELLE ? `<input data-att-nom="${esc(b.id)}" value="${esc(att.nom[b.id] || "")}" placeholder="Nom de la liste (ex. Festin de Noël)" maxlength="60" aria-label="Nom de la nouvelle liste">` : ""}</div>
        <div class="att-pied"><span class="att-compte">${n} sur ${arts.length}</span>
          <button class="btn ghost" type="button" data-attente-non="${esc(b.id)}">Refuser</button><button class="btn" type="button" data-attente-ok="${esc(b.id)}" ${n ? "" : "disabled"}>Ajouter</button></div>
      </article>`;
    }).join("");
  }
  $("#ajouts-attente").addEventListener("change", (e) => {
    const s = e.target.closest("[data-att-liste]"); if (!s) return;
    att.liste[s.dataset.attListe] = s.value; renderAttente();
    if (s.value === NOUVELLE) setTimeout(() => { const i = $(`[data-att-nom="${s.dataset.attListe}"]`); if (i) { i.focus(); i.select(); } }, 30);
  });
  $("#ajouts-attente").addEventListener("input", (e) => { const i = e.target.closest("[data-att-nom]"); if (i) att.nom[i.dataset.attNom] = i.value; });
  $("#ajouts-attente").addEventListener("click", async (e) => {
    const t = e.target.closest("[data-att-art]");
    if (t) { const k = t.dataset.attArt; if (att.retires.has(k)) att.retires.delete(k); else att.retires.add(k); return renderAttente(); }
    const plus = e.target.closest("[data-att-plus]"); if (plus) { att.ouvert.add(plus.dataset.attPlus); return renderAttente(); }
    const ok = e.target.closest("[data-attente-ok]"), non = e.target.closest("[data-attente-non]");
    const id = ok ? ok.dataset.attenteOk : non ? non.dataset.attenteNon : null; if (!id) return;
    const b = state.attente.find((x) => x.id === id); if (!b) return;
    const bouton = ok || non; bouton.disabled = true;
    if (ok) {
      let lid = attDest(b);
      if (lid === NOUVELLE) { // créer la liste d'abord, comme « ＋ Liste »
        const nom = String(att.nom[id] || "").trim().slice(0, 60);
        if (!nom) { status("Donnez un nom à la nouvelle liste."); bouton.disabled = false; return; }
        const exist = listesTriees().find((x) => norm(x.nom) === norm(nom));
        if (exist) lid = exist.id;
        else {
          const ordre = Math.max(0, ...state.listes.map((x) => x.ordre || 0)) + 1;
          const { data, error } = await sb.from("listes").insert({ nom, ordre, lieu_id: idLieu() }).select("*").single();
          if (error || !data) { status("La liste n'a pas pu être créée. Réessayez."); bouton.disabled = false; return; }
          state.listes.push(data); lid = data.id;
        }
      }
      att.liste[id] = lid;
      const lignes = attChoisis(b).map((a) => ({ nom: a.nom, qte: a.qte || "", liste_id: lid }));
      if (lignes.length && !(await run(sb.from("epicerie").insert(lignes), `${lignes.length} article${lignes.length > 1 ? "s ajoutés" : " ajouté"} à « ${nomListe(lid)} ».`))) { bouton.disabled = false; return; }
      choisirListe(lid);
    }
    const { error } = await sb.from("ajouts_attente").delete().eq("id", id);
    if (error) { status("L’envoi n’a pas été retiré. Réessayez."); bouton.disabled = false; return; }
    if (non) status("Envoi refusé : rien n’a été ajouté.");
    state.attente = state.attente.filter((x) => x.id !== id);
    [...att.retires].filter((x) => x.startsWith(id + ":")).forEach((x) => att.retires.delete(x));
    delete att.liste[id]; delete att.nom[id]; att.ouvert.delete(id);
    scheduleReload("epicerie"); render();
  });
  let listeEnEdition = false, listeASupprimer = null;
  function choisirListe(id) { listeActive = id; try { localStorage.setItem("liste-active", id); } catch (e) {} render(); }
  function renderListes() {
    const act = idListeActive(), ls = listesTriees();
    const nb = (id) => state.liste.filter((i) => !i.fait && i.liste_id === id).length;
    // Un ✕ dans le nom de chaque liste pour l'effacer (demande de Francois, 9 décembre 2026); jamais sur la dernière liste
    const aSuppr = ls.find((l) => l.id === listeASupprimer), nArt = aSuppr ? state.liste.filter((x) => x.liste_id === aSuppr.id).length : 0;
    $("#listes-bar").innerHTML = ls.map((l) => `<span class="liste-chip-g${l.id === act ? " on" : ""}"><button class="fchip liste-chip" type="button" data-liste="${l.id}" aria-pressed="${l.id === act}">${esc(l.nom)} <span class="count">${nb(l.id)}</span></button>${ls.length > 1 ? `<button class="lc-x" type="button" data-listedel="${l.id}" aria-label="Effacer la liste ${esc(l.nom)}" title="Effacer la liste">✕</button>` : ""}</span>`).join("")
      + `<button class="fchip" type="button" data-liste-new aria-label="Nouvelle liste">＋ Liste</button>`
      + (aSuppr ? `<div class="lc-confirmer" role="alert"><span>Effacer la liste « ${esc(aSuppr.nom)} »${nArt ? ` et ses ${nArt} article${nArt > 1 ? "s" : ""}` : ""} ?</span>
          <button class="chip-btn danger" type="button" data-listedel-ok="${aSuppr.id}">Effacer</button><button class="chip-btn muted" type="button" data-listedel-annuler>Annuler</button></div>` : "");
    $("#f-nouvelle-liste").hidden = !listeEnEdition;
    const act2 = document.activeElement;
    if (act2 && act2.closest && act2.closest("#list-listes")) return;
    $("#list-listes").innerHTML = ls.map((l, i) => `<li>
        <input id="lst-${l.id}" value="${esc(l.nom)}" aria-label="Nom de la liste" data-listenom="${l.id}">
        <button class="icon" type="button" data-listemove="-1" data-id="${l.id}" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="icon" type="button" data-listemove="1" data-id="${l.id}" aria-label="Descendre" ${i === ls.length - 1 ? "disabled" : ""}>↓</button>
        ${ls.length > 1 ? `<button class="icon" type="button" data-listedel="${l.id}" aria-label="Supprimer ${esc(l.nom)}">✕</button>` : ""}
        ${listeASupprimer === l.id ? `<div class="move-row del-row"><span class="hint">Supprimer « ${esc(l.nom)} »${state.liste.some((x) => x.liste_id === l.id) ? " et ses " + state.liste.filter((x) => x.liste_id === l.id).length + " article(s)" : ""} ?</span>
          <div class="move-choices"><button class="chip-btn danger" type="button" data-listedel-ok="${l.id}">Supprimer</button><button class="chip-btn muted" type="button" data-listedel-annuler>Annuler</button></div></div>` : ""}
      </li>`).join("");
  }

  function render() {
    const pm = prodMap();

    // LISTE (la liste choisie)
    renderListes();
    renderAttente();
    const lid = idListeActive();
    $("#in-liste").placeholder = `Ajouter à « ${state.listes.length ? nomListe(lid) : "la liste"} »`;
    // Rangée par rayon (ordre des rayons de CATS), les articles achetés à la fin
    const rayonDe = (i) => { const p = pm.get(norm(i.nom)); const c = (p && p.categorie && p.categorie !== "Autre" && CATS.includes(p.categorie)) ? p.categorie : devinerCategorie(i.nom); return c || "Autre"; };
    const rangRayon = (i) => { const k = CATS.indexOf(rayonDe(i)); return k < 0 ? CATS.length : k; };
    const liste = state.liste.filter((i) => i.liste_id === lid || (!i.liste_id && lid === (listesTriees()[0] || {}).id)).sort((a, b) => (a.fait - b.fait) || (a.fait ? 0 : rangRayon(a) - rangRayon(b)) || (a.cree < b.cree ? -1 : 1));
    let rayonCourant = null;
    const enTete = (i) => {
      const r = i.fait ? "Dans le panier" : rayonDe(i);
      if (r === rayonCourant) return "";
      rayonCourant = r;
      return `<li class="cat-head" style="display:block">${esc(r)}</li>`;
    };
    const restants = liste.filter((i) => !i.fait);
    const lidsLieu = new Set(listesTriees().map((l) => l.id));
    $("#c-liste").textContent = state.liste.filter((i) => !i.fait && lidsLieu.has(i.liste_id)).length;
    if (!liste.length) {
      $("#list-liste").innerHTML = emptyBox(`« ${esc(nomListe(lid))} » est vide`, "On remplit la liste depuis Achats : touchez 🛒 à côté d'un produit. Les autres membres du foyer la voient aussitôt.") + '<button class="btn liste-vers-produits" type="button" data-acc-vue="produits">Ouvrir</button>';
      $("#liste-actions").hidden = true;
    } else {
      const saleNames = new Set(state.spec.filter((s) => !s.ignore).map((s) => norm(s.item)));
      $("#list-liste").innerHTML = `<ul class="list">${liste.map((i) => {
        const by = nameOf(i.par); const p = pm.get(norm(i.nom)); const b = p && bestOf(p);
        const onSale = saleNames.has(norm(i.nom)) || (b && b.special);
        const monte = !i.fait && p && stores().some((m) => hausse(p, m));
        const ph = photoOf(i, pm);
        if (i.id === editListe && brouillonListe) {
          const d = brouillonListe, autres = listesTriees();
          return `${enTete(i)}<li class="edit-item"><form class="f-edit-liste" data-id="${i.id}">
            <label class="mf" for="el-nom">Article</label>
            <input id="el-nom" data-el="nom" value="${esc(d.nom)}" required maxlength="80" autocomplete="off">
            <div class="el-ligne">
              <div><label class="mf" for="el-qte">Quantité</label><input id="el-qte" data-el="qte" value="${esc(d.qte)}" maxlength="20" placeholder="ex. 2, 1 kg" autocomplete="off"></div>
              ${autres.length > 1 ? `<div><label class="mf" for="el-liste">Liste</label><select id="el-liste" data-el="liste_id">${autres.map((l) => `<option value="${l.id}" ${l.id === d.liste_id ? "selected" : ""}>${esc(l.nom)}</option>`).join("")}</select></div>` : ""}
            </div>
            <div class="row-actions"><button class="btn" type="submit">Enregistrer</button><button class="link muted" type="button" data-el-annuler>Annuler</button></div>
          </form></li>`;
        }
        return `${enTete(i)}<li class="${i.fait ? "done" : ""}">
          <input type="checkbox" class="check" id="chk-${i.id}" data-id="${i.id}" ${i.fait ? "checked" : ""} aria-label="Acheté : ${esc(i.nom)}">
          ${thumb(ph, i.nom)}
          <div class="main editable" data-editliste="${i.id}" role="button" tabindex="0" aria-label="Corriger ${esc(i.nom)}"><div class="name">${esc(i.nom)}${i.qte ? ` <span class="meta">× ${esc(i.qte)}</span>` : ""}${monte ? '<span class="monte">a monté</span>' : ""}${onSale ? '<span class="sale">en spécial</span>' : ""}</div>
          <div class="meta">${b ? `Meilleur prix : <span class="mono">${money(b.val)}</span> chez ${esc(b.store)}` : ""}${b && by ? " · " : ""}${by ? `${i.par === "catherine" ? "✨ " : ""}ajouté par ${esc(by)}` : ""}</div></div>
          <button class="icon" data-del="epicerie" data-id="${i.id}" aria-label="Supprimer ${esc(i.nom)}">✕</button></li>`;
      }).join("")}</ul>`;
      const faits = liste.length - restants.length;
      $("#liste-actions").hidden = faits === 0;
      $("#liste-hint").textContent = faits ? `${faits} article${faits > 1 ? "s" : ""} coché${faits > 1 ? "s" : ""}` : "";
    }
    renderCompare(restants, pm);

    $("#stores").innerHTML = stores().map((m, ix) => `<span class="chip">${esc(m)}<button type="button" data-store="${ix}" aria-label="Retirer ${esc(m)}">✕</button></span>`).join("");

    // SPÉCIAUX
    const magsLieu = new Set(stores().map(norm)), pmSp = prodMap();
    const spec = state.spec.filter((s) => !s.ignore && magsLieu.has(norm(s.magasin)) && (() => { const p = pmSp.get(norm(s.item)); return !p || dansLieu(p); })())
      .sort((a, b) => norm(a.item).localeCompare(norm(b.item)) || (num(a.prix) || 0) - (num(b.prix) || 0));
    $("#c-speciaux").textContent = spec.length;
    $("#c-speciaux").classList.toggle("hot", spec.length > 0);
    const c = state.config;
    // Ce que Catherine surveille : les puces et la prochaine lecture; « Comment ça marche » replié (Francois, 19 décembre 2026 : « trop d'info »)
    const surv = surveilles(), mags = stores();
    const jeudi = (() => { const d = new Date(); d.setDate(d.getDate() + ((4 - d.getDay() + 7) % 7 || (d.getHours() >= 8 ? 7 : 0))); return d.toISOString().slice(0, 10); })();
    $("#agent-info").innerHTML = `
      <div class="surv-titre">Ce que Catherine surveille <span class="meta">${surv.length} produit${surv.length > 1 ? "s" : ""} ★</span></div>
      ${surv.length ? `<div class="surv-puces">${surv.map((p) => `<button class="fchip" type="button" data-survopen="${p.id}">★ ${esc(p.nom)}${p.prix_cible != null ? ` <span class="meta">sous ${money(num(p.prix_cible))}</span>` : ""}</button>`).join("")}<button class="link" type="button" data-survajout>Changer</button></div>`
        : `<p class="hint">Touchez l'étoile ☆ d'un produit dans Achats : je guetterai ses rabais. <button class="link" type="button" data-survajout>Choisir</button></p>`}
      <p class="surv-prochaine">Prochaine lecture des circulaires : <b>jeudi ${fmtDate(jeudi)}</b>${mags.length ? ` (${esc(mags.join(", "))})` : ""}.</p>
      <details class="surv-plus"><summary>Comment ça marche</summary>
        <ol class="surv-etapes">
          <li>Chaque jeudi matin, je lis les circulaires de ${mags.length ? esc(mags.join(", ")) : "vos épiceries (choisissez-les dans Réglage)"}.</li>
          <li>Je mets à jour jusqu'à 30 prix : vos produits ★ d'abord, puis ceux de la liste.</li>
          <li>Je vous montre ici les rabais qui vous concernent, chacun avec sa raison.</li>
        </ol>
        <p class="hint">${c && c.derniere_verif ? `Dernière lecture : ${fmtDate(c.derniere_verif)}.${c.resume ? ` ${esc(c.resume.split(".")[0])}.` : ""}` : "Première lecture à venir."} Vos prix changent aussi quand vous approuvez une facture ou les tapez dans la fiche d'un produit.</p>
      </details>`;
    // Une seule liste (maquettes de déc. 2026) : chaque spécial dit pourquoi il est là (★ sous votre prix cible, ★ vous le surveillez,
    // vous l'achetez souvent), le spécial du siècle en tête avec 🔥, et « ↗ Partager » sur chaque carte (60 jours gratuits avec le lien).
    const prodDe = (s) => pmSp.get(norm(s.item));
    const nomsSpec = new Set(spec.map((s) => norm(s.item)));
    const auj = today();
    const habituels = state.prod.filter((p) => dansLieu(p) && !p.surveiller && !nomsSpec.has(norm(p.nom))).flatMap((p) =>
      Object.entries(p.prix || {}).filter(([mag, e]) => e && e.special != null && magsLieu.has(norm(mag)) && (!e.finSpecial || e.finSpecial >= auj))
        .map(([mag, e]) => ({ p, magasin: mag, prix: Number(e.special), reg: e.reg != null ? Number(e.reg) : null, fin: e.finSpecial || null })));
    const siecle = candidatsSiecle()[0] || null, estSiecle = (id) => !!siecle && siecle.id === id;
    const cartes = [
      ...spec.map((s) => {
        const p = prodDe(s), pr = num(s.prix), rg = num(s.prix_reg);
        const raison = p && p.prix_cible != null ? `★ Sous votre prix cible (${money(num(p.prix_cible))})` : p && p.surveiller ? "★ Vous le surveillez" : p ? "Vous l'achetez souvent" : "Trouvé dans la circulaire";
        const rang = estSiecle(String(s.id)) ? 0 : p && p.prix_cible != null ? 1 : p && p.surveiller ? 2 : 3;
        return { rang, nom: s.item, magasin: s.magasin, prix: pr, reg: rang === 0 ? siecle.reg : rg, fin: s.fin, detail: s.detail, raison, siecle: rang === 0, spec: s, inList: state.liste.find((i) => !i.fait && norm(i.nom) === norm(s.item)) };
      }),
      ...habituels.map((h) => { const id = "p:" + h.p.id + ":" + h.magasin, s = estSiecle(id); return { rang: s ? 0 : 3, siecle: s, id, nom: h.p.nom, magasin: h.magasin, prix: h.prix, reg: s ? siecle.reg : h.reg, fin: h.fin, detail: s ? siecle.detail : "", raison: "Vous l'achetez souvent", p: h.p, inList: dansListeLieu(h.p) }; }),
    ].sort((a, b) => a.rang - b.rang || norm(a.nom).localeCompare(norm(b.nom)) || (a.prix || 0) - (b.prix || 0));
    const carte = (c) => `<div class="deal sp-carte${c.siecle ? " du-siecle" : ""}">
        <div class="sp-raisons">${c.siecle ? '<span class="sp-raison feu">🔥 Le spécial du siècle</span>' : ""}<span class="sp-raison">${esc(c.raison)}</span></div>
        <div><div class="store">${esc(c.magasin)}${c.fin ? ` · jusqu'au ${fmtDate(c.fin)}` : ""}</div><div class="name">${esc(c.nom)}</div></div>
        <div><div class="price">${c.prix != null ? money(c.prix) : ""}</div>${c.reg != null && c.prix != null && c.reg > c.prix ? `<div class="reg">${money(c.reg)}</div><div class="sp-eco">−${money(c.reg - c.prix)}</div>` : ""}</div>
        ${c.detail ? `<div class="detail">${esc(c.detail)}</div>` : ""}
        <div class="deal-actions">
          ${c.inList ? `<button class="btn dans-liste" data-horsliste="${c.inList.id}" type="button" aria-pressed="true" aria-label="${esc(c.nom)} est dans « ${esc(nomListe(c.inList.liste_id))} ». Toucher pour retirer" title="Dans « ${esc(nomListe(c.inList.liste_id))} » · toucher pour retirer">✓ Dans la liste</button>` : c.spec ? `<button class="btn" data-addfrom="${c.spec.id}" type="button">Ajouter</button>` : `<button class="btn" data-tolist="${c.p.id}" type="button">Ajouter</button>`}
          ${c.spec ? `<button class="btn ghost" data-spshare="${c.spec.id}" type="button">↗ Partager</button><button class="link muted" data-ignore="${c.spec.id}" type="button">Masquer</button>` : c.siecle ? `<button class="btn ghost" data-spshare="${esc(c.id)}" type="button">↗ Partager</button>` : ""}
          ${c.spec && /^https?:\/\//.test(c.spec.lien || "") ? `<a href="${esc(c.spec.lien)}" target="_blank" rel="noopener">Voir la circulaire</a>` : ""}
        </div></div>`;
    const sectionOffres = (s) => {
      const of = offresDuLieu().slice(0, 5); if (!of.length) return "";
      const lid = idListeActive();
      return `<section class="sp-offres"><h2 class="sp-titre">Gros rabais à découvrir</h2><p class="hint">Les meilleurs rabais de vos circulaires, même hors de vos produits.</p><div class="deals">${of.map((o) => {
        const feu = s && s.id === "o:" + o.id, dans = dansListe(o.produit, lid), prix = num(o.prix), reg = num(o.prix_reg);
        return `<div class="deal sp-carte${feu ? " du-siecle" : ""}">
          <div class="sp-raisons">${feu ? '<span class="sp-raison feu">🔥 Le spécial du siècle</span>' : ""}<span class="sp-raison">${offreConnue(o) ? "Gros rabais de la circulaire" : "Pas dans vos produits"}</span>${o.exemple ? '<span class="sp-raison exemple">Exemple</span>' : ""}</div>
          <div><div class="store">${esc(o.magasin)} · jusqu'au ${fmtDate(o.fin)}</div><div class="name">${esc(o.produit)}</div></div>
          <div><div class="price">${money(prix)}</div><div class="reg">${money(reg)}</div><div class="sp-eco">−${Math.round((1 - prix / reg) * 100)} %</div></div>
          <div class="detail">${esc([o.format, o.detail].filter(Boolean).join(", "))}</div>
          <div class="deal-actions">
            ${dans ? '<span class="sp-dans">✓ Dans la liste</span>' : `<button class="btn" data-offre-ajout="${esc(o.id)}" type="button">Ajouter</button>`}
            <button class="btn ghost" data-spshare="o:${esc(o.id)}" type="button">↗ Partager</button><button class="link muted" data-offre-masquer="${esc(o.id)}" type="button">Masquer</button>
            ${/^https:\/\//.test(o.lien || "") && !o.exemple ? `<a href="${esc(o.lien)}" target="_blank" rel="noopener">Voir la circulaire</a>` : ""}
          </div></div>`;
      }).join("")}</div></section>`;
    };
    $("#c-speciaux").textContent = cartes.length;
    $("#c-speciaux").classList.toggle("hot", cartes.length > 0);
    $("#list-spec").innerHTML = `<div class="sp-entete"><h2 class="sp-titre">Spécial de la semaine</h2><p class="hint">Ce que Catherine a trouvé dans les circulaires du jeudi pour vos produits.</p></div>`
      + (cartes.length ? `<div class="deals">${cartes.map(carte).join("")}</div>` : `<p class="sp-vide">Rien pour vous cette semaine. Catherine regarde de nouveau jeudi prochain.</p>`)
      + sectionOffres(siecle)
      + (spec.length > 1 ? `<div class="sp-tous"><button class="btn ghost" type="button" data-spshare="tous">↗ Partager</button><span class="hint">${OFFRIR_60_JOURS ? "Avec votre lien, vos proches essaient Le Commis 60 jours gratuitement." : "Avec votre lien, vos proches découvrent Le Commis."}</span></div>` : "")
      + `<p class="sp-rappel">Pour surveiller un autre produit : touchez ☆ dans <button class="link" type="button" data-acc-vue="produits">Achats</button>.</p>`;

    renderLieuGlobal();
    renderEco();
    renderProducts();
    renderProdLieux();
    renderMenuLieux();
    renderMaison();
    renderAccueil();
    if (state.userId) renderDemarrer();
    ensureUrls([...state.liste.map((i) => photoOf(i, pm)), ...state.prod.map((p) => p.photo)]);
  }

  function renderCompare(restants, pm) {
    const box = $("#compare");
    if (!restants.length) { box.innerHTML = ""; return; }
    const qty = (i) => { const q = num(i.qte); return q && q > 0 ? q : 1; };
    const rows = stores().map((s) => {
      let total = 0, miss = 0;
      restants.forEach((i) => { const p = pm.get(norm(i.nom)); const pr = p && priceAt(p, s); if (pr) total += pr.val * qty(i); else miss++; });
      return { s, total, miss, found: restants.length - miss };
    });
    const priced = rows.filter((r) => r.found > 0);
    if (!priced.length) {
      box.innerHTML = `<div class="compare"><h2>Où acheter cette semaine</h2><p class="hint">Aucun prix connu pour les articles de la liste. L'agent ajoute les prix chaque jeudi; vous pouvez aussi les inscrire dans l'onglet Achats.</p></div>`;
      return;
    }
    // Panier (bêta, 13 décembre 2026) : seule une épicerie qui a le prix de tous les articles peut être « la moins chère ».
    // Un panier incomplet paraît moins cher seulement parce qu'il lui manque des articles : il n'est jamais mis en vert.
    const complets = priced.filter((r) => r.miss === 0);
    const bestTotal = complets.length ? Math.min(...complets.map((r) => r.total)) : null;
    const maxTotal = Math.max(...priced.map((r) => r.total)) || 1;
    let mix = 0, mixMiss = 0; const perStore = {};
    restants.forEach((i) => { const p = pm.get(norm(i.nom)); const b = p && bestOf(p); if (b) { mix += b.val * qty(i); perStore[b.store] = (perStore[b.store] || 0) + 1; } else mixMiss++; });
    const sorted = [...rows].sort((a, b) => (b.found - a.found) || (a.total - b.total));
    box.innerHTML = `<div class="compare">
      <div class="compare-head"><h2>Où acheter cette semaine</h2><span class="hint">${restants.length} article${restants.length > 1 ? "s" : ""} à acheter</span></div>
      ${bestTotal === null ? `<p class="hint">Aucune épicerie n'a le prix de tous les articles : comparez avec prudence.</p>` : ""}
      <div class="bars">${sorted.map((r) => {
        const isBest = r.miss === 0 && bestTotal !== null && r.total === bestTotal;
        return `<div class="bar${isBest ? " best" : ""}"><span class="store-name">${esc(r.s)}</span>
          <span class="track"><span class="fill" style="display:block;width:${r.found ? Math.max(4, Math.round(r.total / maxTotal * 100)) : 0}%"></span></span>
          <span class="amt">${r.found ? money(r.total) : "—"}${r.miss ? `<br><span class="miss">${r.miss} sans prix</span>` : ""}</span></div>`;
      }).join("")}</div>
      ${Object.keys(perStore).length > 1 ? `<div class="mix">En achetant chaque article là où il est le moins cher : <b class="mono">${money(mix)}</b> (${Object.entries(perStore).map(([s, n]) => `${n} chez ${esc(s)}`).join(", ")})${mixMiss ? `, ${mixMiss} sans prix` : ""}.</div>` : ""}
      ${(() => {
        const hausses = restants.map((i) => { const p = pm.get(norm(i.nom)); if (!p) return null; const m = stores().find((x) => hausse(p, x)); return m ? { i, m, h: hausse(p, m) } : null; }).filter(Boolean);
        return hausses.length ? `<div class="hausses"><h3>Hausse de prix</h3><ul>${hausses.map((x) => `<li><span>${esc(x.i.nom)} <span class="meta">chez ${esc(x.m)}</span></span><span class="mono">${money(x.h.avant)} → <b>${money(x.h.apres)}</b> (+${money(x.h.apres - x.h.avant)})</span></li>`).join("")}</ul><p class="hint">Hausse du prix régulier dans les 60 derniers jours. Regardez si une autre épicerie l'a moins cher.</p></div>` : "";
      })()}
      <p class="hint">Totaux estimés avec les prix connus (spécial en cours, sinon prix régulier) et la quantité inscrite.</p>
    </div>`;
  }

  function renderProducts() {
    const ici = prodLieu();
    $("#c-produits").textContent = ici.length;
    const q = norm(search);
    const nSurv = ici.filter((p) => p.surveiller).length;
    // « Je n'en ai plus » : les produits suivis dans l'inventaire du lieu (une réserve existe) et tombés à 0
    const lidI = idLieu(), suivi = new Set(state.inv.filter((r) => r.lieu_id === lidI).map((r) => r.produit_id));
    const plus = (p) => suivi.has(p.id) && Number(p.stock || 0) === 0;
    $("#n-surv").textContent = nSurv; $("#n-plus").textContent = ici.filter(plus).length; $("#n-bas").textContent = ici.filter(estBas).length;
    renderAjouterA(ici.filter(plus));
    document.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === filtre)));
    const list = ici.filter((p) => (!q || norm([p.nom, p.marque, p.format, p.categorie].join(" ")).includes(q))
      && (filtre === "tous" || (filtre === "surv" && p.surveiller) || (filtre === "plus" && plus(p)) || (filtre === "bas" && estBas(p))));
    const ailleurs = q ? state.prod.filter((p) => !dansLieu(p) && norm([p.nom, p.marque, p.format].join(" ")).includes(q)) : [];
    const blocAilleurs = ailleurs.length ? `<div class="ailleurs"><p class="hint">Dans un autre lieu :</p>${ailleurs.slice(0, 8).map((p) => `<button class="fchip" type="button" data-lieuajout="${p.id}">＋ ${esc(p.nom)} <span class="meta">${esc((p.lieux || []).map((x) => nomLieu(x)).join(", "))}</span></button>`).join("")}</div>` : "";
    if (!ici.length && !ailleurs.length) { $("#list-prod").innerHTML = emptyBox(state.lieux.length > 1 ? `Aucun produit à « ${esc(nomLieu())} » pour l'instant` : "Aucun produit pour l'instant", "Ajoutez vos produits habituels ci-dessus, ou ajoutez simplement des articles à la liste : ils s'inscriront ici."); return; }
    if (!list.length) { $("#list-prod").innerHTML = filtre === "surv" && !q ? emptyBox("Aucun produit surveillé", "Touchez l'étoile ☆ à droite d'un produit pour que Catherine guette ses rabais chaque jeudi.")
      : filtre === "plus" && !q ? emptyBox("Rien d'épuisé", "Quand un produit de l'inventaire tombe à 0, il apparaît ici pour le remettre dans la liste.")
      : filtre === "bas" && !q ? emptyBox("Rien sous le minimum", "Donnez un minimum à un produit dans l'Inventaire : sous ce nombre, il apparaît ici.")
      : emptyBox("Aucun produit trouvé", `Rien ne correspond à « ${esc(search)} »${state.lieux.length > 1 ? ` à « ${esc(nomLieu())} »` : ""}.`) + blocAilleurs; return; }
    // Don't rebuild while someone types in a product's fields.
    const act = document.activeElement;
    if (act && act.closest && act.closest("#list-prod [data-stop]")) return;
    const groups = {};
    list.forEach((p) => { const c = p.categorie || "Autre"; (groups[c] = groups[c] || []).push(p); });
    const order = [...CATS, ...Object.keys(groups).filter((c) => !CATS.includes(c))];
    $("#list-prod").innerHTML = `<ul class="list">${order.filter((c) => groups[c]).map((c) =>
      `<li class="cat-head" style="display:block">${esc(c)}</li>` +
      groups[c].sort((a, b) => norm(a.nom).localeCompare(norm(b.nom))).map((p) => {
        const b = bestOf(p);
        return `<li class="prod-row" data-prod="${p.id}">
          ${thumb(p.photo, p.nom)}
          <div class="main"><div class="name">${esc(p.nom)}${b && b.special ? '<span class="sale">spécial</span>' : ""}</div>
          <div class="meta">${esc([p.marque, p.format, reservesAilleurs(p), p.surveiller && p.prix_cible != null ? "cible " + money(Number(p.prix_cible)) : ""].filter(Boolean).join(" · ")) || "&nbsp;"}</div></div>
          <div class="best-price">${b ? money(b.val) + `<small>${esc(b.store)}</small>` : "<small>aucun prix</small>"}</div>
          ${(() => { const dl = dansListeLieu(p); return `<button class="cart${dl ? " on" : ""}" type="button" data-tolist="${p.id}" aria-pressed="${dl ? "true" : "false"}" aria-label="${dl ? `Retirer ${esc(p.nom)} de « ${esc(nomListe(dl.liste_id))} »` : `Ajouter ${esc(p.nom)} à la liste d'épicerie`}" title="${dl ? `Dans « ${esc(nomListe(dl.liste_id))} » · toucher pour retirer` : "Ajouter à la liste d'épicerie"}">${dl ? "✓" : "🛒"}</button>`; })()}
          <button class="star${p.surveiller ? " on" : ""}" type="button" data-survtoggle="${p.id}" aria-pressed="${p.surveiller ? "true" : "false"}" aria-label="${p.surveiller ? "Ne plus surveiller" : "Surveiller les spéciaux de"} ${esc(p.nom)}">${p.surveiller ? "★" : "☆"}</button>
          ${openProd === p.id ? productDetail(p, b) : ""}
        </li>`;
      }).join("")).join("")}</ul>${blocAilleurs}`;
  }

  // Produits : « Ajouter à : » choisit la liste où vont les 🛒 (la liste active), « ＋ Créer » en crée une;
  // dessous, « Tout ajouter » met dans cette liste les produits épuisés qui n'y sont pas encore.
  let epuisesAAjouter = [];
  function renderAjouterA(epuises) {
    const box = $("#prod-ajouter-a"); if (!box) return;
    const act = idListeActive(), ls = listesTriees();
    box.innerHTML = `<span class="ajouter-a-tete">Ajouter à :</span>${ls.map((l) => `<button class="fchip" type="button" data-prod-liste="${l.id}" aria-pressed="${l.id === act}">${esc(l.nom)}</button>`).join("")}<button class="fchip ajouter-a-nouvelle" type="button" data-prod-nouvelle-liste>＋ Créer</button>`;
    epuisesAAjouter = epuises.filter((p) => !dansListe(p.nom, act));
    const n = epuisesAAjouter.length;
    $("#prod-epuises").innerHTML = n && act ? `<div class="bandeau-ajout"><span>${n > 1 ? "Vous n'avez plus" : "Vous n'avez plus de"} <b>${esc(epuisesAAjouter.slice(0, 3).map((p) => p.nom).join(", "))}</b>${n > 3 ? ` et ${n - 3} autre${n > 4 ? "s" : ""}` : ""} : pas encore dans « ${esc(nomListe(act))} ».</span><button class="btn" type="button" data-tout-ajouter>🛒 Ajouter</button></div>` : "";
  }

  // ---------- maison : espaces et réserves
  // ---------- plusieurs lieux (Maison, Chalet…) : chaque lieu a ses rangements et ses réserves
  let lieuActif = null;
  try { lieuActif = localStorage.getItem("lieu-actif"); } catch (e) {}
  const lieuxTries = () => [...state.lieux].sort((a, b) => (a.ordre - b.ordre) || String(a.cree).localeCompare(String(b.cree)));
  const idLieu = () => { const l = state.lieux.find((x) => x.id === lieuActif) || lieuxTries()[0]; return l ? l.id : null; };
  const nomLieu = (id) => (state.lieux.find((x) => x.id === (id || idLieu())) || {}).nom || "Maison";
  // Les champs de réserve du lieu ouvert sont posés sur chaque produit (p.stock, p.espace_id, p.minimum, p.peremption)
  function appliquerLieu() {
    const lid = idLieu(), par = new Map(state.inv.filter((r) => r.lieu_id === lid).map((r) => [r.produit_id, r]));
    state.prod.forEach((p) => { const r = par.get(p.id); p.stock = r ? Number(r.stock || 0) : 0; p.espace_id = r ? r.espace_id : null; p.minimum = r ? r.minimum : null; p.peremption = r ? r.peremption : null; });
  }
  async function majInv(pid, champs) {
    const lid = idLieu(); if (!lid) return false;
    const pp = state.prod.find((x) => x.id === pid); if (pp && !dansLieu(pp, lid)) ajouterAuLieu(pp, lid);
    let r = state.inv.find((x) => x.produit_id === pid && x.lieu_id === lid);
    if (!r) { r = { produit_id: pid, lieu_id: lid, stock: 0, espace_id: null, minimum: null, peremption: null }; state.inv.push(r); }
    Object.assign(r, champs); previsionsPerimees();
    const { error } = await sb.from("inventaire").upsert({ produit_id: pid, lieu_id: lid, ...champs, maj: new Date().toISOString() }, { onConflict: "produit_id,lieu_id" });
    if (error) { status("La modification n'a pas été enregistrée. Vérifiez votre connexion et réessayez."); console.error(error); scheduleReload("inventaire"); return false; }
    return true;
  }
  const reservesAilleurs = (p) => state.lieux.length > 1
    ? state.inv.filter((r) => r.produit_id === p.id && Number(r.stock || 0) > 0).map((r) => `${fmtQ(r.stock)} ${nomLieu(r.lieu_id)}`).join(" · ")
    : (Number(p.stock || 0) > 0 ? fmtQ(p.stock) + " à la maison" : "");
  let lieuEnEdition = false, lieuASupprimer = null;
  function choisirLieu(id) { lieuActif = id; try { localStorage.setItem("lieu-actif", id); } catch (e) {} appliquerLieu(); render(); assurerListeLieu(); }
  let creationListe = false;
  async function assurerListeLieu() {
    const lid = idLieu(); if (!lid || creationListe || !state.userId || listesTriees().length) return;
    creationListe = true;
    const { data } = await sb.from("listes").insert({ nom: "Épicerie", ordre: 1, lieu_id: lid }).select("*").single();
    creationListe = false; if (data) { state.listes.push(data); render(); }
  }
  // Sélecteur de lieu visible dans tous les onglets : Produits, Liste et Spéciaux suivent le lieu ouvert
  function renderLieuGlobal() {
    const box = $("#lieu-global"); if (!box) return;
    const ls = lieuxTries(), act = idLieu();
    if (!ls.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = `<span class="lg-titre" aria-hidden="true">📍</span>${ls.map((l) => `<button class="fchip" type="button" data-lieu="${l.id}" aria-pressed="${ls.length > 1 && l.id === act}">${esc(l.nom)}</button>`).join("")}<button class="fchip lg-ajout" type="button" data-lieu-new aria-label="Ajouter un lieu" aria-pressed="${lieuEnEdition}">＋ Lieu</button>`;
    const t = $("#stores-titre"); if (t) t.textContent = state.lieux.length > 1 ? `Épicerie · ${nomLieu()}` : "Épicerie";
    const lc = lieuCourant(), cpBox = $("#stores-cp");
    if (cpBox) { cpBox.hidden = !lc; $("#stores-cp-val").textContent = (lc && lc.code_postal) || "à donner"; }
    renderLieuTitre();
  }
  // Le lieu en titre des pages (demande de Francois, 9 décembre 2026) : « Maison ▾ » ouvre la liste des lieux et « ＋ Nouveau lieu ».
  // À l'ouverture de l'app, s'il y a plusieurs lieux, on demande d'abord lequel afficher (une fois par ouverture).
  function renderLieuTitre() {
    const box = $("#lieu-titre"); if (!box) return;
    const ls = lieuxTries(), act = idLieu();
    box.hidden = !ls.length;
    $("#lt-nom").textContent = ls.length ? nomLieu() : "";
    $("#lt-menu").innerHTML = ls.map((l) => `<button type="button" role="menuitemradio" aria-checked="${l.id === act}" data-lt-lieu="${l.id}">${l.id === act ? "✓ " : ""}${esc(l.nom)}</button>`).join("")
      + `<button type="button" role="menuitem" class="lt-nouveau" data-lt-nouveau>＋ Nouveau lieu</button>`;
    demanderLieu(ls);
    verifierEpiceries();
  }
  function fermerMenuLieu() { $("#lt-menu").hidden = true; $("#lt-btn").setAttribute("aria-expanded", "false"); }
  $("#lt-btn").addEventListener("click", (e) => {
    e.stopPropagation(); const m = $("#lt-menu"); m.hidden = !m.hidden; $("#lt-btn").setAttribute("aria-expanded", String(!m.hidden));
  });
  $("#lt-menu").addEventListener("click", (e) => {
    const l = e.target.closest("[data-lt-lieu]");
    if (l) { fermerMenuLieu(); choisirLieu(l.dataset.ltLieu); return; }
    if (e.target.closest("[data-lt-nouveau]")) { fermerMenuLieu(); ouvrirCreerLieu(); }
  });
  document.addEventListener("click", (e) => { if (!$("#lt-menu").hidden && !e.target.closest("#lieu-titre")) fermerMenuLieu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#lt-menu").hidden) fermerMenuLieu(); });
  let lieuDemande = false;
  try { lieuDemande = sessionStorage.getItem("lieu-demande") === "1"; } catch (e) {}
  // Catherine d'abord (Francois, 19 décembre 2026, Banc d'essai CM2) : tant que sa visite n'est pas faite, ni le lieu ni les épiceries
  // ne sont demandés; ils viennent après « Commencer ». Arrivé par un tour partagé, la visite attend : rien ne bloque alors.
  let sansVisite = false;
  const visiteDAbord = () => !sansVisite && !!state.userId && !!window.CommisGuide && !lsGet(cleAccueil());
  function demanderLieu(ls) {
    if (visiteDAbord() || lieuDemande || ls.length < 2 || !state.userId) return;
    const d = $("#lieu-demande"); if (!d || d.open) return;
    lieuDemande = true;
    try { sessionStorage.setItem("lieu-demande", "1"); } catch (e) {}
    const act = idLieu();
    $("#ld-choix").innerHTML = ls.map((l) => `<button type="button" class="btn${l.id === act ? "" : " ghost"}" data-ld-lieu="${l.id}">📍 ${esc(l.nom)}</button>`).join("");
    try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
  }
  $("#ld-choix").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ld-lieu]"); if (!b) return;
    $("#lieu-demande").close(); choisirLieu(b.dataset.ldLieu);
  });
  // Fermer sans choisir (Échap) garde le dernier lieu ouvert
  $("#lieu-demande").addEventListener("cancel", () => {});
  $("#lieu-demande").addEventListener("close", () => setTimeout(verifierEpiceries, 50));

  // ---------- Épiceries d'un lieu (demande de Francois, 9 décembre 2026) : le code postal, puis au moins une épicerie.
  // Demandées pour le lieu ouvert seulement, jamais pour un autre; « Plus tard » ferme, et on redemande à la prochaine ouverture (11 décembre 2026).
  // Catherine propose celles du coin (fonction epiceries-proches, recherche web, environ 2 ¢ par code postal) et les grandes chaînes.
  const CHAINES = ["Metro", "IGA", "Maxi", "Super C", "Provigo", "Walmart", "Costco"];
  // Une adresse ou un code postal (Francois, 18 décembre 2026 : « quand tu entres ton adresse, on te propose des commerces dans un rayon déterminé par toi »)
  const estCp = (v) => /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/i.test(String(v || "").trim());
  const cpValide = (v) => String(v || "").trim().length >= 3;
  const cpFormat = (v) => { const t = String(v || "").trim().replace(/\s+/g, " ").slice(0, 120); if (!estCp(t)) return t; const c = t.toUpperCase().replace(/\s+/g, ""); return c.slice(0, 3) + " " + c.slice(3); };
  let epRayon = 5;
  $("#f-ep-cp").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ep-rayon]"); if (!b) return;
    epRayon = +b.dataset.epRayon;
    document.querySelectorAll("#f-ep-cp [data-ep-rayon]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  });
  let epLieu = null, epChoisis = [], epProposees = [], epCherche = false;
  const proposeesCache = new Map();
  const epPlusTard = new Set();
  function verifierEpiceries() {
    const d = $("#ep-lieu"); if (!d || d.open || arriveTour || visiteDAbord() || !state.userId || ($("#lieu-demande") && $("#lieu-demande").open)) return;
    const l = state.lieux.find((x) => x.id === idLieu());
    if (l && !epPlusTard.has(l.id) && (!l.code_postal || !Array.isArray(l.magasins) || !l.magasins.length)) ouvrirEpiceries(l.id);
  }
  function ouvrirEpiceries(id, changer) {
    const l = state.lieux.find((x) => x.id === id); if (!l) return;
    epLieu = l.id; epChoisis = Array.isArray(l.magasins) ? [...l.magasins] : []; epProposees = proposeesCache.get((l.code_postal || "") + "|" + epRayon) || [];
    $("#ep-titre").textContent = state.lieux.length > 1 ? `Épicerie de « ${l.nom} »` : "Épicerie";
    $("#in-ep-cp").value = l.code_postal || ""; $("#ep-etat").textContent = "";
    renderEpChoix();
    const d = $("#ep-lieu"); $("#ep-plus-tard").textContent = changer ? "Annuler" : "Plus tard";
    try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
  }
  function renderEpChoix() {
    const noms = [...epChoisis];
    const ajoute = (n) => { if (n && !noms.some((x) => norm(x) === norm(n))) noms.push(n); };
    epProposees.forEach((e) => ajoute(e.nom)); CHAINES.forEach(ajoute);
    const detail = new Map(epProposees.map((e) => [norm(e.nom), e.detail]));
    $("#ep-choix").innerHTML = noms.map((n) => { const on = epChoisis.some((x) => norm(x) === norm(n)), d = detail.get(norm(n));
      return `<button type="button" class="fchip ep-chip" aria-pressed="${on}" data-ep="${esc(n)}"${d ? ` title="${esc(d)}"` : ""}>${on ? "✓ " : ""}${esc(n)}${d ? `<small>${esc(d.split(",").slice(-1)[0].trim())}</small>` : ""}</button>`; }).join("");
    const ok = cpValide($("#in-ep-cp").value) && epChoisis.length > 0;
    $("#ep-enregistrer").disabled = !ok || epCherche;
    $("#ep-enregistrer").textContent = epChoisis.length ? `Enregistrer (${epChoisis.length} épicerie${epChoisis.length > 1 ? "s" : ""})` : "Choisissez au moins une épicerie";
  }
  ["#ep-fermer", "#ep-plus-tard"].forEach((x) => $(x).addEventListener("click", () => $("#ep-lieu").close()));
  $("#ep-lieu").addEventListener("close", () => epPlusTard.add(epLieu));
  $("#in-ep-cp").addEventListener("input", renderEpChoix);
  $("#f-ep-cp").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = $("#in-ep-cp").value;
    if (!cpValide(v)) { $("#ep-etat").textContent = "Écrivez une adresse ou un code postal. Exemple : 1150 av. Laurier O, Montréal."; return; }
    const cp = cpFormat(v); $("#in-ep-cp").value = cp;
    const cle = cp + "|" + epRayon;
    if (proposeesCache.has(cle)) { epProposees = proposeesCache.get(cle); renderEpChoix(); return; }
    epCherche = true; $("#ep-trouver").disabled = true; renderEpChoix();
    $("#ep-etat").textContent = `Catherine cherche les épiceries à ${epRayon} km de ${cp}… (une vingtaine de secondes)`;
    try {
      const jeton = await HoldingAI.jeton();
      const r = await fetch(cfg.supabaseUrl + "/functions/v1/epiceries-proches", { method: "POST",
        headers: { "Content-Type": "application/json", apikey: cfg.supabaseAnonKey, Authorization: "Bearer " + jeton }, body: JSON.stringify({ adresse: cp, rayon: epRayon }) });
      const out = await r.json();
      epProposees = Array.isArray(out.epiceries) ? out.epiceries : []; if (!out.erreur) proposeesCache.set(cle, epProposees);
      $("#ep-etat").textContent = out.erreur ? out.erreur : epProposees.length ? `À ${epRayon} km de ${cp}${out.ville ? " (" + out.ville + ")" : ""} : touchez celles que vous fréquentez.`
        : "Catherine n'a rien trouvé de précis. Choisissez parmi les grandes chaînes ou ajoutez la vôtre.";
    } catch (err) { console.error(err); $("#ep-etat").textContent = "La recherche n'a pas marché. Choisissez parmi les grandes chaînes ou ajoutez la vôtre."; }
    epCherche = false; $("#ep-trouver").disabled = false; renderEpChoix();
  });
  $("#ep-choix").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ep]"); if (!b) return;
    const n = b.dataset.ep, i = epChoisis.findIndex((x) => norm(x) === norm(n));
    if (i >= 0) epChoisis.splice(i, 1); else epChoisis.push(n);
    renderEpChoix();
  });
  $("#f-ep-autre").addEventListener("submit", (e) => {
    e.preventDefault(); const n = $("#in-ep-autre").value.trim().slice(0, 40); if (!n) return;
    if (!epChoisis.some((x) => norm(x) === norm(n))) epChoisis.push(n);
    $("#in-ep-autre").value = ""; renderEpChoix();
  });
  $("#ep-enregistrer").addEventListener("click", async () => {
    const l = state.lieux.find((x) => x.id === epLieu); if (!l || !epChoisis.length || !cpValide($("#in-ep-cp").value)) return;
    const cp = cpFormat($("#in-ep-cp").value), liste = [...epChoisis];
    $("#ep-enregistrer").disabled = true;
    const ok = await run(sb.from("lieux").update({ code_postal: cp, magasins: liste }).eq("id", l.id),
      `Catherine surveillera ${liste.length} épicerie${liste.length > 1 ? "s" : ""} pour « ${l.nom} ».`);
    if (!ok) { renderEpChoix(); return; }
    l.code_postal = cp; l.magasins = liste;
    $("#ep-lieu").close(); render(); setTimeout(verifierEpiceries, 50);
  });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-ep-changer]")) ouvrirEpiceries(idLieu(), true); });
  $("#lieu-global").addEventListener("click", (e) => {
    const c = e.target.closest("[data-lieu]"); if (c) return choisirLieu(c.dataset.lieu);
    if (e.target.closest("[data-lieu-new]")) {
      ouvrirCreerLieu();
    }
  });
  function renderLieux() {
    const act = idLieu(), ls = lieuxTries();
    $("#tab-lieu-nom").textContent = "Inventaire";
    $("#lieux-bar").innerHTML = ""; $("#lieux-bar").hidden = true; // le choix du lieu et « ＋ Lieu » sont dans la barre 📍 en haut
    $("#f-nouveau-lieu").hidden = !lieuEnEdition;
    const a2 = document.activeElement;
    if (a2 && a2.closest && a2.closest("#list-lieux")) return;
    $("#list-lieux").innerHTML = ls.map((l, i) => `<li>
        <input id="lieu-${l.id}" value="${esc(l.nom)}" aria-label="Nom du lieu" data-lieunom="${l.id}">
        <button class="icon" type="button" data-lieumove="-1" data-id="${l.id}" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="icon" type="button" data-lieumove="1" data-id="${l.id}" aria-label="Descendre" ${i === ls.length - 1 ? "disabled" : ""}>↓</button>
        ${ls.length > 1 ? `<button class="icon" type="button" data-lieudel="${l.id}" aria-label="Supprimer ${esc(l.nom)}">✕</button>` : ""}
        ${lieuASupprimer === l.id ? `<div class="move-row del-row"><span class="hint">Supprimer « ${esc(l.nom)} », ses rangements et ses réserves ? Les produits restent dans l'onglet Achats.</span>
          <div class="move-choices"><button class="chip-btn danger" type="button" data-lieudel-ok="${l.id}">Supprimer</button><button class="chip-btn muted" type="button" data-lieudel-annuler>Annuler</button></div></div>` : ""}
      </li>`).join("");
  }
  const espacesTries = () => [...state.espaces].filter((e) => !e.lieu_id || e.lieu_id === idLieu()).sort((a, b) => (a.ordre - b.ordre) || norm(a.nom).localeCompare(norm(b.nom)));
  const estBas = (p) => p.minimum != null && Number(p.stock || 0) <= Number(p.minimum);
  const fmtQ = (n) => { const v = Math.round(Number(n || 0) * 100) / 100; return Number.isInteger(v) ? String(v) : String(v).replace(".", ","); };
  const espaceSelect = (p, id) => `<select id="${id}" aria-label="Rangement" data-pfield="espace_id" data-id="${p.id}">
      <option value="">Sans rangement</option>${espacesTries().map((e) => `<option value="${e.id}" ${e.id === p.espace_id ? "selected" : ""}>${esc(e.nom)}</option>`).join("")}</select>`;
  function stockCtl(p) {
    return `<div class="stock${estBas(p) ? " low" : ""}">
      <button class="sbtn" type="button" data-stock="-1" data-id="${p.id}" aria-label="Retirer un ${esc(p.nom)}">−</button>
      <span class="sval" aria-label="En réserve">${fmtQ(p.stock)}</span>
      <button class="sbtn" type="button" data-stock="1" data-id="${p.id}" aria-label="Ajouter un ${esc(p.nom)}">+</button>
    </div>`;
  }
  let moveOpen = null, delOpen = null, dateOpen = null;
  // Article qu'on vient de déclarer terminé (« Il n'y en a plus ») : il reste visible à sa place le temps de demander s'il faut le remettre dans la liste
  const questionRemettre = (p) => `<div class="move-row remettre-row" data-keep><span class="hint"><b>« ${esc(p.nom)} » est terminé.</b> Le remettre dans « ${esc(nomListe(listeDe(p)))} » ?</span>
    <div class="move-choices"><button class="chip-btn" type="button" data-remettre-oui="${p.id}">Ajouter</button>
      <button class="chip-btn muted" type="button" data-remettre-non="${p.id}">Non</button></div></div>`;
  const joursAvant = (d) => d ? Math.round((new Date(d + "T12:00:00") - new Date(today() + "T12:00:00")) / 864e5) : null;
  function expTag(p) {
    if (!p.peremption || !(Number(p.stock || 0) > 0)) return "";
    const j = joursAvant(p.peremption);
    const cls = j < 0 ? "exp gone" : j <= 3 ? "exp soon" : "exp";
    const txt = j < 0 ? `périmé depuis le ${fmtDate(p.peremption)}` : j === 0 ? "expire aujourd'hui" : j === 1 ? "expire demain" : `exp. ${fmtDate(p.peremption)}`;
    return `<span class="${cls}">${txt}</span>`;
  }
  const bientot = () => state.prod.filter((p) => p.peremption && Number(p.stock || 0) > 0 && joursAvant(p.peremption) <= 3)
    .sort((a, b) => a.peremption.localeCompare(b.peremption));

  // ---------- panier (facture à approuver)
  function renderPanier() {
    const box = $("#panier");
    const rows = [...state.panier].sort((a, b) => (a.cree < b.cree ? -1 : 1));
    if (!rows.length) { box.innerHTML = ""; return; }
    const act = document.activeElement;
    if (act && act.closest && act.closest("#panier [data-panier-id]")) return;
    const lots = [...new Set(rows.map((r) => `${r.magasin || "Épicerie"} · ${fmtDate(r.date_achat)}`))];
    const esp = espacesTries();
    box.innerHTML = `<div class="panier">
      <div class="compare-head"><h2>Panier à approuver <span class="count hot">${rows.length}</span></h2><span class="hint">${esc(lots.join(" ; "))}</span></div>
      <p class="hint">Vérifiez chaque article, corrigez au besoin, puis approuvez-le : il sera placé dans son rangement et coché dans la liste.</p>
      <ul class="list">${rows.map((r) => {
        const connu = r.produit_id && state.prod.find((p) => p.id === r.produit_id);
        return `<li class="panier-item" data-panier-id="${r.id}">
          <div class="pi-head"><input class="pi-nom" value="${esc(r.nom)}" aria-label="Nom" data-pan="nom" data-id="${r.id}">
            <span class="price">${r.prix_total != null ? money(Number(r.prix_total)) : ""}</span></div>
          <div class="meta">Facture : « ${esc(r.texte || "")} »${connu ? " · produit connu" : " · nouveau produit"}${r.confiance === "basse" ? ' · <b class="exp soon">à vérifier</b>' : ""}</div>
          <div class="pi-fields">
            <label class="mf">Quantité <input inputmode="decimal" value="${esc(fmtQ(r.quantite || 1))}" data-pan="quantite" data-id="${r.id}"></label>
            <label class="mf">Rangement <select data-pan="espace_id" data-id="${r.id}"><option value="">Sans rangement</option>${esp.map((e) => `<option value="${e.id}" ${e.id === r.espace_id ? "selected" : ""}>${esc(e.nom)}</option>`).join("")}</select></label>
            <label class="mf">Péremption <input type="date" value="${esc(r.peremption || "")}" data-pan="peremption" data-id="${r.id}"></label>
          </div>
          <div class="row-actions"><button class="btn" type="button" data-approuver="${r.id}">Approuver</button>
            <button class="link muted" type="button" data-ignorer="${r.id}">Ignorer</button></div>
        </li>`;
      }).join("")}</ul>
      <div class="row-actions"><button class="link" type="button" id="panier-tout">Tout approuver (${rows.length})</button>
        <button class="link muted" type="button" id="panier-vider">Tout ignorer</button></div>
    </div>`;
  }
  // ---------- économies réalisées : notées quand on approuve une facture
  const round2 = (x) => Math.round(x * 100) / 100;
  // Prix de référence : le prix régulier d'un spécial en cours sur ce produit, sinon le prix habituel déjà connu dans ce magasin.
  function economieDe(p, pu, magasin, date) {
    if (!p || !(pu > 0)) return null;
    const sp = state.spec.find((s) => !s.ignore && norm(s.item) === norm(p.nom) && num(s.prix_reg) > 0
      && (!magasin || !s.magasin || norm(s.magasin) === norm(magasin))
      && (!s.debut || s.debut <= date) && (!s.fin || s.fin >= date));
    let ref = null, source = null;
    if (sp && pu < num(sp.prix_reg)) { ref = num(sp.prix_reg); source = "special"; }
    else {
      const e = magasin && p.prix && p.prix[magasin], reg = e && num(e.reg);
      if (reg && pu < reg) { ref = reg; source = "habituel"; }
    }
    // Écart trop petit, ou trop grand pour être vrai (facture mal lue) : on ne compte rien
    if (!ref || ref - pu < 0.05 || pu < ref * 0.25) return null;
    return { ref: round2(ref), source };
  }
  function renderEco() {
    const box = $("#economies"); if (!box) return;
    const an = String(new Date().getFullYear()), mois = today().slice(0, 7);
    const somme = (l) => l.reduce((t, e) => t + (num(e.montant) || 0), 0);
    const annee = state.eco.filter((e) => String(e.date_achat || "").startsWith(an));
    const ceMois = annee.filter((e) => String(e.date_achat || "").startsWith(mois));
    // Rien d'économisé encore : la carte est cachée (demande de Francois, 9 décembre 2026); elle apparaît à la première facture lue
    box.hidden = !state.eco.length;
    if (!state.eco.length) { box.innerHTML = ""; return; }
    const recentes = [...state.eco].sort((a, b) => String(b.date_achat).localeCompare(String(a.date_achat)) || String(b.cree || "").localeCompare(String(a.cree || ""))).slice(0, 5);
    box.innerHTML = `<div class="eco">
      <div class="eco-titre">Économisé</div>
      <div class="eco-chiffres">
        <div><span class="eco-val">${money(somme(ceMois))}</span><span class="eco-lbl">ce mois-ci</span></div>
        <div><span class="eco-val">${money(somme(annee))}</span><span class="eco-lbl">en ${an}</span></div>
        <div><span class="eco-val">${annee.length}</span><span class="eco-lbl">article${annee.length > 1 ? "s" : ""} sous le prix</span></div>
      </div>
      <details><summary>Achat récent</summary><ul class="eco-liste">${recentes.map((e) => `<li>
        <span>${esc(e.nom)}${e.magasin ? ` <span class="meta">· ${esc(e.magasin)}</span>` : ""}<br><span class="meta">${e.source === "special" ? "en spécial" : "sous le prix habituel"} · payé ${money(num(e.prix_paye))} au lieu de ${money(num(e.prix_ref))}${num(e.quantite) > 1 ? ` × ${fmtQ(e.quantite)}` : ""}</span></span>
        <span class="eco-plus">−${money(num(e.montant))}</span></li>`).join("")}</ul>
        <p class="hint">Calcul : prix régulier du spécial, ou prix habituel connu dans ce magasin, moins le prix payé sur la facture.</p></details>

    </div>`;
  }

  async function approuver(r) {
    const nom = (r.nom || "").trim(); if (!nom) { status("Donnez un nom à l'article avant de l'approuver."); return false; }
    const qte = Number(r.quantite) > 0 ? Number(r.quantite) : 1;
    let p = (r.produit_id && state.prod.find((x) => x.id === r.produit_id)) || state.prod.find((x) => norm(x.nom) === norm(nom));
    if (!p) {
      const row = { nom, marque: r.marque || "", format: r.format || "", categorie: r.categorie || "Autre", lieux: [idLieu()].filter(Boolean) };
      const { data, error } = await sb.from("produits").insert(row).select("*").single();
      if (error) { status("L'article n'a pas pu être ajouté. Réessayez."); console.error(error); return false; }
      p = data; p.stock = 0; p.espace_id = null; p.minimum = null; p.peremption = null; state.prod.push(p);
    }
    const avant = Number(p.stock || 0);
    const per = r.peremption || null;
    const peremption = per && avant > 0 && p.peremption && p.peremption < per ? p.peremption : (per || (avant > 0 ? p.peremption : null));
    const maj = { stock: avant + qte, peremption };
    if (r.espace_id) maj.espace_id = r.espace_id;
    if (!(await majInv(p.id, maj))) return false;
    Object.assign(p, maj);
    noterMouvement(p.id, "achat", qte, "facture");
    const pu = Number(r.prix_unitaire) > 0 ? Number(r.prix_unitaire) : (Number(r.prix_total) > 0 ? Number(r.prix_total) / qte : null);
    const eco = economieDe(p, pu, r.magasin, r.date_achat || today());
    if (eco) {
      const ligne = { produit_id: p.id, nom: p.nom, magasin: r.magasin || null, date_achat: r.date_achat || today(), quantite: qte,
        prix_paye: round2(pu), prix_ref: eco.ref, montant: round2((eco.ref - pu) * qte), source: eco.source };
      const { error } = await sb.from("economies").insert(ligne);
      if (error) console.error(error); else state.eco.push(ligne);
    }
    // Acheté en spécial : on garde le prix régulier connu (le prix habituel ne doit pas devenir le prix du spécial)
    if (pu && r.magasin && stores().includes(r.magasin) && !(eco && eco.source === "special")) {
      await sb.rpc("maj_prix", { p_id: p.id, p_magasin: r.magasin, p_entree: avecAncienPrix(p, r.magasin, { reg: Math.round(pu * 100) / 100, maj: r.date_achat || today(), par: "facture" }) });
    }
    const it = state.liste.find((i) => !i.fait && norm(i.nom) === norm(p.nom));
    if (it) { it.fait = true; await sb.from("epicerie").update({ fait: true }).eq("id", it.id); }
    await sb.from("panier").delete().eq("id", r.id);
    state.panier = state.panier.filter((x) => x.id !== r.id);
    return true;
  }
  const lirePanierRow = (id) => {
    const r = { ...(state.panier.find((x) => x.id === id) || {}) };
    document.querySelectorAll(`#panier [data-id="${id}"][data-pan]`).forEach((el) => {
      const f = el.dataset.pan, v = el.value.trim();
      r[f] = f === "quantite" ? (num(v) || 1) : (v || null);
    });
    return r;
  };

  // Lecture d'une facture
  // « Fichier » : une ou plusieurs photos; plusieurs = une facture (un long reçu), une seule = on demande facture ou produit
  let fichiersEnAttente = [];
  const versEntree = (id, files) => { const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f)); const i = $(id); i.files = dt.files; i.dispatchEvent(new Event("change")); };
  $("#in-fichier").addEventListener("change", (e) => {
    const files = [...(e.target.files || [])]; e.target.value = ""; if (!files.length) return;
    if (files.length > 1) { versEntree("#in-facture", files); return; }
    fichiersEnAttente = files; $("#fichier-quoi").hidden = false;
  });
  $("#fichier-quoi").addEventListener("click", (e) => {
    const b = e.target.closest("[data-fichier-quoi]"); if (!b) return;
    $("#fichier-quoi").hidden = true; const f = fichiersEnAttente; fichiersEnAttente = [];
    if (b.dataset.fichierQuoi === "facture") versEntree("#in-facture", f); else if (b.dataset.fichierQuoi === "produit") { montrerChampAjout(); versEntree("#in-pphoto", f); }
  });
  $("#in-facture").addEventListener("change", async (e) => {
    const files = [...(e.target.files || [])].slice(0, 4); e.target.value = "";
    if (!files.length) return;
    status(`Lecture de la facture… (${files.length} photo${files.length > 1 ? "s" : ""}, environ 30 secondes)`);
    document.querySelectorAll("#lbl-facture, [data-facon=\"facture\"], [data-facon=\"fichier\"]").forEach((x) => x.classList.add("busy"));
    try {
      const imgs = await Promise.all(files.map((f) => shrink(f, 1800)));
      const paths = await Promise.all(imgs.map((i) => uploadPhoto(i.blob, "factures")));
      const { data, error } = await sb.functions.invoke("lire-facture", { body: { images: imgs.map((i) => i.b64), lieu_id: idLieu() } });
      if (error || !data || data.erreur) throw new Error((data && data.erreur) || "lecture");
      const arts = data.articles || [];
      if (!arts.length) { status("Aucun article n'a pu être lu sur cette photo. Reprenez-la bien à plat, avec un bon éclairage."); return; }
      const lot = crypto.randomUUID();
      const rows = arts.map((a) => ({ lot, magasin: data.magasin || "", date_achat: data.date || today(), texte: a.texte, produit_id: a.produit_id, nom: a.nom,
        marque: a.marque, format: a.format, categorie: a.categorie, quantite: a.quantite, prix_unitaire: a.prix_unitaire, prix_total: a.prix_total,
        espace_id: a.espace_id, peremption: a.peremption, confiance: a.confiance, photo: paths[0] }));
      if (await run(sb.from("panier").insert(rows), `${rows.length} article${rows.length > 1 ? "s" : ""} lu${rows.length > 1 ? "s" : ""} sur la facture${data.magasin ? " de " + data.magasin : ""}. Approuvez-les ci-dessous.`)) {
        await load("panier"); showView("produits"); render();
        $("#panier").scrollIntoView({ block: "start", behavior: "smooth" });
      }
    } catch (err) {
      console.error(err);
      status("La facture n'a pas pu être lue. Vérifiez votre connexion et réessayez, ou prenez une photo plus nette.");
    } finally { document.querySelectorAll("#lbl-facture, [data-facon=\"facture\"], [data-facon=\"fichier\"]").forEach((x) => x.classList.remove("busy")); }
  });
  // ---------- bilan du soir (consommation)
  let bilanOuvert = false; const conso = {}; // id -> quantité consommée
  const consoUnite = {}, consoSaisie = {}; // id -> "u" | "pct" | "poids"; ce qui a été tapé
  // « Ma journée » : Catherine propose ce que le foyer mange souvent, d'après le registre des mouvements (14 derniers jours).
  // Un produit mangé au moins 3 jours sur 14 est proposé, avec la quantité habituelle d'une journée (la médiane).
  let propose = new Map(); // id -> { pas, verifier, src: habitudes | achats | estimation }
  const consoBilan = conso;
  const fracQ = (n) => { const e = Math.floor(n + 1e-9), r = Math.round((n - e) * 4); if (r === 4) return String(e + 1); const f = ["", "¼", "½", "¾"][r]; return e && f ? e + " " + f : e ? String(e) : f || "0"; };
  // Point de départ, le premier soir : ce qu'une personne mange d'habitude en une journée (g, ml ou unités)
  const CONSO_TYPE = [
    [/^lait\b(?!.*(coco|amande|avoine|soya|condens))/, 250, "ml"], [/^jus\b/, 150, "ml"], [/(^|\s)(oeufs?|œufs?)\b/, 1, "u"],
    [/^pain\b/, 75, "g"], [/^banane/, 1, "u"], [/^(yogourt|yaourt)/, 100, "g"], [/^cafe\b/, 15, "g"],
    [/^beurre\b/, 10, "g"], [/^fromage\b/, 25, "g"], [/^cereales?\b/, 35, "g"],
  ];
  function nbPersonnes() { const n = Number(lsGet("souper.personnes")); return n > 0 ? n : Math.max(1, (state.membres || []).length || 2); }
  function estimationType(p) {
    const n = norm(p.nom), t = CONSO_TYPE.find(([re]) => re.test(n)); if (!t) return 0;
    let taille;
    if (t[2] === "u") {
      const tf = tailleFormat(p.format), m = norm(p.format || "").match(/(\d+)/);
      if (/^banane/.test(n)) taille = tf && tf.base === "g" ? tf.qte / 120 : m ? Number(m[1]) : 6; // une banane pèse environ 120 g
      else taille = /douz/.test(norm(p.format || "")) ? 12 : tf ? 0 : m ? Number(m[1]) : 0;
    }
    else { const tf = tailleFormat(p.format); taille = tf && tf.base === t[2] ? tf.qte : 0; }
    return taille > 0 ? (t[1] * nbPersonnes()) / taille : 0;
  }
  // Le registre des mouvements : achats (facture, liste cochée, + dans Inventaire), consommations (Ma journée) et corrections
  // (tour du garde-manger, − dans Inventaire; la quantité est alors ce qu'il reste)
  async function noterMouvement(pid, type, quantite, source) {
    const lid = idLieu(); if (!lid || (!quantite && type !== "correction")) return;
    try { await sb.from("mouvements").insert({ produit_id: pid, lieu_id: lid, type, quantite, source, jour: today() }); } catch (e) { /* jamais bloquant */ }
    previsionsPerimees(); // Catherine recalcule à la prochaine ouverture de l'Accueil
  }
  async function preparerJournee() {
    propose = new Map();
    const lid = idLieu(); if (!lid) return;
    const jour = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10), auj = today();
    let rows = [];
    try {
      const { data, error } = await sb.from("mouvements").select("produit_id, type, quantite, jour").in("type", ["conso", "achat"]).eq("lieu_id", lid).gte("jour", jour(60));
      if (!error && data) rows = data;
    } catch (e) { /* pas encore de registre : Ma journée montre la liste habituelle */ }
    const conso = new Map(), achats = new Map();
    rows.forEach((r) => {
      const q = Number(r.quantite || 0);
      if (r.type === "conso") { if (r.jour === auj || r.jour < jour(14)) return; const m = conso.get(r.produit_id) || new Map(); m.set(r.jour, (m.get(r.jour) || 0) + q); conso.set(r.produit_id, m); }
      else { const m = achats.get(r.produit_id) || new Map(); m.set(r.jour, (m.get(r.jour) || 0) + q); achats.set(r.produit_id, m); }
    });
    const proposer = (p, parJour, info) => {
      const pas = parJour < 1 ? 0.25 : 1, q = Math.round(parJour / pas) * pas; if (q <= 0) return;
      propose.set(p.id, { pas, ...info });
      if (consoBilan[p.id] == null) consoBilan[p.id] = Math.min(Number(p.stock), q);
    };
    state.prod.filter((p) => Number(p.stock || 0) > 0).forEach((p) => {
      // 1. Ses soirées notées : la quantité habituelle d'une journée (médiane), dès 3 soirs sur 14 jours
      const jours = conso.get(p.id);
      if (jours && jours.size >= 3) { const v = [...jours.values()].sort((x, y) => x - y); return proposer(p, v[Math.floor(v.length / 2)], { verifier: jours.size < 6, src: "habitudes" }); }
      // 2. Son rythme d'achat : ce qui a été acheté entre le premier et le dernier achat, divisé par le nombre de jours
      const ach = achats.get(p.id);
      if (ach && ach.size >= 2) {
        const js = [...ach.keys()].sort(), duree = (new Date(js[js.length - 1]) - new Date(js[0])) / 86400000;
        const total = js.slice(0, -1).reduce((s, k) => s + Math.max(0, ach.get(k)), 0);
        if (duree >= 2 && total > 0) return proposer(p, total / duree, { verifier: true, src: "achats" });
      }
      // 3. Le premier soir : ce qu'un foyer de cette taille mange d'habitude
      const e = estimationType(p); if (e > 0) proposer(p, e, { verifier: true, src: "estimation" });
    });
  }
  function mjExplication() {
    const srcs = new Set([...propose.values()].map((x) => x.src));
    if (!srcs.has("estimation") && !srcs.has("achats") && ![...propose.values()].some((x) => x.verifier)) return "";
    const morceaux = [];
    if (srcs.has("estimation")) morceaux.push(`à ce qu'un foyer de ${nbPersonnes()} personne${nbPersonnes() > 1 ? "s" : ""} mange d'habitude`);
    if (srcs.has("achats")) morceaux.push("au rythme de vos achats");
    return `<p class="mj-explic">${morceaux.length ? "Pour commencer, je me fie " + morceaux.join(" et ") + ". " : ""}J'apprends de chaque soirée que vous confirmez : mes propositions seront justes après environ <b>deux semaines</b>.</p>`;
  }
  function mjPropositions() {
    const ps = [...propose.keys()].map((id) => state.prod.find((x) => x.id === id)).filter((p) => p && Number(p.stock || 0) > 0);
    if (!ps.length) return "";
    return `<ul class="list mj-liste">${ps.map((p) => {
      const c = conso[p.id] || 0, info = propose.get(p.id), reste = Math.max(0, Number(p.stock) - c);
      return `<li class="mj-ligne"><div class="main"><div class="name">${esc(p.nom)}${info.verifier ? ' <span class="mj-verif">à vérifier</span>' : ""}</div>
          <div class="meta">${reste ? "Il restera environ " + fracQ(reste) + (p.format ? " × " + esc(p.format) : "") : "Terminé"}</div></div>
        <div class="mj-ctl"><button class="mj-btn" type="button" data-mj="${p.id}" data-pas="-${info.pas}" aria-label="Moins de ${esc(p.nom)}">−</button>
          <b class="mj-q">${c ? fracQ(c) : "rien"}</b>
          <button class="mj-btn" type="button" data-mj="${p.id}" data-pas="${info.pas}" aria-label="Plus de ${esc(p.nom)}">+</button></div></li>`;
    }).join("")}</ul><p class="hint mj-note">En emballages : ½ = la moitié d'un carton, d'un pot, d'un sac. « à vérifier » : je ne suis pas encore certaine.</p>`;
  }
  // Taille d'un emballage d'après le format (« 500 g », « 1,89 L », « 12 x 355 ml », « 2 lb ») : { qte, base: "g" | "ml" }
  function tailleFormat(f) {
    const t = norm(String(f || "")).replace(",", ".");
    const m = t.match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|mg|g|lbs?|oz|ml|cl|l)\b/);
    if (!m) return null;
    const mult = m[1] ? Number(m[1]) : 1, n = Number(m[2]) * mult, u = m[3];
    const conv = { kg: [1000, "g"], g: [1, "g"], mg: [0.001, "g"], lb: [453.6, "g"], lbs: [453.6, "g"], oz: [28.35, "g"], l: [1000, "ml"], cl: [10, "ml"], ml: [1, "ml"] }[u];
    return n > 0 ? { qte: n * conv[0], base: conv[1] } : null;
  }
  // Convertit une saisie (« 300 », « 300 g », « 0,3 kg », « 30 % », « 1,5 ») en emballages consommés
  function saisieEnUnites(p, brut, unite) {
    const t = String(brut || "").trim().toLowerCase().replace(",", ".");
    if (!t) return 0;
    const v = parseFloat(t); if (!isFinite(v) || v < 0) return null;
    const tf = tailleFormat(p.format);
    let u = unite || "u";
    if (/%/.test(t)) u = "pct";
    else if (/(kg|mg|g|lb|oz|ml|cl|l)\s*$/.test(t)) u = "poids";
    if (u === "pct") return v / 100;
    if (u === "poids") {
      if (!tf) return null;
      const m = t.match(/(kg|mg|g|lbs?|oz|ml|cl|l)\s*$/);
      const f = m ? ({ kg: 1000, g: 1, mg: 0.001, lb: 453.6, lbs: 453.6, oz: 28.35, l: 1000, cl: 10, ml: 1 }[m[1]]) : 1;
      return (v * f) / tf.qte;
    }
    return v;
  }
  function fmtConso(p, c) {
    const u = consoUnite[p.id], tf = tailleFormat(p.format);
    if (u === "pct") return `${fmtQ(c * 100)} %`;
    if (u === "poids" && tf) { const q = c * tf.qte; return q >= 1000 ? `${fmtQ(q / 1000)} ${tf.base === "g" ? "kg" : "L"}` : `${fmtQ(Math.round(q))} ${tf.base}`; }
    return fmtQ(c);
  }
  const ESP_ORDRE = (p) => { const e = state.espaces.find((x) => x.id === p.espace_id); return e ? e.ordre : 99; };
  function bilanDu() {
    const c = state.config || {}; const h = Number(c.bilan_heure ?? 21);
    const auj = today();
    return c.dernier_bilan !== auj && new Date().getHours() >= h;
  }
  function renderBilan() {
    const box = $("#bilan");
    const items = state.prod.filter((p) => Number(p.stock || 0) > 0)
      .sort((a, b) => (ESP_ORDRE(a) - ESP_ORDRE(b)) || ((a.peremption || "9") < (b.peremption || "9") ? -1 : 1) || norm(a.nom).localeCompare(norm(b.nom)));
    if (!bilanOuvert && !bilanDu()) {
      // Pas de lien « Noter » ici (Francois, 17 décembre 2026) : la carte « Qu'avez-vous mangé? » de l'Accueil y mène.
      box.innerHTML = "";
      return;
    }
    if (!bilanOuvert) {
      box.innerHTML = `<div class="mix bilan-invite"><b>Ma journée</b> : Catherine a préparé ce que vous avez probablement mangé aujourd'hui.
        <div class="row-actions"><button class="btn" type="button" id="bilan-go">Voir</button><button class="link muted" type="button" id="bilan-rien">Rien aujourd'hui</button></div></div>`;
      return;
    }
    const act = document.activeElement;
    if (act && act.closest && act.closest("#bilan input")) return;
    const nb = Object.values(conso).filter((v) => v > 0).length;
    const autres = items.filter((p) => !propose.has(p.id));
    let espCourant = null;
    box.innerHTML = `<div class="panier bilan">
      <div class="compare-head"><h2>Ma journée</h2><span class="hint">${nb ? nb + " produit" + (nb > 1 ? "s" : "") + " consommé" + (nb > 1 ? "s" : "") : "Touchez ce qui a été consommé"}</span></div>
      <div class="mj-cath"><img class="mj-av" src="https://compte.letabli.ai/personnages/catherine.webp" alt="" width="40" height="40">
        <div>${propose.size
          ? `<p>Bonsoir! Voici ce que je pense que vous avez mangé aujourd'hui. Corrigez avec − et +, puis confirmez.</p>${mjExplication()}`
          : `<p>Bonsoir! Voici comment ça marche : chaque soir, vous notez ce que vous avez mangé. J'apprends vos habitudes et, dès qu'un aliment revient au moins 3 soirs, je vous le propose toute seule.</p>
            <p class="mj-explic">Comptez environ <b>une semaine</b> pour mes premières propositions et <b>deux semaines</b> pour qu'elles soient justes. Ensuite, votre journée se confirme en 15 secondes.</p>`}</div></div>
      ${mjPropositions()}
      ${propose.size ? `<h3 class="mj-sous">Autre chose aujourd'hui?</h3>` : ""}
      <p class="hint">Pour chaque produit : −1 unité, −25 % ou −50 % d'un emballage, ou « Tout ». Ou inscrivez la quantité exacte et choisissez l'unité : en unités, en %, ou en poids (g, ml) quand le format du produit est connu (ex. « 500 g »).</p>
      ${autres.length ? `<ul class="list">${autres.map((p) => {
        const e = state.espaces.find((x) => x.id === p.espace_id);
        const head = (e ? e.nom : "Sans rangement") !== espCourant ? (espCourant = e ? e.nom : "Sans rangement", `<li class="cat-head" style="display:block">${esc(espCourant)}</li>`) : "";
        const c = conso[p.id] || 0, reste = Math.max(0, Number(p.stock) - c);
        return head + `<li class="bilan-item${c > 0 ? " touched" : ""}">
          ${thumb(p.photo, p.nom)}
          <div class="main"><div class="name">${esc(p.nom)}</div>
            <div class="meta">${c > 0 ? `<b>−${esc(fmtConso(p, c))}</b>${consoUnite[p.id] && consoUnite[p.id] !== "u" ? ` (${fmtQ(c)} emballage${c >= 2 ? "s" : ""})` : ""} · il restera ${fmtQ(reste)}` : `${fmtQ(p.stock)} ${state.lieux.length > 1 ? "au lieu « " + esc(nomLieu()) + " »" : "à la maison"}`}${expTag(p) ? " · " + expTag(p) : ""}</div></div>
          <div class="bilan-ctl">
            <button class="chip-btn" type="button" data-conso="1" data-id="${p.id}">−1</button>
            <button class="chip-btn" type="button" data-conso="0.25" data-id="${p.id}">−25 %</button>
            <button class="chip-btn" type="button" data-conso="0.5" data-id="${p.id}">−50 %</button>
            <button class="chip-btn" type="button" data-conso="tout" data-id="${p.id}">Tout</button>
            <span class="bilan-autre"><input class="bilan-in" inputmode="decimal" aria-label="Quantité consommée de ${esc(p.nom)}" placeholder="autre" value="${esc(consoSaisie[p.id] != null && c > 0 ? consoSaisie[p.id] : c > 0 ? fmtQ(c) : "")}" data-consoin="${p.id}">
              <select class="bilan-unite" aria-label="Unité pour ${esc(p.nom)}" data-consounit="${p.id}">
                <option value="u"${(consoUnite[p.id] || "u") === "u" ? " selected" : ""}>unité${Number(p.stock) > 1 ? "s" : ""}</option>
                <option value="pct"${consoUnite[p.id] === "pct" ? " selected" : ""}>%</option>
                ${tailleFormat(p.format) ? `<option value="poids"${consoUnite[p.id] === "poids" ? " selected" : ""}>${tailleFormat(p.format).base}</option>` : ""}
              </select></span>
            ${c > 0 ? `<button class="icon" type="button" data-conso="0" data-id="${p.id}" aria-label="Annuler pour ${esc(p.nom)}">↺</button>` : ""}
          </div></li>`;
      }).join("")}</ul>` : items.length ? "" : emptyBox("Rien à la maison", "Ajoutez des produits à la Maison pour noter votre journée.")}
      <div class="row-actions"><button class="btn" type="button" id="bilan-ok">${nb ? "C'est ça, tout confirmer" : "Rien mangé ici aujourd'hui"}</button>
        <button class="link muted" type="button" id="bilan-fermer">Plus tard</button></div>
    </div>`;
  }
  async function ouvrirBilan() {
    const deja = bilanOuvert; bilanOuvert = true; showView("maison"); render();
    setTimeout(() => $("#bilan").scrollIntoView({ block: "start", behavior: "smooth" }), 50);
    if (!deja) { await preparerJournee(); renderBilan(); }
  }
  async function marquerBilanFait() {
    const auj = today();
    if (state.config) state.config.dernier_bilan = auj;
    await run(sb.from("config").update({ dernier_bilan: auj }).eq("foyer_id", state.foyer && state.foyer.id));
  }
  async function enregistrerBilan() {
    const ids = Object.keys(conso).filter((id) => conso[id] > 0);
    $("#bilan-ok").disabled = true;
    for (const id of ids) await ajusterStock(id, -conso[id]);
    // Le registre des mouvements : c'est ce qui permet à Catherine d'apprendre les habitudes du foyer
    const lid = idLieu();
    if (ids.length && lid) {
      try { await sb.from("mouvements").insert(ids.map((id) => ({ produit_id: id, lieu_id: lid, type: "conso", quantite: conso[id], source: propose.has(id) ? "propose" : "bilan", jour: today() }))); }
      catch (e) { /* le registre ne doit jamais bloquer Ma journée */ }
    }
    ids.forEach((id) => { delete conso[id]; delete consoUnite[id]; delete consoSaisie[id]; });
    propose = new Map();
    await marquerBilanFait();
    bilanOuvert = false; render();
    status(ids.length ? `Ma journée est enregistrée : ${ids.length} produit${ids.length > 1 ? "s" : ""} mis à jour.` : "Ma journée est enregistrée : rien mangé ici aujourd'hui.");
  }
  $("#bilan").addEventListener("click", async (e) => {
    if (e.target.closest("#bilan-go")) return ouvrirBilan();
    if (e.target.closest("#bilan-rien")) { await marquerBilanFait(); render(); status("Noté : rien consommé aujourd'hui."); return; }
    if (e.target.closest("#bilan-fermer")) { bilanOuvert = false; render(); status("D'accord. Vos choix sont gardés : le bilan reste en haut de l'onglet Inventaire pour continuer quand vous voulez."); return; }
    if (e.target.closest("#bilan-ok")) return enregistrerBilan();
    const mj = e.target.closest("[data-mj]");
    if (mj) {
      const q = state.prod.find((x) => x.id === mj.dataset.mj); if (!q) return;
      conso[q.id] = Math.max(0, Math.min(Number(q.stock || 0), Math.round(((conso[q.id] || 0) + Number(mj.dataset.pas)) * 100) / 100));
      delete consoSaisie[q.id]; delete consoUnite[q.id]; renderBilan(); return;
    }
    const b = e.target.closest("[data-conso]"); if (!b) return;
    const p = state.prod.find((x) => x.id === b.dataset.id); if (!p) return;
    const v = b.dataset.conso, stock = Number(p.stock || 0), avant = conso[p.id] || 0;
    conso[p.id] = v === "tout" ? stock : v === "0" ? 0 : Math.min(stock, Math.round((avant + Number(v)) * 100) / 100);
    delete consoSaisie[p.id]; if (v === "0") delete consoUnite[p.id];
    renderBilan();
  });
  $("#bilan").addEventListener("change", (e) => {
    const sel = e.target.closest("[data-consounit]"), inp = e.target.closest("[data-consoin]");
    if (!sel && !inp) return;
    const id = sel ? sel.dataset.consounit : inp.dataset.consoin;
    const p = state.prod.find((x) => x.id === id); if (!p) return;
    const ligne = e.target.closest(".bilan-autre");
    const champ = ligne.querySelector("[data-consoin]"), choix = ligne.querySelector("[data-consounit]");
    let unite = choix.value; const brut = champ.value.trim();
    // Une unité tapée dans le champ (« 30 % », « 300 g ») choisit l'unité
    if (/%/.test(brut)) unite = "pct"; else if (/(kg|mg|g|lb|oz|ml|cl|l)\s*$/i.test(brut)) unite = "poids";
    const v = saisieEnUnites(p, brut, unite);
    if (v == null) { status(unite === "poids" && !tailleFormat(p.format) ? `Ajoutez le format de « ${p.nom} » (ex. 500 g) dans l'onglet Achats pour noter en poids.` : "Inscrivez un nombre, par exemple 1, 30 % ou 300 g."); return; }
    consoUnite[p.id] = unite;
    if (brut) consoSaisie[p.id] = brut.replace(/\s*(%|kg|mg|g|lbs?|oz|ml|cl|l)\s*$/i, ""); else delete consoSaisie[p.id];
    const stock = Number(p.stock || 0);
    if (v > stock + 1e-9) status(`Il n'y a que ${fmtQ(stock)} emballage${stock >= 2 ? "s" : ""} de « ${p.nom} » : j'ai noté le tout.`);
    conso[p.id] = Math.max(0, Math.min(stock, Math.round(v * 1000) / 1000));
    if (inp) inp.blur(); renderBilan();
  });
  $("#bilan-ouvrir").addEventListener("click", () => { $("#rappel").hidden = true; ouvrirBilan(); });
  window.addEventListener("hashchange", () => { if (location.hash === "#bilan" && state.email) ouvrirBilan(); else if (state.email) ouvrirAncre(); });
  function ouvrirAncre() {
    if (location.hash === "#liste") { showView("liste"); history.replaceState(null, "", location.pathname); }
    else if (location.hash === "#speciaux") { showView("speciaux"); history.replaceState(null, "", location.pathname); }
    else if (location.hash === "#bilan-mois") { showView("accueil"); ouvrirBilanMois(); history.replaceState(null, "", location.pathname); }
  }
  navigator.serviceWorker && navigator.serviceWorker.addEventListener && navigator.serviceWorker.addEventListener("message", (e) => { if (e.data === "bilan") ouvrirBilan(); });

  // ---------- notifications (rappel à 21 h)
  const urlB64 = (b) => { const p = "=".repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };
  let rappelActif = false;
  function majCloche(actif) {
    rappelActif = actif;
    const b = $("#open-rappel");
    b.classList.toggle("on", actif); b.classList.toggle("off", !actif);
    b.querySelector(".bell-txt").textContent = actif ? "Rappel activé" : "Rappel pas activé";
    b.setAttribute("aria-label", actif ? "Rappel du bilan à 21 h : activé. Toucher pour les options." : "Rappel du bilan à 21 h : pas activé. Toucher pour l'activer.");
    b.title = actif ? "Rappel du bilan activé (21 h)" : "Toucher pour activer le rappel du bilan (21 h)";
    if (typeof renderDemarrer === "function" && state.userId) renderDemarrer();
  }
  async function etatRappel() {
    const etat = $("#rappel-etat"); const on = $("#rappel-activer"), off = $("#rappel-desactiver");
    majCloche(false);
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      etat.textContent = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone
        ? "Sur iPhone, installez d'abord l'app sur l'écran d'accueil (Partager > Sur l'écran d'accueil), puis ouvrez-la depuis son icône."
        : "Ce navigateur ne permet pas les notifications. Utilisez l'app installée sur l'écran d'accueil.";
      on.hidden = true; off.hidden = true; return;
    }
    // Au plus 4 secondes : si sw.js ne s'installe pas, .ready ne répond jamais (Banc d'essai, CM1, 19 décembre 2026)
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 4000, null))]);
    if (!reg) { etat.textContent = "Les notifications ne sont pas encore prêtes. Revenez ici dans un moment."; on.hidden = true; off.hidden = true; return; }
    const sub = await reg.pushManager.getSubscription();
    if (Notification.permission === "denied") { etat.textContent = "Les notifications sont bloquées pour cette app. Autorisez-les dans les réglages du téléphone, puis revenez ici."; on.hidden = true; off.hidden = true; return; }
    etat.textContent = sub ? "Rappel activé sur cet appareil." : "Rappel non activé sur cet appareil.";
    majCloche(!!sub);
    on.hidden = !!sub; off.hidden = !sub;
  }
  const peutNotifier = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied";
  $("#rappel-activer").addEventListener("click", () => activerRappel());
  async function activerRappel() {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { await etatRappel(); return; }
      const { data, error } = await sb.functions.invoke("rappel-bilan", { body: { action: "cle" } });
      if (error || !data || !data.cle) throw new Error("cle");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(data.cle) });
      const j = sub.toJSON();
      const { error: e2 } = await sb.from("abonnements").upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
      if (e2) throw e2;
      await sb.functions.invoke("rappel-bilan", { body: { action: "test" } });
      status("Rappel activé : une notification d'essai vient d'être envoyée.");
    } catch (err) { console.error(err); status("Le rappel n'a pas pu être activé. Réessayez, ou vérifiez que l'app est installée sur l'écran d'accueil."); }
    etatRappel();
  }
  $("#rappel-desactiver").addEventListener("click", async () => {
    try {
      const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
      if (sub) { await sb.from("abonnements").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
      status("Rappel désactivé sur cet appareil.");
    } catch (err) { console.error(err); }
    etatRappel();
  });
  function showRappel(open) {
    $("#rappel").hidden = !open;
    if (open) { $("#help").hidden = true; $("#membres").hidden = true; $("#commis").hidden = true; etatRappel(); $("#rappel").scrollIntoView({ block: "start", behavior: "smooth" }); }
  }
  $("#open-rappel").addEventListener("click", async () => {
    if (!rappelActif && peutNotifier()) { await activerRappel(); if (!rappelActif) showRappel(true); return; }
    showRappel($("#rappel").hidden);
  });
  $("#close-rappel").addEventListener("click", () => showRappel(false));

  function renderMaison() {
    renderLieux();
    renderBilan();
    renderPanier();
    const act = document.activeElement;
    if (act && act.closest && act.closest("#v-maison [data-keep]")) return;
    const esp = espacesTries();
    const bas = state.prod.filter(estBas);
    const exp = bientot();
    const alertes = bas.length + exp.length + state.panier.length;
    $("#c-maison").textContent = alertes;
    $("#c-maison").classList.toggle("hot", alertes > 0);
    const enListe = new Set(state.liste.filter((i) => !i.fait).map((i) => norm(i.nom)));
    const aAjouter = bas.filter((p) => !enListe.has(norm(p.nom)));
    $("#maison-alerte").innerHTML = bas.length
      ? `<div class="mix"><b>${bas.length} produit${bas.length > 1 ? "s" : ""} sous le minimum</b> : ${bas.map((p) => esc(p.nom)).join(", ")}.
          ${aAjouter.length ? `<br><button class="link" type="button" id="add-bas">Ajouter (${aAjouter.length})</button>` : " Déjà dans la liste."}</div>`
      : "";
    if (exp.length) $("#maison-alerte").innerHTML += `<div class="mix exp-box"><b>À consommer bientôt</b> : ${exp.map((p) => `${esc(p.nom)} (${expTag(p).replace(/<[^>]+>/g, "")})`).join(", ")}.</div>`;
    const q = norm($("#in-msearch").value);
    const match = (p) => !q || norm([p.nom, p.marque, p.format].join(" ")).includes(q);
    if (!esp.length) {
      $("#list-maison").innerHTML = emptyBox("Aucun rangement", "Facultatif : tout le reste de l'app marche sans ça. Si vous voulez savoir où sont vos produits, ajoutez un frigo, un garde-manger…") + `<button class="btn ghost" type="button" data-prep-ajout="rangement">＋ Ajouter</button>`;
    } else {
      const rienNote = !q && !state.prod.some((p) => dansLieu(p) && Number(p.stock || 0) > 0);
      $("#list-maison").innerHTML = (rienNote ? '<p class="hint">Rien de noté ici, et c\'est correct. Remplir l\'inventaire est facultatif : tout le reste de l\'app marche sans ça.</p>' : "") + esp.map((e) => {
        const items = state.prod.filter((p) => p.espace_id === e.id && (Number(p.stock || 0) > 0 || p.id === remettreId) && match(p)).sort((a, b) => norm(a.nom).localeCompare(norm(b.nom)));
        if (q && !items.length) return "";
        return `<div class="espace">
          <div class="espace-head"><h2>${esc(e.nom)}</h2><span class="hint">${items.length} produit${items.length > 1 ? "s" : ""}</span></div>
          ${items.length ? `<ul class="list">${items.map((p) => `<li>
            ${thumb(p.photo, p.nom)}
            <div class="main"><div class="name">${esc(p.nom)}${estBas(p) ? '<span class="sale low-tag">à racheter</span>' : ""}</div>
              <div class="meta">${expTag(p)}${expTag(p) ? " · " : ""}${esc([p.format, p.minimum != null ? "minimum " + fmtQ(p.minimum) : ""].filter(Boolean).join(" · "))}${p.format || p.minimum != null ? " · " : ""}<button class="link move-link" type="button" data-move="${p.id}">${moveOpen === p.id ? "Annuler" : "Déplacer"}</button> · <button class="link move-link" type="button" data-dateopen="${p.id}">Péremption</button> · <button class="link move-link del-link" type="button" data-effacer="${p.id}">Effacer</button></div></div>
            ${stockCtl(p)}
            ${moveOpen === p.id ? `<div class="move-row" data-keep><span class="hint">Déplacer vers :</span>
              <div class="move-choices">${espacesTries().filter((x) => x.id !== p.espace_id).map((x) => `<button class="chip-btn" type="button" data-moveto="${x.id}" data-id="${p.id}">${esc(x.nom)}</button>`).join("")}
              <button class="chip-btn muted" type="button" data-moveto="" data-id="${p.id}">Sans rangement</button></div></div>` : ""}
            ${dateOpen === p.id ? `<div class="move-row" data-keep><label class="mf">Date de péremption
                <input type="date" id="pd-${p.id}" value="${esc(p.peremption || "")}" data-dfield="peremption" data-id="${p.id}"></label>
              <div class="move-choices"><button class="chip-btn muted" type="button" data-dateclear="${p.id}">Aucune date</button><button class="chip-btn muted" type="button" data-dateopen="${p.id}">Fermer</button></div></div>` : ""}
            ${remettreId === p.id ? questionRemettre(p) : ""}
            ${delOpen === p.id ? `<div class="move-row del-row" data-keep><span class="hint">Effacer « ${esc(p.nom)} » ?</span>
              <div class="move-choices">
                <button class="chip-btn" type="button" data-retirer-maison="${p.id}">Retirer</button>
                <button class="chip-btn danger" type="button" data-effacer-ok="${p.id}">Supprimer</button>
                <button class="chip-btn muted" type="button" data-effacer-annuler>Annuler</button>
              </div>
              <span class="hint">« Retirer » le retire du lieu mais le garde dans l'onglet Achats (prix, photo, rangement habituel). « Supprimer » l'efface de l'onglet Achats aussi.</span></div>` : ""}</li>`).join("")}</ul>`
          : `<p class="hint espace-vide">Rien en réserve ici pour l'instant.</p>`}
        </div>`;
      }).join("") || emptyBox("Aucun produit trouvé", `Rien ne correspond à « ${esc($("#in-msearch").value)} ».`);
    }
    const sans = state.prod.filter((p) => !p.espace_id && (Number(p.stock || 0) > 0 || p.id === remettreId) && match(p)).sort((a, b) => norm(a.nom).localeCompare(norm(b.nom)));
    $("#sans-espace-count").textContent = sans.length;
    $("#list-sans-espace").innerHTML = sans.length
      ? `<ul class="list" data-keep>${sans.map((p) => `<li class="sans-row">${thumb(p.photo, p.nom)}<div class="main"><div class="name">${esc(p.nom)}</div>
          <div class="meta">${esc([p.format, Number(p.stock || 0) > 0 ? fmtQ(p.stock) + " en réserve" : ""].filter(Boolean).join(" · "))}</div></div>
          <label class="mf sans-move">Déplacer vers ${espaceSelect(p, "se-" + p.id)}</label>
          <button class="icon del-icon" type="button" data-effacer="${p.id}" aria-label="Effacer ${esc(p.nom)}">🗑</button>
          ${remettreId === p.id ? questionRemettre(p) : ""}
          ${delOpen === p.id ? `<div class="move-row del-row"><span class="hint">Effacer « ${esc(p.nom)} » ?</span>
            <div class="move-choices">
              <button class="chip-btn" type="button" data-retirer-maison="${p.id}">Retirer</button>
              <button class="chip-btn danger" type="button" data-effacer-ok="${p.id}">Supprimer</button>
              <button class="chip-btn muted" type="button" data-effacer-annuler>Annuler</button>
            </div></div>` : ""}</li>`).join("")}</ul>`
      : "";
    $("#a-classer").hidden = !sans.length;
    $("#list-espaces").innerHTML = esp.map((e, i) => `<li>
        <input id="esp-${e.id}" value="${esc(e.nom)}" aria-label="Nom du rangement" data-espnom="${e.id}">
        <button class="icon" type="button" data-espmove="-1" data-id="${e.id}" aria-label="Monter" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="icon" type="button" data-espmove="1" data-id="${e.id}" aria-label="Descendre" ${i === esp.length - 1 ? "disabled" : ""}>↓</button>
        <button class="icon" type="button" data-del="espaces" data-id="${e.id}" aria-label="Supprimer ${esc(e.nom)}">✕</button></li>`).join("");
  }
  async function ajusterStock(id, delta) {
    const p = state.prod.find((x) => x.id === id); if (!p) return;
    const avant = Number(p.stock || 0), apres = Math.max(0, avant + delta); if (id === remettreId) remettreId = null;
    if (apres === avant) return;
    p.stock = apres; if (apres === 0) p.peremption = null; render();
    await majInv(id, apres === 0 ? { stock: 0, peremption: null } : { stock: apres });
    if (delta < 0 && estBas(p) && !(avant <= Number(p.minimum))) {
      if (!dansListe(p.nom, listeDe(p))) {
        if (await run(sb.from("epicerie").insert({ nom: p.nom, liste_id: listeDe(p), ...(p.photo ? { photo: p.photo } : {}) }), `« ${p.nom} » est sous le minimum : ajouté à « ${nomListe(listeDe(p))} ».`)) scheduleReload("epicerie");
      }
    }
  }

  function productDetail(p, b) {
    const pid = p.id;
    return `<div class="prod-detail" data-stop>
      <div class="prod-photo">
        ${p.photo ? `<img src="${esc(urls.get(p.photo) || "")}" alt="${esc(p.nom)}" data-zoom="${esc(p.photo)}">` : ""}
        <button class="btn ghost" type="button" data-prodphoto="${pid}">${p.photo ? "Changer la photo" : "Ajouter une photo"}</button>
      </div>
      <div class="edit-fields">
        <input id="e-nom-${pid}" value="${esc(p.nom)}" aria-label="Nom" data-pfield="nom" data-id="${pid}">
        <input id="e-marque-${pid}" value="${esc(p.marque || "")}" placeholder="Marque" aria-label="Marque" data-pfield="marque" data-id="${pid}">
        <input id="e-format-${pid}" value="${esc(p.format || "")}" placeholder="Format" aria-label="Format" data-pfield="format" data-id="${pid}">
        <select id="e-cat-${pid}" aria-label="Catégorie" data-pfield="categorie" data-id="${pid}">${CATS.map((c) => `<option ${c === (p.categorie || "Autre") ? "selected" : ""}>${c}</option>`).join("")}</select>
      </div>
      <div class="edit-fields maison-fields">
        <label class="mf">Rangement ${espaceSelect(p, "e-esp-" + pid)}</label>
        <label class="mf">Liste habituelle <select id="e-lst-${pid}" data-pfield="liste_id" data-id="${pid}"><option value="">Liste ouverte</option>${listesTriees().map((l) => `<option value="${l.id}" ${l.id === p.liste_id ? "selected" : ""}>${esc(l.nom)}</option>`).join("")}</select></label>
        <label class="mf">En réserve ${stockCtl(p)}</label>
        <label class="mf">Prix cible : m'avertir seulement sous <input id="e-cible-${pid}" inputmode="decimal" placeholder="Tout rabais" value="${p.prix_cible != null ? esc(String(p.prix_cible).replace(".", ",")) : ""}" data-nfield="prix_cible" data-id="${pid}"></label>
        <label class="mf">Péremption <input type="date" id="e-per-${pid}" value="${esc(p.peremption || "")}" data-dfield="peremption" data-id="${pid}"></label>
        <label class="mf">Minimum à garder <input id="e-min-${pid}" inputmode="decimal" placeholder="Aucun" value="${p.minimum != null ? esc(fmtQ(p.minimum)) : ""}" data-nfield="minimum" data-id="${pid}"></label>
      </div>
      ${state.lieux.length > 1 ? `<fieldset class="lieux-prod"><legend>Ce produit est à</legend>${lieuxTries().map((l) => `<label><input type="checkbox" data-plieu="${l.id}" data-id="${pid}" ${dansLieu(p, l.id) ? "checked" : ""}> ${esc(l.nom)}</label>`).join("")}</fieldset>` : ""}
      <p class="hint prix-expl">${p.surveiller ? "★ Surveillé : Catherine vérifie ses prix chaque jeudi et vous montre ses rabais dans Spécial." : "Prix réguliers par épicerie. Catherine les met à jour le jeudi (les produits ★ en premier), et vos factures aussi. Vous pouvez les taper vous-même."}</p>
      <div class="price-grid">${stores().map((s, ix) => {
        const e = (p.prix && p.prix[s]) || {}; const pr = priceAt(p, s);
        return `<div class="pcell${b && b.store === s ? " best" : ""}"><label for="pr-${pid}-${ix}">${esc(s)}</label>
          <input id="pr-${pid}-${ix}" inputmode="decimal" placeholder="Prix régulier" value="${e.reg != null ? esc(String(e.reg)) : ""}" data-price="${esc(s)}" data-id="${pid}">
          ${pr && pr.special ? `<span class="sp">Spécial ${money(pr.val)}${pr.fin ? ` · ${fmtDate(pr.fin)}` : ""}</span>` : ""}
          ${e.maj ? `<span class="when">${({ agent: "circulaire", facture: "votre facture", manuel: "tapé à la main" })[e.par] || "mis à jour"} · ${fmtDate(e.maj)}</span>` : `<span class="when">pas encore de prix</span>`}
        </div>`;
      }).join("")}</div>
      <div class="row-actions">
        <button class="link" type="button" data-tolist="${pid}">Ajouter</button>
        <button class="link" type="button" data-survtoggle="${pid}">${p.surveiller ? "★ Ne plus surveiller" : "☆ Surveiller les spéciaux"}</button>
        ${state.lieux.length > 1 && dansLieu(p) && Array.isArray(p.lieux) && p.lieux.length > 1 ? `<button class="link muted" type="button" data-retirerlieu="${pid}">Retirer de « ${esc(nomLieu())} »</button>` : ""}
        <button class="link muted" type="button" data-del="produits" data-id="${pid}">Supprimer ${state.lieux.length > 1 ? "partout" : "le produit"}</button>
      </div>
    </div>`;
  }

  async function changerLieuxProduit(p, liste) {
    if (!liste.length) { status("Un produit doit rester dans au moins un lieu. Pour l'enlever partout, touchez « Supprimer partout »."); render(); return; }
    p.lieux = liste; render();
    if (!(await run(sb.from("produits").update({ lieux: liste }).eq("id", p.id)))) scheduleReload("produits");
  }
  document.addEventListener("change", (e) => {
    const c = e.target.closest("[data-plieu]"); if (!c) return;
    const p = state.prod.find((x) => x.id === c.dataset.id); if (!p) return;
    if (!c.checked && c.dataset.plieu === idLieu()) { c.blur(); openProd = null; }
    const cur = Array.isArray(p.lieux) && p.lieux.length ? p.lieux : state.lieux.map((l) => l.id);
    changerLieuxProduit(p, c.checked ? [...new Set([...cur, c.dataset.plieu])] : cur.filter((x) => x !== c.dataset.plieu));
  });
  document.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-lieuajout]");
    if (a) {
      const p = state.prod.find((x) => x.id === a.dataset.lieuajout); if (!p) return;
      await ajouterAuLieu(p); search = ""; $("#in-pnom").value = ""; majAjoutRapide(); openProd = p.id; render();
      status(`« ${p.nom} » est maintenant aussi à « ${nomLieu()} ».`); return;
    }
    const r = e.target.closest("[data-retirerlieu]");
    if (r) {
      const p = state.prod.find((x) => x.id === r.dataset.retirerlieu); if (!p) return;
      if (document.activeElement) document.activeElement.blur();
      openProd = null; await changerLieuxProduit(p, (p.lieux || []).filter((x) => x !== idLieu()));
      status(`« ${p.nom} » retiré de « ${nomLieu()} ». Il reste ailleurs.`);
    }
  });

  // Menu sous le titre : l'élément dont le panneau est ouvert devient vert
  const MENU = [["#open-compte", "#compte"], ["#open-rappel", "#rappel"]];
  function majMenu() {
    MENU.forEach(([b, pan]) => { const btn = $(b), el = $(pan); if (btn && el) btn.setAttribute("aria-expanded", String(!el.hidden)); });
  }
  const obsMenu = new MutationObserver(majMenu);
  MENU.forEach(([, pan]) => { const el = $(pan); if (el) obsMenu.observe(el, { attributes: true, attributeFilter: ["hidden"] }); });
  majMenu();

  // ---------- data
  const TABLES = { epicerie: "liste", speciaux: "spec", produits: "prod", espaces: "espaces", panier: "panier", listes: "listes", lieux: "lieux", inventaire: "inv", economies: "eco", ajouts_attente: "attente" };
  async function load(table) {
    if (table === "foyers") {
      const { data } = await sb.from("foyers").select("*").maybeSingle();
      if (data) state.foyer = data; renderForfait(); return;
    }
    if (table === "membres") {
      const { data } = await sb.from("membres").select("id, email, telephone, nom, invite_par, role");
      if (data) state.membres = data;
      renderMembres(); return;
    }
    if (table === "config") {
      const { data } = await sb.from("config").select("*").limit(1).maybeSingle();
      state.config = data; return;
    }
    if (table === "inventaire") {
      const { data, error } = await sb.from("inventaire").select("*").limit(5000);
      if (!error) state.inv = data || [];
      appliquerLieu(); return;
    }
    const { data, error } = await sb.from(table).select("*").order("cree", { ascending: true, nullsFirst: true }).limit(2000);
    if (error && table === "speciaux") { const r = await sb.from(table).select("*").limit(2000); state[TABLES[table]] = r.data || []; return; }
    if (!error) state[TABLES[table]] = data || [];
    if (table === "produits" || table === "lieux") appliquerLieu();
  }
  // Les gros rabais de la semaine, hors des produits du foyer (agent du jeudi, communs à tous). Table absente : pas d'offres.
  async function chargerOffres() {
    try {
      const [o, m] = await Promise.all([sb.from("offres_semaine").select("*").gte("fin", today()).limit(300), sb.from("offres_masquees").select("produit").limit(2000)]);
      state.offres = o.error ? [] : o.data || [];
      state.offresMasquees = new Set(m.error ? [] : (m.data || []).map((x) => x.produit));
    } catch (e) { state.offres = []; }
  }
  async function loadAll() {
    await Promise.all(["epicerie", "produits", "espaces", "panier", "listes", "lieux", "inventaire", "config", "economies", "ajouts_attente"].map(load).concat(
      sb.from("speciaux").select("*").limit(2000).then(({ data }) => { state.spec = data || []; }), chargerOffres()));
    render();
  }
  // Bibliothèque de recettes (recettes.js) : ce qu'elle peut faire dans l'app
  if (window.Recettes) Recettes.monter({
    sb, state, norm, esc, status, showView, shrink,
    moi: () => moiMembre(),
    fmtQ,
    // Une recette cuisinée : retirer de la réserve du lieu ouvert et le noter comme consommé (pour Catherine et le bilan)
    async consommer(pid, n) { await ajusterStock(pid, -n); noterMouvement(pid, "conso", n, "recette"); },
    nomListe: () => nomListe(idListeActive()),
    surEnvoi: () => chargerEnvoyees(),
    async ajouterListe(noms) {
      const lid = idListeActive(); if (!lid) return 0;
      const nouveaux = [...new Set(noms.map((x) => String(x).trim()).filter(Boolean))].filter((nom) => !dansListe(nom, lid));
      if (!nouveaux.length) return 0;
      const { error } = await sb.from("epicerie").insert(nouveaux.map((nom) => ({ nom, liste_id: lid })));
      if (error) { status("Les ingrédients n'ont pas été ajoutés. Réessayez."); return 0; }
      scheduleReload("epicerie"); return nouveaux.length;
    },
  });
  const pending = {};
  function scheduleReload(table) {
    clearTimeout(pending[table]);
    pending[table] = setTimeout(async () => {
      if (table === "speciaux") { const { data } = await sb.from("speciaux").select("*").limit(2000); state.spec = data || []; }
      else await load(table);
      if (table === "produits") await load("inventaire");
      render();
    }, 250);
  }
  function subscribe() {
    if (channel) sb.removeChannel(channel);
    channel = sb.channel("epicerie-live");
    ["epicerie", "speciaux", "produits", "espaces", "panier", "listes", "lieux", "inventaire", "config", "membres", "foyers", "economies", "ajouts_attente"].forEach((t) =>
      channel.on("postgres_changes", { event: "*", schema: "public", table: t }, () => scheduleReload(t)));
    channel.subscribe();
  }

  async function run(promise, okMsg) {
    const { error } = await promise;
    if (error) {
      if (error.code === "23505") return true; // already exists
      status("La modification n'a pas été enregistrée. Vérifiez votre connexion et réessayez.");
      console.error(error);
      return false;
    }
    status(okMsg || "");
    return true;
  }
  async function ensureProduct(nom, extra) {
    const ex = extra || {};
    const p = state.prod.find((x) => norm(x.nom) === norm(nom));
    if (p) {
      if (!dansLieu(p)) await ajouterAuLieu(p);
      const maj = {};
      if (ex.photo && !p.photo) maj.photo = ex.photo;
      if (ex.marque && !p.marque) maj.marque = ex.marque;
      if (ex.format && !p.format) maj.format = ex.format;
      if (ex.categorie && ex.categorie !== "Autre" && (!p.categorie || p.categorie === "Autre")) maj.categorie = ex.categorie;
      if (Object.keys(maj).length) { await run(sb.from("produits").update(maj).eq("id", p.id)); scheduleReload("produits"); }
      return;
    }
    const row = { nom, lieux: [idLieu()].filter(Boolean) };
    ["marque", "format", "categorie", "photo"].forEach((k) => { if (ex[k]) row[k] = ex[k]; });
    await run(sb.from("produits").insert(row));
    scheduleReload("produits");
  }

  // ---------- membres
  const MAX_MEMBRES = 4;
  const APP_URL = location.origin + location.pathname.replace(/index\.html$/, "");
  let retraitEnAttente = null;
  let telEnEdition = null;
  function renderMembres() {
    const lib = (x) => x.nom || (x.telephone ? fmtTel(x.telephone) : x.email) || "Membre";
    const m = [...state.membres].sort((a, b) => lib(a).localeCompare(lib(b)));
    $("#membres-count").textContent = `${m.length} sur ${MAX_MEMBRES}`;
    const plein = m.length >= MAX_MEMBRES;
    $("#f-membre").hidden = plein; $("#membres-plein").hidden = !plein;
    $("#list-membres").innerHTML = m.map((x) => {
      const moi = estMoi(x);
      const conf = retraitEnAttente === x.id;
      const contact = [x.telephone ? "☎ " + fmtTel(x.telephone) : "", x.email || ""].filter(Boolean).join(" · ");
      return `<li class="membre-row"><div class="main"><div class="name">${esc(lib(x))}${moi ? ' <span class="meta">(vous)</span>' : ""}${x.role === "proprio" ? ' <span class="role-tag">Propriétaire</span>' : ""}</div>
        <div class="meta">${esc(contact)}${!x.telephone && telEnEdition !== x.id ? ` · <button class="link move-link" type="button" data-settel="${x.id}">+ Ajouter le cellulaire</button>` : ""}</div></div>
        ${m.length > 1 ? (conf
          ? `<button class="link" type="button" data-retirer-ok="${x.id}" style="color:var(--danger)">${moi ? "Me retirer" : "Confirmer le retrait"}</button><button class="link muted" type="button" data-retirer-annuler>Annuler</button>`
          : `<button class="icon" type="button" data-retirer="${x.id}" aria-label="Retirer ${esc(lib(x))}">✕</button>`) : ""}
        ${telEnEdition === x.id ? `<form class="add tel-edit" data-telform="${x.id}"><input id="tel-${x.id}" type="tel" inputmode="tel" placeholder="Cellulaire (514 555-1234)" aria-label="Cellulaire de ${esc(lib(x))}" required>
          <button class="btn" type="submit">Enregistrer</button><button class="link muted" type="button" data-settel-annuler>Annuler</button></form>` : ""}</li>`;
    }).join("");
    if (telEnEdition) { const i = document.getElementById("tel-" + telEnEdition); if (i) i.focus(); }
  }
  function showMembres(open) {
    $("#membres").hidden = !open;
    if (open) { fermerPanneaux("#membres"); renderMembres(); $("#membres").scrollIntoView({ block: "start", behavior: "smooth" }); }
  }
  $("#open-membres").addEventListener("click", () => showMembres($("#membres").hidden));
  $("#close-membres").addEventListener("click", () => showMembres(false));
  let inviteMsg = "", inviteTel = "";
  const msgErreurMembre = (error, quoi) => {
    const msg = String((error && error.message) || "");
    return msg.includes("limite_membres") ? "La limite de 4 membres est atteinte."
      : msg.includes("cellulaire_invalide") ? "Ce numéro de cellulaire ne semble pas valide (10 chiffres)."
      : msg.includes("courriel_invalide") ? "Ce courriel ne semble pas valide. Vérifiez-le."
      : error && error.code === "23505" ? `${quoi} est déjà membre.`
      : "La modification n'a pas été enregistrée. Vérifiez votre connexion et réessayez.";
  };
  $("#f-membre").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tel = $("#in-mtel").value.trim(), nom = $("#in-mnom").value.trim();
    if (!tel) return;
    if (!e164(tel)) { status("Entrez un numéro de cellulaire à 10 chiffres, par exemple 514 555-1234."); return; }
    if (state.membres.some((x) => x.telephone && tel10(x.telephone) === tel10(tel))) { status(`${fmtTel(tel)} est déjà membre.`); return; }
    if (state.membres.length >= MAX_MEMBRES) { status("La limite de 4 membres est atteinte."); return; }
    $("#btn-inviter").disabled = true;
    const { error } = await sb.from("membres").insert({ telephone: tel, nom });
    $("#btn-inviter").disabled = false;
    if (error) { status(msgErreurMembre(error, fmtTel(tel))); return; }
    $("#in-mtel").value = ""; $("#in-mnom").value = "";
    const moi = (state.membres.find(estMoi) || {}).nom || "";
    inviteMsg = `${nom ? "Salut " + nom + "! " : ""}${moi ? prenom(moi) + " t'invite" : "Je t'invite"} dans notre foyer sur Le Commis : la liste d'épicerie, ce qu'on a à la maison et les spéciaux, partagés en temps réel. Ouvre ${APP_URL}, touche « Continuer avec L’Établi » et utilise ton cellulaire ${fmtTel(tel)} : si tu n'as pas encore de compte L’Établi, tu le crées avec un code par texto.`;
    inviteTel = e164(tel);
    $("#invite-text").textContent = `${nom || fmtTel(tel)} a accès. Envoyez-lui ce message pour qu'elle ou il crée son compte :\n\n« ${inviteMsg} »`;
    $("#invite-send").hidden = !navigator.share;
    $("#invite-sms").href = `sms:${inviteTel}?&body=${encodeURIComponent(inviteMsg)}`;
    $("#invite-share").hidden = false;
    status("");
    await load("membres");
  });
  $("#invite-send").addEventListener("click", async () => {
    try { await navigator.share({ title: "Le Commis", text: inviteMsg }); } catch (e) {}
  });
  $("#invite-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(inviteMsg); status("Message copié. Collez-le dans un texto ou un courriel."); }
    catch (e) { status("Copie impossible ici : sélectionnez le message à la main."); }
  });
  $("#list-membres").addEventListener("click", async (e) => {
    const st = e.target.closest("[data-settel]");
    if (st) { telEnEdition = st.dataset.settel; renderMembres(); return; }
    if (e.target.closest("[data-settel-annuler]")) { telEnEdition = null; renderMembres(); return; }
    const r = e.target.closest("[data-retirer]");
    if (r) { retraitEnAttente = r.dataset.retirer; renderMembres(); return; }
    if (e.target.closest("[data-retirer-annuler]")) { retraitEnAttente = null; renderMembres(); return; }
    const ok = e.target.closest("[data-retirer-ok]");
    if (!ok) return;
    const id = ok.dataset.retirerOk; retraitEnAttente = null;
    const cible = state.membres.find((x) => x.id === id);
    const { error } = await sb.from("membres").delete().eq("id", id);
    if (error) { status(String(error.message || "").includes("dernier_membre") ? "Il faut garder au moins un membre." : "Le retrait n'a pas fonctionné. Réessayez."); renderMembres(); return; }
    if (estMoi(cible)) { await deconnecter(); return; }
    status(`${(cible && (cible.nom || fmtTel(cible.telephone) || cible.email)) || "Ce membre"} n'a plus accès.`);
    await load("membres");
  });
  $("#list-membres").addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-telform]"); if (!f) return;
    e.preventDefault();
    const id = f.dataset.telform, tel = f.querySelector("input").value.trim();
    if (!e164(tel)) { status("Entrez un numéro de cellulaire à 10 chiffres, par exemple 514 555-1234."); return; }
    const { error } = await sb.from("membres").update({ telephone: tel }).eq("id", id);
    if (error) { status(msgErreurMembre(error, fmtTel(tel))); return; }
    telEnEdition = null; status("Cellulaire enregistré. Cette personne peut maintenant créer son compte avec son cellulaire.");
    await load("membres");
  });

  // ---------- aide : guide complet
  const fermerPanneaux = (sauf) => ["#help", "#membres", "#rappel", "#commis", "#offrir", "#idee", "#compte"].forEach((id) => { if (id !== sauf) $(id).hidden = true; });
  function showHelp(open) {
    $("#help").hidden = !open;
    if (open) { fermerPanneaux("#help"); $("#help").scrollIntoView({ block: "start", behavior: "smooth" }); }
  }
  $("#open-help").addEventListener("click", () => showHelp(true));
  $("#open-visite").addEventListener("click", () => { $("#commis").hidden = true; visiteCommis(false); });
  $("#close-help").addEventListener("click", () => showHelp(false));
  $("#close-help-2").addEventListener("click", () => showHelp(false));

  // ---------- accueil des nouveaux (comme Le 19e)
  const prenom = (n) => String(n || "").trim().split(/\s+/)[0] || "";
  const moiMembre = () => state.membres.find(estMoi) || null;
  const cleAccueil = () => "accueil." + (state.userId || "");
  const installee = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function invitePar(me) {
    if (!me || !me.invite_par) return null;
    const m = state.membres.find((x) => !estMoi(x) && memeContact(x, me.invite_par));
    return m ? prenom(m.nom) || null : null;
  }
  // Visite guidée par le Commis en personne (avatar). Repli : la carte de bienvenue ci-dessous.
  function visiteCommis(premiere) {
    if (!window.CommisGuide) return false;
    const me = moiMembre() || {}, nom = prenom(me.nom), parQui = invitePar(me);
    const intro = premiere
      ? (parQui ? `${parQui} vous a invité à partager l'épicerie de la maison. ` : "") + "Je tiens l'épicerie avec vous : ce que vous achetez, ce que vous avez, ce qui manque et ce qui est en rabais. Voici comment je travaille, en six petites étapes."
      : "Voici comment je travaille, en six petites étapes.";
    CommisGuide.ouvrir({
      etapes: [{ puce: "Bonjour!", icone: "bonjour", titre: `Bienvenue${nom ? ", " + nom : ""}! Moi, c'est Catherine, votre commis.`, texte: intro }].concat(CommisGuide.CONCEPTS),
      fin: { titre: "À vous de jouer!", texte: "Commencez par votre liste : écrivez trois articles dans Liste, ou touchez « Trouver » pour votre souper. Une question? Touchez mon visage, en bas à droite : je réponds.", bouton: "Commencer" },
      onFermer: () => { lsSet(cleAccueil(), String(Date.now())); renderDemarrer(); window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(renderLieuTitre, 400); },
    });
    return true;
  }
  function montrerBienvenue() {
    if (visiteCommis(true)) return;
    const me = moiMembre() || {}, nom = prenom(me.nom), parQui = invitePar(me);
    const autres = state.membres.filter((x) => !estMoi(x)).map((x) => prenom(x.nom)).filter(Boolean);
    const box = $("#bienvenue");
    box.innerHTML = `<div class="bv-in">
      <div class="bv-card" aria-hidden="true"><span class="bv-hole"></span><div class="bv-brand">Le Commis</div>
        <div class="bv-name">${esc(me.nom || "Bienvenue")}</div><div class="bv-sub">${autres.length ? "avec " + esc(autres.join(", ")) : "Membre"}</div></div>
      <h1 id="bv-title">Bienvenue${nom ? ", " + esc(nom) : ""}.</h1>
      <p class="bv-lead">${parQui ? esc(parQui) + " vous a invité" + " à partager l'épicerie de la maison." : "Vous partagez maintenant l'épicerie de la maison."} Tout ce que vous ajoutez apparaît aussitôt chez les autres.</p>
      <ol class="bv-tabs">
        <li><b>Achats</b><span>Tous vos produits. Photographiez-en un pour l'ajouter. L'étoile ★ surveille ses spéciaux.</span></li>
        <li><b>Inventaire</b><span>Ce que vous avez, classé par rangement, avec les dates de péremption.</span></li>
        <li><b>Liste épicerie</b><span>Ce qu'il faut acheter. Cochez en magasin.</span></li>
        <li><b>Spécial</b><span>Chaque jeudi, les rabais sur vos produits ★.</span></li>
      </ol>
      <p class="bv-commis"><span class="commis-av" aria-hidden="true">C</span> Une question ? Touchez le visage de Catherine, en bas à droite : elle vous répond.</p>
      <button class="btn bv-go" type="button" id="bv-go">Commencer</button>
    </div>`;
    box.hidden = false;
    $("#bv-go").onclick = () => { lsSet(cleAccueil(), String(Date.now())); box.hidden = true; renderDemarrer(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    setTimeout(() => $("#bv-go").focus(), 60);
  }
  function maybeBienvenue() { if (state.userId && !lsGet(cleAccueil())) montrerBienvenue(); }

  // Ajouter à l'écran d'accueil : seulement dans Réglage (installer.js, rubrique commune; Francois, 18 décembre 2026).
  // Plus de bouton « Installer » ni d'étape dans « Préparer votre maison » : le Commis (l'agent) mène à Réglage.
  function ouvrirEcranAccueil() {
    if ($("#compte").hidden) $("#open-compte").click();
    setTimeout(() => { const r = document.querySelector('[data-rg="installer"]:not([hidden])'); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" }); }, 300);
  }

  // L'écran d'accueil n'est jamais obligatoire (règle commune, 10 décembre 2026) : les étapes sont dans Réglages (reglages.js).

  // ---------- Bien démarrer : les étapes, avec la prochaine en évidence
  function etapesDemarrer() {
    const nProd = state.prod.length, nMaison = state.prod.filter((p) => Number(p.stock || 0) > 0).length;
    const nListe = state.liste.length, nSurv = state.prod.filter((p) => p.surveiller).length;
    return [
      { k: "rappel", done: rappelActif, t: "Activez le rappel de 21 h", d: "Chaque soir, l'app vous demande ce qui a été consommé.", b: "Activer", act: () => activerRappel() },
      { k: "produits", done: nProd >= 5, t: "Ajoutez vos produits habituels", d: nProd ? `${nProd} produit${nProd > 1 ? "s" : ""} dans vos produits. Visez-en au moins 5. Le plus rapide : la photo.` : "Le plus rapide : touchez l'appareil photo et photographiez un produit.", b: "Photographier", act: () => { showView("produits"); $("#in-pphoto").click(); } },
      { k: "maison", done: nMaison >= 1, t: "Rangez ce que vous avez à la maison", d: "Dans l'onglet Achats, touchez un produit : choisissez son rangement et mettez sa réserve avec +. Ou lisez votre dernière facture.", b: "Lieu", act: () => showView("maison") },
      { k: "liste", done: nListe >= 1, t: "Commencez la liste d'épicerie", d: "Ajoutez ce qui manque. Les autres le voient aussitôt.", b: "Liste", act: () => { showView("liste"); setTimeout(() => $("#in-liste").focus(), 50); } },
      { k: "surv", done: nSurv >= 1, t: "Surveillez un spécial", d: "Dans l'onglet Achats, touchez l'étoile ☆ d'un produit que vous achetez souvent.", b: "Achats", act: () => { showView("produits"); filtre = "tous"; renderProducts(); } },
    ];
  }
  function renderDemarrer() {
    const box = $("#demarrer");
    // « Bien démarrer » vit maintenant dans « Préparer votre maison », sur l'Accueil
    box.innerHTML = ""; return;
    const st = etapesDemarrer(), n = st.filter((x) => x.done).length;
    if (n === st.length) { box.innerHTML = ""; return; }
    const next = st.find((x) => !x.done);
    box.innerHTML = `<section class="onboard">
      <div class="onb-head"><h2>Bien démarrer</h2><span class="onb-count">${n} / ${st.length}</span></div>
      <div class="onb-bar"><i style="width:${Math.round(n / st.length * 100)}%"></i></div>
      <ol class="onb-list">${st.map((x) => `<li class="${x.done ? "done" : x === next ? "next" : ""}"><span class="onb-dot">${x.done ? "✓" : ""}</span>
        <div class="main"><b>${esc(x.t)}</b>${x === next ? `<small>${esc(x.d)}</small>` : ""}</div>
        ${x.done ? "" : `<button class="${x === next ? "btn small" : "onb-more"}" type="button" data-onb="${x.k}" aria-label="${esc(x.b)}">${x === next ? esc(x.b) : "›"}</button>`}</li>`).join("")}</ol>
      <p class="hint onb-foot">Une question ? <button class="link" type="button" data-onb-commis>Demandez à Catherine</button> · <button class="link muted" type="button" data-onb-masquer>Masquer</button></p>
    </section>`;
  }
  $("#demarrer").addEventListener("click", (e) => {
    const b = e.target.closest("[data-onb]");
    if (b) { const x = etapesDemarrer().find((y) => y.k === b.dataset.onb); if (x) x.act(); return; }
    if (e.target.closest("[data-onb-commis]")) return ouvrirCommis();
    if (e.target.closest("[data-onb-masquer]")) { lsSet("demarrer.masque." + state.userId, "1"); renderDemarrer(); status("Vous pouvez toujours demander de l'aide au Commis avec « Aide », en haut."); }
  });

  // ---------- avis : on demande un mot pour les autres seulement quand le foyer s'est vraiment servi du Commis
  // (achats ou soirées notés deux semaines différentes, et compte d'au moins 14 jours), comme Le Fanion après une partie.
  // « Plus tard » : on redemande dans 30 jours. Demande de Francois, 9 décembre 2026.
  const JOUR = 86400000;
  function avisAMontrer() {
    if (!state.userId || !state.userCreated || !$("#bienvenue").hidden) return false;
    const etat = lsGet("avis.etat." + state.userId) || "";
    if (etat === "envoye" || etat === "non") return false;
    if (etat.startsWith("plus-tard:") && Date.now() < Number(etat.slice(10)) + 30 * JOUR) return false;
    if (!lsGet("avis.utilise." + state.userId)) return false;
    return Date.now() - new Date(state.userCreated).getTime() >= 14 * JOUR;
  }
  function renderAvis() {
    const box = $("#avis");
    if (!box) return;
    if (!avisAMontrer() || ($("#retour-carte") && $("#retour-carte").innerHTML)) { box.innerHTML = ""; return; }
    const me = (state.membres || []).find(estMoi);
    box.innerHTML = `<section class="avis">
      <h2>Le Commis vous rend service?</h2>
      <p class="hint">Un mot pour les autres familles qui hésitent. Ce qui a changé chez vous, ce que vous aimez, ou ce qui manque.</p>
      <form id="f-avis">
        <label class="sr-only" for="avis-texte">Votre commentaire</label>
        <textarea id="avis-texte" rows="3" maxlength="1000" required placeholder="Depuis qu'on utilise Le Commis…"></textarea>
        <div class="avis-qui">
          <input id="avis-prenom" maxlength="40" placeholder="Prénom" autocomplete="given-name" value="${esc(me && me.nom ? prenom(me.nom) : "")}">
          <input id="avis-ville" maxlength="60" placeholder="Ville" autocomplete="address-level2">
        </div>
        <label class="avis-ok"><input type="checkbox" id="avis-ok"> J'accepte que ce commentaire, mon prénom et ma ville soient affichés sur lecommis.ai.</label>
        <div class="avis-actions"><button class="btn" type="submit">Envoyer</button><button class="link" type="button" data-avis="plus-tard">Plus tard</button><button class="link muted" type="button" data-avis="non">Passer</button></div>
      </form>
    </section>`;
  }
  $("#avis").addEventListener("click", (e) => {
    const b = e.target.closest("[data-avis]");
    if (!b) return;
    lsSet("avis.etat." + state.userId, b.dataset.avis === "non" ? "non" : "plus-tard:" + Date.now());
    renderAvis(); renderOffrirCarte();
  });
  $("#avis").addEventListener("submit", async (e) => {
    e.preventDefault();
    const texte = $("#avis-texte").value.trim();
    if (texte.length < 3) return;
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.from("temoignages").insert({
      texte, prenom: $("#avis-prenom").value.trim() || null, ville: $("#avis-ville").value.trim() || null,
      affichage_ok: $("#avis-ok").checked,
    });
    btn.disabled = false;
    if (error) { status("Le commentaire n'a pas pu être envoyé. Réessayez dans un moment."); return; }
    lsSet("avis.etat." + state.userId, "envoye");
    renderAvis();
    status("Merci! Votre commentaire est bien reçu.");
  });


  // ---------- Offrir un mois : le parrainage qui fait connaître Le Commis
  const SITE_URL = "https://lecommis.ai/";
  let parrain = null, offrirMoment = "", offrirIdee = "";
  const IDEES = [
    ["parents", "Un parent", "Ça t'aiderait à savoir ce qu'il reste à la maison et à profiter des spéciaux."],
    ["fratrie", "Votre sœur ou votre frère", "Je pense que ça vous simplifierait l'épicerie, à vous aussi."],
    ["famille", "Une famille occupée", "Avec les enfants, ça évite les doublons et les oublis à l'épicerie."],
    ["amis", "Un ami", "On ne se demande plus qui achète quoi : tout le monde voit la même liste."],
    ["voisins", "Un voisin", "Ça montre les spéciaux de la semaine sur ce qu'on achète vraiment."],
    ["colocs", "Un coloc", "Parfait en coloc : une liste commune, et on voit ce qui est déjà au frigo."],
    ["chalet", "Votre chalet ou votre camp", "Ça garde aussi ce qu'on a au chalet, séparément de la maison."],
  ];
  let offrirBilan = null; // bilan du mois à partager (mode « bilan »)
  let offrirSpec = null; // spéciaux à partager (mode « spécial »)
  const b64url = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  function lienParrain() {
    const q = [];
    if (parrain && parrain.code) q.push("ref=" + parrain.code);
    if (codeHai) q.push("hai=" + encodeURIComponent(codeHai));
    // Plus de « sp » dans le lien (Francois, 16 décembre 2026 : « Ça fait peur ») : les spéciaux sont déjà dans le message
    if (false && offrirSpec && offrirSpec.length) q.push("sp=" + b64url(offrirSpec.slice(0, 6).map((x) => ({ i: x.item, m: x.magasin, p: num(x.prix), r: num(x.prix_reg), f: x.fin || null }))));
    return q.length ? `${SITE_URL}?${q.join("&")}` : SITE_URL;
  }
  const ligneSpec = (x) => {
    const pr = num(x.prix), rg = num(x.prix_reg), pc = pr != null && rg ? Math.round((1 - pr / rg) * 100) : 0;
    return `${x.item} à ${money(pr)} chez ${x.magasin}${rg ? ` (au lieu de ${money(rg)}${pc >= 5 ? `, −${pc} %` : ""})` : ""}${x.fin ? `, jusqu'au ${fmtDate(x.fin)}` : ""}`;
  };
  function msgOffrir() {
    const dest = $("#offrir-prenom").value.trim();
    const moi = prenom((moiMembre() || {}).nom);
    const idee = IDEES.find((x) => x[0] === offrirIdee);
    if (offrirBilan) {
      const b = offrirBilan;
      return `${dest ? "Salut " + dest + "! " : ""}📊 Mon bilan ${deMois(b.mois)} avec Le Commis : ${b.eco > 0 ? money(b.eco) + " économisés à l'épicerie" : "l'épicerie de la maison bien tenue"}${b.spec ? ", " + b.spec + " spécia" + (b.spec > 1 ? "ux" : "l") + " pris" : ""}. Il lit les circulaires chaque jeudi et me dit ce qui va manquer. Essaie-le${OFFRIR_60_JOURS ? " : 60 jours gratuits" : ""} avec mon lien ${lienParrain()}${moi ? "\n" + moi : ""}`;
    }
    if (offrirSpec && offrirSpec.length) {
      const un = offrirSpec.length === 1;
      return `${dest ? "Salut " + dest + "! " : ""}🔥 ${un ? "Spécial de la semaine : " + ligneSpec(offrirSpec[0]) + "." : "Spéciaux de la semaine :\n" + offrirSpec.slice(0, 6).map((x) => "• " + ligneSpec(x)).join("\n")}\nC'est Le Commis qui me trouve ces rabais chaque jeudi, sur ce qu'on achète vraiment. Essaie-le${OFFRIR_60_JOURS ? " : 60 jours gratuits" : ""} avec mon lien ${lienParrain()}${moi ? "\n" + moi : ""}`;
    }
    return `${dest ? "Salut " + dest + "!" : "Salut!"} J'utilise Le Commis pour l'épicerie de la maison : une liste partagée en temps réel, ce qu'on a au frigo et au garde-manger, et les spéciaux de la semaine sur ce qu'on achète. ${idee ? idee[2] + " " : ""}${OFFRIR_60_JOURS ? "Avec mon lien, tu as 60 jours gratuits au lieu de 30" : "Essaie-le avec mon lien"} : ${lienParrain()}${moi ? "\n" + moi : ""}`;
  }
  function majLiensOffrir() {
    const t = $("#offrir-msg").value, e = encodeURIComponent(t);
    $("#offrir-texto").href = `sms:?&body=${e}`;
    $("#offrir-wa").href = `https://wa.me/?text=${e}`;
    $("#offrir-mail").href = `mailto:?subject=${encodeURIComponent(OFFRIR_60_JOURS ? "Un cadeau pour ton épicerie : 60 jours de Le Commis" : "Le Commis, pour ton épicerie")}&body=${e}`;
    $("#offrir-lien").innerHTML = ""; // plus de « Votre lien : … » à l'écran : les boutons suffisent
  }
  function renderOffrir() {
    const sc = $("#offrir-score");
    if (!parrain) sc.innerHTML = '<span class="hint">…</span>';
    else if (!parrain.amis) sc.innerHTML = `<span class="hint">Personne encore. Le premier foyer qui s'inscrit avec votre lien vous donne 1 mois gratuit.</span>`;
    else sc.innerHTML = `<b>${parrain.amis}</b> foyer${parrain.amis > 1 ? "s" : ""} inscrit${parrain.amis > 1 ? "s" : ""} avec votre lien · <b>${parrain.mois}</b> mois gagné${parrain.mois > 1 ? "s" : ""}`;
    $("#offrir-idees").innerHTML = IDEES.map(([k, l]) => `<button class="fchip" type="button" data-idee="${k}" aria-pressed="${offrirIdee === k}">${esc(l)}</button>`).join("");
    $("#offrir-partage").hidden = !navigator.share;
    $("#offrir-contacts").hidden = !("contacts" in navigator && "select" in (navigator.contacts || {}));
    $("#offrir-msg").value = msgOffrir();
    majLiensOffrir();
  }
  async function chargerParrain() {
    try { const { data, error } = await sb.rpc("mon_parrainage"); if (!error && data) parrain = data; } catch (e) {}
    // Le code commun d'invitation (porte.js, engin 5) : « &hai=CODE » fait compter l'ouverture par le compte commun, ?ref reste intact
    try { if (!codeHai && window.HoldingAIPorte && HoldingAIPorte.codeInvitation) codeHai = (await HoldingAIPorte.codeInvitation()) || ""; } catch (e) {}
  }
  let codeHai = "";
  async function ouvrirOffrir(moment, specs) {
    offrirMoment = moment || ""; offrirSpec = specs || null; if (moment !== "bilan") offrirBilan = null;
    $("#offrir-title").textContent = moment === "bilan" ? "Partager mon bilan" : specs ? (specs.length > 1 ? "Partager la sélection" : "Partager ce spécial") : OFFRIR_60_JOURS ? "Offrez 60 jours gratuits à un proche" : "Faire connaître Le Commis";
    $("#offrir-intro").innerHTML = !OFFRIR_60_JOURS ? (specs ? "Vos proches voient le rabais, et découvrent Le Commis avec votre lien." : "Vos proches découvrent Le Commis avec votre lien.") : specs ? "Vos proches voient le rabais, et peuvent essayer Le Commis <b>60 jours gratuits</b> avec votre lien." : "Vos proches reçoivent <b>60 jours gratuits</b> pour essayer Le Commis avec votre lien.";
    fermerPanneaux("#offrir"); $("#offrir").hidden = false; renderOffrir();
    $("#offrir").scrollIntoView({ block: "start", behavior: "smooth" });
    await chargerParrain(); renderOffrir();
  }
  function notePartage(canal) {
    sb.from("partages").insert({ canal, moment: (offrirSpec ? "special:" : "") + (offrirMoment || "") || null }).then(() => {}, () => {});
    lsSet("offrir.etat." + state.userId, "partage:" + Date.now());
    renderOffrirCarte();
  }
  $("#close-offrir").addEventListener("click", () => { $("#offrir").hidden = true; });
  $("#offrir-prenom").addEventListener("input", () => { $("#offrir-msg").value = msgOffrir(); majLiensOffrir(); });
  $("#offrir-msg").addEventListener("input", majLiensOffrir);
  $("#offrir").addEventListener("click", async (e) => {
    const i = e.target.closest("[data-idee]");
    if (i) { offrirIdee = offrirIdee === i.dataset.idee ? "" : i.dataset.idee; renderOffrir(); return; }
    const b = e.target.closest("[data-canal]"); if (!b) return;
    const canal = b.dataset.canal, texte = $("#offrir-msg").value;
    if (canal === "partage") {
      e.preventDefault();
      try { await navigator.share({ title: "Le Commis", text: texte }); notePartage("partage"); } catch (err) {}
      return;
    }
    if (canal === "contacts") {
      e.preventDefault();
      try {
        const choisis = await navigator.contacts.select(["name", "tel"], { multiple: true });
        const tels = choisis.map((c) => (c.tel || [])[0]).filter(Boolean);
        if (!tels.length) return;
        if (choisis.length === 1 && !$("#offrir-prenom").value.trim() && (choisis[0].name || [])[0]) {
          $("#offrir-prenom").value = prenom(choisis[0].name[0]); $("#offrir-msg").value = msgOffrir(); majLiensOffrir();
        }
        notePartage("contacts");
        const href = `sms:${tels.map((t) => t.replace(/[^\d+]/g, "")).join(",")}?&body=${encodeURIComponent($("#offrir-msg").value)}`;
        // Si l’envoi par L’Établi est prêt, l’app envoie elle-même (porte.js); sinon, Messages s’ouvre
        if (window.HoldingAIPorte && HoldingAIPorte.relais && await HoldingAIPorte.relais(href)) return;
        location.href = href;
      } catch (err) {}
      return;
    }
    if (canal === "copie") {
      try { await navigator.clipboard.writeText(lienParrain()); status("Lien copié."); notePartage("copie"); }
      catch (err) { status("Copie impossible ici : sélectionnez le message à la main."); }
      return;
    }
    notePartage(canal); // texto, whatsapp, courriel : le lien s'ouvre normalement
  });
  // Partager un spécial : d'un geste sur téléphone, sinon le panneau avec texto, WhatsApp, courriel
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-spshare]"); if (!b) return;
    const vis = state.spec.filter((x) => !x.ignore);
    const specs = b.dataset.spshare === "tous" ? vis : [specAPartager(b.dataset.spshare)].filter(Boolean);
    if (!specs.length) return;
    if (!parrain) await chargerParrain();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      offrirSpec = specs; offrirMoment = "speciaux";
      const texte = (() => { const v = $("#offrir-prenom").value; $("#offrir-prenom").value = ""; const t = msgOffrir(); $("#offrir-prenom").value = v; return t; })();
      try { await navigator.share({ title: "Spéciaux de la semaine", text: texte }); notePartage("partage"); status("Partagé!"); }
      catch (err) { if (err && err.name !== "AbortError") ouvrirOffrir("speciaux", specs); }
      offrirSpec = null;
      return;
    }
    ouvrirOffrir("speciaux", specs);
  });
  document.addEventListener("click", (e) => { const o = e.target.closest("[data-offrir]"); if (o && !o.closest("#offrir")) ouvrirOffrir(o.dataset.offrir); });

  // Une carte « Offrir un mois » aux bons moments : après des économies, ou après quelques jours d'usage
  function offrirAMontrer() {
    if (!state.userId || $("#avis").innerHTML || $("#retour-carte").innerHTML) return null;
    const etat = lsGet("offrir.etat." + state.userId) || "";
    if (etat === "non") return null;
    const [k, t] = etat.split(":"), quand = Number(t || 0);
    if (k === "plus-tard" && Date.now() < quand + 10 * JOUR) return null;
    if (k === "partage" && Date.now() < quand + 30 * JOUR) return null;
    const mois = today().slice(0, 7);
    const eco = (state.eco || []).filter((x) => String(x.date_achat || "").startsWith(mois)).reduce((s, x) => s + (num(x.montant) || 0), 0);
    if (eco >= 5) return { eco };
    if (state.userCreated && Date.now() - new Date(state.userCreated).getTime() >= 5 * JOUR) return { eco: 0 };
    return null;
  }
  function renderOffrirCarte() {
    const box = $("#offrir-carte"); if (!box) return;
    // Retirée tant que tout est gratuit (Francois, 14 décembre 2026) : offrir « 60 jours gratuits » n'a pas de sens
    const m = OFFRIR_60_JOURS ? offrirAMontrer() : null;
    if (!m) { box.innerHTML = ""; return; }
    box.innerHTML = `<section class="offrir-carte">
      <div class="offrir-carte-txt"><b>${m.eco ? `Vous avez économisé ${money(m.eco)} ce mois-ci. Qui d'autre aimerait ça?` : "Le Commis vous simplifie l'épicerie? Qui d'autre aimerait ça?"}</b>
        <span class="hint">Offrez 60 jours gratuits à un proche.</span></div>
      <div class="row-actions"><button class="btn" type="button" data-offrir="${m.eco ? "economies" : "carte"}">🎁 Offrir 60 jours</button>
        <button class="link" type="button" data-offrir-carte="plus-tard">Plus tard</button><button class="link muted" type="button" data-offrir-carte="non">Passer</button></div>
    </section>`;
  }
  $("#offrir-carte").addEventListener("click", (e) => {
    const b = e.target.closest("[data-offrir-carte]"); if (!b) return;
    lsSet("offrir.etat." + state.userId, b.dataset.offrirCarte === "non" ? "non" : "plus-tard:" + Date.now());
    renderOffrirCarte();
  });


  // ---------- Boucle de retour : idées → équipe → réponse et nouveautés dans l'app
  const retour = { idees: [], nouveautes: [], sondageDernier: null, charge: false };
  let ideeType = "idee";
  const STATUT_IDEE = { recue: ["Reçue", ""], etudiee: ["À l'étude", "etude"], prevue: ["Prévue", "prevue"], faite: ["Faite ✓", "faite"], non: ["Pas pour l'instant", "non"] };
  const TYPE_IDEE = { idee: "💡", probleme: "🐞", aime: "❤️", autre: "💬" };
  function vuRetour() { try { return JSON.parse(lsGet("retour.vu." + state.userId) || "{}"); } catch (e) { return {}; } }
  function noterVu(maj) { lsSet("retour.vu." + state.userId, JSON.stringify({ ...vuRetour(), ...maj })); }
  const cleIdee = (i) => i.statut + "|" + (i.repondu || "");
  async function chargerRetour() {
    if (!state.userId) return;
    const [a, b, c] = await Promise.all([
      sb.from("idees").select("id, cree, type, texte, statut, reponse, repondu").order("cree", { ascending: false }).limit(50),
      sb.from("nouveautes").select("id, cree, titre, texte").order("cree", { ascending: false }).limit(10),
      sb.from("sondages").select("cree").order("cree", { ascending: false }).limit(1),
    ]);
    retour.idees = (a && a.data) || []; retour.nouveautes = (b && b.data) || [];
    retour.sondageDernier = c && c.data && c.data[0] ? c.data[0].cree : null; retour.charge = true;
    renderRetourCarte(); renderAvis(); renderOffrirCarte();
    if (!$("#idee").hidden) renderMiennes();
  }
  function renderMiennes() {
    const l = retour.idees;
    $("#idee-miennes").innerHTML = l.length ? `<h3 class="offrir-h">Envoi</h3><ul class="idee-liste">${l.map((i) => {
      const [mot, cls] = STATUT_IDEE[i.statut] || STATUT_IDEE.recue;
      return `<li><div class="idee-tete"><span>${TYPE_IDEE[i.type] || "💬"} ${esc(new Date(i.cree).toLocaleDateString("fr-CA", { day: "numeric", month: "short" }))}</span><span class="idee-statut ${cls}">${esc(mot)}</span></div>
        <p>${esc(i.texte)}</p>${i.reponse ? `<p class="idee-rep"><b>Réponse de l'équipe :</b> ${esc(i.reponse)}</p>` : ""}</li>`;
    }).join("")}</ul>` : "";
    // Ouvrir la liste vaut lecture des réponses
    const vu = vuRetour().idees || {}; l.forEach((i) => { vu[i.id] = cleIdee(i); }); noterVu({ idees: vu });
  }
  function ouvrirIdee(type) { fermerPanneaux(); window.Aide.ouvrir(type === "probleme" ? "question" : "idee"); }
  const PLACE = { idee: "Ce serait pratique si…", probleme: "Qu'est-ce qui accroche? Sur quel écran?", aime: "Ce que vous aimez le plus…", autre: "Votre message…" };
  // Ampoule = « Une idée? », point d'interrogation = « Questions et problèmes » (icônes communes de L'Établi)
  // Depuis le 7 décembre 2026 (règle commune) : la fenêtre commune aide.js. Il faut être connecté, le message va dans
  // « Votre compte » (table idees du compte commun) et la réponse y arrive. L'ancien panneau #idee n'est plus ouvert.
  window.Aide.regler({ app: "Le Commis", slug: "le-commis", source: cfg.beta ? "beta.lecommis.ai" : "app.lecommis.ai", marque: "#575E21", tu: false,
    portrait: "https://compte.letabli.ai/personnages/catherine.webp",
    exemples: { idee: "On rachète du lait alors qu’il en reste deux au chalet.", question: "Le spécial du Metro ne s’ajoute pas à ma liste." } });
  document.querySelectorAll("[data-ic]").forEach((b) => b.addEventListener("click", () => ouvrirIdee(b.dataset.ic === "idee" ? "idee" : "probleme")));
  $("#close-idee").addEventListener("click", () => { $("#idee").hidden = true; });
  $("#f-idee").addEventListener("click", (e) => {
    const b = e.target.closest("[data-itype]"); if (!b) return;
    ideeType = b.dataset.itype;
    document.querySelectorAll("[data-itype]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("#idee-texte").placeholder = PLACE[ideeType];
  });
  async function envoyerIdee({ type, texte, contact, source }) {
    const me = moiMembre() || {};
    // Envoyée depuis le bêta (beta.lecommis.ai) : notée « beta »
    return sb.from("idees").insert({ type, texte, contact_ok: !!contact, source: source || (cfg.beta ? "beta" : "app"), prenom: prenom(me.nom) || null,
      ecran: (ECRANS[view] || view || "").slice(0, 40), appareil: navigator.userAgent.slice(0, 200) });
  }
  $("#f-idee").addEventListener("submit", async (e) => {
    e.preventDefault();
    const texte = $("#idee-texte").value.trim(); if (texte.length < 2) return;
    $("#idee-envoyer").disabled = true;
    const { error } = await envoyerIdee({ type: ideeType, texte, contact: $("#idee-contact").checked });
    $("#idee-envoyer").disabled = false;
    if (error) { status("Le message n'a pas pu être envoyé. Vérifiez votre connexion et réessayez."); return; }
    $("#idee-texte").value = ""; $("#idee-contact").checked = false;
    status(ideeType === "aime" ? "Merci! Ça fait vraiment plaisir à l'équipe." : "Merci! C'est bien reçu. Vous verrez notre réponse ici.");
    chargerRetour();
  });

  // Une seule carte à la fois en haut de l'app : réponse reçue, nouveauté, puis sondage éclair
  let sondage = null; // { note } pendant la 2e étape
  function carteRetour() {
    if (!retour.charge || !state.userId) return null;
    const vu = vuRetour(), vuI = vu.idees || {};
    const rep = retour.idees.find((i) => (i.reponse || ["prevue", "faite", "non"].includes(i.statut)) && vuI[i.id] !== cleIdee(i));
    if (rep) return { k: "reponse", i: rep };
    const depuis = Math.max(new Date(state.userCreated || 0).getTime(), Number(vu.nv || 0));
    const nv = retour.nouveautes.find((n) => new Date(n.cree).getTime() > depuis);
    if (nv) return { k: "nouveaute", n: nv };
    if (sondage) return { k: "sondage" };
    const age = Date.now() - new Date(state.userCreated || Date.now()).getTime();
    const dernier = Math.max(new Date(retour.sondageDernier || 0).getTime(), Number(vu.sondage || 0));
    if (age >= 10 * JOUR && Date.now() - dernier >= 90 * JOUR && Date.now() - Number(vu.sondagePlusTard || 0) >= 14 * JOUR) return { k: "sondage" };
    return null;
  }
  function renderRetourCarte() {
    const box = $("#retour-carte"); if (!box) return;
    const c = carteRetour();
    if (!c) { box.innerHTML = ""; return; }
    if (c.k === "reponse") {
      const i = c.i, [mot] = STATUT_IDEE[i.statut] || STATUT_IDEE.recue;
      box.innerHTML = `<section class="retour-carte"><b>${i.statut === "faite" ? "🎉 Votre idée est en ligne!" : "💬 L'équipe vous a répondu"}</b>
        <p class="hint">Vous avez écrit : « ${esc(i.texte.length > 140 ? i.texte.slice(0, 140) + "…" : i.texte)} » · <b>${esc(mot)}</b></p>
        ${i.reponse ? `<p>${esc(i.reponse)}</p>` : ""}
        <div class="row-actions"><button class="btn" type="button" data-retour="vu-idee" data-id="${i.id}">Merci!</button><button class="link" type="button" data-retour="idee">Voir l'historique</button></div></section>`;
    } else if (c.k === "nouveaute") {
      const n = c.n;
      box.innerHTML = `<section class="retour-carte"><b>✨ Nouveau : ${esc(n.titre)}</b>${n.texte ? `<p>${esc(n.texte)}</p>` : ""}
        <div class="row-actions"><button class="btn" type="button" data-retour="vu-nv" data-t="${new Date(n.cree).getTime()}">Super</button><button class="link" type="button" data-retour="idee">Proposer une idée</button></div></section>`;
    } else if (!sondage) {
      box.innerHTML = `<section class="retour-carte"><b>Recommanderiez-vous Le Commis à un proche?</b>
        <p class="hint">0 = pas du tout, 10 = sans hésiter. Une seule question.</p>
        <div class="nps" role="group" aria-label="Note de 0 à 10">${Array.from({ length: 11 }, (_, n) => `<button type="button" class="nps-n" data-note="${n}">${n}</button>`).join("")}</div>
        <div class="row-actions"><button class="link muted" type="button" data-retour="sondage-plus-tard">Plus tard</button></div></section>`;
    } else {
      const n = sondage.note;
      const q = n >= 9 ? "Merci! Qu'est-ce que vous aimez le plus?" : n >= 7 ? "Merci! Qu'est-ce qui le rendrait parfait pour vous?" : "Merci de votre franchise. Qu'est-ce qui accroche le plus?";
      box.innerHTML = `<section class="retour-carte"><b>${esc(q)}</b>
        <textarea id="sondage-raison" rows="3" maxlength="2000" placeholder="Facultatif, mais ça nous aide beaucoup"></textarea>
        <div class="row-actions"><button class="btn" type="button" data-retour="sondage-envoyer">Envoyer</button><button class="link muted" type="button" data-retour="sondage-passer">Passer</button></div></section>`;
    }
  }
  async function finirSondage(raison) {
    const n = sondage.note; sondage = null;
    noterVu({ sondage: Date.now() });
    await sb.from("sondages").insert({ note: n, raison: raison || null }).then(() => {}, () => {});
    if (raison) envoyerIdee({ type: n >= 9 ? "aime" : n <= 6 ? "probleme" : "idee", texte: raison, source: "sondage" }).then(() => {}, () => {});
    renderRetourCarte();
    if (n >= 9) status("Merci! Ça nous fait vraiment plaisir.");
    else status("Merci! Votre réponse est bien reçue. L'équipe la lit.");
  }
  $("#retour-carte").addEventListener("click", async (e) => {
    const nb = e.target.closest("[data-note]");
    if (nb) { sondage = { note: Number(nb.dataset.note) }; renderRetourCarte(); setTimeout(() => focusIfDesktop($("#sondage-raison")), 50); return; }
    const b = e.target.closest("[data-retour]"); if (!b) return;
    const g = b.dataset.retour;
    if (g === "vu-idee") { const i = retour.idees.find((x) => x.id === b.dataset.id); const vu = vuRetour().idees || {}; if (i) vu[i.id] = cleIdee(i); noterVu({ idees: vu }); }
    else if (g === "vu-nv") noterVu({ nv: Number(b.dataset.t) });
    else if (g === "idee") { ouvrirIdee(); return; }
    else if (g === "sondage-plus-tard") noterVu({ sondagePlusTard: Date.now() });
    else if (g === "sondage-envoyer") return finirSondage(($("#sondage-raison").value || "").trim());
    else if (g === "sondage-passer") return finirSondage("");
    renderRetourCarte(); renderAvis(); renderOffrirCarte();
  });

  // ---------- le Commis : l'agent qui répond aux questions
  const ECRANS_BOUTON = { produits: "Achats", speciaux: "Spécial", recettes: "Recette", membres: "Membre" }; // libellés affichés au singulier (U13); ECRANS reste la valeur notée
  const ECRANS = { accueil: "Accueil", produits: "Achats", maison: "Inventaire", liste: "Liste", speciaux: "Spéciaux", recettes: "Recettes", membres: "Membres", rappel: "Rappel du soir", bilan: "Bilan du soir", facture: "Lire une facture", ecran: "Écran d'accueil", guide: "Guide complet", idee: "Une idée?" };
  const commis = { msgs: [], busy: false };
  function allerA(k) {
    $("#commis").hidden = true;
    if (["produits", "maison", "liste", "speciaux", "recettes"].includes(k)) { showView(k); window.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (k === "membres") showMembres(true);
    else if (k === "rappel") showRappel(true);
    else if (k === "bilan") ouvrirBilan();
    else if (k === "idee") ouvrirIdee();
    else if (k === "facture") { showView("produits"); $("#in-facture").click(); }
    else if (k === "ecran") ouvrirEcranAccueil();
    else if (k === "guide") showHelp(true);
  }
  function msgHtml(m) {
    let t = String(m.content || ""), go = null;
    t = t.replace(/\[\[ecran:([a-z]+)\]\]/g, (x, k) => { if (ECRANS[k]) go = k; return ""; }).trim();
    const html = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
    return `<div class="cad-msg ${m.role === "assistant" ? "bot" : "me"}">${html}${go && m.role === "assistant" ? `<button class="btn small cad-go" type="button" data-cadgo="${go}">Aller à : ${ECRANS_BOUTON[go] || ECRANS[go]}</button>` : ""}</div>`;
  }
  function renderCommis() {
    const av = $("#commis-av"); if (av && window.CommisGuide && !av.dataset.ok) { av.innerHTML = CommisGuide.avatar(); av.dataset.ok = "1"; }
    const bv = $("#voix-commis"); if (bv && window.CommisGuide && CommisGuide.peutParler) { bv.hidden = false; CommisGuide.majBoutonVoix(bv); }
    const nom = prenom((moiMembre() || {}).nom);
    if (!commis.msgs.length) commis.msgs.push({ role: "assistant", content: `Bonjour${nom ? " " + nom : ""} ! Moi, c'est Catherine, votre commis. Posez-moi vos questions sur l'app : ajouter un produit, ranger la maison, la liste, les spéciaux…` });
    $("#commis-log").innerHTML = commis.msgs.map(msgHtml).join("") + (commis.busy ? '<div class="cad-msg bot busy">…</div>' : "");
    const sugg = ["Comment ajouter un produit avec la photo ?", "Comment ranger ce que j'ai acheté ?", "Comment marche le bilan du soir ?", "Comment inviter quelqu'un ?"];
    $("#commis-sugg").innerHTML = commis.msgs.length < 2 ? sugg.map((q) => `<button class="fchip" type="button" data-cadq="${esc(q)}">${esc(q)}</button>`).join("") : "";
    $("#in-commis").disabled = commis.busy; $("#btn-commis").disabled = commis.busy;
    const log = $("#commis-log"); log.scrollTop = log.scrollHeight;
  }
  function ouvrirCommis() {
    fermerPanneaux("#commis"); $("#commis").hidden = false; renderCommis();
    $("#commis").scrollIntoView({ block: "start", behavior: "smooth" });
    setTimeout(() => focusIfDesktop($("#in-commis")), 80);
  }
  async function demanderCommis(q) {
    commis.msgs.push({ role: "user", content: q }); commis.busy = true; renderCommis();
    const me = moiMembre() || {};
    const contexte = { prenom: prenom(me.nom), nouveau: !lsGet("demarrer.masque." + state.userId) && etapesDemarrer().filter((x) => x.done).length < 3,
      produits: state.prod.length, maison: state.prod.filter((p) => Number(p.stock || 0) > 0).length, liste: state.liste.filter((i) => !i.fait).length,
      surveilles: state.prod.filter((p) => p.surveiller).length, rappel: rappelActif, forfait: etatForfait().type, proprio: estProprio(), installee: installee(), onglet: ECRANS[view] || view };
    try {
      const { data, error } = await sb.functions.invoke("commis", { body: { messages: commis.msgs.slice(1), contexte } });
      commis.msgs.push({ role: "assistant", content: !error && data && data.text ? data.text : "Je n'ai pas pu répondre pour l'instant. Réessayez dans un moment, ou consultez le guide complet. [[ecran:guide]]" });
      const posee = [...commis.msgs].reverse().find((m) => m.role === "user");
      if (!error && data && data.text && posee) sb.from("console_questions").insert({ app: "commis", question: String(posee.content).slice(0, 2000), reponse: String(data.text).slice(0, 4000), contexte: String(contexte.onglet || "").slice(0, 200) }).then(() => {}, () => {});
    } catch (e) { commis.msgs.push({ role: "assistant", content: "Pas de réseau pour l'instant. Réessayez dans un moment." }); }
    commis.busy = false; renderCommis();
    const dern = commis.msgs[commis.msgs.length - 1];
    if (window.CommisGuide && dern && dern.role === "assistant" && !$("#commis").hidden) CommisGuide.parler(dern.content, $("#commis-av"));
    if (!desktop) $("#in-commis").blur();
  }
  $("#open-commis").addEventListener("click", () => ($("#commis").hidden ? ouvrirCommis() : ($("#commis").hidden = true)));
  $("#close-commis").addEventListener("click", () => { $("#commis").hidden = true; if (window.CommisGuide) CommisGuide.taireVoix(); });
  $("#voix-commis").addEventListener("click", () => {
    const on = !CommisGuide.voixActive(); CommisGuide.activerVoix(on);
    const dern = [...commis.msgs].reverse().find((m) => m.role === "assistant");
    if (on && dern) CommisGuide.parler(dern.content, $("#commis-av"));
  });
  $("#f-commis").addEventListener("submit", (e) => { e.preventDefault(); const q = $("#in-commis").value.trim(); if (!q || commis.busy) return; $("#in-commis").value = ""; demanderCommis(q); });
  $("#commis").addEventListener("click", (e) => {
    const g = e.target.closest("[data-cadgo]"); if (g) return allerA(g.dataset.cadgo);
    const q = e.target.closest("[data-cadq]"); if (q && !commis.busy) demanderCommis(q.dataset.cadq);
  });

  // ---------- suggestions (seulement pendant la saisie)
  const desktop = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
  const focusIfDesktop = (el) => { if (desktop) el.focus(); };
  function setupSuggest(inputSel, boxSel) {
    const input = $(inputSel), box = $(boxSel);
    let shown = [], active = -1;
    const hide = () => { box.hidden = true; box.innerHTML = ""; shown = []; active = -1; };
    const pick = (p) => { input.value = p.nom; hide(); input.dispatchEvent(new Event("input")); hide(); };
    function update() {
      const q = norm(input.value);
      if (q.length < 2 || document.activeElement !== input) return hide();
      const words = q.split(" ");
      shown = state.prod
        .filter((p) => { const n = norm([p.nom, p.marque].join(" ")); return words.every((w) => n.includes(w)) && norm(p.nom) !== q; })
        .sort((a, b) => (norm(b.nom).startsWith(q) - norm(a.nom).startsWith(q)) || norm(a.nom).localeCompare(norm(b.nom)))
        .slice(0, 5);
      if (!shown.length) return hide();
      active = -1;
      box.innerHTML = shown.map((p, i) => `<li role="option" id="${boxSel.slice(1)}-${i}" data-i="${i}">${thumb(p.photo, "")}<span>${esc(p.nom)}${p.format ? ` <span class="meta">${esc(p.format)}</span>` : ""}</span></li>`).join("");
      box.hidden = false;
    }
    input.addEventListener("input", update);
    input.addEventListener("blur", () => setTimeout(hide, 150));
    input.addEventListener("keydown", (e) => {
      if (box.hidden) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
        box.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
      } else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(shown[active]); }
      else if (e.key === "Escape") hide();
    });
    box.addEventListener("pointerdown", (e) => {
      const li = e.target.closest("li[data-i]"); if (!li) return;
      e.preventDefault(); pick(shown[+li.dataset.i]);
    });
    input.form && input.form.addEventListener("submit", hide);
  }
  setupSuggest("#in-liste", "#sug-liste");
  $("#in-msearch").addEventListener("input", renderMaison);
  $("#f-espace").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-espace").value.trim(); if (!nom) return;
    if (state.espaces.some((x) => norm(x.nom) === norm(nom))) { status(`Le rangement « ${nom} » existe déjà.`); return; }
    $("#in-espace").value = "";
    const ordre = Math.max(0, ...state.espaces.map((x) => x.ordre || 0)) + 1;
    if (await run(sb.from("espaces").insert({ nom, ordre, lieu_id: idLieu() }), `Rangement « ${nom} » créé à « ${nomLieu()} ».`)) scheduleReload("espaces");
  });

  // ---------- ajout par photo
  let photoPending = null; // {path, ident, busy}
  function showPending(p) {
    photoPending = p;
    $("#pending").hidden = !p;
    if (!p) return;
    $("#pending-img").src = p.preview || "";
    const id = p.ident;
    $("#pending-title").textContent = p.busy ? "Identification du produit…" : (id && id.nom) ? id.nom : "Produit non reconnu";
    $("#pending-meta").textContent = p.busy ? "La photo sera jointe à l'article."
      : p.erreur ? p.erreur
      : (id && id.nom) ? [id.marque, id.format, id.categorie].filter(Boolean).join(" · ") + (id.confiance === "basse" ? " · à vérifier" : "")
      : "Écrivez le nom de l'article; la photo y sera jointe.";
    updatePendingAdd();
  }
  function updatePendingAdd() {
    const btn = $("#pending-add");
    if (!photoPending) return;
    const nom = $("#in-liste").value.trim();
    btn.disabled = photoPending.busy || !nom;
    btn.textContent = photoPending.busy ? "Identification…" : nom ? `Ajouter « ${nom} »` : "Écrivez le nom ci-dessus";
  }
  $("#in-liste").addEventListener("input", updatePendingAdd);
  $("#pending-add").addEventListener("click", () => $("#f-liste").requestSubmit());
  $("#in-photo").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file) return;
    const preview = URL.createObjectURL(file);
    showPending({ preview, busy: true });
    const mine = photoPending;
    try {
      const { blob, b64 } = await shrink(file);
      const [path, ident] = await Promise.all([
        uploadPhoto(blob),
        sb.functions.invoke("identifier-produit", { body: { image: b64, media_type: "image/jpeg" } })
          .then(({ data, error }) => (error ? { erreur: true } : data)).catch(() => ({ erreur: true })),
      ]);
      if (photoPending !== mine) return; // annulé entre-temps
      const ok = ident && !ident.erreur && ident.nom;
      if (ok && !$("#in-liste").value.trim()) $("#in-liste").value = ident.nom;
      showPending({ preview, path, ident: ok ? ident : null, busy: false,
        erreur: ident && ident.erreur ? "L'identification n'a pas fonctionné. Écrivez le nom; la photo y sera jointe." : "" });
      if (ok) focusIfDesktop($("#pending-add")); else focusIfDesktop($("#in-liste"));
    } catch (err) {
      console.error(err);
      if (photoPending === mine) showPending(null);
      status("La photo n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.");
    }
  });
  $("#pending-cancel").addEventListener("click", () => {
    if (photoPending && photoPending.path) sb.storage.from("photos").remove([photoPending.path]);
    if (photoPending && photoPending.ident && $("#in-liste").value.trim() === photoPending.ident.nom) $("#in-liste").value = "";
    showPending(null);
  });

  // Photo d'un produit du catalogue
  let prodPhotoTarget = null;
  $("#in-prod-photo").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file || !prodPhotoTarget) return;
    const id = prodPhotoTarget; prodPhotoTarget = null;
    status("Envoi de la photo…");
    try {
      const { blob } = await shrink(file);
      const path = await uploadPhoto(blob);
      if (await run(sb.from("produits").update({ photo: path }).eq("id", id), "Photo ajoutée.")) scheduleReload("produits");
    } catch (err) { console.error(err); status("La photo n'a pas pu être envoyée. Vérifiez votre connexion et réessayez."); }
  });

  // Agrandir une photo
  function zoom(path) {
    const u = urls.get(path); if (!u) return;
    $("#lightbox-img").src = u; $("#lightbox").hidden = false; $("#lightbox-close").focus();
  }
  $("#lightbox").addEventListener("click", () => { $("#lightbox").hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("#lightbox").hidden = true; });
  // Optimistic local update, then sync
  function local(table, fn) { fn(); render(); }

  // ---------- events
  $("#f-liste").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-liste").value.trim(); if (!nom) return;
    if (photoPending && photoPending.busy) { status("Un instant, la photo est en cours d'envoi."); return; }
    const qte = $("#in-qte").value.trim();
    const ph = photoPending && photoPending.path ? photoPending.path : null;
    const id = (photoPending && photoPending.ident) || {};
    const sameAsIdent = id.nom && norm(id.nom) === norm(nom);
    $("#in-liste").value = ""; $("#in-qte").value = ""; focusIfDesktop($("#in-liste"));
    showPending(null);
    if (await run(sb.from("epicerie").insert(ph ? { nom, qte, photo: ph, liste_id: idListeActive() } : { nom, qte, liste_id: idListeActive() }))) {
      scheduleReload("epicerie");
      ensureProduct(nom, ph ? { photo: ph, ...(sameAsIdent ? { marque: id.marque, format: id.format, categorie: id.categorie } : {}) } : null);
    }
  });
  $("#f-store").addEventListener("submit", async (e) => {
    e.preventDefault(); const m = $("#in-store").value.trim(); if (!m) return;
    const cur = stores(); $("#in-store").value = "";
    if (cur.some((x) => norm(x) === norm(m))) return;
    await majMagasins([...cur, m]);
  });
  // Catalogue : ajout avec la caméra
  let catPhoto = null; // {preview, path, ident, busy}
  function showCatPhoto(p) {
    catPhoto = p; $("#ppending").hidden = !p; if (!p) return;
    $("#ppending-img").src = p.preview || "";
    const id = p.ident;
    $("#ppending-title").textContent = p.busy ? "Identification du produit…" : (id && id.nom) ? id.nom : "Produit non reconnu";
    $("#ppending-meta").textContent = p.busy ? "La photo sera jointe au produit."
      : p.erreur ? p.erreur
      : (id && id.nom) ? [id.marque, id.format, id.categorie].filter(Boolean).join(" · ") + (id.confiance === "basse" ? " · à vérifier" : "")
      : "Écrivez le nom du produit; la photo y sera jointe.";
    majCatBtn();
  }
  function majCatBtn() {
    majAjoutRapide();
    if (!catPhoto) return;
    const nom = $("#in-pnom").value.trim(), b = $("#ppending-add");
    b.disabled = catPhoto.busy || !nom;
    b.textContent = catPhoto.busy ? "Identification…" : nom ? `Ajouter « ${nom} » aux produits` : "Écrivez le nom ci-dessus";
  }
  $("#in-pnom").addEventListener("input", (e) => { search = separerFormat(e.target.value).nom || e.target.value; renderProducts(); majCatBtn(); });
  $("#ppending-add").addEventListener("click", () => ajouterProduit(false));
  $("#ppending-cancel").addEventListener("click", () => {
    if (catPhoto && catPhoto.path) sb.storage.from("photos").remove([catPhoto.path]);
    if (catPhoto && catPhoto.ident && separerFormat($("#in-pnom").value).nom === catPhoto.ident.nom) { $("#in-pnom").value = ""; search = ""; }
    showCatPhoto(null);
  });
  $("#in-pphoto").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0]; e.target.value = "";
    if (!file) return;
    const preview = URL.createObjectURL(file);
    showCatPhoto({ preview, busy: true }); const mine = catPhoto;
    try {
      const { blob, b64 } = await shrink(file);
      const [path, ident] = await Promise.all([
        uploadPhoto(blob),
        sb.functions.invoke("identifier-produit", { body: { image: b64, media_type: "image/jpeg" } })
          .then(({ data, error }) => (error ? { erreur: true } : data)).catch(() => ({ erreur: true })),
      ]);
      if (catPhoto !== mine) return;
      const ok = ident && !ident.erreur && ident.nom;
      if (ok) {
        if (!$("#in-pnom").value.trim()) $("#in-pnom").value = ident.nom + (ident.format ? " " + ident.format : "");
      }
      showCatPhoto({ preview, path, ident: ok ? ident : null, busy: false,
        erreur: ident && ident.erreur ? "L'identification n'a pas fonctionné. Écrivez le nom; la photo y sera jointe." : "" });
      if (ok) focusIfDesktop($("#ppending-add")); else focusIfDesktop($("#in-pnom"));
    } catch (err) {
      console.error(err);
      if (catPhoto === mine) showCatPhoto(null);
      status("La photo n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.");
    }
  });

  function viderAjout() { $("#in-pnom").value = ""; search = ""; showCatPhoto(null); renderProducts(); majAjoutRapide(); }
  // Sous le champ : « ＋ Ajouter » quand le produit n'existe pas encore ici
  function majAjoutRapide() {
    const box = $("#ajout-rapide"); if (!box) return;
    const brut = $("#in-pnom").value.trim(), { nom, format } = separerFormat(brut);
    const ici = nom && prodLieu().find((p) => norm(p.nom) === norm(nom));
    $("#pnom-aide").hidden = !!brut;
    if (!nom || ici) { box.hidden = true; box.innerHTML = ""; return; }
    const id = catPhoto && catPhoto.ident && norm(catPhoto.ident.nom) === norm(nom) ? catPhoto.ident : null;
    const cat = id && CATS.includes(id.categorie) ? id.categorie : devinerCategorie(nom);
    box.hidden = false;
    box.innerHTML = `<button class="btn" type="button" data-ajoutrapide="">＋ Ajouter « ${esc(nom)} »</button>
      <button class="btn ghost" type="button" data-ajoutrapide="liste">＋ 🛒</button>
      <p class="hint">${format || (id && id.format) ? `Format : <b>${esc(format || id.format)}</b> · ` : ""}Catégorie : <b>${esc(cat)}</b></p>`;
  }
  async function ajouterProduit(versListe) {
    const brut = $("#in-pnom").value.trim(); if (!brut) return;
    if (catPhoto && catPhoto.busy) { status("Un instant, la photo est en cours d'envoi."); return; }
    const { nom, format } = separerFormat(brut); if (!nom) return;
    const ph = catPhoto && catPhoto.path, id = (catPhoto && catPhoto.ident) || {};
    const memeId = id.nom && norm(id.nom) === norm(nom);
    const existant = state.prod.find((p) => norm(p.nom) === norm(nom));
    const versLaListe = async (p) => {
      if (!versListe || !p || dansListeLieu(p)) return "";
      const l = listeDe(p);
      if (await run(sb.from("epicerie").insert({ nom: p.nom, liste_id: l }))) { scheduleReload("epicerie"); return ` et à « ${nomListe(l)} »`; }
      return "";
    };
    if (existant) {
      const ailleurs = !dansLieu(existant);
      if (ailleurs) await ajouterAuLieu(existant);
      if (ph && !existant.photo) await run(sb.from("produits").update({ photo: ph }).eq("id", existant.id));
      const l = await versLaListe(existant);
      status(ailleurs ? `« ${existant.nom} » ajouté aux produits de « ${nomLieu()} »${l}.` : l ? `« ${existant.nom} » ajouté${l.replace(" et", "")}.` : `« ${existant.nom} » est déjà dans vos produits.`);
      viderAjout(); scheduleReload("produits"); render(); return;
    }
    const row = { nom, format: format || (memeId && id.format) || "", categorie: memeId && CATS.includes(id.categorie) ? id.categorie : devinerCategorie(nom), lieux: [idLieu()].filter(Boolean) };
    if (ph) { row.photo = ph; if (id.marque && memeId) row.marque = id.marque; }
    viderAjout(); focusIfDesktop($("#in-pnom"));
    const { data, error } = await sb.from("produits").insert(row).select("*").single();
    if (error) { console.error(error); status("Le produit n'a pas pu être ajouté. Vérifiez votre connexion et réessayez."); return; }
    if (data) { state.prod.push(data); render(); }
    const l = await versLaListe(data || row);
    status(`« ${nom} » ajouté à vos produits${l} · ${row.categorie}. Touchez-le pour changer la catégorie ou le format.`);
    scheduleReload("produits");
  }
  $("#f-prod").addEventListener("submit", (e) => { e.preventDefault(); ajouterProduit(false); });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-ajoutrapide]"); if (b) ajouterProduit(b.dataset.ajoutrapide === "liste"); });

  document.addEventListener("change", async (e) => {
    const c = e.target.closest("#app .check");
    if (c) {
      const it = state.liste.find((i) => i.id === c.dataset.id);
      if (it) local("epicerie", () => (it.fait = c.checked));
      await run(sb.from("epicerie").update({ fait: c.checked }).eq("id", c.dataset.id));
      // Acheté : on range dans la réserve de la maison (si le produit a un rangement). L'achat est noté de toute façon :
      // l'inventaire est préférable, jamais essentiel, et Catherine apprend par les achats (règle de Francois, déc. 2026)
      const p = it && state.prod.find((x) => norm(x.nom) === norm(it.nom));
      if (p) { const q = num(it.qte), n = (c.checked ? 1 : -1) * (q && q > 0 ? q : 1); if (p.espace_id) await ajusterStock(p.id, n); noterMouvement(p.id, "achat", n, "liste"); }
      return;
    }
    const df = e.target.closest("[data-dfield]");
    if (df) {
      const v = df.value || null; const p = state.prod.find((x) => x.id === df.dataset.id); if (p) p.peremption = v;
      if (await majInv(df.dataset.id, { peremption: v }) && v) status("Date de péremption enregistrée.");
      render(); return;
    }
    const pn = e.target.closest("[data-pan]");
    if (pn) {
      const f = pn.dataset.pan, raw = pn.value.trim();
      const v = f === "quantite" ? (num(raw) || 1) : (raw || null);
      if (f === "nom" && !v) return;
      const r = state.panier.find((x) => x.id === pn.dataset.id); if (r) r[f] = v;
      await run(sb.from("panier").update({ [f]: v }).eq("id", pn.dataset.id));
      return;
    }
    const nf = e.target.closest("[data-nfield]");
    if (nf) {
      const raw = nf.value.trim(), v = num(raw);
      if (raw !== "" && v == null) { status("Inscris un nombre, par exemple 2."); return; }
      if (nf.dataset.nfield === "minimum") { const p = state.prod.find((x) => x.id === nf.dataset.id); if (p) p.minimum = raw === "" ? null : v; await majInv(nf.dataset.id, { minimum: raw === "" ? null : v }); render(); return; }
      await run(sb.from("produits").update({ [nf.dataset.nfield]: raw === "" ? null : v }).eq("id", nf.dataset.id));
      scheduleReload("produits"); return;
    }
    const en = e.target.closest("[data-espnom]");
    if (en) {
      const v = en.value.trim(); if (!v) return;
      await run(sb.from("espaces").update({ nom: v }).eq("id", en.dataset.espnom));
      scheduleReload("espaces"); return;
    }
    const pf = e.target.closest("[data-pfield]");
    if (pf) {
      let v = pf.value.trim(); if (pf.dataset.pfield === "nom" && !v) return;
      if (pf.dataset.pfield === "espace_id" || pf.dataset.pfield === "liste_id") v = v || null;
      if (pf.dataset.pfield === "espace_id") { const p = state.prod.find((x) => x.id === pf.dataset.id); if (p) p.espace_id = v; await majInv(pf.dataset.id, { espace_id: v }); render(); return; }
      await run(sb.from("produits").update({ [pf.dataset.pfield]: v }).eq("id", pf.dataset.id));
      scheduleReload("produits"); return;
    }
    const pi = e.target.closest("[data-price]");
    if (pi) {
      const v = num(pi.value);
      if (pi.value.trim() !== "" && v == null) { status("Inscris un prix en chiffres, par exemple 4,99."); return; }
      await run(sb.rpc("maj_prix", { p_id: pi.dataset.id, p_magasin: pi.dataset.price, p_entree: avecAncienPrix(state.prod.find((x) => x.id === pi.dataset.id), pi.dataset.price, { reg: v, maj: today(), par: "manuel" }) }));
      scheduleReload("produits");
    }
  });

  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#app")) return;
    const z = e.target.closest("[data-zoom]");
    if (z) { e.preventDefault(); zoom(z.dataset.zoom); return; }
    const dop = e.target.closest("[data-dateopen]");
    if (dop) { dateOpen = dateOpen === dop.dataset.dateopen ? null : dop.dataset.dateopen; moveOpen = null; delOpen = null; renderMaison(); return; }
    const dcl = e.target.closest("[data-dateclear]");
    if (dcl) { const p = state.prod.find((x) => x.id === dcl.dataset.dateclear); if (p) p.peremption = null; dateOpen = null; render();
      await majInv(dcl.dataset.dateclear, { peremption: null }); return; }
    const ap = e.target.closest("[data-approuver]");
    if (ap) { ap.disabled = true; const r = lirePanierRow(ap.dataset.approuver);
      if (await approuver(r)) { status(`« ${r.nom} » rangé${r.espace_id ? " dans " + ((state.espaces.find((x) => x.id === r.espace_id) || {}).nom || "son rangement") : ""}.`); render(); scheduleReload("produits"); scheduleReload("epicerie"); }
      else ap.disabled = false;
      return; }
    const ign = e.target.closest("[data-ignorer]");
    if (ign) { const id = ign.dataset.ignorer; state.panier = state.panier.filter((x) => x.id !== id); render(); await run(sb.from("panier").delete().eq("id", id)); return; }
    if (e.target.closest("#panier-tout")) {
      const ids = state.panier.map((r) => r.id); let n = 0;
      status("Rangement en cours…");
      for (const id of ids) { if (await approuver(lirePanierRow(id))) n++; }
      status(`${n} article${n > 1 ? "s" : ""} rangé${n > 1 ? "s" : ""}.`); render(); scheduleReload("produits"); scheduleReload("epicerie"); return;
    }
    if (e.target.closest("#panier-vider")) {
      const ids = state.panier.map((r) => r.id); state.panier = []; render();
      if (ids.length) await run(sb.from("panier").delete().in("id", ids)); return;
    }
    const mo = e.target.closest("[data-move]");
    if (mo) { moveOpen = moveOpen === mo.dataset.move ? null : mo.dataset.move; delOpen = null; renderMaison(); return; }
    const ef = e.target.closest("[data-effacer]");
    if (ef) { delOpen = delOpen === ef.dataset.effacer ? null : ef.dataset.effacer; moveOpen = null; renderMaison(); return; }
    if (e.target.closest("[data-effacer-annuler]")) { delOpen = null; renderMaison(); return; }
    const rm = e.target.closest("[data-retirer-maison]");
    if (rm) {
      const p = state.prod.find((x) => x.id === rm.dataset.retirerMaison); delOpen = null; if (!p) return;
      const deja = dansListeLieu(p);
      p.stock = 0; p.peremption = null; remettreId = deja ? null : p.id; render();
      if (await majInv(p.id, { stock: 0, peremption: null })) status(deja ? `« ${p.nom} » est terminé; il est déjà dans « ${nomListe(deja.liste_id)} ».` : `« ${p.nom} » est terminé.`);
      return;
    }
    const ro = e.target.closest("[data-remettre-oui]");
    if (ro) {
      const p = state.prod.find((x) => x.id === ro.dataset.remettreOui); remettreId = null; render(); if (!p) return;
      if (dansListeLieu(p)) { status(`« ${p.nom} » est déjà dans la liste.`); return; }
      const l = listeDe(p);
      if (await run(sb.from("epicerie").insert({ nom: p.nom, liste_id: l, ...(p.photo ? { photo: p.photo } : {}) }), `🛒 « ${p.nom} » remis dans « ${nomListe(l)} ».`)) scheduleReload("epicerie");
      return;
    }
    if (e.target.closest("[data-remettre-non]")) { remettreId = null; render(); status("D'accord. Il reste dans l'onglet Achats."); return; }
    const eo = e.target.closest("[data-effacer-ok]");
    if (eo) {
      const p = state.prod.find((x) => x.id === eo.dataset.effacerOk); delOpen = null; if (!p) return;
      state.prod = state.prod.filter((x) => x.id !== p.id); render();
      if (await run(sb.from("produits").delete().eq("id", p.id), `« ${p.nom} » supprimé.`)) {
        scheduleReload("produits");
      }
      return;
    }
    const mt = e.target.closest("[data-moveto]");
    if (mt) {
      const p = state.prod.find((x) => x.id === mt.dataset.id); if (!p) return;
      const dest = mt.dataset.moveto || null;
      const nomDest = dest ? (state.espaces.find((x) => x.id === dest) || {}).nom : "Sans rangement";
      p.espace_id = dest; moveOpen = null; render();
      if (await majInv(p.id, { espace_id: dest })) status(`« ${p.nom} » déplacé vers ${nomDest}.`);
      return;
    }
    const sbt = e.target.closest("[data-stock]");
    if (sbt) { const n = Number(sbt.dataset.stock); await ajusterStock(sbt.dataset.id, n); if (n > 0) noterMouvement(sbt.dataset.id, "achat", n, "plus"); else { const p = state.prod.find((x) => x.id === sbt.dataset.id); if (p) noterMouvement(p.id, "correction", Number(p.stock || 0), "moins"); } return; }
    const mv = e.target.closest("[data-espmove]");
    if (mv) {
      const esp = espacesTries(); const i = esp.findIndex((x) => x.id === mv.dataset.id); const j = i + Number(mv.dataset.espmove);
      if (i < 0 || j < 0 || j >= esp.length) return;
      [esp[i], esp[j]] = [esp[j], esp[i]];
      esp.forEach((x, k) => (x.ordre = k + 1)); render();
      for (const [k, x] of esp.entries()) await run(sb.from("espaces").update({ ordre: k + 1 }).eq("id", x.id));
      return;
    }
    if (e.target.closest("#add-bas")) {
      const rows = state.prod.filter((p) => estBas(p) && !dansListe(p.nom, listeDe(p))).map((p) => ({ nom: p.nom, liste_id: listeDe(p), ...(p.photo ? { photo: p.photo } : {}) }));
      if (rows.length && await run(sb.from("epicerie").insert(rows), `${rows.length} article${rows.length > 1 ? "s" : ""} ajouté${rows.length > 1 ? "s" : ""} à la liste.`)) scheduleReload("epicerie");
      return;
    }
    const pp = e.target.closest("[data-prodphoto]");
    if (pp) { prodPhotoTarget = pp.dataset.prodphoto; $("#in-prod-photo").click(); return; }
    if (e.target.closest("[data-stop] input, [data-stop] select")) return;
    const d = e.target.closest("[data-del]");
    if (d) {
      const t = d.dataset.del, key = TABLES[t];
      local(t, () => (state[key] = state[key].filter((x) => x.id !== d.dataset.id)));
      if (t === "produits") openProd = null;
      await run(sb.from(t).delete().eq("id", d.dataset.id)); return;
    }
    const st = e.target.closest("[data-store]");
    if (st) {
      const cur = [...stores()]; cur.splice(+st.dataset.store, 1);
      await majMagasins(cur); return;
    }
    // Une offre hors de ses produits : on l'ajoute à la liste par son nom, sans créer de produit
    const oa = e.target.closest("[data-offre-ajout]");
    if (oa) {
      const o = state.offres.find((x) => x.id === oa.dataset.offreAjout), l = idListeActive(); if (!o || !l) return;
      oa.disabled = true;
      if (await run(sb.from("epicerie").insert({ nom: o.produit, liste_id: l }), `« ${o.produit} » ajouté à « ${nomListe(l)} ».`)) scheduleReload("epicerie"); else oa.disabled = false;
      return;
    }
    const om = e.target.closest("[data-offre-masquer]");
    if (om) {
      const o = state.offres.find((x) => x.id === om.dataset.offreMasquer); if (!o) return;
      if (await run(sb.from("offres_masquees").upsert({ produit: norm(o.produit) }, { onConflict: "foyer_id,produit", ignoreDuplicates: true }), `Je ne vous montrerai plus « ${o.produit} ».`)) { state.offresMasquees.add(norm(o.produit)); render(); }
      return;
    }
    const a = e.target.closest("[data-addfrom]");
    if (a) { const s = state.spec.find((x) => x.id === a.dataset.addfrom); if (s) { const p = state.prod.find((x) => norm(x.nom) === norm(s.item)); const l = listeDe(p); if (await run(sb.from("epicerie").insert({ nom: s.item, liste_id: l }), `« ${s.item} » ajouté à « ${nomListe(l)} ».`)) scheduleReload("epicerie"); } return; }
    const ig = e.target.closest("[data-ignore]");
    if (ig) { local("speciaux", () => (state.spec = state.spec.filter((x) => x.id !== ig.dataset.ignore))); await run(sb.from("speciaux").update({ ignore: true }).eq("id", ig.dataset.ignore)); return; }
    // Spéciaux : « ✓ Dans la liste » retire l'article, comme le bouton ✓ de l'onglet Achats
    const hl = e.target.closest("[data-horsliste]");
    if (hl) {
      const art = state.liste.find((i) => String(i.id) === hl.dataset.horsliste); if (!art) return;
      local("epicerie", () => (state.liste = state.liste.filter((i) => i.id !== art.id)));
      const req = String(art.id).startsWith("tmp-") ? sb.from("epicerie").delete().eq("liste_id", art.liste_id).eq("nom", art.nom).eq("fait", false) : sb.from("epicerie").delete().eq("id", art.id);
      if (await run(req, `« ${art.nom} » retiré de « ${nomListe(art.liste_id)} ».`)) scheduleReload("epicerie");
      return;
    }
    const tl = e.target.closest("[data-tolist]");
    if (tl) {
      e.stopPropagation();
      const p = state.prod.find((x) => x.id === tl.dataset.tolist); if (!p) return;
      const deja = dansListeLieu(p);
      // Sur la ligne d'un produit, le bouton 🛒 / ✓ ajoute ou retire ; dans la fiche, il ajoute seulement
      if (deja && tl.classList.contains("cart")) {
        local("epicerie", () => (state.liste = state.liste.filter((i) => i.id !== deja.id)));
        // Juste ajouté, l'article n'a peut-être pas encore son vrai numéro : on retire par liste et par nom
        const req = String(deja.id).startsWith("tmp-") ? sb.from("epicerie").delete().eq("liste_id", deja.liste_id).eq("nom", deja.nom).eq("fait", false) : sb.from("epicerie").delete().eq("id", deja.id);
        if (await run(req, `« ${p.nom} » retiré de « ${nomListe(deja.liste_id)} ».`)) scheduleReload("epicerie"); return;
      }
      if (deja) { status(`« ${p.nom} » est déjà dans « ${nomListe(deja.liste_id)} ».`); return; }
      const l = tl.classList.contains("cart") ? idListeActive() : listeDe(p);
      const tmp = { id: "tmp-" + Date.now(), nom: p.nom, liste_id: l, fait: false, qte: null };
      local("epicerie", () => state.liste.push(tmp));
      if (await run(sb.from("epicerie").insert({ nom: p.nom, liste_id: l }), `🛒 « ${p.nom} » ajouté à « ${nomListe(l)} ».`)) scheduleReload("epicerie");
      else local("epicerie", () => (state.liste = state.liste.filter((i) => i !== tmp)));
      return;
    }
    const tw = e.target.closest("[data-survtoggle]");
    if (tw) {
      e.stopPropagation();
      const p = state.prod.find((x) => x.id === tw.dataset.survtoggle); if (!p) return;
      p.surveiller = !p.surveiller; render();
      await run(sb.from("produits").update({ surveiller: p.surveiller }).eq("id", p.id), p.surveiller ? `★ « ${p.nom} » : l'agent surveillera ses spéciaux chaque jeudi.` : `« ${p.nom} » n'est plus surveillé.`);
      return;
    }
    const fc = e.target.closest("[data-filter]");
    if (fc) { filtre = fc.dataset.filter; renderProducts(); return;
    }
    if (e.target.closest("[data-stop]")) return;
    const row = e.target.closest("[data-prod]");
    if (row) { openProd = openProd === row.dataset.prod ? null : row.dataset.prod; renderProducts(); }
  });
  $("#v-maison").addEventListener("click", async (e) => {
    const c = e.target.closest("[data-lieu]"); if (c) return choisirLieu(c.dataset.lieu);
    if (e.target.closest("[data-lieu-new]")) { ouvrirCreerLieu(); return; }
    const mv = e.target.closest("[data-lieumove]");
    if (mv) {
      const ls = lieuxTries(), i = ls.findIndex((x) => x.id === mv.dataset.id), j = i + Number(mv.dataset.lieumove);
      if (i < 0 || j < 0 || j >= ls.length) return;
      [ls[i], ls[j]] = [ls[j], ls[i]]; ls.forEach((x, k) => (x.ordre = k + 1)); render();
      for (const [k, x] of ls.entries()) await run(sb.from("lieux").update({ ordre: k + 1 }).eq("id", x.id));
      return;
    }
    const d = e.target.closest("[data-lieudel]"); if (d) { lieuASupprimer = d.dataset.lieudel; renderLieux(); return; }
    if (e.target.closest("[data-lieudel-annuler]")) { lieuASupprimer = null; renderLieux(); return; }
    const ok = e.target.closest("[data-lieudel-ok]");
    if (ok) {
      const id = ok.dataset.lieudelOk, nom = nomLieu(id); lieuASupprimer = null;
      state.lieux = state.lieux.filter((x) => x.id !== id); state.inv = state.inv.filter((x) => x.lieu_id !== id); state.espaces = state.espaces.filter((x) => x.lieu_id !== id);
      if (lieuActif === id) lieuActif = null; appliquerLieu(); render();
      await run(sb.from("lieux").delete().eq("id", id), `Lieu « ${nom} » supprimé.`); return;
    }
  });
  $("#v-maison").addEventListener("change", async (e) => {
    const n = e.target.closest("[data-lieunom]"); if (!n) return;
    const v = n.value.trim(); if (!v) return;
    const l = state.lieux.find((x) => x.id === n.dataset.lieunom); if (l) l.nom = v;
    await run(sb.from("lieux").update({ nom: v }).eq("id", n.dataset.lieunom), "Lieu renommé."); render();
  });
  // Créer un lieu (avec ses rangements de base et sa liste « Épicerie ») : depuis l'écran Lieu ou depuis Mes articles
  async function creerLieu(nom, rangements = RANGEMENTS_DEFAUT) {
    if (state.lieux.some((x) => norm(x.nom) === norm(nom))) { status(`Le lieu « ${nom} » existe déjà.`); return false; }
    const ordre = Math.max(0, ...state.lieux.map((x) => x.ordre || 0)) + 1;
    const { data, error } = await sb.from("lieux").insert({ nom, ordre, magasins: [] }).select("*").single();
    if (error) { status("Le lieu n'a pas pu être créé. Réessayez."); return false; }
    state.lieux.push(data);
    const base = rangements.map((n, i) => ({ nom: n, ordre: i + 1, lieu_id: data.id }));
    if (base.length) { const { data: esp } = await sb.from("espaces").insert(base).select("*"); if (esp) state.espaces.push(...esp); }
    const { data: li } = await sb.from("listes").insert({ nom: "Épicerie", ordre: 1, lieu_id: data.id }).select("*").single();
    if (li) state.listes.push(li);
    lieuEnEdition = false; choisirLieu(data.id);
    status(`Lieu « ${nom} » créé avec ${base.length ? "ses rangements et " : ""}sa liste « Épicerie ». Ajoutez-y ses articles, et ses épiceries dans Mes spéciaux.`);
    return true;
  }
  // Page « Créer un lieu » (le ＋ à côté de « Lieu ») : le nom, puis les rangements de départ, qu'on peut enlever ou compléter
  const RANGEMENTS_DEFAUT = ["Réfrigérateur", "Congélateur", "Armoire"];
  let clRangements = [];
  function renderClRangements() {
    $("#cl-rangements").innerHTML = clRangements.length ? clRangements.map((n, i) => `<li><span>${esc(n)}</span><button class="icon" type="button" data-cl-enlever="${i}" aria-label="Enlever ${esc(n)}">✕</button></li>`).join("")
      : `<li class="cl-vide">Aucun rangement : vous pourrez en ajouter plus tard dans l'onglet Inventaire.</li>`;
  }
  function ouvrirCreerLieu() {
    clRangements = [...RANGEMENTS_DEFAUT];
    $("#cl-nom").value = ""; $("#cl-nouveau").value = "";
    renderClRangements();
    $("#lieu-feuille").hidden = false;
    setTimeout(() => $("#cl-nom").focus(), 30);
  }
  const fermerCreerLieu = () => { $("#lieu-feuille").hidden = true; };
  function clAjouter() {
    const i = $("#cl-nouveau"), n = i.value.trim(); if (!n) { i.focus(); return; }
    if (!clRangements.some((x) => norm(x) === norm(n))) clRangements.push(n.charAt(0).toUpperCase() + n.slice(1));
    i.value = ""; renderClRangements(); i.focus();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-lieu-creer]")) { e.preventDefault(); e.stopPropagation(); ouvrirCreerLieu(); return; }
    if ($("#lieu-feuille").hidden) return;
    if (e.target.closest("[data-lieu-fermer]") || e.target === $("#lieu-feuille")) { fermerCreerLieu(); return; }
    const x = e.target.closest("[data-cl-enlever]"); if (x) { clRangements.splice(Number(x.dataset.clEnlever), 1); renderClRangements(); return; }
    if (e.target.closest("[data-cl-ajouter]")) clAjouter();
  }, true);
  $("#cl-nouveau").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clAjouter(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#lieu-feuille").hidden) fermerCreerLieu(); });
  $("#f-creer-lieu").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#cl-nom").value.trim(); if (!nom) return;
    const b = e.target.querySelector(".cl-go"); b.disabled = true;
    // Un rangement tapé mais pas encore ajouté compte aussi
    const reste = $("#cl-nouveau").value.trim(); if (reste) clAjouter();
    try { if (await creerLieu(nom, clRangements)) { fermerCreerLieu(); showView("maison"); scrollTo(0, 0); } }
    finally { b.disabled = false; }
  });
  $("#f-nouveau-lieu").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-nouveau-lieu").value.trim(); if (!nom) return;
    if (await creerLieu(nom)) $("#in-nouveau-lieu").value = "";
  });
  // Mes articles : un bouton par lieu (avec son nombre d'articles) pour voir ses articles, et « ＋ Lieu » pour en créer un
  let lieuProdEdition = false;
  function renderProdLieux() {
    const t = $("#prod-lieu-titre"); if (t) t.textContent = state.lieux.length ? nomLieu() : "";
    const box = $("#prod-lieux"); if (!box) return;
    const ls = lieuxTries(), act = idLieu();
    box.innerHTML = ls.map((l) => {
      const n = state.prod.filter((p) => dansLieu(p, l.id)).length;
      return `<button class="fchip" type="button" data-plieu="${l.id}" aria-pressed="${l.id === act}">📍 ${esc(l.nom)} <span class="count">${n}</span></button>`;
    }).join("") + `<button class="fchip pl-ajout" type="button" data-plieu-new aria-pressed="${lieuProdEdition}">＋ Lieu</button>`;
    $("#f-lieu-prod").hidden = !lieuProdEdition;
  }
  $("#prod-lieux").addEventListener("click", (e) => {
    const c = e.target.closest("[data-plieu]"); if (c) { lieuProdEdition = false; choisirLieu(c.dataset.plieu); return; }
    if (e.target.closest("[data-plieu-new]")) ouvrirCreerLieu();
  });
  $("#f-lieu-prod").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-lieu-prod").value.trim(); if (!nom) return;
    if (await creerLieu(nom)) { $("#in-lieu-prod").value = ""; lieuProdEdition = false; renderProdLieux(); }
  });

  // Corriger un article de la liste : toucher son nom
  function ouvrirEditListe(id) {
    const i = state.liste.find((x) => x.id === id); if (!i) return;
    editListe = id; brouillonListe = { nom: i.nom || "", qte: i.qte || "", liste_id: i.liste_id || idListeActive() };
    render(); setTimeout(() => { const n = $("#el-nom"); if (n) { n.focus(); n.select(); } }, 30);
  }
  function fermerEditListe() { editListe = null; brouillonListe = null; render(); }
  // Spéciaux : ouvrir un produit surveillé, ou aller choisir quoi surveiller
  $("#v-speciaux").addEventListener("click", (e) => {
    const o = e.target.closest("[data-survopen]");
    if (o) { openProd = o.dataset.survopen; filtre = "surv"; showView("produits"); render(); setTimeout(() => { const el = document.querySelector(`[data-prod="${o.dataset.survopen}"]`) || $("#v-produits"); el.scrollIntoView({ block: "center" }); }, 60); return; }
    if (e.target.closest("[data-survajout]")) { filtre = "tous"; showView("produits"); render(); status("Touchez l'étoile ☆ à droite d'un produit pour que Catherine surveille ses rabais."); }
  });
  $("#v-liste").addEventListener("input", (e) => { const f = e.target.dataset && e.target.dataset.el; if (f && brouillonListe) brouillonListe[f] = e.target.value; });
  $("#v-liste").addEventListener("keydown", (e) => {
    if (e.key === "Escape" && editListe) { fermerEditListe(); return; }
    const m = e.target.closest && e.target.closest("[data-editliste]");
    if (m && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ouvrirEditListe(m.dataset.editliste); }
  });
  $("#v-liste").addEventListener("submit", async (e) => {
    const f = e.target.closest(".f-edit-liste"); if (!f) return;
    e.preventDefault();
    const d = brouillonListe || {}, nom = (d.nom || "").trim();
    if (!nom) { status("Donnez un nom à l'article."); return; }
    const maj = { nom, qte: (d.qte || "").trim() || null };
    if (d.liste_id) maj.liste_id = d.liste_id;
    const id = f.dataset.id, ancien = state.liste.find((x) => x.id === id);
    if (ancien) Object.assign(ancien, maj);
    editListe = null; brouillonListe = null; render();
    const ailleurs = maj.liste_id && maj.liste_id !== idListeActive();
    await run(sb.from("epicerie").update(maj).eq("id", id), ailleurs ? `« ${nom} » déplacé dans « ${nomListe(maj.liste_id)} ».` : `« ${nom} » corrigé.`);
    scheduleReload("epicerie");
  });
  $("#v-liste").addEventListener("click", async (e) => {
    if (e.target.closest("[data-el-annuler]")) { fermerEditListe(); return; }
    const ed = e.target.closest("[data-editliste]"); if (ed) { ouvrirEditListe(ed.dataset.editliste); return; }
    const c = e.target.closest("[data-liste]"); if (c) return choisirListe(c.dataset.liste);
    if (e.target.closest("[data-liste-new]")) { listeEnEdition = !listeEnEdition; renderListes(); if (listeEnEdition) setTimeout(() => $("#in-nouvelle-liste").focus(), 30); return; }
    const mv = e.target.closest("[data-listemove]");
    if (mv) {
      const ls = listesTriees(), i = ls.findIndex((x) => x.id === mv.dataset.id), j = i + Number(mv.dataset.listemove);
      if (i < 0 || j < 0 || j >= ls.length) return;
      [ls[i], ls[j]] = [ls[j], ls[i]]; ls.forEach((x, k) => (x.ordre = k + 1)); render();
      for (const [k, x] of ls.entries()) await run(sb.from("listes").update({ ordre: k + 1 }).eq("id", x.id));
      return;
    }
    const d = e.target.closest("[data-listedel]"); if (d) { listeASupprimer = d.dataset.listedel; renderListes(); return; }
    if (e.target.closest("[data-listedel-annuler]")) { listeASupprimer = null; renderListes(); return; }
    const ok = e.target.closest("[data-listedel-ok]");
    if (ok) {
      const id = ok.dataset.listedelOk, nom = nomListe(id); listeASupprimer = null;
      state.listes = state.listes.filter((x) => x.id !== id); state.liste = state.liste.filter((x) => x.liste_id !== id);
      if (listeActive === id) listeActive = null; render();
      await run(sb.from("listes").delete().eq("id", id), `Liste « ${nom} » supprimée.`); scheduleReload("epicerie"); return;
    }
  });
  $("#v-liste").addEventListener("change", async (e) => {
    if (e.target.dataset && e.target.dataset.el && brouillonListe) { brouillonListe[e.target.dataset.el] = e.target.value; return; }
    const n = e.target.closest("[data-listenom]"); if (!n) return;
    const v = n.value.trim(); if (!v) return;
    await run(sb.from("listes").update({ nom: v }).eq("id", n.dataset.listenom), "Liste renommée."); scheduleReload("listes");
  });
  $("#f-nouvelle-liste").addEventListener("submit", async (e) => {
    e.preventDefault(); const nom = $("#in-nouvelle-liste").value.trim(); if (!nom) return;
    if (listesTriees().some((x) => norm(x.nom) === norm(nom))) { status(`La liste « ${nom} » existe déjà ici.`); return; }
    const ordre = Math.max(0, ...state.listes.map((x) => x.ordre || 0)) + 1;
    const { data, error } = await sb.from("listes").insert({ nom, ordre, lieu_id: idLieu() }).select("*").single();
    if (error) { status("La liste n'a pas pu être créée. Réessayez."); return; }
    state.listes.push(data); $("#in-nouvelle-liste").value = ""; listeEnEdition = false; choisirListe(data.id);
    status(`Liste « ${nom} » créée. Ajoutez-y vos articles.`);
  });

  $("#clear-done").addEventListener("click", async () => {
    const lid = idListeActive();
    const ids = state.liste.filter((i) => i.fait && (i.liste_id === lid || !i.liste_id)).map((i) => i.id);
    if (!ids.length) return;
    local("epicerie", () => (state.liste = state.liste.filter((i) => !ids.includes(i.id))));
    await run(sb.from("epicerie").delete().in("id", ids));
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.email) loadAll(); });

  // ---------- connexion : le compte HoldingAI (compte.letabli.ai), le même pour toutes les apps HoldingAI.
  // Philippe, le bâtisseur de HoldingAI, accueille sur compte.letabli.ai puis annonce Catherine.
  const loginStatus = (m) => { $("#login-status").textContent = m || ""; };
  const loginForms = ["#f-login", "#f-foyer"];
  function loginView(id) { loginForms.forEach((f) => ($(f).hidden = f !== id)); loginStatus(""); }
  // Mémoire de la visite (onglet seulement) : prénom saisi à l'inscription, achat demandé depuis le site
  const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} };
  // Liens du site : ?acheter mène au paiement après la connexion
  const entree = new URLSearchParams(location.search);
  if (entree.has("acheter")) ssSet("apres", "acheter");
  // Lien de parrainage (?ref=CODE) : gardé sur l'appareil jusqu'à la création du foyer
  const refCle = "commis.ref";
  const refGet = () => { try { return localStorage.getItem(refCle); } catch (e) { return null; } };
  const refSet = (v) => { try { v ? localStorage.setItem(refCle, v) : localStorage.removeItem(refCle); } catch (e) {} };
  if (/^[A-Za-z0-9]{6}$/.test(entree.get("ref") || "")) refSet(entree.get("ref").toUpperCase());
  async function montrerCadeau() {
    const code = refGet(); if (!code) return;
    let qui = null;
    try { const { data } = await sb.rpc("parrain_prenom", { p_code: code }); qui = data; } catch (e) {}
    $("#login-cadeau").innerHTML = `🎁 <b>${esc(qui || "Un proche")} ${OFFRIR_60_JOURS ? "vous offre 60 jours gratuits</b> au lieu de 30" : "vous invite à essayer Le Commis</b>"}. Connectez-vous, puis créez votre foyer.`;
    $("#login-cadeau").hidden = false;
  }
  montrerCadeau();
  // « Se connecter » sur le site (?connexion=1) : droit au compte (sur téléphone, d'abord l'écran d'installation), sans l'essai
  const veutConnexion = entree.has("connexion");
  if (entree.has("essai") || entree.has("acheter") || entree.has("ref") || entree.has("installer") || veutConnexion) history.replaceState(null, "", location.pathname + location.hash);
  // ---------- Le tour du garde-manger (tour.js) : sans compte, on touche ce qui manque et la liste se fait tout de suite.
  const tourGarde = Tour.lire();
  Tour.monter($("#tour-essai"), {
    articles: Tour.ESSENTIELS, etats: tourGarde.etats, ajouts: tourGarde.ajouts, cats: CATS, deviner: devinerCategorie,
    surChange({ etats, ajouts, articles, parRayon }) {
      if (!state.userId && (etats.size || ajouts.length || Tour.lire().etats.size)) Tour.ecrire({ etats, ajouts, garder: Tour.lire().garder });
      const arts = Tour.aAcheter(articles, etats), n = arts.length, s = n > 1 ? "s" : "";
      $("#ex-liste").innerHTML = parRayon(arts).map(([c, l]) => `<div class="ex-rayon">${esc(c)} (${l.length})</div>` + l.map((a) => `<div class="ex-art"><i class="cc"></i>${esc(a.nom)}${etats.get(a.nom) === "bas" ? '<span class="meta">presque plus</span>' : ""}</div>`).join("")).join("");
      $("#ex-meta").textContent = n ? `${n} article${s}, rangé${s} par rayon` : "Elle se remplit à mesure que vous touchez ce qui manque.";
      document.querySelector("[data-demo-garder]").hidden = $("#ex-note").hidden = !n;
      $("#tour-barre").hidden = !n; $("#tour-barre").textContent = `Voir ma liste (${n})`;
    },
  });
  const versTour = (titre) => { $(titre).scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); $(titre).focus({ preventScroll: true }); };
  $("#hai").addEventListener("click", () => versTour("#tour-titre"));
  $("#tour-barre").addEventListener("click", () => versTour("#ex-titre"));
  // Le tour est facultatif : on peut créer son compte sans le faire (règle de Francois, déc. 2026)
  $("#hai-sans-tour").addEventListener("click", (e) => allerAuCompte(e.currentTarget));
  // La barre du bas s'efface quand la liste est à l'écran
  if ("IntersectionObserver" in window) new IntersectionObserver((v) => $("#tour-barre").classList.toggle("range", v[0].isIntersecting), { rootMargin: "0px 0px -120px 0px" }).observe($("#essai-liste"));
  async function allerAuCompte(bouton) {
    bouton.disabled = true; loginStatus("");
    try { await HoldingAI.connecter(); } catch (err) { loginStatus("La connexion L’Établi n'a pas pu démarrer. Réessayez."); }
    setTimeout(() => { bouton.disabled = false; }, 4000);
  }
  // « Garder ma liste » : le compte d'abord, l'écran d'accueil ensuite. L'iPhone ne partage pas la mémoire de Safari avec l'icône :
  // la liste doit donc être dans le compte avant l'installation (voir recevoirTour).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-demo-garder]"); if (!b) return;
    const t = Tour.lire(); Tour.ecrire({ ...t, garder: true });
    allerAuCompte(b);
  });
  // « Déjà client? » : droit à la connexion, dans le navigateur comme dans l'app installée
  $("#hai-connexion").addEventListener("click", (e) => {
    allerAuCompte(e.target);
  });

  // Enregistre un tour dans le lieu ouvert : produits, inventaire et liste. Renvoie le nombre d'articles ajoutés à la liste, ou null si ça n'a pas marché.
  // On peut le relancer sans danger : rien n'est ajouté deux fois. « refait » : la personne vient de regarder ses armoires, l'inventaire la suit.
  // Sinon (tour fait avant le compte), un inventaire déjà noté n'est jamais écrasé.
  async function appliquerTour(choix, refait) {
    const lid = idLieu(), liste = idListeActive(); if (!lid || !liste) return null;
    const trouver = (nom) => state.prod.find((p) => Tour.norm(p.nom) === Tour.norm(nom));
    const nouveaux = choix.filter((c) => !trouver(c.nom));
    if (nouveaux.length) {
      const { data, error } = await sb.from("produits").insert(nouveaux.map((c) => ({ nom: c.nom, categorie: c.cat, lieux: [lid] }))).select("*");
      if (error && error.code !== "23505") { console.error(error); return null; }
      if (data) state.prod.push(...data); else await load("produits"); // ajoutés entre-temps par un proche
    }
    for (const c of choix) { const p = trouver(c.nom); if (!p) return null; if (!dansLieu(p) && !(await ajouterAuLieu(p, lid))) return null; }
    const places = state.espaces.filter((x) => x.lieu_id === lid).sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
    const MOTS = { f: /frig/, c: /cong/, g: /garde|armoire|placard/ };
    const place = (c) => (places.find((x) => MOTS[c.rang].test(norm(x.nom))) || places[0] || {}).id || null;
    // « Presque plus » = la moitié d'un; le minimum est là aussi. Un achat coché remonte le produit au-dessus : il ne revient pas chaque samedi.
    // Sans rangement, cocher n'ajuste pas l'inventaire (voir « .check ») : on ne met donc pas de minimum.
    const lignes = choix.map((c) => {
      const p = trouver(c.nom), r = state.inv.find((x) => x.produit_id === p.id && x.lieu_id === lid);
      const qte = { ok: 1, bas: 0.5, plus: 0 }[c.etat];
      if (!r) { const espace_id = place(c); return { produit_id: p.id, lieu_id: lid, espace_id, stock: qte, minimum: espace_id ? 0.5 : null, peremption: null }; }
      if (!refait) return null;
      const a = Number(r.stock || 0), min = Number(r.minimum || 0);
      const stock = c.etat === "plus" ? 0 : c.etat === "bas" ? (min > 0 ? min : 0.5) : a > min ? a : min + 1;
      return { produit_id: p.id, lieu_id: lid, espace_id: r.espace_id, stock, minimum: r.minimum, peremption: stock ? r.peremption : null };
    }).filter(Boolean);
    if (lignes.length) {
      const maj = new Date().toISOString();
      const { error } = await sb.from("inventaire").upsert(lignes.map((l) => ({ ...l, maj })), { onConflict: "produit_id,lieu_id", ignoreDuplicates: !refait });
      if (error) { console.error(error); return null; }
      // Ce que la personne vient de voir dans ses armoires passe avant l'estimation de Catherine
      if (refait) {
        try { await sb.from("mouvements").insert(lignes.map((l) => ({ produit_id: l.produit_id, lieu_id: lid, type: "correction", quantite: l.stock, source: "tour", jour: today() }))); } catch (e) { /* jamais bloquant */ }
      }
      previsionsPerimees();
    }
    const manque = choix.filter((c) => c.etat !== "ok" && !dansListeLieu(trouver(c.nom))).map((c) => ({ nom: trouver(c.nom).nom, liste_id: liste }));
    if (manque.length) {
      const { error } = await sb.from("epicerie").insert(manque);
      if (error) { console.error(error); return null; }
    }
    await Promise.all(["epicerie", "inventaire"].map(load)); render();
    return manque.length;
  }
  // Au retour du compte : la liste faite sans compte entre dans le foyer. Elle reste sur l'appareil tant que ce n'est pas fait.
  let tourEnCours = false;
  async function recevoirTour() {
    const choix = Tour.choixGardes();
    if (tourEnCours || !choix.length || !(Tour.lire().garder || !state.prod.length)) return false;
    tourEnCours = true;
    let n = null; try { n = await appliquerTour(choix, false); } catch (e) { console.error(e); }
    tourEnCours = false;
    if (n === null) { status("Votre liste n'a pas encore pu être enregistrée. Elle est gardée sur cet appareil : on réessaiera à la prochaine ouverture."); return false; }
    Tour.oublier();
    showView("liste"); scrollTo(0, 0);
    status(n ? `Votre liste est gardée : ${n} article${n > 1 ? "s" : ""} dans « ${nomListe(idListeActive())} ».` : "Votre tour est gardé dans votre inventaire.");
    return true;
  }
  // Refaire le tour, depuis la Liste : les produits du foyer, et les essentiels s'il y en a peu
  let tourRefait = null;
  function ouvrirTour() {
    const arts = prodLieu().map((p) => ({ nom: p.nom, cat: p.categorie && p.categorie !== "Autre" && CATS.includes(p.categorie) ? p.categorie : devinerCategorie(p.nom), p }));
    if (arts.length < 15) Tour.ESSENTIELS.forEach((x) => { if (!arts.some((a) => Tour.norm(a.nom) === Tour.norm(x.nom))) arts.push(x); });
    Tour.monter($("#tf-corps"), {
      articles: arts, cats: CATS, deviner: devinerCategorie, note: (a) => (a.p && dansListeLieu(a.p) ? "déjà sur la liste" : ""),
      surChange(t) {
        tourRefait = Tour.choix(t.articles, t.etats);
        const n = Tour.aAcheter(t.articles, t.etats).length;
        $("#tf-ok").disabled = !tourRefait.length;
        $("#tf-ok").textContent = n ? `Mettre sur la liste (${n})` : tourRefait.length ? "Terminer mon tour" : "Touchez ce que vous voyez";
      },
    });
    const d = $("#tour-feuille"); try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
    d.scrollTop = 0;
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-tour-ouvrir]")) ouvrirTour(); });
  ["#tf-fermer", "#tf-passer"].forEach((x) => $(x).addEventListener("click", () => $("#tour-feuille").close()));
  $("#tf-ok").addEventListener("click", async () => {
    const b = $("#tf-ok"); b.disabled = true; b.textContent = "Un instant…";
    let n = null; try { n = await appliquerTour(tourRefait, true); } catch (e) { console.error(e); }
    if (n === null) { b.disabled = false; b.textContent = "Réessayer"; status(""); $("#tf-titre").textContent = "L'enregistrement n'a pas marché"; return; }
    $("#tf-titre").textContent = "Le tour du garde-manger"; $("#tour-feuille").close();
    status(n ? `${n} article${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""} à « ${nomListe(idListeActive())} ».` : "C'est noté : rien de nouveau sur la liste.");
  });
  $("#logout").addEventListener("click", () => deconnecter());

  // ---------- créer son foyer (essai de 30 jours)
  $("#f-foyer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nom = $("#in-foyer-nom").value.trim(), prenom = $("#in-foyer-prenom").value.trim();
    if (!prenom) { loginStatus("Entrez votre prénom."); return; }
    loginStatus("Création de votre foyer…");
    const cc = ($("#in-code-cadeau").value || "").trim().toUpperCase();
    if (cc) { if (!/^[A-Z0-9]{6}$/.test(cc)) { loginStatus("Le code cadeau a 6 lettres ou chiffres."); return; } refSet(cc); }
    const ref = refGet();
    const { error } = await sb.rpc("creer_foyer", { p_nom: nom || "Mon foyer", p_prenom: prenom, p_ref: ref });
    if (error) { console.error(error); loginStatus(String(error.message || "").includes("deja_membre") ? "Vous faites déjà partie d'un foyer. Reconnectez-vous." : "Le foyer n'a pas pu être créé. Réessayez dans un moment."); return; }
    loginStatus("");
    current = null; await onSession(await sessionHAI());
    refSet(null);
    status("Votre foyer est créé. C'est gratuit pour l'instant : tout est ouvert.");
  });
  $("#foyer-annuler").addEventListener("click", () => deconnecter());

  // ---------- forfait : essai, payé, terminé
  const PRIX = "19,99 $ par année";
  const estProprio = () => !!(state.foyer && state.userId && state.foyer.proprio === state.userId);
  function etatForfait() {
    const f = state.foyer; if (!f) return { actif: true, type: "inconnu" };
    const now = Date.now(), essai = new Date(f.essai_fin).getTime(), paye = f.paye_jusqua ? new Date(f.paye_jusqua).getTime() : 0;
    if (paye > now) return { actif: true, type: "paye", jusqua: f.paye_jusqua, fondateur: new Date(f.paye_jusqua).getFullYear() >= 2090 };
    // Période d'ouverture (10 décembre 2026) : la base met essai_fin en 2099 (migration tout_ouvert) ; tout est gratuit, rien à acheter
    if (new Date(essai).getFullYear() >= 2090) return { actif: true, type: "ouvert" };
    if (essai > now) return { actif: true, type: "essai", jours: Math.max(1, Math.ceil((essai - now) / 864e5)) };
    return { actif: false, type: "termine" };
  }
  const lienAchat = () => `${(window.EPICERIE_CONFIG && window.EPICERIE_CONFIG.siteUrl) || "https://lecommis.ai/"}achat.html?foyer=${encodeURIComponent(state.foyer ? state.foyer.id : "")}&nom=${encodeURIComponent(state.foyer ? state.foyer.nom : "")}`;
  function renderForfait() {
    const box = $("#forfait"), et = etatForfait(), proprio = estProprio();
    const nomProprio = (state.membres.find((m) => m.role === "proprio") || {}).nom || "le propriétaire";
    document.body.classList.toggle("lecture-seule", !et.actif);
    if (et.type === "ouvert" || (et.type === "paye" && et.fondateur)) { box.innerHTML = ""; return; }
    if (et.type === "paye") { box.innerHTML = `<p class="hint forfait-ok">Forfait actif jusqu'au ${fmtDate(String(et.jusqua).slice(0, 10))}.${proprio ? ` <a class="link" href="${lienAchat()}" target="_blank" rel="noopener">Renouveler</a>` : ""}</p>`; return; }
    if (et.type === "essai") {
      box.innerHTML = `<div class="forfait essai"><span><b>Essai gratuit</b> : ${et.jours} jour${et.jours > 1 ? "s" : ""} restant${et.jours > 1 ? "s" : ""}.</span>
        ${proprio ? `<a class="btn small" href="${lienAchat()}" target="_blank" rel="noopener">Acheter · ${PRIX}</a>` : `<span class="hint">${esc(prenom(nomProprio))} pourra acheter l'app.</span>`}</div>`;
      return;
    }
    box.innerHTML = `<div class="forfait fini"><div><b>L'essai gratuit est terminé.</b><br>Vos données sont gardées : vous pouvez les consulter, mais plus les modifier.</div>
      ${proprio ? `<a class="btn" href="${lienAchat()}" target="_blank" rel="noopener">Acheter · ${PRIX}</a><p class="hint">L'app se réactive toute seule après le paiement.</p>`
        : `<p class="hint">Demandez à ${esc(prenom(nomProprio))}, propriétaire du foyer, d'acheter l'app.</p>`}</div>`;
  }

  // ---------- Mon compte : le rond avec les initiales, en haut à droite (comme dans Fanion)
  function initiales(nom) { return String(nom || "").split(/[\s-]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("") || "👤"; }
  // Réglages du Commis (maquettes de déc. 2026) : l'en-tête (nom et forfait), Mon foyer (membres et lieux avec leurs rangements)
  function renderReglagesCommis() {
    { const c = $("#rg-liste-samedi"); if (c) c.checked = !state.config || state.config.liste_samedi !== false; }
    if (typeof majNotifsReglages === "function") majNotifsReglages();
    const me = moiMembre() || {}, et = etatForfait();
    $("#rg-nom").textContent = me.nom || state.userEmail || "";
    $("#rg-forfait-court").textContent = et.type === "ouvert" ? " · Gratuit" : et.type === "paye" ? " · Forfait actif" : et.type === "essai" ? " · Essai gratuit" : et.type === "termine" ? " · Essai terminé" : "";
    const lib = (x) => x.nom || (x.telephone ? fmtTel(x.telephone) : x.email) || "Membre";
    $("#rg-membres").innerHTML = [...state.membres].sort((a, b) => (b.role === "proprio") - (a.role === "proprio") || lib(a).localeCompare(lib(b)))
      .map((x) => `<li><span>${esc(lib(x))}${estMoi(x) ? ' <span class="meta">(vous)</span>' : ""}</span><span class="role-tag${x.role === "proprio" ? "" : " membre"}">${x.role === "proprio" ? "Propriétaire du foyer" : "Membre"}</span></li>`).join("")
      || '<li class="hint">Personne pour l\'instant.</li>';
    $("#rg-inviter").hidden = state.membres.length >= MAX_MEMBRES;
    $("#rg-lieux").innerHTML = lieuxTries().map((l) => {
      const r = state.espaces.filter((x) => x.lieu_id === l.id).sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((x) => x.nom);
      return `<li><div><b>${esc(l.nom)}</b><div class="meta">${r.length ? r.map(esc).join(" · ") : "Aucun rangement"}</div></div><button class="link" type="button" data-rg-lieu="${l.id}">Voir l'inventaire</button></li>`;
    }).join("") || '<li class="hint">Aucun lieu pour l\'instant.</li>';
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("#rg-inviter")) { showMembres(true); setTimeout(() => { const i = $("#in-mnom"); if (i) i.focus(); }, 50); return; }
    const rl = e.target.closest("[data-rg-lieu]");
    if (rl) { $("#compte").hidden = true; choisirLieu(rl.dataset.rgLieu); showView("maison"); scrollTo(0, 0); }
  });
  function majCompte() {
    const me = moiMembre() || {}, ini = initiales(me.nom);
    $("#compte-ini").textContent = ini; $("#compte-rond").textContent = ini;
    $("#open-compte").title = "Mon compte" + (me.nom ? " · " + me.nom : "");
    const tel = state.userPhone ? fmtTel(state.userPhone) : state.userEmail || "";
    $("#compte-info").textContent = [tel, state.foyer && state.foyer.nom, estProprio() ? "propriétaire" : ""].filter(Boolean).join(" · ");
    const n = state.membres.length; $("#compte-nmembres").textContent = n ? `${n} sur 4` : "";
    renderReglagesCommis();
    const et = etatForfait(), proprio = estProprio();
    $("#compte-forfait").innerHTML = et.type === "ouvert" ? `<p class="compte-forfait ok">Gratuit pour l'instant : tout est ouvert. Nous vous préviendrons avant que ça change.</p>` : et.type === "paye" ? `<p class="compte-forfait ok">Forfait actif${et.fondateur ? " · membre fondateur" : ` jusqu'au ${fmtDate(String(et.jusqua).slice(0, 10))}`}.${proprio && !et.fondateur ? ` <a class="link" href="${lienAchat()}" target="_blank" rel="noopener">Renouveler</a>` : ""}</p>`
      : et.type === "essai" ? `<p class="compte-forfait">Essai gratuit : <b>${et.jours} jour${et.jours > 1 ? "s" : ""}</b> restant${et.jours > 1 ? "s" : ""}.${proprio ? ` <a class="btn small" href="${lienAchat()}" target="_blank" rel="noopener">Acheter · ${PRIX}</a>` : ""}</p>`
      : et.type === "termine" ? `<p class="compte-forfait fini">L'essai est terminé.${proprio ? ` <a class="btn small" href="${lienAchat()}" target="_blank" rel="noopener">Acheter · ${PRIX}</a>` : ""}</p>` : "";
  }
  // « Effacer » (Confidentialité) et « Annuler » (Mon forfait) du Réglage commun (Francois, 18 décembre 2026 : « Oui, efface-les »).
  // Seul au foyer : le foyer et tout son contenu disparaissent (public.effacer_mes_donnees). Avec d'autres membres : on quitte
  // le foyer, ses données restent aux autres. opts.apres (date de fin d'un forfait payé) : l'effacement attend cette date.
  async function effacerMesDonnees(opts) {
    const apres = opts && opts.apres ? opts.apres : null;
    const fid = state.foyer && state.foyer.id;
    const seul = !(state.membres && state.membres.length > 1);
    if (fid && seul && !apres) {   // les photos d'abord, tant que le foyer existe (règles du stockage)
      try {
        const fichiers = [];   // fid/dossier/AAAA-MM/xxx.jpg : on descend dans chaque dossier
        const parcourir = async (pre, prof) => { const { data } = await sb.storage.from("photos").list(pre, { limit: 1000 });
          for (const o of data || []) { if (o.id) fichiers.push(pre + "/" + o.name); else if (prof < 4) await parcourir(pre + "/" + o.name, prof + 1); } };
        await parcourir(fid, 0);
        for (let i = 0; i < fichiers.length; i += 100) await sb.storage.from("photos").remove(fichiers.slice(i, i + 100));
      } catch (e) { /* on efface quand même */ }
    }
    const { data: r, error } = await sb.rpc("effacer_mes_donnees", { p_apres: apres });
    if (error) throw error;
    if (!opts) { status(r === "quitte" ? "Vous avez quitté le foyer. Ses données restent aux autres membres." : "Vos données du Commis sont effacées."); setTimeout(() => location.reload(), 1500); }
    return r;
  }
  $("#open-compte").addEventListener("click", () => {
    const ouvrir = $("#compte").hidden; fermerPanneaux("#compte");
    $("#compte").hidden = false; scrollTo(0, 0);
    if (ouvrir) {
      majCompte(); status("");
      // Le bloc commun des Réglages (reglages.js, etabli-reglages) : profil, forfait, factures, données, déconnexion
      if (window.Reglages) Reglages.monter($("#rg-communs"), { app: "le-commis", nom: "Le Commis", tu: false,
        notifications: true, // jeudi et 1er du mois : sur iPhone, l'écran d'accueil est requis (le bloc le dit)
        base: { url: cfg.supabaseUrl, cle: cfg.supabaseAnonKey }, surDeconnexion: () => deconnecter(),
        effacer: effacerMesDonnees, effacerApres: true });
    }
  });
  $("#rg-rappel").addEventListener("click", () => { $("#compte").hidden = true; $("#open-rappel").click(); });
  // Notifications du jeudi et du 1er du mois : un choix par appareil, possible une fois les notifications activées ici
  async function abonnementIci() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
    try { const reg = await navigator.serviceWorker.ready; return await reg.pushManager.getSubscription(); } catch (e) { return null; }
  }
  $("#rg-liste-samedi").addEventListener("change", async (e) => {
    const v = e.target.checked;
    const ok = await run(sb.from("config").update({ liste_samedi: v }).eq("foyer_id", state.foyer && state.foyer.id), v ? "Catherine préparera la liste chaque samedi." : "Catherine ne préparera plus la liste le samedi.");
    if (ok && state.config) state.config.liste_samedi = v; else if (!ok) e.target.checked = !v;
  });
  async function majNotifsReglages() {
    const boites = [...document.querySelectorAll("[data-rg-notif]")], etat = $("#rg-notifs-etat");
    const sub = await abonnementIci();
    let ligne = null;
    if (sub) { const { data } = await sb.from("abonnements").select("notif_jeudi, notif_bilan").eq("endpoint", sub.endpoint).maybeSingle(); ligne = data; }
    boites.forEach((b) => { b.disabled = !ligne; b.checked = !!ligne && ligne[b.dataset.rgNotif] !== false; });
    etat.textContent = ligne ? "Ces choix valent pour cet appareil." : "Activez d'abord les notifications sur cet appareil (touchez « Le soir, à 21 h »).";
  }
  document.addEventListener("change", async (e) => {
    const b = e.target.closest("[data-rg-notif]"); if (!b) return;
    const sub = await abonnementIci(); if (!sub) { majNotifsReglages(); return; }
    const { error } = await sb.from("abonnements").update({ [b.dataset.rgNotif]: b.checked }).eq("endpoint", sub.endpoint);
    if (error) { b.checked = !b.checked; status("Le choix n'a pas pu être enregistré. Réessayez."); }
  });
  $("#close-compte").addEventListener("click", () => { $("#compte").hidden = true; });
  // Réglages ouvert : la page en dessous est cachée et le menu montre « Réglage »
  new MutationObserver(() => {
    const ici = !$("#compte").hidden;
    document.body.classList.toggle("en-reglages", ici);
    document.querySelectorAll("[data-ouvrir-foyer]").forEach((b) => { b.classList.toggle("actif", ici); if (ici) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    document.querySelectorAll("[data-nav-view]").forEach((b) => { const on = !ici && b.dataset.navView === view; b.classList.toggle("actif", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  }).observe($("#compte"), { attributes: true, attributeFilter: ["hidden"] });
  // Le rond en haut à droite ouvre ou ferme « Mon profil »
  document.querySelectorAll("[data-ouvrir-foyer]").forEach((b) => b.addEventListener("click", () => $("#open-compte").click()));
  // ---------- Catherine toujours présente : son visage dans le coin ouvre l'aide; elle salue à chaque arrivée
  let rosalie = null;
  function messageArrivee() {
    const h = new Date().getHours(), salut = h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
    const nom = prenom((moiMembre() || {}).nom);
    const exp = bientot().length, spec = state.spec.filter((s) => !s.ignore).length;
    const aAcheter = state.liste.filter((i) => !i.fait).length, panier = state.panier.length;
    let texte, bouton = null, action = null;
    if (panier) { texte = `${panier} article${panier > 1 ? "s" : ""} de votre facture attend${panier > 1 ? "ent" : ""} d'être approuvé${panier > 1 ? "s" : ""}.`; bouton = "Voir le panier"; action = () => showView("produits"); }
    else if (exp) { texte = `${exp} produit${exp > 1 ? "s" : ""} ${exp > 1 ? "seront périmés" : "sera périmé"} d'ici 3 jours. On les mange en premier?`; bouton = "Voir l'inventaire"; action = () => showView("maison"); }
    else if (spec) { texte = `${spec} spécia${spec > 1 ? "ux" : "l"} sur vos produits cette semaine.`; bouton = "Ouvrir"; action = () => showView("speciaux"); }
    else if (aAcheter) { texte = `${aAcheter} article${aAcheter > 1 ? "s" : ""} sur la liste d'épicerie.`; bouton = "Voir la liste"; action = () => showView("liste"); }
    else texte = "Tout est en ordre. Touchez mon visage si vous avez une question.";
    return { titre: `${salut}${nom ? ", " + nom : ""}!`, texte, bouton, action, duree: 9000 };
  }
  function accueilCatherine() {
    if (!window.CommisGuide) return;
    if (!rosalie) rosalie = CommisGuide.presence({ surFace: () => ouvrirCommis(), label: "Parler à Catherine, votre commis" });
    rosalie.cacher(false);
    // Une fois par ouverture de l'app, après la visite des nouveaux
    if (ssGet("rosalie.salut") || !$("#bienvenue").hidden || document.querySelector(".cg-fond")) return;
    ssSet("rosalie.salut", "1");
    setTimeout(() => { if (!document.querySelector(".cg-fond")) rosalie.dire(messageArrivee()); }, 1200);
  }

  async function onSession(session) {
    if (!session) {
      state.email = null; state.userEmail = null; state.userPhone = null; state.userId = null; state.foyer = null;
      $("#bienvenue").hidden = true; $("#demarrer").innerHTML = "";
      if (rosalie) rosalie.cacher(true);
      if (channel) { sb.removeChannel(channel); channel = null; }
      $("#app").hidden = true; $("#login").hidden = false;
      loginView("#f-login"); $("#hai").disabled = false;
      return;
    }
    state.userEmail = session.user.email || null;
    state.userPhone = session.user.phone || null;
    state.email = state.userEmail || state.userPhone;
    const { data: membres } = await sb.from("membres").select("id, email, telephone, nom, invite_par, role, cree");
    if (!membres || !membres.length) {
      // Nouveau compte avec un prénom saisi à l'inscription : on crée son foyer tout de suite (essai de 30 jours)
      const p = ssGet("prenom");
      if (p) {
        ssSet("prenom", null);
        const ref = refGet();
        const { error } = await sb.rpc("creer_foyer", { p_nom: "Foyer de " + p, p_prenom: p, p_ref: ref });
        if (!error) { refSet(null); status(`Bienvenue! Votre essai gratuit de ${ref ? "60" : "30"} jours commence : tout est ouvert.`); return onSession(session); }
        console.error(error);
      }
      // Sinon : on propose de créer un foyer
      $("#login").hidden = false; $("#app").hidden = true; loginView("#f-foyer");
      if (!$("#in-foyer-prenom").value && session.user.nom) $("#in-foyer-prenom").value = session.user.nom;
      if (refGet()) { $("#in-code-cadeau").value = refGet(); $("#code-cadeau").open = true; }
      $("#foyer-intro").textContent = Tour.lire().garder ? "Votre liste vous attend : il reste à nommer votre foyer. Si quelqu'un vous a déjà invité, demandez-lui plutôt de vérifier le cellulaire inscrit dans « Membre »." : `${state.userPhone ? "Le " + fmtTel(state.userPhone) : "L'adresse " + state.userEmail} n'appartient à aucun foyer. Créez le vôtre : c'est gratuit pour l'instant. Si quelqu'un vous a invité, demandez-lui de vérifier le cellulaire inscrit dans « Membre ».`;
      return;
    }
    const { data: foyer } = await sb.from("foyers").select("*").maybeSingle();
    state.foyer = foyer || null;
    state.membres = membres;
    const me = membres.find(estMoi);
    $("#who").textContent = (me && me.nom) || (state.userPhone ? fmtTel(state.userPhone) : state.userEmail);
    majCompte();
    $("#login").hidden = true; $("#app").hidden = false;
    // Le bêta : l'app prête ses outils à l'enveloppe commune (premiers pas vérifiés dans la base d'essai). Sans enveloppe, rien.
    if (window.EnveloppeBeta && !onSession.prise) { onSession.prise = true; try { EnveloppeBeta.prise({ sb, vue: () => view, showView }, new URLSearchParams(location.search)); } catch (e) {} }
    state.userId = session.user.id;
    state.userCreated = (me && me.cree) || session.user.created_at || null;
    renderForfait();
    arriveTour = Tour.lire().garder && Tour.choixGardes().length > 0;
    await loadAll();
    const tourRecu = await recevoirTour(); // avant le reste : rien (notifications, réseau lent) ne doit retarder la liste
    etatRappel().catch(() => {}); // sans attendre : rien ne doit retarder l'ouverture (CM1)
    if (ssGet("apres") === "acheter") {
      ssSet("apres", null);
      if (etatForfait().type === "ouvert") status("Rien à acheter pour l'instant : Le Commis est gratuit.");
      else if (cfg.beta) status("Bêta : paiement simulé, rien n'a changé.");
      else if (estProprio()) { location.href = lienAchat(); return; }
      else status(`Seul le propriétaire du foyer peut acheter l'app. Demandez à ${prenom(((state.membres || []).find((m) => m.role === "proprio") || {}).nom || "lui")}.`);
    }
    traiterAjoutWeb();
    // Arrivé par le tour : sa liste d'abord. La visite de Catherine attend la prochaine ouverture, les épiceries attendent qu'on quitte la Liste.
    if (tourRecu) { sansVisite = true; }
    if (!tourRecu) { if (arriveTour) { arriveTour = false; verifierEpiceries(); } maybeBienvenue(); }
    renderDemarrer(); renderAvis(); renderOffrirCarte(); chargerRetour();
    accueilCatherine();
    if (location.hash === "#bilan") ouvrirBilan(); else ouvrirAncre();
    subscribe();
  }
  let current = null;
  // Démarrage : au retour de compte.letabli.ai, échanger le code contre les jetons, puis ouvrir la session.
  (async () => {
    // Démarrage commun à toutes les apps HoldingAI (holdingai.js) : retour de chez Philippe, puis le compte suit.
    // « Résultat d'abord » : pas de connexion forcée. Sans compte, l'écran d'essai montre un exemple tout de suite.
    const dep = await HoldingAI.demarrer({ obligatoire: false });
    // Arrivé par « Se connecter » sur le site (?connexion=1) sans session : droit à la connexion, sans l'essai
    if (!dep.redirection && !dep.session && veutConnexion) {
      try { await HoldingAI.connecter(); return; } catch (e) { /* l'écran d'essai reste affiché */ }
    }
    if (dep.redirection) return;
    const erreur = dep.erreur ? (dep.erreur.message || "La connexion L’Établi n'a pas fonctionné.") : "";
    const session = await sessionHAI();
    window.HOLDINGAI_PORTE = { app: "le-commis", nomApp: "Le Commis", prenom: session ? session.user.nom : "",
      liens: [{ texte: "Réglage", action: () => { const b = $("#open-compte"); if (b && $("#compte").hidden) b.click(); } }],
      surDeconnexion: () => deconnecter() };
    // Première connexion HoldingAI : reprendre ce qui était lié à l'ancien compte du Commis (propriétaire, idées…)
    if (session) { try { await sb.rpc("reprendre_compte"); } catch (e) { /* rien */ } }
    // Entrée par téléphone : le courriel du compte s’inscrit dans le foyer (pour ajouter@lecommis.ai)
    if (session) sb.rpc("noter_mon_courriel").then(() => {}, () => {});
    current = session ? session.user.id : null;
    if (!session) window.HOLDINGAI_PORTE.personnage = "Catherine";
    await onSession(session);
    if (erreur) loginStatus(erreur);
  })();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  /* Mise à jour automatique : l'app installée sur l'écran d'accueil reste ouverte en arrière-plan pendant des jours.
     À chaque retour dans l'app (et aux 30 minutes), on regarde si une nouvelle version est en ligne ; si oui, on recharge.
     On attend si la personne est en train d'écrire ou si une fenêtre est ouverte. */
  (function () {
    if (location.protocol === 'file:' || !window.fetch) return;
    var ENTETES = ['index.html', 'app.js', 'style.css', 'config.js'], TEXTES = ['sw.js'], OUVERT = '[role="dialog"]:not([hidden]), dialog[open]';
    var base = null, dernier = 0, attente = null;
    function lire() {
      var e = ENTETES.map(function (f) { return fetch(f, { method: 'HEAD', cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return (r.headers.get('etag') || r.headers.get('last-modified') || '').replace(/^W\//, ''); }); });
      var t = TEXTES.map(function (f) { return fetch(f, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw 0; return r.text(); }); });
      return Promise.all(e.concat(t)).then(function (a) { return a.join('|'); });
    }
    function occupe() {
      var a = document.activeElement;
      if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
      return !!document.querySelector(OUVERT);
    }
    function recharger(sig) {
      if (occupe()) { clearTimeout(attente); attente = setTimeout(function () { recharger(sig); }, 20000); return; }
      try {
        var d = JSON.parse(sessionStorage.getItem('maj.auto') || '{}');
        // Jamais deux fois pour la même version, ni plus d'une fois aux 5 minutes : pas de boucle possible
        if (d.sig === sig || Date.now() - (d.t || 0) < 300000) return;
        sessionStorage.setItem('maj.auto', JSON.stringify({ sig: sig, t: Date.now() }));
      } catch (x) { return; }
      location.reload();
    }
    function verifier() {
      if (document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() - dernier < 60000) return;
      dernier = Date.now();
      lire().then(function (sig) {
        if (!sig.replace(/\|/g, '')) return;
        if (base === null) { base = sig; return; }
        if (sig !== base) recharger(sig);
      }).catch(function () { dernier = 0; });
    }
    window.addEventListener('load', verifier);
    document.addEventListener('visibilitychange', verifier);
    window.addEventListener('pageshow', function (e) { if (e.persisted) verifier(); });
    window.addEventListener('online', verifier);
    setInterval(verifier, 1800000);
  })();
})();
