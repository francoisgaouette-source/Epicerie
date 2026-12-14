// Les fonctions de chaque app, affichées dans la console (web/console/fonctions/<app>.json).
//   node outils/fonctions.mjs              vérifie les fiches, puis dit quelles apps ont changé depuis leur dernière relecture
//   node outils/fonctions.mjs vu commis    note que la fiche du Commis est à jour : date d'aujourd'hui et dernier commit de son dépôt
// Les dépôts sont cherchés dans C:/Users/<vous>/code (ou dans la variable CODE). Voir la compétence « etabli-fonctions ».
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DOSSIER = join(dirname(fileURLToPath(import.meta.url)), "../web/console/fonctions");
const CODE = process.env.CODE || join(homedir(), "code");
const ETATS = ["ligne", "beta", "pret", "confirmer", "prevu", "idee"];
const ETIQUETTES = ["toi", "nouveau"];
const git = (depot, ...args) => execFileSync("git", ["-C", join(CODE, depot), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const aujourdhui = () => new Date().toLocaleDateString("fr-CA"); // AAAA-MM-JJ
const chemin = (k) => join(DOSSIER, k + ".json");
const lire = (k) => JSON.parse(readFileSync(chemin(k), "utf8"));

const [geste, ...cles] = process.argv.slice(2);
if (geste === "vu") {
  if (!cles.length) { console.error("Quelle app ? Exemple : node outils/fonctions.mjs vu commis"); process.exit(1); }
  for (const k of cles) {
    if (!existsSync(chemin(k))) { console.error(`Fiche inconnue : ${k}`); process.exit(1); }
    const avant = readFileSync(chemin(k), "utf8"), f = JSON.parse(avant);
    git(f.depot, "fetch", "-q");
    const apres = avant.replace(/"maj": "[^"]*"/, `"maj": "${aujourdhui()}"`).replace(/"commit": "[^"]*"/, `"commit": "${git(f.depot, "rev-parse", "--short=10", "origin/main")}"`);
    writeFileSync(chemin(k), apres);
    console.log(`${k} : fiche à jour.`);
  }
  process.exit(0);
}

let erreurs = 0;
const dire = (m) => { erreurs++; console.error("ERREUR " + m); };
const apps = readdirSync(DOSSIER).filter((x) => x.endsWith(".json")).map((x) => x.slice(0, -5));
for (const k of apps) {
  let f; try { f = lire(k); } catch (e) { dire(`${k} : fichier illisible (${e.message})`); continue; }
  if (f.app !== k) dire(`${k} : « app » devrait être « ${k} »`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.maj || "")) dire(`${k} : date « maj » invalide`);
  if (!f.depot || !f.commit) dire(`${k} : « depot » ou « commit » manque`);
  if (!(f.themes || []).length) dire(`${k} : aucun thème`);
  const noms = new Set();
  // Facultatif : des étapes propres à la fiche (« etapes ») et, sur une fonction, « etape » (l’id d’une de ces étapes) et « etiquette »
  const etapes = new Set(["aujourdhui", "avenir", "idees", ...(f.etapes || []).map((e) => e && e.id)]);
  for (const e of f.etapes || []) if (!e || !e.id || (!e.titre && !["aujourdhui", "avenir", "idees"].includes(e.id))) dire(`${k} : une étape sans id ou sans titre`);
  for (const a of f.a_trancher || []) if (!a || !a.titre || !a.quoi) dire(`${k} : un point à trancher sans titre ou sans description`);
  for (const th of f.themes || []) {
    if (!th.titre || !(th.fonctions || []).length) dire(`${k} : thème vide ou sans titre`);
    for (const x of th.fonctions || []) {
      if (!x.nom || !x.quoi) dire(`${k} : une fonction sans nom ou sans description`);
      if (!ETATS.includes(x.etat)) dire(`${k} : « ${x.nom} » a un état inconnu (${x.etat})`);
      if (x.etape && !etapes.has(x.etape)) dire(`${k} : « ${x.nom} » est dans une étape inconnue (${x.etape})`);
      if (x.etiquette && !ETIQUETTES.includes(x.etiquette)) dire(`${k} : « ${x.nom} » a une étiquette inconnue (${x.etiquette})`);
      if (noms.has(x.nom)) dire(`${k} : « ${x.nom} » est là deux fois`);
      noms.add(x.nom);
    }
  }
}
console.log(erreurs ? `${erreurs} erreur(s).` : `${apps.length} fiches correctes.`);

// Les apps dont le code a bougé depuis la dernière relecture de leur fiche
let retard = 0;
for (const k of apps) {
  let f; try { f = lire(k); } catch { continue; }
  if (!existsSync(join(CODE, f.depot))) { console.log(`? ${k} : dépôt ${f.depot} introuvable ici`); continue; }
  try {
    try { git(f.depot, "fetch", "-q"); } catch {}
    const l = git(f.depot, "log", "--no-merges", "--format=  %cs %s", `${f.commit}..origin/main`, "--", ".", ":!web/console", ":!outils").split("\n").filter(Boolean);
    if (!l.length) continue;
    retard++;
    console.log(`\nÀ RELIRE ${k} (${f.depot}, ${l.length} changement${l.length > 1 ? "s" : ""} depuis le ${f.maj}) :`);
    console.log(l.slice(0, 25).map((x) => x.slice(0, 180)).join("\n"));
  } catch (e) { console.log(`? ${k} : historique illisible (${String(e.message).split("\n")[0]})`); }
}
if (!retard) console.log("Aucune app n'a changé depuis la dernière relecture.");
process.exit(erreurs ? 1 : 0);
