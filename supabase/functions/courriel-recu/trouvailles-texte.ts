// Trouvailles : le ménage du texte (signature, transfert), le titre et la reconnaissance d'un lien déjà reçu.
// Rien ici ne touche à la base ni au réseau : tout se teste avec « node trouvailles-texte.test.ts ».

// ---------- Lien déjà reçu ----------
// La même page, peu importe les codes de suivi ajoutés au bout de l'adresse par le partage
const SUIVI = /^(utm_.*|fbclid|gclid|igsh|igshid|mibextid|si|feature|ref|ref_src|mc_cid|mc_eid)$/i;
export function cleLien(brut: string) {
  let u: URL;
  try { u = new URL(brut); } catch { return String(brut || "").trim(); }
  const hote = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const chemin = u.pathname.replace(/\/+$/, "");
  const insta = hote === "instagram.com" && chemin.match(/\/(?:p|reel|reels|tv)\/([\w-]+)/);
  if (insta) return `instagram:${insta[1]}`;
  const yt = hote === "youtu.be" ? chemin.slice(1) : hote === "youtube.com" ? (u.searchParams.get("v") || chemin.match(/^\/shorts\/([\w-]+)/)?.[1]) : "";
  if (yt) return `youtube:${yt}`;
  // Réseaux sociaux : tout est dans le chemin, sauf quelques pages de Facebook (watch?v=, story_fbid=…)
  const garde = /^(instagram|tiktok|threads)\.(com|net)$|^(x|twitter)\.com$/.test(hote) ? []
    : [...u.searchParams].filter(([k]) => !SUIVI.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return hote + chemin + (garde.length ? "?" + new URLSearchParams(garde) : "");
}

// ---------- Texte du courriel ----------
const APPAREIL = /^(sent from my|sent from|envoyé de mon|envoyé de|envoyé depuis mon|envoyé à partir de|get outlook for|télécharger outlook pour)\s.{1,40}$/i;
const TRANSFERT = /^(-{3,}\s*(forwarded message|message transféré|message d'origine|original message)\s*-{3,}|begin forwarded message\s*:|début du message (transféré|réexpédié)\s*:)$/i;
const CHAMP = /^\*?(from|date|sent|subject|to|cc|reply-to|de|envoyé|objet|à|répondre à)\s*:\*?/i;

// Le bloc <div class="gmail_signature">…</div>, s'il y en a un (du début de la balise à sa fermeture)
function blocSignature(html: string) {
  const debut = html.search(/<div\b[^>]*class=["'][^"']*\bgmail_signature\b[^"']*["']/i);
  if (debut < 0) return null;
  let n = 0;
  for (const b of html.slice(debut).matchAll(/<(\/?)div\b[^>]*>/gi)) {
    n += b[1] ? -1 : 1;
    if (n === 0) return { debut, fin: debut + b.index! + b[0].length };
  }
  return null;
}
// Le HTML sans la signature : ses liens ne sont pas des trouvailles
export function sansSignature(html: string) {
  const b = blocSignature(html);
  return b ? html.slice(0, b.debut) + html.slice(b.fin) : html;
}
// Le texte sans la signature, ni « Envoyé de mon iPad », ni l'en-tête d'un transfert. Les notes restent.
export function nettoyer(texte: string, html = "") {
  let lignes = String(texte || "").replace(/\r\n?/g, "\n").split("\n");
  // Signature de Gmail : ses lignes, dans l'ordre, retirées du texte
  const b = blocSignature(html);
  if (b) {
    const sig = html.slice(b.debut, b.fin).replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").replace(/&#39;/g, "'").replace(/&quot;/gi, '"').replace(/&amp;/gi, "&")
      .split("\n").map((l) => l.trim()).filter(Boolean);
    for (let i = 0; sig.length && i < lignes.length; i++) {
      let j = i, k = 0;
      while (j < lignes.length && k < sig.length) { const l = lignes[j].trim(); if (l && l !== sig[k]) break; if (l) k++; j++; }
      if (k === sig.length) { lignes.splice(i, j - i); break; }
    }
  }
  const garde: string[] = [];
  let entete = false;
  for (const l of lignes) {
    const s = l.trim();
    if (TRANSFERT.test(s)) { entete = true; continue; }
    if (entete) { if (CHAMP.test(s) || !s) continue; entete = false; }
    if (APPAREIL.test(s) || l.trimEnd() === "--") continue;
    garde.push(l);
  }
  return garde.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
// Ce que Francois a écrit lui-même : le texte sans les adresses
export const noteDe = (texte: string) => texte.replace(/https?:\/\/\S+/gi, "").replace(/[<>()\s]+/g, " ").trim();

// ---------- Titre ----------
const RESEAU = "(?:Instagram|TikTok|Facebook|Threads|YouTube)";
// Le texte d'une publication, tiré du titre de sa page : sans le nom du compte, les « 43 k vues » ni les mots-clics
export function titreDePage(brut: string) {
  let s = String(brut || "").trim();
  s = s.replace(new RegExp(`^[^\\n]{0,80}?\\s(?:sur|on)\\s${RESEAU}\\s*:\\s*`, "i"), "")
    .replace(/^[\d.,\s]+[kKM]?\s*(?:vues?|views?|réactions?|reactions?)\b[^|\n]{0,80}\|\s*/i, "")
    .replace(/^["“«\s]+|["”»\s]+$/g, "");
  if (new RegExp(`^.{1,80}\\s(?:sur|on)\\s${RESEAU}$`, "i").test(s)) return "";
  const sansMots = s.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, "$1").trim();
  // Le premier paragraphe qui dit quelque chose
  const p = (sansMots || s).split(/\n+/).map((x) => x.replace(/\s+/g, " ").trim()).find((x) => x.length >= 12) || (sansMots || s).replace(/\s+/g, " ").trim();
  return couper(p);
}
function couper(s: string, max = 120) {
  if (s.length <= max) return s;
  const esp = s.lastIndexOf(" ", max);
  return s.slice(0, esp > 60 ? esp : max).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + "…";
}
// Un objet ne dit rien s'il est vide, s'il n'est qu'une adresse, ou s'il répète « Compte on Instagram »
export function objetUtile(sujet: string) {
  let s = sujet.trim();
  while (/^(tr|fw|fwd|re)\s*:/i.test(s)) s = s.replace(/^(tr|fw|fwd|re)\s*:\s*/i, "");
  s = s.replace(/https?:\/\/\S+/gi, " ").replace(/\s+/g, " ").trim();
  if (s.length < 4 || APPAREIL.test(s) || new RegExp(`^.{1,80}\\s(?:sur|on)\\s${RESEAU}$`, "i").test(s)) return "";
  return s;
}
