// Le Commis : « Qu'est-ce qu'on mange ce soir? ». Trois idées de souper à partir de ce qu'on a (API Claude).
// Réservé aux membres, avec une limite par foyer et par jour. Secret requis : ANTHROPIC_API_KEY.
// Modèle : variable MODEL_SOUPERS (par défaut claude-haiku-5-5, le moins cher).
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

// Nombre de demandes permises par foyer en 24 heures (chaque demande coûte une fraction de cent).
const LIMITE_JOUR = 10;

// ---------- Coût de l'appel (table couts_ia, lue par la console). Même barème que la fonction commis.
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

// ---------- Ce que Claude doit rendre : exactement trois soupers
const Souper = z.object({
  titre: z.string().describe("Nom court du plat, en français du Québec"),
  minutes: z.number().int().describe("Temps total, préparation et cuisson"),
  portions: z.number().int(),
  pourquoi: z.string().describe("Une phrase : pourquoi ce souper convient ce soir"),
  utilise: z.array(z.string()).describe("Ingrédients de la personne que la recette utilise"),
  manque: z.array(z.string()).describe("Ce qu'il faut acheter, nom simple d'épicerie (ex. « Crème 35 % »); vide si rien ne manque"),
  etapes: z.array(z.string()).describe("Étapes courtes, de 3 à 7"),
});
const Reponse = z.object({ soupers: z.array(Souper) });

const SYSTEM = `Tu proposes des soupers à un foyer québécois, à partir de ce qu'il a déjà.
Rends exactement trois soupers différents (pas trois variantes du même plat).
- Utilise d'abord les ingrédients donnés, surtout ceux « à finir bientôt ».
- Respecte le temps disponible et le nombre de personnes.
- Suppose que la maison a les bases : sel, poivre, huile, beurre, farine, sucre, ail, oignon, épices courantes. Ne les mets pas dans « manque ».
- « manque » : seulement ce qu'il faut vraiment acheter, au plus 4 articles, avec des noms d'épicerie simples.
- Au moins un des trois soupers ne demande rien à acheter si c'est possible.
- Plats simples de tous les jours, en français du Québec, sans anglicismes. Étapes courtes et claires.
- Si la demande n'a rien à voir avec un repas, propose quand même trois soupers simples et faciles.`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: m } = await sb.from("membres").select("id, foyer_id").limit(1);
  if (!m || !m.length) return json({ erreur: "Accès réservé aux membres." }, 403);
  const foyer_id: string | null = m[0].foyer_id || null;
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ erreur: "Les idées de souper ne sont pas encore configurées." }, 503);

  let body: { personnes?: number; minutes?: number; ingredients?: string; a_finir?: string[] } = {};
  try { body = await req.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  const personnes = Math.min(12, Math.max(1, Math.round(Number(body.personnes) || 2)));
  const minutes = Math.min(180, Math.max(10, Math.round(Number(body.minutes) || 30)));
  const ingredients = String(body.ingredients || "").replace(/\s+/g, " ").trim().slice(0, 1500);
  const aFinir = (Array.isArray(body.a_finir) ? body.a_finir : []).map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 20);
  if (!ingredients && !aFinir.length) return json({ erreur: "Écrivez quelques ingrédients que vous avez." }, 400);

  // Limite par foyer : on compte les demandes des dernières 24 heures dans couts_ia
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  if (foyer_id) {
    const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("couts_ia").select("id", { count: "exact", head: true })
      .eq("app", "commis").eq("fonction", "soupers").eq("foyer_id", foyer_id).gte("cree", depuis);
    if ((count || 0) >= LIMITE_JOUR) return json({ erreur: `Vous avez demandé ${LIMITE_JOUR} fois des idées de souper aujourd'hui. Revenez demain!` }, 429);
  }

  const demande = `Nous sommes ${personnes} personne${personnes > 1 ? "s" : ""} et nous avons environ ${minutes} minutes.\n` +
    (aFinir.length ? `À finir bientôt : ${aFinir.join(", ")}.\n` : "") +
    (ingredients ? `Nous avons aussi : ${ingredients}` : "");

  const MODELE = Deno.env.get("MODEL_SOUPERS") || "claude-haiku-5-5";
  const client = new Anthropic({ apiKey: key });
  try {
    const r = await client.messages.parse({
      model: MODELE,
      max_tokens: 8000,
      output_config: { effort: "low", format: zodOutputFormat(Reponse) },
      system: SYSTEM,
      messages: [{ role: "user", content: demande }],
    });
    try { await admin.from("couts_ia").insert({ app: "commis", fonction: "soupers", foyer_id, modele: MODELE, ...coutAppel(MODELE, r.usage) }); }
    catch { /* la mesure ne doit jamais bloquer la réponse */ }
    if (r.stop_reason === "refusal" || !r.parsed_output) return json({ erreur: "Pas d'idée cette fois. Changez un peu vos ingrédients et réessayez." }, 502);
    const soupers = r.parsed_output.soupers.slice(0, 3).map((s) => ({
      ...s,
      utilise: s.utilise.slice(0, 15), manque: s.manque.slice(0, 6), etapes: s.etapes.slice(0, 10),
    }));
    return json({ soupers });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ erreur: "Beaucoup de demandes en ce moment. Réessayez dans une minute." }, 503);
    if (e instanceof Anthropic.APIError) { console.error("soupers", e.status, e.message); return json({ erreur: "Pas de réponse pour l'instant. Réessayez dans un moment." }, 502); }
    console.error("soupers", e);
    return json({ erreur: "Pas de réponse pour l'instant. Réessayez dans un moment." }, 502);
  }
});
