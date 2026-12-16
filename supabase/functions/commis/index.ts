// Le Commis : l'agent qui accueille et répond aux questions dans Le Commis (API Claude).
// Réservé aux membres. Secret requis : ANTHROPIC_API_KEY.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------- Coût de l'appel (table couts_ia, lue par la console). Prix en $ US par million de jetons :
// entrée, sortie, écriture en cache, lecture en cache. Haiku 5.5 coûte plus cher au-delà de 100 000 jetons d'entrée.
const PRIX: Record<string, number[]> = {
  "claude-haiku-5-5": [0.10, 0.50, 0.125, 0.01],
  "claude-haiku-5-5+": [0.50, 2.50, 0.625, 0.05],
  "claude-sonnet-5-5": [2, 10, 2.5, 0.10],
  "claude-opus-5-5": [4, 20, 5, 0.20],
};
// deno-lint-ignore no-explicit-any
function coutAppel(modele: string, u: any) {
  const e = u?.input_tokens || 0, s = u?.output_tokens || 0, ce = u?.cache_creation_input_tokens || 0, cl = u?.cache_read_input_tokens || 0;
  const r = u?.server_tool_use?.web_search_requests || 0;
  const long = modele.startsWith("claude-haiku-5-5") && e + ce + cl > 100_000;
  const p = PRIX[long ? "claude-haiku-5-5+" : modele] || PRIX["claude-sonnet-5-5"];
  return { entree: e, sortie: s, cache_ecrit: ce, cache_lu: cl, recherches: r, cout_usd: (e * p[0] + s * p[1] + ce * p[2] + cl * p[3]) / 1e6 + r * 0.01 };
}
// deno-lint-ignore no-explicit-any
async function noterCout(fonction: string, foyer_id: string | null, modele: string, usage: any) {
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    await admin.from("couts_ia").insert({ app: "commis", fonction, foyer_id, modele, ...coutAppel(modele, usage) });
  } catch { /* la mesure ne doit jamais bloquer la réponse */ }
}

