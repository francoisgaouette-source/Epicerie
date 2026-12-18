// Console › ChatGPT (Francois, 18 décembre 2026) : le propriétaire approuve ou retire la connexion de ChatGPT.
// La connexion elle-même (inscription, jetons, outils) est dans la fonction « console-mcp ». Ici : l'approbation, qui
// crée un code à usage unique (on ne garde que son empreinte), la liste des connexions et leur retrait.
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { Refus } from "./courriels.ts";

type Noter = (app: string, cible: string, detail?: Record<string, unknown>) => unknown;
const EMETTEUR = "https://mcp.letabli.ai";
const empreinte = async (x: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)))].map((o) => o.toString(16).padStart(2, "0")).join("");
const b64url = (o: Uint8Array) => btoa(String.fromCharCode(...o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function demande(b: Record<string, unknown>, admin: SupabaseClient) {
  const client_id = String(b.client_id || ""), redirect_uri = String(b.redirect_uri || "");
  const { data: c } = await admin.from("console_mcp_clients").select("client_id, nom, redirect_uris").eq("client_id", client_id).maybeSingle();
  // L'adresse de retour doit être une de celles inscrites : sinon on ne redirige nulle part
  if (!c || !(c.redirect_uris as string[]).includes(redirect_uri)) throw new Refus("Cette demande de connexion n'est pas valide.");
  return { client: c, redirect_uri };
}
const retour = (redirect_uri: string, params: Record<string, string>) => {
  const u = new URL(redirect_uri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  u.searchParams.set("iss", EMETTEUR);
  return u.toString();
};

export async function actionChatgpt(action: string, b: Record<string, unknown>, admin: SupabaseClient, uid: string, noter: Noter) {
  if (action === "chatgpt.demande") {
    const { client } = await demande(b, admin);
    return { client: { nom: client.nom } };
  }
  if (action === "chatgpt.refuser") {
    const { redirect_uri } = await demande(b, admin);
    await noter("holdingai", "ChatGPT", { geste: "connexion_refusee" });
    return { redirection: retour(redirect_uri, { error: "access_denied", state: String(b.state || "") }) };
  }
  if (action === "chatgpt.autoriser") {
    const { client, redirect_uri } = await demande(b, admin);
    const defi = String(b.code_challenge || "");
    if (b.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(defi)) throw new Refus("La demande de ChatGPT n'a pas la protection PKCE attendue.");
    const code = "mcpc_" + b64url(crypto.getRandomValues(new Uint8Array(32)));
    const { error } = await admin.from("console_mcp_codes").insert({ empreinte: await empreinte(code), client_id: client.client_id, admin: uid,
      redirect_uri, defi, ressource: b.resource ? String(b.resource).slice(0, 200) : null });
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", "ChatGPT", { geste: "connexion_approuvee" });
    return { redirection: retour(redirect_uri, { code, state: String(b.state || "") }) };
  }
  if (action === "chatgpt.connexions") {
    const { data, error } = await admin.from("console_mcp_jetons").select("id, client_id, cree, dernier_appel, fin_renouv")
      .eq("admin", uid).is("retire", null).gt("fin_renouv", new Date().toISOString()).order("cree", { ascending: false });
    if (error) throw new Refus(error.message, 500);
    const { count } = await admin.from("console_mcp_appels").select("id", { count: "exact", head: true }).eq("admin", uid).gte("cree", new Date(Date.now() - 864e5).toISOString());
    return { connexions: data || [], appels_24h: count || 0 };
  }
  if (action === "chatgpt.retirer") {
    // Retire toutes les connexions de ChatGPT de ce compte : ChatGPT devra redemander l'accès
    const { error } = await admin.from("console_mcp_jetons").update({ retire: new Date().toISOString() }).eq("admin", uid).is("retire", null);
    if (error) throw new Refus(error.message, 500);
    await noter("holdingai", "ChatGPT", { geste: "connexion_retiree" });
    return { connexions: [] };
  }
  throw new Refus("Action inconnue.");
}
