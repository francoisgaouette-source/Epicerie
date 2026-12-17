// Serveur du bêta du Commis (beta.lecommis.ai) : l'app (web/) telle quelle, entourée de l'enveloppe bêta commune
// (porte des testeurs, pastille BÊTA, accueil par Catherine, premiers pas, questions, filet : rien ne part pour vrai).
// L'enveloppe est servie par enveloppe.letabli.ai (dépôt letabli-enveloppe), jamais copiée ici. enveloppe-serveur.js est son petit
// serveur, copié tel quel : il ajoute la fiche du Commis (web/beta-fiche.js), puis l'enveloppe, juste après holdingai.js.
// Branché le 17 décembre 2026 (avant : web/beta.js, gardé dans le dépôt pour revenir en arrière au besoin).
// Le site (web/site) et la console (web/console) ne sont pas servis ici.
import { serveurBeta } from "./enveloppe-serveur.js";
const enveloppe = serveurBeta({
  base: "ziexohcbdaisjosfqxwi", // « Le Commis bêta » (base d'essai)
  adresses: [],
  fiches: ["/beta-fiche.js"],
});
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (/^\/(site|console)(\/|$)/.test(url.pathname)) return new Response("Introuvable", { status: 404 });
    return enveloppe.fetch(request, env);
  },
};