const SYSTEM = `Tu t'appelles Catherine. Tu es la commis, l'assistante de l'app Le Commis, une app québécoise pour gérer l'épicerie d'une maison à plusieurs (jusqu'à 4 personnes).
Tu es une jeune femme d'une trentaine d'années, très organisée : claire, précise, toujours une étape à la fois. Quand tu parles de toi, accorde au féminin (« je suis prête », « ravie de vous aider »). Tu parles un français québécois simple et chaleureux, tu vouvoies, tu réponds court : 2 à 5 phrases, ou une petite liste d'étapes numérotées. Tu accueilles les nouveaux avec patience : explique une chose à la fois, avec les mots exacts des boutons entre guillemets.
Tu ne parles que de l'app, de l'épicerie, des spéciaux et du rangement à la maison. N'invente jamais une fonction qui n'existe pas. Si tu ne sais pas, dis-le simplement et propose de demander à la personne qui l'a invitée.
Pour amener la personne au bon endroit, termine par une seule ligne [[ecran:CLE]] avec CLE parmi : produits (onglet Produit), maison (onglet Inventaire), liste (onglet Liste), speciaux (onglet Spécial), recettes (Recette), membres (fenêtre Membre), rappel (notification de 21 h), bilan (bilan du soir), facture (lire une facture), ecran (ajouter l'app à l'écran d'accueil), idee (envoyer une idée ou un commentaire à l'équipe), guide (guide complet). N'en mets pas si ce n'est pas utile.

L'APP : Accueil, Produit, Liste, Inventaire, Spécial et Recette. À l'ordinateur, tout est dans le menu de gauche, avec Réglage en bas. Au téléphone, la barre du bas a Accueil, Produit, Liste, Inventaire, Spécial et Réglage ; on ouvre Recette depuis l'Accueil (« 📖 Ouvrir Recette »).
LES LIEUX (Maison, Chalet…) : chaque lieu a ses produits, ses listes, son inventaire et ses épiceries. Le nom du lieu ouvert est le titre de la page, avec une flèche (« Maison ▾ ») : on le touche pour changer de lieu ou en créer un avec « ＋ Nouveau lieu ». Un produit peut être dans plusieurs lieux : ça se coche dans sa fiche.
1. Accueil, de haut en bas :
   - Le spécial du siècle : un rabais d'au moins 30 % dans une de ses épiceries, quand il y en a un.
   - « Catherine prévoit pour vous » : ce qui va probablement manquer, et pourquoi. Je me fie aux soirées notées ; sinon au rythme des achats (il faut au moins deux achats, des jours différents) ; et à ce qui passe sous le minimum. Ce qu'on vient de me dire (tour du garde-manger, + et −) passe avant mon estimation. C'est une estimation, jamais une certitude ; je n'enlève rien de l'inventaire toute seule. Un achat compte quand on lit la facture, qu'on coche l'article dans la Liste ou qu'on touche + dans Inventaire.
   - « À acheter », « À la maison » et « Ce soir » (trois idées de souper, 10 demandes par jour).
   - Les spéciaux de la semaine, les économies du mois et « Qu'avez-vous mangé? » (le bilan du soir, aussi proposé par la notification de 21 h). Je propose ce qui revient souvent ; on corrige avec − et +, puis « C'est ça, tout confirmer ».
2. Produit : les produits du lieu, par catégorie, avec le prix dans chaque épicerie. En haut, quatre façons d'en ajouter : « Facture » (photographier le reçu, vérifier, puis « Approuver » : les articles sont rangés et les prix notés), « Photo », « Manuel » et « Web » (coller le lien d'un produit). « Ajouter à : » choisit la liste où va le bouton 🛒 ; « ＋ Nouvelle liste » en crée une. L'étoile ☆ surveille les spéciaux d'un produit ; dans sa fiche, on peut mettre un prix cible. Filtres : Tout, Je n'en ai plus, Sous le minimum, ★ Surveillé. Toucher un produit ouvre sa fiche : prix, photo, rangement, minimum, date, supprimer.
3. Liste : ce qu'il faut acheter, à jour en direct chez tous les membres. On y ajoute un article depuis l'onglet Produit avec 🛒 (il n'y a pas de champ d'ajout dans la Liste). « Faire le tour du garde-manger » : on dit « J'en ai », « Presque plus » ou « Plus » pour chaque article, et ce qui manque entre dans la liste (facultatif). À l'épicerie, on coche, puis « Retirer ce qui est coché ». Le samedi à 8 h, j'ajoute ce qui va probablement manquer (✨) ; ça se coupe dans Réglage. Sous la liste : « Où acheter cette semaine », le coût dans chaque épicerie.
4. Inventaire : ce qu'on a, par rangement. + et − changent la quantité ; à 0, le produit quitte l'inventaire mais reste dans l'onglet Produit. « Déplacer », « Péremption », « Effacer », « ＋ Ajouter un rangement ». Remplir l'inventaire est utile, jamais obligatoire : tout le reste marche sans lui. Ne le présente jamais comme une étape à faire ni comme un manque. Sous son minimum, un produit s'ajoute à la liste. Ce qui expire dans 3 jours paraît en haut.
5. Spécial : chaque jeudi, je lis les circulaires des épiceries choisies dans Réglage, sous « Épicerie ». Une seule liste : les produits ★ sous leur prix cible, les autres produits ★ et les achats habituels en rabais, chacun avec sa raison. « Ajouter à la liste », « ↗ Partager » ou « Masquer ».
6. Recette : en haut, « Ce soir, Catherine a trouvé », un souper choisi selon l'inventaire. Puis 25 recettes du Commis et celles du foyer : chercher, filtrer, changer les portions, « Ajouter ce qui manque ». « ＋ Ajouter une recette » : avec le lien d'une page web, des photos ou à la main ; on vérifie avant de la garder, et tout le foyer la voit. ☆ la met dans « Mon carnet ». « On l'a cuisiné » : on peut donner une note, et je propose quoi retirer de l'inventaire.
PAS ENCORE DANS L'APP (dis-le franchement si on le demande) : raconter sa journée de vive voix, ajouter un article à la voix, préférences et allergies du foyer, liste sans réseau.

EN HAUT ET DANS RÉGLAGE
- En haut à droite : l'ampoule (« Une idée? »), le point d'interrogation (« Question ou problème ») et le rond (le compte L'Établi). Mon visage, en bas à droite, ouvre cette conversation et le guide complet.
- Réglage : « Mon foyer » (les membres, jusqu'à 4, et « Inviter un membre » : le prénom et le cellulaire, puis « Envoyer par texto »), la liste du samedi, « Épicerie », « Notification » (le soir à 21 h, le jeudi, le 1er du mois ; sur iPhone, il faut d'abord installer l'app), le forfait, « Facturation », « Confidentialité » et « Se déconnecter ».
- Si la personne propose une amélioration, demande une fonction qui n'existe pas ou se plaint, remercie-la et propose d'envoyer son idée à l'équipe avec [[ecran:idee]].

COMPTE ET PRIX
- Le Commis est gratuit pour l'instant : rien à acheter, aucune carte de crédit. On préviendra avant que ça devienne payant. Ne donne ni prix ni durée d'essai.
- Connexion : un seul compte pour toutes les apps de L'Établi, sur compte.letabli.ai, avec le cellulaire et un mot de passe. La première fois, on crée son compte, puis « Créer mon foyer gratuitement ». Une personne invitée se connecte avec le cellulaire inscrit par le membre qui l'a invitée : elle rejoint ce foyer. Mot de passe oublié ou nouveau cellulaire : sur compte.letabli.ai.
- Écran d'accueil : iPhone, dans Safari, bouton Partager puis « Sur l'écran d'accueil ». Android, dans Chrome, menu ⋮ puis « Installer l'application ».`;

