// Bouton de partage « L'Établi » : le raccourci Apple (menu Partager de l'iPhone et de l'iPad) envoie ici un lien, un texte ou une image.
// La trouvaille suit exactement le même chemin qu'un courriel à trouvailles@letabli.ai (même rangement par app, mêmes doublons, même titre).
// Appelée sans jeton Supabase (verify_jwt = false) : elle exige la clé créée dans la console (La Vigie › Trouvailles), dont on ne garde
// que l'empreinte, et que la console peut annuler. La réponse est une phrase courte : le raccourci l'affiche telle quelle.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { recevoirTrouvaille } from "../courriel-recu/trouvailles.ts";

const MAX = 15 * 1024 * 1024;
const phrase = (texte: string, statut = 200) => new Response(texte, { status: statut, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
export const empreinte = async (cle: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cle)))].map((o) => o.toString(16).padStart(2, "0")).join("");

type Piece = { filename: string; mimeType: string; content: Uint8Array };

// Ce que le raccourci envoie : un formulaire (champs « lien », « texte », « note », et des fichiers) ou du JSON { lien, texte, note }
async function lire(req: Request) {
  const morceaux: string[] = [], pieces: Piece[] = [];
  let note = "";
  const ajouter = (v: unknown) => { const s = String(v ?? "").trim(); if (s && !morceaux.includes(s)) morceaux.push(s.slice(0, 20000)); };
  const type = req.headers.get("content-type") || "";
  if (/multipart\/form-data|application\/x-www-form-urlencoded/i.test(type)) {
    const f = await req.formData();
    for (const [cle, v] of f.entries()) {
      if (typeof v === "string") { if (cle === "note") note = v.trim(); else ajouter(v); continue; }
      const octets = new Uint8Array(await v.arrayBuffer());
      const t = (v.type || "").toLowerCase();
      // Un fichier texte (un lien partagé arrive parfois ainsi) est lu comme du texte
      if (/^text\//.test(t) || /\.(txt|url|webloc)$/i.test(v.name || "")) { ajouter(new TextDecoder().decode(octets.slice(0, 100_000)).replace(/<[^>]+>/g, " ")); continue; }
      if (octets.length) pieces.push({ filename: v.name || "image", mimeType: t || "application/octet-stream", content: octets });
    }
  } else {
    const j = await req.json().catch(() => ({})) as Record<string, unknown>;
    ajouter(j.lien); ajouter(j.texte); note = String(j.note || "").trim();
  }
  // Une image partagée arrive aussi comme son nom de fichier (« IMG_0001.jpeg ») : ce nom n'est pas un texte
  const noms = new Set(pieces.map((p) => p.filename.trim()));
  // La note de Francois d'abord, puis ce qui a été partagé
  const texte = [note.slice(0, 4000), ...morceaux.filter((m) => !noms.has(m))].filter(Boolean).join("\n\n");
  return { texte, pieces };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return phrase("Méthode non permise.", 405);
  const cle = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!/^etabli_[A-Za-z0-9_-]{30,80}$/.test(cle)) return phrase("Clé absente ou invalide : recopiez-la depuis la console (La Vigie › Trouvailles).", 401);
  if (Number(req.headers.get("content-length") || 0) > MAX) return phrase("Trop gros : 15 Mo au plus.", 413);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: k } = await admin.from("console_cles_partage").select("id, admin").eq("empreinte", await empreinte(cle)).is("annulee", null).maybeSingle();
  if (!k) return phrase("Cette clé a été annulée : créez-en une nouvelle dans la console (La Vigie › Trouvailles).", 401);
  // La clé appartient toujours à un compte de la console avec plein accès
  const { data: qui } = await admin.from("console_admins").select("role").eq("user_id", k.admin).maybeSingle();
  if (!qui || !["proprio", "gestion"].includes(String(qui.role))) return phrase("Ce compte n'a plus accès à la console.", 403);
  const { data: u } = await admin.auth.admin.getUserById(k.admin);
  const de = String(u?.user?.email || "").toLowerCase();
  if (!de) return phrase("Compte introuvable.", 403);

  let lu;
  try { lu = await lire(req); } catch (e) { console.error("Partage : envoi illisible", String((e as Error)?.message || e)); return phrase("Envoi illisible.", 400); }
  if (!lu.texte && !lu.pieces.length) return phrase("Rien à envoyer : partagez un lien, un texte ou une image.", 400);
  if (lu.pieces.reduce((n, p) => n + p.content.length, 0) > MAX) return phrase("Trop gros : 15 Mo au plus.", 413);

  await admin.from("console_cles_partage").update({ utilisee: new Date().toISOString() }).eq("id", k.id);
  try {
    const r = await recevoirTrouvaille(admin, { subject: "", text: lu.texte, html: "", attachments: lu.pieces, messageId: null, headers: [] }, de, lu.texte, { permis: true }) as Record<string, unknown>;
    if (r.deja) return phrase("Déjà reçue : votre note, s'il y en a une, s'ajoute à la première.");
    return phrase("Trouvaille envoyée à L'Établi ✓");
  } catch (e) {
    console.error("Partage :", String((e as Error)?.message || e));
    return phrase("La trouvaille n'a pas pu être rangée. Réessayez dans un moment.", 500);
  }
});
