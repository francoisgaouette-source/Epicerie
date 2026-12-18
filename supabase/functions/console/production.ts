// En cours › « Produire » (Francois, 18 décembre 2026) : envoie une tâche « Une session » dans la file de travail (console_production).
// La tâche planifiée « Produire les tâches » (ordinateur de Francois) la prend, la fait sans rien publier et la marque « prete » avec un résumé.
// Ici : lire la file, demander, annuler une demande pas encore commencée, marquer « faite » une tâche prête. Propriétaire seulement.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;
const t = (v: unknown, n: number) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

export async function actionProduction(action: string, b: Record<string, unknown>, admin: SupabaseClient, uid: string, noter: Noter) {
  if (action === "production") {
    const { data, error } = await admin.from("console_production").select("*")
      .or(`statut.in.(demandee,en_cours,prete,bloquee),maj.gt.${new Date(Date.now() - 14 * 864e5).toISOString()}`).order("cree", { ascending: true }).limit(300);
    if (error) throw new Refus(error.message, 500);
    return { taches: data || [] };
  }
  if (action === "production.demander") {
    const liste = t(b.liste, 20), tache = t(b.tache, 1000);
    if (!/^[a-z]{2,20}$/.test(liste)) throw new Refus("Liste inconnue.");
    if (tache.length < 3) throw new Refus("Tâche vide.");
    const { data: deja } = await admin.from("console_production").select("*").eq("liste", liste).ilike("tache", tache.replace(/[%_\\]/g, (c) => "\\" + c))
      .in("statut", ["demandee", "en_cours", "prete", "bloquee"]).maybeSingle();
    if (deja) return { tache: deja };
    const { data, error } = await admin.from("console_production").insert({ liste, tache, ou: t(b.ou, 200) || null, taille: t(b.taille, 40) || null, demande_par: uid }).select().single();
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", tache.slice(0, 60), { geste: "production.demander", liste });
    return { tache: data };
  }
  const id = t(b.id, 40);
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Refus("Tâche manquante.");
  const { data: x } = await admin.from("console_production").select("*").eq("id", id).maybeSingle();
  if (!x) throw new Refus("Tâche introuvable.", 404);
  const maintenant = new Date().toISOString();
  if (action === "production.annuler") {
    if (x.statut !== "demandee" && x.statut !== "bloquee") throw new Refus("Claude a déjà commencé cette tâche : elle ne s’annule plus d’ici.");
    const { data, error } = await admin.from("console_production").update({ statut: "annulee", maj: maintenant, fin: maintenant }).eq("id", id).select().single();
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", String(x.tache).slice(0, 60), { geste: "production.annuler" });
    return { tache: data };
  }
  if (action === "production.faite") {
    if (x.statut !== "prete") throw new Refus("Seule une tâche prête se marque faite.");
    const { data, error } = await admin.from("console_production").update({ statut: "faite", maj: maintenant }).eq("id", id).select().single();
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", String(x.tache).slice(0, 60), { geste: "production.faite" });
    return { tache: data };
  }
  throw new Refus("Action inconnue.");
}
