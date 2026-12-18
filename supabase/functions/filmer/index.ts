// Le Commis : « Filmer mon garde-manger » (bêta, décision de Francois du 13 décembre 2026).
// L'app extrait elle-même quelques images d'une courte vidéo (ou prend 1 à 5 photos) : la vidéo ne quitte jamais le téléphone.
// Ici, Claude (vision) lit ces images et rend ce qu'il reconnaît, avec un niveau de confiance. Rien n'est gardé : les images
// ne sont ni enregistrées ni journalisées; seul le coût de l'appel est noté (couts_ia, fonction « filmer »).
// Réservé aux membres, limite par foyer et par jour. Secret requis : ANTHROPIC_API_KEY. Modèle : MODEL_FILMER (Haiku par défaut).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1.16.0";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk@1.16.0/helpers/zod";
import { z } from "npm:zod@4.6.7";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const LIMITE_JOUR = 5;          // lectures par foyer en 24 heures
const MAX_IMAGES = 10;
const MAX_OCTETS = 900_000;     // par image (base64), l'app envoie des JPEG d'environ 1000 px
const CATS = ["Fruits et légumes", "Viandes et poissons", "Produits laitiers et œufs", "Boulangerie", "Épicerie sèche",
  "Surgelés", "Boissons", "Collations", "Hygiène et beauté", "Entretien ménager", "Autre"];
const RANGEMENTS: Record<string, string> = { frigo: "un réfrigérateur", congelateur: "un congélateur", garde_manger: "un garde-manger ou une armoire", tiroir: "un tiroir" };

const PRIX: Record<string, number[]> = {
  "claude-haiku-5-5": [0.10, 0.50, 0.125, 0.01],
  "claude-haiku-5-5+": [0.50, 2.50, 0.625, 0.05],
  "claude-sonnet-5-5": [2, 10, 2.5, 0.10],
  "claude-opus-5-5": [4, 20, 5, 0.20],
};
// deno-lint-ignore no-explicit-any
function coutAppel(modele: string, u: any) {
  const e = u?.input_tokens || 0, s = u?.output_tokens || 0, ce = u?.cache_creation_input_tokens || 0, cl = u?.cache_read_input_tokens || 0;
  const long = modele.startsWith("claude-haiku-5-5") && e + ce + cl > 100_000;
  const p = PRIX[long ? "claude-haiku-5-5+" : modele] || PRIX["claude-sonnet-5-5"];
  return { entree: e, sortie: s, cache_ecrit: ce, cache_lu: cl, recherches: 0, cout_usd: (e * p[0] + s * p[1] + ce * p[2] + cl * p[3]) / 1e6 };
}

const Article = z.object({
  nom: z.string().describe("Nom court en français du Québec, comme sur une liste d'épicerie, avec la marque seulement si elle est lisible (ex. « Ketchup Heinz »)"),
  categorie: z.enum(CATS as [string, ...string[]]),
  quantite: z.number().int().describe("Nombre de contenants distincts visibles de cet article (1 si un seul)"),
  confiance: z.enum(["sure", "a_confirmer"]).describe("sure : bien visible et lisible; a_confirmer : partiellement caché, flou ou deviné à la forme"),
  deja: z.string().describe("Si l'article correspond à un nom de la liste « déjà noté », ce nom exact; sinon chaîne vide"),
});
const Reponse = z.object({ articles: z.array(Article), remarque: z.string().describe("Une phrase courte si les images sont floues, sombres ou ne montrent pas d'aliments; sinon chaîne vide") });

