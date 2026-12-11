// Trouvailles de la console : ce que Francois envoie à trouvailles@letabli.ai (écrit par la fonction « courriel-recu »).
// Lecture (avec des liens signés d'une heure vers les images du stockage privé), app, statut, déplacement et effacement.
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS = ["nouvelle", "utilisee", "ecartee"];
const ETAPES_TEXTE = ["recu", "banque", "creation", "produit", "publie", "attente", "ecarte"];
const DESTINATIONS = ["animation", "texte", "amelioration"];
// Une découverte donne au plus une idée et un texte : message_id est unique dans la table, donc un double clic n'en crée pas deux
const VIGIE = /^vigie:([0-9a-f-]{36}):(idee|texte|nouvelle)$/;
type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;
type Piece = { nom: string; type: string; taille: number; chemin: string; apercu?: boolean; url?: string };

export async function listeTrouvailles(admin: SupabaseClient) {
  const { data, error } = await admin.from("console_trouvailles")
    .select("id, cree, app, aiguillage, raison, titre, texte, liens, pieces, statut, de, destination, etape, contenu, message_id")
    .order("cree", { ascending: false }).limit(300);
  if (error) throw new Refus(error.message, 500);
  // « vigie » : la découverte de La Vigie d'où vient cette ligne (le message_id d'un courriel ne sort jamais d'ici)
  const lignes = (data || []).map(({ message_id, ...t }) => ({ ...t, vigie: VIGIE.exec(message_id || "")?.[1] || undefined, vigie_sorte: VIGIE.exec(message_id || "")?.[2] }));
  const chemins = lignes.flatMap((t) => ((t.pieces || []) as Piece[]).map((p) => p.chemin)).filter(Boolean);
  if (chemins.length) {
    const { data: signes } = await admin.storage.from("trouvailles").createSignedUrls(chemins, 3600);
    const url = new Map((signes || []).filter((s) => s.signedUrl && s.path).map((s) => [s.path as string, s.signedUrl]));
    for (const t of lignes) for (const p of (t.pieces || []) as Piece[]) p.url = url.get(p.chemin) || "";
  }
  return lignes;
}

