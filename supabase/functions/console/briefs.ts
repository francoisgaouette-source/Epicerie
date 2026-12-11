// Page d'une app › « Brief » (11 décembre 2026, demande de Francois) : le brief et la feuille de route de l'app, pour le propriétaire de la console seulement.
// Documents internes : ils ne sont jamais dans ce dépôt. Francois les envoie de son ordinateur; ils vont dans le stockage privé
// (« trouvailles », sans aucune règle d'accès : seule la clé de service le lit). Aucun contenu dans le journal ni dans les erreurs.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

const SORTES = ["brief", "feuille"] as const;
const DOSSIER = "_briefs", TAILLE_MAX = 60_000;
type Doc = { texte: string; modifie: string };
type Fiche = Partial<Record<typeof SORTES[number], Doc>> & { envoye_le?: string };

async function lire(admin: SupabaseClient, app: string): Promise<Fiche | null> {
  const bac = admin.storage.from("trouvailles");
  const { data: noms, error } = await bac.list(DOSSIER, { limit: 100 });
  if (error) throw new Refus("Le brief n'a pas pu être lu.", 500);
  if (!(noms || []).some((f) => f.name === `${app}.json`)) return null;
  const { data, error: e2 } = await bac.download(`${DOSSIER}/${app}.json`);
  if (e2 || !data) throw new Refus("Le brief n'a pas pu être lu.", 500);
  try { return JSON.parse(await data.text()); } catch { throw new Refus("Le brief n'a pas pu être lu.", 500); }
}

export async function actionBrief(action: string, b: Record<string, unknown>, admin: SupabaseClient, noter: (app: string, cible: string, detail?: Record<string, unknown>) => unknown, role: string) {
  if (role !== "proprio") throw new Refus("Réservé au propriétaire de la console.", 403);
  const app = String(b.app || "");
  if (!/^[a-z]{2,20}$/.test(app)) throw new Refus("App invalide.");
  if (action === "brief.lire") return { fiche: await lire(admin, app) };
  const bac = admin.storage.from("trouvailles");
  if (action === "brief.envoyer") {
    const docs = (b.docs && typeof b.docs === "object" ? b.docs : {}) as Record<string, unknown>, neufs: Fiche = {};
    for (const s of SORTES) {
      const d = docs[s] as Record<string, unknown> | undefined; if (!d) continue;
      const texte = String(d.texte || ""), quand = new Date(String(d.modifie || ""));
      if (!texte.trim()) continue;
      if (texte.length > TAILLE_MAX) throw new Refus("Ce document est trop long.");
      neufs[s] = { texte, modifie: isNaN(+quand) ? new Date().toISOString() : quand.toISOString() };
    }
    if (!Object.keys(neufs).length) throw new Refus("Aucun document à envoyer.");
    const fiche: Fiche = { ...(await lire(admin, app) || {}), ...neufs, envoye_le: new Date().toISOString() };
    const { error } = await bac.upload(`${DOSSIER}/${app}.json`, new Blob([JSON.stringify(fiche)], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "0" });
    if (error) throw new Refus("Le brief n'a pas pu être gardé.", 500);
    await noter(app, "Brief", { geste: "brief_envoye" });
    return { fiche };
  }
  if (action === "brief.effacer") {
    const { error } = await bac.remove([`${DOSSIER}/${app}.json`]);
    if (error) throw new Refus("Le brief n'a pas pu être retiré.", 500);
    await noter(app, "Brief", { geste: "brief_retire" });
    return { fiche: null };
  }
  throw new Refus("Action inconnue.");
}
