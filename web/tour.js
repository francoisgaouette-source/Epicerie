// tour.js — « Le tour du garde-manger » (décembre 2026) : on touche ce qui manque, la liste se fait.
// Sert à deux endroits : la page d'essai (sans compte, gardé sur l'appareil) et l'onglet Liste (avec les produits du foyer).
// Aucun appel à l'IA. L'enregistrement dans le foyer est fait par app.js (appliquerTour).
(function () {
  "use strict";
  // [nom, rayon, rangement : f = frigo, g = garde-manger, c = congélateur]
  const ESSENTIELS = [
    ["Bananes", "Fruits et légumes", "g"], ["Pommes", "Fruits et légumes", "f"], ["Patates", "Fruits et légumes", "g"],
    ["Oignons", "Fruits et légumes", "g"], ["Carottes", "Fruits et légumes", "f"], ["Tomates", "Fruits et légumes", "g"], ["Laitue", "Fruits et légumes", "f"],
    ["Poulet", "Viandes et poissons", "c"], ["Bœuf haché", "Viandes et poissons", "c"], ["Jambon", "Viandes et poissons", "f"],
    ["Lait", "Produits laitiers et œufs", "f"], ["Œufs", "Produits laitiers et œufs", "f"], ["Beurre", "Produits laitiers et œufs", "f"],
    ["Fromage", "Produits laitiers et œufs", "f"], ["Yogourt", "Produits laitiers et œufs", "f"],
    ["Pain", "Boulangerie", "g"], ["Tortillas", "Boulangerie", "g"],
    ["Pâtes", "Épicerie sèche", "g"], ["Riz", "Épicerie sèche", "g"], ["Sauce tomate", "Épicerie sèche", "g"], ["Céréales", "Épicerie sèche", "g"],
    ["Café", "Épicerie sèche", "g"], ["Beurre d'arachide", "Épicerie sèche", "g"], ["Huile", "Épicerie sèche", "g"],
    ["Légumes surgelés", "Surgelés", "c"], ["Jus d'orange", "Boissons", "f"], ["Craquelins", "Collations", "g"],
    ["Papier hygiénique", "Hygiène et beauté", "g"], ["Dentifrice", "Hygiène et beauté", "g"], ["Savon à vaisselle", "Entretien ménager", "g"],
  ].map(([nom, cat, rang]) => ({ nom, cat, rang }));
  const ETATS = [["ok", "J'en ai"], ["bas", "Presque plus"], ["plus", "Plus"]];
  const RANG_PAR_RAYON = { "Viandes et poissons": "f", "Produits laitiers et œufs": "f", "Surgelés": "c" };
  const CLE = "commis.tour";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

  // ---------- la mémoire de l'appareil : { etats: { nom: "ok" | "bas" | "plus" }, ajouts: [{nom, cat}], garder: true si « Garder ma liste » }
  function lire() {
    let t = null;
    try { t = JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { /* rien */ }
    const etats = new Map(Object.entries((t && t.etats) || {}).filter(([, v]) => ETATS.some(([k]) => k === v)));
    const ajouts = (t && Array.isArray(t.ajouts) ? t.ajouts : []).filter((a) => a && a.nom);
    return { etats, ajouts, garder: !!(t && t.garder) };
  }
  function ecrire(t) {
    try { localStorage.setItem(CLE, JSON.stringify({ etats: Object.fromEntries(t.etats), ajouts: t.ajouts, garder: !!t.garder })); return true; } catch (e) { return false; }
  }
  function oublier() { try { localStorage.removeItem(CLE); } catch (e) { /* rien */ } }
  // Les articles touchés, prêts à enregistrer
  const choix = (articles, etats) => articles.filter((a) => etats.has(a.nom)).map((a) => ({ ...a, rang: a.rang || RANG_PAR_RAYON[a.cat] || "g", etat: etats.get(a.nom) }));
  const choixGardes = () => { const t = lire(); return choix([...ESSENTIELS, ...t.ajouts], t.etats); };

  // ---------- l'écran : o = { articles, etats (Map), ajouts, cats, deviner(nom), note(article), surChange({etats, ajouts, articles}) }
  function monter(racine, o) {
    const etats = o.etats || new Map(), ajouts = o.ajouts || [], boite = document.createElement("div");
    boite.className = "tour";
    boite.innerHTML = `<div class="tour-rayons"></div>
      <form class="tour-ajout"><label>Il manque autre chose?<input maxlength="60" autocomplete="off" placeholder="Ex. couches, litière, bière" enterkeyhint="done"></label><button class="btn" type="submit">Ajouter</button></form>`;
    racine.replaceChildren(boite);
    const zone = boite.querySelector(".tour-rayons"), champ = boite.querySelector("input");
    const tous = () => [...o.articles, ...ajouts];
    const parRayon = (arts) => {
      const g = new Map(); arts.forEach((a) => { const c = o.cats.includes(a.cat) ? a.cat : "Autre"; g.set(c, [...(g.get(c) || []), a]); });
      return o.cats.filter((c) => g.has(c)).map((c) => [c, g.get(c)]);
    };
    const avertir = () => { if (o.surChange) o.surChange({ etats, ajouts, articles: tous(), parRayon }); };
    function dessiner() {
      zone.innerHTML = parRayon(tous()).map(([c, arts]) => `<section class="tour-rayon"><h3>${esc(c)}</h3>${arts.map((a) => {
        const note = o.note ? o.note(a) : "";
        return `<div class="tour-art" role="group" aria-label="${esc(a.nom)}"><span class="tour-nom">${esc(a.nom)}${note ? `<small>${esc(note)}</small>` : ""}</span><span class="tour-choix">${ETATS.map(([k, mot]) =>
          `<button type="button" data-tour="${k}" data-nom="${esc(a.nom)}" aria-pressed="${etats.get(a.nom) === k}">${mot}</button>`).join("")}</span></div>`;
      }).join("")}</section>`).join("");
    }
    zone.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tour]"); if (!b) return;
      const nom = b.dataset.nom, k = b.dataset.tour;
      if (etats.get(nom) === k) etats.delete(nom); else etats.set(nom, k); // toucher deux fois : on l'enlève
      b.parentElement.querySelectorAll("[data-tour]").forEach((x) => x.setAttribute("aria-pressed", String(etats.get(nom) === x.dataset.tour)));
      avertir();
    });
    boite.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      champ.value.split(/[,;]+/).map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean).forEach((x) => {
        const deja = tous().find((a) => norm(a.nom) === norm(x));
        if (deja) { etats.set(deja.nom, "plus"); return; }
        if (ajouts.length >= 60) return;
        const nom = x.charAt(0).toUpperCase() + x.slice(1); ajouts.push({ nom, cat: o.deviner(nom) }); etats.set(nom, "plus");
      });
      champ.value = ""; dessiner(); avertir();
    });
    dessiner(); avertir();
  }
  const aAcheter = (arts, etats) => arts.filter((a) => etats.get(a.nom) === "plus" || etats.get(a.nom) === "bas");

  window.Tour = { ESSENTIELS, lire, ecrire, oublier, choix, choixGardes, monter, aAcheter, norm };
})();
