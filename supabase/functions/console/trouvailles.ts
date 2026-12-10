// Trouvailles de la console : ce que Francois envoie à trouvailles@letabli.ai (écrit par la fonction « courriel-recu »).
// Lecture (avec des liens signés d'une heure vers les images du stockage privé), app, statut, déplacement et effacement.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUTS = ["nouvelle", "utilisee", "ecartee"];
const ETAPES_TEXTE = ["recu", "banque", "creation", "produit", "publie", "attente", "ecarte"];
const DESTINATIONS = ["animation", "texte", "amelioration"];
type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;
type Piece = { nom: string; type: string; taille: number; chemin: string; apercu?: boolean; url?: string };

export async function listeTrouvailles(admin: SupabaseClient) {
  const { data, error } = await admin.from("console_trouvailles")
    .select("id, cree, app, aiguillage, raison, titre, texte, liens, pieces, statut, de, destination, etape, contenu")
    .order("cree", { ascending: false }).limit(300);
  if (error) throw new Refus(error.message, 500);
  const lignes = data || [];
  const chemins = lignes.flatMap((t) => ((t.pieces || []) as Piece[]).map((p) => p.chemin)).filter(Boolean);
  if (chemins.length) {
    const { data: signes } = await admin.storage.from("trouvailles").createSignedUrls(chemins, 3600);
    const url = new Map((signes || []).filter((s) => s.signedUrl && s.path).map((s) => [s.path as string, s.signedUrl]));
    for (const t of lignes) for (const p of (t.pieces || []) as Piece[]) p.url = url.get(p.chemin) || "";
  }
  return lignes;
}

export async function actionTrouvaille(action: string, b: Record<string, unknown>, admin: SupabaseClient, noter: Noter) {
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
  const id = String(b.id || ""); if (!UUID.test(id)) throw new Refus("Trouvaille invalide.");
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
