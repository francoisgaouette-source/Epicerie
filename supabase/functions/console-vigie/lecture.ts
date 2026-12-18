// La Vigie : lecture d'une source (fil RSS ou Atom, ou page web dont on garde les liens d'articles). Sans Deno ni Supabase,
// pour être essayée seule. Les pages sont de la matière : on n'en tire que des titres, des adresses et des résumés.
const PAR_SOURCE = 25;
const t = (v: unknown, n: number) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").replace(/\s+/g, " ").slice(0, n).trim();
const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", ecirc: "ê", hellip: "…", ndash: "–", mdash: "—" };
const decoder = (h: string) => h.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITES[n.toLowerCase()] ?? m);
const sansBalises = (h: string) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
// Deux tours : un résumé RSS contient souvent du HTML encodé (&lt;p&gt;)
export const texte = (h: string) => sansBalises(decoder(sansBalises(h.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")))).replace(/\s+/g, " ").trim();
export const balise = (bloc: string, ...noms: string[]) => { for (const n of noms) { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i").exec(bloc); if (m) return m[1]; } return ""; };
export type Article = { titre: string; url: string; resume: string; date: string | null; source: string };

export function adresseSure(u: string) {
  try {
    const x = new URL(u);
    if (x.protocol !== "https:" || x.username || x.password || x.port) return null;
    const h = x.hostname.toLowerCase();
    if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal|lan|home)$/.test(h)) return null;
    x.hash = ""; for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) x.searchParams.delete(k);
    return x.toString();
  } catch { return null; }
}
export function dateIso(s: string) { const d = new Date(texte(s)); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); }

export function lireFil(xml: string, nom: string): Article[] {
  const blocs = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocs.slice(0, PAR_SOURCE).map((b) => {
    let lien = texte(balise(b, "link"));
    if (!lien) { const m = /<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i.exec(b) || /<link\b[^>]*href=["']([^"']+)["']/i.exec(b); lien = m ? m[1] : ""; }
    if (!lien) lien = texte(balise(b, "guid"));
    return { titre: t(texte(balise(b, "title")), 200), url: adresseSure(lien.replace(/&amp;/g, "&")) || "", resume: t(texte(balise(b, "description", "summary", "content:encoded", "content")), 600),
      date: dateIso(balise(b, "pubDate", "published", "updated", "dc:date")), source: nom };
  }).filter((a) => a.url && a.titre.length >= 3);
}

export function lirePage(html: string, base: string, nom: string): Article[] {
  const hote = new URL(base).hostname, vus = new Set<string>(), sortie: Article[] = [];
  // Le menu, l'en-tête et le pied de page ne sont pas des articles
  const corps = html.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, " ");
  for (const m of corps.matchAll(/<a\s[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u: string | null = null; try { u = adresseSure(new URL(m[1].replace(/&amp;/g, "&"), base).toString()); } catch { u = null; }
    const titre = t(texte(m[2]), 200);
    if (!u || new URL(u).hostname !== hote || u === base || titre.length < 25 || vus.has(u)) continue;
    vus.add(u); sortie.push({ titre, url: u, resume: "", date: null, source: nom });
    if (sortie.length >= PAR_SOURCE) break;
  }
  return sortie;
}

export async function lireSource(s: { nom: string; url: string; sorte: string }): Promise<{ articles: Article[]; erreur: string | null }> {
  const u = adresseSure(s.url); if (!u) return { articles: [], erreur: "Adresse refusée (https seulement, pas d'adresse interne)." };
  try {
    const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "LaVigie/1.0 (console de L'Etabli)", Accept: s.sorte === "rss" ? "application/rss+xml, application/atom+xml, application/xml, text/xml" : "text/html" } });
    if (!adresseSure(r.url || u)) return { articles: [], erreur: "Redirigée vers une adresse refusée." };
    if (!r.ok) return { articles: [], erreur: `Le site répond ${r.status}.` };
    const corps = (await r.text()).slice(0, 1_500_000);
    const articles = s.sorte === "rss" ? lireFil(corps, s.nom) : lirePage(corps, r.url || u, s.nom);
    if (!articles.length) return { articles, erreur: s.sorte === "rss" ? "Aucun article lisible : est-ce bien un fil RSS ou Atom?" : "Aucun lien d'article trouvé sur la page." };
    return { articles, erreur: null };
  } catch (e) { return { articles: [], erreur: (e as Error)?.name === "TimeoutError" ? "Le site n'a pas répondu en 10 secondes." : "Le site n'a pas pu être lu." }; }
}

