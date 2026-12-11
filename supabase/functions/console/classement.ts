// « Déplacer » une idée ou un problème d'un membre vers une autre app, ou vers « Nouvelle app » (11 décembre 2026, demande de Francois).
// Le message reste dans la base de son app d'origine : la personne qui l'a écrit ne voit rien changer, ne reçoit rien, et la réponse part
// toujours du bon endroit. Ici, on garde seulement l'endroit où la console le range (console_idees_avis, app « classement »).
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

export async function listeClassement(admin: SupabaseClient) {
  const { data, error } = await admin.from("console_idees_avis").select("idee_id, avis").eq("app", "classement").limit(5000);
  if (error) throw new Refus(error.message, 500);
  return Object.fromEntries((data || []).map((x) => [x.idee_id, String(x.avis?.app || "")]).filter(([, a]) => a));
}

// cle : « <app d'origine>|<id> » (ou « testeur|<id> »); app vide : retour à l'app d'origine
export async function deplacer(b: Record<string, unknown>, admin: SupabaseClient, uid: string, noter: (app: string, cible: string, detail?: Record<string, unknown>) => unknown) {
  const cle = String(b.cle || ""), app = String(b.app || "");
  if (!/^[a-z]{2,20}\|[\w-]{1,80}$/.test(cle)) throw new Refus("Élément invalide.");
  if (app && (!/^[a-z]{2,20}$/.test(app) || app === "aclasser")) throw new Refus("App invalide.");
  const { error } = app
    ? await admin.from("console_idees_avis").upsert({ app: "classement", idee_id: cle, avis: { app }, demande_par: uid, cree: new Date().toISOString() }, { onConflict: "app,idee_id" })
    : await admin.from("console_idees_avis").delete().eq("app", "classement").eq("idee_id", cle);
  if (error) throw new Refus(error.message, 500);
  await noter(app || cle.split("|")[0], "Déplacement", { geste: "deplace", cle, vers: app || "origine" });
  return { ok: true };
}
