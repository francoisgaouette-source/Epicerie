// Ajouter au Commis par courriel (Francois, 18 décembre 2026) : ajouter@lecommis.ai (vraie base) et ajouter-beta@lecommis.ai (base d'essai).
// Le Worker Cloudflare (worker/index.js, email) transmet le message brut ici, avec le secret AJOUT_SECRET.
// Catherine lit le message (texte, photos, et pièces jointes Excel, CSV, texte ou PDF) et le classe :
//   * une liste d'épicerie : les articles attendent l'accord du foyer (ajouts_attente, carte en haut de Liste), puis vont dans la liste nommée dans l'objet, sinon la première;
//   * une ou plusieurs recettes (dans le même courriel aussi) : elles partent dans la console, Catalogue du Commis, étape « Reçu » (Francois la publie pour tous les foyers).
// L'expéditeur doit être membre d'un foyer actif, et le message vraiment de lui (DKIM ou DMARC, comme trouvailles@letabli.ai).
// Retour : { ok, type, reponse: { sujet, texte } } que le Worker renvoie par courriel (vraie base seulement), ou { ignore: raison }.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import PostalMime from "npm:postal-mime@4.2.1";
import * as XLSX from "npm:xlsx@0.18.5";

const MODELE = "claude-haiku-5-5";
const PRIX = [0.10, 0.50]; // $ US par million de jetons (entrée, sortie)
const LIMITE_JOUR = 20;     // courriels lus par foyer et par jour
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

