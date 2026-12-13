// Bouton de partage « L'Établi » (raccourci Apple) : la clé de chaque compte de la console, dans Messages › Trouvailles.
// Une seule clé active par compte. On ne garde que son empreinte : elle n'est montrée qu'une fois, à sa création.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;
const empreinte = async (cle: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cle)))].map((o) => o.toString(16).padStart(2, "0")).join("");

async function etat(admin: SupabaseClient, uid: string) {
  const { data, error } = await admin.from("console_cles_partage").select("cree, fin, utilisee").eq("admin", uid).is("annulee", null).order("cree", { ascending: false }).limit(1);
  if (error) throw new Refus(error.message, 500);
  return data?.[0] || null;
}
async function annuler(admin: SupabaseClient, uid: string) {
  const { error } = await admin.from("console_cles_partage").update({ annulee: new Date().toISOString() }).eq("admin", uid).is("annulee", null);
  if (error) throw new Refus(error.message, 500);
}

export async function actionPartage(action: string, admin: SupabaseClient, uid: string, noter: Noter) {
  if (action === "partage.etat") return { cle: await etat(admin, uid) };
  if (action === "partage.annuler") {
    await annuler(admin, uid);
    await noter("holdingai", "Bouton de partage", { geste: "cle_annulee" });
    return { cle: null };
  }
  if (action === "partage.creer") {
    // Une nouvelle clé remplace l'ancienne, qui cesse de fonctionner tout de suite
    await annuler(admin, uid);
    const octets = crypto.getRandomValues(new Uint8Array(32));
    const cle = "etabli_" + btoa(String.fromCharCode(...octets)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const { error } = await admin.from("console_cles_partage").insert({ admin: uid, empreinte: await empreinte(cle), fin: cle.slice(-4) });
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", "Bouton de partage", { geste: "cle_creee" });
    return { cle: await etat(admin, uid), nouvelle: cle };
  }
  throw new Refus("Action inconnue.");
}