// La Vigie › « On en fait quoi ? » : une découverte pertinente devient une idée (Messages › Trouvailles) ou un texte (Contenu › Textes).
// Son contenu vient du web : il est relu dans la base, gardé comme du texte simple et jamais exécuté.
async function depuisVigie(b: Record<string, unknown>, admin: SupabaseClient, noter: Noter, jeton: string) {
  const decouverte = String(b.decouverte || "").toLowerCase(), sorte = String(b.sorte || ""), app = sorte === "nouvelle" ? "nouvelle" : String(b.app || "");
  if (!UUID.test(decouverte)) throw new Refus("Découverte invalide.");
  if (!["idee", "texte", "nouvelle"].includes(sorte)) throw new Refus("Choix invalide.");
  if (!/^[a-z]{2,20}$/.test(app)) throw new Refus("App invalide.");
  // Appelée au nom de la personne : la base refuse si elle n'a pas le droit d'écrire dans cet espace
  const elle = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${jeton}` } } });
  const { error: refus } = await elle.rpc("vigie_decouverte_statut", { p_id: decouverte, p_statut: "pertinent" });
  if (refus) throw new Refus("Cette découverte n'est pas accessible.", 403);
  const { data: d } = await admin.from("vigie_decouvertes").select("titre, resume, raison, url, extrait, incertitude, demo").eq("id", decouverte).single();
  if (!d) throw new Refus("Découverte introuvable.", 404);
  const titre = ((d.demo ? "Démonstration : " : "") + d.titre).slice(0, 200), cle = `vigie:${decouverte}:${sorte}`;
  const texte = [d.resume, d.raison && `Pourquoi : ${d.raison}`, d.extrait && `Extrait : ${d.extrait}`, d.incertitude && `Incertitude : ${d.incertitude}`].filter(Boolean).join("\n\n").slice(0, 4000);
  const cols = "id, cree, app, aiguillage, raison, titre, texte, liens, pieces, statut, de, destination, etape, contenu";
  const { data, error } = await admin.from("console_trouvailles")
    .insert({ app, aiguillage: "manuel", titre, texte, raison: d.raison, liens: d.url ? [{ url: d.url, titre: d.titre }] : [], de: "La Vigie", message_id: cle, ...(sorte === "texte" ? { destination: "texte", etape: "recu" } : sorte === "nouvelle" ? { destination: "amelioration", etape: "recu" } : {}) })
    .select(cols).single();
  if (error && error.code !== "23505") throw new Refus(error.message, 500);
  const ligne = data || (await admin.from("console_trouvailles").select(cols).eq("message_id", cle).single()).data;
  if (!ligne) throw new Refus("La ligne n'a pas pu être relue.", 500);
  if (data) await noter(app, titre, { geste: "depuis_vigie", sorte, decouverte });
  return { ok: true, cree: !!data, trouvaille: { ...ligne, vigie: decouverte, vigie_sorte: sorte } };
}

export async function actionTrouvaille(action: string, b: Record<string, unknown>, admin: SupabaseClient, noter: Noter, jeton: string) {
  if (action === "trouvaille.vigie") return depuisVigie(b, admin, noter, jeton);
  // Contenu › Textes : une idée ajoutée à la main dans la console
  if (action === "trouvaille.texte_ajouter") {
    const titre = String(b.titre || "").trim().slice(0, 200), app = String(b.app || "aclasser");
    if (!titre) throw new Refus("Le titre manque.");
    if (!/^[a-z]{2,20}$/.test(app)) throw new Refus("App invalide.");
    const { data, error } = await admin.from("console_trouvailles")
      .insert({ app, aiguillage: "manuel", titre, texte: String(b.texte || "").trim().slice(0, 4000), de: "console", destination: "texte", etape: "recu" })
      .select("id, cree, app, aiguillage, raison, titre, texte, liens, pieces, statut, de, destination, etape, contenu").single();
    if (error) throw new Refus(error.message, 500);
    await noter(app, titre, { geste: "texte_ajoute" });
    return { ok: true, texte: data };
  }
  // Contenu › Nouvelles apps : une idée d'app, en une phrase (app « nouvelle », jamais montrée avec les autres trouvailles)
  if (action === "trouvaille.nouvelle_ajouter") {
    const titre = String(b.titre || "").trim().slice(0, 200);
    if (!titre) throw new Refus("Écrivez l'idée.");
    const { data, error } = await admin.from("console_trouvailles").insert({ app: "nouvelle", aiguillage: "manuel", titre, de: "console", destination: "amelioration", etape: "recu" })
      .select("id, cree, app, aiguillage, raison, titre, texte, liens, pieces, statut, de, destination, etape, contenu").single();
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", titre, { geste: "nouvelle_app_ajoutee" });
    return { ok: true, idee: data };
  }
  const id = String(b.id || ""); if (!UUID.test(id)) throw new Refus("Trouvaille invalide.");
  // L'étape choisie par Francois, ou l'app devenue réelle (gardée dans « contenu » : « app:<clé> »)
  if (action === "trouvaille.nouvelle") {
    const maj: Record<string, unknown> = { maj: new Date().toISOString() };
    if (b.etape !== undefined) { if (!["recu", "banque", "creation", "produit", "ecarte"].includes(String(b.etape))) throw new Refus("Étape invalide."); maj.etape = String(b.etape); }
    if (b.lien !== undefined) { const lien = String(b.lien || ""); if (lien && !/^[a-z]{2,20}$/.test(lien)) throw new Refus("App invalide."); maj.contenu = lien ? `app:${lien}` : ""; }
    const { data, error } = await admin.from("console_trouvailles").update(maj).eq("id", id).eq("app", "nouvelle").select("titre, etape, contenu").maybeSingle();
    if (error) throw new Refus(error.message, 500);
    if (!data) throw new Refus("Idée introuvable.", 404);
    await noter("holdingai", data.titre.slice(0, 200), { geste: "nouvelle_app", etape: data.etape, lien: data.contenu || undefined });
    return { ok: true, idee: { etape: data.etape, contenu: data.contenu } };
  }
  const { data: t } = await admin.from("console_trouvailles").select("app, titre, pieces").eq("id", id).maybeSingle();
  if (!t) throw new Refus("Trouvaille introuvable.", 404);
  if (action === "trouvaille.app") {
    const app = String(b.app || "");
    if (!/^[a-z]{2,20}$/.test(app)) throw new Refus("App invalide.");
    const { error } = await admin.from("console_trouvailles").update({ app, aiguillage: "manuel", maj: new Date().toISOString() }).eq("id", id);
    if (error) throw new Refus(error.message, 500);
    await noter(app, t.titre.slice(0, 200), { geste: "trouvaille_app", avant: t.app });
    return { ok: true };
  }
  if (action === "trouvaille.statut") {
    const statut = String(b.statut || "");
    if (!STATUTS.includes(statut)) throw new Refus("État invalide.");
    const { error } = await admin.from("console_trouvailles").update({ statut, maj: new Date().toISOString() }).eq("id", id);
    if (error) throw new Refus(error.message, 500);
    await noter(t.app, t.titre.slice(0, 200), { geste: "trouvaille_statut", statut });
    return { ok: true };
  }
  // Contenu › Textes : l'étape et le texte écrit. Le statut suit, pour que les listes de Trouvailles restent justes.
  if (action === "trouvaille.texte") {
    const maj: Record<string, unknown> = { maj: new Date().toISOString() };
    if (b.etape !== undefined) {
      const etape = String(b.etape);
      if (!ETAPES_TEXTE.includes(etape)) throw new Refus("Étape invalide.");
      Object.assign(maj, { etape, statut: etape === "publie" ? "utilisee" : etape === "ecarte" ? "ecartee" : "nouvelle" });
    }
    if (b.contenu !== undefined) maj.contenu = String(b.contenu || "").slice(0, 20000);
    const { data, error } = await admin.from("console_trouvailles").update(maj).eq("id", id).eq("destination", "texte").select("etape, contenu, statut").maybeSingle();
    if (error) throw new Refus(error.message, 500);
    if (!data) throw new Refus("Ce texte n'est plus dans Contenu › Textes.", 404);
    await noter(t.app, t.titre.slice(0, 200), { geste: "texte", etape: data.etape });
    return { ok: true, texte: data };
  }
  if (action === "trouvaille.deplacer") {
    const destination = b.destination ? String(b.destination) : null;
    if (destination && !DESTINATIONS.includes(destination)) throw new Refus("Destination invalide.");
    const { error } = await admin.from("console_trouvailles").update({ destination, maj: new Date().toISOString() }).eq("id", id);
    if (error) throw new Refus(error.message, 500);
    await noter(t.app, t.titre.slice(0, 200), { geste: "trouvaille_deplacee", destination });
    return { ok: true };
  }
  if (action === "trouvaille.supprimer") {
    const chemins = ((t.pieces || []) as Piece[]).map((p) => p.chemin).filter(Boolean);
    if (chemins.length) await admin.storage.from("trouvailles").remove(chemins);
    const { error } = await admin.from("console_trouvailles").delete().eq("id", id);
    if (error) throw new Refus(error.message, 500);
    await noter(t.app, t.titre.slice(0, 200), { geste: "trouvaille_effacee" });
    return { ok: true };
  }
  throw new Refus("Action inconnue.");
}