async function memeSecret(a: string | null, b: string | undefined) {
  if (!a || !b) return false;
  const h = async (x: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
// Gmail : les points et le « +… » ne comptent pas
function memeBoite(adresse: string) {
  let [local, dom] = String(adresse || "").trim().toLowerCase().split("@");
  if (dom === "googlemail.com") dom = "gmail.com";
  if (dom === "gmail.com") local = (local || "").split("+")[0].replace(/\./g, "");
  return `${local}@${dom}`;
}
// Le premier en-tête d'authentification est celui de Cloudflare (un en-tête écrit par l'expéditeur serait plus bas)
function authentifie(de: string, entetes: { key: string; value: string }[]) {
  const d = (de.split("@")[1] || "").replace(/\./g, "\\.");
  if (!d) return false;
  const auth = entetes.find((h) => h.key === "arc-authentication-results" || h.key === "authentication-results")?.value || "";
  return new RegExp(`dkim=pass[^;]*header\\.(d=|i=[^;\\s]*@)${d}\\b`, "i").test(auth) || new RegExp(`dmarc=pass[^;]*header\\.from=${d}\\b`, "i").test(auth);
}
const texteDe = (html: string) => html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
// La partie citée d'une réponse (« Le … a écrit : », « > … ») ne compte pas
const sansCitation = (t: string) => t.split(/\n(?:Le .{5,120} a écrit\s?:|On .{5,120} wrote:|-{2,} ?Message d'origine|-{2,} ?Original Message)/i)[0].split("\n").filter((l) => !/^\s*>/.test(l)).join("\n").trim();
const plat = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ erreur: "Méthode non permise" }, 405);
  if (!(await memeSecret(req.headers.get("X-Ajout-Secret"), Deno.env.get("AJOUT_SECRET")))) return json({ erreur: "Refusé" }, 403);
  const brut = new Uint8Array(await req.arrayBuffer());
  if (!brut.length || brut.length > 12 * 1024 * 1024) return json({ ignore: "message vide ou trop gros" });
  // deno-lint-ignore no-explicit-any
  let m: any;
  try { m = await PostalMime.parse(brut); } catch { return json({ ignore: "message illisible" }); }
  const de = String(m.from?.address || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(de)) return json({ ignore: "expéditeur invalide" });
  if (!authentifie(de, m.headers || [])) return json({ ignore: "message non authentifié" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  // Le membre : même boîte de courriel (pour Gmail, sans les points ni le « +… »)
  const domaine = de.split("@")[1];
  const { data: cands } = await admin.from("membres").select("foyer_id, nom, email").ilike("email", `%@${domaine === "googlemail.com" ? "gmail.com" : domaine}`).limit(500);
  const membre = (cands || []).find((x) => memeBoite(x.email) === memeBoite(de));
  if (!membre) return json({ ignore: "pas membre d'un foyer" });
  const { data: foyer } = await admin.from("foyers").select("id, nom, essai_fin, paye_jusqua").eq("id", membre.foyer_id).maybeSingle();
  const actif = foyer && [foyer.essai_fin, foyer.paye_jusqua].some((d) => d && new Date(d).getTime() > Date.now());
  if (!actif) return json({ ok: false, reponse: { sujet: "Le Commis : rien n'a été ajouté", texte: "Votre foyer n'est plus actif dans Le Commis : rien n'a été ajouté." } });

  const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("couts_ia").select("id", { count: "exact", head: true }).eq("app", "commis").eq("fonction", "ajout-courriel").eq("foyer_id", foyer.id).gte("cree", depuis);
  if ((count || 0) >= LIMITE_JOUR) return json({ ok: false, reponse: { sujet: "Le Commis : on se reparle demain", texte: `Catherine a déjà lu ${LIMITE_JOUR} courriels de votre foyer aujourd'hui. Renvoyez celui-ci demain.` } });

  const sujet = String(m.subject || "").replace(/^\s*((re|tr|fwd?)\s*:\s*)+/i, "").trim().slice(0, 200);
  const texte = sansCitation(m.text && m.text.trim() ? m.text : m.html ? texteDe(m.html) : "").slice(0, 20000);
  // deno-lint-ignore no-explicit-any
  const images = (m.attachments || []).filter((p: any) => /^image\/(jpeg|png|webp|gif)$/i.test(p.mimeType || "") && (p.content?.byteLength || 0) < 5e6).slice(0, 3);
  // Les pièces jointes : un tableur (Excel, CSV) ou un texte devient du texte; un PDF est lu tel quel par Catherine
  // deno-lint-ignore no-explicit-any
  const nomPj = (p: any) => String(p.filename || "").toLowerCase(), typePj = (p: any) => String(p.mimeType || "").toLowerCase();
  let pieces = "";
  // deno-lint-ignore no-explicit-any
  for (const p of (m.attachments || []).slice(0, 5) as any[]) {
    const taille = p.content?.byteLength || 0; if (!taille || taille > 5e6) continue;
    try {
      if (/\.(xlsx|xlsm|xls|ods)$/.test(nomPj(p)) || /spreadsheet|ms-excel/.test(typePj(p))) {
        const classeur = XLSX.read(new Uint8Array(p.content), { type: "array" });
        for (const f of classeur.SheetNames.slice(0, 5)) pieces += `\n\n[${p.filename || "tableur"} : ${f}]\n` + XLSX.utils.sheet_to_csv(classeur.Sheets[f], { blankrows: false });
      } else if (/\.(csv|txt)$/.test(nomPj(p)) || /^text\/(csv|plain)/.test(typePj(p))) {
        pieces += `\n\n[${p.filename || "texte"}]\n` + new TextDecoder().decode(p.content);
      }
    } catch (e) { console.error("pièce jointe illisible", (e as Error).message); }
  }
  pieces = pieces.slice(0, 20000);
  // deno-lint-ignore no-explicit-any
  const pdfs = (m.attachments || []).filter((p: any) => (/\.pdf$/.test(nomPj(p)) || typePj(p) === "application/pdf") && (p.content?.byteLength || 0) < 5e6).slice(0, 2);
  if (!texte && !sujet && !images.length && !pieces && !pdfs.length) return json({ ok: false, reponse: { sujet: "Le Commis : message vide", texte: "Votre message était vide : rien n'a été ajouté." } });

  const [{ data: listes }, { data: produits }] = await Promise.all([
    admin.from("listes").select("id, nom, ordre").eq("foyer_id", foyer.id).order("ordre"),
    admin.from("produits").select("nom").eq("foyer_id", foyer.id).limit(400),
  ]);
  const consigne = `Tu es Catherine, la commis d'épicerie de l'app Le Commis (Québec). Un membre du foyer t'écrit par courriel.
Le message peut contenir une liste d'épicerie, une ou plusieurs recettes, les deux, ou rien de ça. Le texte et les pièces jointes (tableur, PDF, photos) comptent autant. La signature du courriel (nom, titres, coordonnées) ne compte pas.
- Articles à acheter (une liste, même d'un seul article, une photo de liste écrite à la main, un tableur) : pour chacun, "nom" court au singulier, avec la majuscule (ex. « Lait 2 % », « Œufs »), et "qte" seulement si le message la donne (« 2 », « 1 kg »), sinon "". Dans un tableur, ignore les titres, les totaux et les colonnes de prix. Si un article correspond à un produit déjà connu du foyer, reprends exactement son nom. Produits connus : ${(produits || []).map((p) => p.nom).slice(0, 300).join(" | ") || "(aucun)"}.
- Recettes (ingrédients et étapes, ou le lien d'une page de recette) : une entrée par recette, avec "titre", "lien" (la page web si le message en donne une, sinon "") et "texte" : la recette telle que reçue (ingrédients avec quantités, puis étapes), sans rien inventer.
Les ingrédients d'une recette ne sont pas des articles à acheter, sauf s'ils sont aussi dans une liste d'épicerie.
Réponds seulement en JSON : {"articles":[{"nom":"","qte":""}],"recettes":[{"titre":"","lien":"","texte":""}]}`;
  // deno-lint-ignore no-explicit-any
  const contenu: any[] = images.map((p: any) => ({ type: "image", source: { type: "base64", media_type: p.mimeType.toLowerCase(), data: b64(p.content) } }));
  // deno-lint-ignore no-explicit-any
  for (const p of pdfs as any[]) contenu.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64(p.content) } });
  contenu.push({ type: "text", text: `Objet : ${sujet || "(aucun)"}\n\n${texte || "(seulement des pièces jointes)"}${pieces ? `\n\nPièces jointes :${pieces}` : ""}` });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODELE, max_tokens: 16000, system: consigne, messages: [{ role: "user", content: contenu }] }),
  });
  if (!r.ok) { console.error("Claude", r.status, (await r.text()).slice(0, 300)); return json({ erreur: "Catherine n'a pas pu lire le message" }, 502); }
  const rep = await r.json();
  const e = rep.usage?.input_tokens || 0, s = rep.usage?.output_tokens || 0;
  await admin.from("couts_ia").insert({ app: "commis", fonction: "ajout-courriel", foyer_id: foyer.id, modele: MODELE, entree: e, sortie: s, cout_usd: (e * PRIX[0] + s * PRIX[1]) / 1e6 });
  // deno-lint-ignore no-explicit-any
  let lu: any = {};
  try { const t = (rep.content || []).map((c: { text?: string }) => c.text || "").join(""); lu = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { lu = { type: "autre" }; }

  const articles = (Array.isArray(lu.articles) ? lu.articles : []).slice(0, 120)
    .map((a: { nom?: unknown; qte?: unknown }) => ({ nom: String(a?.nom || "").trim().slice(0, 80), qte: String(a?.qte || "").trim().slice(0, 30) })).filter((a: { nom: string }) => a.nom);
  const recettes = (Array.isArray(lu.recettes) ? lu.recettes : []).slice(0, 10)
    .map((r: { titre?: unknown; lien?: unknown; texte?: unknown }) => ({ titre: String(r?.titre || "").trim().slice(0, 120), lien: String(r?.lien || "").trim(), texte: String(r?.texte || "").trim() }))
    .filter((r: { titre: string; lien: string; texte: string }) => r.titre || r.lien);
  console.log("ajout-courriel", articles.length, "articles", recettes.length, "recettes", rep.stop_reason);
  if (!articles.length && !recettes.length) {
    return json({ ok: false, type: "autre", reponse: { sujet: "Le Commis : rien n'a été ajouté", texte: "Catherine n'a trouvé ni liste d'épicerie ni recette dans votre message. Écrivez les articles un par ligne (« lait », « 2 pains »), joignez votre liste (Excel, PDF, photo) ou envoyez une recette." } });
  }
  const par = String(membre.nom || "").trim() || "Courriel";
  // Les recettes : dans la console (Catalogue du Commis, « Reçu »)
  if (recettes.length) {
    const { error } = await admin.from("recettes_circuit").insert(recettes.map((r: { titre: string; lien: string; texte: string }) => ({
      nom: r.titre || "Recette", site: /^https?:\/\//i.test(r.lien) ? r.lien.slice(0, 1000) : null,
      texte: (r.texte || (recettes.length === 1 ? texte : "")).slice(0, 20000) || null, de, foyer_id: foyer.id, etape: "recu" })));
    if (error) { console.error(error); return json({ erreur: "Écriture impossible" }, 500); }
  }
  // Les articles : ils attendent l'accord du foyer (carte « Reçu par courriel » en haut de Liste), dans la liste nommée dans l'objet, sinon la première
  const liste = (listes || []).find((l) => sujet && plat(sujet).includes(plat(l.nom))) || (listes || [])[0];
  if (articles.length) {
    const { error } = await admin.from("ajouts_attente").insert({ foyer_id: foyer.id, liste_id: liste?.id || null, de, par, sujet: sujet || null, articles,
      recettes: recettes.map((r: { titre: string }) => r.titre || "Recette") });
    if (error) { console.error(error); return json({ erreur: "Écriture impossible" }, 500); }
  }
  const morceaux = [
    articles.length ? `${articles.length} article${articles.length > 1 ? "s" : ""} attend${articles.length > 1 ? "ent" : ""} votre accord dans l'app (Liste, en haut) avant d'aller dans « ${liste?.nom || "votre liste"} ».` : "",
    recettes.length ? `${recettes.length > 1 ? `${recettes.length} recettes reçues` : `« ${recettes[0].titre || "La recette"} » est reçue`} : l'équipe du Commis les relit, puis elles paraîtront dans Recette, pour tous les foyers.\n${recettes.map((r: { titre: string }) => `- ${r.titre || "Recette"}`).join("\n")}` : "",
  ].filter(Boolean);
  return json({ ok: true, type: articles.length && recettes.length ? "les deux" : articles.length ? "liste" : "recette", reponse: {
    sujet: `Le Commis : ${[articles.length ? `${articles.length} article${articles.length > 1 ? "s" : ""} à approuver` : "", recettes.length ? `${recettes.length} recette${recettes.length > 1 ? "s" : ""} reçue${recettes.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}`,
    texte: morceaux.join("\n\n") } });
});

function b64(buf: ArrayBuffer | Uint8Array) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
