// Le Commis : la bibliothèque de recettes (catalogue web/recettes.json, favoris du foyer dans la table recettes_favoris).
// Monté par app.js avec Recettes.monter(ctx); ctx donne l'accès à la base, à l'état et aux petits outils de l'app.
(function () {
  "use strict";
  let ctx = null, catalogue = null, chargement = null, favoris = new Set(), favorisCharges = false;
  // Où on est dans la bibliothèque
  const S = { ecran: "biblio", q: "", f30: false, fveg: false, fai: false, coll: null, id: null, portions: 2, subs: {} };
  const COLL = { "30min": ["⏱", "En 30 minutes"], "garde-manger": ["🥫", "Garde-manger"], restants: ["♻️", "Restants"], speciaux: ["🏷", "Autour des spéciaux"], vege: ["🥦", "Végétarien"] };
  const BASE = ["sel", "poivre", "eau"]; // jamais « à acheter »
  // Mots qui précisent un ingrédient sans changer ce qu'on cherche à la maison
  const PRECISIONS = new Set(["de", "du", "des", "en", "ou", "avec", "a", "au", "aux", "le", "la", "les", "poitrines", "poitrine", "filets", "filet", "hauts", "cuisse",
    "cuisses", "os", "petites", "petits", "petite", "moyennes", "grandes", "frais", "fraiches", "fraiche", "seche", "sechee", "moulu", "nature", "cuit", "cuite", "cuits",
    "froid", "restants", "roti", "rotis", "hache", "hachee", "maigre", "ferme", "courtes", "rouge", "rouges", "vert", "verts", "vertes", "douce", "conserve", "surgele",
    "surgeles", "melanges", "boite", "penne", "fusilli", "grec", "tranche", "mozzarella", "coriandre"]);

  const n = (s) => ctx.norm(String(s || "")).replace(/œ/g, "oe");
  const sing = (m) => m.replace(/(s|x)$/, "");
  const mots = (s) => n(s).replace(/\([^)]*\)/g, " ").split(/[^a-z0-9]+/).filter((m) => m.length > 1 && !PRECISIONS.has(m)).map(sing);
  const fq = (q) => { const e = Math.floor(q + 1e-9), r = Math.round((q - e) * 4); const E = r === 4 ? e + 1 : e, f = ["", "¼", "½", "¾", ""][r]; return E && f ? E + " " + f : E ? String(E) : f || "0"; };

  async function charger() {
    if (catalogue) return catalogue;
    if (!chargement) chargement = fetch("recettes.json").then((r) => r.json()).then((d) => (catalogue = (d.recettes || []).filter((x) => x.etat === "publie")));
    return chargement;
  }
  async function chargerFavoris() {
    try { const { data, error } = await ctx.sb.from("recettes_favoris").select("recette_id"); if (!error && data) favoris = new Set(data.map((x) => x.recette_id)); } catch (e) { /* sans la table : pas de favoris */ }
    favorisCharges = true;
  }

  // Ce qu'on a au lieu ouvert : les produits avec une réserve
  function aLaMaison() { return ctx.state.prod.filter((p) => Number(p.stock || 0) > 0).map((p) => ({ p, m: new Set(mots(p.nom)) })); }
  function libelleDe(r, i) { return S.subs[r.id + ":" + i.id] || i.libelle; }
  // ok : tous les mots de l'ingrédient sont dans un produit en réserve; verifier : seulement une partie; manque; neutre (sel, facultatif, au goût)
  function etat(r, i, maison) {
    const lib = libelleDe(r, i), ms = mots(lib);
    if (i.au_gout || BASE.some((b) => n(lib).startsWith(b)) || !ms.length) return { e: "neutre" };
    let partiel = null;
    for (const x of maison) {
      const commun = ms.filter((m) => x.m.has(m));
      if (commun.length === ms.length) return { e: "ok", p: x.p };
      if (commun.length && !partiel) partiel = x.p;
    }
    if (partiel) return { e: "verifier", p: partiel };
    return { e: i.facultatif ? "neutre" : "manque" };
  }
  function analyse(r, maison) {
    const etats = r.ingredients.map((i) => ({ i, ...etat(r, i, maison) }));
    const manque = etats.filter((x) => x.e === "manque"), verif = etats.filter((x) => x.e === "verifier");
    // Ce qui passe date dans 3 jours ou moins et que la recette utilise
    const urgent = etats.find((x) => x.p && x.p.peremption && (new Date(x.p.peremption + "T12:00:00") - Date.now()) / 864e5 <= 3);
    const raisons = [];
    if (urgent) raisons.push(["ok", "Utilise votre " + urgent.p.nom.toLowerCase()]);
    raisons.push(manque.length ? ["aver", manque.length === 1 ? "Il vous manque 1 ingrédient" : `Il vous manque ${manque.length} ingrédients`] : ["ok", "Vous avez tout"]);
    const score = -manque.length * 3 - verif.length + (urgent ? 3 : 0) + (favoris.has(r.id) ? 2 : 0) - r.temps.total / 30;
    return { etats, manque, verif, raisons, score };
  }
  function qte(i) {
    if (i.au_gout || i.quantite == null) return "au goût";
    const q = i.quantite * S.portions / 2;
    return (["g", "ml"].includes(i.unite) ? String(Math.round(q / 5) * 5) : fq(q)) + (i.unite ? " " + i.unite : "");
  }

  // « environ 400 g », « environ 2 tasses » dans la préparation suivent aussi les portions
  const FRAC = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅔": 2 / 3, "⅓": 1 / 3 };
  function prepa(t) {
    if (!t || S.portions === 2) return t;
    return t.replace(/(\d+(?:[.,]\d+)?|[¼½¾⅔⅓])\s*(g|ml|tasses?)\b/g, (m, v, u) => {
      const x = (FRAC[v] || Number(v.replace(",", "."))) * S.portions / 2;
      return (u === "g" || u === "ml" ? String(Math.round(x / 5) * 5) : fq(x)) + " " + (u.startsWith("tasse") ? (x > 1 ? "tasses" : "tasse") : u);
    });
  }
  function carte(r, a) {
    const esc = ctx.esc, [ico] = COLL[r.collection] || ["🍽"];
    return `<li><button class="rc-carte" type="button" data-rc-ouvrir="${esc(r.id)}"><span class="rc-pic" aria-hidden="true">${ico}</span>
      <span class="rc-txt"><b>${esc(r.titre)}</b><small>${r.temps.total} min${r.etiquettes.includes("vegetarien") ? " · végétarien" : ""}</small>
      <span>${a.raisons.slice(0, 2).map(([c, t]) => `<span class="rc-chip ${c}">${esc(t)}</span>`).join("")}</span></span>
      ${favoris.has(r.id) ? '<span class="rc-etoile" aria-label="Favori">★</span>' : ""}</button></li>`;
  }

  function vueBiblio(maison) {
    const esc = ctx.esc, q = n(S.q.trim());
    const res = catalogue.map((r) => ({ r, a: analyse(r, maison) }))
      .filter(({ r, a }) => (!q || n(r.titre).includes(q) || r.ingredients.some((i) => n(i.libelle).includes(q)))
        && (!S.f30 || r.temps.total <= 30) && (!S.fveg || r.etiquettes.includes("vegetarien")) && (!S.fai || !a.manque.length) && (!S.coll || r.collection === S.coll))
      .sort((x, y) => y.a.score - x.a.score);
    return `<div class="rc-tete"><h2>Recettes</h2><button class="link" type="button" data-rc-mes>★ Mes recettes (${favoris.size})</button></div>
      <label class="hint" for="rc-q">Chercher un plat ou un ingrédient</label>
      <input id="rc-q" class="rc-rech" type="search" placeholder="ex. brocoli, pâtes, tacos" value="${esc(S.q)}" autocomplete="off">
      <div class="rc-puces" role="group" aria-label="Filtres">
        <button class="rc-puce" type="button" data-rc-f="f30" aria-pressed="${S.f30}">30 min ou moins</button>
        <button class="rc-puce" type="button" data-rc-f="fveg" aria-pressed="${S.fveg}">Végétarien</button>
        <button class="rc-puce" type="button" data-rc-f="fai" aria-pressed="${S.fai}">Avec ce que j'ai</button></div>
      <div class="rc-puces" role="group" aria-label="Collections">${Object.entries(COLL).map(([c, [ico, t]]) => `<button class="rc-puce" type="button" data-rc-coll="${c}" aria-pressed="${S.coll === c}"><span aria-hidden="true">${ico}</span> ${t}</button>`).join("")}</div>
      ${res.length ? `<p class="hint rc-nb">${res.length} recette${res.length > 1 ? "s" : ""}, les plus faciles ce soir en premier</p><ul class="rc-res">${res.map(({ r, a }) => carte(r, a)).join("")}</ul>`
        : `<div class="rc-vide"><p>Aucune recette avec ces choix.</p><button class="btn ghost" type="button" data-rc-vider>Retirer les filtres</button><p class="hint">Ou essayez un autre ingrédient.</p></div>`}`;
  }

  function vueMes(maison) {
    const fs = catalogue.filter((r) => favoris.has(r.id));
    return `<div class="rc-tete"><button class="link" type="button" data-rc-retour>← Recettes</button></div><h2>Mes recettes</h2>
      <p class="hint">Les favoris de votre foyer : tout le monde les voit.</p>
      ${fs.length ? `<ul class="rc-res">${fs.map((r) => carte(r, analyse(r, maison))).join("")}</ul>` : `<div class="rc-vide"><p>Touchez ☆ sur une recette pour la garder ici.</p></div>`}
      <div class="rc-bientot"><button class="btn ghost" type="button" disabled>✎ Écrire ma recette <span class="mj-bientot">Bientôt</span></button>
      <button class="btn ghost" type="button" disabled>🔗 Importer un lien <span class="mj-bientot">Bientôt</span></button></div>`;
  }

  function vueFiche(maison) {
    const esc = ctx.esc, r = catalogue.find((x) => x.id === S.id); if (!r) { S.ecran = "biblio"; return vueBiblio(maison); }
    const a = analyse(r, maison), fav = favoris.has(r.id);
    const TXT = { ok: "À la maison", verifier: "À vérifier", manque: "À acheter", neutre: "" };
    const ing = a.etats.map(({ i, e, p }) => {
      const sub = S.subs[r.id + ":" + i.id], subs = r.substitutions.filter((s) => s.remplace === i.id);
      const note = e === "verifier" && p ? `À vérifier : vous avez « ${p.nom} »` : e === "neutre" && i.facultatif ? "Facultatif" : TXT[e];
      const boutons = sub ? `<button class="rc-sub" type="button" data-rc-sub="${esc(i.id)}" data-par="">Revenir à : ${esc(i.libelle.toLowerCase())}</button>`
        : (e === "manque" || e === "verifier") ? subs.map((s) => `<button class="rc-sub" type="button" data-rc-sub="${esc(i.id)}" data-par="${esc(s.par)}">Remplacer par ${esc(s.par.toLowerCase())}${s.note ? " · " + esc(s.note.toLowerCase().replace(/\.$/, "")) : ""}</button>`).join("") : "";
      return `<li class="rc-ing"><span class="rc-etat ${e}" aria-hidden="true">${{ ok: "✓", verifier: "?", manque: "✕", neutre: "·" }[e]}</span>
        <span><b>${esc(qte(i))}</b> ${sub ? `<s>${esc(i.libelle)}</s> ${esc(sub)}` : esc(i.libelle)}${i.preparation ? ", " + esc(prepa(i.preparation)) : ""}
        ${note || i.deja_cuit ? `<small>${esc(note)}${i.deja_cuit ? (note ? " · " : "") + "restant déjà cuit" : ""}</small>` : ""}${boutons ? `<span class="rc-subs">${boutons}</span>` : ""}</span></li>`;
    }).join("");
    const nb = a.manque.length;
    return `<div class="rc-tete"><button class="link" type="button" data-rc-retour>← Recettes</button></div>
      <h2 class="rc-titre">${esc(r.titre)}</h2>
      <p class="hint">${r.temps.total} min (préparation ${r.temps.preparation}, cuisson ${r.temps.cuisson})${r.etiquettes.includes("vegetarien") ? " · végétarien" : ""}</p>
      <div>${a.raisons.map(([c, t]) => `<span class="rc-chip ${c}">${esc(t)}</span>`).join("")}</div>
      <div class="rc-actions">
        <div class="rc-port" role="group" aria-label="Portions"><button type="button" data-rc-port="-2" aria-label="Moins de portions">−</button><b>${S.portions} portions</b><button type="button" data-rc-port="2" aria-label="Plus de portions">+</button></div>
        <button class="rc-fav" type="button" data-rc-fav aria-pressed="${fav}">${fav ? "★ Favori" : "☆ Ajouter aux favoris"}</button></div>
      ${S.portions > 2 && r.pour_doubler ? `<p class="mix rc-doubler">💡 ${esc(r.pour_doubler)}</p>` : ""}
      <h3>Ingrédients</h3><ul class="list rc-ings">${ing}</ul>
      <div class="row-actions"><button class="btn" type="button" data-rc-manque ${nb ? "" : "disabled"}>${nb ? `🛒 Ajouter ce qui manque à la liste (${nb})` : "Rien à acheter"}</button>
        <button class="btn ghost" type="button" disabled>On l'a cuisiné <span class="mj-bientot">Bientôt</span></button></div>
      <h3>Étapes</h3><ol class="rc-etapes">${r.etapes.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      <p class="hint">${esc(r.provenance.source)}.</p>`;
  }

  async function afficher() {
    const box = document.getElementById("recettes-corps"); if (!box) return;
    if (!catalogue) { box.innerHTML = '<p class="hint">Chargement des recettes…</p>'; try { await charger(); } catch (e) { box.innerHTML = '<p class="hint">Les recettes n\'ont pas pu être chargées. Vérifiez votre connexion.</p>'; return; } }
    if (!favorisCharges) await chargerFavoris();
    const maison = aLaMaison();
    box.innerHTML = S.ecran === "fiche" ? vueFiche(maison) : S.ecran === "mes" ? vueMes(maison) : vueBiblio(maison);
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
    else ctx.status(avait ? "Retirée de Mes recettes." : "Ajoutée à Mes recettes, pour tout le foyer.");
  }

  function brancher() {
    const box = document.getElementById("recettes-corps");
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
      if (d.rcOuvrir) return aller("fiche", { id: d.rcOuvrir, portions: 2 });
      if ("rcMes" in d) return aller("mes");
      if ("rcRetour" in d) return aller("biblio");
      if (d.rcF) { S[d.rcF] = !S[d.rcF]; return afficher(); }
      if (d.rcColl) { S.coll = S.coll === d.rcColl ? null : d.rcColl; return afficher(); }
      if ("rcVider" in d) { Object.assign(S, { f30: false, fveg: false, fai: false, coll: null, q: "" }); return afficher(); }
      if (d.rcPort) { S.portions = Math.min(8, Math.max(2, S.portions + Number(d.rcPort))); return afficher(); }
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
    box.addEventListener("input", (e) => {
      if (e.target.id !== "rc-q") return;
      S.q = e.target.value; const pos = e.target.selectionStart;
      afficher().then(() => { const q = document.getElementById("rc-q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } });
    });
  }

  window.Recettes = {
    monter(c) { ctx = c; brancher(); },
    ouvrir(id) { if (id) aller("fiche", { id, portions: 2 }); else aller("biblio"); },
    rafraichir() { if (document.getElementById("v-recettes") && !document.getElementById("v-recettes").hidden) afficher(); },
    oublierFavoris() { favoris = new Set(); favorisCharges = false; },
  };
})();
