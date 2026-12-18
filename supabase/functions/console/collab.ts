// Console › Échanges (Francois, 18 décembre 2026) : « une seule console, plusieurs intelligences, un seul décideur ».
// ChatGPT (fonction « console-mcp ») et Claude proposent et se répondent dans console_propositions / console_contributions.
// Ici, le propriétaire lit les dossiers, ajoute sa contribution et décide : approuver ou refuser. Lui seul peut décider.
// L'historique ne se réécrit pas : chaque geste ajoute une contribution.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;

export async function actionCollab(action: string, b: Record<string, unknown>, admin: SupabaseClient, uid: string, noter: Noter) {
  if (action === "collab") {
    const { data: p, error } = await admin.from("console_propositions").select("*").order("maj", { ascending: false }).limit(200);
    if (error) throw new Refus(error.message, 500);
    const { data: c, error: e2 } = await admin.from("console_contributions").select("id, cree, proposition, trouvaille, auteur, sorte, texte").order("cree", { ascending: true }).limit(2000);
    if (e2) throw new Refus(e2.message, 500);
    // Les trouvailles commentées, pour nommer leur dossier
    const tids = [...new Set((c || []).map((x) => x.trouvaille).filter(Boolean))];
    const { data: t } = tids.length ? await admin.from("console_trouvailles").select("id, titre, app, statut").in("id", tids) : { data: [] };
    return { propositions: p || [], contributions: c || [], trouvailles: t || [] };
  }
  const texte = String(b.texte || "").trim();
  if (action === "collab.contribuer") {
    const id = String(b.proposition || "");
    if (!texte || texte.length > 20000) throw new Refus("Écrivez un texte (20 000 caractères au plus).");
    const { data: p } = await admin.from("console_propositions").select("id").eq("id", id).maybeSingle();
    if (!p) throw new Refus("Dossier introuvable.", 404);
    const { error } = await admin.from("console_contributions").insert({ proposition: id, auteur: "francois", sorte: "commentaire", texte });
    if (error) throw new Refus(error.message, 500);
    await admin.from("console_propositions").update({ maj: new Date().toISOString() }).eq("id", id);
    return { ok: true };
  }
  if (action === "collab.decider") {
    const id = String(b.proposition || ""), geste = String(b.geste || "");
    const statut = ({ approuver: "approuvee", refuser: "refusee", realisee: "realisee" } as Record<string, string>)[geste];
    if (!statut) throw new Refus("Geste inconnu.");
    if (texte.length > 2000) throw new Refus("La note est trop longue (2 000 caractères au plus).");
    const { data: p } = await admin.from("console_propositions").select("id, titre, statut, app").eq("id", id).maybeSingle();
    if (!p) throw new Refus("Dossier introuvable.", 404);
    const maintenant = new Date().toISOString();
    const { error } = await admin.from("console_propositions").update({ statut, maj: maintenant, decision_le: maintenant, decision_par: uid, decision_note: texte || null }).eq("id", id);
    if (error) throw new Refus(error.message, 500);
    const mot = { approuvee: "Approuvée", refusee: "Refusée", realisee: "Marquée réalisée" }[statut];
    await admin.from("console_contributions").insert({ proposition: id, auteur: "francois", sorte: "decision", texte: `${mot} par Francois.${texte ? " " + texte : ""}` });
    await noter(p.app || "holdingai", p.titre, { geste: statut });
    return { ok: true, statut };
  }
  throw new Refus("Action inconnue.");
}