const SYSTEM = `Tu fais l'inventaire d'un rangement de cuisine québécois à partir de quelques images tirées d'une courte vidéo.
- Les images se chevauchent : un même article vu sur plusieurs images ne compte qu'une fois.
- Nomme seulement ce que tu vois vraiment. N'invente jamais un article caché ou une marque illisible.
- Un contenant sans étiquette lisible : nomme ce qu'on voit (ex. « Pot de sauce maison ») et mets « a_confirmer ».
- Ignore ce qui n'est pas de l'épicerie (vaisselle, électroménager, mains, étagères vides).
- Noms simples, au singulier sauf l'usage (« Œufs », « Pâtes »), en français du Québec, sans anglicismes.
- Au plus 60 articles.`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: m } = await sb.from("membres").select("id, foyer_id").limit(1);
  if (!m || !m.length) return json({ erreur: "Accès réservé aux membres." }, 403);
  const foyer_id: string | null = m[0].foyer_id || null;
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ erreur: "La lecture des vidéos n'est pas encore configurée." }, 503);

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const images: string[] = (Array.isArray(body.images) ? body.images : []).map((x: unknown) => String(x || "").replace(/^data:[^,]+,/, ""))
    .filter((x: string) => x.length > 100 && x.length <= MAX_OCTETS).slice(0, MAX_IMAGES);
  if (!images.length) return json({ erreur: "Aucune image lisible. Refilmez quelques secondes, bien éclairé." }, 400);
  const rangement = RANGEMENTS[String(body.rangement || "")] || "un rangement de cuisine";
  const deja = (Array.isArray(body.deja) ? body.deja : []).map((x: unknown) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 150);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  if (foyer_id) {
    const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("couts_ia").select("id", { count: "exact", head: true })
      .eq("app", "commis").eq("fonction", "filmer").eq("foyer_id", foyer_id).gte("cree", depuis);
    if ((count || 0) >= LIMITE_JOUR) return json({ erreur: `Vous avez filmé ${LIMITE_JOUR} fois aujourd'hui. Revenez demain!` }, 429);
  }

  // Dans la base d'essai seulement : on peut choisir le modèle, pour comparer pendant la preuve de concept
  const essai = (Deno.env.get("SUPABASE_URL") || "").includes("ziexohcbdaisjosfqxwi");
  const MODELE = (essai && ["claude-haiku-5-5", "claude-sonnet-5-5"].includes(body.modele) ? body.modele : "") || Deno.env.get("MODEL_FILMER") || "claude-haiku-5-5";
  const client = new Anthropic({ apiKey: key });
  const t0 = Date.now();
  try {
    const r = await client.messages.parse({
      model: MODELE,
      max_tokens: 8000,
      output_config: { effort: "low", format: zodOutputFormat(Reponse) },
      system: SYSTEM,
      messages: [{ role: "user", content: [
        ...images.map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
        { type: "text" as const, text: `Ces ${images.length} images viennent d'${rangement}.` +
          (deja.length ? `\nDéjà noté dans ce foyer : ${deja.join(", ")}.` : "") + `\nDonne la liste des articles que tu reconnais.` },
      ] }],
    });
    const cout = coutAppel(MODELE, r.usage);
    try { await admin.from("couts_ia").insert({ app: "commis", fonction: "filmer", foyer_id, modele: MODELE, ...cout }); }
    catch { /* la mesure ne doit jamais bloquer */ }
    if (r.stop_reason === "refusal" || !r.parsed_output) return json({ erreur: "Catherine n'a pas pu lire ces images. Réessayez avec plus de lumière." }, 502);
    const vus = new Set<string>();
    const articles = r.parsed_output.articles.filter((a) => {
      const k = a.nom.trim().toLowerCase(); if (!k || vus.has(k)) return false; vus.add(k); return true;
    }).slice(0, 60).map((a) => ({ ...a, nom: a.nom.trim().slice(0, 80), quantite: Math.min(20, Math.max(1, a.quantite || 1)),
      deja: deja.includes(a.deja) ? a.deja : "" }));
    return json({ articles, remarque: r.parsed_output.remarque || "", images: images.length, secondes: Math.round((Date.now() - t0) / 100) / 10,
      ...(essai ? { modele: MODELE, cout_usd: cout.cout_usd } : {}) });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ erreur: "Beaucoup de demandes en ce moment. Réessayez dans une minute." }, 503);
    if (e instanceof Anthropic.APIError) { console.error("filmer", e.status, e.message); return json({ erreur: "Pas de réponse pour l'instant. Réessayez dans un moment." }, 502); }
    console.error("filmer", e);
    return json({ erreur: "Pas de réponse pour l'instant. Réessayez dans un moment." }, 502);
  }
});
