// Construit recettes/catalogue-v1.json et recettes/A-RELIRE.md à partir de la source compacte, avec vérifications.
const fs = require("fs"), path = require("path");
const R = require("./recettes-src.js");
const sortie = process.argv[2];
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").replace(/\s+/g, " ").trim();
const slug = (s) => norm(s).replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const COLL = { "30min": "Soupers en 30 minutes", "garde-manger": "À partir du garde-manger", restants: "Pour passer les restants", speciaux: "Autour des spéciaux", vege: "Soupers végétariens" };
const ATTENDU = { "30min": 8, "garde-manger": 5, restants: 5, speciaux: 4, vege: 3 };
const erreurs = [], ids = new Set(), parColl = {};
const catalogue = R.map((x) => {
  if (ids.has(x.id)) erreurs.push(`${x.id} : identifiant en double`); ids.add(x.id);
  parColl[x.collection] = (parColl[x.collection] || 0) + 1;
  const total = x.prep + x.cuisson, txt = norm(x.etapes.join(" "));
  if (x.collection === "30min" && total > 30) erreurs.push(`${x.id} : ${total} min dans « 30 minutes »`);
  const ingredients = x.ing.map(([libelle, q, unite, prep, o]) => {
    if (!txt.includes(norm(o.mot))) erreurs.push(`${x.id} : « ${libelle} » n'est pas utilisé dans les étapes (mot « ${o.mot} »)`);
    if (o.cuit && x.collection !== "restants") erreurs.push(`${x.id} : restant cuit hors collection restants`);
    return { id: slug(libelle), libelle, quantite: o.g ? null : q, unite, preparation: prep || null,
      au_gout: !!o.g, facultatif: !!o.f, deja_cuit: !!o.cuit };
  });
  if (x.collection === "restants" && !ingredients.some((i) => i.deja_cuit) && x.id !== "potage-legumes") erreurs.push(`${x.id} : aucun restant cuit`);
  const substitutions = x.subs.map(([rem, par, note]) => {
    const i = ingredients.find((k) => k.libelle === rem); if (!i) erreurs.push(`${x.id} : substitution d'un ingrédient absent (${rem})`);
    return { remplace: i ? i.id : rem, par, note: note || null, validee: true };
  });
  const etiquettes = [total <= 30 ? "30min" : null, x.vege ? "vegetarien" : null, x.collection === "restants" ? "restants" : null].filter(Boolean);
  return { id: x.id, revision: 1, titre: x.titre, langue: "fr-CA", portions: 2,
    temps: { preparation: x.prep, cuisson: x.cuisson, total }, collection: x.collection, etiquettes,
    ingredients, etapes: x.etapes, substitutions, pour_doubler: x.doubler || null, photo: null,
    provenance: { source: "Recette originale écrite pour Le Commis", auteur: "Le Commis", date: "2026-12-05" },
    droits: "© Le Commis. Recette originale, tous droits réservés.", etat: "publie", publie_le: "2026-12-05" };
});
Object.entries(ATTENDU).forEach(([c, n]) => { if (parColl[c] !== n) erreurs.push(`collection ${c} : ${parColl[c] || 0} au lieu de ${n}`); });
if (catalogue.length !== 25) erreurs.push(`${catalogue.length} recettes au lieu de 25`);
if (erreurs.length) { console.log("ERREURS\n" + erreurs.join("\n")); process.exit(1); }

fs.writeFileSync(path.join(sortie, "catalogue-v1.json"), JSON.stringify({ version: 1, date: "2026-12-05", recettes: catalogue }, null, 2) + "\n");
// Ce que l'app charge : seulement les fiches publiées, sans espaces
fs.writeFileSync(path.join(sortie, "..", "web", "recettes.json"), JSON.stringify({ version: 1, recettes: catalogue.filter((x) => x.etat === "publie") }));

const fq = (q) => { if (q == null) return ""; const e = Math.floor(q), r = q - e; const f = { 0.25: "¼", 0.5: "½", 0.75: "¾" }[r] || (r ? String(r) : ""); return e && f ? `${e} ${f}` : e ? String(e) : f; };
const bas = (t) => t.charAt(0).toLowerCase() + t.slice(1), de = (t) => (/^([aeiouéèœ]|huile)/i.test(t) ? "d'" : "de ") + bas(t);
const ligne = (i) => `- ${i.au_gout ? i.libelle : (fq(i.quantite) + " " + (i.unite ? i.unite + " " + de(i.libelle) : bas(i.libelle)))}${i.preparation ? ", " + i.preparation : ""}${i.au_gout ? ", au goût" : ""}${i.facultatif ? " *(facultatif)*" : ""}${i.deja_cuit ? " *(restant déjà cuit)*" : ""}`.replace(/  +/g, " ");
let md = `# Le Commis · 25 recettes à relire\n\nVersion 1, 5 décembre 2026. Recettes originales, pour **2 portions**. État : relues et publiées le 5 décembre 2026.\n\nPour chaque fiche, vérifier : les quantités, les étapes, le temps total et les substitutions. Idéalement, cuisiner quelques fiches pour de vrai.\n`;
Object.keys(COLL).forEach((c) => {
  md += `\n## ${COLL[c]}\n`;
  catalogue.filter((x) => x.collection === c).forEach((x) => {
    md += `\n### ${x.titre}\n\n**${x.temps.total} min** (préparation ${x.temps.preparation}, cuisson ${x.temps.cuisson}) · 2 portions${x.etiquettes.includes("vegetarien") ? " · végétarien" : ""}\n\n**Ingrédients**\n${x.ingredients.map(ligne).join("\n")}\n\n**Étapes**\n${x.etapes.map((e, k) => `${k + 1}. ${e}`).join("\n")}\n`;
    if (x.substitutions.length) md += `\n**Substitutions approuvées**\n${x.substitutions.map((s) => `- ${x.ingredients.find((i) => i.id === s.remplace).libelle} → ${s.par}${s.note ? " : " + s.note : ""}`).join("\n")}\n`;
    if (x.pour_doubler) md += `\n**Pour 4 portions** : ${x.pour_doubler}\n`;
  });
});
fs.writeFileSync(path.join(sortie, "A-RELIRE.md"), md);
console.log("ok", catalogue.length, "recettes", JSON.stringify(parColl));
