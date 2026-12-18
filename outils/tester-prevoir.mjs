// Vérifie « Catherine prévoit » : node outils/tester-prevoir.mjs
// 1. Le même calcul dans l'app et dans la liste du samedi. 2. Les cas demandés par Francois (déc. 2026).
import { readFileSync } from "node:fs";
const racine = new URL("../", import.meta.url);
const bloc = (f) => {
  const s = readFileSync(new URL(f, racine), "utf8").replace(/\r\n/g, "\n"), m = /\/\/ >>> PRÉVISION[\s\S]*?\/\/ <<< PRÉVISION/.exec(s);
  if (!m) throw new Error("bloc absent : " + f);
  return m[0].replace(/^\s+/gm, "").replace(/: any\b/g, "");
};
const a = bloc("web/app.js"), b = bloc("supabase/functions/liste-catherine/index.ts");
let rates = 0;
const voir = (nom, ok, x) => { console.log(ok ? "✓" : "✗ RATÉ", nom, ok ? "" : JSON.stringify(x)); if (!ok) rates++; };
voir("le même calcul aux deux endroits", a === b);
const prevoir = new Function(a + "\nreturn prevoirProduit;")();
const achat = (jour, quantite = 1, source = "facture") => ({ type: "achat", jour, quantite, source });
const dit = (jour, quantite, source = "tour") => ({ type: "correction", jour, quantite, source });
const mange = (jour, quantite = 1) => ({ type: "conso", jour, quantite, source: "bilan" });
const d = (n) => `2026-12-${String(n).padStart(2, "0")}`;
const lait = [achat(d(1)), achat(d(8)), achat(d(15))];
let r;
for (const j of [16, 17, 18, 19]) { r = prevoir({ stock: 3 }, lait, d(j)); voir(`lait des 1, 8 et 15 : absent le ${j}`, r.connu && r.jours === null, r); }
for (const j of [20, 21, 22, 23]) { r = prevoir({ stock: 3 }, lait, d(j)); voir(`lait : annoncé le ${j} (${r.jours} j)`, r.jours !== null, r); }
const cafe = [achat("2026-11-01"), achat("2026-11-20")];
r = prevoir({ stock: 2 }, cafe, d(11)); voir("café dû : annoncé", r.jours !== null, r);
r = prevoir({ stock: 2 }, [...cafe, dit(d(10), 2)], d(11)); voir("café « J'en ai » hier : absent", r.connu && r.jours === null, r);
r = prevoir({ stock: 2 }, [...lait, dit(d(20), 1)], d(21)); voir("lait « J'en ai » hier, même s'il serait dû : absent", r.jours === null, r);
r = prevoir({ stock: 1 }, [achat(d(1))], d(20)); voir("un seul achat : pas de prévision", !r.connu && r.jours === null, r);
r = prevoir({ stock: 2 }, [achat(d(1)), achat(d(1))], d(20)); voir("deux achats le même jour : pas de prévision", !r.connu, r);
r = prevoir({ stock: 2 }, [achat(d(1)), achat(d(5), 1, "liste"), achat(d(5), -1, "liste")], d(20)); voir("article coché puis décoché : pas un achat", !r.connu, r);
r = prevoir({ stock: 3 }, [...lait, dit(d(16), 3, "moins")], d(22)); voir("« − » : il en reste 3, rien à annoncer six jours après", r.jours === null, r);
r = prevoir({ stock: 0 }, [...lait, dit(d(16), 0, "moins")], d(16)); voir("« − » jusqu'à 0 : annoncé tout de suite", r.jours === 0, r);
r = prevoir({ stock: 3 }, [...lait, achat(d(20), 1, "plus")], d(21)); voir("« + » hier : absent", r.jours === null, r);
r = prevoir({ stock: 1, minimum: 1 }, lait, d(16)); voir("sous le minimum : annoncé malgré l'estimation", r.genre === "minimum", r);
r = prevoir({ stock: 6 }, [...lait, mange(d(14)), mange(d(15)), mange(d(16))], d(20)); voir("repas notés : passent avant les achats", r.genre === "soirs", r);
r = prevoir({ stock: 3 }, [achat("2026-10-25"), achat("2026-11-01")], d(20)); voir("plus acheté depuis longtemps : on ne sait plus", !r.connu, r);
r = prevoir({ stock: 4 }, [achat(d(1), 2), achat(d(15), 2)], d(16)); voir("achat double : absent le lendemain", r.jours === null, r);
for (const j of [16, 19]) { r = prevoir({ stock: null }, lait, d(j)); voir(`sans inventaire, lait : absent le ${j}`, r.connu && r.jours === null, r); }
r = prevoir({ stock: null }, lait, d(21)); voir("sans inventaire, lait : annoncé le 21, par les achats", r.jours !== null && r.genre === "achats", r);
r = prevoir({ stock: null }, [achat(d(1))], d(20)); voir("sans inventaire, un seul achat : rien", !r.connu && r.jours === null, r);
r = prevoir({ stock: null }, [], d(20)); voir("sans inventaire ni achat : rien", !r.connu && r.jours === null, r);
r = prevoir({ stock: null }, [...lait, dit(d(16), 0)], d(17)); voir("sans inventaire, « Plus » au tour : annoncé", r.jours === 0, r);
r = prevoir({ stock: null }, [achat("2026-10-25"), achat("2026-11-01")], d(20)); voir("sans inventaire, plus acheté depuis longtemps : on ne sait plus", !r.connu, r);
console.log(rates ? `${rates} essai(s) raté(s).` : "Tout passe.");
process.exit(rates ? 1 : 0);
