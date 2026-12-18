// mcp.letabli.ai : la porte d'entrée de ChatGPT dans la console de L'Établi (Francois, 18 décembre 2026).
// Ce Worker ne garde rien : il publie les documents de découverte OAuth, envoie l'approbation vers la console
// (Francois approuve, connecté avec son compte) et relaie /register, /token et /mcp à la fonction Supabase « console-mcp ».
// Mise en ligne : npx wrangler deploy -c worker-mcp/wrangler.jsonc (jamais sans le « publie » de Francois).
const BASE = "https://mcp.letabli.ai";
const FONCTION = "https://gandliltstmtfsmsjaew.supabase.co/functions/v1/console-mcp";
const CONSOLE = "https://console.letabli.ai/";

const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: {
  "Content-Type": "application/json", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" } });

const RESSOURCE = { resource: `${BASE}/mcp`, authorization_servers: [BASE], scopes_supported: ["console.lire", "console.proposer"],
  bearer_methods_supported: ["header"], resource_name: "Console de L'Établi" };
const SERVEUR = { issuer: BASE, authorization_endpoint: `${BASE}/authorize`, token_endpoint: `${BASE}/token`,
  registration_endpoint: `${BASE}/register`, scopes_supported: ["console.lire", "console.proposer"], response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"], authorization_response_iss_parameter_supported: true };

export default {
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id" } });
    if (p.startsWith("/.well-known/oauth-protected-resource")) return json(RESSOURCE);
    if (p.startsWith("/.well-known/oauth-authorization-server") || p.startsWith("/.well-known/openid-configuration")) return json(SERVEUR);
    // Approbation : la console montre la demande; seul le propriétaire peut l'accepter (vérifié par la fonction « console »)
    if (p === "/authorize" && req.method === "GET") {
      const garder = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"];
      const q = new URLSearchParams();
      for (const k of garder) { const v = url.searchParams.get(k); if (v) q.set(k, v.slice(0, 2000)); }
      return Response.redirect(`${CONSOLE}#chatgpt?${q}`, 302);
    }
    if ((p === "/register" || p === "/token") && req.method === "POST" || p === "/mcp") {
      const h = new Headers();
      for (const k of ["Authorization", "Content-Type", "Accept", "Mcp-Protocol-Version"]) { const v = req.headers.get(k); if (v) h.set(k, v); }
      const r = await fetch(FONCTION + p, { method: req.method, headers: h, body: req.method === "POST" ? await req.arrayBuffer() : undefined });
      const sortie = new Response(r.body, r);
      sortie.headers.set("Access-Control-Allow-Origin", "*");
      sortie.headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
      return sortie;
    }
    if (p === "/") return new Response("Console de L'Établi : connexion MCP pour ChatGPT (lecture seulement).", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    return json({ erreur: "Adresse inconnue." }, 404);
  },
};