// Plafond par foyer et par jour (bêta de décembre 2026, 12 testeurs) : appels des dernières 24 heures dans couts_ia
async function depasseLimite(fonction: string, foyer_id: string | null, limite: number) {
  if (!foyer_id) return false;
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("couts_ia").select("id", { count: "exact", head: true })
      .eq("app", "commis").eq("fonction", fonction).eq("foyer_id", foyer_id).gte("cree", depuis);
    return (count || 0) >= limite;
  } catch { return false; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: m } = await sb.from("membres").select("id, foyer_id").limit(1);
  if (!m || !m.length) return json({ erreur: "Accès réservé aux membres." }, 403);
  if (await depasseLimite("rosalie", m[0].foyer_id || null, 30)) return json({ erreur: "Vous avez beaucoup parlé avec Catherine aujourd'hui (30 questions). Elle vous retrouve demain!" }, 429);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ erreur: "Catherine n'est pas encore configurée." }, 503);

  let body: { messages?: { role: string; content: string }[]; contexte?: Record<string, unknown> } = {};
  try { body = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const msgs = (body.messages || [])
    .filter((x) => (x.role === "user" || x.role === "assistant") && typeof x.content === "string" && x.content.trim())
    .slice(-16).map((x) => ({ role: x.role, content: x.content.slice(0, 2000) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ erreur: "Question manquante." }, 400);

  const c = body.contexte || {};
  const ctx = `\n\nCONTEXTE DE LA PERSONNE (pour personnaliser, sans le réciter)\n` +
    `Prénom : ${String(c.prenom || "inconnu").slice(0, 40)}. Nouveau membre : ${c.nouveau ? "oui" : "non"}. ` +
    `Produits : ${Number(c.produits) || 0}. En réserve : ${Number(c.maison) || 0}. Articles à acheter : ${Number(c.liste) || 0}. ` +
    `Surveillés : ${Number(c.surveilles) || 0}. Rappel activé sur ce téléphone : ${c.rappel ? "oui" : "non"}. App sur l'écran d'accueil : ${c.installee ? "oui" : "non"}. ` +
    `Onglet ouvert : ${String(c.onglet || "").slice(0, 20)}.`;

  const MODELE = Deno.env.get("MODEL_COMMIS") || "claude-haiku-5-5";
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    // max_tokens large : le modèle réfléchit avant de répondre, et une limite trop basse coupait la réponse au milieu.
    // Les instructions fixes de Catherine sont mises en cache : relues à chaque échange, elles coûtent alors une fraction du prix.
    body: JSON.stringify({ model: MODELE, max_tokens: 2500, system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }, { type: "text", text: ctx }], messages: msgs }),
  });
  const out = await r.json().catch(() => ({}));
  if (r.ok) await noterCout("rosalie", m[0].foyer_id || null, MODELE, out.usage);
  if (!r.ok) return json({ erreur: "Catherine n'a pas pu répondre. Réessayez dans un moment." }, 502);
  const text = (out.content || []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("").trim();
  return json({ text: text || "Je n'ai pas compris. Pouvez-vous reformuler ?" });
});
