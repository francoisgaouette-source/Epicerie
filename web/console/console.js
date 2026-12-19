// Console de L'Établi (anciennement HoldingAI) : tout passe par la fonction serveur « console », qui vérifie que le compte y a droit.
(() => {
  const URL_SB = "https://gandliltstmtfsmsjaew.supabase.co";
  const CLE_SB = "sb_publishable_8b0VbS6YyEf5vrsn5u9m4Q_JJZ1vkmP"; // clé publique : l'accès est décidé par le serveur
  const sb = window.supabase.createClient(URL_SB, CLE_SB, { auth: { storageKey: "holdingai.console" } });
  const $ = (s) => document.querySelector(s);
  // ChatGPT demande l’accès à la console (mcp.letabli.ai › /authorize nous envoie ici, Francois, 18 décembre 2026) :
  // la demande attend la connexion, puis Francois l’accepte ou la refuse. Seul le propriétaire peut l’accepter (vérifié par la fonction).
  const DEMANDE_CHATGPT = "console-chatgpt";
  if (location.hash.startsWith("#chatgpt?")) { sessionStorage.setItem(DEMANDE_CHATGPT, location.hash.slice(9)); history.replaceState(null, "", location.pathname + location.search); }
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const JOUR = 864e5;
  const etat = { vue: "aujourdhui", app: "", espace: (() => { try { return localStorage.getItem("console.espace") || ""; } catch { return ""; } })(), d: null, courriel: "", role: "lecture", frais: null, filtre: "attente" };

  // ---------- dates et mots
  const fDate = new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "short", year: "numeric" });
  const fHeure = new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const t = (v) => (v == null || v === "" ? 0 : typeof v === "number" ? v : new Date(v).getTime());
  const jour = (v) => (t(v) ? fDate.format(t(v)) : "");
  const moment = (v) => (t(v) ? fHeure.format(t(v)) : "");
  const ilYA = (v) => {
    if (!t(v)) return "jamais";
    const j = Math.floor((Date.now() - t(v)) / JOUR);
    return j <= 0 ? "aujourd'hui" : j === 1 ? "hier" : j < 60 ? `il y a ${j} jours` : `il y a ${Math.round(j / 30)} mois`;
  };
  const pl = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  const tel = (s) => { const d = String(s || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}` : s || ""; };
  const argent = (c, devise) => (c == null ? "" : new Intl.NumberFormat("fr-CA", { style: "currency", currency: (devise || "cad").toUpperCase() }).format(c / 100));

  // ---------- états
  function forfaitCommis(f) {
    const now = Date.now(), paye = t(f.paye_jusqua), essai = t(f.essai_fin);
    if (paye > now) return new Date(paye).getFullYear() >= 2090 ? { cle: "paye", mot: "À vie", detail: "foyer fondateur" } : { cle: "paye", mot: "Payé", detail: `jusqu'au ${jour(paye)}` };
    if (essai > now) { const j = Math.ceil((essai - now) / JOUR); return { cle: "essai", mot: "Essai", detail: `encore ${pl(j, "jour", "jours")}`, jours: j }; }
    return { cle: "fini", mot: "Terminé", detail: paye ? `forfait fini le ${jour(paye)}` : `essai fini le ${jour(essai)}` };
  }
  // Forfait Groupe du Fanion : 32 joueurs (forfaits de l'app, 3 décembre 2026), ou le maximum inscrit pour ce groupe
  function forfaitFanion(g) {
    if (g.plan === "groupe" && (!g.paye_jusqua || t(g.paye_jusqua) > Date.now())) return { cle: "paye", mot: "Groupe", detail: g.paye_jusqua ? `jusqu'au ${jour(g.paye_jusqua)}` : "sans date de fin", max: g.max_joueurs || 32 };
    if (g.plan === "groupe") return { cle: "fini", mot: "Saison finie", detail: `le ${jour(g.paye_jusqua)}`, max: 4 };
    return { cle: "gratuit", mot: "Gratuit", detail: "", max: 4 };
  }
  const tamponForfait = (e) => `<span class="tampon ${e.cle === "paye" ? "" : e.cle === "fini" ? "refus" : e.cle === "essai" ? "attente" : "neutre"}">${esc(e.mot)}</span>`;
  const etatAvis = (a) => (a.publie ? "publie" : a.ecarte ? "ecarte" : "attente");
  const tamponAvis = (a, cle) => {
    const e = etatAvis(a), frais = etat.frais === cle ? " frais" : "";
    return e === "publie" ? `<span class="tampon${frais}">Publié</span>` : e === "ecarte" ? `<span class="tampon refus${frais}">Écarté</span>` : `<span class="tampon attente${frais}">En attente</span>`;
  };
  // Les apps de L'Établi, avec leur nom exact (clé courte = slug de L’Établi – Compte sans « le- », « la- » ou « l »)
  const nomApp = { echange: "L'Échange", gousset: "Le Gousset", pourquoi: "Le Pourquoi", commis: "Le Commis", fanion: "Le Fanion", seuil: "Le Seuil", plumeau: "Le Plumeau",
    vestibule: "Le Vestibule", tiroir: "Le Tiroir", voute: "La Voûte", donne: "La Donne", nostalgie: "La Nostalgie", escale: "L'Escale", debours: "Le Débours", coupdemain: "Le Coup de main", remise: "La Remise", bobine: "La Bobine", accord: "L’Accord", album: "L’album", chef: "Le Chef", aclasser: "À classer", nouvelle: "Nouvelle app", reception: "Réception IA", holdingai: "L’Établi", console: "Console" };
  // Petit symbole officiel de l’app (L’Établi pour « holdingai »); sans symbole : la pastille de couleur
  const mini = (app) => { const k = app === "holdingai" ? "etabli" : app;
    return SYMBOLES.includes(k) ? `<img class="sym-mini" src="symboles/${k}-symbole.svg" alt="" width="18" height="18">` : `<i class="pastille ${esc(app)}"></i>`; };
  const puce = (app) => `<span class="app">${mini(app)}${esc(nomApp[app] || app)}</span>`;

  // ---------- serveur
  // Idées, sondages et nouveautés : fonctions de la base, réservées aux comptes de la console
  const MSG_RPC = { acces_refuse: "Votre accès permet seulement de consulter.", raison_requise: "Écrivez une raison (3 caractères au moins).", deja_envoyee: "Cette fiche est déjà dans Nouvelle app.", statut_invalide: "Choix invalide.", destination_invalide: "Destination invalide.", site_invalide: "Adresse du site invalide (ex. : golfpass.com).", nom_invalide: "Le nom doit avoir de 2 à 60 caractères.", site_deja_la: "Ce site est déjà dans la liste.", trop_de_sources: "Maximum de 30 sources : retirez-en une d’abord.", vigie_trop_de_sources: "Maximum de 10 sources par mission : retirez-en une d’abord.", vigie_titre_requis: "Donnez un titre à la mission (3 caractères au moins).", plafond_invalide: "Le plafond doit être entre 0 et 70 $ par mois.", adresse_invalide: "L’adresse doit commencer par https://", sorte_invalide: "Choisissez fil RSS ou page web.", source_introuvable: "Source introuvable.", titre_requis: "Donnez un titre à la nouveauté.", introuvable: "Idée introuvable.", statut_invalide: "État invalide." };
  async function rpc(nom, args) {
    const { data, error } = await sb.rpc(nom, args);
    if (error) throw Object.assign(new Error(MSG_RPC[error.message] || error.message), { code: 400 });
    return data;
  }
  // Le Plumeau a son propre projet Supabase : la fonction « console-plumeau » fait le pont (comptes séparés du Commis)
  async function pont(corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw Object.assign(new Error("Connexion requise."), { code: 401 });
    const r = await fetch(`${URL_SB}/functions/v1/console-plumeau`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || d.message || `Erreur ${r.status}`), { code: r.status === 401 || r.status === 403 ? 400 : r.status });
    return d;
  }
  // Le Tiroir et Le Gousset : une fonction « console-pont » dans chaque projet vérifie l'accès auprès du Commis
  // Frais variables lus dans les factures (Anthropic, Twilio, Stripe) : chargés seulement quand l'onglet Coûts s'ouvre
  async function factures(rafraichir) {
    if (etat.facturesEnCours) return;
    etat.facturesEnCours = true;
    try {
      const { data: s } = await sb.auth.getSession();
      const r = await fetch(`${URL_SB}/functions/v1/console-factures`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify({ rafraichir: !!rafraichir }) });
      const d = await r.json().catch(() => ({}));
      etat.factures = r.ok ? d : { erreur: d.erreur || `Erreur ${r.status}` };
    } catch (e) { etat.factures = { erreur: e.message }; }
    etat.facturesEnCours = false;
    if (["couts", "finance", "revenus"].includes(etat.vue)) rendre();
  }
  // Le Fanion : dépense d'IA du mois et son plafond de 25 $ US (lefanion.ai/api/ia/depense, Francois, 17 décembre 2026).
  // Chargée avec les factures ; une alerte rouge paraît dès 80 % du plafond.
  async function plafondIA() {
    if (etat.plafondIAEnCours) return;
    etat.plafondIAEnCours = true;
    try {
      const { data: s } = await sb.auth.getSession();
      const r = await fetch("https://lefanion.ai/api/ia/depense", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      etat.plafondIA = r.ok ? d : { erreur: d.error || `Erreur ${r.status}` };
    } catch (e) { etat.plafondIA = { erreur: e.message }; }
    etat.plafondIAEnCours = false;
    if (["couts", "finance", "revenus"].includes(etat.vue)) rendre();
  }
  const usdFr = (v) => new Intl.NumberFormat("fr-CA", { style: "currency", currency: "USD", currencyDisplay: "code" }).format(v).replace("USD", "$ US");
  function sectionPlafondIA(seulementAlerte) {
    const p = etat.plafondIA;
    if (!p) { plafondIA(); return seulementAlerte ? "" : section("Le Fanion : plafond de l’IA", "", `<p class="charge">Lecture du compteur…</p>`); }
    if (p.erreur) return seulementAlerte ? "" : section("Le Fanion : plafond de l’IA", "", `<p class="vide alerte">Le compteur n’a pas pu être lu : ${esc(p.erreur)}</p>`);
    const pct = p.plafond_usd ? Math.min(100, (p.depense_usd / p.plafond_usd) * 100) : 0, alerte = pct >= (p.seuil_alerte || 0.8) * 100;
    const message = p.en_pause ? `Plafond atteint : Samuel est en pause dans Le Fanion jusqu’au 1er du mois prochain.`
      : alerte ? `Alerte : l’IA du Fanion a utilisé ${Math.round(pct)} % de son plafond du mois.` : "";
    if (seulementAlerte) return message ? `<div class="bandeau"><b>${esc(message)}</b> Voir Finance › Coût.</div>` : "";
    return section("Le Fanion : plafond de l’IA", `Tout ce que l’IA du Fanion a coûté depuis le 1er du mois (Samuel, les règles, l’élan, les terrains), compté par le serveur avec les prix d’Anthropic. Au plafond, Samuel se met en pause jusqu’au 1er du mois suivant.`,
      `<p class="plafond-chiffre"><b>${esc(usdFr(p.depense_usd))}</b> sur ${esc(usdFr(p.plafond_usd))} ce mois-ci · ${Math.round(pct)} %</p>
      <svg class="plafond-barre${alerte ? " alerte" : ""}" viewBox="0 0 100 4" preserveAspectRatio="none" role="img" aria-label="${Math.round(pct)} % du plafond"><rect class="fond" width="100" height="4" rx="2"/><rect class="plein" width="${pct.toFixed(1)}" height="4" rx="2"/><rect class="repere" x="${((p.seuil_alerte || 0.8) * 100 - 0.2).toFixed(1)}" width="0.4" height="4"/></svg>
      ${message ? `<p class="note alerte">${esc(message)}</p>` : ""}
      <p class="note">Alerte à 80 % (${esc(usdFr(p.plafond_usd * (p.seuil_alerte || 0.8)))})${p.alerte_le ? `, envoyée ${esc(moment(p.alerte_le))}` : ""}. ${p.texto_alerte ? "Elle part aussi par texto à Francois. <button class=\"lien\" data-plafond-essai>Essayer</button>" : "Elle paraît ici et dans le Sommaire; le texto n’est pas encore branché."} <button class="lien" data-plafond-ia>Relire</button></p>`);
  }
  const PROJETS = { commis: URL_SB, tiroir: "https://inhheqccvhwybmcdboip.supabase.co", gousset: "https://jdgflxesnaiumxodrkzd.supabase.co",
    seuil: "https://wuvpckyktoukttkbdzql.supabase.co", // Le Seuil et La Voûte (projet commun)
    compte: "https://wwakxuzuhmdmweluafiz.supabase.co", // L’Établi – Compte
    fanion: "https://iuoaiambosdpsvsymupz.supabase.co" }; // Le Fanion : la banque de terrains
  async function pontApp(app, corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw Object.assign(new Error("Connexion requise."), { code: 401 });
    const r = await fetch(`${PROJETS[app]}/functions/v1/console-pont`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || d.message || `Erreur ${r.status}`), { code: r.status === 401 || r.status === 403 ? 400 : r.status });
    // Une nouvelle idée d’animation du Fanion : Samuel regarde tout de suite si elle ressemble à une autre
    if (corps.action === "idee_animation_ecrire" && !corps.id && d.idee && d.idee.app === "fanion") setTimeout(() => demelerArrivee(d.idee), 1500);
    return d;
  }
  const appDe = (liste, id) => ((((etat.d || {}).retour || {})[liste] || []).find((x) => x.id === id) || {}).app;
  const ideeDuCompte = (id) => ((((etat.d || {}).retour || {}).idees || []).find((x) => x.id === id) || {}).origine === "compte";
  async function appel(corps) {
    // Idées et questions de la petite fenêtre commune : rangées dans le compte commun (état seulement, la réponse se fait par courriel)
    if (corps.action === "commis.idee" && ideeDuCompte(corps.id)) return pontApp("compte", { action: "idee_statut", id: corps.id, statut: corps.statut });
    if (corps.action === "commis.idee" && appDe("idees", corps.id) === "plumeau") return pont({ action: "idee", id: corps.id, statut: corps.statut ?? null, reponse: corps.reponse ?? null });
    if (corps.action === "commis.nouveaute" && (corps.geste === "retirer" ? appDe("nouveautes", corps.id) === "plumeau" : corps.app === "plumeau"))
      return pont(corps.geste === "retirer" ? { action: "nouveaute", retirer: corps.id } : { action: "nouveaute", titre: corps.titre, texte: corps.texte || null, idee_id: corps.idee_id || null });
    if (corps.action === "fanion.avis") return pontApp("fanion", { action: "avis_etat", id: corps.id, etat: corps.etat });
    if (corps.action === "fanion.groupe") return pontApp("fanion", { action: "groupe_forfait", id: corps.id, geste: corps.geste, raison: corps.raison || null });
    if (corps.action === "fanion.demande") return pontApp("fanion", { action: "demande_traitee", id: corps.id });
    if (corps.action === "tiroir.foyer") return pontApp("tiroir", { action: "foyer", id: corps.id, geste: corps.geste, paiement: corps.paiement || null });
    if (corps.action === "gousset.demande") return pontApp("gousset", { action: "demande", id: corps.id, statut: corps.statut });
    if (corps.action === "plumeau.bloquer") return pont({ action: "bloquer", user_id: corps.user_id, bloque: corps.bloque });
    if (corps.action === "commis.idee") return rpc("console_idee", { p_id: corps.id, p_statut: corps.statut ?? null, p_reponse: corps.reponse ?? null });
    if (corps.action === "commis.nouveaute") return rpc("console_nouveaute", corps.geste === "retirer" ? { p_retirer: corps.id } : { p_titre: corps.titre, p_texte: corps.texte || null, p_idee: corps.idee_id || null, p_app: corps.app || "commis" });
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw Object.assign(new Error("Connexion requise."), { code: 401 });
    const r = await fetch(`${URL_SB}/functions/v1/console`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || d.message || `Erreur ${r.status}`), { code: r.status });
    return d;
  }
  let toastT;
  function toast(msg, err) {
    const el = $("#toast"); el.textContent = msg; el.className = "toast" + (err ? " err" : ""); el.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, err ? 6000 : 2600);
  }
  // autre : un deuxième choix facultatif (ex. « Envoyer à démêler »), qui rend { autre: true }
  // raisonMot, raisonExemple : l’étiquette et l’exemple du champ de raison, quand elle est obligatoire (Le Prospecteur)
  function confirmer({ titre, texte, bouton, raison, autre, non, raisonMot, raisonExemple }) {
    return new Promise((res) => {
      const dlg = $("#dlg");
      $("#dlg-titre").textContent = titre; $("#dlg-texte").textContent = texte; $("#dlg-ok").textContent = bouton;
      $("#dlg-autre").hidden = !autre; $("#dlg-autre").textContent = autre || ""; $("#dlg-non").textContent = non || "Annuler";
      $("#dlg-raison-l").hidden = !raison; $("#dlg-raison").value = "";
      $("#dlg-raison-l").firstChild.textContent = raisonMot || "Note pour le journal (facultatif)"; $("#dlg-raison").placeholder = raisonExemple || "ex. payé par Stripe le 14 nov.";
      dlg.onclose = () => res(dlg.returnValue === "ok" ? { raison: $("#dlg-raison").value.trim() } : dlg.returnValue === "autre" ? { autre: true } : null);
      dlg.returnValue = ""; dlg.showModal();
    });
  }

  // ---------- éléments à traiter
  function aTraiter(d) {
    const avis = [
      ...d.commis.avis.filter((a) => etatAvis(a) === "attente").map((a) => ({ ...a, app: "commis" })),
      ...d.fanion.avis.filter((a) => etatAvis(a) === "attente").map((a) => ({ ...a, app: "fanion" })),
    ].sort((a, b) => t(b.cree) - t(a.cree));
    const paiements = d.commis.paiements.filter((p) => !p.active);
    const essais = d.commis.foyers.map((f) => ({ f, e: forfaitCommis(f) })).filter((x) => x.e.cle === "essai" && x.e.jours <= 7);
    const fils = filsCourriels(d).filter((f) => f.attente);
    const idees = ((d.retour || {}).idees || []).filter((i) => i.statut === "recue");
    const acces = ((d.gousset || {}).demandes || []).filter((x) => x.statut === "pending");
    const paiementsTiroir = (d.tiroir || {}).paiements || [];
    const crmDues = tachesDues();
    return { avis, paiements, essais, fils, idees, acces, paiementsTiroir, crm: crmDues, demandes: d.fanion.demandes, n: crmDues.length + avis.length + paiements.length + d.fanion.demandes.length + fils.length + idees.length + acces.length + paiementsTiroir.length };
  }

  // ---------- courriels : les messages d'un même échange forment un fil
  function filsCourriels(d) {
    const parFil = new Map();
    for (const c of d.courriels || []) { if (!parFil.has(c.fil)) parFil.set(c.fil, []); parFil.get(c.fil).push(c); }
    return [...parFil.values()].map((ms) => {
      ms.sort((a, b) => t(a.cree) - t(b.cree));
      const recus = ms.filter((m) => m.sens === "recu");
      const dernier = recus[recus.length - 1] || ms[ms.length - 1];
      return { fil: dernier.fil, app: dernier.app, ms, dernier, peutRepondre: !!recus.length, attente: recus.some((m) => !m.traite), repondu: ms.some((m) => m.sens === "envoye"), auto: recus.length > 0 && recus.every((m) => m.auto), date: t(ms[ms.length - 1].cree) };
    }).sort((a, b) => b.date - a.date);
  }
  const taille = (n) => (n == null ? "" : n < 1024 ? ` (${n} o)` : n < 1048576 ? ` (${Math.round(n / 1024)} Ko)` : ` (${(n / 1048576).toFixed(1).replace(".", ",")} Mo)`);
  const LONG = 700;
  function corpsCourriel(m) {
    const x = m.texte || "";
    if (!x) return `<p class="note">Ce message n'a pas de texte.</p>`;
    if (x.length <= LONG) return `<p class="lettre">${esc(x)}</p>`;
    return `<p class="lettre">${esc(x.slice(0, LONG).replace(/\s+\S*$/, ""))}…</p><details><summary>Lire le message au complet</summary><p class="lettre">${esc(x)}</p></details>`;
  }
  function messageCourriel(m) {
    const qui = m.sens === "envoye" ? `Réponse envoyée de ${esc(m.de)}` : `${esc(m.de_nom || m.de)}`;
    return `<div class="message${m.sens === "envoye" ? " envoye" : ""}">
      <p class="note"><b>${qui}</b>, ${esc(moment(m.cree))}</p>
      ${corpsCourriel(m)}
      ${(m.pieces || []).length ? `<p class="note">${pl(m.pieces.length, "pièce jointe", "pièces jointes")}${m.copie ? ", à ouvrir dans la copie reçue dans votre boîte" : ""} : ${m.pieces.map((p) => esc(p.nom) + taille(p.taille)).join(", ")}</p>` : ""}
      ${m.tronque ? `<p class="note alerte">Message très long : la fin se trouve dans la copie reçue dans votre boîte.</p>` : ""}
    </div>`;
  }
  function ficheCourriel(f) {
    const c = f.dernier, avant = f.ms.filter((m) => m !== c);
    const tampon = f.attente ? `<span class="tampon attente">À traiter</span>` : f.repondu ? `<span class="tampon">Répondu</span>` : f.auto ? `<span class="tampon neutre">Automatique</span>` : `<span class="tampon neutre">Traité</span>`;
    const gestes = [];
    if (f.peutRepondre && !f.auto) gestes.push(`<button class="btn" data-courriel="${esc(c.id)}" data-geste="repondre">Répondre</button>`);
    gestes.push(f.attente ? `<button class="btn pale" data-courriel="${esc(c.id)}" data-geste="traite">Traité</button>` : `<button class="btn pale" data-courriel="${esc(c.id)}" data-geste="atraiter">Remettre</button>`);
    if (f.peutRepondre && f.auto) gestes.push(`<button class="lien" data-courriel="${esc(c.id)}" data-geste="repondre">Répondre</button>`);
    // Liste d'envoi : se désabonner avec le lien de l'expéditeur; tout expéditeur peut être bloqué
    const recu = c.sens === "recu" ? c : null;
    if (recu && (recu.desabonner_url || recu.desabonner_mailto) && !recu.desabonne_le) gestes.push(`<button class="lien" data-courriel="${esc(c.id)}" data-geste="desabonner">Désabonner</button>`);
    if (recu && !/\.invalid$/.test(recu.de)) {
      gestes.push(`<button class="lien" data-courriel="${esc(c.id)}" data-geste="bloquer">Bloquer</button>`);
      // Tout un domaine, sauf les boîtes de courriel grand public (on bloquerait des millions de personnes)
      const dom = recu.de.split("@")[1] || "";
      if (dom && !/^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|videotron|sympatico|bell|cogeco|rogers|shaw|telus)\./i.test(dom))
        gestes.push(`<button class="lien" data-courriel="${esc(c.id)}" data-geste="bloquer-domaine">Bloquer</button>`);
    }
    gestes.push(`<button class="lien" data-courriel="${esc(c.id)}" data-geste="effacer">Effacer</button>`);
    return `<article class="fiche">
      ${tampon}
      <div class="tete">${puce(f.app)}<b>${esc(c.sens === "envoye" ? c.a : c.de_nom || c.de)}</b>${c.sens === "recu" && c.de_nom ? `<span>${esc(c.de)}</span>` : ""}<span>écrit à ${esc(c.sens === "envoye" ? c.de : c.a)}</span><span>${esc(moment(c.cree))}</span></div>
      <h3 class="objet">${esc(c.sujet || "(sans objet)")}</h3>
      ${avant.length ? `<details><summary>Voir le reste de l'échange (${pl(avant.length, "autre message", "autres messages")})</summary><div class="echange">${avant.map(messageCourriel).join("")}</div></details>` : ""}
      ${messageCourriel(c)}
      ${c.sens === "recu" && c.repondre_a ? `<p class="note">La réponse ira à ${esc(c.repondre_a)}, comme le demande ce message.</p>` : ""}
      ${recu && recu.desabonne_le ? `<p class="note">Désabonné ${esc(moment(recu.desabonne_le))}. Si d'autres courriels arrivent, bloquez l'expéditeur.</p>` : ""}
      <div class="gestes">${gestes.join("")}</div>
    </article>`;
  }
  function vueCourriels(d) {
    const fils = filsCourriels(d), nAttente = fils.filter((f) => f.attente).length;
    const FILTRES = [["attente", `À traiter${nAttente ? ` (${nAttente})` : ""}`], ["tous", "Tout"], ["holdingai", "L’Établi"], ["commis", "Le Commis"], ["fanion", "Le Fanion"], ["auto", "Automatique"]];
    const k = etat.filtre;
    const vus = fils.filter((f) => (k === "attente" ? f.attente : k === "tous" ? true : k === "auto" ? f.auto : f.app === k && !f.auto));
    const vide = !fils.length ? "Aucun courriel reçu pour l'instant. Tout ce qui est écrit à une adresse @letabli.ai, @lecommis.ai ou @fanion.ai arrivera ici."
      : k === "attente" ? "Aucun courriel à traiter." : "Aucun courriel dans cette liste.";
    // Trois chiffres en haut, comme dans Idées (Francois, 12 décembre 2026)
    return `<section class="section">${chiffres([[nAttente, "à traiter"], [fils.length, fils.length > 1 ? "courriels" : "courriel"], [fils.length - nAttente, fils.length - nAttente > 1 ? "traités" : "traité"]])}</section>` +
      section("Courriel", "Tout ce qui est écrit à une adresse @letabli.ai, @lecommis.ai ou @fanion.ai. Une copie arrive aussi dans votre boîte personnelle. Les réponses partent de l'adresse à laquelle la personne a écrit.",
      `<div class="filtres" role="group" aria-label="Filtre">${FILTRES.map(([c, mot]) => `<button class="filtre" data-filtre="${c}" aria-pressed="${k === c}">${mot}</button>`).join("")}</div>` + liste(vus.slice(0, 100).map(ficheCourriel), vide));
  }

  // ---------- Trouvailles : ce que vous envoyez à trouvailles@in.letabli.ai (l'ancienne @letabli.ai marche encore), rangé sous une app (lu seulement à l'ouverture de l'onglet)
  const APPS_TROUV = ["fanion", "commis", "coupdemain", "echange", "gousset", "pourquoi", "seuil", "plumeau", "vestibule", "tiroir", "voute", "donne", "nostalgie", "escale", "debours", "remise", "bobine", "accord", "album", "chef", "holdingai"];
  // Nouvelle › Analysée › Retenue › Réalisée (« utilisee » dans la base), Écartée à part (Francois, 17 décembre 2026)
  const STATUTS_TROUV = { nouvelle: ["Nouvelle", "attente"], analysee: ["Analysée", "attente"], retenue: ["Retenue", ""], utilisee: ["Réalisée", ""], ecartee: ["Écartée", "neutre"] };
  const ORDRE_TROUV = [["nouvelle", "Nouvelles"], ["analysee", "Analysées"], ["retenue", "Retenues"], ["utilisee", "Réalisées"]];
  const SOUS_TROUV = { nouvelle: "Reçues, pas encore analysées. « Analyser » demande à Claude de les lire.", analysee: "Claude les a lues : résumé, concepts, idées pour nos apps. « Retenir » garde celles qui valent la peine.",
    retenue: "Celles que vous gardez. « Produire » écrit le brief; « Réalisée » quand c’est fait.", utilisee: "Ce qui est fait. Le brief reste ici.", ecartee: "Les trouvailles écartées." };
  const trouvActive = (x) => ["nouvelle", "analysee", "retenue"].includes(x.statut);
  async function chargerTrouvailles() {
    if (etat.trouvEnCours) return;
    etat.trouvEnCours = true;
    try { etat.trouv = (await appel({ action: "trouvailles" })).trouvailles || []; etat.trouvErreur = ""; }
    catch (e) { etat.trouv = etat.trouv || []; etat.trouvErreur = e.message; }
    etat.trouvEnCours = false;
    if (["trouvailles", "idees", "contenu", "textes", "vigie", "nouvelles", "travail"].includes(etat.vue) || pageApp(etat.vue)) rendre();
  }
  // « Déplacer » une trouvaille : Le Fanion › Opérations › Animations (Banque d’idées) ou Contenu › Textes (Idées d’amélioration retiré le 8 décembre 2026) (demande de Francois, 7 décembre 2026)
  const DEST_TROUV = [["", "Une trouvaille"], ["animation", "Une animation"], ["texte", "Un texte"]];
  function trouvaillesVers(dest, vide) {
    if (etat.trouv === undefined) { chargerTrouvailles(); return `<p class="charge">Lecture des trouvailles…</p>`; }
    const vus = etat.trouv.filter((x) => x.destination === dest).sort((a, b) => (trouvActive(a) ? 0 : 1) - (trouvActive(b) ? 0 : 1));
    return (etat.trouvErreur ? `<div class="bandeau">Les trouvailles n'ont pas pu être lues : ${esc(etat.trouvErreur)}.</div>` : "") + liste(vus.slice(0, 100).map((x) => ficheTrouvaille(x)), vide);
  }
  // L’analyse automatique : ce que Claude a tiré de l’aperçu public (jamais de la vidéo elle-même)
  function blocAnalyse(x) {
    const a = x.analyse_ia, relancer = etat.role === "lecture" ? "" : ` <button class="lien" type="button" data-trouv-analyser="${esc(x.id)}">Analyser</button>`;
    // « Analyse en cours… » seulement juste après la réception; une trouvaille plus vieille n’a simplement pas été analysée
    if (!a) return x.statut !== "nouvelle" ? "" : Date.now() - new Date(x.cree).getTime() < 120000 ? `<p class="note">Analyse en cours…</p>` : `<p class="note">Pas encore analysée.${relancer}</p>`;
    if (a.etat === "inaccessible") return `<div class="bandeau">Contenu inaccessible : ${esc(a.raison || "la page ne montre rien sans connexion.")}</div>`;
    if (a.etat !== "faite") return `<p class="note">Analyse non faite : ${esc(a.raison || "")}${relancer}</p>`;
    const puces = (t, l) => l && l.length ? `<p class="note"><b>${t}</b> ${l.map(esc).join(" · ")}</p>` : "";
    return `<div class="analyse-trouv">
      ${a.resume ? `<p>${esc(a.resume)}</p>` : ""}
      ${puces("Concepts :", a.concepts)}${puces("Entreprises et apps nommées :", a.entreprises)}
      ${(a.propositions || []).length ? `<p class="note"><b>Idées pour nos apps :</b></p><ul class="lettre">${a.propositions.map((p) => `<li><b>${esc(nomApp[p.app] || p.app)}</b> : ${esc(p.idee)}</li>`).join("")}</ul>` : ""}
    </div>`;
  }
  function ficheTrouvaille(x, habit) {
    const [mot, cls] = STATUTS_TROUV[x.statut] || STATUTS_TROUV.nouvelle;
    const pieces = x.pieces || [], images = pieces.filter((p) => p.url && /^image\//.test(p.type) && !p.apercu), apercuImg = pieces.find((p) => p.url && p.apercu);
    const l = (x.liens || [])[0];
    const comment = x.aiguillage === "objet" ? "nommée dans l'objet" : x.aiguillage === "claude" ? "choisie par Claude" : x.aiguillage === "manuel" ? "choisie dans la console" : "";
    const lien = l ? `<a class="apercu" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
        ${apercuImg ? `<img src="${esc(apercuImg.url)}" alt="" loading="lazy">` : ""}
        <span><small>${esc(l.site || (() => { try { return new URL(l.url).hostname.replace(/^www\./, ""); } catch { return ""; } })())}</small><b>${esc(l.titre || l.url)}</b>${l.description ? `<span>${esc(l.description.slice(0, 220))}</span>` : ""}</span></a>` : "";
    // Une trouvaille utilisée : seulement « Déplacer vers la banque d’idées » ou « Effacer » (demande de Francois, 9 décembre 2026)
    // Retenir, brief, réalisée (Francois, 17 décembre 2026) : le brief se produit seulement après « Retenir », et seul le propriétaire le voit
    const proprio = etat.role === "proprio", brief = etat.briefs && etat.briefs[x.id];
    const gBrief = !proprio ? "" : x.brief_le ? (brief ? "" : `<button class="btn pale" type="button" data-trouv-brief="lire" data-id="${esc(x.id)}">Voir</button>`)
      : ["retenue", "utilisee"].includes(x.statut) ? `<button class="btn" type="button" data-trouv-brief="produire" data-id="${esc(x.id)}">Produire</button>` : "";
    const gStatut = x.statut === "nouvelle" || x.statut === "analysee" ? `<button class="btn" data-trouv="${esc(x.id)}" data-statut="retenue">Retenir</button>`
      : x.statut === "retenue" ? `<button class="btn pale" data-trouv="${esc(x.id)}" data-statut="utilisee">Réalisée</button><button class="lien" data-trouv="${esc(x.id)}" data-statut="analysee">Retirer</button>` : "";
    const gestes = gStatut + gBrief + (x.statut === "utilisee" ? `<button class="btn" data-trouv="${esc(x.id)}" data-statut="banque">Déplacer</button><button class="lien" data-trouv="${esc(x.id)}" data-statut="effacer">Effacer</button>` : [
      // « Une animation » pour toute trouvaille, comme pour les découvertes (Francois, 12 décembre 2026) : dans l’app de la trouvaille
      // Francois, 13 décembre 2026 : « Déplacer », puis trois boutons vers Contenu (Animations, Textes, Apps); plus de « En faire », « Écarter » ni « Effacer » ici
      x.app && x.app !== "aclasser" && x.app !== "holdingai" ? `<button class="btn pale" data-trouv-creation="${esc(x.id)}">→ Animation</button>`
        : `<button class="btn pale" type="button" disabled title="Choisissez d’abord l’app de la trouvaille (Vers App)">→ Animation</button>`,
      `<button class="btn pale" type="button" data-trouv-vers="texte" data-id="${esc(x.id)}">→ Texte</button>`,
      `<button class="btn pale" type="button" data-trouv-vers="amelioration" data-id="${esc(x.id)}">→ Idée</button>`,
      // « → En cours » (Francois, 17 décembre 2026) : la trouvaille devient une tâche d’« En cours », sous son app (ou Plateforme)
      `<button class="btn pale" type="button" data-trouv-vers="encours" data-id="${esc(x.id)}">→ En cours</button>`, // « Vers Idée » (Francois, 17 décembre 2026)
      x.statut === "ecartee" ? `<button class="btn pale" data-trouv="${esc(x.id)}" data-statut="nouvelle">Remettre</button>` : "",
    ].join(""));
    return `<article class="fiche trouvaille">
      <span class="tampon ${habit ? "neutre" : cls}">${habit ? esc(habit.tampon) : mot}</span>
      <div class="tete">${puce(x.app === "aclasser" ? "aclasser" : x.app)}<span>${esc(moment(x.cree))}</span>${comment ? `<span>${esc(comment)}</span>` : ""}${x.origine ? `<span>Vient de Nouvelle app</span>` : ""}</div>
      <h3 class="objet">${esc(x.titre || "Trouvaille")}</h3>
      ${lien}
      ${images.length ? `<div class="images">${images.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(p.url)}" alt="${esc(p.nom)}" loading="lazy"></a>`).join("")}</div>` : ""}
      ${x.texte ? `<details><summary>Lire le message</summary><p class="lettre">${esc(String(x.texte).slice(0, 6000))}</p></details>` : ""}
      ${(x.liens || []).length > 1 ? `<p class="note">Autres liens : ${x.liens.slice(1, 8).map((y) => `<a href="${esc(y.url)}" target="_blank" rel="noopener noreferrer">${esc(y.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60))}</a>`).join(", ")}</p>` : ""}
      ${x.raison && x.aiguillage === "claude" ? `<p class="note">Claude : ${esc(x.raison)}</p>` : ""}
      ${habit ? "" : blocAnalyse(x)}
      ${brief ? `<details class="plus" open><summary>Brief de développement (${esc(moment(brief.le))})</summary><p class="lettre">${esc(brief.texte)}</p>
        <p><button class="btn pale" type="button" data-trouv-brief="copier" data-id="${esc(x.id)}">Copier</button></p></details>` : ""}
      ${habit ? habit.corps : ""}
      <div class="gestes">${habit ? habit.gestes : x.statut === "utilisee" ? "" : btnDep("t:" + x.id)}${habit ? "" : gestes}</div>${habit || x.statut === "utilisee" ? "" : panDep("t:" + x.id)}
    </article>`;
  }
  function vueTrouvailles() {
    if (etat.trouv === undefined) { chargerTrouvailles(); return `<p class="charge">Lecture des trouvailles…</p>`; }
    const deplacees = etat.trouv.filter((x) => x.destination && x.app !== "nouvelle" && !ideeApp(x)).length;
    // Une idée déplacée de Contenu › Apps vers une app ne revient plus ici (Francois, 14 décembre 2026) : elle est sur la page de l’app
    const versApps = etat.trouv.filter((x) => !x.destination && x.origine).length;
    const tout = etat.trouv.filter((x) => !x.destination && x.app !== "nouvelle" && !x.origine);
    // Plus de puces d’app ni d’état (Francois, 12 décembre 2026) : seulement ce qui reste à traiter; l’app est sur chaque carte.
    // Les trouvailles traitées (utilisées, écartées) restent consultables par un lien discret en bas.
    // Quatre pastilles (Francois, 17 décembre 2026) : Nouvelles, Analysées, Retenues, Réalisées; les écartées par un lien discret en bas
    const nb = (k) => tout.filter((x) => x.statut === k).length, ecartees = tout.filter((x) => x.statut === "ecartee");
    if (!etat.statutTrouv) etat.statutTrouv = (ORDRE_TROUV.find(([k]) => nb(k)) || ORDRE_TROUV[1])[0];
    const choisi = etat.trouvTraitees ? "ecartee" : etat.statutTrouv, vus = tout.filter((x) => x.statut === choisi);
    const pastilles = `<div class="filtres" role="group" aria-label="État">${ORDRE_TROUV.map(([k, m]) => `<button class="filtre" type="button" data-statut-trouv="${k}" aria-pressed="${choisi === k}">${m} (${nb(k)})</button>`).join("")}</div>`;
    const vide = !tout.length ? "Aucune trouvaille pour l'instant. Partagez un lien avec le bouton « L’Établi » de l’iPhone, ou écrivez à trouvailles@in.letabli.ai : il arrivera ici." : `Aucune trouvaille ${{ nouvelle: "nouvelle", analysee: "analysée", retenue: "retenue", utilisee: "réalisée", ecartee: "écartée" }[choisi]}.`;
    return (etat.trouvErreur ? `<div class="bandeau">Les trouvailles n'ont pas pu être lues : ${esc(etat.trouvErreur)}.</div>` : "") +
      section("Trouvaille", "Écrivez à trouvailles@in.letabli.ai depuis votre adresse. Mettez le nom de l'app dans l'objet (« Fanion », « Coup de main »…) ; sinon Claude choisit, et vous pouvez changer l'app ici.",
        // Chaque pastille dit ce qu’elle montre et ce qu’on y fait (Francois, 17 décembre 2026 : « peu de choses changent »)
        pastilles + `<p class="sous">${esc(SOUS_TROUV[choisi] || "")}</p>` +
        (choisi === "nouvelle" && nb("nouvelle") && etat.role !== "lecture" ? `<p><button class="btn" type="button" data-trouv-tout-analyser>Analyser</button> <small class="gris">${nb("nouvelle") > 1 ? `les ${nb("nouvelle")} trouvailles` : "la trouvaille"}, ${nb("nouvelle") * 0.001 * TAUX < 0.01 ? "moins de 1 ¢" : `environ ${esc(cad(nb("nouvelle") * 0.001 * TAUX))}`}</small></p>` : "") +
        liste(vus.slice(0, 100).map((x) => ficheTrouvaille(x)), vide) +
        (etat.trouvTraitees ? `<p><button class="lien" type="button" data-statut-trouv="${esc(etat.statutTrouv)}">← Retour</button></p>`
          : ecartees.length ? `<p><button class="lien" type="button" data-statut-trouv="traitees">Écartées (${ecartees.length})</button></p>` : "") +
        (deplacees ? `<p class="note">${pl(deplacees, "trouvaille déplacée", "trouvailles déplacées")} ailleurs (Animation, Texte ou En cours) : ${deplacees > 1 ? "elles n’apparaissent" : "elle n’apparaît"} plus ici.</p>` : "") +
        (versApps ? `<p class="note">${pl(versApps, "idée déplacée", "idées déplacées")} de Communication › Idée › Nouvelle app vers une app : ${versApps > 1 ? "elles sont" : "elle est"} sur la page de l’app, onglet Opérations.</p>` : "")) + sectionPartage();
  }
  // ---------- Bouton de partage « L’Établi » (raccourci Apple, menu Partager de l’iPhone et de l’iPad) : la clé du compte, montrée une seule fois
  const ADRESSE_PARTAGE = `${URL_SB}/functions/v1/trouvaille-partage`;
  async function chargerPartage(action = "partage.etat") {
    if (etat.partageEnCours) return;
    etat.partageEnCours = true;
    try { const r = await appel({ action }); etat.partage = r.cle || null; etat.partageNouvelle = r.nouvelle || ""; etat.partageErreur = ""; }
    catch (e) { etat.partage = etat.partage || null; etat.partageErreur = e.message; }
    etat.partageEnCours = false;
    if (["trouvailles", "vigie"].includes(etat.vue)) rendre();
  }
  function sectionPartage() {
    if (etat.role === "lecture") return "";
    if (etat.partage === undefined) { chargerPartage(); return ""; }
    const k = etat.partage, quand = (x) => new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(x));
    const cle = etat.partageNouvelle || "VOTRE-CLÉ";
    const etatCle = etat.partageNouvelle
      ? `<div class="bandeau">Votre clé (elle ne sera plus montrée : copiez-la maintenant dans le raccourci) :</div>
         <p><input class="champ cle-raccourci" readonly value="${esc(etat.partageNouvelle)}" aria-label="Clé du raccourci"></p>
         <p><button class="btn" type="button" data-partage="copier">Copier</button></p>`
      : k ? `<p>Clé active (se termine par <b>${esc(k.fin)}</b>), créée le ${esc(quand(k.cree))}. ${k.utilisee ? `Dernier envoi : ${esc(quand(k.utilisee))}.` : "Aucun envoi pour l’instant."}</p>
         <p><button class="btn pale" type="button" data-partage="creer">Remplacer</button> <button class="lien" type="button" data-partage="annuler">Désactiver</button></p>`
      : `<p>Aucune clé pour l’instant.</p><p><button class="btn" type="button" data-partage="creer">Créer</button></p>`;
    return section("Bouton de partage « L’Établi »", "Sur l’iPhone et l’iPad : Partager › L’Établi, et la trouvaille arrive ici, rangée comme un courriel. Une seule clé à la fois ; l’annuler coupe le bouton tout de suite.",
      (etat.partageErreur ? `<div class="bandeau">${esc(etat.partageErreur)}</div>` : "") + etatCle +
      `<details class="plus"><summary>Installer le raccourci (5 minutes, une fois par appareil)</summary><ol class="lettre">
        <li>Ouvrez cette page sur l’iPhone, créez la clé et copiez-la (ou faites-le ici et envoyez-la-vous par AirDrop).</li>
        <li>Ouvrez l’app <b>Raccourcis</b>, touchez <b>+</b>, puis nommez le raccourci <b>L’Établi</b>.</li>
        <li>Touchez <b>ⓘ</b> (en bas) et activez <b>Afficher dans la feuille de partage</b>. Dans « Reçoit », gardez <b>URL</b>, <b>Texte</b>, <b>Images</b> et <b>Fichiers</b>.</li>
        <li>Ajoutez l’action <b>Obtenir les images de l’entrée</b> (entrée : <i>Entrée du raccourci</i>).</li>
        <li>Ajoutez l’action <b>Obtenir le contenu de l’URL</b>. Adresse : <code>${esc(ADRESSE_PARTAGE)}</code>. Touchez la flèche pour voir plus :
          <ul><li>Méthode : <b>POST</b></li>
          <li>En-têtes : ajoutez <b>Authorization</b>, valeur <code>Bearer ${esc(cle)}</code> (le mot Bearer, une espace, puis la clé)</li>
          <li>Corps de la requête : <b>Formulaire</b>. Champ <b>texte</b> (Texte) = <i>Entrée du raccourci</i>. Champ <b>image</b> (Fichier) = <i>Images</i>.</li></ul></li>
        <li>Ajoutez l’action <b>Afficher la notification</b> avec <i>Contenu de l’URL</i> : elle dira « Trouvaille envoyée à L’Établi ✓ ».</li>
        <li>Essayez : dans Instagram, Partager › (plus d’options) › <b>L’Établi</b>. La trouvaille apparaît ici en quelques secondes.</li>
        <li>Pour ajouter un mot ou une dictée : dupliquez le raccourci (« L’Établi + note »), ajoutez au début <b>Demander une entrée</b> (Texte), et dans le formulaire un champ <b>note</b> (Texte) = <i>Entrée demandée</i>. Le micro du clavier permet de dicter.</li>
      </ol><p class="note">Sur l’iPad, refaites les mêmes étapes avec la même clé. Si un appareil est perdu, touchez « Nouvelle clé » : l’ancienne cesse de fonctionner.</p></details>`);
  }
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-partage]"); if (!b) return;
    const geste = b.dataset.partage;
    if (geste === "copier") {
      try { await navigator.clipboard.writeText(etat.partageNouvelle); toast("Clé copiée."); } catch { toast("La copie n’a pas fonctionné : touchez la clé pour la sélectionner.", true); }
      return;
    }
    if (geste === "annuler" && !(await confirmer({ titre: "Annuler la clé?", texte: "Le bouton de partage cessera de fonctionner sur tous vos appareils, jusqu’à ce que vous créiez une nouvelle clé.", bouton: "Désactiver" }))) return;
    if (geste === "creer" && etat.partage && !(await confirmer({ titre: "Créer une nouvelle clé?", texte: "L’ancienne cesse de fonctionner tout de suite : il faudra coller la nouvelle dans le raccourci de chaque appareil.", bouton: "Remplacer" }))) return;
    b.disabled = true;
    await chargerPartage(geste === "annuler" ? "partage.annuler" : "partage.creer");
  });
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-filtre-trouv],[data-statut-trouv],[data-trouv]"); if (!b) return;
    if (b.dataset.filtreTrouv) { etat.filtreTrouv = b.dataset.filtreTrouv; return rendre(); }
    if (b.dataset.statutTrouv) { etat.trouvTraitees = b.dataset.statutTrouv === "traitees"; if (!etat.trouvTraitees) etat.statutTrouv = b.dataset.statutTrouv; return rendre(); }
    const id = b.dataset.trouv, statut = b.dataset.statut, x = (etat.trouv || []).find((y) => y.id === id); if (!x) return;
    // Vers la banque d’idées (Le Fanion › Opérations › Animations, « 2. Banque d’idées ») : l’idée garde le titre et le lien, la trouvaille quitte la liste
    if (statut === "banque") {
      const app = APPS_TROUV.includes(x.app) && x.app !== "holdingai" ? x.app : "fanion";
      if (!(await confirmer({ titre: "Déplacer vers la banque d’idées?", texte: `« ${x.titre || "Trouvaille"} » devient une idée de ${nomApp[app] || app} dans Le Fanion › Opération › Animation › Banque d’idées, avec son lien. La trouvaille quitte la liste (ses images ne suivent pas).`, bouton: "Déplacer" }))) return;
      b.disabled = true;
      const l = (x.liens || [])[0] || {}, desc = [l.titre && l.titre !== x.titre ? l.titre : "", l.url || ""].filter(Boolean).join(" · ");
      try {
        const r2 = await pontApp("compte", { action: "idee_animation_ecrire", app, titre: String(x.titre || "Trouvaille").slice(0, 200), section: "", description: desc.slice(0, 4000),
          source: "trouvaille", source_detail: "Communication › Trouvaille", etape: "recue" });
        if (etat.d && etat.d.compte) etat.d.compte.idees_animation = [r2.idee, ...(etat.d.compte.idees_animation || [])];
        try { await appel({ action: "trouvaille.supprimer", id }); etat.trouv = etat.trouv.filter((y) => y.id !== id); }
        catch (e2) { toast("L’idée est dans « Reçu », mais la trouvaille n’a pas pu être retirée : effacez-la à la main.", true); }
        rendre(); toast(`« ${r2.idee.titre} » est dans « Reçu » des animations.`);
      } catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (statut === "effacer") {
      if (!(await confirmer({ titre: "Effacer la trouvaille?", texte: `« ${x.titre} » et ses images seront effacés. On ne peut pas revenir en arrière.`, bouton: "Effacer" }))) return;
      b.disabled = true;
      try { await appel({ action: "trouvaille.supprimer", id }); etat.trouv = etat.trouv.filter((y) => y.id !== id); rendre(); toast("Trouvaille effacée."); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    b.disabled = true;
    try { await appel({ action: "trouvaille.statut", id, statut }); x.statut = statut; rendre(); toast(`Trouvaille : ${STATUTS_TROUV[statut][0].toLowerCase()}.`); }
    catch (err) { b.disabled = false; toast(err.message, true); }
  });
  // « Analyser » toutes les nouvelles, une à la fois (le plafond de 1 $ par jour reste vérifié par le serveur)
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-trouv-tout-analyser]"); if (!b) return;
    const lot = (etat.trouv || []).filter((x) => x.statut === "nouvelle" && !x.destination && x.app !== "nouvelle" && !x.origine);
    b.disabled = true; let n = 0;
    for (const x of lot) {
      b.textContent = `Analyse ${++n} sur ${lot.length}…`;
      try { const r = await appel({ action: "trouvaille.analyser", id: x.id }); x.analyse_ia = r.analyse_ia; if (r.statut) x.statut = r.statut; }
      catch (err) { toast(err.message, true); break; }
    }
    rendre(); toast("Analyse terminée.");
  });
  // Analyser de nouveau, et le brief (produire, voir, copier) : Francois, 17 décembre 2026
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-trouv-analyser],[data-trouv-brief]"); if (!b) return;
    const id = b.dataset.trouvAnalyser || b.dataset.id, x = (etat.trouv || []).find((y) => y.id === id); if (!x) return;
    etat.briefs = etat.briefs || {};
    if (b.dataset.trouvAnalyser) {
      b.disabled = true; b.textContent = "Analyse…";
      try { const r = await appel({ action: "trouvaille.analyser", id }); x.analyse_ia = r.analyse_ia; if (r.statut) x.statut = r.statut; rendre(); }
      catch (err) { b.disabled = false; b.textContent = "Analyser"; toast(err.message, true); }
      return;
    }
    const g = b.dataset.trouvBrief;
    if (g === "copier") { try { await navigator.clipboard.writeText(etat.briefs[id].texte); toast("Brief copié."); } catch { toast("La copie n’a pas fonctionné.", true); } return; }
    if (g === "produire" && !(await confirmer({ titre: "Produire le brief?", texte: `Claude écrit le brief de développement de « ${x.titre || "Trouvaille"} » à partir de ce qui est connu (environ 0,25 $, dans le plafond de 1 $ par jour). Il reste interne : vous seul le voyez.`, bouton: "Produire" }))) return;
    b.disabled = true; const avant = b.textContent; b.textContent = g === "produire" ? "Claude écrit le brief… (1 à 2 minutes)" : "Lecture…";
    try {
      const r = await appel({ action: g === "produire" ? "trouvaille.brief" : "trouvaille.brief_lire", id });
      if (!r.brief) throw new Error("Aucun brief pour cette trouvaille.");
      etat.briefs[id] = r.brief; x.brief_le = r.brief.le; rendre();
    } catch (err) { b.disabled = false; b.textContent = avant; toast(err.message, true); }
  });
  $("#page").addEventListener("change", async (e) => {
    const dep = e.target.closest("[data-trouv-deplacer]"); if (!dep) return; // (ancien choix « En faire », gardé pour les fiches qui l’affichent encore)
    const x = (etat.trouv || []).find((y) => y.id === dep.dataset.trouvDeplacer); if (!x) return;
    const avant = x.destination || "", vers = dep.value; dep.disabled = true;
    try { await appel({ action: "trouvaille.deplacer", id: x.id, destination: vers || null }); x.destination = vers || null; rendre(); toast(`Rangée dans ${{ animation: "Le Fanion › Opération › Animation", texte: "Contenu › Texte" }[vers] || "Communication › Trouvaille"}.`); }
    catch (err) { dep.value = avant; dep.disabled = false; toast(err.message, true); }
  });
  // « Vers Texte » et « Vers Idée » : la trouvaille va dans Contenu › Texte (Reçu) ou Communication › Idée › Nouvelle app (Reçu)
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-trouv-vers]"); if (!b) return;
    const x = (etat.trouv || []).find((y) => y.id === b.dataset.id); if (!x) return;
    const vers = b.dataset.trouvVers; b.disabled = true;
    try { await appel({ action: "trouvaille.deplacer", id: x.id, destination: vers }); x.destination = vers; if (vers === "amelioration" && !x.etape) x.etape = "recu";
      rendre(); toast(`« ${x.titre || "Trouvaille"} » est dans ${vers === "texte" ? "Contenu › Texte" : vers === "encours" ? "En cours" : "Communication › Idée › Nouvelle app"}.`); }
    catch (err) { b.disabled = false; toast(err.message, true); }
  });
  $("#page").addEventListener("change", async (e) => {
    const sel = e.target.closest("[data-trouv-app]"); if (!sel) return;
    const x = (etat.trouv || []).find((y) => y.id === sel.dataset.trouvApp); if (!x) return;
    const avant = x.app; sel.disabled = true;
    try { await appel({ action: "trouvaille.app", id: x.id, app: sel.value }); x.app = sel.value; x.aiguillage = "manuel"; rendre(); toast(`Rangée sous ${nomApp[sel.value] || sel.value}.`); }
    catch (err) { sel.value = avant; sel.disabled = false; toast(err.message, true); }
  });

  // ---------- morceaux d'écran
  function ficheAvis(a, app) {
    const cle = `${app}:${a.id}`, e = etatAvis(a);
    const qui = app === "commis" ? [a.prenom, a.ville].filter(Boolean).join(", ") || "Sans nom" : [a.prenom, a.groupe].filter(Boolean).join(", ") || "Sans nom";
    const gestes = [];
    if (e !== "publie") gestes.push(`<button class="btn" data-avis="${esc(cle)}" data-etat="publie" ${a.accord ? "" : "disabled"}>Publier</button>`);
    if (e === "publie") gestes.push(`<button class="btn pale" data-avis="${esc(cle)}" data-etat="attente">Retirer</button>`);
    if (e === "attente") gestes.push(`<button class="btn pale" data-avis="${esc(cle)}" data-etat="ecarte">Écarter</button>`);
    if (e === "ecarte") gestes.push(`<button class="btn pale" data-avis="${esc(cle)}" data-etat="attente">Remettre</button>`);
    return `<article class="fiche">
      ${tamponAvis(a, cle)}
      <div class="tete">${puce(app)}<b>${esc(qui)}</b><span>${esc(jour(a.cree))}</span>${a.etoiles ? `<span class="etoiles" aria-label="${a.etoiles} sur 5">${"★".repeat(a.etoiles)}${"☆".repeat(5 - a.etoiles)}</span>` : ""}${app === "commis" && a.foyer ? `<span>foyer ${esc(a.foyer)}</span>` : ""}</div>
      <blockquote>${esc(a.texte)}</blockquote>
      ${a.accord ? "" : `<p class="note alerte">La personne n'a pas accepté l'affichage sur le site. Cet avis reste privé.</p>`}
      <div class="gestes">${gestes.join("")}</div>
    </article>`;
  }
  const ficheDemande = (q) => `<article class="fiche">
      <div class="tete">${puce("fanion")}<b>${esc(q.nom)}</b><span>${esc(q.par)}${q.groupe ? `, ${esc(q.groupe)}` : ""}</span><span>${esc(jour(q.cree))}</span></div>
      ${q.lien ? `<p><a href="${esc(/^https?:\/\//i.test(q.lien) ? q.lien : "https://" + q.lien)}" target="_blank" rel="noopener noreferrer">${esc(q.lien)}</a></p>` : ""}
      ${q.texte ? `<blockquote>${esc(q.texte)}</blockquote>` : ""}
      <div class="gestes"><button class="btn pale" data-demande="${esc(q.id)}">Traitée</button></div>
    </article>`;
  // « Demandes » d’une app (Francois, 16 décembre 2026) : une seule section, avec le type de demande propre à l’app.
  // Le Fanion : des jeux (Banque de jeux) et des terrains (demandes des organisateurs). Une autre app ajoute ses types ici.
  const TYPES_DEMANDES = { fanion: [["jeux", "Jeu", "demande de jeu", "demandes de jeux"], ["terrains", "Terrain", "demande de terrain", "demandes de terrains"]] };
  function sectionDemandes(k, parType) {
    const types = (TYPES_DEMANDES[k] || []).filter(([x]) => parType[x] !== undefined);
    const choisi = types.some(([x]) => x === etat.demandesType) ? etat.demandesType : "";
    const nb = (x) => (parType[x] || []).length, total = types.reduce((s, [x]) => s + nb(x), 0);
    const pastilles = `<div class="filtres">${[["", "Tout", total], ...types.map(([x, m]) => [x, m, nb(x)])].map(([x, m, n]) => `<button class="filtre" data-demandes-type="${x}" aria-pressed="${choisi === x}">${m} (${n})</button>`).join("")}</div>`;
    const vus = types.filter(([x]) => !choisi || x === choisi);
    const enLecture = vus.filter(([x]) => parType[x] === null).map(([, , un]) => un.replace(/^demande de /, ""));
    const l = vus.flatMap(([x, m]) => (parType[x] || []).map((d) => ({ ...d, type: m }))).sort((a, b) => t(b.cree) - t(a.cree));
    const vide = choisi ? `Aucune ${types.find(([x]) => x === choisi)[2]} en attente.` : "Aucune demande en attente.";
    return section("Demande", "Ce que les gens demandent dans l’app, selon le type de demande.", pastilles +
      (enLecture.length ? `<p class="note">Lecture des demandes (${esc(enLecture.join(", "))})…</p>` : "") +
      liste(l.map((d) => d.html.replace('<article class="fiche">', `<article class="fiche"><span class="tampon neutre">${esc(d.type)}</span>`)), vide));
  }
  const ficheDemandeTerrain = (p) => `<article class="fiche">
      <div class="tete">${puce("fanion")}<b>${esc((p.course || {}).name || "Terrain")}</b><span>${esc(p.proposePar || "un joueur")}${p.groupeNom ? `, ${esc(p.groupeNom)}` : ""}</span><span>${esc(ilYA(p.cree))}</span></div>
      <p>${p.type === "maj" ? "Mise à jour d’un terrain de la banque." : "Nouveau terrain à ajouter à la banque."}</p>
      <div class="gestes"><button class="btn pale" type="button" data-demande-terrain="${esc(p.id)}">Ouvrir</button></div>
    </article>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-demandes-type],[data-demande-terrain]"); if (!b) return;
    if (b.hasAttribute("data-demandes-type")) { etat.demandesType = b.dataset.demandesType; return rendre(); }
    TT.etape = "recu"; TT.id = null; aller("terrains"); window.scrollTo({ top: 0 });
  });
  const ficheQuestion = (q) => `<article class="fiche">
      <div class="tete"><b>${esc(moment(q.cree))}</b>${q.foyer ? `<span>foyer ${esc(q.foyer)}</span>` : ""}${q.contexte ? `<span>écran ${esc(q.contexte)}</span>` : ""}</div>
      <blockquote>${esc(q.question)}</blockquote>
      ${q.reponse ? `<details><summary>Voir la réponse</summary><p class="reponse">${esc(q.reponse.replace(/\[\[ecran:[^\]]*\]\]/g, "").trim())}</p></details>` : ""}
    </article>`;
  const section = (titre, sous, corps) => `<section class="section"><h2>${titre}</h2>${sous ? `<p class="sous">${sous}</p>` : ""}${corps}</section>`;
  const liste = (items, vide) => (items.length ? `<div class="liste">${items.join("")}</div>` : `<p class="vide">${vide}</p>`);
  const chiffres = (paires) => `<div class="chiffres">${paires.map(([n, mot]) => `<div class="chiffre"><b>${n}</b><span>${mot}</span></div>`).join("")}</div>`;
  const table = (entetes, lignes, vide) => (lignes.length
    ? `<div class="table-boite"><table><thead><tr>${entetes.map((h) => `<th${h.n ? ' class="n"' : ""}>${h.html || h.t}</th>`).join("")}</tr></thead><tbody>${lignes.map((l) => `<tr>${l.map((c, i) => `<td data-t="${esc(entetes[i].t)}" class="${i === 0 ? "principal" : ""}${entetes[i].n ? " n" : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<p class="vide">${vide}</p>`);

  // ---------- idées, sondages et nouveautés du Commis
  const TYPES = { idee: ["💡", "Idée"], probleme: ["🐞", "Problème"], question: ["?", "Question ou problème"], aime: ["❤️", "J'aime"], autre: ["💬", "Commentaire"] };
  const STATUTS = { recue: "À lire", etudiee: "À l'étude", prevue: "Prévue", faite: "Faite", non: "Non retenue" };
  const SOURCES = { app: "", beta: "🧪 envoyée du bêta", sondage: "réponse au sondage", rosalie: "proposée par Catherine", fenetre: "petite fenêtre commune", boite: "boîte à idées de letabli.ai" };
  // Idées et questions envoyées avec 💡 et ? par la petite fenêtre commune des apps (table idees du compte commun)
  const ETATS_IDEE_COMPTE = { recue: "recue", a_explorer: "etudiee", en_validation: "etudiee", en_developpement: "prevue", disponible: "faite", non_retenue: "non" };
  const APP_DOMAINE = { lecoupdemain: "coupdemain", laremise: "remise", labobine: "bobine", ledebours: "debours", lescale: "escale", lechange: "echange", legousset: "gousset", lepourquoi: "pourquoi",
    lanostalgie: "nostalgie", levestibule: "vestibule", ladonne: "donne", lavoute: "voute", leseuil: "seuil", letiroir: "tiroir", leplumeau: "plumeau", lefanion: "fanion",
    fanion: "fanion", laccord: "accord", lecommis: "commis", letabli: "holdingai" };
  // Une adresse bêta (beta.lefanion.ai, bobine-beta….workers.dev) est rangée sous son app et marquée « bêta » (13 décembre 2026)
  const hoteSource = (source) => String(source || "").toLowerCase().trim().replace(/^https?:\/\//, "").split(/[/?#]/)[0];
  const sourceBeta = (source) => { const h = hoteSource(source); return /^beta\./.test(h) || /^[a-z0-9]+-beta\./.test(h); };
  const appDeSource = (source) => { const d = hoteSource(source).replace(/^(app|www|beta)\./, "").split(".")[0].replace(/-beta$/, ""); return APP_DOMAINE[d] || (nomApp[d] && d !== "holdingai" ? d : "holdingai"); };
  const ideesDuCompte = (liste) => (liste || []).map((x) => {
    const boite = appDeSource(x.source) === "holdingai", question = x.contexte === "Question ou pépin";
    const details = [!question && x.contexte ? `Contexte : ${x.contexte}` : "", x.frequence ? `Fréquence : ${x.frequence}` : "", x.solution_actuelle ? `Aujourd'hui : ${x.solution_actuelle}` : ""].filter(Boolean).join(" · ");
    return { id: x.id, origine: "compte", app: appDeSource(x.source), type: question ? "question" : "idee", statut: ETATS_IDEE_COMPTE[x.statut] || "recue", cree: x.cree_le,
      prenom: x.prenom || "", texte: x.probleme || "", courriel: x.courriel || "", contact_ok: !!x.courriel, contact: x.courriel || "", appareil: details, source: boite ? "boite" : sourceBeta(x.source) ? "beta" : "fenetre" };
  });
  // ---------- « Déplacer » (11 décembre 2026, demande de Francois) : le même geste pour une trouvaille, une idée ou un problème,
  // vers n’importe quelle app ou « Nouvelle app ». L’élément garde son type, son texte, son auteur et sa date.
  // Une trouvaille change vraiment d’app. Une idée ou un problème d’un membre reste dans la base de son app d’origine (i.app ne change
  // jamais : les réponses en dépendent); CLASSE dit seulement où la console le range.
  let CLASSE = {}, classeErreur = "";
  const DEP = { ouvert: "", vers: {}, dernier: null, enCours: false };
  const lieuIdee = (i) => CLASSE[cleAvis(i)] || i.app || "commis";
  const lieuTesteur = (a) => CLASSE[cleAvisTesteur(a)] || cleApp(a.app);
  const versApp = (k) => k === "nouvelle" ? "Communication › Idée › Nouvelle app" : nomApp[k] || k;
  const appsTriees = () => APPS_TROUV.map((a) => [a, nomApp[a] || a]).sort((a, b) => a[1].localeCompare(b[1], "fr"));
  const court = (s) => { const x = String(s || "").trim(); return x.length > 60 ? x.slice(0, 60) + "…" : x; };
  const classer = async (cle, origine, app) => { await appel({ action: "classement.deplacer", cle, app: app === origine ? "" : app }); if (app === origine) delete CLASSE[cle]; else CLASSE[cle] = app; };
  // « t:<id> » une trouvaille, « i:<app>|<id> » une idée ou un problème, « a:<testeur|id> » l’avis d’un testeur
  function objetDep(k) {
    const sorte = k[0], cle = k.slice(2);
    if (sorte === "t") {
      const x = (etat.trouv || []).find((y) => y.id === cle); if (!x) return null;
      return { titre: x.titre || "Trouvaille", lieu: x.app, dest: x.destination || null,
        // Dans « Nouvelle app », la trouvaille n’est plus rangée avec les animations ou les textes; « Annuler » la remet où elle était
        mettre: async (app, dest) => {
          const d = dest !== undefined ? dest : app === "nouvelle" ? null : x.destination || null;
          if (d !== (x.destination || null)) { await appel({ action: "trouvaille.deplacer", id: cle, destination: d }); x.destination = d; }
          await appel({ action: "trouvaille.app", id: cle, app }); x.app = app; x.aiguillage = "manuel"; },
        voir: () => { if (x.app === "nouvelle" || ideeApp(x)) { NA.etape = ongletNouv(x)[0]; return aller("nouvelles"); } if (x.destination) return allerSuite(x, x.destination); etat.trouvTraitees = x.statut === "ecartee"; if (!etat.trouvTraitees) etat.statutTrouv = x.statut; aller("trouvailles"); } };
    }
    if (sorte === "a") {
      const a = (((etat.d || {}).compte || {}).avis_testeurs || []).find((y) => cleAvisTesteur(y) === cle); if (!a) return null;
      return { titre: court(a.texte), lieu: lieuTesteur(a), mettre: (app) => classer(cle, cleApp(a.app), app), voir: () => { etat.commVia = "voix"; aller(lieuTesteur(a) === "nouvelle" ? "nouvelles" : "beta"); } };
    }
    const i = (((etat.d || {}).retour || {}).idees || []).find((y) => cleAvis(y) === cle); if (!i) return null;
    return { titre: court(i.texte), lieu: lieuIdee(i), mettre: (app) => classer(cle, i.app || "commis", app),
      voir: () => { if (lieuIdee(i) === "nouvelle") return aller("nouvelles"); etat.appIdee = lieuIdee(i); if (i.type === "question") { etat.filtreProbleme = i.statut; return aller("problemes"); } if (i.source === "beta") { etat.filtreBeta = i.statut; etat.commVia = "plateforme"; return aller("beta"); } etat.filtreIdee = i.statut; aller("idees"); } };
  }
  const btnDep = (k) => etat.role === "lecture" || DEP.ouvert === k || (k[0] !== "t" && classeErreur) ? "" : `<button class="btn pale" type="button" data-dep="ouvrir" data-k="${esc(k)}">${k[0] === "t" ? "→ App" : "Déplacer"}</button>`; // trouvaille : « Vers App » (Francois, 17 décembre 2026)
  function panDep(k) {
    const o = DEP.ouvert === k && objetDep(k); if (!o) return "";
    const v = DEP.vers[k] || "", b = (g, mot, cls, off) => `<button class="${cls}" type="button" data-dep="${g}" data-k="${esc(k)}" ${off || DEP.enCours ? "disabled" : ""}>${mot}</button>`;
    // L’app où l’élément est déjà rangé reste dans la liste, grisée « (déjà ici) », pour qu’aucune app ne semble manquer (Francois, 17 décembre 2026)
    const choix = (o.lieu === "nouvelle" ? [] : [["nouvelle", "Communication › Idée › Nouvelle app"]]).concat(appsTriees());
    return `<div class="preuve vg-suite"><label class="choix-app">${k[0] === "t" ? "Choisir l’app" : "Déplacer vers"} <select data-dep-vers="${esc(k)}"><option value="">Choisir</option>${choix.map(([a, m]) => a === o.lieu ? `<option value="" disabled>${esc(m)} (déjà ici)</option>` : `<option value="${a}" ${v === a ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <div class="gestes">${b("faire", k[0] === "t" ? "Confirmer" : "Déplacer", "btn", !v)}${b("fermer", "Fermer", "lien")}</div></div>`;
  }
  // En haut de l’écran où le geste s’est fait, jusqu’au prochain changement d’écran
  function bandeauDep() {
    const x = DEP.dernier; if (!x || x.vue !== etat.vue) { DEP.dernier = null; return ""; }
    const o = objetDep(x.k); if (!o || o.lieu !== x.vers) return "";
    return `<div class="bandeau" role="status">« ${esc(court(o.titre))} » : déplacé vers ${esc(versApp(x.vers))}. <button class="lien" type="button" data-dep="voir" data-k="${esc(x.k)}">Voir</button> <button class="lien" type="button" data-dep="annuler" data-k="${esc(x.k)}" ${DEP.enCours ? "disabled" : ""}>Annuler</button></div>`;
  }
  $("#page").addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.depVers; if (k) { DEP.vers[k] = e.target.value; rendre(); } });
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-dep]"); if (!b) return;
    const k = b.dataset.k, g = b.dataset.dep, o = objetDep(k);
    if (g === "ouvrir" || g === "fermer") { DEP.ouvert = g === "ouvrir" ? k : ""; delete DEP.vers[k]; return rendre(); }
    if (!o) return;
    if (g === "voir") return o.voir();
    const vers = DEP.vers[k], der = DEP.dernier; if (DEP.enCours || (g === "faire" ? !vers : !der)) return;
    DEP.enCours = true; rendre();
    try {
      if (g === "faire") { await o.mettre(vers); DEP.dernier = { k, vers, avant: o.lieu, dest: o.dest, vue: etat.vue }; DEP.ouvert = ""; delete DEP.vers[k]; toast(`Déplacé vers ${versApp(vers)}.`); window.scrollTo({ top: 0 }); }
      else { await o.mettre(der.avant, der.dest); DEP.dernier = null; toast(`Annulé : de retour dans ${versApp(der.avant)}.`); }
    } catch (err) { toast(err.message, true); }
    DEP.enCours = false; rendre();
  });
  // L'avis de Claude sur une idée (fonction console-idee-avis) : gardé par app + id
  const VERDICTS = { bonne: ["Bonne idée", ""], a_creuser: ["À creuser", " attente"], pas_maintenant: ["Pas maintenant", " neutre"], non: ["Pas pour nous", " refus"] };
  const EFFORTS = { petit: "petit effort", moyen: "effort moyen", gros: "gros effort" };
  const cleAvis = (i) => `${i.app || "commis"}|${i.id}`;
  async function appelAvis(corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new Error("Connexion requise.");
    const r = await fetch(`${URL_SB}/functions/v1/console-idee-avis`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erreur || `Erreur ${r.status}`);
    return d;
  }
  async function chargerAvisIdees() {
    if (etat.avisIdees || etat.avisIdeesEnCours) return;
    etat.avisIdeesEnCours = true;
    try { const d = await appelAvis({ action: "tous" }); etat.avisIdees = Object.fromEntries((d.avis || []).map((a) => [`${a.app}|${a.idee_id}`, { ...a.avis, cree: a.cree }])); }
    catch { etat.avisIdees = {}; }
    etat.avisIdeesEnCours = false;
    if (["idees", "problemes", "beta", "applications"].includes(etat.vue)) rendre();
  }
  const blocAvis = (i) => {
    const k = cleAvis(i), a = (etat.avisIdees || {})[k];
    if ((etat.avisEnCours || {})[k]) return `<div class="avis-claude attend"><p class="note">Claude lit l'idée et la compare aux apps…</p></div>`;
    if (!a) return "";
    const [mot, cls] = VERDICTS[a.verdict] || VERDICTS.a_creuser;
    const appsA = (a.apps || []).map((x) => { const c = cleApp(x.app); return `<li>${x.app === "nouvelle" ? `<span class="app"><b>Une nouvelle app</b></span>` : puce(c)} ${esc(x.raison)}</li>`; }).join("");
    return `<div class="avis-claude">
      <div class="tete"><span class="tampon${cls}">${esc(mot)}</span><b>L'avis de Claude</b>${a.effort ? `<span>${esc(EFFORTS[a.effort])}</span>` : ""}${a.cree ? `<span>${esc(moment(a.cree))}</span>` : ""}</div>
      ${a.resume ? `<p class="resume">${esc(a.resume)}</p>` : ""}
      ${a.pourquoi ? `<p>${esc(a.pourquoi)}</p>` : ""}
      ${appsA ? `<p class="note"><b>Où elle a sa place</b></p><ul class="avis-apps">${appsA}</ul>` : ""}
      ${a.prochaine_etape ? `<p class="note"><b>Prochaine étape :</b> ${esc(a.prochaine_etape)}</p>` : ""}
    </div>`;
  };
  const ficheIdee = (i) => {
    const [ic, mot] = TYPES[i.type] || TYPES.autre;
    const tamp = i.statut === "recue" ? `<span class="tampon attente">À lire</span>` : `<span class="tampon${i.statut === "non" ? " neutre" : ""}">${esc(STATUTS[i.statut])}</span>`;
    const autres = Object.keys(STATUTS).filter((k) => k !== i.statut && k !== "recue");
    return `<article class="fiche">
      <div class="tete">${tamp}${puce(lieuIdee(i))}${lieuIdee(i) !== (i.app || "commis") ? `<span>reçu dans ${esc(nomApp[i.app] || "Le Commis")}</span>` : ""}<b>${ic} ${esc(mot)}</b><span>${esc(moment(i.cree))}</span>${i.prenom ? `<span>${esc(i.prenom)}</span>` : ""}${i.foyer ? `<span>${i.app === "fanion" ? "groupe" : "foyer"} ${esc(i.foyer)}</span>` : ""}${i.ecran ? `<span>écran ${esc(i.ecran)}</span>` : ""}${SOURCES[i.source] ? `<span>${esc(SOURCES[i.source])}</span>` : ""}</div>
      <blockquote>${esc(i.texte)}</blockquote>
      ${i.origine === "compte" ? "" : blocAvis(i)}
      ${i.contact_ok && i.contact ? `<p class="note">Accepte d'être contacté·e : <b>${esc(String(i.contact).startsWith("+") ? tel(i.contact) : i.contact)}</b></p>` : ""}
      ${i.appareil ? `<p class="note">${esc(i.appareil)}</p>` : ""}
      ${i.reponse ? `<div class="message envoye"><p class="note"><b>Votre réponse</b>, ${esc(moment(i.repondu))} · la personne la voit dans l'app</p><p class="lettre">${esc(i.reponse)}</p></div>` : ""}
      ${i.origine === "compte" ? `<div class="gestes">
        ${i.courriel ? `<a class="btn pale" href="mailto:${esc(i.courriel)}?subject=${esc(encodeURIComponent(`Votre message à ${nomApp[i.app] || "L’Établi"}`))}">Répondre</a>` : `<span class="note">Pas de courriel laissé : on ne peut pas répondre.</span>`}
        ${autres.map((k) => `<button class="btn pale" data-idee="${esc(i.id)}" data-g="statut" data-statut="${k}">${esc(STATUTS[k])}</button>`).join("")}
        ${btnDep("i:" + cleAvis(i))}<button class="btn pale" data-idee-anim="${esc(i.id)}">Animer</button>
      </div>${panDep("i:" + cleAvis(i))}
    </article>` : `<div class="gestes">
        <button class="btn" data-idee="${esc(i.id)}" data-g="repondre">${i.reponse ? "Modifier" : "Répondre"}</button>
        ${autres.map((k) => `<button class="btn pale" data-idee="${esc(i.id)}" data-g="statut" data-statut="${k}">${esc(STATUTS[k])}</button>`).join("")}
        ${(etat.avisEnCours || {})[cleAvis(i)] ? "" : `<button class="btn pale claude" data-idee-avis="${esc(cleAvis(i))}">${(etat.avisIdees || {})[cleAvis(i)] ? "Redemander" : "Demander"}</button>`}
        ${btnDep("i:" + cleAvis(i))}<button class="btn pale" data-idee-anim="${esc(i.id)}">Animer</button>
        ${i.statut !== "faite" ? `<button class="lien" data-idee="${esc(i.id)}" data-g="annoncer">Annoncer</button>` : ""}
      </div>${panDep("i:" + cleAvis(i))}
    </article>`}`;
  };
  function vueIdees(d) {
    const r = d.retour || { idees: [], sondages: [], nouveautes: [] };
    if (!etat.avisIdees) setTimeout(chargerAvisIdees, 0);
    // Le Commis, Le Fanion et Le Plumeau toujours; les autres apps dès qu'elles ont envoyé un message
    const autresApps = [...new Set(r.idees.map(lieuIdee).filter((k) => k && !["commis", "fanion", "plumeau"].includes(k)))].sort((a, b) => (nomApp[a] || a).localeCompare(nomApp[b] || b, "fr"));
    const APPS = [["tous", "Tout"], ["commis", "Le Commis"], ["fanion", "Le Fanion"], ["plumeau", "Le Plumeau"], ...autresApps.map((k) => [k, nomApp[k] || k])];
    const appF = "tous"; // plus de puces d’app : toutes les apps, l’app est sur chaque idée (Francois, 12 décembre 2026)
    const deLapp = (x) => appF === "tous" || (x.app || "commis") === appF, ici = (x) => appF === "tous" || lieuIdee(x) === appF;
    const ids = r.idees.filter(ici), nvs = r.nouveautes.filter(deLapp);
    // « Nouvelles apps » : les idées d’apps de l’ancien Contenu › Apps, avec leurs étapes et leurs gestes (Francois, 16 décembre 2026)
    if (etat.trouv === undefined && !etat.trouvEnCours) setTimeout(chargerTrouvailles, 0);
    const nbNouv = (etat.trouv || []).filter((x) => (x.app === "nouvelle" || ideeApp(x)) && ["recu", "banque"].includes(ongletNouv(x)[0])).length;
    const F = [["recue", "À lire"], ["etudiee", "À l'étude"], ["prevue", "Prévue"], ["faite", "Faite"], ["non", "Non retenue"], ["tous", "Tout"], ["nouvelles", "Nouvelle app"]]; // « Du bêta » : onglet Messages › Bêta depuis le 12 décembre 2026
    const filtre = F.some(([k]) => k === etat.filtreIdee) ? etat.filtreIdee : "recue";
    // « Du bêta » : ce que les testeurs envoient depuis la version bêta (beta.lefanion.ai…), tous états confondus
    const dansFiltre = (i, k) => k === "tous" || (k === "beta" ? i.source === "beta" : i.statut === k);
    const vis = ids.filter((i) => dansFiltre(i, filtre));
    return `<section class="section">${chiffres([
        [ids.filter((i) => i.statut === "recue").length, "à lire"], [ids.length, "idées et commentaires"],
        [ids.filter((i) => i.statut === "faite").length, "faites"]])}</section>` +
      section("Idée et commentaire", "" +
        ((d.compte || {}).idees_erreur ? ` <b>Les messages de la petite fenêtre commune n'ont pas pu être lus : ${esc(d.compte.idees_erreur)}.</b>` : ""),
        `<div class="filtres">${F.map(([k, mot]) => `<button class="filtre" data-filtreidee="${k}" ${k === filtre ? 'aria-pressed="true"' : ""}>${mot}${k === "nouvelles" ? (etat.trouv ? ` (${nbNouv})` : "") : k !== "tous" ? ` (${ids.filter((i) => dansFiltre(i, k)).length})` : ""}</button>`).join("")}</div>` +
        (filtre === "nouvelles" ? vueNouvelles(d, true) : liste(vis.map(ficheIdee), filtre === "recue" ? "Rien de nouveau à lire." : "Aucune idée dans cette liste.")));
  }

  // GTM : « Annoncer une nouveauté » (déplacé de Messages › Idées par Francois, 12 décembre 2026; même fonction)
  function sectionAnnoncer(d) {
    const nvs = (d.retour || {}).nouveautes || [], appF = "";
    return section("Annoncer une nouveauté", "Pour de vrai, pas une simulation : chaque membre la voit une fois, en haut de l'app, au prochain lancement. Annoncez les améliorations, surtout celles demandées par les membres.",
        `<form class="invite" id="f-nouveaute"><label>Titre<input id="in-nv-titre" required maxlength="120" placeholder="ex. Le bilan accepte maintenant les grammes"></label>
          <label>Détail (facultatif)<input id="in-nv-texte" maxlength="1000" placeholder="Une phrase sur ce qui change et où le trouver"></label>
          <label>Dans quelle app<select id="in-nv-app"><option value="commis" ${appF === "fanion" || appF === "plumeau" ? "" : "selected"}>Le Commis</option><option value="fanion" ${appF === "fanion" ? "selected" : ""}>Le Fanion</option><option value="plumeau" ${appF === "plumeau" ? "selected" : ""}>Le Plumeau</option></select></label>
          <button class="btn" type="submit">Annoncer</button></form>` +
        table([{ t: "Nouveauté" }, { t: "Annoncée" }, { t: "Geste" }], nvs.map((n) => [`${puce(n.app || "commis")} <span class="nom">${esc(n.titre)}</span><small>${esc(n.texte || "")}${n.idee_id ? " · demandée par un membre" : ""}</small>`, esc(jour(n.cree)), `<div class="gestes"><button class="lien" data-nouveaute="${esc(n.id)}">Retirer</button></div>`]), "Aucune nouveauté annoncée pour l'instant."));
  }

  // ---------- vues
  const celluleFoyer = (f) => {
    const p = f.membres.find((m) => m.role === "proprio") || f.membres[0] || {};
    return `<span class="nom">${esc(f.nom)}</span><small>${esc([p.nom, tel(p.telephone), p.email].filter(Boolean).join(", "))}</small>`;
  };
  // Familles et abonnements du Commis : la date de fin, ceux à relancer, combien d’essais deviennent payants, l’argent reçu
  const finFamille = (f, e) => e.cle === "paye" ? (e.mot === "À vie" ? "aucune" : jour(f.paye_jusqua)) : e.cle === "essai" ? jour(f.essai_fin) : jour(t(f.paye_jusqua) > t(f.essai_fin) ? f.paye_jusqua : f.essai_fin);
  function resumeFamilles(fo, paiements) {
    const fondateur = (f) => new Date(t(f.paye_jusqua)).getFullYear() >= 2090;
    const bientot = fo.filter(({ f, e }) => e.cle === "essai" && t(f.essai_fin) - Date.now() <= 7 * JOUR).sort((a, b) => t(a.f.essai_fin) - t(b.f.essai_fin));
    const jugees = fo.filter(({ f, e }) => !fondateur(f) && (e.cle !== "essai" || t(f.paye_jusqua))), payants = jugees.filter(({ f }) => t(f.paye_jusqua));
    const recus = (paiements || []).filter((p) => p.montant), devise = (recus[0] || {}).devise || "cad", debutMois = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const somme = (l) => l.reduce((n, p) => n + (Number(p.montant) || 0), 0);
    return chiffres([[jugees.length ? `${payants.length} sur ${jugees.length}` : "—", jugees.length ? "essais devenus payants" : "aucun essai terminé encore"],
        [esc(argent(somme(recus.filter((p) => t(p.cree) >= debutMois)), devise)), "reçus ce mois-ci"], [esc(argent(somme(recus), devise)), "reçus depuis le début"]]) +
      (bientot.length ? `<p class="note"><b>Essai qui finit dans 7 jours ou moins :</b> ${bientot.map(({ f, e }) => `${esc(f.nom)} (${esc(e.detail)}, le ${esc(jour(f.essai_fin))})`).join(" · ")}. Un bon moment pour leur écrire.</p>`
        : `<p class="note">Aucun essai ne finit dans les 7 prochains jours.</p>`);
  }
  function vueCommis(d) {
    const c = d.commis, fo = c.foyers.map((f) => ({ f, e: forfaitCommis(f) }));
    const nb = (cle) => fo.filter((x) => x.e.cle === cle).length;
    const q = c.questions.filter((x) => x.app === "commis");
    return `<section class="section">${chiffres([[fo.length, fo.length > 1 ? "familles inscrites" : "famille inscrite"], [nb("essai"), "en essai"], [nb("paye"), "abonnées"], [nb("fini"), "terminées"], [fo.filter((x) => Date.now() - t(x.f.cree) < 7 * JOUR).length, "nouvelles depuis 7 jours"]])}</section>` +
      // « Familles et abonnements » (Francois, 18 décembre 2026 : « je ne comprends pas » ; « Tous les 5 » ajouts)
      section("Familles et abonnements", "Chaque famille a 30 jours d’essai gratuit. Quand elle paie, son abonnement d’un an s’ouvre tout seul. Les boutons servent seulement aux cas spéciaux.",
        resumeFamilles(fo, c.paiements) +
        table([{ t: "Famille" }, { t: "État" }, { t: "Fin" }, { t: "Dernière utilisation" }, { t: "Membres", n: 1 }, { t: "Produits", n: 1 }, { t: "Inscrite" }, { t: "Geste" }],
          fo.map(({ f, e }) => [celluleFoyer(f), `${tamponForfait(e)}<small>${esc(e.detail)}</small>`, esc(finFamille(f, e)), f.activite ? esc(ilYA(f.activite)) : "jamais", f.membres.length, f.produits, esc(jour(f.cree)),
            `<div class="gestes"><button class="lien" data-foyer="${esc(f.id)}" data-geste="essai">Prolonger</button><button class="lien" data-foyer="${esc(f.id)}" data-geste="activer">Activer</button>${t(f.paye_jusqua) > Date.now() ? `<button class="lien" data-foyer="${esc(f.id)}" data-geste="retirer">Retirer</button>` : ""}</div>`]),
          "Aucune famille inscrite pour l’instant.")) +
      section("Paiement reçu", "", table([{ t: "Client" }, { t: "Foyer" }, { t: "Reçu" }, { t: "Montant", n: 1 }, { t: "État" }],
        c.paiements.map((p) => [`<span class="nom">${esc(p.nom || p.courriel || "Inconnu")}</span><small>${esc(p.courriel || "")}</small>`, esc(p.foyer || "Non relié"), esc(moment(p.cree)), esc(argent(p.montant, p.devise)), p.active ? `<span class="tampon">Activé</span>` : `<span class="tampon attente">À relier</span>`]),
        "Aucun paiement pour l'instant. Les paiements Stripe du Commis s'inscriront ici dès l'ouverture des ventes.")) +
      section("Question posée au Commis", "Ce que les membres demandent à l'assistant dans l'app. Une question qui revient souvent montre un endroit où l'app accroche.",
        liste(q.map(ficheQuestion), "Aucune question notée pour l'instant. Elles s'inscrivent ici à mesure que les membres en posent."));
  }
  function vueFanion(d) {
    const f = d.fanion, gr = f.groupes.map((g) => ({ g, e: forfaitFanion(g) }));
    const q = d.commis.questions.filter((x) => x.app === "fanion");
    // Depuis le 6 décembre 2026 : lu dans la base Supabase du Fanion par son console-pont (plus Firebase)
    const relier = f.pret ? "" : `<section class="section"><div class="bandeau"><b>Les groupes et les avis du Fanion n’ont pas pu être lus.</b>${f.erreur ? ` ${esc(f.erreur)}` : ""} Rechargez la page pour réessayer.</div></section>`;
    // Onglets : Résumé, Banque de terrains, Répertoire du Québec, Envois et problèmes (maquette, 7 décembre 2026)
    if (!TERR.charge && !TERR.en) setTimeout(chargerTerrains, 0);
    // Depuis le 9 décembre 2026 : un seul onglet « Terrains » (banque et répertoire réunis)
    if (etat.appOnglet === "brief") return sectionBrief("fanion"); // Brief, Fonctionnalités, Feuille de route, Opérations
    const onglets = ongletsApp("fanion", "apercu");
    return onglets + relier + apresTuiles(enBrefApp(d, "fanion"),
      `<section class="section">${chiffres([[gr.length, gr.length > 1 ? "groupes inscrits" : "groupe inscrit"], [gr.filter((x) => x.e.cle === "paye").length, "au forfait Groupe"], [gr.reduce((s, x) => s + (Number(x.g.joueurs) || 0), 0), "joueurs"], [gr.filter((x) => Date.now() - t(x.g.cree) < 7 * JOUR).length, "nouveaux depuis 7 jours"]])}</section>` +
      section("Groupe et forfait", "Après un paiement Stripe, le courriel de Stripe donne le nom du groupe : activez-le ici pour lui ouvrir 32 joueurs pendant 12 mois.",
        table([{ t: "Groupe" }, { t: "Inscrit" }, { t: "Forfait" }, { t: "Joueurs", n: 1 }, { t: "Parties", n: 1 }, { t: "Dernière partie" }, { t: "Geste" }],
          gr.map(({ g, e }) => [`<span class="nom">${esc(g.nom)}</span><small>${esc([g.proprio, g.ref ? `parrainé par ${g.ref}` : ""].filter(Boolean).join(", "))}</small>`, esc(jour(g.cree)) || "Avant les inscriptions",
            `${tamponForfait(e)}<small>${esc(e.detail)}</small>`, `${g.joueurs ?? "?"} / ${e.max}`, g.parties ?? (f.pret ? 0 : "?"), g.derniere_partie ? esc(ilYA(g.derniere_partie)) : f.pret ? "aucune" : "?",
            f.pret ? `<div class="gestes"><button class="lien" data-groupe="${esc(g.id)}" data-geste="activer">${e.cle === "paye" ? "Prolonger" : "Activer"}</button>${g.plan === "groupe" ? `<button class="lien" data-groupe="${esc(g.id)}" data-geste="retirer">Retirer</button>` : ""}</div>` : ""]),
          "Aucun groupe inscrit pour l'instant.")) +
      sectionDemandes("fanion", { jeux: f.pret ? f.demandes.map((q) => ({ cree: q.cree, html: ficheDemande(q) })) : null,
        terrains: TERR.charge ? TERR.demandes.map((p) => ({ cree: p.cree, html: ficheDemandeTerrain(p) })) : null }) +
      section("Question posée au Caddie", "Ce que les joueurs demandent à l'assistant dans l'app.",
        liste(q.map(ficheQuestion), "Aucune question notée pour l'instant. Elles s'inscrivent ici à mesure que les joueurs en posent.")));
  }
  // Aperçu d’une app (Francois, 16 décembre 2026) : « Ce qui vous attend » sous les tuiles de chiffres, plus au-dessus
  function apresTuiles(bref, html) {
    const debut = '<section class="section">', i = html.indexOf("</section>");
    return html.startsWith(debut) && i >= 0 ? html.slice(0, i + 10) + bref + html.slice(i + 10) : bref + html;
  }
  // Les avis des membres sont dans l’onglet Bêta de l’app, plus dans l’Aperçu (Francois, 16 décembre 2026)
  function avisApp(d, k) {
    const src = k === "fanion" ? (d.fanion || {}).avis : k === "commis" ? (d.commis || {}).avis : null;
    return src ? section("Avis", "", liste(src.map((a) => ficheAvis(a, k)), "Aucun avis reçu pour l'instant.")) : "";
  }
  // ---------- Le Fanion : banque de terrains (sortie de l'app le 6 décembre 2026, demande de Francois) ----------
  // Tables terrains, terrains_proposes et cartes_terrains du projet « Le Fanion », lues et changées par son console-pont.
  // Samuel (recherche de la carte et de la fiche sur le web) passe par lefanion.ai/api/terrains, qui accepte l'équipe de la console.
  const TERR = { charge: false, en: false, terrains: [], demandes: [], erreur: "", filtre: "", retires: false, edit: null, samuel: "" };
  const parTerrain = (c) => (c.holes || []).reduce((s, h) => s + (Number(h.par) || 0), 0);
  // ---------- Sources de Samuel (8 décembre 2026) : les sites où Samuel cherche d’abord les terrains, les cartes et les fiches.
  // Table console_sources_golf (base de la console); le Worker du Fanion relit la liste toutes les 10 minutes.
  const SRC = { liste: null, en: false, erreur: "" };
  const PORTEES_SRC = [["quebec", "Terrain du Québec"], ["monde", "Hors Québec"], ["partout", "Partout"]];
  async function chargerSources() {
    if (SRC.en) return; SRC.en = true;
    try { SRC.liste = (await rpc("console_sources_golf", {})) || []; SRC.erreur = ""; }
    catch (e) { SRC.liste = SRC.liste || []; SRC.erreur = e.message; }
    SRC.en = false; if (etat.vue === "fanion") rendre();
  }
  function sectionSources() {
    const titre = "Source de Samuel";
    const sous = "Les sites que Samuel consulte en premier, après le site du club, pour dresser la liste des clubs d’une région, trouver la carte de pointage et préparer la fiche d’un club. Un changement compte pour ses prochaines recherches (dans 10 minutes au plus).";
    if (SRC.liste === null) { chargerSources(); return section(titre, sous, `<p class="charge">Lecture des sources…</p>`); }
    const ecrire = etat.role !== "lecture";
    const choix = (x) => `<select data-src-portee="${esc(x.id)}" aria-label="Où Samuel l’utilise : ${esc(x.nom)}">${PORTEES_SRC.map(([k, m]) => `<option value="${k}" ${x.portee === k ? "selected" : ""}>${m}</option>`).join("")}</select>`;
    const lignes = SRC.liste.map((x) => [`<span class="nom">${esc(x.nom)}</span>`,
      `<a href="https://${esc(x.site)}" target="_blank" rel="noopener noreferrer">${esc(x.site)}</a>`,
      ecrire ? choix(x) : esc((PORTEES_SRC.find(([k]) => k === x.portee) || [, x.portee])[1]),
      ecrire ? `<button class="lien" type="button" data-src-retirer="${esc(x.id)}">Retirer</button>` : ""]);
    const ajout = ecrire ? `<form class="invite sources-ajout" id="f-source">
        <label>Nom<input name="nom" required minlength="2" maxlength="60" placeholder="ex. : Golf Canada"></label>
        <label>Adresse du site<input name="site" required maxlength="120" placeholder="ex. : golfcanada.ca" inputmode="url" autocapitalize="off" spellcheck="false"></label>
        <label>Où Samuel l’utilise<select name="portee">${PORTEES_SRC.map(([k, m]) => `<option value="${k}" ${k === "partout" ? "selected" : ""}>${m}</option>`).join("")}</select></label>
        <button class="btn" type="submit">Ajouter</button></form>` : "";
    return section(titre, sous,
      (SRC.erreur ? `<div class="bandeau"><b>Les sources n’ont pas pu être lues.</b> ${esc(SRC.erreur)}</div>` : "") +
      table([{ t: "Source" }, { t: "Site" }, { t: "Où Samuel l’utilise" }, { t: "" }], lignes, "Aucune source : Samuel cherche seulement sur les sites des clubs et avec la recherche web générale.") + ajout +
      `<p class="note">« Terrain du Québec » : pour les 17 régions du Québec. « Hors Québec » : pour les terrains ailleurs (Samuel ajoute toujours la fédération de golf du pays). « Partout » : les deux.</p>`);
  }
  async function gesteSource(args, ok) {
    try { await rpc("console_source_golf", args); toast(ok); SRC.liste = null; rendre(); }
    catch (e) { toast(e.message, true); }
  }
  async function chargerTerrains() {
    if (TERR.en) return; TERR.en = true;
    try { const d = await pontApp("fanion", { action: "terrains" }); TERR.terrains = d.terrains || []; TERR.demandes = (d.demandes || []).sort((a, b) => (a.cree || 0) - (b.cree || 0)); TERR.erreur = ""; }
    catch (e) { TERR.erreur = e.message; }
    TERR.en = false; TERR.charge = true; if (["fanion", "terrains"].includes(etat.vue)) rendre();
  }
  async function samuelTerrain(corps) {
    const { data: s } = await sb.auth.getSession();
    const r = await fetch("https://lefanion.ai/api/terrains", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`); return d;
  }
  // ---------- Répertoire des terrains du Québec (6 décembre 2026, demande de Francois) ----------
  // Samuel dresse la liste des clubs région par région, puis prépare pour chacun : accès (public, semi-privé, privé),
  // adresse, site, photo et descriptif. Table terrains_repertoire du projet « Le Fanion », par son console-pont.
  // Rien n'entre dans la banque sans vérification : « Créer le terrain » ouvre la fiche habituelle, préremplie.
  const REGIONS_QC = ["Abitibi-Témiscamingue", "Bas-Saint-Laurent", "Cantons-de-l’Est", "Centre-du-Québec", "Charlevoix", "Chaudière-Appalaches", "Côte-Nord", "Gaspésie", "Lanaudière", "Laurentides", "Laval", "Mauricie", "Montérégie", "Montréal", "Outaouais", "Québec (Capitale-Nationale)", "Saguenay–Lac-Saint-Jean"];
  const ACCES = { public: "Public", semi_prive: "Semi-privé", prive: "Privé" };
  const REP = { charge: false, en: false, clubs: [], erreur: "", region: "", acces: "", statut: "a_verifier", travail: null, cherche: "" };
  const sansAccent = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  async function chargerRepertoire() {
    if (REP.en) return; REP.en = true;
    try { const d = await pontApp("fanion", { action: "repertoire" }); REP.clubs = d.clubs || []; REP.prep = d.preparation || null; REP.erreur = ""; }
    catch (e) { REP.erreur = e.message; }
    REP.en = false; REP.charge = true; if (["fanion", "terrains"].includes(etat.vue)) rendre();
  }
  // Un travail à la fois (régions ou fiches), une recherche après l'autre; « Arrêter » le termine après la recherche en cours
  async function travailRepertoire(sorte, elements, un) {
    REP.travail = { sorte, fait: 0, total: elements.length, echecs: 0, arret: false, encours: "" }; rendre();
    for (const x of elements) {
      if (REP.travail.arret) break;
      REP.travail.encours = sorte === "regions" ? x : x.nom; rendre();
      try { await un(x); } catch (e) { REP.travail.echecs++; REP.travail.derniereErreur = e.message; if (/connexion requise|beaucoup de recherches/i.test(e.message)) break; }
      REP.travail.fait++;
    }
    const t = REP.travail; REP.travail = null;
    toast(`${sorte === "regions" ? "Régions" : "Fiches"} : ${t.fait - t.echecs} sur ${t.total} faites${t.echecs ? `, ${t.echecs} en échec (${t.derniereErreur})` : ""}.`, !!t.echecs);
    REP.charge = false; await chargerRepertoire();
  }
  const repertorierRegions = (regions, frais = false) => travailRepertoire("regions", regions, async (region) => {
    const d = await samuelTerrain({ action: "region", region, frais });
    await pontApp("fanion", { action: "repertoire_ajouter", region, clubs: d.clubs || [] });
  });
  const preparerFiches = (clubs, frais = false) => travailRepertoire("fiches", clubs, async (c) => {
    const d = await samuelTerrain({ action: "fiche", nom: c.nom, ville: c.ville, site: c.site || "", frais });
    await pontApp("fanion", { action: "repertoire_fiche", id: c.id, fiche: d });
  });
  const nomOrg = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const orgDuClub = (c) => orgsCrm().find((o) => nomOrg(o.nom) === nomOrg(c.nom));
  function sectionRepertoire() {
    if (!REP.charge && !REP.en) setTimeout(chargerRepertoire, 0);
    if (!etat.crm && !etat.crmEnCours) { etat.crmEnCours = true; setTimeout(() => crmCharger().finally(() => { etat.crmEnCours = false; }), 0); }
    const titre = "Répertoire des terrains";
    const sous = "Samuel dresse la liste des clubs de golf, région par région, puis prépare pour chacun l’accès (public, semi-privé ou privé), l’adresse, le site, une photo et un descriptif. Tout est à vérifier : « Créer le terrain » ouvre la fiche de la banque, préremplie, où Samuel peut aussi chercher la carte de pointage.";
    if (!REP.charge) return section(titre, sous, `<p class="charge">Lecture du répertoire…</p>`);
    if (REP.erreur) return section(titre, sous, `<div class="bandeau"><b>Le répertoire n’a pas pu être lu.</b> ${esc(REP.erreur)}<br>Il faut la table « terrains_repertoire » (migration du dépôt le-fanion) et le pont « console-pont » à jour dans le projet Supabase « Le Fanion ». <button class="lien" type="button" data-terr="rep-relire">Réessayer</button></div>`);
    const tous = REP.clubs, parRegion = (r) => tous.filter((c) => c.region === r).length;
    const AILLEURS = "Hors Québec", horsQc = tous.filter((c) => !REGIONS_QC.includes(c.region));
    if (!REGIONS_QC.includes(REP.region) && REP.region !== AILLEURS) REP.region = REGIONS_QC.find((r) => tous.some((c) => c.region === r && c.statut === "a_verifier")) || REGIONS_QC.find(parRegion) || REGIONS_QC[0];
    // La recherche porte sur toutes les régions : un club mal classé se trouve quand même (9 décembre 2026, Pinegrove)
    const q = sansAccent(REP.cherche).trim();
    const choisis = tous.filter((c) => (q ? sansAccent(`${c.nom} ${c.ville} ${c.adresse} ${c.region}`).includes(q) : !REP.region || (REP.region === AILLEURS ? !REGIONS_QC.includes(c.region) : c.region === REP.region)) && (!REP.acces || (REP.acces === "inconnu" ? !c.acces : c.acces === REP.acces)));
    const vus = choisis.filter((c) => c.statut === REP.statut).sort((a, b) => String(a.nom).localeCompare(String(b.nom), "fr"));
    const sansFiche = choisis.filter((c) => c.statut === "a_verifier" && !c.ficheLe);
    const regionsVides = REGIONS_QC.filter((r) => !parRegion(r));
    const t = REP.travail;
    const marche = t ? `<div class="bandeau"><b>Samuel travaille : ${t.fait} sur ${t.total} ${t.sorte === "regions" ? "régions" : "fiches"}</b>${t.encours ? ` · ${esc(t.encours)}` : ""}${t.echecs ? ` · ${t.echecs} en échec` : ""}<br><small>Gardez cette page ouverte. Chaque recherche prend jusqu’à une minute.</small> <button class="btn pale" type="button" data-terr="rep-arreter">${t.arret ? "Arrêt après celle-ci…" : "Arrêter"}</button></div>` : "";
    const lien = (u) => u ? `<a href="${esc(/^https?:/i.test(u) ? u : "https://" + u)}" target="_blank" rel="noopener">${esc(String(u).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>` : "–";
    const lignes = vus.slice(0, REP.voirTout ? 300 : 10).map((c) => [
      c.photo ? `<img class="rep-photo" src="${esc(c.photo.vue || c.photo.url)}" alt="" loading="lazy">` : `<small>${c.ficheLe ? "Sans photo" : "–"}</small>`,
      `<span class="nom">${esc(c.nom)}</span><small>${esc([c.adresse || c.ville, c.region].filter(Boolean).join(" · "))}</small>${(c.parcours || []).length > 1 ? `<small>${esc(c.parcours.map((p) => [p.nom, p.trous ? p.trous + " trous" : ""].filter(Boolean).join(", ")).join(" · "))}</small>` : ""}`,
      c.acces ? `<span class="tampon ${c.acces === "public" ? "" : "neutre"}">${ACCES[c.acces]}</span>` : `<small>À confirmer</small>`,
      lien(c.site),
      c.descriptif ? `<small>${esc(c.descriptif)}</small>` : `<small>${c.ficheLe ? "Rien de fiable trouvé" : "Fiche pas encore préparée"}</small>`,
      `<div class="gestes">${c.statut === "a_verifier" ? `<button class="lien" type="button" data-terr="rep-creer" data-id="${esc(c.id)}">Créer</button><button class="lien" type="button" data-terr="rep-une-fiche" data-id="${esc(c.id)}">${c.ficheLe ? "Refaire" : "Préparer"}</button><button class="lien" type="button" data-terr="rep-ecarter" data-id="${esc(c.id)}">Écarter</button>`
        : c.statut === "ecarte" ? `<button class="lien" type="button" data-terr="rep-remettre" data-id="${esc(c.id)}">Remettre</button>` : `<small>Dans la banque</small>`}${!etat.crm ? "" : orgDuClub(c) ? `<button class="lien" type="button" data-crm-orgfiche="${esc(orgDuClub(c).id)}">CRM</button>` : `<button class="lien" type="button" data-terr="rep-crm" data-id="${esc(c.id)}">Ajouter</button>`}</div>`]);
    const nb = (st) => choisis.filter((c) => c.statut === st).length;
    return `<section class="section" id="repertoire-terrains"><h2>${titre}</h2><p class="sous">${sous}</p>
      ${chiffres([[tous.length, tous.length > 1 ? "clubs trouvés" : "club trouvé"], [`${REGIONS_QC.length - regionsVides.length} / ${REGIONS_QC.length}`, "régions faites"], [tous.filter((c) => c.ficheLe).length, "fiches prêtes"], [tous.filter((c) => c.statut === "a_verifier" && !c.ficheLe).length, "fiches à préparer"], [tous.filter((c) => c.statut === "en_banque").length, "dans la banque"]])}
      ${marche}
      <h3 class="sous-titre">Choisir une région</h3>
      <div class="regions" role="group" aria-label="Région">${[...REGIONS_QC, ...(horsQc.length || REP.region === AILLEURS ? [AILLEURS] : [])].map((r) => { const l = r === AILLEURS ? horsQc : tous.filter((c) => c.region === r), pr = l.filter((c) => c.ficheLe).length;
        return `<button class="region" type="button" data-terr="rep-choisir" data-region="${esc(r)}" aria-pressed="${REP.region === r}"><b>${esc(r)}</b><progress class="barre-prog" max="${l.length || 1}" value="${pr}" aria-hidden="true"></progress><small>${l.length ? `${pr} ${pr > 1 ? "fiches prêtes" : "fiche prête"} sur ${l.length}` : "Pas encore répertoriée"}</small></button>`; }).join("")}</div>
      <div class="filtres terr-outils"><input type="search" id="rep-cherche" placeholder="Chercher un club, une ville ou une adresse, dans toutes les régions" value="${esc(REP.cherche)}" aria-label="Chercher dans le répertoire"></div>
      <h3 class="sous-titre">${q ? `Recherche « ${esc(REP.cherche.trim())} » <small class="gris">${pl(choisis.length, "club", "clubs")}, toutes régions</small>` : `${esc(REP.region)} <small class="gris">${pl(REP.region === AILLEURS ? horsQc.length : parRegion(REP.region), "club", "clubs")}</small>`}</h3>
      ${t ? "" : `<div class="gestes rep-gestes">
        ${regionsVides.length ? `<button class="btn claude" type="button" data-terr="rep-regions">Répertorier</button>` : ""}
        ${REP.region && REP.region !== AILLEURS ? `<button class="btn pale claude" type="button" data-terr="rep-une-region">Refaire</button>` : ""}
        ${sansFiche.length ? `<button class="btn pale claude" type="button" data-terr="rep-fiches">Samuel prépare ${sansFiche.length > 1 ? `les ${sansFiche.length} fiches` : "la fiche"} qui manque${sansFiche.length > 1 ? "nt" : ""}${REP.region ? ` (${esc(REP.region)})` : ""}</button>` : ""}</div>`}
      <div class="filtres terr-outils">
        <select id="rep-acces" aria-label="Accès"><option value="">Tous les accès</option>${[...Object.entries(ACCES), ["inconnu", "À confirmer"]].map(([k, m]) => `<option value="${k}" ${REP.acces === k ? "selected" : ""}>${m}</option>`).join("")}</select>
        ${[["a_verifier", "À vérifier"], ["en_banque", "Dans la banque"], ["ecarte", "Écarté"]].map(([k, m]) => `<button class="filtre" type="button" data-terr="rep-voir" data-statut="${k}" aria-pressed="${REP.statut === k}">${m} (${nb(k)})</button>`).join("")}</div>
      ${table([{ t: "Photo" }, { t: "Club" }, { t: "Accès" }, { t: "Site" }, { t: "Descriptif" }, { t: "Geste" }], lignes, tous.length ? "Aucun club ne correspond." : "Le répertoire est vide : demandez à Samuel de répertorier les régions.")}
      ${vus.length > 10 ? `<p><button class="btn pale" type="button" data-terr="rep-plus">${REP.voirTout ? "Moins" : "Plus"}</button></p>` : ""}</section>`;
  }
  // Photo d'un terrain réduite (environ 800 px, JPEG), comme le faisait l'app
  async function photoReduite(url) {
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      return cv.toDataURL("image/jpeg", 0.6);
    } catch (e) { return ""; }
  }
  const vide18 = () => Array.from({ length: 18 }, () => ({ par: 4, si: "" }));
  function ouvrirTerrain(c, demande) {
    etat.vue = "terrains";
    const base = JSON.parse(JSON.stringify(c || {}));
    TERR.edit = { id: base.id || "", name: base.name || "", city: base.city || "", region: base.region || ((base.web || {}).region) || "", site: base.site || "", descriptif: base.descriptif || "", adresse: base.adresse || "", acces: base.acces || "", repertoire: base.repertoire || null,
      sim: !!base.sim, photo: base.photo || "", photoSource: base.photoSource || null, ficheProposee: base.ficheProposee || null,
      holes: (base.holes || []).length === 9 || (base.holes || []).length === 18 ? base.holes.map((h) => ({ par: h.par ?? "", si: h.si ?? "" })) : vide18(),
      tees: (base.tees || []).length ? base.tees.map((t) => ({ name: t.name || "", rating: t.rating ?? "", slope: t.slope ?? "", ...(t.yards ? { yards: t.yards } : {}) })) : [{ name: "Blanc", rating: "", slope: "" }],
      demande: demande || null, photos: [], web: base.web || null, fiche: base.fiche || null, sansFiche: false };
    TERR.samuel = "";
    if (demande) pontApp("fanion", { action: "terrain_photos", demande: demande.id }).then((d) => { if (TERR.edit && TERR.edit.demande === demande) { TERR.edit.photos = d.photos || []; rendre(); } }).catch(() => {});
    else if (base.id && base.photosCarte) pontApp("fanion", { action: "terrain_photos", terrain: base.id }).then((d) => { if (TERR.edit && TERR.edit.id === base.id) { TERR.edit.photos = d.photos || []; rendre(); } }).catch(() => {});
    rendre(); setTimeout(() => { const f = document.getElementById("f-terrain"); if (f) f.scrollIntoView({ block: "start" }); }, 30);
  }
  // Ce qui est tapé dans la fiche est gardé avant chaque nouvel affichage
  function lireTerrain() {
    const f = document.getElementById("f-terrain"), e = TERR.edit; if (!f || !e) return;
    const v = (n) => (f.querySelector(`[name="${n}"]`) || {}).value ?? "";
    Object.assign(e, { name: v("name").trim(), city: v("city").trim(), region: v("region").trim(), site: v("site").trim(), adresse: v("adresse").trim(), acces: v("acces"), descriptif: v("descriptif").trim(), sim: !!(f.querySelector('[name="sim"]') || {}).checked });
    e.holes = e.holes.map((h, i) => ({ par: v(`par${i}`).trim(), si: v(`si${i}`).trim() }));
    e.tees = e.tees.map((t, i) => ({ name: v(`tn${i}`).trim(), rating: v(`tr${i}`).trim(), slope: v(`ts${i}`).trim(), ...(t.yards ? { yards: t.yards } : {}) }));
  }
  function formTerrain() {
    const e = TERR.edit, dem = e.demande, fp = e.ficheProposee, fi = e.fiche;
    const domaine = (u) => esc(String(u || "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0]);
    const champ = (mot, n, val, extra = "") => `<label>${mot}<input name="${n}" value="${esc(val)}" ${extra}></label>`;
    const web = e.web ? `<div class="bandeau terr-web"><b>Carte trouvée par Samuel · à vérifier</b> (fiabilité ${e.web.confiance === "haute" ? "élevée" : e.web.confiance === "moyenne" ? "moyenne" : "faible"}). Comparez chaque normale, handicap, évaluation et slope avec la carte officielle du club.
      ${e.web.carte ? `<p><a href="${esc(e.web.carte.vue || e.web.carte.url)}" target="_blank" rel="noopener">Ouvrir la carte de pointage du club</a>${e.web.cartePage ? ` · <a href="${esc(e.web.cartePage)}" target="_blank" rel="noopener">page source</a>` : ""}</p>` : ""}
      ${(e.web.alertes || []).length ? `<ul>${e.web.alertes.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}${e.web.notes ? `<p class="note">${esc(e.web.notes)}</p>` : ""}
      ${(e.web.sources || []).length ? `<p class="note">Sources : ${e.web.sources.slice(0, 6).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${domaine(u)}</a>`).join(" · ")}</p>` : ""}</div>` : "";
    const ficheBloc = (x, cle) => `<div class="bandeau terr-web"><b>${cle === "prop" ? "Description proposée par Samuel · à vérifier" : "Ce que Samuel a trouvé · à vérifier"}</b>
      ${x.photo ? `<p><img class="terr-img" src="${esc(x.photo.vue)}" alt="Photo proposée"><br><small>Source : <a href="${esc(x.photo.page)}" target="_blank" rel="noopener">${esc(x.photo.domaine || domaine(x.photo.page))}</a>${x.photo.credit ? " · " + esc(x.photo.credit) : ""}. Vérifiez qu’elle montre bien ce terrain et qu’on a le droit de l’utiliser.</small></p>` : ""}
      ${x.descriptif ? `<p>${esc(x.descriptif)}</p>` : ""}${x.notes ? `<p class="note">${esc(x.notes)}</p>` : ""}
      <div class="gestes"><button class="btn" type="button" data-terr="fiche-ok" data-cle="${cle}">Accepter</button><button class="btn pale" type="button" data-terr="fiche-non" data-cle="${cle}">Refuser</button></div></div>`;
    const changes = dem && dem.type === "maj" && (dem.changes || []).length ? `<ul>${dem.changes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
    const apercu = e.apercu ? `<div id="tt-apercu">${ficheJoueur({ nom: e.name, ville: e.city, region: e.region, site: e.site, descriptif: e.descriptif, photo: e.photo, parcours: [{ holes: e.holes, tees: e.tees.filter((t) => t.name) }] })}</div>` : "";
    return `<form class="terr-form" id="f-terrain">
      <h3>${e.repertoireCarte ? `Carte de pointage : ${esc(e.name)}` : dem ? (dem.type === "maj" ? "Mise à jour à vérifier" : "Demande à traiter") : e.id ? "Modifier le terrain" : e.repertoire ? "Nouveau terrain, depuis le répertoire" : "Nouveau terrain"}</h3>
      ${e.repertoireCarte && e.repertoireCarte.autres > 0 ? `<p class="note">Ce club a ${e.repertoireCarte.autres + 1} parcours : vous corrigez le premier${e.repertoireCarte.nom ? ` (${esc(e.repertoireCarte.nom)})` : ""}.</p>` : ""}
      ${e.repertoire ? `<p class="note">Samuel a trouvé ce club dans le répertoire. Vérifiez l’accès, l’adresse, la photo et le descriptif, puis faites chercher la carte de pointage : la banque a besoin des trous et des tertres.</p>` : ""}
      ${dem ? `<div class="bandeau">Demandé par <b>${esc(dem.proposePar || "un joueur")}</b>${dem.groupeNom ? ` (${esc(dem.groupeNom)})` : ""}, ${esc(ilYA(dem.cree))}.${dem.course && dem.course.site ? ` Site du club : <a href="${esc(/^https?:/i.test(dem.course.site) ? dem.course.site : "https://" + dem.course.site)}" target="_blank" rel="noopener">${esc(dem.course.site)}</a>.` : ""}${changes}
        ${dem.n_photos ? (e.photos.length ? `<div class="terr-photos">${e.photos.map((u, i) => `<button type="button" data-terr="voir-photo" data-i="${i}"><img src="${esc(u)}" alt="Carte de pointage ${i + 1}"></button>`).join("")}</div>${e.grande != null && e.photos[e.grande] ? `<img class="terr-grande" src="${esc(e.photos[e.grande])}" alt="Carte de pointage, en grand">` : "<small>Touchez une photo pour l’agrandir.</small>"}` : "<p class=\"note\">Lecture des photos de la carte…</p>") : ""}</div>` : ""}
      ${!dem && e.photos.length ? `<details><summary>Photo de la carte jointe à ce terrain</summary><div class="terr-photos">${e.photos.map((u, i) => `<button type="button" data-terr="voir-photo" data-i="${i}"><img src="${esc(u)}" alt="Carte ${i + 1}"></button>`).join("")}</div>${e.grande != null && e.photos[e.grande] ? `<img class="terr-grande" src="${esc(e.photos[e.grande])}" alt="Carte de pointage, en grand">` : ""}</details>` : ""}
      ${e.repertoireCarte ? "" : `<div class="gestes"><button class="btn pale claude" type="button" data-terr="samuel-carte">Chercher</button><button class="btn pale claude" type="button" data-terr="samuel-fiche">Préparer</button></div>`}
      ${TERR.samuel ? `<p class="note">${esc(TERR.samuel)}</p>` : ""}
      ${web}${fp && !e.sansFiche ? ficheBloc(fp, "prop") : ""}${fi ? ficheBloc(fi, "neuve") : ""}
      <div class="terr-champs">${champ("Nom du terrain", "name", e.name, 'required maxlength="120" placeholder="Club de golf …, parcours …"')}${champ("Ville", "city", e.city, 'maxlength="80"')}${champ("Région", "region", e.region, 'maxlength="80" placeholder="ex. Montérégie"')}${champ("Site web du club", "site", e.site, 'maxlength="200" placeholder="ex. golfroyallaval.com"')}</div>
      <div class="terr-champs">${champ("Adresse", "adresse", e.adresse, 'maxlength="160" placeholder="Numéro, rue, ville, code postal"')}<label>Accès<select name="acces"><option value="">À confirmer</option>${Object.entries(ACCES).map(([k, m]) => `<option value="${k}" ${e.acces === k ? "selected" : ""}>${m}</option>`).join("")}</select></label></div>
      <label>Petit descriptif<textarea name="descriptif" rows="3" maxlength="400" placeholder="Ce qui rend ce terrain unique, en quelques mots.">${esc(e.descriptif)}</textarea></label>
      <div class="terr-photo-ligne">${e.photo ? `<img class="terr-img" src="${esc(e.photo)}" alt="Photo du terrain"><button class="lien" type="button" data-terr="sans-photo">Enlever</button>` : `<span class="note">Pas de photo du terrain.</span>`}</div>
      <label class="case"><input type="checkbox" name="sim" ${e.sim ? "checked" : ""}> Terrain virtuel (simulateur)</label>
      <h4>Tertre</h4><p class="note">Évaluation et slope, au verso de la carte de pointage.</p>
      <div class="terr-tertres">${e.tees.map((t, i) => `<div class="terr-tertre">${champ("Nom", `tn${i}`, t.name, 'maxlength="30"')}${champ("Évaluation", `tr${i}`, String(t.rating).replace(".", ","), 'inputmode="decimal"')}${champ("Slope", `ts${i}`, t.slope, 'inputmode="numeric"')}<button class="lien" type="button" data-terr="sans-tertre" data-i="${i}" aria-label="Retirer ce tertre">Retirer</button></div>`).join("")}</div>
      <button class="btn pale" type="button" data-terr="plus-tertre">Ajouter</button>
      <h4>Trou</h4><p class="note">Normale et handicap (1 = le trou le plus difficile, chaque nombre une seule fois). <button class="lien" type="button" data-terr="nb-trous">${e.holes.length === 18 ? "Passer à 9 trous" : "Passer à 18 trous"}</button></p>
      <div class="terr-trous"><span>Trou</span><span>Normale</span><span>Handicap</span>${e.holes.map((h, i) => `<b>${i + 1}</b><input name="par${i}" value="${esc(h.par)}" inputmode="numeric" aria-label="Normale du trou ${i + 1}"><input name="si${i}" value="${esc(h.si)}" inputmode="numeric" aria-label="Handicap du trou ${i + 1}">`).join("")}</div>
      <p class="note">Normale totale : <b id="terr-par">${parTerrain(e) || "–"}</b></p>
      <div class="gestes"><button class="btn" type="submit">${e.repertoireCarte ? "Enregistrer la carte" : dem ? "Publier" : "Enregistrer"}</button>${dem ? `<button class="btn pale" type="button" data-terr="refuser" data-id="${esc(dem.id)}">Refuser</button>` : ""}<button class="btn pale" type="button" data-terr="tu-apercu">Voir</button><button class="lien" type="button" data-terr="fermer">Annuler</button></div>
    ${apercu}</form>`;
  }
  function sectionTerrains() {
    if (!TERR.charge && !TERR.en) setTimeout(chargerTerrains, 0);
    if (!TERR.charge) return section("Banque de terrains", "", `<p class="charge">Lecture des terrains…</p>`);
    if (TERR.erreur) return section("Banque de terrains", "", `<div class="bandeau"><b>Les terrains n’ont pas pu être lus.</b> ${esc(TERR.erreur)}<br>Le pont « console-pont » doit être déployé dans le projet Supabase « Le Fanion ». <button class="lien" type="button" data-terr="relire">Réessayer</button></div>`);
    const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const actifs = TERR.terrains.filter((c) => !c.retire), retires = TERR.terrains.filter((c) => c.retire);
    const liste0 = (TERR.retires ? retires : actifs).filter((c) => !TERR.filtre || n(`${c.name} ${c.city} ${c.region}`).includes(n(TERR.filtre))).sort((a, b) => String(a.name).localeCompare(String(b.name), "fr"));
    const aVerifier = actifs.filter((c) => c.ficheProposee).length;
    const demande = (p) => `<article class="fiche"><span class="tampon attente">${p.type === "maj" ? "Mise à jour" : "Demande"}</span>
      <div class="tete">${puce("fanion")}<b>${esc((p.course || {}).name || "Terrain")}</b><span>${esc(p.proposePar || "un joueur")}${p.groupeNom ? `, ${esc(p.groupeNom)}` : ""}</span><span>${esc(ilYA(p.cree))}</span>${p.n_photos ? `<span>${p.n_photos} photo${p.n_photos > 1 ? "s" : ""} de la carte</span>` : ""}</div>
      ${p.type === "maj" && (p.changes || []).length ? `<p class="note">${esc(p.changes.slice(0, 3).join(" · "))}${p.changes.length > 3 ? ` · et ${p.changes.length - 3} autres` : ""}</p>` : ""}
      <div class="gestes"><button class="btn" type="button" data-terr="ouvrir-demande" data-id="${esc(p.id)}">Créer</button><button class="btn pale" type="button" data-terr="refuser" data-id="${esc(p.id)}">Refuser</button></div></article>`;
    const lignes = liste0.map((c) => { const tees = (c.tees || []).filter((x) => x && x.name);
      return [`<span class="nom">${esc(c.name)}</span><small>${esc([c.city, c.region].filter(Boolean).join(" · "))}${c.sim ? " · simulateur" : ""}</small>`,
        `${(c.holes || []).length || "–"}`, `${parTerrain(c) || "–"}`, tees.length ? esc(tees.map((x) => x.name).join(", ")) : "–",
        c.ficheProposee ? `<span class="tampon attente">Description à vérifier</span>` : c.photo && c.descriptif ? "Fiche complète" : `<small>${!c.photo && !c.descriptif ? "Sans photo ni descriptif" : !c.photo ? "Sans photo" : "Sans descriptif"}</small>`,
        `<div class="gestes"><button class="lien" type="button" data-terr="modifier" data-id="${esc(c.id)}">Modifier</button><button class="lien" type="button" data-terr="${c.retire ? "remettre" : "retirer"}" data-id="${esc(c.id)}">${c.retire ? "Remettre" : "Retirer"}</button></div>`]; });
    return `<section class="section" id="banque-terrains"><h2>Banque de terrains</h2><p class="sous">Les terrains que les organisateurs choisissent dans Créer une partie. Ils se gèrent seulement ici : l’app ne fait plus que les montrer, et ses organisateurs envoient leurs demandes (nom, site du club, photos de la carte).</p>
      ${chiffres([[actifs.length, actifs.length > 1 ? "terrains" : "terrain"], [TERR.demandes.length, TERR.demandes.length > 1 ? "demandes à traiter" : "demande à traiter"], [aVerifier, "descriptions à vérifier"], [retires.length, retires.length > 1 ? "retirés" : "retiré"]])}
      ${TERR.edit ? formTerrain() : ""}
      ${TERR.demandes.length ? `<h3>Demande reçue</h3>${liste(TERR.demandes.map(demande), "")}` : ""}
      <div class="filtres terr-outils"><input type="search" id="terr-filtre" placeholder="Chercher par nom, ville ou région" value="${esc(TERR.filtre)}" aria-label="Chercher un terrain">
        <button class="filtre" type="button" data-terr="voir-actifs" ${TERR.retires ? "" : 'aria-pressed="true"'}>Dans la banque (${actifs.length})</button><button class="filtre" type="button" data-terr="voir-retires" ${TERR.retires ? 'aria-pressed="true"' : ""}>Retiré (${retires.length})</button>
        <button class="btn" type="button" data-terr="nouveau">Ajouter</button></div>
      ${table([{ t: "Terrain" }, { t: "Trous", n: 1 }, { t: "Normale", n: 1 }, { t: "Tertre" }, { t: "Fiche" }, { t: "Geste" }], lignes, TERR.retires ? "Aucun terrain retiré." : TERR.filtre ? "Aucun terrain ne correspond." : "Aucun terrain pour l’instant.")}</section>`;
  }
  // ---------- Le Fanion › Terrains : une seule liste, du répertoire jusqu’à l’app (9 décembre 2026, demande de Francois) ----------
  // Chaque club du répertoire a un état : à préparer (Samuel n’est pas encore passé), à vérifier (carte complète),
  // à compléter (il manque des chiffres), carte introuvable, dans l’app (table terrains), écarté.
  // Samuel prépare les cartes tout seul, en arrière-plan (tâche de la base, chaque minute) : Chronogolf, puis la carte du site du club.
  const TU = { region: "", cherche: "", coches: new Set(), voirTout: false };
  const MANQUE = { normales: "normales", "handicaps des trous": "handicaps des trous", "évaluation et slope": "évaluation et slope", verges: "verges" };
  const SOURCE_TU = { chronogolf: "Chronogolf", site: "carte du club", console: "corrigée à la main", correction: "corrigée par Samuel" };
  function carteTableau(p) {
    const n = p.holes.length, moities = n === 18 ? [[0, 9, "Aller"], [9, 18, "Retour"]] : [[0, n, "Total"]];
    const sum = (a) => a.reduce((s, v) => s + (Number(v) || 0), 0);
    return moities.map(([a, z, mot]) => `<div class="tu-defile"><table class="tu-carte"><tr><th>Trou</th>${p.holes.slice(a, z).map((_, i) => `<th>${a + i + 1}</th>`).join("")}<th>${mot}</th></tr>
      <tr><th>Normale</th>${p.holes.slice(a, z).map((h) => `<td>${h.par ?? "–"}</td>`).join("")}<td>${sum(p.holes.slice(a, z).map((h) => h.par))}</td></tr>
      ${p.tees.filter((t) => (t.yards || []).some(Boolean)).map((t) => `<tr><th>${esc(t.name)}</th>${(t.yards || []).slice(a, z).map((y) => `<td>${y || "–"}</td>`).join("")}<td>${sum((t.yards || []).slice(a, z))}</td></tr>`).join("")}
      <tr><th>Handicap</th>${p.holes.slice(a, z).map((h) => `<td class="${h.si ? "" : "manque"}">${h.si ?? "?"}</td>`).join("")}<td></td></tr></table></div>`).join("") +
      `<p class="note">${p.tees.map((t) => `${esc(t.name)} : ${t.rating ? String(t.rating).replace(".", ",") : "?"} / ${t.slope || "?"}`).join(" · ")} <small>(évaluation / slope)</small></p>`;
  }
  function resumeCarte(c) {
    const k = c.carte || {}, l = k.parcours || [], p = c.prep || {};
    if (!c.prep) return `<small>Samuel n’est pas encore passé.</small>`;
    if (p.etat === "en_cours") return `<small>Samuel prépare la carte…</small>`;
    if (p.etat === "erreur") return `<small>Essai raté, Samuel réessaiera demain${p.note ? ` (${esc(p.note)})` : ""}.</small>`;
    if (!l.length) return `<span class="manque">Pas trouvée</span><small>Ni sur Chronogolf, ni sur le site du club. Essayez « Chercher sur le web » ou entrez-la à la main.</small>`;
    const src = (k.sources || []).map((s) => SOURCE_TU[s] || s).join(" + ");
    return l.map((x) => { const par = x.holes.reduce((s, h) => s + (Number(h.par) || 0), 0);
      return `<span>${l.length > 1 && x.nom ? `<b>${esc(x.nom)}</b> · ` : ""}${x.trous} trous · normale ${par} · ${pl(x.tees.length, "tertre", "tertres")}</span>`; }).join("<br>") +
      ((p.manque || []).length ? `<br><span class="manque">Manque : ${esc(p.manque.map((m) => MANQUE[m] || m).join(", "))}</span>` : "") +
      `<small>Source : ${esc(src)}${k.fichier ? ` · <a href="${esc(k.fichier.vue || k.fichier.url)}" target="_blank" rel="noopener">carte originale</a>` : ""}${k.chronogolf && k.chronogolf.page ? ` · <a href="${esc(k.chronogolf.page)}" target="_blank" rel="noopener">page Chronogolf</a>` : ""}</small>`;
  }
  // ---------- Contenu › Terrains : le même parcours que les animations (10 décembre 2026, demande de Francois) ----------
  // Reçus → Banque → Création (Samuel prépare) → Produits (on regarde la fiche) → Publiés, ou écartés.
  // Plusieurs clubs se déplacent d’un coup (sauf vers l’app); un terrain se publie un à la fois, seulement depuis sa fiche.
  const TT = { etape: "produit", id: null, note: "" };
  const ETAPES_TERR = [["recu", "1. Reçu"], ["banque", "2. Banque"], ["creation", "3. Création"], ["produit", "4. Produit"], ["publie", "5. Publié"], ["ecarte", "Écarté"]];
  const AIDE_TERR = { recu: "Les clubs trouvés par Samuel, les demandes des organisateurs et ceux ajoutés à la main. On les écarte ou on les met dans la banque.",
    banque: "Les clubs qu’on veut dans l’app un jour. « Créer » : Samuel prépare aussitôt la fiche.",
    // Les demandes des organisateurs (« Demander un autre terrain ») arrivent directement en création (17 décembre 2026)
    creation: "Samuel prépare la carte, la photo et le descriptif (les demandes des organisateurs arrivent ici directement), ou il y manque encore quelque chose. Demandez-lui des corrections, ou complétez la carte à la main.",
    produit: "La fiche est complète. Regardez-la, puis publiez-la dans l’app ou demandez des corrections. Elle reste ici jusqu’à votre décision.",
    publie: "Dans l’app : les organisateurs peuvent choisir ces terrains.", ecarte: "Clubs qu’on ne veut pas dans l’app." };
  const triNom = (a, b) => String(a.nom || a.name).localeCompare(String(b.nom || b.name), "fr");
  const prepFinie = (c) => !!c.prep && !["en_cours", "erreur"].includes(c.prep.etat);
  const etapeTerr = (c) => c.statut === "en_banque" ? "publie" : c.statut === "ecarte" ? "ecarte" : c.etape === "banque" || c.etape === "recu" ? c.etape
    : c.prep && c.prep.etat === "complete" ? "produit" : !c.prep && c.etape !== "creation" ? "recu" : "creation";
  const regionOk = (r) => !TU.region || (TU.region === "-" ? !r : r === TU.region);
  const clubsEtape = (k, toutes) => REP.clubs.filter((c) => etapeTerr(c) === k && (toutes || regionOk(c.region)) && (!TU.cherche || sansAccent(`${c.nom} ${c.ville}`).includes(sansAccent(TU.cherche)))).sort(triNom);
  // La fiche comme le joueur la voit dans l’app, puis la carte de pointage
  function ficheJoueur(f) {
    const plusieurs = f.parcours.length > 1;
    const une = (p) => {
      const n = p.holes.length, par = p.holes.reduce((s, h) => s + (Number(h.par) || 0), 0), tees = (p.tees || []).filter((t) => t && t.name);
      const nom = plusieurs && p.nom && !String(f.nom).toLowerCase().includes(p.nom.toLowerCase()) ? `${f.nom} – ${p.nom}` : f.nom;
      const verges = (t) => (t.yards || []).length && t.yards.every((y) => y > 0) ? ` · ${t.yards.reduce((s, y) => s + y, 0).toLocaleString("fr-CA")} v` : "";
      return `<div class="tt-fiche"><div class="tt-ecran">${f.photo ? `<img src="${esc(f.photo)}" alt="">` : ""}<h3>${esc(nom)}</h3><p class="note">${esc([f.ville, f.region].filter(Boolean).join(" · ") || "Québec")}</p>
        ${f.descriptif ? `<p>${esc(f.descriptif)}</p>` : ""}
        <div class="tt-chiffres"><span><b>${n || "–"}</b>trous</span><span><b>${par || "–"}</b>normale</span><span><b>${tees.length || "–"}</b>${tees.length > 1 ? "tertres" : "tertre"}</span></div>
        <div class="tt-tees">${tees.map((t) => `<span>${esc(t.name)}${t.rating ? ` · ${esc(String(t.rating).replace(".", ","))}/${esc(t.slope || "")}` : ""}${verges(t)}</span>`).join("")}</div>
        ${f.site ? `<span class="tt-site">Visiter</span>` : ""}</div>
        <div class="tt-carte"><h4>Carte de pointage</h4>${carteTableau({ holes: p.holes, tees })}</div></div>`;
    };
    return `<p class="note">Ce que le joueur verra dans l’app${plusieurs ? ` : ce club donne ${f.parcours.length} terrains` : ""}.</p>${f.parcours.map(une).join("")}`;
  }
  // Un terrain peut être n’importe où (Francois, 14 décembre 2026) : pays, province ou État, région (liste au Québec, libre ailleurs).
  // La région gardée dans le répertoire : la région du Québec, sinon « Ontario », « Floride, États-Unis » ou « Guanacaste, Costa Rica ».
  const PROVINCES_CA = ["Québec", "Alberta", "Colombie-Britannique", "Île-du-Prince-Édouard", "Manitoba", "Nouveau-Brunswick", "Nouvelle-Écosse", "Nunavut", "Ontario", "Saskatchewan", "Terre-Neuve-et-Labrador", "Territoires du Nord-Ouest", "Yukon"];
  const ETATS_US = ["Alabama", "Alaska", "Arizona", "Arkansas", "Californie", "Caroline du Nord", "Caroline du Sud", "Colorado", "Connecticut", "Dakota du Nord", "Dakota du Sud", "Delaware", "Floride", "Géorgie", "Hawaï", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiane", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New York", "Nouveau-Mexique", "Ohio", "Oklahoma", "Oregon", "Pennsylvanie", "Rhode Island", "Tennessee", "Texas", "Utah", "Vermont", "Virginie", "Virginie-Occidentale", "Washington", "Wisconsin", "Wyoming"];
  const opts = (l, choisi) => l.map((x) => `<option ${x === choisi ? "selected" : ""}>${esc(x)}</option>`).join("");
  function champsLieu() {
    return `<label>Pays<select id="tt-pays"><option>Canada</option><option>États-Unis</option><option value="autre">Autre pays</option></select></label>
        <label data-lieu="pays-libre" hidden>Nom du pays<input id="tt-pays-libre" maxlength="60" placeholder="ex. Costa Rica"></label>
        <label data-lieu="province">Province<select id="tt-province">${opts(PROVINCES_CA, "Québec")}</select></label>
        <label data-lieu="etat" hidden>État<select id="tt-etat"><option value="">À choisir</option>${opts(ETATS_US)}</select></label>
        <label data-lieu="region-qc">Région<select id="tt-region"><option value="">À choisir</option>${opts(REGIONS_QC)}</select></label>
        <label data-lieu="region-libre" hidden>Région (facultatif)<input id="tt-region-libre" maxlength="60" placeholder="ex. Muskoka, Guanacaste"></label>`;
  }
  function lieuChoisi() {
    const v = (i) => ((document.getElementById(i) || {}).value || "").trim(), paysChoix = v("tt-pays") || "Canada";
    const pays = paysChoix === "autre" ? v("tt-pays-libre") : paysChoix, libre = v("tt-region-libre");
    if (!pays) return { manque: "Écrivez le nom du pays." };
    if (pays === "Canada") { const province = v("tt-province") || "Québec";
      if (province === "Québec") return v("tt-region") ? { pays, province, region: v("tt-region") } : { manque: "Choisissez la région du Québec." };
      return { pays, province, region: libre ? `${libre}, ${province}` : province }; }
    if (pays === "États-Unis") { const etat = v("tt-etat"); return etat ? { pays, province: etat, region: `${libre ? libre + ", " : ""}${etat}, États-Unis` } : { manque: "Choisissez l’État." }; }
    return { pays, province: "", region: libre ? `${libre}, ${pays}` : pays };
  }
  function montrerLieu() {
    const v = (i) => (document.getElementById(i) || {}).value || "", pays = v("tt-pays"), qc = pays === "Canada" && v("tt-province") === "Québec";
    const voir = { "pays-libre": pays === "autre", province: pays === "Canada", etat: pays === "États-Unis", "region-qc": qc, "region-libre": !qc };
    document.querySelectorAll("[data-lieu]").forEach((l) => { l.hidden = !voir[l.dataset.lieu]; });
    const libre = document.getElementById("rep-region-libre"); if (libre) libre.hidden = (document.getElementById("rep-region-liste") || {}).value !== "ailleurs";
  }
  document.addEventListener("change", (e) => { if (["tt-pays", "tt-province", "rep-region-liste"].includes(e.target.id)) montrerLieu(); });
  // Une adresse web valide : « https:// » ajouté s’il manque; null si ce n’est pas une adresse
  function siteValide(x) {
    const u = String(x || "").trim(); if (!u) return null;
    try { const a = new URL(/^https?:\/\//i.test(u) ? u : "https://" + u); return /^https?:$/.test(a.protocol) && /\.[a-z]{2,}$/i.test(a.hostname) ? a.href.replace(/\/$/, "") : null; } catch { return null; }
  }
  // La fiche d’un club, avec les gestes de décision
  function ficheTerr(c, ecrire) {
    const k = etapeTerr(c), l = (c.carte || {}).parcours || [], encours = k === "creation" && (!c.prep || c.prep.etat === "en_cours"), complet = !!c.prep && c.prep.etat === "complete";
    const url = c.site ? (/^https?:/i.test(c.site) ? c.site : "https://" + c.site) : "";
    const infos = [["Ville", esc([c.ville, c.region].filter(Boolean).join(" · ")) || "–"], ["Site", url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(c.site)}</a>` : `<span class="manque">Aucun site</span>`],
      ["Carte de pointage", encours && !l.length ? "Samuel la prépare…" : resumeCarte(c)]];
    const g = (geste, mot, cls = "btn pale", extra = "") => `<button class="${cls}" type="button" data-terr="${geste}" data-id="${esc(c.id)}" ${extra}>${mot}</button>`;
    const vers = (e, mot, cls) => g("tt-vers", mot, cls, `data-etape="${e}"`);
    const peutNote = ecrire && !encours && TT.corriger === c.id, peutDemander = ecrire && !encours && ["creation", "produit"].includes(k); // champ replié jusqu’au clic (Francois, 12 décembre 2026)
    const gestes = !ecrire ? "" : k === "ecarte" ? g("rep-remettre", "Remettre")
      : k === "recu" ? vers("banque", "Banque", "btn") + g("rep-ecarter", "Écarter")
      : k === "banque" ? vers("creation", "Créer", "btn") + g("rep-ecarter", "Écarter")
      : encours ? "" : (complet ? g("tt-publier", "Publier", "btn") : "") + g("tu-corriger", "Compléter", complet ? "btn pale" : "btn") + g("rep-ecarter", "Écarter", "lien");   // trois gestes : Compléter, Publier, Écarter (Francois, 17 décembre 2026)
    const file = clubsEtape(TT.etape), i = file.findIndex((x) => x.id === c.id);
    return `<article class="fiche tt-dossier" id="tt-dossier"><div class="tt-haut"><button class="lien" type="button" data-terr="tt-retour">← Retour</button>${i >= 0 && file.length > 1 ? `<span class="note">${i + 1} sur ${file.length}</span><button class="lien" type="button" data-terr="tt-suivant" data-id="${esc(file[(i + 1) % file.length].id)}">Suivant →</button>` : ""}</div>
      <h3 tabindex="-1">${esc(c.nom)}</h3>
      <dl class="tt-infos">${infos.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>
      ${(c.fichiers || []).length ? `<div class="tt-fichiers"><b>Cartes déposées</b>${c.fichiers.map((f) => `<div class="tu-ligne"><span>${esc(f.nom)}<small>${f.type === "application/pdf" ? "PDF" : "Photo"} · ${esc(jour(f.le))}</small></span><span class="gestes">
        <button class="lien" type="button" data-terr="tu-fichier-voir" data-id="${esc(c.id)}" data-chemin="${esc(f.chemin)}">Voir</button>${ecrire ? `<button class="btn pale claude" type="button" data-terr="tu-fichier-lire" data-id="${esc(c.id)}" data-chemin="${esc(f.chemin)}">Lire</button><button class="lien" type="button" data-terr="tu-fichier-retirer" data-id="${esc(c.id)}" data-chemin="${esc(f.chemin)}">Retirer</button>` : ""}</span></div>`).join("")}</div>` : ""}
      ${c.correction ? `<p class="note"><b>Dernière demande :</b> ${esc(c.correction.note)}</p>${prepFinie(c) && c.prep.note ? `<p class="note"><b>Réponse de Samuel :</b> ${esc(c.prep.note)}</p>` : ""}` : ""}
      ${encours ? `<div class="bandeau">Samuel ${c.correction ? "fait vos corrections" : "prépare la fiche"}${REP.prep && REP.prep.pause ? " : il est en pause, lancez-le depuis la liste" : ". Quelques minutes suffisent d’habitude"}.</div>` : ""}
      ${!c.site && !encours ? `<div class="bandeau">Il manque le site web du club. Demandez à Samuel de le trouver (photo et descriptif) ou ajoutez-le à la main : son site, ou à défaut sa page Facebook ou Chronogolf.</div>` : ""}
      ${!encours && c.prep && !complet ? `<div class="bandeau">Pas encore publiable : ${l.length ? "la carte est incomplète" : "aucune carte de pointage trouvée"}. Touchez « Compléter » pour la finir.</div>` : ""}
      ${l.length ? ficheJoueur({ ...c, photo: c.photo && typeof c.photo === "object" ? c.photo.vue || c.photo.url || "" : "", parcours: l }) : ""}
      ${peutNote ? `<label class="anim-note">Corrections voulues<textarea id="tt-note" rows="3" maxlength="1500" placeholder="ex. Les handicaps manquent, regarde sur le site du club. Le slope des blancs devrait être 121.">${esc(TT.note)}</textarea></label>` : ""}
      <div class="gestes">${peutNote ? g("tt-corriger", "Envoyer", "btn") + g("tt-note-fermer", "Annuler") : gestes}</div></article>`;
  }
  function vueTerrains() {
    if (!REP.charge && !REP.en) setTimeout(chargerRepertoire, 0);
    if (!TERR.charge && !TERR.en) setTimeout(chargerTerrains, 0);
    // Relecture chaque minute tant que Samuel travaille (jamais pendant une fiche ouverte ou des cases cochées)
    if (!TU.minuterie) TU.minuterie = setInterval(() => { if (etat.vue === "terrains" && !TERR.edit && !TT.id && !TU.coches.size && !(document.activeElement && document.activeElement.closest("#page input, #page select")) && document.visibilityState === "visible" && REP.clubs.some((c) => etapeTerr(c) === "creation" && !prepFinie(c))) { REP.charge = false; chargerRepertoire(); } }, 60000);
    const titre = `<h2 class="detail-titre">Terrain</h2>`;
    if (REP.erreur || TERR.erreur) return titre + `<div class="bandeau"><b>Les terrains n’ont pas pu être lus.</b> ${esc(REP.erreur || TERR.erreur)} <button class="lien" type="button" data-terr="tu-relire">Réessayer</button></div>`;
    if ((!TERR.charge && !TERR.terrains.length) || (!REP.charge && !REP.clubs.length)) return titre + `<p class="charge">Lecture des terrains…</p>`;
    const ecrire = etat.role !== "lecture";
    if (TERR.edit) return titre + formTerrain();
    const ouvert = TT.id && REP.clubs.find((c) => c.id === TT.id && c.statut !== "en_banque");
    if (ouvert) return titre + ficheTerr(ouvert, ecrire);
    const actifs = TERR.terrains.filter((c) => !c.retire), retires = TERR.terrains.filter((c) => c.retire);
    const nb = (k) => k === "publie" ? actifs.length : REP.clubs.filter((c) => etapeTerr(c) === k).length + (k === "recu" ? TERR.demandes.length : 0);
    const regions = [...new Set([...REP.clubs, ...actifs].map((c) => c.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
    const onglets = `<div class="tt-etapes" role="group" aria-label="Étape">${ETAPES_TERR.map(([k, m]) => `<button class="filtre" type="button" data-terr="tt-etape" data-k="${k}" aria-pressed="${TT.etape === k}">${m} (${nb(k)})</button>`).join("")}</div>`;
    // Pastilles de région, comme les types des animations : Toutes, chaque région de l’étape, Sans région (Francois, 17 décembre 2026)
    const dansEtape = TT.etape === "publie" ? actifs.map((c) => c.region) : clubsEtape(TT.etape, true).map((c) => c.region);
    const regionsIci = [...new Set(dansEtape.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")), sansR = dansEtape.filter((r) => !r).length;
    if (TU.region && TU.region !== "-" && !regionsIci.includes(TU.region)) TU.region = "";
    const pastilleR = (k, m, n) => `<button class="filtre" type="button" data-terr="tu-pastille" data-k="${esc(k)}" aria-pressed="${TU.region === k}">${esc(m)} (${n})</button>`;
    const pastilles = `<div class="filtres" role="group" aria-label="Région">${pastilleR("", "Toutes", dansEtape.length)}${regionsIci.map((r) => pastilleR(r, r, dansEtape.filter((x) => x === r).length)).join("")}${sansR ? pastilleR("-", "Sans région", sansR) : ""}</div>`;
    // Une étape vide : ni pastille « Toutes (0) », ni recherche, ni « Aucun terrain ici » (Francois, 17 décembre 2026 : « effacer »)
    const etapeVide = !dansEtape.length;
    const filtres = etapeVide ? "" : `${pastilles}<div class="filtres terr-outils">
      <input type="search" id="tu-cherche" placeholder="Chercher un club" value="${esc(TU.cherche)}" aria-label="Chercher un club"></div>`;
    const lot = ecrire && TT.etape !== "publie";
    let lignes, visibles = [], fin = "";
    if (TT.etape === "publie") {
      const clubDe = (c) => REP.clubs.find((x) => x.statut === "en_banque" && x.id === (c.carteSource || {}).repertoire);
      const ligne = (c) => `<div class="tu-ligne tt-ligne"><span><b>${esc(c.name)}</b><small>${esc([c.city, c.region].filter(Boolean).join(" · "))}</small></span>
        <span>${(c.holes || []).length} trous · normale ${parTerrain(c) || "–"}${(c.tees || []).some((t) => t.yards) ? " · verges" : ""}${c.ficheProposee ? `<br><span class="tampon attente">Description à vérifier</span>` : ""}</span>
        <span class="gestes"><button class="lien" type="button" data-terr="tu-apercu" data-id="${esc(c.id)}">Aperçu</button>${ecrire ? (c.retire ? "" : `<button class="lien" type="button" data-terr="modifier" data-id="${esc(c.id)}">Modifier</button>`) + (c.retire ? `<button class="lien" type="button" data-terr="remettre" data-id="${esc(c.id)}">Remettre</button>` : `<button class="lien" type="button" data-terr="tu-annuler" data-id="${esc(c.id)}">Annuler</button>`) : ""}</span></div>`;
      const tri = (l) => l.filter((c) => regionOk(c.region) && (!TU.cherche || sansAccent(`${c.name} ${c.city}`).includes(sansAccent(TU.cherche)))).sort(triNom).map(ligne);
      lignes = tri(actifs);
      if (retires.length) fin = `<details class="plus"><summary>Retiré de l’app (${retires.length})</summary><div class="tu-liste">${tri(retires).join("")}</div></details>`;
    } else {
      visibles = clubsEtape(TT.etape);
      lignes = visibles.map((c) => `<div class="tu-ligne tt-ligne">${lot ? `<input type="checkbox" data-tu-coche="${esc(c.id)}" ${TU.coches.has(c.id) ? "checked" : ""} aria-label="Cocher ${esc(c.nom)}">` : ""}
        <span><b>${esc(c.nom)}</b><small>${esc([c.ville, c.region].filter(Boolean).join(" · "))}</small>${c.site ? "" : `<small class="manque">Site web manquant</small>`}</span><span>${TT.etape === "creation" && !prepFinie(c) ? "Samuel s’en occupe" : c.prep ? resumeCarte(c) : ""}</span>
        <span class="gestes"><button class="${TT.etape === "produit" ? "btn" : "lien"}" type="button" data-terr="tt-ouvrir" data-id="${esc(c.id)}">Voir</button></span></div>`);
    }
    const total = lignes.length, montres = TU.voirTout ? lignes : lignes.slice(0, 40);
    const demandes = TT.etape === "recu" && TERR.demandes.length ? `<h3 class="sous-titre">Demande d’organisateur</h3>${liste(TERR.demandes.map((p) => `<article class="fiche"><span class="tampon attente">${p.type === "maj" ? "Mise à jour" : "Demande"}</span>
      <div class="tete"><b>${esc((p.course || {}).name || "Terrain")}</b><span>${esc(p.proposePar || "un joueur")}${p.groupeNom ? `, ${esc(p.groupeNom)}` : ""}</span><span>${esc(ilYA(p.cree))}</span></div>
      ${ecrire ? `<div class="gestes"><button class="btn" type="button" data-terr="ouvrir-demande" data-id="${esc(p.id)}">Préparer</button><button class="btn pale" type="button" data-terr="refuser" data-id="${esc(p.id)}">Refuser</button></div>` : ""}</article>`), "")}` : "";
    const ajout = TT.etape === "recu" && ecrire ? `<form class="invite idanim" id="f-terr-ajout"><label>Nom du club<input id="tt-nom" required minlength="3" maxlength="90" placeholder="ex. Club de golf Royal Laval"></label>
        <label>Ville<input id="tt-ville" maxlength="60"></label>${champsLieu()}
        <label>Site web<input id="tt-site" required maxlength="200" inputmode="url" placeholder="ex. golfroyallaval.com" title="Le site du club, ou à défaut sa page Facebook ou Chronogolf"></label><button class="btn" type="submit">Ajouter</button></form>
      <details class="tu-outils"><summary>Demander à Samuel de fouiller une région</summary><p class="note">Samuel cherche dans le pays, la province et la région choisis plus haut.</p><div class="gestes">
        <button class="btn pale claude" type="button" data-terr="tu-region">Chercher</button></div>${REP.travail ? `<p class="note">Samuel cherche…</p>` : ""}</details>` : "";
    const pause = REP.prep && REP.prep.pause, attend = REP.clubs.filter((c) => etapeTerr(c) === "creation" && !prepFinie(c)).length;
    const samuel = TT.etape === "creation" && REP.prep && (attend || pause) ? `<div class="tu-samuel"><img src="https://app.lefanion.ai/samuel.webp" alt="" width="44" height="44"><div class="tu-prog"><b>${pause ? "Samuel est en pause." : `Samuel prépare ${pl(attend, "fiche", "fiches")}.`}</b></div>${ecrire ? `<button class="btn pale" type="button" data-terr="tu-pause">${pause ? "Lancer" : "Pause"}</button>` : ""}</div>` : "";
    const coches = lot ? [...TU.coches].filter((id) => REP.clubs.some((c) => c.id === id && etapeTerr(c) === TT.etape)) : [];
    const suite = TT.etape === "recu" ? ["banque", "Banque"] : TT.etape === "banque" ? ["creation", "Créer"] : null;
    const versLot = [["recu", "Reçu"], ["banque", "Banque"], ["ecarte", "Écarté"]].filter(([k]) => k !== TT.etape);
    return titre + onglets + `<section class="section">${ajout}${samuel}${demandes}${filtres}
      ${lot && visibles.length ? `<p><button class="lien" type="button" data-terr="tt-tout">Cocher</button></p>` : ""}
      ${etapeVide && !montres.length ? "" : `<div class="tu-liste${lot ? " tt-lot" : ""}">${montres.join("") || `<p class="vide">Aucun terrain ici${TU.region || TU.cherche ? " avec ces filtres" : ""}.</p>`}</div>`}${fin}
      ${total > 40 ? `<p><button class="btn pale" type="button" data-terr="tu-plus">${TU.voirTout ? "Moins" : "Plus"}</button></p>` : ""}
      ${coches.length ? `<div class="tu-barre"><span>${pl(coches.length, "club coché", "clubs cochés")}</span>${suite ? `<button class="btn" type="button" data-terr="tt-lot" data-etape="${suite[0]}">${suite[1]}</button>` : ""}${versLot.some(([k]) => k === "ecarte") ? `<button class="btn pale" type="button" data-terr="tt-lot" data-etape="ecarte">Écarter</button>` : ""}<button class="lien" type="button" data-terr="tu-decocher">Décocher</button></div>` : ""}</section>`;
  }
  // Déplacer un terrain d’une étape à l’autre, comme les animations (10 décembre 2026, demande de Francois). Certaines étapes demandent un geste de plus :
  // « Publiés » passe par la confirmation, « Création » d’une fiche complète demande la correction à faire, sortir de « Publiés » retire le terrain de l’app.
  const terrainsDuClub = (c) => TERR.terrains.filter((x) => !x.retire && (x.carteSource || {}).repertoire === c.id);
  function versTerr(c) {
    const k = etapeTerr(c), complet = !!c.prep && c.prep.etat === "complete";
    if (c.prep && c.prep.etat === "en_cours") return [];
    return ETAPES_TERR.filter(([e]) => e !== k && (e !== "produit" || complet) && (e !== "publie" || (complet && k !== "ecarte")) && (e !== "creation" || !complet || (k !== "ecarte" && k !== "publie")))
      .map(([e, m]) => [e, k === "publie" ? `${m} (retirer de l’app)` : e === "creation" && complet ? `${m} (demander des corrections)` : m]);
  }
  async function deplacerTerrs(ids, etape) {
    const cs = ids.map((id) => REP.clubs.find((x) => x.id === id)).filter(Boolean); if (!cs.length) return false;
    if (cs.length > 1 && etape === "creation" && !(await confirmer({ titre: `Envoyer ${cs.length} clubs à la création ?`, texte: "Samuel prépare la fiche de chacun (quelques sous par club). Rien n’arrive dans l’app sans votre « Publier ».", bouton: "Envoyer" }))) return false;
    if (cs.length > 1 && etape === "ecarte" && !(await confirmer({ titre: `Écarter ${cs.length} clubs ?`, texte: "Vous pourrez les remettre depuis « Écarté ».", bouton: "Écarter" }))) return false;
    const publies = cs.filter((c) => c.statut === "en_banque");
    if (publies.length && !(await confirmer({ titre: `Retirer « ${publies[0].nom} » de l’app ?`, texte: "Les organisateurs ne pourront plus le choisir. Les parties déjà jouées gardent leur terrain, et vous pourrez le publier de nouveau.", bouton: "Retirer" }))) return false;
    try {
      for (const c of publies) for (const x of terrainsDuClub(c)) { await pontApp("fanion", { action: "terrain_retirer", id: x.id, retire: true }); x.retire = true; }
      if (etape === "ecarte") for (const c of cs) { await pontApp("fanion", { action: "repertoire_statut", id: c.id, statut: "ecarte" }); c.statut = "ecarte"; }
      else {
        for (const c of cs.filter((x) => x.statut !== "a_verifier")) { await pontApp("fanion", { action: "repertoire_statut", id: c.id, statut: "a_verifier" }); c.statut = "a_verifier"; }
        for (let i = 0; i < cs.length; i += 50) { const p = cs.slice(i, i + 50); await pontApp("fanion", { action: "repertoire_etape", ids: p.map((c) => c.id), etape }); for (const c of p) c.etape = etape; }
      }
    } catch (err) { toast(err.message, true); return false; }
    toast(cs.length === 1 ? `« ${cs[0].nom} » est dans « ${nomOnglet(ETAPES_TERR, etapeTerr(cs[0]))} ».` : `${cs.length} clubs déplacés.`);
    return true;
  }
  // Le choix fait dans « Déplacer vers… » d’une ligne, d’une fiche ou de la barre des cochés
  const suivanteTerr = (file, id, ici) => { const y = suivante(file, id, (k) => { const c = REP.clubs.find((z) => z.id === k); return !!c && etapeTerr(c) === ici; });
    if (!y) setTimeout(() => finEtape(nomOnglet(ETAPES_TERR, ici)), 2500); return y; };
  // Une carte de pointage à déposer : photo (remise en JPEG, 2400 px au plus) ou PDF, 10 Mo au plus
  function choisirFichierCarte() {
    return new Promise((res) => {
      const champ = document.createElement("input"); champ.type = "file"; champ.accept = "image/*,application/pdf";
      champ.addEventListener("change", async () => {
        const f = champ.files && champ.files[0]; if (!f) return res(null);
        if (f.type === "application/pdf") { if (f.size > 10485760) { toast("Ce PDF dépasse 10 Mo.", true); return res(null); } return res(f); }
        if (!/^image\//.test(f.type)) { toast("Choisissez une photo ou un PDF.", true); return res(null); }
        try {
          const img = await createImageBitmap(f), k = Math.min(1, 2400 / Math.max(img.width, img.height));
          const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          const blob = await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.85));
          if (!blob || blob.size > 10485760) { toast("Cette photo est trop grosse.", true); return res(null); }
          res(new File([blob], "carte.jpg", { type: "image/jpeg" }));
        } catch (err) { toast("Cette photo n’a pas pu être ouverte (format HEIC?) : prenez-la en JPEG, ou faites une capture d’écran.", true); res(null); }
      });
      champ.click();
    });
  }
  // Lecture d’un code QR dans une photo (caméra du téléphone ou fichier de l’ordinateur), avec jsQR 1.4.0 gardé dans vendor/
  function lireCodeQr() {
    return new Promise((res) => {
      const champ = document.createElement("input"); champ.type = "file"; champ.accept = "image/*"; champ.setAttribute("capture", "environment");
      champ.addEventListener("change", async () => {
        const f = champ.files && champ.files[0]; if (!f) return res(null);
        if (!/^image\//.test(f.type) || f.size > 15e6) { toast("Choisissez une photo (15 Mo au plus).", true); return res(null); }
        try {
          if (!window.jsQR) await new Promise((ok, non) => { const sc = document.createElement("script"); sc.src = "vendor/jsqr-1.4.0.js"; sc.onload = ok; sc.onerror = () => non(new Error("lecteur de codes QR introuvable")); document.head.appendChild(sc); });
          const img = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(img.width, img.height));
          const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, cv.width, cv.height);
          const code = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          const t = code && String(code.data || "").trim();
          if (!t) { toast("Aucun code QR trouvé dans cette photo. Rapprochez-vous du code et réessayez.", true); return res(null); }
          if (!/^https?:\/\/[^\s<>"`]+$/i.test(t)) { toast(`Ce code QR ne mène pas à une page web : « ${t.slice(0, 80)} ».`, true); return res(null); }
          if (t.length > 120) { toast("L’adresse de ce code QR est trop longue pour Samuel (120 caractères au plus).", true); return res(null); }
          res(t);
        } catch (err) { toast(`La photo n’a pas pu être lue : ${err.message}.`, true); res(null); }
      });
      champ.click();
    });
  }
  async function choisirTerr(id, etape) {
    if (id === "lot") { if (await deplacerTerrs([...TU.coches].filter((x) => REP.clubs.some((y) => y.id === x && etapeTerr(y) === TT.etape)), etape)) TU.coches.clear(); return rendre(); }
    const c = REP.clubs.find((x) => x.id === id); if (!c) return;
    if (etape === "publie") return publierTerr(c);
    if (etape === "creation" && c.prep && c.prep.etat === "complete") {
      TT.id = id; TT.corriger = id; rendre(); toast("Écrivez ce que Samuel doit corriger : la fiche passera en Création.");
      const f = document.getElementById("tt-note"); if (f) { f.focus(); f.scrollIntoView({ block: "center" }); }
      return;
    }
    const file = TT.id === id ? clubsEtape(TT.etape).map((x) => x.id) : null, ici = TT.etape;
    if (await deplacerTerrs([id], etape) && file) { TT.id = suivanteTerr(file, id, ici); rendre(); hautFiche(); return; }
    rendre();
  }
  async function publierTerr(c, b) {
    const l = (c.carte || {}).parcours || [], nP = l.filter((p) => p.holes.every((h) => h.si && h.par)).length;
    if (!(await confirmer({ titre: `Publier « ${c.nom} » dans l’app ?`, texte: `Les organisateurs pourront le choisir dans Créer une partie.${nP < l.length ? ` Attention : seulement ${nP} des ${l.length} parcours sont complets; les autres ne seront pas publiés.` : ""} Vous pourrez le modifier ou le retirer ensuite.`, bouton: "Publier" }))) return;
    if (b) b.disabled = true;
    try {
      const file = clubsEtape(TT.etape), i = file.findIndex((x) => x.id === c.id), dansFiche = TT.id === c.id;
      const r = await pontApp("fanion", { action: "repertoire_vers_app", ids: [c.id] });
      if (!(r.faits || []).includes(c.id)) { if (b) b.disabled = false; return toast(`Pas publié : ${((r.refuses || [])[0] || {}).raison || "carte incomplète"}`, true); }
      toast(`« ${c.nom} » est dans l’app.`); c.statut = "en_banque"; const suivant = file[i + 1];
      if (dansFiche) TT.id = suivant ? suivant.id : null;
      TT.note = ""; TERR.charge = false; chargerTerrains(); rendre();
      if (dansFiche) setTimeout(() => { const f = document.getElementById("tt-dossier"); (f || $("#page")).scrollIntoView({ block: "start" }); if (f) f.querySelector("h3").focus({ preventScroll: true }); }, 30);
    } catch (err) { if (b) b.disabled = false; return toast(err.message, true); }
  }
  async function gesteTerr(b, g, id) {
    const c = REP.clubs.find((x) => x.id === id);
    const haut = () => setTimeout(() => { const f = document.getElementById("tt-dossier"); (f || $("#page")).scrollIntoView({ block: "start" }); if (f) f.querySelector("h3").focus({ preventScroll: true }); }, 30);
    if (g === "tt-etape") { TT.etape = b.dataset.k; TT.id = null; TU.voirTout = false; TU.coches.clear(); return rendre(); }
    if (g === "tt-ouvrir" || g === "tt-suivant") { TT.id = id; TT.note = ""; TT.corriger = null; rendre(); return haut(); }
    if (g === "tt-retour") { TT.id = null; TT.note = ""; TT.corriger = null; REP.charge = false; chargerRepertoire(); return rendre(); }
    if (g === "tt-apercu") { lireTerrain(); TERR.edit.apercu = true; rendre(); setTimeout(() => { const f = document.getElementById("tt-apercu"); if (f) f.scrollIntoView({ block: "start" }); }, 30); return; }
    if (g === "tt-tout") { for (const x of clubsEtape(TT.etape)) TU.coches.add(x.id); return rendre(); }
    if (g === "tt-lot") {
      b.disabled = true; return choisirTerr("lot", b.dataset.etape);
    }
    if (!c) return;
    if (g === "tt-vers") { b.disabled = true; await choisirTerr(id, b.dataset.etape); if (b.isConnected) b.disabled = false; return; }
    if (g === "tt-note-ouvrir" || g === "tt-note-fermer") { TT.corriger = g === "tt-note-ouvrir" ? id : null; rendre(); const f = document.getElementById("tt-note"); if (f) { f.focus(); f.scrollIntoView({ block: "center" }); } return; }
    if (g === "tt-corriger") {
      const note = ((document.getElementById("tt-note") || {}).value || "").trim();
      if (note.length < 3) { const f = document.getElementById("tt-note"); if (f) f.focus(); return toast("Écrivez d’abord ce qu’il faut corriger.", true); }
      b.disabled = true;
      const file = clubsEtape(TT.etape).map((x) => x.id), ici = TT.etape;
      try { await pontApp("fanion", { action: "repertoire_corriger", id, note }); c.correction = { note, le: Date.now() }; c.etape = "creation"; delete c.prep; TT.note = ""; TT.corriger = null; toast("Samuel s’en occupe : la fiche reviendra dans Produits si elle est complète, sinon elle reste en Création.");
        const y = suivante(file, id, (k) => { const z = REP.clubs.find((w) => w.id === k); return k !== id && !!z && etapeTerr(z) === ici; }); TT.id = y; rendre(); hautFiche(); if (!y) setTimeout(() => finEtape(nomOnglet(ETAPES_TERR, ici)), 2500); return; }
      catch (err) { b.disabled = false; return toast(err.message, true); }
    }
    if (g === "tt-publier") return publierTerr(c, b);
  }
  async function gesteUnique(b, g, id) {
    const c = REP.clubs.find((x) => x.id === id);
    if (g === "tu-relire") { REP.charge = false; TERR.charge = false; chargerTerrains(); return chargerRepertoire(); }
    if (g === "tu-plus") { TU.voirTout = !TU.voirTout; return rendre(); }
    if (g === "tu-pastille") { TU.region = b.dataset.k || ""; TU.coches.clear(); TU.voirTout = false; return rendre(); }
    if (g === "tu-apercu") return ouvrirApercuTerrain(id);
    // « Annuler » un terrain publié : il quitte l’app et retourne dans la Banque, comme une animation (Francois, 17 décembre 2026)
    if (g === "tu-annuler") {
      const x = TERR.terrains.find((y) => y.id === id); if (!x) return;
      const club = REP.clubs.find((c) => c.statut === "en_banque" && c.id === (x.carteSource || {}).repertoire);
      if (!club) { if (!(await confirmer({ titre: `Annuler la publication de « ${x.name} » ?`, texte: "Il disparaît de l’app pour les organisateurs. Ce terrain n’a pas de fiche dans le répertoire : il va dans « Retiré de l’app », d’où vous pourrez le remettre.", bouton: "Confirmer", non: "Garder" }))) return;
        try { await pontApp("fanion", { action: "terrain_retirer", id, retire: true }); toast(`« ${x.name} » est retiré de l’app.`); TERR.charge = false; return chargerTerrains(); } catch (err) { return toast(err.message, true); } }
      if (await deplacerTerrs([club.id], "banque")) rendre();
      return;
    }
    if (g === "tu-decocher") { TU.coches.clear(); return rendre(); }
    if (g === "tu-pause") {
      const pause = !(REP.prep && REP.prep.pause);
      try { await pontApp("fanion", { action: "repertoire_prep_pause", pause }); REP.prep = { pause }; toast(pause ? "Samuel est en pause." : "Samuel commence : un club par minute environ."); return rendre(); }
      catch (err) { return toast(err.message, true); }
    }
    if (g === "tu-region") {
      // Le lieu vient du Pays, de la Province et de la Région du formulaire (Francois, 17 décembre 2026 : liste à part retirée)
      const lieu = lieuChoisi(); if (lieu.manque) { toast(lieu.manque, true); return; }
      const r = lieu.region;
      if (!(await confirmer({ titre: `Refaire la liste : ${r} ?`, texte: "Samuel cherche sur le web les clubs de cette région (environ une minute, quelques sous). Les clubs déjà connus ne changent pas.", bouton: "Lancer" }))) return;
      return repertorierRegions([r], true);
    }
    if (!c) return;
    // « Lire un code QR » : le code est lu ici, dans le navigateur (la photo n’est ni envoyée ni gardée); l’adresse trouvée est montrée,
    // puis Samuel l’ouvre en premier pour trouver la carte, après votre accord (Francois, 12 décembre 2026)
    // Cartes de pointage déposées (12 décembre 2026) : dépôt privé du Fanion; Claude lit la carte et pré-remplit « Entrer la carte à la main »
    if (g === "tu-deposer") {
      const f = await choisirFichierCarte(); if (!f) return;
      const r0 = await saisir({ titre: "Nom de cette carte", info: "Un nom par parcours, par exemple « Parcours Rouge ». Le fichier va dans un espace privé, réservé à l’équipe.", etiquette: "Nom", exemple: "ex. Parcours Rouge", bouton: "Envoyer" });
      if (!r0) return;
      try {
        toast("Envoi de la carte…");
        const { chemin, jeton } = await pontApp("fanion", { action: "repertoire_fichier_envoi", id: c.id, nom: r0.texte, type: f.type, taille: f.size });
        const fd = new FormData(); fd.append("cacheControl", "3600"); fd.append("", f);
        const rr = await fetch(`${PROJETS.fanion}/storage/v1/object/upload/sign/cartes-pointage/${chemin}?token=${encodeURIComponent(jeton)}`, { method: "PUT", body: fd, headers: { "x-upsert": "false" } });
        if (!rr.ok) throw new Error(`l’envoi a échoué (${rr.status})`);
        const d = await pontApp("fanion", { action: "repertoire_fichier_ajoute", id: c.id, chemin, nom: r0.texte });
        c.fichiers = d.fichiers; toast("Carte déposée. Cliquez « Lire avec Claude » pour remplir la carte."); rendre();
      } catch (err) { toast(`La carte n’a pas pu être déposée : ${err.message}`, true); }
      return;
    }
    if (g === "tu-fichier-voir" || g === "tu-fichier-lire" || g === "tu-fichier-retirer") {
      const chemin = b.dataset.chemin, f = (c.fichiers || []).find((x) => x.chemin === chemin); if (!f) return;
      if (g === "tu-fichier-retirer") {
        if (!(await confirmer({ titre: `Retirer « ${f.nom} » ?`, texte: "Le fichier est effacé de l’espace privé. La carte déjà remplie ne change pas.", bouton: "Retirer" }))) return;
        try { c.fichiers = (await pontApp("fanion", { action: "repertoire_fichier_retirer", id: c.id, chemin })).fichiers; toast("Carte retirée."); rendre(); } catch (err) { toast(err.message, true); }
        return;
      }
      const onglet = g === "tu-fichier-voir" ? window.open("", "_blank") : null; // ouvert tout de suite, sinon le navigateur le bloque
      try {
        const { url } = await pontApp("fanion", { action: "repertoire_fichier_lien", id: c.id, chemin });
        if (onglet) { onglet.opener = null; onglet.location.href = url; return; }
        b.disabled = true; b.textContent = "Claude lit la carte…";
        const lu = await appelAvis({ action: "carte_lire", url, type: f.type, nom: `${c.nom}${f.nom ? ` – ${f.nom}` : ""}` });
        const p = (lu.parcours || [])[0];
        if (!p) { b.disabled = false; b.textContent = "Lire"; return toast(`Claude n’a pas pu lire de carte complète.${lu.notes ? " " + lu.notes : ""}`, true); }
        const l = (c.carte || {}).parcours || [], nomP = f.nom || p.nom || "";
        const i = l.findIndex((x) => (x.nom || "").toLowerCase() === nomP.toLowerCase()), index = i >= 0 ? i : l.length;
        ouvrirTerrain({ name: c.nom, city: c.ville, region: c.region, site: c.site, holes: p.holes.map((h) => ({ par: h.par ?? "", si: h.si ?? "" })),
          tees: p.tees.map((t) => ({ name: t.name, rating: t.rating ?? "", slope: t.slope ?? "", ...(t.yards ? { yards: t.yards } : {}) })) }, null);
        TERR.edit.repertoireCarte = { id: c.id, index, nom: nomP, autres: Math.max(l.length - 1, 0) };
        TERR.samuel = `Claude a lu « ${f.nom} » (confiance ${lu.confiance}). Vérifiez chaque trou et chaque tertre avant d’enregistrer.${(lu.parcours || []).length > 1 ? ` La carte a ${lu.parcours.length} parcours : celui-ci est le premier.` : ""}${lu.notes ? " " + lu.notes : ""}`;
        rendre(); hautFiche();
      } catch (err) { if (onglet) onglet.close(); b.disabled = false; b.textContent = "Lire"; toast(err.message, true); }
      return;
    }
    if (g === "tu-qr") {
      const url = await lireCodeQr(); if (!url) return;
      if (!(await confirmer({ titre: "Samuel ouvre cette adresse ?", texte: `Adresse trouvée dans le code QR : ${url}. Samuel la lit pour trouver la carte de pointage; vous vérifiez la carte avant de publier.`, bouton: "Ouvrir" }))) return;
      const l = (c.carte || {}).parcours || [], p = l[0] || null;
      ouvrirTerrain({ name: c.nom, city: c.ville, region: c.region, site: c.site, holes: p ? p.holes : [], tees: p ? p.tees : [] }, null);
      TERR.edit.repertoireCarte = { id: c.id, index: 0, nom: p ? p.nom || "" : "", autres: l.length - 1 }; TERR.edit.qr = url; rendre();
      return gesteTerrain({ dataset: { terr: "samuel-carte" }, disabled: false });
    }
    if (g === "tu-corriger" || g === "tu-web" || g === "tu-web-fiche") {
      const l = (c.carte || {}).parcours || [], p = l[0] || null;
      ouvrirTerrain({ name: c.nom, city: c.ville, region: c.region, site: c.site, holes: p ? p.holes : [], tees: p ? p.tees : [] }, null);
      TERR.edit.repertoireCarte = { id: c.id, index: 0, nom: p ? p.nom || "" : "", autres: l.length - 1 }; rendre();
      // Les deux boutons de Samuel sont sur la fiche (étape d’avant la saisie à la main) : ils ouvrent la carte et lancent sa recherche
      if (g !== "tu-corriger") gesteTerrain({ dataset: { terr: g === "tu-web" ? "samuel-carte" : "samuel-fiche" }, disabled: false });
      return;
    }
  }
  async function gesteTerrain(b) {
    const g = b.dataset.terr, e = TERR.edit;
    if (e) lireTerrain();
    const id = b.dataset.id;
    if (g === "relire") { TERR.charge = false; return chargerTerrains(); }
    if (g.startsWith("tt-")) return gesteTerr(b, g, id);
    if (g.startsWith("tu-")) return gesteUnique(b, g, id);
    if (g.startsWith("rep-")) return gesteRepertoire(b, g, id);
    if (g === "nouveau") return ouvrirTerrain(null, null);
    if (g === "modifier") return ouvrirTerrain(TERR.terrains.find((c) => c.id === id), null);
    if (g === "ouvrir-demande") { const p = TERR.demandes.find((x) => x.id === id); if (!p) return; const base = p.type === "maj" && p.courseId ? { ...(TERR.terrains.find((c) => c.id === p.courseId) || {}), ...p.course } : p.course; return ouvrirTerrain(base, p); }
    if (g === "fermer") { TERR.edit = null; return rendre(); }
    if (g === "voir-actifs" || g === "voir-retires") { TERR.retires = g === "voir-retires"; return rendre(); }
    if (g === "voir-photo") { e.grande = e.grande === +b.dataset.i ? null : +b.dataset.i; return rendre(); }
    if (g === "plus-tertre") { e.tees.push({ name: "", rating: "", slope: "" }); return rendre(); }
    if (g === "sans-tertre") { e.tees.splice(+b.dataset.i, 1); if (!e.tees.length) e.tees.push({ name: "", rating: "", slope: "" }); return rendre(); }
    if (g === "nb-trous") { e.holes = e.holes.length === 18 ? e.holes.slice(0, 9) : [...e.holes, ...Array.from({ length: 9 }, () => ({ par: 4, si: "" }))]; return rendre(); }
    if (g === "sans-photo") { e.photo = ""; e.photoSource = null; return rendre(); }
    if (g === "fiche-ok" || g === "fiche-non") {
      const x = b.dataset.cle === "prop" ? e.ficheProposee : e.fiche;
      if (g === "fiche-ok" && x) {
        if (x.descriptif) e.descriptif = x.descriptif;
        if (x.photo) { b.disabled = true; const img = await photoReduite(x.photo.vue); if (img) { e.photo = img; e.photoSource = { page: x.photo.page, domaine: x.photo.domaine, credit: x.photo.credit || "" }; } else toast("La photo n’a pas pu être copiée : le descriptif est gardé.", true); }
      }
      if (b.dataset.cle === "prop") e.sansFiche = true; else e.fiche = null;
      toast(g === "fiche-ok" ? "Ajouté à la fiche : enregistrez le terrain pour le garder." : "Proposition écartée : enregistrez le terrain pour l’effacer."); return rendre();
    }
    if (g === "samuel-carte" || g === "samuel-fiche") {
      if (e.name.length < 3) return toast("Écrivez d’abord le nom du club.", true);
      b.disabled = true; TERR.samuel = g === "samuel-carte" ? "Samuel lit le site du club et les sites de cartes de pointage… (jusqu’à une minute)" : "Samuel cherche une photo et écrit un descriptif… (jusqu’à une minute)"; rendre();
      try {
        if (g === "samuel-carte") {
          const d = await samuelTerrain({ action: "carte", nom: e.name, ville: e.city, region: e.region, frais: true, ...(e.qr ? { site: e.qr } : {}) });
          const h = (d.holes || []).slice(0, 18);
          if (h.length === 9 || h.length === 18) e.holes = h.map((x) => ({ par: x.par ?? "", si: x.si ?? "" }));
          if ((d.tees || []).length) e.tees = d.tees.map((t) => ({ name: t.name || "", rating: t.rating ?? "", slope: t.slope ?? "" }));
          if (d.city && !e.city) e.city = d.city;
          e.web = { region: e.region, sources: d.sources || [], alertes: d.alertes || [], notes: d.notes || "", confiance: d.confiance || "basse", carte: d.carte || null, cartePage: d.cartePage || null };
          TERR.samuel = h.length ? "Carte remplie : vérifiez chaque valeur avant d’enregistrer." : "Samuel n’a pas trouvé de carte complète : rien n’a été changé.";
        } else {
          const d = await samuelTerrain({ action: "fiche", nom: e.name, ville: e.city, site: e.site });
          e.fiche = d.descriptif || d.photo ? { descriptif: d.descriptif || "", photo: d.photo || null, notes: d.notes || "" } : null;
          TERR.samuel = e.fiche ? "" : "Samuel n’a rien trouvé de fiable.";
        }
      } catch (err) { TERR.samuel = "Samuel n’a pas pu chercher : " + err.message; }
      return rendre();
    }
    if (g === "refuser") {
      const p = TERR.demandes.find((x) => x.id === id); if (!p || !confirm(`Refuser la demande « ${(p.course || {}).name || "terrain"} » ? Le terrain n’entrera pas dans la banque.`)) return;
      try { await pontApp("fanion", { action: "terrain_refuser", demande: id }); if (e && e.demande && e.demande.id === id) TERR.edit = null; toast("Demande refusée."); TERR.charge = false; return chargerTerrains(); }
      catch (err) { return toast(err.message, true); }
    }
    if (g === "retirer" || g === "remettre") {
      const c = TERR.terrains.find((x) => x.id === id); if (!c) return;
      if (g === "retirer" && !confirm(`Retirer « ${c.name} » de la banque ? Il n’apparaîtra plus dans Créer une partie, pour aucun groupe. Les parties déjà jouées gardent leur terrain. Vous pourrez le remettre.`)) return;
      try { await pontApp("fanion", { action: "terrain_retirer", id, retire: g === "retirer" }); toast(g === "retirer" ? "Terrain retiré de la banque." : "Terrain remis dans la banque."); TERR.charge = false; return chargerTerrains(); }
      catch (err) { return toast(err.message, true); }
    }
  }
  async function gesteRepertoire(b, g, id) {
    const c = REP.clubs.find((x) => x.id === id);
    if (g === "rep-relire") { REP.charge = false; return chargerRepertoire(); }
    if (g === "rep-voir") { REP.statut = b.dataset.statut; REP.voirTout = false; return rendre(); }
    if (g === "rep-choisir") { REP.region = b.dataset.region; REP.cherche = ""; REP.voirTout = false; return rendre(); }
    if (g === "rep-plus") { REP.voirTout = !REP.voirTout; return rendre(); }
    if (g === "rep-arreter") { if (REP.travail) REP.travail.arret = true; return rendre(); }
    if (REP.travail && /^rep-(regions|une-region|fiches|une-fiche)$/.test(g)) return toast("Samuel travaille déjà : attendez la fin ou arrêtez-le.", true);
    if (g === "rep-regions") {
      const vides = REGIONS_QC.filter((r) => !REP.clubs.some((x) => x.region === r));
      if (!(await confirmer({ titre: `Répertorier ${vides.length} région${vides.length > 1 ? "s" : ""} ?`, texte: "Samuel cherche sur le web la liste des clubs de chaque région (environ une minute par région). Chaque recherche est facturée par Anthropic : quelques sous par région.", bouton: "Lancer" }))) return;
      return repertorierRegions(vides, true);
    }
    if (g === "rep-une-region") return repertorierRegions([REP.region], true);
    if (g === "rep-fiches") {
      const l = REP.clubs.filter((x) => x.statut === "a_verifier" && !x.ficheLe && (!REP.region || x.region === REP.region) && (!REP.acces || (REP.acces === "inconnu" ? !x.acces : x.acces === REP.acces)));
      if (!(await confirmer({ titre: `Préparer ${l.length} fiche${l.length > 1 ? "s" : ""} ?`, texte: `Pour chaque club, Samuel lit son site et cherche l’accès, l’adresse, une photo et un descriptif (jusqu’à une minute chacun, environ ${Math.ceil(l.length / 60)} h en tout). Chaque fiche est facturée par Anthropic : compter de 10 à 25 sous par club, soit environ ${Math.round(l.length * 0.1)} à ${Math.round(l.length * 0.25)} $ pour ces ${l.length} clubs. Vous pouvez arrêter en tout temps.`, bouton: "Lancer" }))) return;
      return preparerFiches(l);
    }
    if (!c) return;
    if (g === "rep-une-fiche") return preparerFiches([c], !!c.ficheLe);
    if (g === "rep-crm") {
      if (orgDuClub(c)) return toast("Ce club est déjà dans le CRM.");
      b.disabled = true;
      // Même enregistrement que le formulaire « Ajouter une organisation » du CRM
      const organisation = { nom: c.nom, genre: "club", ville: c.ville || "", site: /\.\S/.test(c.site || "") ? String(c.site).trim() : "", app: "fanion", etape: "a_contacter", groupe: "" };
      try { await crm({ action: "organisation.enregistrer", organisation }); toast(`${c.nom} ajouté au CRM, à contacter.`); await crmCharger(); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (g === "rep-ecarter" || g === "rep-remettre") {
      const file = TT.id === id ? clubsEtape(TT.etape).map((x) => x.id) : null, ici = TT.etape;
      try { await pontApp("fanion", { action: "repertoire_statut", id, statut: g === "rep-ecarter" ? "ecarte" : "a_verifier" }); c.statut = g === "rep-ecarter" ? "ecarte" : "a_verifier"; toast(g === "rep-ecarter" ? "Club écarté du répertoire." : "Club remis à vérifier.");
        if (file && etapeTerr(c) !== ici) { TT.id = suivanteTerr(file, id, ici); rendre(); hautFiche(); return; } return rendre(); }
      catch (err) { return toast(err.message, true); }
    }
    if (g === "rep-creer") {
      // Déjà dans la banque sous le même nom ? On le signale avant d'en créer un deuxième
      const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const pareil = TERR.terrains.find((x) => !x.retire && n(x.name).includes(n(c.nom).replace(/^(club de golf|golf) /, "")));
      if (pareil && !(await confirmer({ titre: "Ce club est peut-être déjà dans la banque", texte: `« ${pareil.name} » ressemble à « ${c.nom} ». Créer quand même un nouveau terrain ?`, bouton: "Créer" }))) return;
      const fiche = c.descriptif || c.photo ? { descriptif: c.descriptif || "", photo: c.photo || null, notes: c.notes || "" } : null;
      return ouvrirTerrain({ name: c.nom, city: c.ville, region: c.region, site: c.site, adresse: c.adresse, acces: c.acces, repertoire: c.id, fiche }, null);
    }
  }
  async function enregistrerTerrain() {
    lireTerrain(); const e = TERR.edit; if (!e) return;
    const terrain = { id: e.id || (e.demande && e.demande.type === "maj" ? e.demande.courseId : "") || "", name: e.name, city: e.city, region: e.region, site: e.site, adresse: e.adresse, acces: e.acces, descriptif: e.descriptif, sim: e.sim,
      holes: e.holes, tees: e.tees.filter((t) => t.name), ...(e.photo ? (e.photo.startsWith("data:image/jpeg") ? { photo: e.photo, photoSource: e.photoSource } : {}) : { photo: null }) };
    const bouton = document.querySelector('#f-terrain [type="submit"]'); if (bouton) bouton.disabled = true;
    // Carte d’un club du répertoire corrigée à la main : elle reste dans le répertoire, prête à « Mettre dans l’app »
    if (e.repertoireCarte) {
      try { await pontApp("fanion", { action: "repertoire_carte", id: e.repertoireCarte.id, index: e.repertoireCarte.index, parcours: { nom: e.repertoireCarte.nom, holes: e.holes, tees: terrain.tees } });
        toast("Carte enregistrée : regardez la fiche, puis publiez."); TT.id = e.repertoireCarte.id; TERR.edit = null; REP.charge = false; return chargerRepertoire(); }
      catch (err) { if (bouton) bouton.disabled = false; return toast(err.message, true); }
    }
    try {
      const r = await pontApp("fanion", { action: "terrain_enregistrer", terrain, demande: e.demande ? e.demande.id : null, sansFiche: e.sansFiche });
      // Un club du répertoire passe « dans la banque »
      if (e.repertoire) await pontApp("fanion", { action: "repertoire_statut", id: e.repertoire, statut: "en_banque", courseId: (r.terrain || {}).id || "" }).catch(() => toast("Terrain enregistré, mais le répertoire n’a pas pu être mis à jour.", true));
      toast(e.demande ? "Terrain publié dans l’app." : "Terrain enregistré."); TERR.edit = null; TERR.charge = false; if (e.repertoire) REP.charge = false; await chargerTerrains();
    } catch (err) { if (bouton) bouton.disabled = false; toast(err.message, true); }
  }
  function vuePlumeau(d) {
    const p = d.plumeau || { comptes: [] }, cp = p.comptes || [];
    const q = d.commis.questions.filter((x) => x.app === "plumeau");
    const r = d.retour || { idees: [] };
    const idees = r.idees.filter((i) => lieuIdee(i) === "plumeau");
    const somme = (k) => cp.reduce((s, c) => s + (Number(c[k]) || 0), 0);
    const pilote = cp.filter((c) => Number(c.liens) + Number(c.archives) >= 20 && (Number(c.archives) > 0 || Number(c.sugg_gardees) > 0)).length;
    const j30 = (d.couts || []).filter((c) => c.app === "plumeau" && Date.now() - t(c.cree) < 30 * JOUR).reduce((s, c) => s + Number(c.cout_usd || 0), 0);
    const actifs = cp.filter((c) => c.derniere && Date.now() - t(c.derniere) < 30 * JOUR).length;
    return (p.erreur ? `<section class="section"><div class="bandeau">Les comptes du Plumeau n'ont pas pu être lus : ${esc(p.erreur)}</div></section>` : "") +
      `<section class="section">${chiffres([[cp.length, cp.length > 1 ? "comptes" : "compte"], [cp.filter((c) => Date.now() - t(c.cree) < 7 * JOUR).length, "nouveaux depuis 7 jours"], [somme("liens"), "liens gardés"], [somme("archives"), "liens archivés (ménage fait)"], [pilote, "ont importé et fait le ménage"], [usd(j30), "d'IA depuis 30 jours"], [actifs ? usd(j30 / actifs) : "–", "par compte actif, 30 jours"]])}</section>` +
      section("Compte", "Le Plumeau est gratuit : pas de forfait à gérer. Un compte « ont importé et fait le ménage » a gardé 20 liens ou plus et a archivé un lien ou gardé une suggestion de Edda.",
        table([{ t: "Personne" }, { t: "Inscrite" }, { t: "Liens", n: 1 }, { t: "Archivés", n: 1 }, { t: "Collections", n: 1 }, { t: "Suggestions gardées", n: 1 }, { t: "Dernier lien" }, { t: "Geste" }],
          cp.map((c) => [`<span class="nom">${esc(c.prenom || "Sans prénom")}</span><small>${esc(c.courriel || "")}${c.bloque ? " · IA coupée" : ""}</small>`, esc(jour(c.cree)), c.liens, c.archives, c.collections, c.sugg_gardees, c.derniere ? esc(ilYA(c.derniere)) : "aucun",
            `<div class="gestes"><button class="lien" data-plumeau-compte="${esc(c.user_id)}" data-bloque="${c.bloque ? "0" : "1"}">${c.bloque ? "Rétablir" : "Couper"}</button></div>`]),
          "Aucun compte pour l'instant. Les inscriptions sur leplumeau.ai s'afficheront ici.")) +
      section("Idée et commentaire", "Répondez dans l'onglet Idée (filtre Le Plumeau) : la personne voit votre réponse dans l'app, et Edda l'avertit.",
        liste(idees.filter((i) => i.statut === "recue").slice(0, 20).map(ficheIdee), idees.length ? "Tout est lu. Les idées traitées sont dans l'onglet Idée." : "Aucune idée reçue pour l'instant.")) +
      section("Question posée à Edda", "Ce que les gens demandent à Edda dans l'app. Une question qui revient souvent montre un endroit où l'app accroche.",
        liste(q.map(ficheQuestion), "Aucune question notée pour l'instant. Elles s'inscrivent ici à mesure que les gens en posent."));
  }
  // ---------- Le Tiroir : foyers, fiches, rappels (5 fiches gratuites, puis 29 $ par année)
  function forfaitTiroir(f) {
    const paye = t(f.paye_jusqua);
    if (paye > Date.now()) return { cle: "paye", mot: "Payé", detail: `jusqu'au ${jour(paye)}` };
    if (paye) return { cle: "fini", mot: "Terminé", detail: `le ${jour(paye)}` };
    return { cle: "gratuit", mot: "Gratuit", detail: `${Math.min(f.fiches, 5)} / 5 fiches` };
  }
  const bandeauErreur = (x, nom) => (x && x.erreur ? `<section class="section"><div class="bandeau">Les données de ${nom} n'ont pas pu être lues : ${esc(x.erreur)}</div></section>` : "");
  function vueTiroir(d) {
    const x = d.tiroir || { foyers: [], paiements: [] }, fo = (x.foyers || []).map((f) => ({ f, e: forfaitTiroir(f) }));
    const somme = (k) => fo.reduce((s, { f }) => s + (Number(f[k]) || 0), 0);
    const j30 = (d.couts || []).filter((c) => c.app === "tiroir" && Date.now() - t(c.cree) < 30 * JOUR).reduce((s, c) => s + Number(c.cout_usd || 0), 0);
    const contact = (f) => [f.prenom, tel(f.telephone), f.courriel].filter(Boolean).join(", ");
    return bandeauErreur(x, "Le Tiroir") +
      `<section class="section">${chiffres([[fo.length, fo.length > 1 ? "foyers inscrits" : "foyer inscrit"], [fo.filter((y) => y.e.cle === "paye").length, "avec forfait"], [fo.filter((y) => y.e.cle === "gratuit" && y.f.fiches >= 5).length, "au plafond gratuit"], [somme("fiches"), "fiches"], [somme("documents"), "documents"], [somme("rappels"), "rappels à venir"], [fo.filter((y) => y.f.pilote).length, "foyers pilotes réussis"], [usd(j30), "d'IA depuis 30 jours"]])}</section>` +
      section("Foyer et forfait", "5 fiches gratuites, puis 29 $ par année par foyer. Un foyer pilote réussi a créé des fiches et noté un entretien dans ses 30 premiers jours.",
        table([{ t: "Foyer" }, { t: "Inscrit" }, { t: "Forfait" }, { t: "Membres", n: 1 }, { t: "Fiches", n: 1 }, { t: "Documents", n: 1 }, { t: "Rappels", n: 1 }, { t: "Dernière activité" }, { t: "Geste" }],
          fo.map(({ f, e }) => [`<span class="nom">${esc(f.nom || "Sans nom")}</span><small>${esc(contact(f))}</small>`, esc(jour(f.cree)), `${tamponForfait(e)}<small>${esc(e.detail)}</small>`, f.membres, f.fiches, f.documents,
            `${f.rappels}${f.rappels_retard ? `<small>${f.rappels_retard} en retard</small>` : ""}`, f.derniere ? esc(ilYA(f.derniere)) : "aucune",
            `<div class="gestes"><button class="lien" data-tiroir="${esc(f.id)}" data-geste="activer">${e.cle === "paye" ? "Prolonger" : "Activer"}</button>${e.cle === "paye" ? `<button class="lien" data-tiroir="${esc(f.id)}" data-geste="retirer">Retirer</button>` : ""}</div>`]),
          "Aucun foyer inscrit pour l'instant. Les inscriptions sur letiroir.ai s'afficheront ici.")) +
      ((x.paiements || []).length ? section("Paiement à relier", "Activez le foyer qui correspond au paiement : le paiement sera marqué comme relié.",
        table([{ t: "Client" }, { t: "Reçu" }, { t: "Montant", n: 1 }, { t: "Relier à" }], x.paiements.map((p) => [`<span class="nom">${esc(p.nom || p.courriel || "Inconnu")}</span><small>${esc(p.courriel || "")}</small>`, esc(moment(p.cree)), esc(argent(p.montant, p.devise)),
          `<div class="gestes">${fo.map(({ f }) => `<button class="lien" data-tiroir="${esc(f.id)}" data-geste="activer" data-paiement="${esc(p.id)}">${esc(f.nom || "Foyer")}</button>`).join("")}</div>`]), "")) : "");
  }
  // ---------- Le Gousset : comptes Gmail, offres, abonnements, demandes d'accès
  const ETATS_DEMANDE = { pending: ["En attente", "attente"], approved: ["Approuvée", ""], declined: ["Refusée", "refus"] };
  function ficheDemandesGousset(ds) {
    return table([{ t: "Personne" }, { t: "Demandé" }, { t: "État" }, { t: "Geste" }], ds.map((a) => {
      const [mot, cl] = ETATS_DEMANDE[a.statut] || [a.statut, "neutre"];
      return [`<span class="nom">${esc(a.prenom || a.courriel)}</span><small>${esc([a.courriel, a.parrain ? `invitée par ${a.parrain}` : ""].filter(Boolean).join(", "))}</small>`, esc(jour(a.cree)), `<span class="tampon ${cl}">${esc(mot)}</span>`,
        `<div class="gestes">${a.statut !== "approved" ? `<button class="lien" data-gousset="${esc(a.id)}" data-statut="approved">Approuver</button>` : ""}${a.statut !== "declined" ? `<button class="lien" data-gousset="${esc(a.id)}" data-statut="declined">Refuser</button>` : ""}${a.statut !== "pending" ? `<button class="lien" data-gousset="${esc(a.id)}" data-statut="pending">Remettre</button>` : ""}</div>`];
    }), "Aucune demande d'accès pour l'instant.");
  }
  function vueGousset(d) {
    const x = d.gousset || { comptes: [], demandes: [] }, cp = x.comptes || [];
    const somme = (k) => cp.reduce((s, c) => s + (Number(c[k]) || 0), 0);
    const actifs = cp.filter((c) => c.sync && Date.now() - t(c.sync) < 7 * JOUR).length;
    return bandeauErreur(x, "Le Gousset") +
      `<section class="section">${chiffres([[cp.length, cp.length > 1 ? "comptes" : "compte"], [cp.filter((c) => c.gmail).length, "Gmail connecté"], [actifs, "synchronisés depuis 7 jours"], [somme("aubaines"), "offres en cours"], [somme("codes"), "codes promo"], [somme("abonnements"), "abonnements suivis"], [argent(Math.round(somme("economies") * 100), "cad"), "d'économies notées"], [(x.demandes || []).filter((a) => a.statut === "pending").length, "demandes d'accès en attente"]])}</section>` +
      section("Compte", "Le Gousset lit l'onglet Promotions de Gmail. Une synchronisation récente montre que Raphaëlle travaille pour ce compte.",
        table([{ t: "Personne" }, { t: "Inscrite" }, { t: "Gmail" }, { t: "Dernière synchro" }, { t: "Offres", n: 1 }, { t: "Codes", n: 1 }, { t: "Abonnements", n: 1 }, { t: "Achats", n: 1 }, { t: "Économies", n: 1 }, { t: "Parrainages", n: 1 }],
          cp.map((c) => [`<span class="nom">${esc(c.prenom || "Sans prénom")}</span><small>${esc([c.courriel, c.ville].filter(Boolean).join(", "))}</small>`, esc(jour(c.cree)), c.gmail ? `<span class="tampon">Connecté</span>` : `<span class="tampon refus">Non</span>`,
            `${c.sync ? esc(ilYA(c.sync)) : "jamais"}${c.sync_etat ? `<small>${esc(c.sync_etat)}</small>` : ""}`, c.aubaines, c.codes, c.abonnements, c.achats, esc(argent(Math.round(Number(c.economies || 0) * 100), "cad")), c.parrainages]),
          "Aucun compte pour l'instant. Les inscriptions sur legousset.ai s'afficheront ici.")) +
      section("Demande d'accès", "Les personnes qui demandent à essayer Le Gousset, souvent par le lien d'invitation d'un membre.", ficheDemandesGousset(x.demandes || []));
  }
  // ---------- comptes HoldingAI, Le Seuil et La Voûte
  // Une app dans L’Établi – Compte (« le-commis ») → son nom court dans la console (« commis »)
  const CLES_APPS = { lechange: "echange", lescale: "escale", "le-tapis": "donne", "le-coup-de-main": "coupdemain", laccord: "accord", "reception-ia": "reception" };
  const cleApp = (slug) => CLES_APPS[slug] || String(slug || "").replace(/^(le|la)-/, "");
  const personne = (d, uid) => ((d.compte || {}).comptes || []).find((c) => c.id === uid);
  const cellPersonne = (d, uid) => { const p = personne(d, uid);
    return p ? `<span class="nom">${esc(p.nom || "Sans nom")}</span><small>${esc(tel(p.cellulaire))}</small>` : `<span class="nom">Compte inconnu</span><small>${esc(String(uid).slice(0, 8))}</small>`; };
  const pucesApps = (apps) => apps.length ? `<span class="puces">${apps.map((a) => `<span class="puce-app" title="Dernière visite ${esc(ilYA(a.derniere))}">${mini(cleApp(a.app))}${esc(nomApp[cleApp(a.app)] || a.app)}</span>`).join("")}</span>` : "aucune";
  // Animations à approuver (L’Établi – Compte, table animations) : ajoutées cachées dans l'app, elles y paraissent
  // dès qu'elles sont approuvées ici (l'app lit animations_statut, sans republier). L'aperçu joue dans un cadre.
  const STATUTS_ANIM = { a_approuver: ["À approuver", " attente"], approuvee: ["Approuvée", ""], refusee: ["Refusée", " refus"] };
  function ficheAnimation(a, apercu) {
    const [mot, cls] = STATUTS_ANIM[a.statut] || STATUTS_ANIM.a_approuver;
    return `<article class="fiche">
      <div class="tete"><span class="tampon${cls}">${esc(mot)}</span>${puce(cleApp(a.app))}<b>${esc(a.titre)}</b>${a.section ? `<span>${esc(a.section)}</span>` : ""}<span>${esc(a.statut === "a_approuver" ? "ajoutée " + moment(a.cree_le) : "décidée " + moment(a.decide_le))}</span></div>
      ${APERCU_INTEGRE && apercu && a.apercu_url ? `<div class="anim-apercu"><iframe src="${esc(urlApercu(a.apercu_url))}" title="Aperçu : ${esc(a.titre)}" loading="lazy" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe></div>` : ""}
      ${a.note && a.statut !== "a_approuver" ? `<p class="note"><b>Note :</b> ${esc(a.note)}</p>` : ""}
      ${a.statut === "a_approuver" ? `<label class="anim-note">Note (facultative)<textarea id="anim-note-${esc(a.id)}" rows="2" maxlength="2000" placeholder="ex. Plus lent au début, le texte est trop petit">${esc(a.note || "")}</textarea></label>` : ""}
      <div class="gestes">
        ${a.statut === "a_approuver" ? `<button class="btn" data-animation="${esc(a.id)}" data-statut="approuvee">Approuver</button><button class="btn pale" data-animation="${esc(a.id)}" data-statut="refusee">Refuser</button>`
          : `<button class="btn pale" data-animation="${esc(a.id)}" data-statut="a_approuver">Remettre</button>`}
        ${a.apercu_url ? `<a class="lien" href="${esc(urlApercu(a.apercu_url))}" target="_blank" rel="noopener">Ouvrir l'aperçu</a>` : ""}
      </div></article>`;
  }
  // Avis de vive voix des testeurs (L’Établi – Compte, avis_testeurs; menu de Philippe dans les apps).
  // Claude analyse chaque nouvel avis à l'ouverture (console-idee-avis, action « testeur »; gardé avec app = "testeur").
  const GENRES = { bogue: ["🐞", "Bogue"], irritant: ["😣", "Irritant"], idee: ["💡", "Idée"], question: ["❓", "Question"], compliment: ["❤️", "Compliment"] };
  const URGENCES = { haute: ["Urgent", " refus"], moyenne: ["À faire bientôt", " attente"], basse: ["Peut attendre", " neutre"] };
  const cleAvisTesteur = (a) => `testeur|${a.id}`;
  async function analyserAvisTesteurs(liste, forcer) {
    etat.avisEnCours = etat.avisEnCours || {};
    for (const a of liste) {
      const k = cleAvisTesteur(a);
      if (etat.avisEnCours[k] || (!forcer && (etat.avisIdees || {})[k])) continue;
      etat.avisEnCours[k] = true; if (["beta", "applications"].includes(etat.vue) || surAnimations()) rendre();
      try {
        const r = await appelAvis({ action: "testeur", rafraichir: !!forcer, avis: { id: a.id, app: a.app, mode: a.mode, texte: a.texte, page: a.page, appareil: a.appareil } });
        etat.avisIdees = { ...(etat.avisIdees || {}), [k]: { ...r.avis, cree: r.cree } };
      } catch (e) { toast(e.message, true); etat.avisTesteurEchec = true; }
      delete etat.avisEnCours[k]; if (["beta", "applications"].includes(etat.vue) || surAnimations()) rendre();
      if (etat.avisTesteurEchec) break;
    }
  }
  function ficheAvisTesteur(a) {
    const k = cleAvisTesteur(a), x = (etat.avisIdees || {})[k], p = a.personne || {};
    const [ic, genre] = x ? GENRES[x.genre] || GENRES.idee : ["🎙️", "Avis"];
    const [motU, clsU] = x ? URGENCES[x.urgence] || URGENCES.moyenne : ["", ""];
    const etatT = a.statut === "fait" ? `<span class="tampon">Fait</span>` : a.statut === "ecarte" ? `<span class="tampon neutre">Écarté</span>` : x ? `<span class="tampon${clsU}">${esc(motU)}</span>` : `<span class="tampon attente">Nouveau</span>`;
    const analyse = (etat.avisEnCours || {})[k] ? `<div class="avis-claude attend"><p class="note">Claude lit l'avis…</p></div>`
      : x ? `<div class="avis-claude"><div class="tete"><b>Ce que Claude recommande</b>${x.effort ? `<span>${esc(EFFORTS[x.effort])}</span>` : ""}</div>
          ${x.resume ? `<p class="resume">${esc(x.resume)}</p>` : ""}<p><b>Action :</b> ${esc(x.action)}</p>
          ${(x.autres_points || []).length ? `<p class="note"><b>Aussi :</b> ${x.autres_points.map(esc).join(" · ")}</p>` : ""}</div>` : "";
    return `<article class="fiche">
      <div class="tete">${etatT}${puce(lieuTesteur(a))}${lieuTesteur(a) !== cleApp(a.app) ? `<span>reçu dans ${esc(nomApp[cleApp(a.app)] || a.app)}</span>` : ""}<b>${ic} ${esc(genre)}</b><span>${esc(moment(a.cree_le))}</span><span>${esc(p.nom || a.etiquette || "Testeur")}${a.etiquette && p.nom ? ` (${esc(a.etiquette)})` : ""}</span>${a.mode ? `<span>mode ${esc(MODES_BETA[a.mode] || a.mode)}</span>` : ""}${a.appareil ? `<span>${esc(a.appareil)}</span>` : ""}${a.page && a.page !== "/" ? `<span>écran ${esc(a.page)}</span>` : ""}</div>
      <blockquote>${esc(a.texte)}</blockquote>
      ${analyse}
      <div class="gestes">
        ${a.statut === "nouveau" ? `<button class="btn" data-avis-testeur-statut="${esc(a.id)}" data-statut="fait">Fait</button><button class="btn pale" data-avis-testeur-statut="${esc(a.id)}" data-statut="ecarte">Écarter</button>`
          : `<button class="btn pale" data-avis-testeur-statut="${esc(a.id)}" data-statut="nouveau">Remettre</button>`}
        ${(etat.avisEnCours || {})[k] ? "" : `<button class="btn pale claude" data-avis-testeur-claude="${esc(a.id)}">${x ? "Redemander" : "Demander"}</button>`}
        ${btnDep("a:" + k)}${p.cellulaire ? `<a class="lien" href="sms:${esc(p.cellulaire)}">Écrire à ${esc(p.nom || "la personne")}</a>` : ""}
      </div>${panDep("a:" + k)}</article>`;
  }
  // « Commentaires » : deux pastilles, « Via la voix » (menu de Philippe) et « Via la plateforme » (l’ampoule du bêta) (Francois, 16 décembre 2026)
  // Commentaires du bêta : de vive voix (menu de Philippe) et par l’ampoule, dans une seule liste; les chiffres comptent tout
  // (Francois, 16 décembre 2026 : « on se fout si c’est via la voix ou la plateforme »)
  function sectionAvisTesteurs(c, idees) {
    const sous = "Ce que les testeurs disent des apps en bêta, de vive voix ou par l’ampoule. Claude résume chaque nouveau commentaire de vive voix et recommande une action.";
    const av = c.avis_testeurs || [];
    const alerte = c.avis_testeurs ? "" : `<div class="bandeau">Les commentaires de vive voix n'ont pas pu être lus${c.avis_testeurs_erreur ? ` : ${esc(c.avis_testeurs_erreur)}` : ""}.</div>`;
    if (!etat.avisIdees) setTimeout(chargerAvisIdees, 0);
    else if (!etat.avisTesteurEchec) {
      const aLire = av.filter((a) => a.statut === "nouveau" && !etat.avisIdees[cleAvisTesteur(a)] && !(etat.avisEnCours || {})[cleAvisTesteur(a)]);
      if (aLire.length && !etat.avisTesteurLecture) { etat.avisTesteurLecture = true; setTimeout(() => analyserAvisTesteurs(aLire).finally(() => { etat.avisTesteurLecture = false; }), 0); }
    }
    const urg = (a) => ((etat.avisIdees || {})[cleAvisTesteur(a)] || {}).urgence;
    const rang = (x) => x.v ? ({ haute: 0, moyenne: 1, basse: 2 }[urg(x.x)] ?? 1) : 1;
    const quand = (x) => t(x.cree_le || x.cree || x.created_at || 0);
    const tous = [...av.map((a) => ({ x: a, v: true, neuf: a.statut === "nouveau", f: ficheAvisTesteur })), ...(idees || []).map((i) => ({ x: i, v: false, neuf: i.statut === "recue", f: ficheIdee }))];
    const nouveaux = tous.filter((x) => x.neuf).sort((a, b) => rang(a) - rang(b) || quand(b.x) - quand(a.x)), traites = tous.filter((x) => !x.neuf).sort((a, b) => quand(b.x) - quand(a.x));
    return `<section class="section">${chiffres([[nouveaux.length, "à traiter"], [nouveaux.filter((x) => x.v && urg(x.x) === "haute").length, "urgents"], [traites.length, traites.length > 1 ? "traités" : "traité"]])}</section>` +
      section("Commentaires", sous, alerte + liste(nouveaux.map((x) => x.f(x.x)), "Aucun commentaire à traiter. Les commentaires des testeurs arriveront ici.") +
        (traites.length ? `<details class="plus"><summary>Commentaire traité (${traites.length})</summary>${liste(traites.map((x) => x.f(x.x)), "")}</details>` : ""));
  }
  // Testeurs bêta (L’Établi – Compte, table testeurs) : un code par personne, entré une fois dans une app,
  // puis un « Mode bêta » choisi par app (gratuit, payant, organisateur ou pro) pour tester l'app comme chaque type de client
  const MODES_BETA = { gratuit: "Gratuit", payant: "Payant", organisateur: "Organisateur", pro: "Pro" };
  // Un testeur et une personne du CRM : reliés seulement par le même cellulaire ou le même courriel, jamais par le nom.
  const memePersonne = (x, p) => { const q = x.personne || {}, cell = cellCrm(q.cellulaire), mail = mailCrm(q.courriel);
    return !!((cell && cell === p.cellulaire) || (mail && mail === p.courriel)); };
  const memeCode = (a, b) => !!a && !!b && String(a).toUpperCase() === String(b).toUpperCase();
  const codesTesteur = (d, p) => ((d.compte || {}).testeurs || []).filter((x) => memePersonne(x, p) || (p.contact && memeCode(p.contact.code_testeur, x.code)));
  // Profil du testeur bêta : il vit sur sa fiche CRM (Francois, 16 décembre 2026 : « selon moi il faut déplacer ça dans le CRM »).
  // La fiche est trouvée par son « Code testeur », sinon par le même cellulaire ou le même courriel que la personne qui a utilisé le code.
  // Les anciennes valeurs gardées avec le code (table testeurs du compte commun) ne servent plus que de repli.
  const CHAMPS_PROFIL = ["profil", "aisance", "cohorte", "campagne"];
  let gensCache = null;
  const gensCrm = () => { if (!etat.d) return []; if (!gensCache || gensCache.d !== etat.d || gensCache.crm !== etat.crm) gensCache = { d: etat.d, crm: etat.crm, gens: personnesCrm(etat.d) }; return gensCache.gens; };
  function ficheDuCode(code, gens = gensCrm()) {
    const parCode = gens.find((g) => g.contact && memeCode(g.contact.code_testeur, code)); if (parCode) return parCode;
    const x = (((etat.d || {}).compte || {}).testeurs || []).find((t) => memeCode(t.code, code));
    const l = x && x.personne ? gens.filter((g) => memePersonne(x, g)) : [];
    return l.find((g) => g.contact) || l[0] || null;
  }
  const profilDuCode = (code, ancien = {}, gens) => { const c = ((ficheDuCode(code, gens) || {}).contact) || {};
    return Object.fromEntries(CHAMPS_PROFIL.map((k) => [k, c[k] || ancien[k] || null])); };
  // « Inviter » (Francois, 13 décembre 2026) : le texto et le courriel partent de VOTRE téléphone ou de votre courriel, déjà écrits.
  // Le lien personnel porte le code (?ami=CODE, lu par l’enveloppe bêta des apps), et le rôle quand le code a un profil. Rien n’est gardé.
  const ROLE_PROFIL = { "organisateur-gang": "organisateur", "pro-club": "organisateur", "joueur-invite": "participant", "joueur-ligue": "participant" };
  const lienInvitation = (x) => { const k = cleApp(x.app || ""), b = k && BETAS[k]; if (!b) return "";
    const u = new URL(b); u.searchParams.set("ami", x.code); const pr = profilDuCode(x.code, x).profil; if (ROLE_PROFIL[pr]) u.searchParams.set("role", ROLE_PROFIL[pr]); return u.toString(); };
  const btnInviter = (x) => etat.role === "lecture" || !x.actif && x.actif !== undefined || !lienInvitation(x) ? "" : ` <button class="lien" type="button" data-inviter="${esc(x.code)}" data-app="${esc(x.app)}" data-profil="${esc(x.profil || "")}">Inviter</button>`;
  function ouvrirInvitation(x) {
    const k = cleApp(x.app), nom = nomApp[k] || k, lien = lienInvitation(x);
    const texteDe = (prenom) => `Salut${prenom ? " " + prenom : ""}! Tu testes ${nom} avec moi samedi. Ton lien (ton code est dedans) : ${lien} Deux minutes, rien ne part pour vrai.`;
    const dlg = document.createElement("dialog"); dlg.className = "dlg-inviter";
    dlg.innerHTML = `<form method="dialog" class="dlg-inviter-f">
      <b class="dlg-inviter-titre">Inviter avec le code ${esc(x.code)}</b>
      <p class="note">Le message part de votre téléphone ou de votre courriel. Vérifiez-le, puis appuyez sur Envoyer dans l’app qui s’ouvre. Rien n’est gardé ici.</p>
      <label>Prénom du testeur<input name="prenom" maxlength="40" autocomplete="off"></label>
      <label>Message<textarea name="texte" rows="5" maxlength="600">${esc(texteDe(""))}</textarea></label>
      <p class="note">Lien personnel : ${esc(lien)}</p>
      <div class="gestes"><a class="btn" data-par="texto" href="#">Texto</a><a class="btn pale" data-par="courriel" href="#">Courriel</a><button class="btn pale" type="button" data-par="copier">Copier</button><button class="lien" value="fermer">Fermer</button></div></form>`;
    document.body.appendChild(dlg);
    const f = dlg.querySelector("form"), ta = f.texte; let touche = false;
    const maj = () => { const t = ta.value.trim();
      f.querySelector('[data-par="texto"]').href = `sms:?&body=${encodeURIComponent(t)}`;
      f.querySelector('[data-par="courriel"]').href = `mailto:?subject=${encodeURIComponent(`Ton accès au bêta de ${nom}`)}&body=${encodeURIComponent(t)}`; };
    f.prenom.addEventListener("input", () => { if (!touche) ta.value = texteDe(f.prenom.value.trim()); maj(); });
    ta.addEventListener("input", () => { touche = true; maj(); });
    f.querySelector('[data-par="copier"]').addEventListener("click", async () => { try { await navigator.clipboard.writeText(ta.value.trim()); toast("Message copié."); } catch { toast("La copie n’a pas fonctionné : sélectionnez le texte.", true); } });
    dlg.addEventListener("close", () => dlg.remove());
    maj(); dlg.showModal(); f.prenom.focus();
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-inviter]"); if (!b) return; e.preventDefault(); ouvrirInvitation({ code: b.dataset.inviter, app: b.dataset.app, profil: b.dataset.profil }); });
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-tst-tri]"); if (!b) return;
    const c = b.dataset.tstTri, T = etat.tstTri = etat.tstTri || { col: "", sens: 1 };
    if (c === "effacer") etat.tstF = {}; else if (T.col === c) T.sens = -T.sens; else { T.col = c; T.sens = c === "utilise" ? -1 : 1; }
    rendre(); });
  $("#page").addEventListener("input", (e) => { const f = e.target.closest("[data-tst-f]"); if (!f) return;
    (etat.tstF = etat.tstF || {})[f.dataset.tstF] = f.value; const fin = f.selectionEnd; rendre();
    if (f.id === "tst-cherche") { const n = document.getElementById("tst-cherche"); if (n) { n.focus(); try { n.setSelectionRange(fin, fin); } catch {} } } });
  function sectionTesteurs(c, gens = []) {
    const ts = c.testeurs;
    const sous = "Donnez un code à chaque testeur. Il crée son compte normalement (« Continuer »), entre le code une fois dans l'app, puis choisit dans son profil un « Mode bêta » : gratuit, payant, organisateur ou pro. Il peut en changer en tout temps. Un code retiré redonne l'app normale à la personne.";
    if (!ts) return section("Testeur bêta", sous, `<div class="bandeau">Les codes n'ont pas pu être lus${c.testeurs_erreur ? ` : ${esc(c.testeurs_erreur)}` : ""}.</div>`);
    const n = Math.max(1, Math.min(100, Number(etat.nbCodes) || 10));
    const pris = ts.filter((x) => x.uid).length;
    // Trier (clic sur un titre de colonne) et filtrer (Francois, 14 décembre 2026)
    const F = etat.tstF = etat.tstF || {}, T = etat.tstTri = etat.tstTri || { col: "", sens: 1 };
    const nomT = (x) => (x.personne ? x.personne.nom || "Sans nom" : x.nom || "").toLowerCase();
    const modesT = (x) => Object.values(x.modes || {}).map((m) => MODES_BETA[m] || m);
    const cles = { code: (x) => x.code, app: (x) => x.app ? nomApp[cleApp(x.app)] || x.app : "~", testeur: nomT, utilise: (x) => x.utilise_le || "", mode: (x) => modesT(x).join(", ") || "~", etat: (x) => x.actif ? "0" : "1" };
    const cherche = String(F.cherche || "").toLowerCase().trim();
    const vus = ts.filter((x) => (!F.app || (F.app === "toutes" ? !x.app : cleApp(x.app || "") === F.app)) && (!F.usage || (F.usage === "oui") === !!x.uid)
      && (!F.etat || (F.etat === "actif") === !!x.actif) && (!F.mode || modesT(x).includes(F.mode))
      && (!cherche || [x.code, nomT(x), x.nom, x.personne && x.personne.courriel].filter(Boolean).join(" ").toLowerCase().includes(cherche)));
    if (T.col && cles[T.col]) vus.sort((a, b) => T.sens * String(cles[T.col](a)).localeCompare(String(cles[T.col](b)), "fr", { numeric: true }));
    const appsT = [...new Set(ts.filter((x) => x.app).map((x) => cleApp(x.app)))].sort((a, b) => (nomApp[a] || a).localeCompare(nomApp[b] || b, "fr"));
    const modesTous = [...new Set(ts.flatMap(modesT))].sort((a, b) => a.localeCompare(b, "fr"));
    const opt = (v, mot, cur) => `<option value="${esc(v)}"${cur === v ? " selected" : ""}>${esc(mot)}</option>`;
    const tri = (col, mot) => ({ t: mot, html: `<button class="lien tri-col" type="button" data-tst-tri="${col}" aria-label="Trier par ${esc(mot)}">${esc(mot)}${T.col === col ? (T.sens > 0 ? " ▲" : " ▼") : ""}</button>` });
    const filtres = `<div class="filtres terr-outils"><input type="search" data-tst-f="cherche" id="tst-cherche" placeholder="Chercher un code, un nom ou un courriel" value="${esc(F.cherche || "")}" aria-label="Chercher un testeur">
      <select data-tst-f="app" aria-label="App">${opt("", "Toutes les apps", F.app || "")}${appsT.map((k) => opt(k, nomApp[k] || k, F.app)).join("")}${ts.some((x) => !x.app) ? opt("toutes", "Sans app précise", F.app) : ""}</select>
      <select data-tst-f="usage" aria-label="Utilisé">${opt("", "Utilisés ou non", F.usage || "")}${opt("oui", "Utilisés", F.usage)}${opt("non", "Pas encore utilisés", F.usage)}</select>
      ${modesTous.length ? `<select data-tst-f="mode" aria-label="Mode">${opt("", "Tous les modes", F.mode || "")}${modesTous.map((m) => opt(m, m, F.mode)).join("")}</select>` : ""}
      <select data-tst-f="etat" aria-label="État">${opt("", "Actifs et retirés", F.etat || "")}${opt("actif", "Actifs", F.etat)}${opt("retire", "Retirés", F.etat)}</select>
      ${vus.length !== ts.length ? `<small>${vus.length} sur ${ts.length}</small> <button class="lien" type="button" data-tst-tri="effacer">Afficher</button>` : ""}</div>`;
    return section("Testeur bêta", sous,
      chiffres([[ts.length, ts.length > 1 ? "codes" : "code"], [pris, pris > 1 ? "utilisés" : "utilisé"], [ts.filter((x) => !x.uid && x.actif).length, "libres"], [ts.filter((x) => !x.actif).length, ts.filter((x) => !x.actif).length > 1 ? "retirés" : "retiré"]]) +
      `<form class="invite" id="f-testeurs"><label>Combien de codes<input id="in-nb-codes" type="number" min="1" max="100" value="${n}" required></label>
        <label>Début du code<input id="in-prefixe" maxlength="12" value="${esc(etat.prefixeCodes || "BETA")}" pattern="[A-Za-z0-9]{2,12}" autocomplete="off"></label>
        <label>Pour quelle app<select id="in-app-codes"><option value="">Toutes (sans app précise)</option>${(c.apps || []).filter((a) => nomApp[cleApp(a.slug)]).sort((a, b) => nomApp[cleApp(a.slug)].localeCompare(nomApp[cleApp(b.slug)], "fr")).map((a) => `<option value="${esc(a.slug)}"${etat.appCodes === a.slug ? " selected" : ""}>${esc(nomApp[cleApp(a.slug)])}</option>`).join("")}</select></label>
        <button class="btn" type="submit" id="b-creer-codes">Créer</button></form>
      <p class="note">L’app sert d’étiquette et de lien : « Copier » donne le code avec l’adresse de l’app. Le code ouvre quand même toutes les apps.</p>` +
      filtres + table([tri("code", "Code"), tri("app", "App"), tri("testeur", "Testeur"), tri("utilise", "Utilisé"), tri("mode", "Mode par app"), tri("etat", "État")],
        vus.map((x) => {
          const p = x.personne, modes = Object.entries(x.modes || {});
          return [`<span class="nom code-testeur">${esc(x.code)}</span> <button class="lien" data-copier-code="${esc(x.code)}" data-copier-app="${esc(x.app || "")}">Copier</button>${btnInviter(x)}`,
            x.app ? puce(cleApp(x.app)) : `<small>Toutes</small>`,
            `<div><span class="nom">${esc(p ? (p.nom || "Sans nom") : (x.nom || ""))}</span><small>${esc(p ? [x.nom, p.courriel, tel(p.cellulaire)].filter(Boolean).join(" · ") : "pas encore utilisé")}</small>${gens.filter((g) => memePersonne(x, g)).map((g) => `<small>Fiche CRM : ${ficheBtn(g)}</small>`).join("")}${(() => { const av = (c.avis_testeurs || []).filter((a) => a.code === x.code).length; return av ? `<small><button class="lien" data-vue="problemes">${pl(av, "avis envoyé", "avis envoyés")}</button></small>` : ""; })()}</div>`,
            esc(x.utilise_le ? jour(x.utilise_le) : "–"),
            modes.length ? `<span class="puces">${modes.map(([a, m]) => `<span class="puce-app">${mini(cleApp(a))}${esc(nomApp[cleApp(a)] || a)} : ${esc(MODES_BETA[m] || m)}</span>`).join("")}</span>` : (x.uid ? "aucun choisi" : "–"),
            `<span>${x.actif ? `<span class="tampon">Actif</span>` : `<span class="tampon neutre">Retiré</span>`} <button class="lien" data-testeur-actif="${esc(x.code)}" data-actif="${x.actif ? "0" : "1"}">${x.actif ? "Retirer" : "Réactiver"}</button></span>`];
        }),
        ts.length ? "Aucun code ne correspond aux filtres." : "Aucun code pour l'instant. Créez-en ci-dessus."));
  }
  // Le site et l'app de chaque app de L'Établi, pour les ouvrir depuis sa page de la console
  const SITES = { echange: "https://app.lechange.ai/", gousset: "https://legousset.ai/", pourquoi: "https://lepourquoi.ai/", commis: "https://lecommis.ai/",
    fanion: "https://lefanion.ai/", seuil: "https://leseuil.ai/", plumeau: "https://leplumeau.ai/", vestibule: "https://levestibule.ai/", tiroir: "https://letiroir.ai/",
    voute: "https://lavoute.ai/", donne: "https://ladonne.ai/", nostalgie: "https://lanostalgie.ai/", escale: "https://lescale.ai/", debours: "https://ledebours.ai/", coupdemain: "https://lecoupdemain.ai/", remise: "https://laremise.ai/" }; // L’Accord : ajouter https://laccord.ai/ quand son site sera en ligne
  // Boutons « App » et « Bêta » en tête des pages d’app (noms courts demandés par Francois, 8 décembre 2026)
  // Le bouton « Bêta » paraît tout seul dès que l’adresse bêta de l’app répond (Francois, 10 décembre 2026) : la fonction « console »
  // essaie les adresses de supabase/functions/console/betas.ts à chaque chargement. Rien à ajouter ici.
  let BETAS = {};
  const ouvrirApp = (d, app) => {
    const fiche = (((d.compte || {}).apps) || []).find((a) => cleApp(a.slug) === app);
    const site = SITES[app], appli = fiche && fiche.adresse && fiche.adresse !== site ? fiche.adresse : null;
    const beta = BETAS[app];
    const lien = (url, mot) => `<a class="btn pale" href="${esc(url)}" target="_blank" rel="noopener">${mot}</a>`;
    // Plus de bouton « Ouvrir le site web » (demande de Francois, 7 décembre 2026) : l'app et la bêta seulement
    const app_ = appli || (site && /^https:\/\/app\./.test(site) ? site : null);
    // Un X sur « App » tant que l’app n’est pas « En ligne » : elle ne sera disponible qu’une fois le bêta complété (Francois, 12 décembre 2026).
    // Le X part tout seul quand le statut passe à « En ligne ». Rien ne change aux vraies adresses.
    const dispo = statutsApps(d)[app] === "enligne";
    const ferme = `<span class="btn pale app-indispo" role="img" aria-label="App pas encore disponible : elle le sera quand le bêta sera complété" title="Pas encore disponible : elle le sera quand le bêta sera complété."><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>App</span>`;
    return app_ || beta ? `<div class="ouvrir-app">${beta ? lien(beta, "Bêta").replace('class="btn pale"', `class="btn pale${statutsApps(d)[app] === "beta" ? " lien-beta-actif" : ""}"`) : ""}${app_ ? (dispo ? lien(app_, "App") : ferme) : ""}</div>` : "";
  };
  // ---------- Fonctions de chaque app (demande de Francois, 9 décembre 2026)
  // Une fiche par app : web/console/fonctions/<app>.json, tenue à jour avec la compétence « etabli-fonctions »
  // (vérification : node outils/fonctions.mjs). commun.json : ce que le compte commun donne à toutes les apps.
  const FONCTIONS = {};
  const ETATS_FONCTION = { beta: ["En bêta", " attente"], pret: ["Prête, pas en ligne", " neutre"], prevu: ["Prévue", " neutre"], idee: ["Idée", " neutre"], confirmer: ["À confirmer", " attente"] };
  async function chargerFonctions(k) {
    FONCTIONS[k] = { en: true };
    try {
      const r = await fetch(`fonctions/${k}.json`, { cache: "no-cache" });
      FONCTIONS[k] = r.ok ? { d: await r.json() } : { absente: r.status === 404, erreur: r.status !== 404 };
    } catch (e) { FONCTIONS[k] = { erreur: true }; }
    if (etat.appOnglet === "brief") rendre();
  }
  // Les étapes de l’onglet (Francois, 14 décembre 2026 : « la présentation est magnifique, utilise cela dans la console ») :
  // chaque fonction tombe dans une étape selon son état. Une fiche peut ajouter ses propres étapes (« etapes », puis « etape » sur la fonction),
  // ou changer le titre et la phrase d’une étape par défaut en reprenant son id. Voir la compétence « etabli-fonctions ».
  const ETAPES_FONCTION = [
    { id: "aujourdhui", titre: "Aujourd’hui", court: "en place", sous: "Codé et visible dans l’app.", etats: ["ligne", "beta", "pret", "confirmer"] },
    { id: "avenir", titre: "À venir", court: "décidé", sous: "Décidé, pas encore codé.", etats: ["prevu"] },
    { id: "idees", titre: "Idée à décider", court: "en attente d’un oui", sous: "Proposées, pas encore décidées.", etats: ["idee"] }];
  const ETIQUETTES_FONCTION = { toi: ["toi", " toi"], nouveau: ["nouveau", " nouveau"] };
  // Les étapes d’une fiche, dans l’ordre : Aujourd’hui, les étapes propres à la fiche, À venir, Idées à décider; seulement celles qui ont du contenu
  function etapesFonctions(d) {
    const propres = (d.etapes || []).filter((e) => e && e.id), parId = Object.fromEntries(propres.map((e) => [e.id, e]));
    const base = ETAPES_FONCTION.map((e) => ({ ...e, ...(parId[e.id] || {}), etats: e.etats }));
    const liste = [base[0], ...propres.filter((e) => !ETAPES_FONCTION.some((b) => b.id === e.id)), base[1], base[2]].map((e) => ({ ...e, themes: [] }));
    const ou = (f) => liste.find((e) => e.id === f.etape) || liste.find((e) => (e.etats || []).includes(f.etat)) || liste[0];
    for (const th of d.themes || []) for (const f of th.fonctions || []) {
      const e = ou(f); let t = e.themes.find((x) => x.titre === th.titre);
      if (!t) e.themes.push(t = { titre: th.titre, fonctions: [] });
      t.fonctions.push(f);
    }
    const vus = liste.filter((e) => e.themes.length);
    let i = 0;
    for (const e of vus) for (const th of e.themes) for (const f of th.fonctions) f._no = e.id === "avenir" || e.id === "idees" ? (f.n || ++i) : null;
    return vus;
  }
  const noFonction = (f) => (f._no ? `<span class="fx-no">n° ${esc(String(f._no))}</span> ` : "");
  // L’état le plus courant d’une étape : dit une fois, pas sur chaque fonction
  const etatDominant = (e) => { const n = {}; e.themes.forEach((th) => th.fonctions.forEach((f) => { n[f.etat] = (n[f.etat] || 0) + 1; }));
    return { n, total: Object.values(n).reduce((a, b) => a + b, 0), dominant: Object.keys(n).sort((a, b) => n[b] - n[a])[0] }; };
  // Pour le Word : une étape par titre, puis ses thèmes et ses fonctions; les points à trancher à la fin
  const fonctionsDoc = (d) => etapesFonctions(d).map((e) => { const { dominant } = etatDominant(e); return `<h3>${esc(e.titre)}</h3>${e.themes.map((th) => `${th.titre !== e.titre ? `<p><b>${esc(th.titre)}</b></p>` : ""}<ul>${th.fonctions.map((x) => {
    const m = [ETATS_FONCTION[x.etat] && x.etat !== dominant && x.etat !== "prevu" && x.etat !== "idee" && ETATS_FONCTION[x.etat][0].toLowerCase(), ETIQUETTES_FONCTION[x.etiquette] && ETIQUETTES_FONCTION[x.etiquette][0]].filter(Boolean);
    return `<li><b>${x._no ? `n° ${esc(String(x._no))} · ` : ""}${esc(x.nom)}</b>${m.length ? ` (${esc(m.join(", "))})` : ""} : ${esc(x.quoi)}</li>`; }).join("")}</ul>`).join("")}`; }).join("") +
    ((d.a_trancher || []).length ? `<h3>À trancher</h3><ul>${d.a_trancher.map((a) => `<li><b>${esc(a.titre)}</b> : ${esc(a.quoi)}</li>`).join("")}</ul>` : "");
  // Les thèmes d’une étape en cartes côte à côte. L’état le plus courant de l’étape est dit une fois sous son titre; seuls les autres sont écrits sur la fonction.
  function cartesFonctions(e, commun) {
    const { n, total, dominant } = etatDominant(e);
    const carte = (th) => `<div class="fx-theme">${th.titre !== e.titre ? `<h4>${esc(th.titre)}</h4>` : ""}<ul>${th.fonctions.map((f) => {
      const et = ETATS_FONCTION[f.etat], eq = ETIQUETTES_FONCTION[f.etiquette];
      const tags = (et && f.etat !== dominant && f.etat !== "prevu" && f.etat !== "idee" ? `<span class="fx-et${et[1]}">${esc(et[0].toLowerCase())}</span>` : "") + (eq ? `<span class="fx-et${eq[1]}">${esc(eq[0])}</span>` : "");
      return `<li><b>${noFonction(f)}${esc(f.nom)}</b>${tags}<p>${esc(f.quoi)}</p></li>`; }).join("")}</ul></div>`;
    // La phrase par défaut d’« Aujourd’hui » dit où se trouvent les fonctions quand ce n’est pas la vraie app (une fiche qui écrit sa propre phrase le dit elle-même)
    const ou = dominant === "beta" ? "sur l’adresse bêta" : ETATS_FONCTION[dominant] ? ETATS_FONCTION[dominant][0].toLowerCase() : "";
    const tousDit = !commun && e.id === "aujourdhui" && dominant !== "ligne" && ou && e.sous === ETAPES_FONCTION[0].sous ? ` ${n[dominant] === total ? "Tout" : "Sauf mention, tout"} est ${esc(ou)}.` : "";
    return { sous: esc(e.sous || "") + tousDit, cartes: e.themes.map(carte).join("") };
  }
  // L’onglet Fonctionnalités : bandeau à la couleur de l’app (une tuile par étape), liens vers les sections, cartes par thème, encadré « À trancher »
  function sectionFonctions(k) {
    const x = FONCTIONS[k], c = k === "reception" || k === "accord" ? null : FONCTIONS.commun;
    if (!x) setTimeout(() => chargerFonctions(k), 0);
    if (c === undefined) setTimeout(() => chargerFonctions("commun"), 0);
    if (!x || x.en) return `<p class="charge">Lecture des fonctions…</p>`;
    if (!x.d) return section("Fonctions", "", `<p class="vide alerte">${x.absente ? "La liste des fonctions de cette app n’est pas encore faite." : "La liste des fonctions n’a pas pu être lue. Rechargez la page pour réessayer."}</p>`);
    const d = x.d, E = etapesFonctions(d), trancher = (d.a_trancher || []).filter((a) => a && a.titre);
    const nbF = (e) => e.themes.reduce((s, th) => s + th.fonctions.length, 0);
    const blocs = [...E.map((e) => ({ id: e.id, titre: e.titre, court: e.court || "", nb: nbF(e), ...((c) => ({ sous: c.sous, html: `<div class="fx-grille">${c.cartes}</div>` }))(cartesFonctions(e)) })),
      ...(trancher.length ? [{ id: "trancher", titre: "À trancher", court: trancher.length > 1 ? "points à décider" : "point à décider", nb: trancher.length, sous: "Les questions ouvertes.",
        html: trancher.map((a) => `<div class="fx-alerte"><h4>${esc(a.titre)}</h4><p>${esc(a.quoi)}</p></div>`).join("") }] : [])];
    const cd = c && c.d, commun = cd ? { id: "commun", titre: "Dans toutes les apps", sous: "Ce que le compte commun donne à chaque app de L’Établi.",
      html: `<div class="fx-grille">${(cd.themes || []).map((th) => cartesFonctions({ titre: "", themes: [th] }, true).cartes).join("")}</div>` } : null;
    const nom = nomApp[k] || k, fond = `var(--fond-${k}, var(--marque))`, accent = `var(--${k}, var(--marque))`;
    const aller = (b) => `data-fx-aller="${esc(b.id)}"`;
    return `<section class="section fx" data-fx-app="${esc(k)}">
      <header class="fx-tete"><h2>Fonctionnalité</h2><p>${esc(nom)} : ce qui marche aujourd’hui, puis ce qui s’en vient. Dernière mise à jour : ${esc(jour(d.maj + "T12:00:00"))}.</p>
        <div class="fx-etapes">${blocs.map((b) => `<button type="button" ${aller(b)}><b>${b.nb}</b><span>${esc(b.titre)}${b.court ? ` · ${esc(b.court)}` : ""}</span></button>`).join("")}</div></header>
      <nav class="fx-liens" aria-label="Sommaire">${[...blocs, ...(commun ? [commun] : [])].map((b) => `<button type="button" ${aller(b)}>${esc(b.titre)}</button>`).join("")}</nav>
      ${[...blocs, ...(commun ? [commun] : [])].map((b) => `<div class="fx-section${b.id === "commun" ? " fx-commun" : ""}" id="fx-${esc(b.id)}"><h3>${esc(b.titre)}</h3>${b.sous ? `<p class="sous">${b.sous}</p>` : ""}${b.html}</div>`).join("")}
    </section>`;
  }
  // Les tuiles et les liens mènent à leur section sans toucher à l’adresse (le # sert déjà à la navigation de la console)
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-fx-aller]"); if (!b) return;
    const s = document.getElementById("fx-" + b.dataset.fxAller); if (!s) return;
    s.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    const h = s.querySelector("h3"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } });
  // ---------- « Brief » de chaque app (11 décembre 2026, demande de Francois) : brief et feuille de route, pour le propriétaire seulement, et les fonctions de l’app
  // (le serveur refuse tout autre compte). Documents internes : jamais dans ce dépôt, gardés ici en mémoire seulement.
  let BRIEFS = {}, briefEnvoi = "";
  async function chargerBrief(k) {
    BRIEFS[k] = { en: true };
    try { const r = await appel({ action: "brief.lire", app: k }); BRIEFS[k] = { fiche: r.fiche, documents: r.documents || [] }; } catch (e) { BRIEFS[k] = { erreur: e.message }; }
    if (etat.appOnglet === "brief" || etat.vue === "engins") rendre();
  }
  // Page « Engins » (sous Outils, propriétaire seulement) : les engins réutilisables entre les apps, document interne d’equipe-produit
  function vueEngins() {
    const x = BRIEFS.engins; if (!x) setTimeout(() => chargerBrief("engins"), 0);
    const maj = ""; // le bouton « Actualiser » est dans La Vigie (Francois, 14 décembre 2026)
    if (!x || x.en) return `<p class="charge">Lecture…</p>`;
    if (x.erreur) return `<p class="vide alerte">Le document n’a pas pu être lu : ${esc(x.erreur)} Rechargez la page pour réessayer.</p>`;
    const f = (x.fiche || {}).brief;
    if (!f) return maj + `<p class="vide">Le tableau des engins n’est pas encore dans la console. Cliquez « Actualiser » dans À décider (la ligne paraît quand un fichier a changé) : il part avec les briefs, dans le stockage privé.</p>`;
    return maj + pageEngins(sansEntete(f), f.modifie);
  }
  // Engins en statuts, comme le tableau blanc : partagé, copié (à extraire), à bâtir; copies qui divergent; prochains
  // développements (Francois, 15 décembre 2026). Tout est lu dans le fichier : rien n’est ajouté à la main ici.
  function pageEngins(texte, modifie) {
    const L = texte.split("\n"), parties = [], avant = [];
    let cur = null;
    for (const l of L) { const h = /^##\s+(.*)$/.exec(l); if (h) { cur = { titre: h[1].trim(), lignes: [] }; parties.push(cur); } else (cur ? cur.lignes : avant).push(l); }
    const corps = (p) => p ? p.lignes.join("\n").trim() : "", trouve = (re) => parties.find((p) => re.test(p.titre));
    const pPremier = trouve(/extraire en premier/i), pBatir = trouve(/bâtir/i), pRisque = trouve(/divergent/i), pExtraits = trouve(/extraits/i);
    const enLigne = (t) => mdHtml(t).replace(/^<p>|<\/p>$/g, "");
    // Le tableau des engins : la colonne « Déjà partagé? » donne le statut
    const iT = avant.findIndex((l) => /^\s*\|/.test(l)), fin = (() => { let j = iT; while (j >= 0 && j < avant.length && /^\s*\|/.test(avant[j])) j++; return j; })();
    const cases = (t) => t.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());
    const rangs = iT < 0 ? [] : avant.slice(iT + 2, fin).map(cases).filter((r) => r.length >= 5);
    const rang = {}; corps(pPremier).split("\n").forEach((l) => { const m = /^\s*(\d+)\.\s.*?\(([^)]*)\)/.exec(l); if (m) (m[2].match(/\d+/g) || []).forEach((n) => { rang[n] = rang[n] || m[1]; }); });
    const extraits = {}; corps(pExtraits).split("\n").forEach((l) => { const m = /\*\*(\d+)\./.exec(l); if (m) extraits[m[1]] = /en cours/i.test(l) ? "Extraction en cours" : "Extrait"; });
    const et = (c, t) => `<span class="eng-et ${c}">${esc(t)}</span>`;
    const engins = rangs.map((r) => {
      const [n, nom, fait, ou, partage, profit = ""] = r, p = partage.replace(/`/g, "");
      const partageOk = /^(oui|codes partagés)/i.test(p), diverge = partageOk ? /version|différent|maison/i.test(p) : /en pratique|copies différentes/i.test(p);
      return { n, nom, fait, ou, partage, profit, partageOk, diverge };
    });
    const nb = (f) => engins.filter(f).length, puces = (corps(pBatir).match(/^\s*[-*]\s+/gm) || []).length;
    const tuile = (mot, v, detail) => `<div class="tuile"><span class="tuile-mot">${mot}</span><b>${v}</b><small>${detail}</small></div>`;
    const haut = `<div class="tuiles eng-tuiles">${tuile(`${et("partage", "Partagé")}`, nb((e) => e.partageOk), "déjà extraits dans une pièce commune")}${tuile(`${et("copie", "À extraire")}`, nb((e) => !e.partageOk), "encore copiés d’app en app")}${tuile(`${et("abatir", "À bâtir")}`, puces, "décidés, pas encore commencés")}${tuile(`${et("diverge", "Diverge")}`, nb((e) => e.diverge), "copies qui ne sont plus pareilles")}</div>`; // tableau blanc des engins en tuile, comme Applications (Francois, 15 décembre 2026)
    const tetes = ["Engin", "Statut", "Ce que ça fait", "Où il est", "App qui en profiterait"];
    const td = (n, h) => `<td><span class="brief-col">${tetes[n]}</span>${h}</td>`;
    const lignes = engins.map((e) => `<tr>${td(0, `<b>${esc(e.n)}. ${enLigne(e.nom)}</b>`)}${td(1, `<div class="eng-ets">${e.partageOk ? et("partage", "Partagé") : et("copie", "À extraire")}${e.diverge ? et("diverge", "Diverge") : ""}${rang[e.n] ? et("premier", `En premier (${rang[e.n]})`) : ""}${extraits[e.n] ? et("encours", extraits[e.n]) : ""}</div><small class="eng-detail">${enLigne(e.partage)}</small>`)}${td(2, enLigne(e.fait))}${td(3, enLigne(e.ou))}${td(4, enLigne(e.profit))}</tr>`).join("");
    const tab = engins.length ? `<article class="brief"><div class="table-boite brief-table eng-table"><table><thead><tr>${tetes.map((t) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${lignes}</tbody></table></div></article>` : `<article class="brief">${mdHtml(avant.join("\n"))}</article>`;
    const bloc = (titre, md) => md ? `<h4>${titre}</h4>${mdHtml(md)}` : "";
    const prochains = bloc("En cours", corps(pExtraits)) + bloc("À extraire en premier", corps(pPremier)) + bloc("À corriger : copie qui diverge", corps(pRisque));
    const notes = [engins.length ? avant.slice(0, iT).join("\n").trim() + "\n\n" + avant.slice(fin).join("\n").trim() : "",
      ...parties.filter((p) => ![pPremier, pBatir, pRisque, pExtraits].includes(p)).map((p) => `### ${p.titre}\n${corps(p)}`)].join("\n\n").trim();
    return section("État des engins", `Dernière mise à jour : ${esc(jour(modifie))}.`, haut) +
      section("Engin", "Le statut vient de la colonne « Déjà partagé? » du fichier. « Diverge » : des copies qui ne sont plus pareilles d’une app à l’autre.", tab) +
      (corps(pBatir) ? section(`À bâtir ${et("abatir", "Décidé")}`, "Les nouveaux engins prévus.", `<article class="brief">${mdHtml(corps(pBatir))}</article>`) : "") +
      (prochains ? section("Prochain développement", "Ce qui s’en vient pour les engins actuels.", `<article class="brief">${prochains}</article>`) : "") +
      (notes ? section("Note", "", `<article class="brief">${mdHtml(notes)}</article>`) : "");
  }
  // Markdown simple vers HTML : tout est échappé d'abord, puis seuls les titres, listes, tableaux, gras, code et liens https sont reconnus
  function mdHtml(source) {
    const L = String(source || "").replace(/\u0000/g, "").replace(/\r/g, "").split("\n"), out = [];
    const ligne = (t) => { const garde = [], mettre = (h) => { garde.push(h); return `\u0000${garde.length - 1}\u0000`; };
      return esc(t).replace(/`([^`]+)`/g, (_, c) => mettre(`<code>${c}</code>`))
        .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (_, m, u) => `${mettre(`<a href="${u}" target="_blank" rel="noopener noreferrer">`)}${m}${mettre("</a>")}`)
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/\u0000(\d+)\u0000/g, (_, n) => garde[n]); };
    const cases = (t) => t.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => ligne(c.trim().replace(/\\\|/g, "|")));
    const puceMd = /^\s*(?:[-*]|\d+\.)\s+/, titreMd = /^(#{1,6})\s+(.*)$/;
    for (let i = 0; i < L.length;) {
      const t = L[i], h = titreMd.exec(t);
      if (!t.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(t)) { i++; continue; }
      if (h) { out.push(h[1].length < 3 ? `<h3>${ligne(h[2])}</h3>` : `<h4>${ligne(h[2])}</h4>`); i++; continue; }
      if (/^\s*\|/.test(t) && /^\s*\|?[\s:|-]+$/.test(L[i + 1] || "") && /-/.test(L[i + 1] || "")) {
        const tetes = cases(t); i += 2; const rangs = [];
        while (i < L.length && /^\s*\|/.test(L[i])) rangs.push(cases(L[i++]));
        out.push(`<div class="table-boite brief-table"><table><thead><tr>${tetes.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rangs.map((r) => `<tr>${r.map((c, n) => `<td>${tetes[n] ? `<span class="brief-col">${tetes[n]}</span>` : ""}${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        continue;
      }
      if (puceMd.test(t)) {
        const num = /^\s*\d/.test(t), items = [];
        while (i < L.length && L[i].trim()) { if (puceMd.test(L[i])) items.push(L[i].replace(puceMd, "")); else if (/^\s/.test(L[i])) items[items.length - 1] += " " + L[i].trim(); else break; i++; }
        out.push(`<${num ? "ol" : "ul"}>${items.map((x) => `<li>${ligne(x)}</li>`).join("")}</${num ? "ol" : "ul"}>`); continue;
      }
      const cite = /^>\s?/.test(t), par = [];
      do { par.push(L[i++].replace(/^>\s?/, "").trim()); } while (i < L.length && L[i].trim() && !titreMd.test(L[i]) && !puceMd.test(L[i]) && !/^\s*\|/.test(L[i]) && /^>/.test(L[i]) === cite);
      out.push(cite ? `<blockquote>${ligne(par.join(" "))}</blockquote>` : `<p>${ligne(par.join(" "))}</p>`);
    }
    return out.join("");
  }
  // ---------- « Télécharger en Word » (11 décembre 2026, demande de Francois) : un vrai .docx du brief affiché, fabriqué ici,
  // dans le navigateur (aucune librairie ni service extérieur). On part du HTML de mdHtml : titres, paragraphes, listes, tableaux,
  // gras, italique, code et liens https. Le fichier est un zip « sans compression » : Word et Google Docs l’ouvrent tel quel.
  const ZIP_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function zipStocke(fichiers) {
    const enc = new TextEncoder(), parts = [], centre = []; let pos = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const [nom, texte] of fichiers) {
      const n = enc.encode(nom), d = enc.encode(texte); let c = 0xffffffff;
      for (const o of d) c = ZIP_CRC[(c ^ o) & 255] ^ (c >>> 8);
      c = (c ^ 0xffffffff) >>> 0;
      const commun = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(33), ...u32(c), ...u32(d.length), ...u32(d.length), ...u16(n.length)];
      const local = new Uint8Array([...u32(0x04034b50), ...commun, ...u16(0)]);
      parts.push(local, n, d);
      centre.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...commun, ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), n);
      pos += local.length + n.length + d.length;
    }
    const taille = centre.reduce((s, x) => s + x.length, 0);
    return new Blob([...parts, ...centre, new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(fichiers.length), ...u16(fichiers.length), ...u32(taille), ...u32(pos), ...u16(0)])]);
  }
  function briefDocx(titre, sousTitre, html) {
    const x = (t) => String(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const liens = [], nums = [], corps = [], LARGEUR = 9360; // lettre 8,5 po, marges de 1 po : 6,5 po utiles (en vingtièmes de point)
    const run = (t, f) => t ? `<w:r>${f.b || f.i || f.code || f.lien ? `<w:rPr>${f.lien ? `<w:rStyle w:val="Hyperlink"/>` : f.code ? `<w:rStyle w:val="Code"/>` : ""}${f.b ? "<w:b/>" : ""}${f.i ? "<w:i/>" : ""}</w:rPr>` : ""}<w:t xml:space="preserve">${x(t)}</w:t></w:r>` : "";
    const runs = (el, f = {}) => [...el.childNodes].map((c) => {
      if (c.nodeType === 3) return run(c.nodeValue.replace(/\s+/g, " "), f);
      if (c.nodeType !== 1 || c.classList.contains("brief-col")) return "";
      const t = c.tagName;
      if (t === "BR") return "<w:r><w:br/></w:r>";
      if (t === "B" || t === "STRONG") return runs(c, { ...f, b: true });
      if (t === "I" || t === "EM") return runs(c, { ...f, i: true });
      if (t === "CODE") return runs(c, { ...f, code: true });
      if (t === "A" && /^https:\/\//.test(c.getAttribute("href") || "")) {
        liens.push(c.getAttribute("href")); return `<w:hyperlink r:id="rLien${liens.length}" w:history="1">${runs(c, { ...f, lien: true })}</w:hyperlink>`;
      }
      return runs(c, f);
    }).join("");
    const para = (contenu, style, plus = "") => `<w:p>${style || plus ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${plus}</w:pPr>` : ""}${contenu}</w:p>`;
    const cellule = (el, entete, l) => `<w:tc><w:tcPr><w:tcW w:w="${l}" w:type="dxa"/>${entete ? `<w:shd w:val="clear" w:color="auto" w:fill="E8EFE9"/>` : ""}</w:tcPr>${para(entete ? runs(el, { b: true }) : runs(el), "Tableau")}</w:tc>`;
    const bloc = (el) => {
      const t = el.tagName;
      if (t === "H3") return para(runs(el), "Heading1", el.classList.contains("brief-partie") ? "<w:pageBreakBefore/>" : "");
      if (t === "H4") return para(runs(el), "Heading2");
      if (t === "P") return para(runs(el));
      if (t === "BLOCKQUOTE") return para(runs(el), "Quote");
      if (t === "UL" || t === "OL") {
        let id = 1; if (t === "OL") { nums.push(nums.length + 2); id = nums[nums.length - 1]; }
        return [...el.children].map((li) => para(runs(li), "ListParagraph", `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id}"/></w:numPr>`)).join("");
      }
      const tab = t === "TABLE" ? el : el.querySelector && el.querySelector("table");
      if (tab) {
        const rangs = [...tab.querySelectorAll("tr")], n = Math.max(1, ...rangs.map((r) => r.children.length)), l = Math.floor(LARGEUR / n);
        return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${l * n}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${l}"/>`.repeat(n)}</w:tblGrid>` +
          rangs.map((r) => { const ent = r.parentElement.tagName === "THEAD", cs = [...r.children];
            while (cs.length < n) cs.push(document.createElement("td"));
            return `<w:tr>${ent ? `<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>` : `<w:trPr><w:cantSplit/></w:trPr>`}${cs.map((c) => cellule(c, ent, l)).join("")}</w:tr>`; }).join("") + `</w:tbl>` + para("", "", `<w:spacing w:after="0"/>`);
      }
      return [...el.children].map(bloc).join("") || (el.textContent.trim() ? para(runs(el)) : "");
    };
    const boite = document.createElement("div"); boite.innerHTML = html;
    corps.push(para(run(titre, {}), "Title"), para(run(sousTitre, { i: true }), "Subtitle"), ...[...boite.children].map(bloc));
    const W = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"`;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${corps.join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const style = (type, id, nom, ppr, rpr, plus = "") => `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${nom}"/>${plus}${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}</w:style>`;
    const vert = `<w:color w:val="24452E"/>`, base = `<w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="fr-CA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
      style("paragraph", "Title", "Title", `<w:spacing w:after="60"/>`, `<w:b/>${vert}<w:sz w:val="44"/>`, base) +
      style("paragraph", "Subtitle", "Subtitle", `<w:spacing w:after="360"/>`, `<w:color w:val="666666"/>`, base) +
      style("paragraph", "Heading1", "heading 1", `<w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/>`, `<w:b/>${vert}<w:sz w:val="30"/>`, base) +
      style("paragraph", "Heading2", "heading 2", `<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>`, `<w:b/>${vert}<w:sz w:val="24"/>`, base) +
      style("paragraph", "Quote", "Quote", `<w:ind w:left="567"/>`, `<w:i/><w:color w:val="555555"/>`, base) +
      style("paragraph", "ListParagraph", "List Paragraph", `<w:spacing w:after="60"/><w:ind w:left="720"/>`, "", `<w:basedOn w:val="Normal"/><w:qFormat/>`) +
      style("paragraph", "Tableau", "Texte de tableau", `<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>`, `<w:sz w:val="19"/><w:szCs w:val="19"/>`, `<w:basedOn w:val="Normal"/>`) +
      style("character", "Hyperlink", "Hyperlink", "", `<w:color w:val="0563C1"/><w:u w:val="single"/>`) +
      style("character", "Code", "Code", "", `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/>`) +
      `<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((b) => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="BFC8C1"/>`).join("")}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
    const niveau = (fmt, texte) => `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${texte}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>${fmt === "bullet" ? `<w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/></w:rPr>` : ""}</w:lvl>`;
    const numerotation = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0">${niveau("bullet", "")}</w:abstractNum><w:abstractNum w:abstractNumId="1">${niveau("decimal", "%1.")}</w:abstractNum>` +
      `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nums.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("")}</w:numbering>`;
    const R = `http://schemas.openxmlformats.org/officeDocument/2006/relationships`;
    const relsDoc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rStyles" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rNum" Type="${R}/numbering" Target="numbering.xml"/>${liens.map((u, n) => `<Relationship Id="rLien${n + 1}" Type="${R}/hyperlink" Target="${x(u)}" TargetMode="External"/>`).join("")}</Relationships>`;
    const maintenant = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    return zipStocke([
      ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
      ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rDoc" Type="${R}/officeDocument" Target="word/document.xml"/><Relationship Id="rCore" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
      ["docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(titre)}</dc:title><dc:creator>L’Établi</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:modified></cp:coreProperties>`],
      ["word/document.xml", doc], ["word/styles.xml", styles], ["word/numbering.xml", numerotation], ["word/_rels/document.xml.rels", relsDoc],
    ]);
  }
  // Fichier : « Le Fanion - brief produit - 2026-12-11.docx », daté du jour où le brief a été envoyé dans la console
  // Le titre « # … » et, pour la feuille de route, la première ligne datée (« 11 décembre 2026. Proposition… ») ne s’affichent pas (Francois, 12 décembre 2026)
  const sansEntete = (d, feuille) => { let t = d.texte.replace(/^\s*#\s+.*\n/, "");
    if (feuille) t = t.replace(/^\s*\d{1,2}(er)? \S+ \d{4}\.[^\n]*(\n[^\n#-][^\n]*)*\n/, "");
    return t; };
  async function telechargerBriefWord(k) {
    if (!BRIEFS[k] || BRIEFS[k].en) await chargerBrief(k);
    if (!FONCTIONS[k] || FONCTIONS[k].en) await chargerFonctions(k);
    const f = (BRIEFS[k] || {}).fiche || {}, fo = (FONCTIONS[k] || {}).d; if (!f.brief && !f.feuille && !fo) return toast("Aucun document à mettre dans Word pour cette app.", true);
    const nom = nomApp[k] || k, md = (d) => mdHtml(sansEntete(d, d === f.feuille));
    const jourIso = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
    const quoi = "brief, fonctionnalités et feuille de route";
    const sous = [f.brief && `Brief écrit le ${jour(f.brief.modifie)}`, fo && `fonctionnalités à jour le ${jour(fo.maj + "T12:00:00")}`, f.feuille && `feuille de route le ${jour(f.feuille.modifie)}`].filter(Boolean).join(", ") + ". Document interne.";
    const fonctionsHtml = fo ? fonctionsDoc(fo).replace(/<(\/?)h3>/g, "<$1h4>") : "";
    const parties = [f.brief && ["Brief", md(f.brief)], fo && ["Fonctionnalités", fonctionsHtml], f.feuille && ["Feuille de route", md(f.feuille)]].filter(Boolean);
    const html = parties.map(([t, h], i) => `<h3${i ? ' class="brief-partie"' : ""}>${t}</h3>` + h).join("");
    const blob = new Blob([briefDocx(`${nom} — ${quoi}`, sous.charAt(0).toUpperCase() + sous.slice(1), html)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${nom} - ${quoi} - ${jourIso((f.brief || f.feuille || { modifie: Date.now() }).modifie)}.docx`.replace(/[\\/:*?"<>|]/g, "");
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return blob;
  }
  // ---------- Engin commun : le circuit d’ajout de contenu (14 décembre 2026, demande de Francois) ----------
  // Le même circuit que Le Fanion › Terrains, réutilisable par app : Reçus → Banque → Création → Produits → Publiés, ou Écartés.
  // Chaque app donne ses champs (fiche), sa règle « ce qui manque », son agent qui prépare la fiche et son pont vers sa base.
  // Rien n’arrive dans l’app sans le geste « Publier » de Francois. Première app : La Donne (jeux), base d’essai du bêta.
  const LOT_CIRCUIT = { recu: [["banque", "Banque"], ["ecarte", "Écarter"]], banque: [["ecarte", "Écarter"]], creation: [["ecarte", "Écarter"]], produit: [["ecarte", "Écarter"]], ecarte: [["banque", "Remettre"]] };
  const ETAPES_CIRCUIT = [["recu", "1. Reçu"], ["banque", "2. Banque"], ["creation", "3. Création"], ["produit", "4. Produit"], ["publie", "5. Publié"], ["ecarte", "Écarté"]];
  const CIRC = {}; // état par app : { etape, id, items, existants, charge, en, erreur, travail: Set, ajout }
  const circ = (k) => (CIRC[k] = CIRC[k] || { etape: "", id: "", items: [], existants: [], charge: false, en: false, erreur: "", travail: new Set(), ajout: false, type: "", cherche: "", coches: new Set() });
  function vueCircuit(k, C) {
    const S = circ(k), ecrire = etat.role !== "lecture";
    if (!S.charge && !S.en) setTimeout(() => chargerCircuit(k, C), 0);
    const titre = `<div class="titre-ligne"><h2 class="detail-titre">${esc(C.titre)}</h2>${ecrire && !S.ajout ? `<button class="btn" type="button" data-circ="ajout-ouvrir" data-app="${k}">Ajouter</button>` : ""}</div>`
; // phrase d’explication retirée (Francois, 17 décembre 2026)
    if (S.erreur) return titre + `<div class="bandeau"><b>${esc(C.titre)} : lecture impossible.</b> ${esc(S.erreur)} <button class="lien" type="button" data-circ="relire" data-app="${k}">Réessayer</button></div>`;
    if (!S.charge) return titre + `<p class="charge">Lecture…</p>`;
    const nb = (e) => S.items.filter((x) => x.etape === e).length;
    if (!S.etape) S.etape = ["produit", "creation", "recu", "banque"].find((e) => nb(e)) || "banque";
    const onglets = `<div class="tt-etapes" role="group" aria-label="Étape">${ETAPES_CIRCUIT.map(([e, m]) => `<button class="filtre" type="button" data-circ="etape-voir" data-app="${k}" data-k="${e}" aria-pressed="${S.etape === e}">${m} (${nb(e)})</button>`).join("")}</div>`;
    const ajout = S.ajout ? `<form class="carte circ-ajout" data-circ-form="${k}"><label>${esc(C.mot)} à ajouter<input id="circ-nom-${k}" maxlength="80" required placeholder="${esc(C.exemple)}"></label>
      <label>Site de l’éditeur (facultatif)<input id="circ-site-${k}" type="url" maxlength="500" placeholder="https://…"></label>
      <div class="gestes"><button class="btn" type="submit">Banque</button><button class="btn pale" type="button" data-circ="ajout-fermer" data-app="${k}">Annuler</button></div></form>` : "";
    const ouvert = S.id && S.items.find((x) => x.id === S.id);
    if (ouvert) return titre + `<p><button class="lien" type="button" data-circ="fermer" data-app="${k}">← ${ETAPES_CIRCUIT.find(([e]) => e === ouvert.etape)[1].replace(/^\d\. /, "")}</button></p>` + ficheCircuit(k, C, ouvert, ecrire);
    // Même structure que les animations (Francois, 17 décembre 2026) : pastilles de type (Toutes, chaque type, Sans type),
    // recherche par titre, « Cocher les… » qui suit la pastille, Aperçu en fenêtre et « Annuler » pour un jeu publié
    const typeDe = (x) => (x.fiche && x.fiche.kind) || "-";
    const etapeItems = S.items.filter((x) => x.etape === S.etape);
    const types = [...new Set(etapeItems.map(typeDe).filter((v) => v !== "-"))].sort((a, b) => a.localeCompare(b, "fr")), sansT = etapeItems.filter((x) => typeDe(x) === "-").length;
    if (S.type && S.type !== "-" && !types.includes(S.type)) S.type = "";
    const items = etapeItems.filter((x) => !S.type || typeDe(x) === S.type).sort((a, b) => String(b.maj).localeCompare(String(a.maj)));
    const pastille = (v, m, n) => `<button class="filtre" type="button" data-circ="type" data-app="${k}" data-k="${esc(v)}" aria-pressed="${S.type === v}">${esc(m)} (${n})</button>`;
    const pastilles = etapeItems.length ? `<div class="filtres" role="group" aria-label="Type">${pastille("", "Toutes", etapeItems.length)}${types.map((v) => pastille(v, v, etapeItems.filter((x) => typeDe(x) === v).length)).join("")}${sansT ? pastille("-", "Sans type", sansT) : ""}</div>
      <div class="filtres terr-outils"><input type="search" data-circ-cherche="${k}" placeholder="Chercher un titre" value="${esc(S.cherche)}" aria-label="Chercher un titre"></div>` : "";
    const lot = ecrire && S.etape !== "publie" && !!LOT_CIRCUIT[S.etape];
    const visibles = items.filter((x) => !S.cherche || sansAccent(x.nom || "").includes(sansAccent(S.cherche)));
    const coches = lot ? [...S.coches].filter((id) => items.some((x) => x.id === id)) : [];
    const barre = coches.length ? `<div class="tu-barre"><span>${pl(coches.length, "jeu coché", "jeux cochés")}</span>${LOT_CIRCUIT[S.etape].map(([e, m], i) => `<button class="btn${i ? " pale" : ""}" type="button" data-circ="lot" data-app="${k}" data-k="${e}">${m}</button>`).join("")}<button class="lien" type="button" data-circ="decocher" data-app="${k}">Décocher</button></div>` : "";
    const ligne = (x) => { const m = (x.prep || {}).manque || [], tr = enTravail(S, C, x);
      return `<div class="tu-ligne circ-ligne${lot ? " tt-ligne" : ""}" data-nom-circ="${esc(sansAccent(x.nom || ""))}"${S.cherche && !sansAccent(x.nom || "").includes(sansAccent(S.cherche)) ? " hidden" : ""}>${lot ? `<input type="checkbox" data-circ-coche="${esc(x.id)}" data-app="${k}" ${S.coches.has(x.id) ? "checked" : ""} aria-label="Cocher ${esc(x.nom)}">` : ""}<span><button class="lien" type="button" data-circ="ouvrir" data-app="${k}" data-id="${esc(x.id)}"><b>${esc(x.nom)}</b></button><small>${x.demande ? "Demandé par un organisateur" : "Ajouté par l’équipe"} · ${jour(x.cree)}</small></span>
        <span>${tr ? `<span class="tampon attente">L’agent prépare la fiche…</span>` : x.etape === "creation" && m.length ? `<span class="manque">Il manque : ${esc(m.join(", "))}</span>` : x.fiche ? esc(C.resume(x.fiche)) : "<small>Pas encore de fiche</small>"}</span>
        <span class="gestes">${ecrire ? C.gestes(x, tr).map(([g, mot]) => `<button class="lien" type="button" data-circ="${g}" data-app="${k}" data-id="${esc(x.id)}">${mot}</button>`).join("") : ""}</span></div>`; };
    return titre + ajout + onglets + `<section class="section">${pastilles}${lot && visibles.length ? `<p><button class="lien" type="button" data-circ="tout-cocher" data-app="${k}">Cocher</button></p>` : ""}${items.length ? `<div class="tu-liste${lot ? " tt-lot" : ""}">${items.map(ligne).join("")}</div>` : `<p class="vide">${S.type ? "Aucun jeu de ce type ici." : C.vide[S.etape] || "Rien à cette étape."}</p>`}${barre}</section>`;
  }
  // En préparation : par la console (La Donne) ou par Samuel en arrière-plan (Le Fanion)
  const enTravail = (S, C, x) => S.travail.has(x.id) || !!(C.fond && x.etape === "creation" && x.prep && ["attente", "en_cours"].includes(x.prep.etat));
  function ficheCircuit(k, C, x, ecrire) {
    const S = circ(k), p = x.prep || {}, f = x.fiche, tr = enTravail(S, C, x), m = p.manque || [];
    const encadre = tr ? `<div class="bandeau">L’agent prépare la fiche : une à deux minutes. Gardez la console ouverte.</div>`
      : x.etape === "creation" && !f ? `<div class="bandeau">Pas encore de fiche. Lancez l’agent : il cherche les règles sur le web et les réécrit dans ses mots.</div>`
      : m.length ? `<div class="bandeau"><b>Pas encore publiable.</b> Il manque : ${esc(m.join(", "))}. Demandez des corrections à l’agent ou relancez-le.</div>`
      : x.etape === "produit" ? `<div class="bandeau ok">Rien ne manque. Relisez la fiche, puis publiez-la : elle paraîtra dans l’app.</div>` : "";
    const corr = x.correction ? `<p class="note"><b>Dernière demande :</b> ${esc(x.correction.note)}</p>` : "";
    const agent = p.note || (p.doutes || []).length || p.cout ? `<div class="carte"><h4>Ce que l’agent en dit</h4>${p.note ? `<p>${esc(p.note)}</p>` : ""}${(p.doutes || []).length ? `<p><b>Doutes :</b></p><ul>${p.doutes.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
      ${p.cout ? `<p class="note">Coût de la dernière préparation : ${cad(p.cout * TAUX)}${p.cout_total > p.cout ? ` (total pour ce ${esc(C.mot.toLowerCase())} : ${cad(p.cout_total * TAUX)})` : ""}.</p>` : ""}</div>` : "";
    const corrForm = ecrire && !tr && ["creation", "produit"].includes(x.etape) && f ? `<label class="anim-note">Ce qu’il faut corriger<textarea id="circ-corr-${esc(x.id)}" rows="3" maxlength="2000" placeholder="ex. Le pointage du crib se compte aussi pendant le jeu; ajoute la règle du talon"></textarea></label>` : "";
    const gestes = ecrire ? `<div class="gestes">${C.gestes(x, tr, true).map(([g, mot, pale]) => `<button class="btn${pale ? " pale" : ""}" type="button" data-circ="${g}" data-app="${k}" data-id="${esc(x.id)}">${mot}</button>`).join("")}</div>` : "";
    return `<article class="fiche circ-fiche"><div class="tete"><b>${esc(x.nom)}</b><span>${ETAPES_CIRCUIT.find(([e]) => e === x.etape)[1].replace(/^\d\. /, "")}</span>${x.site ? `<a class="lien" href="${esc(x.site)}" target="_blank" rel="noopener">Site donné</a>` : ""}</div>
      ${encadre}${corr}${x.demande && typeof x.demande === "object" && x.demande.texte ? `<details class="carte"><summary>Reçu${x.demande.de ? ` de ${esc(x.demande.de)}` : ""}</summary><p style="white-space:pre-wrap">${esc(x.demande.texte)}</p></details>` : ""}${f ? C.fiche(f, x) : ""}${agent}${corrForm}${gestes}</article>`;
  }
  async function chargerCircuit(k, C) {
    const S = circ(k); S.en = true;
    try { const d = await C.pont({ action: "circuit" }); S.items = d.jeux || d.items || []; S.existants = d.existants || []; S.erreur = ""; if (C.fond) suivreCircuit(k, C); }
    catch (e) { S.erreur = e.message; }
    finally { S.en = false; S.charge = true; if (pageApp(etat.vue)) rendre(); }
  }
  // Préparation en arrière-plan : relire la liste toutes les 20 secondes tant qu’une fiche est en cours (10 minutes au plus)
  function suivreCircuit(k, C) {
    const S = circ(k); if (S.minuterie) return; let n = 0;
    S.minuterie = setInterval(async () => {
      const enCours = S.items.some((y) => y.etape === "creation" && y.prep && ["attente", "en_cours"].includes(y.prep.etat));
      if (!enCours || ++n > 30) { clearInterval(S.minuterie); S.minuterie = null; return; }
      try { const d = await C.pont({ action: "circuit" }); S.items = d.jeux || []; if (pageApp(etat.vue) && !S.coches.size) rendre(); } catch (e) { }
    }, 20000);
  }
  const remplacer = (S, x) => { const i = S.items.findIndex((y) => y.id === x.id); if (i >= 0) S.items[i] = x; else S.items.push(x); };
  const typeDe0 = (x) => (x.fiche && x.fiche.kind) || "";
  async function gesteCircuit(b) {
    const k = b.dataset.app, C = CIRCUITS[k], S = circ(k), g = b.dataset.circ, id = b.dataset.id;
    if (!C) return;
    if (g === "relire") { S.charge = false; S.erreur = ""; return rendre(); }
    if (g === "ajout-ouvrir") { S.ajout = true; rendre(); return setTimeout(() => { const i = $(`#circ-nom-${k}`); if (i) i.focus(); }, 0); }
    if (g === "ajout-fermer") { S.ajout = false; return rendre(); }
    if (g === "etape-voir") { S.etape = b.dataset.k; S.id = ""; S.coches.clear(); return rendre(); }
    if (g === "type") { S.type = b.dataset.k || ""; S.coches.clear(); return rendre(); }
    if (g === "decocher") { S.coches.clear(); return rendre(); }
    if (g === "tout-cocher") { document.querySelectorAll(`[data-circ-coche][data-app="${k}"]`).forEach((c) => { if (!c.closest(".circ-ligne").hidden) S.coches.add(c.dataset.circCoche); }); return rendre(); }
    if (g === "lot") {
      const ids = [...S.coches].filter((i) => S.items.some((y) => y.id === i && y.etape === S.etape)), e = b.dataset.k;
      if (!ids.length) return;
      if (ids.length > 1 && !(await confirmer({ titre: `${e === "ecarte" ? "Écarter" : "Banque"} ${ids.length} jeux ?`, texte: e === "ecarte" ? "Vous pourrez les remettre depuis « Écarté »." : "Ils passent à l’étape Banque.", bouton: "Oui" }))) return;
      b.disabled = true;
      try { for (const i of ids) { const d = await C.pont({ action: "etape", id: i, etape: e }); remplacer(S, d.jeu); } toast(`${pl(ids.length, "jeu déplacé", "jeux déplacés")}.`); }
      catch (err) { toast(err.message, true); } finally { S.coches.clear(); b.disabled = false; rendre(); }
      return;
    }
    if (g === "ouvrir") { S.id = id; return rendre(); }
    if (g === "fermer") { S.id = ""; return rendre(); }
    const x = S.items.find((y) => y.id === id); if (!x) return;
    if (g === "apercu") { $("#dlg-apercu-titre").textContent = x.nom || C.mot; $("#dlg-apercu-corps").innerHTML = `<p class="note">${esc([nomApp[k] || k, typeDe0(x), x.maj ? `publié le ${jour(x.maj)}` : ""].filter(Boolean).join(" · "))}</p>` + (x.fiche ? C.fiche(x.fiche) : `<p class="vide">Aucune fiche.</p>`); $("#dlg-apercu-jouer").hidden = true; return $("#dlg-apercu").showModal(); }
    // « Annuler » un jeu publié : il sort de l’app (retirer → Produit), puis retourne dans la Banque, comme une animation (Francois, 17 décembre 2026)
    if (g === "annuler") {
      if (!(await confirmer({ titre: `Annuler la publication de « ${x.nom} » ?`, texte: "Il disparaît de l’app pour les joueurs et retourne dans la Banque.", bouton: "Confirmer", non: "Garder" }))) return;
      b.disabled = true;
      try { await C.pont({ action: "retirer", id }); const d = await C.pont({ action: "etape", id, etape: "banque" }); remplacer(S, d.jeu); S.id = ""; toast(`« ${x.nom} » est retourné dans la Banque.`); rendre(); }
      catch (err) { toast(err.message, true); } finally { b.disabled = false; }
      return;
    }
    b.disabled = true;
    try {
      if (g === "preparer") return await preparerCircuit(k, C, x);
      if (g === "corriger") {
        const note = (document.getElementById(`circ-corr-${id}`) || {}).value || "";
        if (!note.trim()) { toast("Écrivez d’abord ce qu’il faut corriger.", true); return; }
        if (C.fond) return await preparerCircuit(k, C, x, note);
        const d = await C.pont({ action: "corriger", id, note }); remplacer(S, d.jeu); S.etape = "creation";
        return await preparerCircuit(k, C, d.jeu, note);
      }
      if (g === "publier" && !confirm(`Publier « ${x.nom} » ? ${C.publierPhrase}`)) return;
      const corps = g === "publier" ? { action: "publier", id } : g === "retirer" ? { action: "retirer", id } : { action: "etape", id, etape: g.replace(/^vers-/, "") };
      const d = await C.pont(corps); remplacer(S, d.jeu);
      toast(g === "publier" ? `« ${x.nom} » est dans l’app.` : g === "retirer" ? `« ${x.nom} » est retiré de l’app.` : `« ${x.nom} » : ${ETAPES_CIRCUIT.find(([e]) => e === d.jeu.etape)[1].replace(/^\d\. /, "")}.`);
      rendre();
    } catch (e) { toast(e.message, true); } finally { b.disabled = false; }
  }
  async function preparerCircuit(k, C, x, correction) {
    const S = circ(k);
    if (C.fond) { // Samuel prépare la fiche en arrière-plan (tâche de chaque minute) : la liste se relit d'elle-même
      try { const d = await C.pont(correction ? { action: "corriger", id: x.id, note: correction } : { action: "preparer", id: x.id }); remplacer(S, d.jeu); S.etape = "creation"; S.id = "";
        toast(`Samuel prépare « ${x.nom} » : une à trois minutes.`); suivreCircuit(k, C); }
      catch (e) { toast(`${x.nom} : ${e.message}`, true); }
      return rendre();
    }
    try {
      if (x.etape !== "creation") { const d = await C.pont({ action: "etape", id: x.id, etape: "creation" }); remplacer(S, d.jeu); x = d.jeu; }
      S.travail.add(x.id); rendre();
      const r = await C.agent({ nom: x.nom, site: x.site || "", demande: x.demande && typeof x.demande === "object" ? x.demande : undefined, deja: [...C.deja, ...S.existants.map((e) => e.nom)].filter(Boolean), ancienne: x.fiche || undefined, correction: correction || (x.correction || {}).note || "" });
      const d = await C.pont({ action: "fiche", id: x.id, fiche: r.fiche, prep: { doutes: r.doutes, note: r.note, cout: r.cout } });
      remplacer(S, d.jeu); S.etape = d.jeu.etape;
      toast(d.jeu.etape === "produit" ? `La fiche de « ${x.nom} » est prête à relire (Produits).` : `La fiche de « ${x.nom} » est incomplète : voir ce qui manque.`);
    } catch (e) { toast(`${x.nom} : ${e.message}`, true); }
    finally { S.travail.delete(x.id); rendre(); }
  }
  // La Donne : les jeux (base d’essai du bêta tant que La Donne n’a pas de circuit en ligne)
  const DONNE_PONT = "https://yeunemayvjikivhykzjg.supabase.co/functions/v1/console-jeux";
  // Le Commis : les recettes (ajouter@lecommis.ai et « Ajouter »), dans la vraie base depuis le « publie » du 19 décembre 2026.
  const COMMIS_RECETTES = "https://gandliltstmtfsmsjaew.supabase.co/functions/v1/console-recettes";
  const JEUX_DE_BASE = ["Rami", "Petit train mexicain", "Dame de pique", "Huit américain", "Cribbage", "Bataille", "Uno", "Canasta", "Yahtzee (Yum)", "Poker Texas Hold’em", "Président", "Paquet voleur", "Pêche", "Solitaire (Klondike)", "Dominos classiques", "Skip-Bo", "Sky Team", "Toy Battle", "7 Wonders Duel", "Bomb Busters", "Heat", "Kronologic : Paris 1920", "Dorfromantik", "Azul", "Trio", "The Gang", "5 Crowns"];
  async function appelFonction(url, corps, cle) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new Error("Connexion requise.");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(cle ? { apikey: CLE_SB } : {}), Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erreur || d.message || `Erreur ${r.status}`);
    return d;
  }
  const paras = (v) => String(v || "").split(/\n+/).map((s) => s.trim()).filter(Boolean).map((s) => `<p>${esc(s)}</p>`).join("");
  const CIRCUITS = {
    // Le Fanion : la banque des jeux (Francois, 17 décembre 2026). Samuel prépare chaque fiche en arrière-plan (serveur du Fanion,
    // chaque minute) : il cherche le jeu sur le web et l'écrit au format des animations. « Publier » la met dans la page Jeu de l'app.
    fanionjeux: {
      titre: "Jeu", mot: "Jeu", exemple: "ex. Bingo Bango Bongo", fond: true,
      publierPhrase: "La fiche remplacera l’explication de ce jeu dans la page Jeu de l’app.",
      pont: (corps) => pontApp("fanion", { ...corps, action: "jeux_" + corps.action }),
      deja: [],
      resume: (f) => [f.kind, f.joueurs, f.confiance === "haute" ? "" : f.confiance ? `confiance ${f.confiance}` : ""].filter(Boolean).join(" · "),
      vide: { recu: "Aucune demande reçue.", banque: "La banque est vide. Ajoutez un jeu avec le bouton « Ajouter ».",
        creation: "Aucune fiche en préparation.", produit: "Aucune fiche à relire.", publie: "Aucun jeu publié par ce circuit.", ecarte: "Aucun jeu écarté." },
      gestes: (x, tr, fiche) => ({
        recu: [["preparer", "Créer"], ["vers-ecarte", "Écarter", true]],
        banque: [["preparer", "Créer"], ["vers-ecarte", "Écarter", true]],
        creation: [...(x.prep && ["attente", "en_cours"].includes(x.prep.etat) ? [] : [["preparer", "Refaire"]]), ["vers-ecarte", "Écarter", true]],
        produit: [["publier", "Publier"], ["vers-ecarte", "Écarter", true]],
        publie: [...(fiche ? [] : [["apercu", "Revoir"]]), ["annuler", "Retirer", true]],
        ecarte: [["vers-banque", "Remettre"]],
      })[x.etape] || [],
      fiche: (f, x) => `<div class="circ-jeu"><p class="note">${esc([f.kind, f.joueurs, f.handicap].filter(Boolean).join(" · "))}</p>
        ${f.but ? `<p><b>Le but :</b> ${esc(f.but)}</p>` : `<p class="manque">Le but : à compléter</p>`}
        <ol class="circ-etapes">${(f.etapes || []).map((e) => `<li><b>${esc(e.titre)}</b> ${esc(e.texte)}</li>`).join("")}</ol>
        ${f.exemple ? `<p><b>Exemple :</b> ${esc(f.exemple)}</p>` : ""}
        ${(f.argent || []).length ? `<p><b>L’argent :</b> ${f.argent.map(esc).join(" ")}</p>` : `<p class="manque">L’argent : à compléter</p>`}
        ${(f.verifie || []).length ? `<p><b>Vérifié sur le web :</b></p><ul>${f.verifie.map((v) => `<li>${esc(v.point)}${v.source ? ` <a class="lien" href="${esc(v.source)}" target="_blank" rel="noopener noreferrer">source</a>` : ""}</li>`).join("")}</ul>` : ""}
        ${f.confiance ? `<p class="note">Confiance de Samuel : ${esc(f.confiance)}</p>` : ""}
        ${(f.anim && (f.anim.scenes || []).length) ? `<p><b>L’animation (${f.anim.scenes.length} scènes) :</b> ${x ? `<a class="btn pale" href="https://beta.lefanion.ai/?apercu=jeu-fiche-${encodeURIComponent(x.id)}" target="_blank" rel="noopener">Revoir</a>` : ""}</p><ol class="circ-etapes">${f.anim.scenes.map((c) => `<li>${esc(c.texte)}${[...(c.joueurs || []).map((j) => `${j.nom} ${j.note}`), ...(c.boites || []), c.gros].filter(Boolean).length ? ` <small class="note">[${esc([...(c.joueurs || []).map((j) => `${j.nom} ${j.note}`.trim()), ...(c.boites || []), c.gros].filter(Boolean).join(" · "))}]</small>` : ""}</li>`).join("")}</ol>` : `<p class="manque">L’animation : Samuel la prépare.</p>`}</div>`,
    },
    // Le Commis : les recettes envoyées à ajouter@lecommis.ai (Francois, 18 décembre 2026 : « Console, puis tout le monde »).
    // Publier les met dans recettes_catalogue : tous les foyers les voient dans Recette, à côté des 25 recettes de base.
    commis: {
      titre: "Recette", mot: "Recette", exemple: "ex. Pâté chinois",
      avis: "Base d’essai du bêta du Commis : une recette publiée ici paraît dans beta.lecommis.ai. Les recettes écrites à ajouter-beta@lecommis.ai arrivent dans Reçu.",
      publierPhrase: "Elle paraîtra dans Recette, pour tous les foyers du Commis.",
      pont: (corps) => appelFonction(COMMIS_RECETTES, corps, false),
      agent: (corps) => appelFonction(`${URL_SB}/functions/v1/console-recette-fiche`, corps, true),
      deja: [],
      resume: (f) => [f.portions ? `${f.portions} portions` : "", f.temps && f.temps.total ? `${f.temps.total} min` : "", (f.ingredients || []).length ? `${f.ingredients.length} ingrédients` : ""].filter(Boolean).join(" · "),
      vide: { recu: "Aucune recette reçue. Celles écrites à ajouter@lecommis.ai arrivent ici.", banque: "La banque est vide. Ajoutez une recette avec le bouton « Ajouter ».",
        creation: "Aucune fiche en préparation.", produit: "Aucune fiche à relire.", publie: "Aucune recette publiée par ce circuit.", ecarte: "Aucune recette écartée." },
      gestes: (x, tr, fiche) => tr ? [] : ({
        recu: [["vers-banque", "Banque"], ["preparer", "Préparer"], ["vers-ecarte", "Écarter", true]],
        banque: [["preparer", "Préparer"], ["vers-ecarte", "Écarter", true]],
        creation: [["preparer", x.fiche ? "Relancer" : "Lancer"], ["vers-ecarte", "Écarter", true]],
        produit: [["publier", "Publier"], ["vers-ecarte", "Écarter", true]],
        publie: [...(fiche ? [] : [["apercu", "Aperçu"]]), ["annuler", "Retirer", true]],
        ecarte: [["vers-banque", "Remettre"]],
      })[x.etape] || [],
      fiche: (f) => `<div class="circ-jeu"><p class="note">${esc([f.portions ? `${f.portions} portions` : "", f.temps && f.temps.preparation ? `préparation ${f.temps.preparation} min` : "", f.temps && f.temps.cuisson ? `cuisson ${f.temps.cuisson} min` : "", f.collection].filter(Boolean).join(" · "))}</p>
        ${(f.ingredients || []).length ? `<p><b>Ingrédients</b></p><ul>${f.ingredients.map((i) => `<li>${esc([i.quantite, i.unite, i.libelle].filter((v) => v != null && v !== "").join(" "))}${i.preparation ? `, ${esc(i.preparation)}` : ""}${i.facultatif ? " (facultatif)" : ""}${i.au_gout ? " (au goût)" : ""}</li>`).join("")}</ul>` : `<p class="manque">Ingrédients : à compléter</p>`}
        ${(f.etapes || []).length ? `<p><b>Étapes</b></p><ol class="circ-etapes">${f.etapes.map((e) => `<li>${esc(e)}</li>`).join("")}</ol>` : `<p class="manque">Étapes : à compléter</p>`}
        ${(f.substitutions || []).length ? `<p><b>Remplacer :</b> ${f.substitutions.map((x) => esc(`${x.remplace} → ${x.par}`)).join(" · ")}</p>` : ""}
        ${f.provenance && (f.provenance.source || f.provenance.auteur) ? `<p class="note">D’après ${esc(f.provenance.auteur || "")}${f.provenance.source ? ` <a class="lien" href="${esc(f.provenance.source)}" target="_blank" rel="noopener noreferrer">source</a>` : ""}</p>` : ""}</div>`,
    },
    donne: {
      titre: "Jeu", mot: "Jeu", exemple: "ex. Rummikub",
      avis: "Base d’essai du bêta de La Donne : un jeu publié ici paraît seulement dans beta.ladonne.ai. Les 27 jeux de base de l’app ne passent pas par ici.",
      publierPhrase: "Il paraîtra dans La Donne (bêta) pour tous les joueurs.",
      pont: (corps) => appelFonction(DONNE_PONT, corps, false),
      agent: (corps) => appelFonction(`${URL_SB}/functions/v1/console-jeu-fiche`, corps, true),
      deja: JEUX_DE_BASE,
      resume: (f) => [f.kind, f.min && f.max ? (f.min === f.max ? `${f.min} joueurs` : `${f.min} à ${f.max} joueurs`) : "", f.time].filter(Boolean).join(" · "),
      vide: { recu: "Aucune demande reçue. Les demandes des organisateurs (Banque de jeux de l’app) arrivent ici.", banque: "La banque est vide. Ajoutez un jeu avec le bouton « Ajouter ».",
        creation: "Aucune fiche en préparation.", produit: "Aucune fiche à relire.", publie: "Aucun jeu publié par ce circuit.", ecarte: "Aucun jeu écarté." },
      gestes: (x, tr, fiche) => tr ? [] : ({
        recu: [["vers-banque", "Banque"], ["vers-ecarte", "Écarter", true]],
        banque: [["preparer", "Préparer"], ["vers-ecarte", "Écarter", true]],
        creation: [["preparer", x.fiche ? "Relancer l’agent" : "Lancer l’agent"], ["vers-ecarte", "Écarter", true]],
        produit: [["publier", "Publier"], ["vers-ecarte", "Écarter", true]],
        publie: [...(fiche ? [] : [["apercu", "Aperçu"]]), ["annuler", "Annuler", true]],
        ecarte: [["vers-banque", "Remettre"]],
      })[x.etape] || [],
      fiche: (f) => `<div class="circ-jeu"><p class="note">${esc([f.kind, f.min && f.max ? `${f.min} à ${f.max} joueurs` : "", f.time, f.score === "high" ? "le plus de points gagne" : f.score === "low" ? "le moins de points gagne" : ""].filter(Boolean).join(" · "))}</p>
        ${f.quick ? `<p><b>${esc(f.quick)}</b></p>` : ""}${f.gear ? `<p><b>Matériel :</b> ${esc(f.gear)}</p>` : ""}
        <div class="fx-grille">${[["Mise en place", f.setup], ["Déroulement", f.play], ["Fin et points", f.end]].map(([h, v]) => `<article class="brief fx-carte"><h4>${h}</h4>${paras(v) || `<p class="manque">À compléter</p>`}</article>`).join("")}</div>
        ${f.tip ? `<p><b>Conseil :</b> ${esc(f.tip)}</p>` : ""}
        ${(f.sources || []).length ? `<p><b>Sources :</b> ${f.sources.map((s) => `<a class="lien" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.titre || s.url)}</a>`).join(" · ")}</p>` : ""}</div>`,
    },
  };
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-circ]"); if (b) { e.preventDefault(); gesteCircuit(b); } });
  $("#page").addEventListener("change", (e) => { const c = e.target.closest("[data-circ-coche]"); if (!c) return; const S = circ(c.dataset.app); if (c.checked) S.coches.add(c.dataset.circCoche); else S.coches.delete(c.dataset.circCoche); rendre(); });
  // Recherche par titre : on cache les lignes sans redessiner la page (le curseur reste dans le champ)
  $("#page").addEventListener("input", (e) => { const i = e.target.closest("[data-circ-cherche]"); if (!i) return; const S = circ(i.dataset.circCherche); S.cherche = i.value; const q = sansAccent(i.value);
    document.querySelectorAll(".circ-ligne[data-nom-circ]").forEach((l) => { l.hidden = !!q && !l.dataset.nomCirc.includes(q); }); });
  $("#page").addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-circ-form]"); if (!f) return; e.preventDefault();
    const k = f.dataset.circForm, C = CIRCUITS[k], S = circ(k), nom = $(`#circ-nom-${k}`).value.trim(), site = $(`#circ-site-${k}`).value.trim();
    if (!nom) return;
    const deja = [...C.deja, ...S.items.map((x) => x.nom)].find((n) => sansAccent(n) === sansAccent(nom));
    if (deja && !confirm(`« ${deja} » existe déjà. L’ajouter quand même ?`)) return;
    try { const d = await C.pont({ action: "ajouter", nom, site }); S.items.push(d.jeu); S.ajout = false; S.etape = "banque"; toast(`« ${nom} » est dans la banque.`); rendre(); }
    catch (er) { toast(er.message, true); }
  });
  // Opérations : la même structure pour toutes les apps (Francois, 16 décembre 2026) : cinq pastilles, toujours dans cet ordre.
  // Une pastille vide reste visible et dit pourquoi; l’app ouvre sur la première qui a quelque chose à faire.
  // Le catalogue du Fanion (les terrains) reste sa propre page, avec les mêmes pastilles en haut.
  // 16 décembre 2026 (Francois) : « Envois » et « Problèmes » séparés, « Idées » ajoutées; le catalogue porte le nom de son contenu
  // (Le Fanion : Terrains et Jeux; La Donne : Jeux; les autres : Catalogue)
  // Opérations (Francois, 16 décembre 2026) : Trouvailles fusionnées dans Idées, Textes ajoutés; Production regroupe le catalogue (Terrains, Jeux…) et les Sources
  const OPS_COMMUNES = [["envois", "Envoi"], ["problemes", "Problème"], ["idees", "Idée"], ["textes", "Texte"], ["animations", "Animation"]];
  // « Production » retirée : ses pastilles (Catalogue, Terrain, Jeu, Source) sont sur la même ligne que les autres (Francois, 18 décembre 2026)
  const opsDe = (k) => [...OPS_COMMUNES, ...prodDe(k)];
  const prodDe = (k) => [...(k === "fanion" ? [["catalogue", "Terrain"], ["jeux", "Jeu"]] : k === "donne" ? [["catalogue", "Jeu"]] : [["catalogue", "Catalogue"]]), ["sources", "Source"]];
  const ANCIENS_OPS = { trouvailles: ["idees"], production: ["catalogue"] };
  const OUVERTS = ["recue", "etudiee", "prevue"];
  const A_TRAITER = ["recu", "banque", "creation", "produit"];
  function donneesOps(k) {
    const d = etat.d || {}, C = CIRCUITS[k];
    if (!etat.crm && !etat.crmEnCours) { etat.crmEnCours = true; setTimeout(() => crmCharger().finally(() => { etat.crmEnCours = false; if (pageApp(etat.vue) || etat.vue === "terrains") rendre(); }), 0); }
    if (etat.trouv === undefined) setTimeout(chargerTrouvailles, 0);
    if (C && !circ(k).charge && !circ(k).en) setTimeout(() => chargerCircuit(k, C), 0);
    if (k === "fanion" && SRC.liste === null) setTimeout(chargerSources, 0);
    const trouv = (etat.trouv || []).filter((x) => x.app === k && !x.destination && trouvActive(x));
    const an = (((d.compte || {}).idees_animation) || []).filter((x) => x.app === k);
    const pbs = etat.crm ? problemesCrm().filter((p) => cleApp(p.app) === k && p.statut === "ouvert") : null;
    const cat = C ? (circ(k).charge ? circ(k).items.filter((x) => A_TRAITER.includes(x.etape)).length : null)
      : k === "fanion" ? (REP.charge && TERR.charge ? REP.clubs.filter((c) => A_TRAITER.includes(etapeTerr(c))).length + TERR.demandes.length : null) : 0;
    const ids = ((d.retour || {}).idees || []).filter((x) => lieuIdee(x) === k && OUVERTS.includes(x.statut));
    const qs = ids.filter((x) => x.type === "question"), idees = ids.filter((x) => x.type !== "question" && x.source !== "beta");
    const env = etat.crm ? envoisCrm().filter((e) => cleApp(e.app) === k && Date.now() - t(e.cree) < 30 * JOUR) : null;
    const jeux = k === "fanion" ? (((d.fanion || {}).demandes) || []) : [];
    const textes = (etat.trouv || []).filter((x) => x.destination === "texte" && x.app === k && ["recu", "banque", "creation", "produit"].includes(etapeTexte(x)));
    const cj = CIRC.fanionjeux, nbJeux = cj && cj.charge ? cj.items.filter((x) => ["recu", "creation", "produit"].includes(x.etape)).length : jeux.length;
    const nb = { catalogue: cat, jeux: nbJeux, envois: env ? env.length + (pbs ? pbs.length : 0) : null, problemes: qs.filter((x) => x.statut === "recue").length,
      idees: idees.filter((x) => x.statut === "recue").length + trouv.length, trouvailles: etat.trouv === undefined ? null : trouv.length, textes: etat.trouv === undefined ? null : textes.length,
      animations: an.filter((x) => !["publiee", "ecartee"].includes(ongletAnim(x.etape))).length, sources: k === "fanion" ? (SRC.liste ? SRC.liste.length : null) : 0 };
    nb.production = cat == null ? null : cat + nb.jeux; // les Sources sont une liste de réglages : hors du compte
    return { trouv, an, nb, qs, idees, jeux };
  }
  function choixOps(k, nb) {
    const deja = (etat.ops || {})[k];
    if (deja && ANCIENS_OPS[deja]) { const [o, sous] = ANCIENS_OPS[deja]; etat.ops[k] = o; if (sous) (etat.opsProd = etat.opsProd || {})[k] = sous; return o; }
    if (deja) return deja;
    // La première pastille qui a quelque chose à faire
    const p = opsDe(k).find(([x]) => x !== "envois" && !(k === "fanion" && x === "catalogue") && nb[x] > 0);
    return p ? p[0] : "envois";
  }
  const pillsOps = (k, o, nb) => `<div class="filtres" role="group" aria-label="Opérations de ${esc(nomApp[k] || k)}">${opsDe(k).map(([x, m]) => {
    const n = nb && nb[x] != null && !(k !== "fanion" && x === "sources") ? ` (${nb[x]})` : "";
    return k === "fanion" && x === "catalogue" // Terrain du Fanion : sa propre page, comme avant
      ? `<button class="filtre" type="button" data-vue="terrains" aria-pressed="${o === x}">${m}${n}</button>`
      : `<button class="filtre" type="button" data-ops="${x}" data-app="${esc(k)}" aria-pressed="${o === x}">${m}${n}</button>`; }).join("")}</div>`;
  // Les sous-pastilles de Production; Terrains du Fanion ouvre la page des terrains, comme avant
  const pillsProd = (k, o, nb) => `<div class="filtres" role="group" aria-label="Production de ${esc(nomApp[k] || k)}">${prodDe(k).map(([x, m]) => {
    const n = nb && nb[x] != null && !(k !== "fanion" && x === "sources") ? ` (${nb[x]})` : "";
    return k === "fanion" && x === "catalogue"
      ? `<button class="filtre" type="button" data-vue="terrains" aria-pressed="${o === x}">${m}${n}</button>`
      : `<button class="filtre" type="button" data-ops-prod="${x}" data-app="${esc(k)}" aria-pressed="${o === x}">${m}${n}</button>`; }).join("")}</div>`;
  function sectionOperations(k) {
    const { trouv, an, nb, qs, idees, jeux } = donneesOps(k), o0 = choixOps(k, nb), o = opsDe(k).some(([x]) => x === o0) && !(k === "fanion" && o0 === "catalogue") ? o0 : "envois";
    const sousProd = () => { const v = (etat.opsProd || {})[k]; if (prodDe(k).some(([x]) => x === v) && !(k === "fanion" && v === "catalogue")) return v;
      return k === "fanion" ? (nb.jeux > 0 ? "jeux" : "sources") : "catalogue"; };
    const d0 = etat.d || {};
    const corps = {
      catalogue: () => CIRCUITS[k] ? vueCircuit(k, CIRCUITS[k])
        : section("Catalogue", "Le contenu que l’équipe ajoute dans l’app : Reçu, Banque, Création, Produit, Publié, Écarté.", `<p class="vide">Aucun catalogue géré par la console pour cette app : son contenu ne passe pas encore par ce circuit.</p>`),
      jeux: () => vueCircuit("fanionjeux", CIRCUITS.fanionjeux), // la banque des jeux, comme les terrains (Francois, 17 décembre 2026)
      envois: () => opsEnvois(k) + sectionEnvoisEchec(k), // « Envoi en échec » déplacé de Problème vers Envoi (Francois, 16 décembre 2026)
      problemes: () => section("Problème", "Ce que les personnes signalent avec « ? Question ou problème ».", // fin de phrase retirée (Francois, 16 décembre 2026)
        liste(qs.map(ficheIdee), "Aucune question ni aucun problème ouvert pour cette app.")),
      idees: () => section("Idée", "Les idées envoyées avec l’ampoule « Une idée? » dans l’app, pas encore faites ni refusées. Toute la liste : Communication › Idée.",
        liste(idees.map(ficheIdee), "Aucune idée ouverte pour cette app.")) +
        section("Trouvaille", "Ce que vous avez repéré pour cette app (Communication › Trouvaille).",
        etat.trouv === undefined ? `<p class="charge">Lecture…</p>` : liste(trouv.map((x) => ficheTrouvaille(x)), "Aucune trouvaille à traiter pour cette app.")),
      textes: () => { const avant = etat.app; etat.app = k; try { return vueTextes(); } finally { etat.app = avant; } },
      production: () => { const sp = sousProd(); return pillsProd(k, sp, nb) + corps[sp](); },
      animations: () => { const avant = etat.app; etat.app = k; try { return vueContenu(d0); } finally { etat.app = avant; } },
      sources: () => k === "fanion" ? sectionSources()
        : section("Source", "Les sites consultés en premier pour les recherches de cette app.", `<p class="vide">Aucune source pour cette app.</p>`) /* Samuel est le guide du Fanion seulement (Francois, 16 décembre 2026) */,
    };
    return pillsOps(k, o, nb) + corps[o]();
  }
  function opsEnvois(k) {
    const env = etat.crm ? envoisCrm().filter((e) => cleApp(e.app) === k) : [], b = bilanEnvois(env.filter((e) => Date.now() - t(e.cree) < 30 * JOUR));
    return section("Envoi", "Les textos et courriels envoyés par l’app, avec la confirmation de l’opérateur. Seuls les 4 derniers chiffres du numéro sont gardés.",
      !etat.crm ? `<p class="charge">Lecture du journal…</p>` : chiffres([[b.total, "envois en 30 jours"], [b.livres, b.livres > 1 ? "livrés" : "livré"], [b.enRoute, "en route"], [b.echoues, "en échec"]]) +
        tableEnvois(env, "Aucun envoi noté pour cette app."));
  }
  // En haut de l’Aperçu : le statut de l’app et ce qui vous attend pour elle (tiré de À faire)
  function enBrefApp(d, k) {
    // Le statut se change ici, sur l’Aperçu de chaque app (« Statut des apps » quitte la page Applications, Francois, 12 décembre 2026)
    const st = statutsApps(d)[k], fiche = (((d.compte || {}).apps) || []).find((a) => cleApp(a.slug) === k);
    const expl = fiche ? (STATUTS_APP.find(([v]) => v === (fiche.statut || "")) || ["", "", ""])[2] : "";
    // Le statut est en pastilles sous le nom de l’app (en-tête de la page), plus ici (Francois, 13 décembre 2026)
    return fileTaches(d, k);
  }
  // Trois onglets sous « Brief » : Brief, Fonctionnalités, Feuille de route (demande de Francois, 12 décembre 2026).
  // Le brief et la feuille de route : propriétaire seulement (vérifié par le serveur). Les fonctionnalités : tous les comptes de la console.
  // Plus de bouton « Brief » en haut (Francois, 12 décembre 2026) : une seule rangée d’onglets sur chaque page d’app,
  // la page de l’app d’abord (Aperçu; Le Fanion : Résumé, Envois et problèmes, Sources de Samuel), puis ses documents.
  // Standard de Francois (12 décembre 2026) : Aperçu · Brief · Fonctionnalités · Feuille de route · Opérations, pour chaque app (Le Fanion compris)
  const docsApp = () => etat.role === "proprio" ? [["brief", "Brief"], ["fonctions", "Fonctionnalité"], ["feuille", "Feuille de route"], ["docs", "Document"]] /* « reçu » retiré (Francois, 18 décembre 2026) */ : [["fonctions", "Fonctionnalité"]];
  function ongletsApp(k, choisi) {
    const b = (attr, m, x) => `<button class="onglet-app" role="tab" type="button" ${attr} aria-selected="${choisi === x}">${m}</button>`;
    const word = etat.role === "proprio" ? `<button class="btn pale onglets-word" type="button" data-brief="word" data-k="${esc(k)}" title="Brief, fonctionnalités et feuille de route dans un seul fichier Word">Word</button>` : "";
    // « Télécharger en Word » au bout de la rangée d’onglets : brief, fonctionnalités et feuille de route dans un seul document (Francois, 12 décembre 2026)
    // Brief, Fonctionnalités et Feuille de route regroupés sous « Product management », en pastilles (Francois, 12 décembre 2026)
    const D = docsApp(), pm = D.some(([x]) => x === choisi);
    // « Actualiser » quitte cet onglet pour Outils › Engins (Francois, 13 décembre 2026); « Télécharger en Word » devient « Word »
    // « Word » descend sur la rangée des pastilles, à droite (Francois, 14 décembre 2026)
    const pastilles = pm ? `<div class="ligne-pastilles-pm"><div class="filtres pastilles-pm" role="group" aria-label="Product management">${D.map(([x, m]) => `<button class="filtre" type="button" data-aller="${k}/${x}" aria-pressed="${choisi === x}">${m}</button>`).join("")}</div>${word}</div>` : "";
    return `<div class="onglets-ligne"><div class="onglets-app" role="tablist" aria-label="Rubrique de ${esc(nomApp[k] || k)}">${b(`data-aller="${k}"`, "Aperçu", "apercu")}${b(`data-aller="${k}/${D[0][0]}"`, "Product management", pm ? choisi : "pm")}${b(`data-aller="${k}/programme-beta"`, "Bêta", "programme-beta")}${b(`data-aller="${k}/operations"`, "Opération", "operations")}</div></div>${pastilles}`;
  }
  function sectionBrief(k) {
    if (etat.briefOnglet === "operations") return ongletsApp(k, "operations") + sectionOperations(k);
    // Programme bêta : entre Product management et Opérations, filtré sur l’app de la page (Francois, 13 décembre 2026)
    if (etat.briefOnglet === "programme-beta") return ongletsApp(k, "programme-beta") + vueProgrammeBeta(etat.d || {}, k); // section « Avis » retirée de l’onglet Bêta (Francois, 17 décembre 2026)
    const O = docsApp();
    const o = O.some(([x]) => x === etat.briefOnglet) ? etat.briefOnglet : O[0][0];
    const onglets = ongletsApp(k, o);
    if (o === "fonctions") return onglets + sectionFonctions(k);
    const x = BRIEFS[k]; if (!x) setTimeout(() => chargerBrief(k), 0);
    if (!x || x.en) return onglets + `<p class="charge">Lecture du brief…</p>`;
    if (x.erreur) return onglets + section(o === "brief" ? "Brief" : "Feuille de route", "", `<p class="vide alerte">Le document n’a pas pu être lu : ${esc(x.erreur)} Rechargez la page pour réessayer.</p>`);
    if (o === "docs") return onglets + sectionDocuments(k, x);
    const f = x.fiche || {}, md = (d) => mdHtml(sansEntete(d, d === f.feuille));
    const note = "";
    const nomA = esc(nomApp[k] || k);
    if (o === "feuille") return onglets + note + (f.feuille
      ? ((r) => pageFx(k, "Feuille de route", `${nomA} : ce qui s’en vient, étape par étape. Dernière mise à jour : ${esc(jour(f.feuille.modifie))}.`, r.blocs, r.avant))(blocsDocument(sansEntete(f.feuille, true), true))
      : section("Feuille de route", "", `<p class="vide">La feuille de route de cette app n’est pas encore dans la console. Elle arrive quand vous cliquez « Actualiser » dans À décider (la ligne paraît quand un fichier a changé).</p>`));
    return onglets + note + (f.brief
      ? ((r) => pageFx(k, "Brief", `${nomA} : l’idée, pour qui, et comment on la bâtit. Dernière mise à jour : ${esc(jour(f.brief.modifie))}.`, r.blocs, r.avant))(blocsDocument(sansEntete(f.brief), false))
      : section("Brief", "", `<p class="vide">Le brief de cette app n’est pas encore dans la console. Il arrive quand vous cliquez « Actualiser » dans À décider (la ligne paraît quand un fichier a changé).</p>`));
  }
  // Brief, Feuille de route et Idées : même habit que Fonctionnalités (Francois, 14 décembre 2026) : bandeau à la couleur de l’app,
  // une tuile par partie, liens vers les parties, puis les parties en cartes. Le texte des documents ne change pas.
  function pageFx(k, titre, phrase, blocs, avant = "") {
    const aller = (b) => `data-fx-aller="${esc(b.id)}"`;
    return `<section class="section fx" data-fx-app="${esc(k)}">
      <header class="fx-tete"><h2>${esc(titre)}</h2><p>${phrase}</p>
        ${blocs.length ? `<div class="fx-etapes">${blocs.map((b) => `<button type="button" ${aller(b)}><b>${esc(b.nb)}</b><span>${esc(b.titre)}${b.court ? ` · ${esc(b.court)}` : ""}</span></button>`).join("")}</div>` : ""}</header>
      ${"" /* plus de rangée de liens sous les tuiles : les tuiles suffisent (Francois, 14 décembre 2026) */}
      ${avant}${blocs.map((b) => `<div class="fx-section" id="fx-${esc(b.id)}"><h3>${esc(b.titre)}</h3>${b.sous ? `<p class="sous">${b.sous}</p>` : ""}${b.html}</div>`).join("")}
    </section>`;
  }
  // Un document en parties « ## », chaque partie en cartes « ### »; le texte avant la première partie n’est pas montré
  function blocsDocument(texte, feuille) {
    const parts = String(texte || "").split(/\n(?=## )/), intro = /^## /.test(parts[0]) ? "" : parts.shift();
    const carte = (t, corps) => corps.trim() || t ? `<article class="brief fx-carte">${t ? `<h4>${esc(t)}</h4>` : ""}${mdHtml(corps)}</article>` : "";
    const blocs = parts.map((p, i) => {
      const [tete, ...reste] = p.split("\n"), brut = tete.replace(/^##\s+/, "").trim(), m = /^(\d{1,2})[.)]\s*(.+)$/.exec(brut);
      const corps = reste.join("\n"), sous = corps.split(/\n(?=### )/), debut = /^### /.test(sous[0]) ? "" : sous.shift();
      const items = (corps.match(/^\s*(?:[-*]|\d+[.)])\s+/gm) || []).length;
      const cartes = [carte("", debut || ""), ...sous.map((x) => { const [t, ...r] = x.split("\n"); return carte(t.replace(/^###\s+/, "").trim(), r.join("\n")); })].filter(Boolean);
      return { id: `p${i + 1}`, titre: m ? m[2] : brut, nb: feuille ? items : m ? m[1] : i + 1, court: feuille ? (items > 1 ? "points" : "point") : "",
        html: cartes.length > 1 ? `<div class="fx-pile">${cartes.join("")}</div>` : cartes.join("") };
    });
    return { blocs, avant: "" }; // plus de carte « En bref » (titre et date du document) : Francois, 14 décembre 2026
  }
  // « Idées et documents reçus » (Francois, 13 décembre 2026) : les autres fichiers .md du dossier de l’app, en lecture seule.
  // Ceux de Francois portent une date dans leur nom (ex. clubs-tournois-ligues-2026-12-12.md) et passent en tête.
  const DOC_LU = {};
  const dateNomDoc = (nom) => (/-(\d{4}-\d{2}-\d{2})\.md$/i.exec(nom) || [])[1] || "";
  const titreDoc = (d) => d.titre || (d.nom.replace(/\.md$/i, "").replace(/-\d{4}-\d{2}-\d{2}$/, "").replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase()));
  function sectionDocuments(k, x) {
    const l = x.documents || [], ouvert = etat.docOuvert && etat.docOuvert.k === k ? l.find((d) => d.nom === etat.docOuvert.nom) : null;
    if (ouvert) {
      const cle = `${k}/${ouvert.nom}`, lu = DOC_LU[cle];
      if (!lu) { DOC_LU[cle] = { en: true }; appel({ action: "brief.document", app: k, nom: ouvert.nom }).then((r) => { DOC_LU[cle] = { texte: r.document.texte }; }, (e) => { DOC_LU[cle] = { erreur: e.message }; }).finally(rendre); }
      const corps = !lu || lu.en ? `<p class="charge">Lecture…</p>` : lu.erreur ? `<p class="vide alerte">Le document n’a pas pu être lu : ${esc(lu.erreur)}</p>` : `<article class="brief">${mdHtml(lu.texte)}</article>`;
      return `<p><button class="lien" type="button" data-doc-fermer>← Retour</button></p>` +
        section(esc(titreDoc(ouvert)), `${dateNomDoc(ouvert.nom) ? "Envoyé par Francois · " : ""}${esc(ouvert.nom)} · ${esc(jour(ouvert.modifie))}.`, corps);
    }
    if (!l.length) return section("Document", "", `<p class="vide">Aucun document pour cette app.</p>`);
    const date = (d) => dateNomDoc(d.nom) || String(d.modifie || "").slice(0, 10);
    const tri = (a, b) => date(b).localeCompare(date(a)) || String(b.modifie).localeCompare(String(a.modifie));
    const deF = l.filter((d) => dateNomDoc(d.nom)).sort(tri), equipe = l.filter((d) => !dateNomDoc(d.nom)).sort(tri);
    const carte = (d) => `<article class="fx-theme fx-doc"><h4><button class="lien" type="button" data-doc-ouvrir="${esc(d.nom)}">${esc(titreDoc(d))}</button></h4><p class="note">${esc(d.nom)} · ${esc(jour(d.modifie))}</p><p><button class="btn pale" type="button" data-doc-ouvrir="${esc(d.nom)}">Lire</button></p></article>`;
    const blocs = [deF.length && { id: "francois", titre: "Envoyé par Francois", court: deF.length > 1 ? "idées" : "idée", nb: deF.length, html: `<div class="fx-grille">${deF.map(carte).join("")}</div>` },
      equipe.length && { id: "equipe", titre: "Document de l’équipe", court: equipe.length > 1 ? "documents" : "document", nb: equipe.length, html: `<div class="fx-grille">${equipe.map(carte).join("")}</div>` }].filter(Boolean);
    const der = [...l].sort((a, b) => String(b.modifie).localeCompare(String(a.modifie)))[0];
    return pageFx(k, "Document", `${esc(nomApp[k] || k)} : les idées et les documents du dossier de l’app. Plus récent : ${esc(jour(der.modifie))}.`, blocs);
  }
  // Les fichiers « produits/<app>/brief.md » et « feuille-de-route.md » d’un dossier choisi; tout le reste est ignoré
  function briefsDuDossier(fichiers) {
    const parApp = {}, inconnus = new Set();
    for (const f of fichiers) {
      // « Engins » (13 décembre 2026) : engins-reutilisables.md à la racine du dossier part avec les briefs, au même endroit privé
      if (/^[^/]+\/engins-reutilisables\.md$/.test(f.webkitRelativePath || "")) { parApp.engins = { brief: f }; continue; }
      // « Plateforme » (14 décembre 2026) : la liste de ce qui touche toutes les apps, tenue par la session My Prompt
      if (/^[^/]+\/plateforme-a-faire\.md$/.test(f.webkitRelativePath || "")) { parApp.plateforme = { brief: f }; continue; }
      // « Infra » (14 décembre 2026) : même format que la plateforme, tenu par la session My Prompt
      if (/^[^/]+\/infra-a-faire\.md$/.test(f.webkitRelativePath || "")) { parApp.infra = { brief: f }; continue; }
      const a = /(?:^|\/)produits\/([a-z]+)\/([a-z0-9][a-z0-9._-]{0,90}\.md)$/i.exec(f.webkitRelativePath || "");
      if (a && !/^(brief|feuille-de-route)\.md$/.test(a[2])) { if (pageApp(a[1])) ((parApp[a[1]] = parApp[a[1]] || {}).autres = parApp[a[1]].autres || []).push(f); continue; }
      const m = /(?:^|\/)produits\/([a-z]+)\/(brief|feuille-de-route)\.md$/.exec(f.webkitRelativePath || ""); if (!m) continue;
      if (!pageApp(m[1])) { inconnus.add(m[1]); continue; }
      (parApp[m[1]] = parApp[m[1]] || {})[m[2] === "brief" ? "brief" : "feuille"] = f;
    }
    return { parApp, inconnus: [...inconnus] };
  }
  // Un seul « Actualiser », dans La Vigie (Francois, 14 décembre 2026). Le navigateur garde l’accès au dossier
  // equipe-produit choisi (Chrome : « Autoriser à chaque visite »); la console compare alors les dates des fichiers au dernier envoi
  // et met une ligne dans « À faire » quand un brief a changé. Rien du dossier ne part sans le clic sur le bouton.
  // Seulement les briefs qui ont changé (Francois, 14 décembre 2026) : la console retient, dans ce navigateur, la date de chaque fichier
  // envoyé; une app part si un de ses fichiers est nouveau, changé ou retiré. Le premier envoi d’un navigateur envoie tout.
  const BASE_DOSSIER = "etabli-console", CLE_DERNIER = "console.briefs.dernier", CLE_FICHIERS = "console.briefs.fichiers";
  const relatif = (f) => String(f.webkitRelativePath || "").replace(/^[^/]+\//, "");
  const prefixeApp = (k) => k === "engins" ? "engins-reutilisables.md" : k === "plateforme" ? "plateforme-a-faire.md" : k === "infra" ? "infra-a-faire.md" : `produits/${k}/`;
  const envoyes = () => { try { return JSON.parse(localStorage.getItem(CLE_FICHIERS) || "{}"); } catch { return {}; } };
  const fichiersApp = (x) => [x.brief, x.feuille, ...(x.autres || [])].filter(Boolean);
  function appsChangees(parApp) {
    const vu = envoyes();
    return Object.keys(parApp).filter((k) => { const l = fichiersApp(parApp[k]), chemins = new Set(l.map(relatif));
      return l.some((f) => vu[relatif(f)] !== f.lastModified) || Object.keys(vu).some((c) => c.startsWith(prefixeApp(k)) && !chemins.has(c)); });
  }
  const nomsApps = (l) => l.map((k) => k === "engins" ? "Engin" : k === "plateforme" ? "Plateforme" : k === "infra" ? "Infra" : nomApp[k] || k).join(", ");
  let briefsApps = [];
  const idb = (mode, f) => new Promise((res, rej) => { const o = indexedDB.open(BASE_DOSSIER, 1); o.onupgradeneeded = () => o.result.createObjectStore("dossiers");
    o.onerror = () => rej(o.error); o.onsuccess = () => { let t, q; try { t = o.result.transaction("dossiers", mode); q = f(t.objectStore("dossiers")); } catch (e) { return rej(e); } t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }; });
  const dossierGarde = () => idb("readonly", (st) => st.get("equipe-produit")).catch(() => null);
  async function fichiersDuDossier(dir) {
    const l = [], prendre = async (h, chemin) => { const f = await h.getFile(); l.push({ name: f.name, lastModified: f.lastModified, webkitRelativePath: chemin, text: () => f.text() }); };
    for await (const [nom, h] of dir.entries()) {
      if (h.kind === "file" && ["engins-reutilisables.md", "plateforme-a-faire.md", "infra-a-faire.md"].includes(nom)) await prendre(h, `${dir.name}/${nom}`);
      if (h.kind === "directory" && nom === "produits") for await (const [app, ha] of h.entries()) if (ha.kind === "directory")
        for await (const [n, hf] of ha.entries()) if (hf.kind === "file" && /\.md$/i.test(n)) await prendre(hf, `${dir.name}/produits/${app}/${n}`);
    }
    return l;
  }
  const plusRecent = (fichiers) => Math.max(0, ...briefsFichiers(fichiers).map((f) => f.lastModified));
  const briefsFichiers = (fichiers) => { const { parApp } = briefsDuDossier(fichiers); return Object.values(parApp).flatMap((x) => [x.brief, x.feuille, ...(x.autres || [])].filter(Boolean)); };
  let briefsEtat = null; // null : pas vérifié; "change", "ajour", "autoriser" (accès à redonner), "aucun" (dossier jamais choisi)
  async function verifierBriefs() {
    if (briefsEtat !== null || etat.role !== "proprio") return; briefsEtat = "…";
    try {
      const dir = window.showDirectoryPicker && await dossierGarde();
      if (!dir) { briefsEtat = "aucun"; return; }
      if (await dir.queryPermission({ mode: "read" }) !== "granted") { briefsEtat = "autoriser"; return; }
      briefsApps = appsChangees(briefsDuDossier(await fichiersDuDossier(dir)).parApp); briefsEtat = briefsApps.length ? "change" : "ajour";
    } catch { briefsEtat = "aucun"; }
    if (["change", "autoriser"].includes(briefsEtat)) rendre();
  }
  async function choisirEtEnvoyerBriefs() {
    if (!window.showDirectoryPicker) {
      const champ = document.createElement("input"); champ.type = "file"; champ.webkitdirectory = true; champ.multiple = true;
      champ.addEventListener("change", () => envoyerBriefs([...champ.files])); return champ.click();
    }
    let dir = await dossierGarde();
    if (dir && await dir.requestPermission({ mode: "read" }) !== "granted") dir = null;
    if (!dir) { try { dir = await window.showDirectoryPicker({ id: "equipe-produit", mode: "read" }); } catch { return; } await idb("readwrite", (st) => st.put(dir, "equipe-produit")).catch(() => {}); }
    return envoyerBriefs(await fichiersDuDossier(dir));
  }
  // Les lignes du fichier : « - Quoi faire → Endroit » (l’endroit est un nom du menu, « Contenu › Textes » ou le nom d’une app).
  // « Fait » retire la ligne : la liste des lignes faites est gardée avec le fichier, dans le stockage privé (place « feuille » de sa fiche).
  const cleLigne = (t) => t.toLowerCase().replace(/\s+/g, " ").trim();
  // Étiquettes en fin de ligne (« [petit] », « [moyen] », « [session] ») : lues à part, jamais affichées dans le texte (14 décembre 2026)
  const etiquettes = (t) => [...String(t || "").matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].trim().toLowerCase());
  const sansEtiquettes = (t) => String(t || "").replace(/\s*\[[^\]]+\]/g, "").trim();
  function endroitPlateforme(mot) {
    const m = cleLigne(String(mot || "").split("›").pop()); if (!m) return "";
    const l = [...SECTIONS, ...OUTILS, ["engins", "Engin"], ["acces", "Accès"], ...Object.values(SOUS).flat(), ...Object.entries(nomApp)];
    const sing = (t) => t.replace(/(\p{L})[sx](?=\s|$)/gu, "$1"); // « toujours au singulier » (16 décembre 2026) : un brief qui dit encore « Automatisations » trouve « Automatisation »
    return (l.find(([, mot2]) => cleLigne(mot2) === m || sing(cleLigne(mot2)) === sing(m)) || [])[0] || "";
  }
  function lignesPlateforme(liste = "plateforme") {
    if (etat.role !== "proprio") return [];
    const x = BRIEFS[liste]; if (!x) { if (!x) BRIEFS[liste] = { en: true }; setTimeout(() => chargerBrief(liste).then(rendre), 0); return []; }
    const f = (x.fiche || {}).brief; if (!f) return [];
    let faits = []; try { faits = JSON.parse(((x.fiche || {}).feuille || {}).texte || "[]"); } catch { faits = []; }
    return String(f.texte).split(/\r?\n/).map((l) => /^\s*[-*]\s+(?:\[ \]\s+)?(.+)$/.exec(l)).filter(Boolean).map((m) => {
      const tags = etiquettes(m[1]), [quoi, ...reste] = m[1].split(/\s+(?:→|->)\s+/), ou = sansEtiquettes(reste.join(" → ").split(/\s+(?:→|->)\s+/).pop() || "");
      return { texte: sansEtiquettes(quoi), vue: endroitPlateforme(ou), ou, taille: tags.map(tailleDe).find(Boolean) || null, qui: tags.includes("session") ? "Une session" : "Francois", urgent: tags.includes("urgent") };
    }).filter((l) => l.texte && !faits.includes(cleLigne(l.texte)) && !prodFaite(liste, l.texte));
  }
  // « Produire » : une tâche que Claude a terminée (statut « faite ») quitte la liste toute seule (Francois, 19 décembre 2026)
  const PROD_NOTEES = new Set(); // tâches faites déjà notées dans le brief pendant cette visite
  let PROD = null; // la file « Produire » (console_production), lue par chargerProd
  const prodFaite = (liste, texte) => !!(PROD && PROD.taches || []).find((y) => y.statut === "faite" && y.liste === liste && cleLigne(y.tache) === cleLigne(texte));
  async function plateformeFait(texte, liste = "plateforme", discret = false) {
    const x = BRIEFS[liste] || {}, f = (x.fiche || {}).brief; if (!f) return;
    let faits = []; try { faits = JSON.parse(((x.fiche || {}).feuille || {}).texte || "[]"); } catch { faits = []; }
    const dans = new Set(String(f.texte).split(/\r?\n/).map((l) => cleLigne(sansEtiquettes(l.replace(/^\s*[-*]\s+(?:\[ \]\s+)?/, "").split(/\s+(?:→|->)\s+/)[0]))));
    faits = [...new Set([...faits.filter((t) => dans.has(t)), cleLigne(texte)])];
    const r = await appel({ action: "brief.envoyer", app: liste, docs: { feuille: { texte: JSON.stringify(faits), modifie: new Date().toISOString() } } });
    BRIEFS[liste] = { ...x, fiche: r.fiche }; rendre(); if (!discret) toast("C’est noté comme fait.");
  }
  $("#page").addEventListener("click", async (e) => { const b = e.target.closest("[data-plateforme-fait]"); if (!b) return; b.disabled = true;
    try { await plateformeFait(b.dataset.plateformeFait, b.dataset.liste || "plateforme"); } catch (err) { b.disabled = false; toast(err.message, true); } });
  async function envoyerBriefs(fichiers) {
    const { parApp, inconnus } = briefsDuDossier(fichiers);
    if (!Object.keys(parApp).length) return toast("Aucun brief trouvé dans ce dossier. Choisissez le dossier « equipe-produit ».", true);
    const apps = appsChangees(parApp);
    if (!apps.length) { briefsEtat = "ajour"; briefsApps = []; rendre(); return toast("Rien de nouveau : les briefs de la console sont à jour."); }
    const n = apps.reduce((s, k) => s + Object.keys(parApp[k]).filter((x) => x !== "autres").length + (parApp[k].autres || []).length, 0);
    if (!(await confirmer({ titre: "Actualiser la console ?", texte: `Changés : ${nomsApps(apps)} (${pl(n, "document", "documents")}). Ils quittent votre ordinateur pour le stockage privé de la console, lisible par vous seulement.${inconnus.length ? ` Sans page dans la console, donc laissés de côté : ${inconnus.join(", ")}.` : ""}`, bouton: "Envoyer" }))) return;
    const rates = [];
    for (const [i, k] of apps.entries()) {
      briefEnvoi = `Envoi… ${i + 1} sur ${apps.length}`; rendre();
      try {
        const docs = {}, { autres, ...principaux } = parApp[k], avant = BRIEFS[k] || {};
        for (const [s, f] of Object.entries(principaux)) docs[s] = { texte: (await f.text()) || "<!-- vide -->", modifie: new Date(f.lastModified).toISOString() };
        const fiche = Object.keys(docs).length ? (await appel({ action: "brief.envoyer", app: k, docs })).fiche : avant.fiche;
        // Les autres documents : la liste envoyée remplace celle de la console (un fichier retiré du dossier sort aussi)
        let documents = avant.documents;
        if (!["engins", "plateforme", "infra"].includes(k)) documents = (await appel({ action: "brief.documents", app: k, documents: await Promise.all((autres || []).map(async (f) => ({ nom: f.name, texte: await f.text(), modifie: new Date(f.lastModified).toISOString() }))) })).documents;
        BRIEFS[k] = { fiche, documents }; for (const c of Object.keys(DOC_LU)) if (c.startsWith(k + "/")) delete DOC_LU[c];
        const vu = envoyes(); for (const c of Object.keys(vu)) if (c.startsWith(prefixeApp(k))) delete vu[c];
        for (const f of fichiersApp(parApp[k])) vu[relatif(f)] = f.lastModified; localStorage.setItem(CLE_FICHIERS, JSON.stringify(vu));
      } catch (e) { rates.push(nomApp[k] || k); }
    }
    if (!rates.length) { localStorage.setItem(CLE_DERNIER, String(plusRecent(fichiers))); briefsEtat = "ajour"; briefsApps = []; }
    briefEnvoi = ""; rendre();
    toast(rates.length ? `Pas envoyés : ${rates.join(", ")}. Recommencez.` : `${pl(apps.length, "brief mis à jour", "briefs mis à jour")} : ${nomsApps(apps)}.`, !!rates.length);
  }
  $("#page").addEventListener("click", async (e) => {
    const dz = e.target.closest("[data-doc-ouvrir], [data-doc-fermer]");
    if (dz) { etat.docOuvert = dz.dataset.docOuvrir ? { k: etat.vue, nom: dz.dataset.docOuvrir } : null; rendre(); return window.scrollTo(0, 0); }
    const b = e.target.closest("[data-brief]"); if (!b) return;
    if (b.dataset.brief === "choisir") return choisirEtEnvoyerBriefs();
    const k = b.dataset.k;
    if (b.dataset.brief === "word") { try { b.disabled = true; await telechargerBriefWord(k); } catch (err) { toast("Le fichier Word n’a pas pu être créé.", true); } b.disabled = false; return; }
    if (!(await confirmer({ titre: "Retirer ce brief de la console ?", texte: `Le brief et la feuille de route (${nomApp[k] || k}) sortent de la console. Vos fichiers sur l’ordinateur ne changent pas.`, bouton: "Retirer" }))) return;
    try { await appel({ action: "brief.effacer", app: k }); BRIEFS[k] = { fiche: null }; toast("Brief retiré."); } catch (err) { toast(err.message, true); }
    rendre();
  });
  // Statut d’une app en pastilles : « En ligne » libère les envois vers la vraie app, donc il se confirme d’abord
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-statut-choix]"); if (!b || b.getAttribute("aria-pressed") === "true") return;
    const app = (((etat.d || {}).compte || {}).apps || []).find((a) => a.slug === b.dataset.statutChoix); if (!app) return;
    const v = b.dataset.v || null, mot = (STATUTS_APP.find(([x]) => x === (v || "")) || ["", "?"])[1];
    if (!v && !(await confirmer({ titre: `Mettre ${app.nom} « En ligne » ?`, texte: "Les nouveautés pourront alors partir vers la vraie app, une à une, sur « publie ». Le × sur le bouton « App » disparaît.", bouton: "Publier" }))) return;
    b.disabled = true;
    try { await pontApp("compte", { action: "statut_app", slug: app.slug, statut: v }); app.statut = v; toast(`${app.nom} : ${mot}.`); } catch (err) { toast(err.message, true); }
    rendre();
  });
  // Statut d’une app : le choix (liste Applications et page de l’app) l’enregistre dans le compte commun
  $("#page").addEventListener("change", async (e) => {
    const sel = e.target.closest("select[data-statut-app]"); if (!sel) return;
    const app = (((etat.d || {}).compte || {}).apps || []).find((a) => a.slug === sel.dataset.statutApp); if (!app) return;
    const v = sel.value || null; sel.disabled = true;
    try {
      await pontApp("compte", { action: "statut_app", slug: app.slug, statut: v });
      app.statut = v; toast(`${app.nom} : ${(STATUTS_APP.find(([x]) => x === (v || "")) || ["", "?"])[1]}.`);
    } catch (err) { toast(err.message, true); }
    rendre();
  });
  // Onglets d’une page d’app : Résumé et Brief (Le Fanion a les siens, avec Brief à la fin)
  // Une app sans données propres dans la console : ses personnes (comptes HoldingAI qui l'ont ouverte) et son statut
  function vueAppCompte(d, app) {
    const c = d.compte || {}, fiche = (c.apps || []).find((a) => cleApp(a.slug) === app);
    const gens = (c.comptes || []).map((x) => ({ x, v: (x.apps || []).find((a) => cleApp(a.app) === app) })).filter((g) => g.v)
      .sort((a, b) => t(b.v.derniere) - t(a.v.derniere));
    return bandeauErreur(c, "Compte L’Établi") +
      `<section class="section app-entete"><h2>${esc(nomApp[app])}</h2>${fiche ? `<p class="sous">${fiche.adresse ? `<a href="${esc(fiche.adresse)}" target="_blank" rel="noopener">${esc(fiche.adresse.replace(/^https:\/\//, ""))}</a>` : ""}${fiche.personnage ? ` · avec ${esc(fiche.personnage)}` : ""} · ${BETAS[app] ? "en bêta" : (MOT_STATUT[fiche.statut] || MOT_STATUT.enligne)[0].toLowerCase()}</p>` : ""}
        ${chiffres([[gens.length, gens.length > 1 ? "personnes l'ont ouverte" : "personne l'a ouverte"], [gens.filter((g) => Date.now() - t(g.v.premiere) < 7 * JOUR).length, "nouvelles depuis 7 jours"],
          [gens.filter((g) => Date.now() - t(g.v.derniere) < 7 * JOUR).length, "actives depuis 7 jours"]])}
        </section>` +
      section("Personne", "Les comptes L’Établi qui ont ouvert l'app. Ses données propres ne sont pas encore lues par la console.",
        table([{ t: "Personne" }, { t: "Première visite" }, { t: "Dernière visite" }, { t: "Autre app" }],
          gens.map(({ x, v }) => [`<span class="nom">${esc(x.nom || "Sans nom")}</span><small>${esc(tel(x.cellulaire))}</small>`, esc(jour(v.premiere)), esc(ilYA(v.derniere)),
            pucesApps((x.apps || []).filter((a) => cleApp(a.app) !== app))]),
          "Personne n'a encore ouvert l'app."));
  }
  function vueReception() {
    return `<section class="section app-entete"><h2>Réception IA</h2><p class="sous">La réceptionniste IA des PME de services · pas encore en ligne</p></section>` +
      section("Pas encore branchée", "",
        `<p class="note">Réception IA a ses propres comptes (une personne par établissement), sans compte L’Établi : elle n'apparaît donc ni dans Comptes ni dans Viralité.
        Ses établissements, forfaits et conversations seront lus ici quand le pont de la console sera installé dans sa base (projet Supabase « Réception IA »).
        D'ici là, sa console d'équipe est la page /admin de l'app.</p>`);
  }
  function vueSeuil(d) {
    const x = d.seuilvoute || {}, rs = x.seuil || [];
    return bandeauErreur(x, "Le Seuil") +
      `<section class="section">${chiffres([[rs.length, rs.length > 1 ? "personnes avec un compte" : "personne avec un compte"], ((n) => [n, `${n > 1 ? "actives" : "active"} depuis 7 jours`])(rs.filter((r) => Date.now() - t(r.maj) < 7 * JOUR).length), [rs.reduce((s, r) => s + (Number(r.reponses) || 0), 0), "réponses enregistrées"], [rs.reduce((s, r) => s + (Number(r.rappels) || 0), 0), "rappels prévus"]])}</section>` +
      section("Personne", "Le Seuil est gratuit et le compte y est facultatif : on ne voit ici que les personnes qui gardent leurs réponses dans leur compte L’Établi. Le contenu des réponses n'est pas affiché.",
        table([{ t: "Personne" }, { t: "Réponses", n: 1 }, { t: "Rappels", n: 1 }, { t: "Dernière mise à jour" }],
          rs.map((r) => [cellPersonne(d, r.uid), r.reponses, r.rappels, esc(ilYA(r.maj))]),
          "Personne ne garde encore ses réponses dans un compte."));
  }
  function vueVoute(d) {
    const x = d.seuilvoute || {}, vs = x.voute || [];
    const ko = (n) => n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
    return bandeauErreur(x, "La Voûte") +
      `<section class="section">${chiffres([[vs.length, vs.length > 1 ? "voûtes gardées dans un compte" : "voûte gardée dans un compte"], ((n) => [n, `${n > 1 ? "mises" : "mise"} à jour depuis 30 jours`])(vs.filter((v) => Date.now() - t(v.maj) < 30 * JOUR).length), [ko(vs.reduce((s, v) => s + (Number(v.taille) || 0), 0)) || "0 Ko", "au total"]])}</section>` +
      section("Voûte", "Chaque voûte est chiffrée sur l'appareil de la personne. La console voit seulement sa taille et sa date : ni L’Établi ni la console ne peuvent l'ouvrir.",
        table([{ t: "Personne" }, { t: "Taille", n: 1 }, { t: "Envoyée de" }, { t: "Dernière copie" }],
          vs.map((v) => [cellPersonne(d, v.uid), esc(ko(v.taille)), esc(v.appareil || ""), esc(ilYA(v.maj))]),
          "Aucune voûte gardée dans un compte pour l'instant."));
  }
  // ---------- coûts : frais fixes mensuels + coûts de l'API Claude, tout en dollars canadiens
  // Taux utilisé pour les services facturés en $ US : taux du marché (≈ 1,37) + ≈ 2,5 % de frais de la carte.
  const TAUX = 1.40;
  // Défini avant FRAIS_FIXES, qui s’en sert dès le chargement (sinon la console ne démarre pas)
  const cad = (n) => new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  // Frais fixes en $ US par mois. À tenir à jour quand un forfait, un projet ou un domaine change.
  // Supabase : nombre de projets actifs de l’organisation, compté à la main (Supabase › Projects). Tous sont facturés, même ceux
  // qui ne sont pas des apps de L’Établi : la facture est commune. 26 projets le 14 décembre 2026 (10 $ US par projet de plus).
  const PROJETS_SUPABASE = 26, PROJETS_COMPTES_LE = "14 déc. 2026";
  const FRAIS_FIXES = [
    { poste: `Supabase Pro (${PROJETS_SUPABASE} projets)`, detail: `${cad(25 * TAUX)} + ${PROJETS_SUPABASE} projets × ${cad(10 * TAUX)} − ${cad(10 * TAUX)} de crédit · toute l’organisation, compté le ${PROJETS_COMPTES_LE} : à tenir à jour`, usd: 25 + PROJETS_SUPABASE * 10 - 10 },
    { poste: "Claude Pro", detail: "abonnement pour le développement", usd: 20 },
    // Domaines (liste de Francois, 15 décembre 2026) : 25 domaines actifs, sites au forfait gratuit. Les noms ne sont pas écrits ici (dépôt public).
    // Aucun prix inventé : usd null = « à lire dans Cloudflare », hors du total tant que le chiffre n’est pas connu.
    { poste: "Domaines (22 renouvelés)", detail: "frais d’enregistrement annuels, à lire dans Cloudflare › Domain Registration (ou les factures Cloudflare) · 25 domaines en tout : 3 ne sont pas comptés, renouvellement automatique désactivé (le domaine de l’ancien nom et 2 doublons, gardés jusqu’à leur expiration)", usd: null }, // 2 doublons coupés par Francois le 15 décembre 2026
    { poste: "Cloudflare, sites", detail: "forfait de site gratuit (Free Website) pour les 25 domaines", usd: 0 },
    { poste: "GitHub", detail: "forfait gratuit, 2 000 minutes d'Actions par mois", usd: 0 },
  ];
  const PRIX_COMMIS_MOIS = 19.99 / 12, STRIPE_MOIS = (19.99 * 0.029 + 0.30) / 12; // en $ CA
  const cadUsd = (usd) => cad(usd * TAUX);
  const usd = cadUsd; // les autres onglets (Plumeau, Tiroir) affichent aussi en $ CA
  const MOIS = 365 / 12 / 30; // ramène 30 jours à un mois moyen
  const NOMS_FONCTIONS = { rosalie: "Catherine (questions)", "photo-produit": "Photo d'un produit", facture: "Lecture de facture", circulaires: "Circulaires (lecture commune)", colette: "Edda (questions)", ajouter: "Le Plumeau : lecture d'un lien", classer: "Le Plumeau : classement des liens", suggerer: "Le Plumeau : sites semblables" };
  const ORDRE_APPS = ["echange", "gousset", "pourquoi", "commis", "fanion", "seuil", "plumeau", "vestibule", "tiroir", "voute", "donne", "nostalgie", "escale", "debours", "coupdemain", "remise", "bobine", "accord", "holdingai"];
  const NOM_FRAIS = { holdingai: "Compte L’Établi", nostalgie: "La Nostalgie" };
  function sectionFrais() {
    const f = etat.factures;
    if (!f) { factures(); return section("Coût variable par app", "", `<p class="charge">Lecture des factures…</p>`); }
    if (f.erreur) return section("Coût variable par app", "", `<p class="vide">Les factures n'ont pas pu être lues (${esc(f.erreur)}). <button class="lien" data-factures>Réessayer</button></p>`);
    const { a, tw, st, lignes, somme } = calculFrais(f);
    const manque = [!a.pret && "Anthropic", !tw.pret && "Twilio", !st.pret && "Stripe"].filter(Boolean);
    const cellule = (pret, v) => (pret ? esc(cad(v)) : `<span class="gris">—</span>`);
    const rangs = [...lignes.entries()].filter(([k, l]) => ORDRE_APPS.includes(k) || l.claude + l.textos + l.stripe > 0.004)
      .map(([k, l]) => [k === "autre" ? `<span class="nom">Commun ou non attribué</span><small>numéros loués, clés sans nom d'app, paiements sans description</small>` : k === "holdingai" ? `<span class="nom">Compte L’Établi</span><small>textos de connexion</small>` : puce(k),
        cellule(a.pret, l.claude), cellule(tw.pret, l.textos), cellule(st.pret, l.stripe), `<b>${esc(cad(l.claude + l.textos + l.stripe))}</b>`, st.pret && l.ventes ? esc(cad(l.ventes)) : ""]);
    rangs.push([`<span class="nom">Total</span>`, cellule(a.pret, somme("claude")), cellule(tw.pret, somme("textos")), cellule(st.pret, somme("stripe")), `<b>${esc(cad(somme("claude") + somme("textos") + somme("stripe")))}</b>`, st.pret ? esc(cad(somme("ventes"))) : ""]);
    return finFrais(f, a, tw, st, manque, rangs);
  }
  // Frais variables et ventes des 30 derniers jours, par app, en $ CA (factures Anthropic, Twilio, Stripe). Sert à Coûts et au Sommaire.
  function calculFrais(f) {
    const a = f.anthropic || {}, tw = f.twilio || {}, st = f.stripe || {};
    const enCad = (montant, devise) => (String(devise || "cad").toLowerCase() === "usd" ? montant * TAUX : montant);
    const lignes = new Map([...ORDRE_APPS, "autre"].map((k) => [k, { claude: 0, textos: 0, stripe: 0, ventes: 0 }]));
    const ajouter = (app, cle, cadMontant) => { const l = lignes.get(app && lignes.has(app) ? app : "autre"); l[cle] += cadMontant; };
    if (a.pret) for (const c of a.cles || []) ajouter(c.app, "claude", c.usd * TAUX);
    if (tw.pret) {
      // Verify : partagé selon les tentatives de chaque service; textos directs : selon le nombre envoyé par chaque numéro
      let attribue = 0;
      for (const v of tw.verify || []) { ajouter(v.app, "textos", v.usd * TAUX); attribue += v.usd; }
      const smsUsd = (tw.categories || []).filter((c) => /^(sms|mms)/.test(c.cle)).reduce((s, c) => s + c.usd, 0);
      const nbTextos = (tw.textos || []).reduce((s, x) => s + x.nombre, 0);
      for (const x of tw.textos || []) { const part = nbTextos ? smsUsd * x.nombre / nbTextos : 0; ajouter(x.app, "textos", part * TAUX); attribue += part; }
      ajouter(null, "textos", Math.max(0, (tw.total_usd || 0) - attribue) * TAUX); // numéros loués, autres services
    }
    if (st.pret) for (const [app, x] of Object.entries(st.par_app || {})) { ajouter(app === "inconnue" ? null : app, "stripe", enCad(x.frais, st.devise)); ajouter(app === "inconnue" ? null : app, "ventes", enCad(x.ventes, st.devise)); }
    const somme = (k) => [...lignes.values()].reduce((s, l) => s + l[k], 0);
    etat.fraisVariables = { total: somme("claude") + somme("textos") + somme("stripe"), claude: a.pret ? somme("claude") : null }; // $ CA, pour les chiffres du haut
    return { a, tw, st, lignes, somme };
  }
  function finFrais(f, a, tw, st, manque, rangs) {
    const aide = manque.length ? `<div class="bandeau"><b>À brancher : ${esc(manque.join(", "))}.</b> Chaque source se branche avec une clé de lecture, ajoutée dans Supabase, projet « L’Établi – Console et Commis », Edge Functions, Secrets. La clé reste sur le serveur : la console ne reçoit que les montants.<ol>
      ${!a.pret ? `<li><b>Anthropic</b> : dans la console Anthropic, Settings, Admin keys, créez une clé d'administration. Secret <b>ANTHROPIC_ADMIN_KEY</b>. Le nom de chaque clé API doit contenir le nom de son app (ex. « Le Gousset ») pour que le coût soit classé.</li>` : ""}
      ${!tw.pret ? `<li><b>Twilio</b> : dans Twilio, Account, API keys &amp; tokens, créez une clé API (restreinte en lecture si offert). Secrets <b>TWILIO_ACCOUNT_SID</b>, <b>TWILIO_API_KEY</b> et <b>TWILIO_API_SECRET</b>. Les services Verify et les numéros doivent porter le nom de leur app.</li>` : ""}
      ${!st.pret ? `<li><b>Stripe</b> : dans Stripe, Développeurs, Clés API, créez une clé restreinte avec la lecture de « Balance » et de « Charges ». Secret <b>STRIPE_CLE_LECTURE</b>.</li>` : ""}
      </ol>Touchez ensuite « Relire la facturation ».</div>` : "";
    const erreurs = [["Anthropic", a], ["Twilio", tw], ["Stripe", st]].filter(([, x]) => x.erreur).map(([n, x]) => `<p class="note alerte">${esc(n)} : ${esc(x.erreur)}</p>`).join("");
    const clesSansApp = (a.cles || []).filter((c) => !c.app && c.usd > 0.001);
    return section("Coût variable par app, 30 derniers jours", `Lus directement dans les factures d'Anthropic (Claude), de Twilio (textos) et de Stripe (frais de paiement), en dollars canadiens au taux de ${TAUX.toFixed(2).replace(".", ",")}. ${f.lu ? `Lu ${esc(moment(f.lu))}.` : ""} <button class="lien" data-factures="1">Relire</button>`,
      aide + erreurs + table([{ t: "App" }, { t: "Claude", n: 1 }, { t: "Twilio", n: 1 }, { t: "Frais Stripe", n: 1 }, { t: "Total", n: 1 }, { t: "Ventes", n: 1 }], rangs, "") +
      (clesSansApp.length ? `<p class="note">Clés Claude sans nom d'app : ${clesSansApp.map((c) => `${esc(c.nom)} (${esc(cad(c.usd * TAUX))})`).join(", ")}. Renommez-les dans la console Anthropic pour les classer.</p>` : ""));
  }
  function vueCouts(d) {
    const tous = d.couts || [], j30 = tous.filter((c) => Date.now() - t(c.cree) < 30 * JOUR);
    const somme = (l) => l.reduce((s, c) => s + Number(c.cout_usd || 0), 0) * MOIS; // $ US par mois
    const grouper = (l, cle) => { const m = new Map(); for (const c of l) { const k = c[cle] || ""; if (!m.has(k)) m.set(k, []); m.get(k).push(c); } return [...m.entries()]; };
    const foyers = new Map(((d.commis && d.commis.foyers) || []).map((f) => [f.id, f.nom]));
    const parFoyer = grouper(j30.filter((c) => c.foyer_id), "foyer_id").map(([id, l]) => ({ id, l, n: somme(l) })).sort((a, b) => b.n - a.n);
    // Les circulaires sont lues une fois pour toute l'app (foyer vide) : leur coût est réparti entre les foyers actifs
    const actifs = ((d.commis && d.commis.foyers) || []).filter((f) => ["essai", "paye"].includes(forfaitCommis(f).cle)).length || parFoyer.length || 1;
    const commun = somme(j30.filter((c) => !c.foyer_id && (c.app || "commis") === "commis"));
    const parFoyerMoyen = parFoyer.length ? parFoyer.reduce((s, x) => s + x.n, 0) / parFoyer.length : 0; // $ US par mois, sans les circulaires
    const parApp = grouper(j30, "app").map(([a, l]) => ({ a: a || "commis", l, n: somme(l) })).sort((x, y) => y.n - x.n);
    const fixes = FRAIS_FIXES.reduce((s, f) => s + (f.usd || 0), 0), ia = somme(j30);

    // Seuil de rentabilité de Le Commis : ce que laisse un foyer chaque mois, après Stripe et son coût d'IA
    const laisse = PRIX_COMMIS_MOIS - STRIPE_MOIS - parFoyerMoyen * TAUX;
    const seuil = laisse > 0 ? Math.ceil(((fixes + commun) * TAUX) / laisse) : null;

    const haut = sectionFrais(), fv = etat.fraisVariables; // les factures, quand elles sont lues, remplacent la mesure faite dans les apps
    return `<section class="section">${chiffres([[fv ? cad(fixes * TAUX + fv.total) : cadUsd(fixes + ia), "par mois, tout compris"], [cadUsd(fixes), "frais fixes par mois"], [fv ? cad(fv.total) : cadUsd(ia), fv ? "frais variables, 30 derniers jours" : "Claude à l'utilisation, par mois"]])}</section>` /* tuile « foyers pour que Le Commis couvre tout » retirée (Francois, 12 décembre 2026) */ + haut +
      sectionPlafondIA() +
      section("Coût fixe mensuel", `Montants en dollars canadiens, au taux de ${TAUX.toFixed(2).replace(".", ",")} $ CA pour 1 $ US (frais de carte compris). Ils servent à toutes les apps.`,
        table([{ t: "Poste" }, { t: "Détail" }, { t: "Par mois", n: 1 }],
          [...FRAIS_FIXES.map((f) => [`<span class="nom">${esc(f.poste)}</span>`, esc(f.detail), f.usd == null ? `<span class="gris">à lire dans Cloudflare</span>` : esc(cadUsd(f.usd))]),
            [`<span class="nom">Total fixe connu</span>${FRAIS_FIXES.some((f) => f.usd == null) ? "<small>sans les frais annuels des domaines</small>" : ""}`, "", `<b>${esc(cadUsd(fixes))}</b>`]], "")) +
      section("Le Commis : ce que laisse un foyer chaque mois", "L'abonnement de 19,99 $ par an, ramené au mois, moins les frais Stripe et le coût d'IA moyen d'un foyer.",
        table([{ t: "" }, { t: "Par mois", n: 1 }],
          [["Abonnement (19,99 $ ÷ 12)", esc(cad(PRIX_COMMIS_MOIS))], ["Frais Stripe", esc("− " + cad(STRIPE_MOIS))],
            ["Claude, moyenne par foyer actif", esc("− " + cadUsd(parFoyerMoyen))], [`<span class="nom">Il reste</span>`, `<b>${esc(cad(laisse))}</b>`],
            ["Frais à couvrir (fixes + circulaires)", esc(cadUsd(fixes + commun))],
            [`<span class="nom">Foyers payants nécessaires</span>`, `<b>${seuil ?? "—"}</b>`]], "")) +
      section("Claude par app, par mois", "Calculé sur les 30 derniers jours. Le Plumeau est gratuit : son coût se compare à zéro revenu.",
        table([{ t: "App" }, { t: "Appels", n: 1 }, { t: "Par mois", n: 1 }],
          parApp.map(({ a, l, n }) => [puce(a), l.length, esc(cadUsd(n))]), "Aucun appel noté pour l'instant.")) +
      section("Claude par fonction, par mois", "Calculé sur les 30 derniers jours avec les tarifs publiés d'Anthropic. Une recherche web coûte environ 0,014 $.",
        table([{ t: "Fonction" }, { t: "Modèle" }, { t: "Appels", n: 1 }, { t: "Jetons entrée", n: 1 }, { t: "Jetons sortie", n: 1 }, { t: "Recherches", n: 1 }, { t: "Par mois", n: 1 }, { t: "Par appel", n: 1 }],
          grouper(j30, "fonction").map(([f, l]) => ({ f, l, n: somme(l) })).sort((a, b) => b.n - a.n).map(({ f, l, n }) => [
            `<span class="nom">${esc(NOMS_FONCTIONS[f] || f)}</span>`, esc([...new Set(l.map((c) => c.modele.replace("claude-", "")))].join(", ")), l.length,
            l.reduce((s, c) => s + c.entree, 0).toLocaleString("fr-CA"), l.reduce((s, c) => s + c.sortie, 0).toLocaleString("fr-CA"), l.reduce((s, c) => s + c.recherches, 0), esc(cadUsd(n)),
            esc(new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 4, maximumFractionDigits: 4 }).format((n / MOIS / l.length) * TAUX))]),
          "Aucun appel noté pour l'instant. Chaque appel à Claude s'inscrira ici.")) +
      section("Le Commis : Claude par foyer, par mois", `Comparez au prix de l'abonnement : ${cad(PRIX_COMMIS_MOIS)} par mois. La lecture commune des circulaires (${cadUsd(commun)} par mois) est partagée entre les ${actifs} foyer${actifs > 1 ? "s" : ""} actif${actifs > 1 ? "s" : ""} : ${cadUsd(commun / actifs)} chacun, ajouté ci-dessous.`,
        table([{ t: "Foyer" }, { t: "Appels", n: 1 }, { t: "Par mois", n: 1 }, { t: "Le plus coûteux" }],
          parFoyer.map(({ id, l, n }) => {
            const pire = grouper(l, "fonction").map(([f, x]) => [f, somme(x)]).sort((a, b) => b[1] - a[1])[0];
            return [`<span class="nom">${esc(foyers.get(id) || "Foyer retiré")}</span>`, l.length, esc(cadUsd(n + commun / actifs)), esc(pire ? `${NOMS_FONCTIONS[pire[0]] || pire[0]} (${cadUsd(pire[1])})` : "")];
          }), "Aucun foyer n'a encore utilisé l'IA."));
  }
  // ---------- CRM : une fiche par personne (clients des apps et prospects), notes, tâches, courriels, import
  const TYPES_CRM = { client: "Client", prospect: "Prospect", partenaire: "Partenaire", testeur: "Testeur", media: "Média", autre: "Autre" };
  // Statut affiché (8 décembre 2026, demande de Francois) : Équipe et Essai ne comptent pas dans les chiffres ni dans « Tous »
  const STATUTS_CRM = { equipe: ["Équipe", "neutre"], essai: ["Essai", "neutre"], payant: ["Payant", ""], inscrit: ["Inscrit", "attente"], client: ["Client", ""] };
  const horsCompte = (p) => p.statut === "equipe" || p.statut === "essai";
  // Étapes de vente (brief du 7 décembre 2026) : À contacter → Échange commencé → Démo → Proposition → Gagné / Perdu
  const ETAPES_CRM = [["a_contacter", "À contacter"], ["echange", "Échange commencé"], ["demo", "Démo"], ["proposition", "Proposition"], ["gagne", "Gagné"], ["perdu", "Perdu"]];
  const ETAPES_OUVERTES = ["a_contacter", "echange", "demo", "proposition"];
  const NOM_ETAPE = { ...Object.fromEntries(ETAPES_CRM), contacte: "Échange commencé", interesse: "Démo", converti: "Gagné" };
  const tamponEtape = (e) => `<span class="tampon ${e === "perdu" ? "refus" : e === "gagne" ? "" : "attente"}">${esc(NOM_ETAPE[e] || e)}</span>`;
  const GENRES_ORG = { club: "Club de golf", partenaire: "Partenaire", media: "Média", autre: "Autre" };
  // Journal des envois des apps (journal-envois) et problèmes ouverts quand un envoi échoue
  const STATUT_ENVOI = { envoye: ["Envoyé", "attente"], livre: ["Livré", ""], echoue: ["Échoué", "refus"], simule: ["Essai", "neutre"] };
  const tamponEnvoi = (s) => { const [m, c] = STATUT_ENVOI[s] || [s, "neutre"]; return `<span class="tampon ${c}">${esc(m)}</span>`; };
  const envoisCrm = () => (etat.crm || {}).envois || [];
  const problemesCrm = () => (etat.crm || {}).problemes || [];
  const essai = (x) => (x.simule ? ` <span class="tampon neutre">Essai</span>` : "");
  function bilanEnvois(l) {
    const vrais = l.filter((e) => !e.simule), n = (s) => vrais.filter((e) => e.statut === s).length;
    const partis = vrais.length - n("echoue");
    return { total: vrais.length, livres: n("livre"), echoues: n("echoue"), enRoute: n("envoye"), taux: vrais.length ? Math.round((partis / vrais.length) * 100) : null, essais: l.length - vrais.length };
  }
  function tableEnvois(l, vide) {
    return table([{ t: "Quand" }, { t: "App" }, { t: "Envoi" }, { t: "Numéro" }, { t: "Statut" }, { t: "Détail" }],
      l.slice(0, 300).map((e) => [esc(moment(e.cree)), puce(cleApp(e.app)),
        `${e.sorte === "invitation" ? "Invitation" : "Texto"}${essai(e)}<small>${esc([e.offre ? `invitation ${e.offre}` : "", e.groupe ? `groupe ${e.groupe}` : ""].filter(Boolean).join(" · "))}</small>`,
        `<span class="mono">•••${esc(e.dest)}</span>`, tamponEnvoi(e.statut), esc(e.raison || (e.statut === "livre" && e.maj ? `confirmé ${moment(e.maj)}` : ""))]),
      vide);
  }
  const APPS_CRM = ["echange", "gousset", "pourquoi", "commis", "fanion", "seuil", "plumeau", "vestibule", "tiroir", "voute", "donne", "nostalgie", "escale", "debours", "coupdemain", "remise", "bobine", "accord"];
  const EXPEDITEURS_CRM = ["bonjour@letabli.ai", "bonjour@lecommis.ai", "bonjour@fanion.ai"];
  const cellCrm = (v) => { const b = String(v || "").trim(), x = b.replace(/\D/g, ""); if (!x) return null;
    return b.startsWith("+") && x.length >= 8 ? "+" + x : x.length === 10 ? "+1" + x : x.length === 11 && x[0] === "1" ? "+" + x : null; };
  const mailCrm = (v) => (String(v || "").trim().toLowerCase() || null);
  const aujourdHui = () => new Date().toLocaleDateString("en-CA"); // AAAA-MM-JJ, heure locale

  async function crm(corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw Object.assign(new Error("Connexion requise."), { code: 401 });
    const r = await fetch(`${URL_SB}/functions/v1/console-crm`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erreur || `Erreur ${r.status}`), { code: r.status });
    return d;
  }
  async function crmCharger() {
    try { etat.crm = await crm({ action: "tout" }); etat.crmErreur = null; }
    catch (e) { etat.crmErreur = e.message; etat.crm = etat.crm || { contacts: [], notes: [], taches: [] }; }
    if (etat.d) rendre();
  }

  // Réunit les fiches du CRM et les personnes inscrites dans les apps (même compte HoldingAI, même cellulaire ou même courriel)
  function personnesCrm(d) {
    const x = etat.crm || { contacts: [] };
    const gens = [], parUid = new Map(), parCell = new Map(), parMail = new Map();
    // L’équipe : les personnes qui ont accès à la console (courriel de connexion)
    const equipe = new Set([etat.courriel, ...(d.acces || []).map((a) => a.courriel)].map(mailCrm).filter(Boolean));
    const indexer = (p) => { if (p.uid) parUid.set(p.uid, p); if (p.cellulaire) parCell.set(p.cellulaire, p); if (p.courriel) parMail.set(p.courriel, p); };
    for (const c of x.contacts || []) {
      const p = { cle: "c:" + c.id, contact: c, nom: c.nom, courriel: mailCrm(c.courriel), cellulaire: c.cellulaire, uid: c.holdingai_uid, organisation: c.organisation,
        type: c.type, etape: c.etape, etiquettes: c.etiquettes || [], apps: new Set(c.apps || []), utilise: new Map(), inscrit: null, vu: null, maj: c.maj, sources: [] };
      gens.push(p); indexer(p);
    }
    const ajouter = (src) => {
      const cell = cellCrm(src.cellulaire), mail = mailCrm(src.courriel);
      let p = (src.uid && parUid.get(src.uid)) || (cell && parCell.get(cell)) || (mail && parMail.get(mail));
      if (!p) {
        p = { cle: "v:" + (src.uid || cell || mail || src.nom), contact: null, nom: src.nom || mail || tel(cell) || "Sans nom", courriel: mail, cellulaire: cell, uid: src.uid || null,
          organisation: null, type: "client", etape: null, etiquettes: [], apps: new Set(), utilise: new Map(), inscrit: null, vu: null, maj: null, sources: [] };
        gens.push(p);
      }
      if (!p.courriel && mail) p.courriel = mail;
      if (!p.cellulaire && cell) p.cellulaire = cell;
      if (!p.uid && src.uid) p.uid = src.uid;
      if ((!p.nom || p.nom === "Sans nom") && src.nom) p.nom = src.nom;
      if (src.payant) p.payant = true;
      if (src.app) { p.apps.add(src.app); p.utilise.set(src.app, Math.max(p.utilise.get(src.app) || 0, t(src.derniere) || 0)); }
      if (src.cree && (!p.inscrit || t(src.cree) < t(p.inscrit))) p.inscrit = src.cree;
      if (src.vu && (!p.vu || t(src.vu) > t(p.vu))) p.vu = src.vu;
      p.sources.push(src.source);
      indexer(p);
    };
    for (const c of (d.compte || {}).comptes || []) {
      if (!(c.apps || []).length) ajouter({ uid: c.id, nom: c.nom, cellulaire: c.cellulaire, cree: c.cree, vu: c.vu, source: "Compte L’Établi" });
      for (const a of c.apps || []) ajouter({ uid: c.id, nom: c.nom, cellulaire: c.cellulaire, cree: a.premiere || c.cree, vu: c.vu, app: cleApp(a.app), derniere: a.derniere, source: "Compte L’Établi" });
    }
    for (const f of (d.commis || {}).foyers || []) for (const m of f.membres || []) ajouter({ nom: m.nom, courriel: m.email, cellulaire: m.telephone, cree: f.cree, app: "commis", derniere: f.activite, payant: forfaitCommis(f).cle === "paye", source: `Le Commis, foyer ${f.nom}` });
    for (const c of (d.gousset || {}).comptes || []) ajouter({ nom: c.prenom, courriel: c.courriel, cree: c.cree, app: "gousset", derniere: c.sync, source: "Le Gousset" });
    for (const f of (d.tiroir || {}).foyers || []) ajouter({ nom: f.prenom, courriel: f.courriel, cellulaire: f.telephone, cree: f.cree, app: "tiroir", derniere: f.derniere, payant: forfaitTiroir(f).cle === "paye", source: `Le Tiroir, ${f.nom || "tiroir"}` });
    // Activité de chaque fiche : notes, tâches et courriels
    const notes = new Map(), taches = new Map();
    for (const n of x.notes || []) { if (!notes.has(n.contact_id)) notes.set(n.contact_id, []); notes.get(n.contact_id).push(n); }
    for (const k of x.taches || []) { if (!taches.has(k.contact_id)) taches.set(k.contact_id, []); taches.get(k.contact_id).push(k); }
    for (const p of gens) {
      const id = p.contact && p.contact.id;
      p.notes = (id && notes.get(id)) || []; p.taches = (id && taches.get(id)) || [];
      p.courriels = p.courriel ? (d.courriels || []).filter((c) => [c.de, c.a, c.repondre_a].map(mailCrm).includes(p.courriel)) : [];
      p.paiements = p.courriel ? ((d.commis || {}).paiements || []).filter((x2) => mailCrm(x2.courriel) === p.courriel) : [];
      p.prochaine = p.taches.filter((k) => !k.faite).sort((a, b) => String(a.echeance || "9999").localeCompare(String(b.echeance || "9999")))[0] || null;
      p.derniere = Math.max(t(p.maj), t(p.vu), ...p.notes.map((n) => t(n.cree)), ...p.courriels.map((c) => t(c.cree)), ...[...p.utilise.values()]);
      p.statut = statutCrm(p, equipe);
    }
    return gens.sort((a, b) => b.derniere - a.derniere);
  }
  // Équipe : courriel d’une personne qui a accès à la console.
  // Essai : numéro fictif 555-01xx (réservé aux exemples en Amérique du Nord), ou nom « Testeur », « Test » ou « Essai ».
  // Payant : forfait payé (Le Commis, Le Tiroir) ou paiement relié. Inscrit : a un compte ou utilise une app.
  function statutCrm(p, equipe) {
    if (p.courriel && equipe.has(p.courriel)) return "equipe";
    if (/^\+1\d{3}55501\d{2}$/.test(cellCrm(p.cellulaire) || "") || /^(testeur|test|essai)\b/i.test(String(p.nom || "").trim())) return "essai";
    if (p.contact && p.type !== "client") return p.type;
    if (p.payant || (p.paiements || []).length) return "payant";
    if (p.uid || p.utilise.size || p.inscrit) return "inscrit";
    return "client";
  }
  const tachesDues = () => ((etat.crm || {}).taches || []).filter((k) => !k.faite && k.echeance && k.echeance <= aujourdHui());

  function tamponCrm(p) {
    if (p.statut === "prospect" && p.etape) return tamponEtape(p.etape);
    const [mot, cls] = STATUTS_CRM[p.statut] || [TYPES_CRM[p.statut] || p.statut, "neutre"];
    return `<span class="tampon ${cls}">${esc(mot)}</span>`;
  }
  const pucesCrm = (apps) => (apps.size || apps.length ? `<span class="puces">${[...apps].map((a) => `<span class="puce-app">${mini(a)}${esc(nomApp[a] || a)}</span>`).join("")}</span>` : "");
  const echeanceTexte = (k) => { if (!k.echeance) return "sans date"; const auj = aujourdHui();
    return k.echeance < auj ? `en retard, ${jour(k.echeance + "T12:00")}` : k.echeance === auj ? "aujourd'hui" : jour(k.echeance + "T12:00"); };

  // ---------- CRM : invitations à la bêta (qui a invité qui)
  const aApp = (n) => (/^Le /.test(n) ? "au " + n.slice(3) : /^Les /.test(n) ? "aux " + n.slice(4) : "à " + n);
  // Deux sources : le lien « Inviter quelqu'un » des apps (L’Établi – Compte, invitations_arrivees, automatique)
  // et l'invitation inscrite à la main dans une fiche (crm_contacts.invite_par, invite_app, invite_le).
  async function invitationsCharger() {
    try { etat.crmInv = await pontApp("compte", { action: "viralite" }); }
    catch (e) { etat.crmInv = { erreur: e.message, arrivees: [], profils: [] }; }
    if (etat.d) rendre();
  }
  function liensInvitation(gens) {
    const parUid = new Map(gens.filter((p) => p.uid).map((p) => [p.uid, p]));
    const parContact = new Map(gens.filter((p) => p.contact).map((p) => [p.contact.id, p]));
    const x = etat.crmInv || { arrivees: [], profils: [] };
    const profil = new Map((x.profils || []).map((p) => [p.id, p]));
    const personneUid = (uid) => parUid.get(uid) || { cle: "u:" + uid, nom: (profil.get(uid) || {}).nom || "Compte L’Établi", uid, apps: new Set(), fantome: true };
    const liens = [];
    for (const a of x.arrivees || []) liens.push({ de: personneUid(a.parrain), a: personneUid(a.filleul), app: cleApp(a.app), quand: a.cree, nouveau: a.nouveau, source: "lien" });
    for (const p of gens) {
      const c = p.contact; if (!c || !c.invite_par) continue;
      const de = parContact.get(c.invite_par); if (!de) continue;
      liens.push({ de, a: p, app: c.invite_app, quand: c.invite_le ? c.invite_le + "T12:00" : null, source: "main" });
    }
    // Pour chaque personne : l'invitation qui l'a amenée (la plus ancienne; celle inscrite à la main l'emporte)
    const parent = new Map();
    for (const l of liens) {
      const k = l.a.cle, avant = parent.get(k);
      if (!avant || (l.source === "main" && avant.source !== "main") || (l.source === avant.source && t(l.quand) < t(avant.quand))) parent.set(k, l);
    }
    const chaine = (p) => { const vus = new Set([p.cle]), ch = [p]; let l = parent.get(p.cle);
      while (l && !vus.has(l.de.cle)) { ch.unshift(l.de); vus.add(l.de.cle); l = parent.get(l.de.cle); } return ch; };
    const enfants = new Map();
    for (const l of liens) { if (!enfants.has(l.de.cle)) enfants.set(l.de.cle, []); if (!enfants.get(l.de.cle).some((m) => m.a.cle === l.a.cle)) enfants.get(l.de.cle).push(l); }
    return { liens, parent, chaine, enfants };
  }
  function arbreInvitations(inv) {
    const racines = [...new Map([...inv.liens].map((l) => [l.de.cle, l.de])).values()].filter((p) => !inv.parent.has(p.cle));
    const branche = (p, vus) => {
      const fils = (inv.enfants.get(p.cle) || []).filter((l) => !vus.has(l.a.cle)).sort((a, b) => t(a.quand) - t(b.quand));
      if (!fils.length) return "";
      return `<ul>${fils.map((l) => `<li><button class="nom-fiche" data-fiche="${esc(l.a.cle)}">${esc(l.a.nom)}</button>
        <small>${[l.app ? esc(nomApp[l.app] || l.app) : "", l.quand ? esc(jour(l.quand)) : "", l.source === "main" ? "inscrit à la main" : l.nouveau === false ? "avait déjà un compte" : ""].filter(Boolean).join(" · ")}</small>
        ${branche(l.a, new Set([...vus, l.a.cle]))}</li>`).join("")}</ul>`;
    };
    return racines.length ? `<div class="arbre">${racines.map((r) => `<div class="arbre-racine"><button class="nom-fiche" data-fiche="${esc(r.cle)}">${esc(r.nom)}</button>${branche(r, new Set([r.cle]))}</div>`).join("")}</div>` : "";
  }
  function vueCrmInvitations(d, gens) {
    if (!etat.crmInv) { invitationsCharger(); return `<p class="charge">Lecture des invitations…</p>`; }
    const inv = liensInvitation(gens);
    const invites = [...inv.parent.values()].sort((a, b) => t(b.quand) - t(a.quand));
    const inviteurs = new Set(inv.liens.map((l) => l.de.cle));
    const relais = invites.filter((l) => inviteurs.has(l.a.cle)).length;
    const profondeur = Math.max(0, ...invites.map((l) => inv.chaine(l.a).length - 1));
    const choix = (nom, aide) => `<select name="${nom}" required aria-label="${aide}"><option value="">${aide}</option>${gens.slice().sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((p) => `<option value="${esc(p.cle)}">${esc(p.nom)}${p.courriel ? ` (${esc(p.courriel)})` : ""}</option>`).join("")}</select>`;
    return (etat.crmInv.erreur ? `<section class="section"><div class="bandeau">Les invitations faites dans les apps n'ont pas pu être lues : ${esc(etat.crmInv.erreur)}</div></section>` : "") +
      `<section class="section">${chiffres([[invites.length, invites.length > 1 ? "personnes invitées" : "personne invitée"], [inviteurs.size, inviteurs.size > 1 ? "personnes qui invitent" : "personne qui invite"],
        [relais, "invités qui ont invité à leur tour"], [profondeur, profondeur > 1 ? "générations dans la plus longue chaîne" : "génération dans la plus longue chaîne"]])}</section>` +
      section("Chaîne d'invitation", "Qui a invité qui, de génération en génération. Les invitations faites avec le bouton « Inviter quelqu'un » des apps s'ajoutent toutes seules; les autres s'inscrivent ci-dessous.",
        arbreInvitations(inv) || `<p class="vide">Personne n'a encore été invité.</p>`) +
      section("Invitation", "",
        table([{ t: "Personne invitée" }, { t: "Invitée par" }, { t: "Chaîne" }, { t: "App" }, { t: "Date" }, { t: "Comment" }, { t: "A invité", n: 1 }],
          invites.map((l) => [`<button class="nom-fiche" data-fiche="${esc(l.a.cle)}">${esc(l.a.nom)}</button>`, `<button class="nom-fiche" data-fiche="${esc(l.de.cle)}">${esc(l.de.nom)}</button>`,
            `<small class="chaine">${inv.chaine(l.a).map((p) => esc(p.nom)).join(" › ")}</small>`, l.app ? puce(l.app) : "", esc(l.quand ? jour(l.quand) : ""),
            esc(l.source === "main" ? "Inscrite à la main" : l.nouveau === false ? "Lien (avait déjà un compte)" : "Lien d'invitation"), (inv.enfants.get(l.a.cle) || []).length]),
          "Aucune invitation pour l'instant.")) +
      `<div data-crm-ecrit>` + section("Inscrire une invitation", "Pour une invitation faite hors des apps : un courriel, un appel, une rencontre. La personne invitée garde une seule « invitée par ».",
        `<form id="f-crm-invitation" class="crm-form">
          <label>Personne invitée${choix("invite", "Choisir la personne invitée")}</label>
          <label>Invitée par${choix("par", "Choisir qui l'a invitée")}</label>
          <label>App<select name="app"><option value="">Toutes ou aucune en particulier</option>${APPS_CRM.map((a) => `<option value="${a}">${esc(nomApp[a])}</option>`).join("")}</select></label>
          <label>Date<input name="le" type="date" value="${aujourdHui()}"></label>
          <div class="dlg-actions"><button class="btn" type="submit">Inscrire</button></div>
        </form>`) + `</div>`;
  }
  // Dans la fiche : invitée par qui, et qui elle a invité
  function blocInvitationFiche(gens, p) {
    if (!etat.crmInv) { invitationsCharger(); return ""; }
    const inv = liensInvitation(gens), l = inv.parent.get(p.cle), fils = inv.enfants.get(p.cle) || [];
    const ch = inv.chaine(p);
    return section("Invitation bêta", "",
      `${l ? `<p>Invitée par <button class="nom-fiche" data-fiche="${esc(l.de.cle)}">${esc(l.de.nom)}</button>${l.app ? ` ${esc(aApp(nomApp[l.app] || l.app))}` : ""}${l.quand ? `, le ${esc(jour(l.quand))}` : ""}${l.source === "main" ? " (inscrit à la main)" : ""}.</p>` : `<p class="vide">Invitée par personne d'inscrit.</p>`}
      ${ch.length > 2 ? `<p class="note">Chaîne : ${ch.map((x) => esc(x.nom)).join(" › ")}</p>` : ""}
      ${fils.length ? `<p>A invité : ${fils.map((m) => `<button class="nom-fiche" data-fiche="${esc(m.a.cle)}">${esc(m.a.nom)}</button>`).join(", ")}.</p>` : ""}
      ${p.contact && p.contact.invite_par ? `<p data-crm-ecrit><button class="lien" data-crm="oublier-invitation">Retirer</button></p>` : ""}`);
  }

  // CRM, Organisations : regroupées par le champ « Organisation » des fiches (en attendant de vraies fiches d’organisation)
  const ficheBtn = (p) => `<button class="nom-fiche" data-fiche="${esc(p.cle)}">${esc(p.nom)}</button>`;
  const prochaineTexte = (p) => (p.prochaine ? `${esc(p.prochaine.titre)}<small class="${p.prochaine.echeance && p.prochaine.echeance < aujourdHui() ? "retard" : ""}">${esc(echeanceTexte(p.prochaine))}</small>` : `<span class="gris">À planifier</span>`);
  // CRM, Organisations : vraies fiches (clubs de golf, partenaires…), avec leurs contacts, leur étape de vente et leurs envois
  const orgsCrm = () => ((etat.crm || {}).organisations || []);
  const contactsOrg = (o, gens) => gens.filter((p) => (p.contact && p.contact.organisation_id === o.id) || (!(p.contact && p.contact.organisation_id) && String(p.organisation || "").trim().toLowerCase() === o.nom.toLowerCase()));
  const envoisOrg = (o) => (o.groupe ? envoisCrm().filter((e) => e.groupe === o.groupe) : []);
  const prochaineDe = (l) => l.filter((p) => p.prochaine).sort((a, b) => String(a.prochaine.echeance || "9999").localeCompare(String(b.prochaine.echeance || "9999")))[0];
  const orgBtn = (o) => `<button class="nom-fiche" data-crm-orgfiche="${esc(o.id)}">${esc(o.nom)}</button>`;
  const texteInvitations = (b) => (b.total ? `${pl(b.total, "invitation", "invitations")} · ${b.livres} livrée${b.livres > 1 ? "s" : ""}${b.echoues ? ` · <span class="retard">${b.echoues} en échec</span>` : ""}` : `<span class="gris">Aucune</span>`);
  // Site web d’une organisation : lien qui s’ouvre dans un nouvel onglet, sans « https:// » ni « www. » à l’écran
  const siteOrg = (o) => o && /^https?:\/\/[^\s/]+\.\S+$/i.test(o.site || "") ? `<a href="${esc(o.site)}" target="_blank" rel="noopener noreferrer">${esc(o.site.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""))}</a>` : "";
  function formOrg(o) {
    const v = (k) => esc((o && o[k]) || "");
    return `<form id="f-crm-org" class="crm-form" data-id="${esc((o && o.id) || "")}">
      <label>Nom<input name="nom" required maxlength="120" value="${v("nom")}" placeholder="ex. Club de golf de Magog"></label>
      <label>Genre<select name="genre">${Object.entries(GENRES_ORG).map(([k, m]) => `<option value="${k}" ${((o && o.genre) || "club") === k ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Ville<input name="ville" maxlength="120" value="${v("ville")}"></label>
      <label>Site web<input name="site" maxlength="300" value="${v("site")}" placeholder="ex. golfmagog.com" inputmode="url" autocomplete="off"></label>
      <label>App<select name="app"><option value="">Aucune en particulier</option>${APPS_CRM.map((a) => `<option value="${a}" ${((o && o.app) || (o ? "" : "fanion")) === a ? "selected" : ""}>${esc(nomApp[a] || a)}</option>`).join("")}</select></label>
      <label>Statut<select name="etape">${ETAPES_CRM.map(([k, m]) => `<option value="${k}" ${((o && o.etape) || "a_contacter") === k ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Groupe dans l’app<input name="groupe" maxlength="80" value="${v("groupe")}" placeholder="pour relier ses invitations"></label>
      <div class="dlg-actions"><button class="btn" type="submit">Enregistrer</button>${o && o.id ? `<button class="btn pale" type="button" data-crm="org-annuler">Annuler</button>` : `<button class="lien" type="button" data-crm="org-ajout-fermer">Annuler</button>`}</div>
    </form>`;
  }
  function vueCrmOrganisation(gens, o) {
    const retour = `<p><button class="lien" data-crm="org-liste">← Retour</button></p>`;
    if (etat.crmOrgEdition) return retour + section(`Modifier ${esc(o.nom)}`, "", formOrg(o));
    const gensOrg = contactsOrg(o, gens), env = envoisOrg(o), b = bilanEnvois(env);
    const probs = problemesCrm().filter((p) => p.statut === "ouvert" && env.some((e) => e.id === p.envoi));
    return retour +
      `<section class="section crm-entete"><div><h2>${esc(o.nom)}</h2><p class="sous">${esc([GENRES_ORG[o.genre] || o.genre, o.ville, o.app ? nomApp[o.app] || o.app : "", o.groupe ? `groupe ${o.groupe}` : ""].filter(Boolean).join(" · "))}</p>${siteOrg(o) ? `<p class="sous">Site web : ${siteOrg(o)}</p>` : ""}</div>
        <div class="crm-statut">${o.etape ? tamponEtape(o.etape) : ""}</div></section>` +
      `<section class="section" data-crm-ecrit><div class="crm-etapes" role="group" aria-label="Statut">${ETAPES_CRM.map(([k, m]) => `<button class="filtre" data-crm-org-etape="${k}" aria-pressed="${o.etape === k}">${m}</button>`).join("")}</div></section>` +
      section("Contact", "Les personnes de cette entreprise. Les tâches et les notes se font dans leur fiche.",
        gensOrg.length ? table([{ t: "Personne" }, { t: "Statut" }, { t: "Prochaine action" }], gensOrg.map((p) => [ficheBtn(p), tamponCrm(p), prochaineTexte(p)]), "")
          : `<p class="vide">Aucun contact relié. Choisissez cette entreprise dans la fiche d’un contact.</p>`) +
      section("Invitation envoyée", o.groupe ? `Groupe ${esc(o.groupe)} dans l’app. ${b.total ? `${b.taux} % des invitations sont parties.` : ""}` : "Inscrivez le groupe de l’app dans la fiche pour voir ses invitations.",
        (probs.length ? `<p class="note alerte">${pl(probs.length, "invitation non reçue à régler", "invitations non reçues à régler")} : voir Communication › Problème.</p>` : "") +
        (o.groupe ? tableEnvois(env, "Aucune invitation notée pour ce groupe.") : "")) +
      `<p class="crm-bas" data-crm-ecrit><button class="lien" data-crm="org-modifier">Modifier</button> <button class="lien" data-crm="org-supprimer">Supprimer</button></p>`;
  }
  function vueCrmOrganisations(gens) {
    const orgs = orgsCrm();
    if (etat.crmOrgFiche) { const o = orgs.find((x) => x.id === etat.crmOrgFiche); if (o) return vueCrmOrganisation(gens, o); etat.crmOrgFiche = null; }
    // Noms inscrits dans les fiches de contact, sans fiche d'organisation encore
    const connus = new Set(orgs.map((o) => o.nom.toLowerCase())), libres = new Map();
    for (const p of gens) { const n = String(p.organisation || "").trim(); if (!n || connus.has(n.toLowerCase()) || (p.contact && p.contact.organisation_id)) continue; const k = n.toLowerCase(); if (!libres.has(k)) libres.set(k, { nom: n, gens: [] }); libres.get(k).gens.push(p); }
    const ouvertes = orgs.filter((o) => ETAPES_OUVERTES.includes(o.etape)).length;
    const fs = etat.crmOrgStatut || "", vues = orgs.filter((o) => !fs || (fs === "aucun" ? !o.etape : o.etape === fs));
    const FS = [["", `Toutes (${orgs.length})`], ...ETAPES_CRM.map(([k, m]) => [k, `${m} (${orgs.filter((o) => o.etape === k).length})`]), ["aucun", `Sans statut (${orgs.filter((o) => !o.etape).length})`]];
    return `<section class="section">${chiffres([[orgs.length, orgs.length > 1 ? "entreprises" : "entreprise"], [orgs.filter((o) => o.genre === "club").length, "clubs de golf"], [ouvertes, "occasions ouvertes"], [orgs.filter((o) => o.etape === "gagne").length, "gagnées"]])}</section>` +
      // « Ajouter » tout en haut à droite, comme sur Utilisateurs, et plus de phrase sous le titre (Francois, 12 décembre 2026)
      section("Entreprise", "", `<span class="crm-boutons" data-crm-ecrit data-monter><button class="btn" type="button" data-crm="org-ajout">Ajouter</button></span>` +
        (etat.crmOrgAjout ? `<div data-crm-ecrit>${formOrg(null)}</div>` : "") + `<div class="crm-filtres" role="group" aria-label="Filtrer par statut">${FS.map(([k, m]) => `<button class="filtre" type="button" data-crm-org-statut="${k}" aria-pressed="${fs === k}">${esc(m)}</button>`).join("")}</div>` +
        table([{ t: "Entreprise" }, { t: "Statut" }, { t: "Contact" }, { t: "Invitation" }, { t: "Prochaine action" }],
          vues.slice().sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((o) => { const l = contactsOrg(o, gens), s = prochaineDe(l);
            return [`${orgBtn(o)}<small>${esc([GENRES_ORG[o.genre] || o.genre, o.ville].filter(Boolean).join(" · "))}</small>${siteOrg(o) ? `<small>${siteOrg(o)}</small>` : ""}`, o.etape ? tamponEtape(o.etape) : `<span class="gris">—</span>`,
              l.length ? l.map(ficheBtn).join(", ") : `<span class="gris">Aucun</span>`, texteInvitations(bilanEnvois(envoisOrg(o))), s ? prochaineTexte(s) : `<span class="gris">À planifier</span>`]; }),
          orgs.length ? "Aucune entreprise avec ce statut." : "Aucune fiche d’entreprise pour l’instant. Ajoutez-en une avec « Ajouter ».")) +
      (libres.size ? section("Entreprise nommée dans une fiche", "Ces noms viennent du champ « Entreprise » des contacts. Créez la fiche pour suivre l’étape de vente.",
        table([{ t: "Nom" }, { t: "Contact" }, { t: "" }], [...libres.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((o) => [esc(o.nom), o.gens.map(ficheBtn).join(", "),
          `<button class="btn pale" data-crm-org-creer="${esc(o.nom)}" data-crm-ecrit>Créer</button>`]), "")) : "") +
      "";
  }
  // CRM, Suivis : à faire aujourd’hui (ou en retard), à venir, à planifier
  function vueCrmSuivis(gens) {
    const auj = aujourdHui(), parId = new Map(gens.filter((p) => p.contact).map((p) => [p.contact.id, p]));
    const ouvertes = ((etat.crm || {}).taches || []).filter((k) => !k.faite && parId.has(k.contact_id));
    const ligne = (k) => { const p = parId.get(k.contact_id);
      return `<div class="ligne-tache"><span class="app">${ficheBtn(p)}</span><div class="ligne-raison"><b>${esc(k.titre)}</b><small class="${k.echeance && k.echeance < auj ? "retard" : ""}">${esc([echeanceTexte(k), p.organisation].filter(Boolean).join(" · "))}</small></div><div class="ligne-gestes"><button class="btn pale" data-fiche="${esc(p.cle)}">Ouvrir</button></div></div>`; };
    const bloc = (titre, l, vide) => `<h3 class="groupe-titre">${titre}</h3>` + (l.length ? `<div class="taches">${l.join("")}</div>` : `<p class="vide">${vide}</p>`);
    const tri = (a, b) => String(a.echeance || "").localeCompare(String(b.echeance || ""));
    const sansAction = gens.filter((p) => ETAPES_OUVERTES.includes(p.etape) && !p.prochaine)
      .map((p) => `<div class="ligne-tache"><span class="app">${ficheBtn(p)}</span><div class="ligne-raison"><b>Prochaine action à définir</b><small>${esc([NOM_ETAPE[p.etape], p.organisation].filter(Boolean).join(" · "))}</small></div><div class="ligne-gestes"><button class="btn pale" data-fiche="${esc(p.cle)}">Planifier</button></div></div>`);
    return section("Suivi", "Une tâche faite reste dans l’historique de la fiche et sort de cette liste.",
      bloc("À faire aujourd’hui", ouvertes.filter((k) => k.echeance && k.echeance <= auj).sort(tri).map(ligne), "Aucun suivi dû aujourd’hui.") +
      bloc("À venir", ouvertes.filter((k) => k.echeance && k.echeance > auj).sort(tri).map(ligne), "Aucun suivi à venir.") +
      bloc("À planifier", [...ouvertes.filter((k) => !k.echeance).map(ligne), ...sansAction], "Toutes les prochaines actions sont planifiées."));
  }
  function vueCrm(d) {
    if (!etat.crm) { crmCharger(); return `<p class="charge">Lecture du CRM…</p>`; }
    if (etat.crmImport) return vueCrmImport();
    if (etat.crmFiche === "nouveau") return `<p><button class="lien" data-crm="liste">← Retour</button></p>` + section("Nouveau contact", "", formContact(etat.crmNouveauCode ? { type: "testeur", code_testeur: etat.crmNouveauCode } : null));
    const gens = personnesCrm(d);
    const onglet = etat.crmOnglet || "utilisateurs";
    if (etat.crmFiltreVoulu) { etat.crmFiltre = etat.crmFiltreVoulu; etat.crmFiltreVoulu = ""; }
    const estTesteur = (p) => p.statut === "testeur" || codesTesteur(d, p).length > 0;
    // Une personne choisie : sur un grand écran, sa fiche s’ouvre à côté de la liste des utilisateurs; au téléphone et à l’iPad, en plein écran (maquette, 7 décembre 2026)
    let choisie = null;
    if (etat.crmFiche) { choisie = gens.find((g) => g.cle === etat.crmFiche) || gens.find((g) => g.contact && "c:" + g.contact.id === etat.crmFiche);
      if (!choisie) etat.crmFiche = null; else if (onglet !== "utilisateurs" || !crmLarge()) return vueCrmFiche(d, choisie); }
    const volet = !!choisie;
    const erreur = etat.crmErreur ? `<section class="section"><div class="bandeau">Le CRM n'a pas pu être lu : ${esc(etat.crmErreur)}</div></section>` : "";
    if (onglet === "organisations") return erreur + vueCrmOrganisations(gens);
    // Filtre par app (depuis Applications : « Voir les utilisateurs »)
    if (etat.crmApp) { const k = etat.crmApp; for (let i = gens.length - 1; i >= 0; i--) if (!gens[i].apps.has(k)) gens.splice(i, 1); }
    if (["equipe", "invitations"].includes(etat.crmFiltre)) etat.crmFiltre = "tous"; // puces retirées le 12 décembre 2026
    const f = etat.crmFiltre || "tous", q = (etat.crmRecherche || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const actifs = gens.filter((p) => p.statut === "prospect" && ETAPES_OUVERTES.includes(p.etape));
    const vrais = gens.filter((p) => !horsCompte(p));
    const FILTRES = [["tous", `Tous (${vrais.length})`], ["inscrit", `Inscrits (${gens.filter((p) => p.statut === "inscrit" || p.statut === "client").length})`], ["payant", `Payants (${gens.filter((p) => p.statut === "payant").length})`], ["prospect", `Prospects (${gens.filter((p) => p.statut === "prospect").length})`],
      ["autres", `Partenaires et médias (${gens.filter((p) => ["partenaire", "media", "autre"].includes(p.statut)).length})`], ["relancer", `À relancer (${gens.filter((p) => p.prochaine && p.prochaine.echeance && p.prochaine.echeance <= aujourdHui()).length})`],
      ["testeurs", `Testeurs bêta (${gens.filter(estTesteur).length})`], // remise le 17 décembre 2026 (Francois)
    ]; // « Équipe et essais », « Invitations bêta » et le choix d’étape retirés (Francois, 12 décembre 2026)
    etat.crmEtape = null;
    const etiquettes = [...new Set(gens.flatMap((p) => p.etiquettes))].sort();
    // Filtres du profil de testeur (Francois, 16 décembre 2026) : profil, aisance, cohorte et campagne de la fiche
    const PF = etat.crmProfil = etat.crmProfil || {}, champ = (p, k) => (p.contact && p.contact[k]) || "";
    const valsPf = (k) => [...new Set(gens.map((p) => champ(p, k)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")).map((v) => [v, v]);
    const selPf = (k, tous, l) => l.length ? `<select data-crm-pf="${k}" aria-label="${esc(tous)}"><option value="">${esc(tous)}</option>${l.map(([v, m]) => `<option value="${esc(v)}"${PF[k] === v ? " selected" : ""}>${esc(m)}</option>`).join("")}</select>` : "";
    const filtresPf = selPf("cohorte", "Toutes les cohortes", valsPf("cohorte")) + selPf("campagne", "Toutes les campagnes", valsPf("campagne"));
    const pfActif = CHAMPS_PROFIL.some((k) => PF[k]);
    const vus = gens.filter((p) => (f === "tous" ? !horsCompte(p) || pfActif : f === "autres" ? ["partenaire", "media", "autre"].includes(p.statut) : f === "testeurs" ? estTesteur(p) : f === "relancer" ? p.prochaine && p.prochaine.echeance && p.prochaine.echeance <= aujourdHui()
        : f === "equipe" ? horsCompte(p) : f === "inscrit" ? p.statut === "inscrit" || p.statut === "client" : p.statut === f)
      && (!etat.crmEtape || p.etape === etat.crmEtape) && (!etat.crmEtiquette || p.etiquettes.includes(etat.crmEtiquette)) && CHAMPS_PROFIL.every((k) => !PF[k] || champ(p, k) === PF[k])
      && (!q || [p.nom, p.courriel, p.cellulaire, p.organisation, ...p.etiquettes].join(" ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)));
    const listeHtml = erreur +
      (etat.crmApp ? `<section class="section"><div class="bandeau">Utilisateurs de ${puce(etat.crmApp)} seulement. <button class="lien" data-crm-app="">Voir</button></div></section>` : "") +
      `<section class="section">${chiffres([[vrais.length, vrais.length > 1 ? "utilisateurs" : "utilisateur"], [vrais.filter((p) => p.statut === "payant").length, vrais.filter((p) => p.statut === "payant").length > 1 ? "payants" : "payant"], [tachesDues().length, "à relancer"]]).replace('class="chiffres"', 'class="chiffres trois"')}</section>` +
      `<section class="section"><div class="crm-barre">
        <input id="crm-q" type="search" placeholder="Chercher un nom, un courriel, une étiquette" value="${esc(etat.crmRecherche || "")}" aria-label="Chercher dans le CRM">
        <div class="crm-boutons" data-crm-ecrit data-monter><button class="btn" data-crm="nouveau">Ajouter</button><button class="btn pale" data-crm="importer">Importer</button></div>
      </div>
      <div class="crm-filtres" role="group" aria-label="Filtrer">${FILTRES.map(([k, mot]) => `<button class="filtre" data-crm-filtre="${k}" ${f === k ? 'aria-pressed="true"' : 'aria-pressed="false"'}>${esc(mot)}</button>`).join("")}
        ${etiquettes.length ? `<select id="crm-etiquette" aria-label="Étiquette"><option value="">Toutes les étiquettes</option>${etiquettes.map((e) => `<option ${etat.crmEtiquette === e ? "selected" : ""}>${esc(e)}</option>`).join("")}</select>` : ""}
        ${filtresPf}${pfActif ? ` <button class="lien" type="button" data-crm-pf-effacer="1">Effacer</button>` : ""}
      </div>` + (f === "invitations" ? `</section>` + vueCrmInvitations(d, gens) : 
      table(volet ? [{ t: "Personne" }, { t: "Statut" }, { t: "App" }] : [{ t: "Personne" }, { t: "Statut" }, { t: "App" }, { t: "Étiquette" }, { t: "Prochaine tâche" }, { t: "Dernière activité" }],
        vus.slice(0, 500).map((p) => { const nom = `<button class="nom-fiche" data-fiche="${esc(p.cle)}" ${choisie && choisie.cle === p.cle ? 'aria-current="true"' : ""}>${esc(p.nom)}</button><small>${esc([p.organisation, p.courriel, tel(p.cellulaire)].filter(Boolean).join(", "))}</small>`;
          const st = tamponCrm(p) + (p.statut !== "testeur" && codesTesteur(d, p).some((x) => x.actif) ? ` <span class="tampon neutre">Testeur bêta</span>` : "")
            + (champ(p, "profil") ? `<small>${esc((PROFILS_BETA.find(([k]) => k === champ(p, "profil")) || ["", ""])[1])}</small>` : "");
          return volet ? [nom, st, appsCompact(p.apps, 1)] : [nom, st, appsCompact(p.apps, 2), esc(p.etiquettes.join(", ")),
          p.prochaine ? `${esc(p.prochaine.titre)}<small class="${p.prochaine.echeance && p.prochaine.echeance < aujourdHui() ? "retard" : ""}">${esc(echeanceTexte(p.prochaine))}</small>` : "",
          esc(p.derniere ? ilYA(p.derniere) : "")]; }),
        gens.length ? "Personne ne correspond à cette recherche." : "Le CRM est vide. Ajoutez un contact ou importez une liste; les personnes inscrites dans vos apps s'ajoutent toutes seules.") + `</section>` + "");
    return volet ? `<div class="crm-deux"><div class="crm-gauche">${listeHtml}</div><aside class="volet" aria-label="Fiche de ${esc(choisie.nom)}">${vueCrmFiche(d, choisie, true)}</aside></div>` : listeHtml;
  }
  const crmLarge = () => matchMedia("(min-width: 1100px)").matches;
  // Apps d’une personne : au-delà de « max », une seule ligne « N apps » (la liste complète au survol)
  const appsCompact = (apps, max) => { const l = [...apps];
    return l.length <= max ? pucesCrm(l) : `<span class="puce-app" title="${esc(l.map((a) => nomApp[a] || a).join(", "))}">${mini(l[0])}${l.length} apps</span>`; };

  function formContact(c) {
    const v = (k) => esc((c && c[k]) || "");
    return `<form id="f-crm-contact" class="crm-form" data-id="${esc((c && c.id) || "")}">
      <label>Nom<input name="nom" required maxlength="120" value="${v("nom")}"></label>
      <label>Entreprise<select name="organisation_id"><option value="">${orgsCrm().length ? "Aucune fiche d’entreprise" : "Aucune fiche (à créer dans Entreprises)"}</option>${orgsCrm().slice().sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((o) => `<option value="${esc(o.id)}" ${c && c.organisation_id === o.id ? "selected" : ""}>${esc(o.nom)}</option>`).join("")}</select></label>
      <label>Entreprise (texte libre)<input name="organisation" maxlength="120" value="${v("organisation")}" placeholder="si elle n’a pas encore de fiche"></label>
      <label>Courriel<input name="courriel" type="email" maxlength="200" value="${v("courriel")}"></label>
      <label>Cellulaire<input name="cellulaire" inputmode="tel" maxlength="30" value="${esc(c && c.cellulaire ? tel(c.cellulaire) : "")}"></label>
      <label>Type<select name="type">${Object.entries(TYPES_CRM).map(([k, m]) => `<option value="${k}" ${(c ? c.type : "prospect") === k ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Étape (prospects)<select name="etape"><option value="">Aucune</option>${ETAPES_CRM.map(([k, m]) => `<option value="${k}" ${c && c.etape === k ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Source<input name="source" maxlength="120" value="${v("source")}" placeholder="ex. salon, recommandation, site"></label>
      <label>Étiquettes<input name="etiquettes" value="${esc(((c && c.etiquettes) || []).join(", "))}" placeholder="séparées par des virgules"></label>
      <fieldset class="crm-apps"><legend>App qui l'intéresse</legend>${APPS_CRM.map((a) => `<label class="case"><input type="checkbox" name="apps" value="${a}" ${((c && c.apps) || []).includes(a) ? "checked" : ""}> ${esc(nomApp[a])}</label>`).join("")}</fieldset>
      <fieldset class="crm-testeur"><legend>Testeur bêta</legend>
        <label>Code testeur<input name="code_testeur" maxlength="40" value="${v("code_testeur")}" placeholder="ex. BETA-7K2P" autocomplete="off"></label>
        <label>Profil<select name="profil"><option value="">–</option>${PROFILS_BETA.map(([k, m]) => `<option value="${k}"${c && c.profil === k ? " selected" : ""}>${m}</option>`).join("")}</select></label>
        <label>Aisance avec le numérique<select name="aisance"><option value="">–</option>${AISANCE_BETA.map(([k, m]) => `<option value="${k}"${c && c.aisance === k ? " selected" : ""}>${m}</option>`).join("")}</select></label>
        <label>Cohorte<input name="cohorte" maxlength="40" value="${v("cohorte")}" placeholder="ex. famille, amis"></label>
        <label>Campagne<input name="campagne" maxlength="40" value="${v("campagne")}" placeholder="ex. pilote-2-jan" pattern="[a-z0-9]+(-[a-z0-9]+)*"></label>
      </fieldset>
      <div class="dlg-actions"><button class="btn" type="submit">${c && c.id ? "Enregistrer" : "Ajouter"}</button><button class="btn pale" type="button" data-crm="annuler">Annuler</button></div>
    </form>`;
  }

  function vueCrmFiche(d, p, volet = false) {
    const retour = `<p><button class="lien" data-crm="liste">${volet ? "Fermer" : "← Retour"}</button></p>`;
    if (etat.crmEdition) return retour + section(p.contact ? `Modifier ${esc(p.nom)}` : "Nouveau contact", "", formContact(p.contact || { nom: p.nom, courriel: p.courriel, cellulaire: p.cellulaire, type: etat.crmNouveauCode ? "testeur" : p.type, apps: [...p.apps], code_testeur: etat.crmNouveauCode || "" }));
    const ouvertes = p.taches.filter((k) => !k.faite), faites = p.taches.filter((k) => k.faite);
    const activite = [
      ...p.notes.map((n) => ({ t: t(n.cree), html: `<article class="fiche"><div class="tete"><b>Note</b><span>${esc(moment(n.cree))}</span>${n.auteur ? `<span>${esc(n.auteur)}</span>` : ""}<button class="lien" data-crm-note-suppr="${esc(n.id)}" data-crm-ecrit>Supprimer</button></div><p class="reponse">${esc(n.texte)}</p></article>` })),
      ...p.courriels.map((c) => ({ t: t(c.cree), html: `<article class="fiche"><div class="tete"><b>${c.sens === "envoye" ? "Courriel envoyé" : "Courriel reçu"}</b><span>${esc(moment(c.cree))}</span><span>${esc(c.sens === "envoye" ? `de ${c.de}` : `à ${c.a}`)}</span></div><p><b>${esc(c.sujet || "(sans objet)")}</b></p><details><summary>Lire</summary><p class="reponse">${esc(String(c.texte || "").slice(0, 4000))}</p></details></article>` })),
      ...p.paiements.map((x) => ({ t: t(x.cree), html: `<article class="fiche"><div class="tete"><b>Paiement</b><span>${esc(moment(x.cree))}</span><span>${esc(argent(x.montant, x.devise))}</span><span>${esc(x.foyer || "")}</span></div></article>` })),
      ...faites.map((k) => ({ t: t(k.faite_le), html: `<article class="fiche"><div class="tete"><b>Tâche faite</b><span>${esc(moment(k.faite_le))}</span></div><p>${esc(k.titre)}</p></article>` })),
    ].sort((a, b) => b.t - a.t);
    return retour +
      `<section class="section crm-entete"><div><h2>${esc(p.nom)}</h2><p class="sous">${esc([p.organisation, p.courriel, tel(p.cellulaire)].filter(Boolean).join(" · ") || "Aucune coordonnée")}</p></div>
        <div class="crm-statut">${tamponCrm(p)}${codesTesteur(d, p).map((x) => `<button class="lien" type="button" data-vue="crm/testeurs">Testeur bêta : ${esc(x.code)}${x.actif ? "" : " (retiré)"}</button>`).join("")}${p.contact && p.contact.code_testeur && !codesTesteur(d, p).length ? `<span class="etiquette">Code testeur : ${esc(p.contact.code_testeur)}</span>` : ""}${p.contact ? [[PROFILS_BETA, p.contact.profil], [AISANCE_BETA, p.contact.aisance]].filter(([, v]) => v).map(([l, v]) => `<span class="etiquette">${esc((l.find(([k]) => k === v) || [v, v])[1])}</span>`).join("") + [["Cohorte", p.contact.cohorte], ["Campagne", p.contact.campagne]].filter(([, v]) => v).map(([m, v]) => `<span class="etiquette">${m} : ${esc(v)}</span>`).join("") : ""}${p.etiquettes.map((e) => `<span class="etiquette">${esc(e)}</span>`).join("")}</div></section>` +
      (p.type === "prospect" || p.etape ? `<section class="section" data-crm-ecrit><div class="crm-etapes" role="group" aria-label="Étape">${ETAPES_CRM.map(([k, m]) => `<button class="filtre" data-crm-etape-fiche="${k}" aria-pressed="${p.etape === k}">${m}</button>`).join("")}</div></section>` : "") +
      `<div class="crm-colonnes"><div>` +
      section("Tâche", "", (ouvertes.length ? `<div class="liste">${ouvertes.map((k) => `<div class="fiche tache"><label class="case"><input type="checkbox" data-crm-tache="${esc(k.id)}" data-crm-ecrit> ${esc(k.titre)}</label><small class="${k.echeance && k.echeance < aujourdHui() ? "retard" : ""}">${esc(echeanceTexte(k))}</small></div>`).join("")}</div>` : `<p class="vide">Aucune tâche ouverte.</p>`) +
        `<form id="f-crm-tache" class="crm-ligne" data-crm-ecrit><input name="titre" required maxlength="300" placeholder="ex. Relancer après la démo" aria-label="Nouvelle tâche"><input name="echeance" type="date" aria-label="Échéance" value=""><button class="btn" type="submit">Ajouter</button></form>`) +
      section("Note", "", `<form id="f-crm-note" class="crm-col" data-crm-ecrit><textarea name="texte" rows="3" maxlength="5000" required placeholder="Ce qui s'est dit, ce qu'il faut retenir" aria-label="Nouvelle note"></textarea><button class="btn" type="submit">Ajouter</button></form>`) +
      (p.courriel ? section("Écrire un courriel", `À ${esc(p.courriel)}. Le courriel est gardé dans cette fiche et dans l'onglet Courriels.`,
        `<form id="f-crm-courriel" class="crm-col" data-crm-ecrit><label>De<select name="de">${EXPEDITEURS_CRM.map((a) => `<option>${a}</option>`).join("")}</select></label>
          <label>Objet<input name="sujet" required maxlength="300"></label><label>Message<textarea name="texte" rows="7" required maxlength="20000"></textarea></label><button class="btn" type="submit">Envoyer</button></form>`) : "") +
      `</div><div>` +
      section("App", "", p.apps.size || p.uid ? `${p.utilise.size ? `<p class="crm-apps-ligne"><span>Utilise</span>${pucesCrm(new Set(p.utilise.keys()))}</p>` : ""}${p.contact && (p.contact.apps || []).length ? `<p class="crm-apps-ligne"><span>S'intéresse à</span>${pucesCrm(new Set(p.contact.apps))}</p>` : ""}<p class="note">${esc([p.uid ? "Compte L’Établi" : "", p.inscrit ? `inscrit le ${jour(p.inscrit)}` : "", p.vu ? `dernière connexion ${ilYA(p.vu)}` : ""].filter(Boolean).join(", "))}</p>${p.sources.length ? `<p class="note">${esc([...new Set(p.sources)].join(" · "))}</p>` : ""}` : `<p class="vide">N'utilise encore aucune app.</p>`) +
      blocInvitationFiche(personnesCrm(d), p) +
      section("Activité", "", activite.length ? `<div class="liste">${activite.map((a) => a.html).join("")}</div>` : `<p class="vide">Aucune activité pour l'instant.</p>`) +
      `<p class="crm-bas" data-crm-ecrit><button class="lien" data-crm="modifier">Modifier</button>${p.contact ? ` <button class="lien" data-crm="supprimer">Supprimer</button>` : ""}</p>` +
      `</div></div>`;
  }

  // Import : coller une liste (copiée d'une feuille) ou choisir un fichier CSV, voir l'aperçu, puis importer
  const COLONNES_CRM = [["nom", /^(nom|name|nom complet|full ?name|contact)$/], ["prenom", /^(pr[ée]nom|first ?name)$/], ["famille", /^(nom de famille|last ?name|surname)$/],
    ["courriel", /^(courriel|e-?mail|mail|adresse courriel)$/], ["cellulaire", /^(cellulaire|cell|t[ée]l[ée]phone|tel|phone|mobile|num[ée]ro)$/],
    ["organisation", /^(organisation|entreprise|compagnie|soci[ée]t[ée]|company|club|organization)$/], ["type", /^(type|cat[ée]gorie)$/], ["etape", /^([ée]tape|statut|stage|status)$/],
    ["etiquettes", /^([ée]tiquettes?|tags?|mots-?cl[ée]s)$/], ["source", /^(source|provenance)$/], ["apps", /^(apps?|application)$/], ["note", /^(notes?|commentaires?|remarques?)$/]];
  function lireCsv(texte) {
    const lignes = String(texte || "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
    if (!lignes.length) return { entetes: [], rangs: [] };
    const sep = ["\t", ";", ","].map((s) => [s, (lignes[0].match(new RegExp(s === "\t" ? "\\t" : s, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    const couper = (l) => { const out = []; let cur = "", q = false;
      for (let i = 0; i < l.length; i++) { const ch = l[i];
        if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
        else if (ch === '"') q = true; else if (ch === sep) { out.push(cur.trim()); cur = ""; } else cur += ch; }
      out.push(cur.trim()); return out; };
    const brut = lignes.map(couper);
    const norm = (h) => h.toLowerCase().replace(/[\s_]+/g, " ").trim();
    const reconnu = brut[0].map((h) => (COLONNES_CRM.find(([, re]) => re.test(norm(h))) || [null])[0]);
    const avecEntetes = reconnu.filter(Boolean).length >= 1;
    const cols = avecEntetes ? reconnu : brut[0].map((v) => (/@/.test(v) ? "courriel" : /^\+?[\d\s().-]{10,}$/.test(v) ? "cellulaire" : "nom"));
    const rangs = (avecEntetes ? brut.slice(1) : brut).map((r) => { const o = {}; cols.forEach((k, i) => { if (k && r[i]) o[k] = o[k] ? `${o[k]} ${r[i]}` : r[i]; });
      if (!o.nom && (o.prenom || o.famille)) o.nom = [o.prenom, o.famille].filter(Boolean).join(" "); delete o.prenom; delete o.famille; return o; }).filter((o) => o.nom || o.courriel || o.cellulaire);
    return { entetes: brut[0], cols, avecEntetes, rangs };
  }
  function vueCrmImport() {
    const x = etat.crmImport, a = x.apercu;
    return `<p><button class="lien" data-crm="liste">← Retour</button></p>` +
      section("Importer une liste", "Collez des lignes copiées d'une feuille de calcul, ou choisissez un fichier CSV. La première ligne peut donner les colonnes : nom (ou prénom et nom de famille), courriel, cellulaire, organisation, type, étape, étiquettes, source, apps, note. Une personne déjà présente (même courriel ou même cellulaire) est complétée, jamais écrasée.",
        `<div class="crm-col"><textarea id="crm-import-texte" rows="8" placeholder="nom;courriel;cellulaire;organisation&#10;Julie Tremblay;julie@exemple.ca;514 555-0101;Club de golf Magog">${esc(x.texte || "")}</textarea>
          <label class="crm-fichier">Ou un fichier CSV<input id="crm-import-fichier" type="file" accept=".csv,.tsv,.txt,text/csv"></label>
          <div class="crm-ligne"><label>Type par défaut<select id="crm-import-type">${Object.entries(TYPES_CRM).map(([k, m]) => `<option value="${k}" ${(x.type || "prospect") === k ? "selected" : ""}>${m}</option>`).join("")}</select></label>
          <label>Étiquette à ajouter à tous<input id="crm-import-etiquette" maxlength="40" value="${esc(x.etiquette || "")}" placeholder="ex. salon-golf-2026"></label></div>
          <div class="dlg-actions"><button class="btn pale" data-crm="apercu">Aperçu</button>${a && a.rangs.length ? `<button class="btn" data-crm="lancer-import">Importer ${a.rangs.length} contact${a.rangs.length > 1 ? "s" : ""}</button>` : ""}</div></div>`) +
      (a ? section("Aperçu", a.rangs.length ? `${a.rangs.length} ligne${a.rangs.length > 1 ? "s" : ""} reconnue${a.rangs.length > 1 ? "s" : ""}${a.avecEntetes ? "" : " (sans ligne de colonnes : nom, courriel et cellulaire devinés)"}. Les 10 premières :` : "Aucune ligne reconnue. Vérifiez que la liste a un nom, un courriel ou un cellulaire.",
        a.rangs.length ? table([{ t: "Nom" }, { t: "Courriel" }, { t: "Cellulaire" }, { t: "Organisation" }, { t: "Type" }, { t: "Étiquette" }],
          a.rangs.slice(0, 10).map((r) => [esc(r.nom || ""), esc(r.courriel || ""), esc(r.cellulaire || ""), esc(r.organisation || ""), esc(r.type || x.type || "prospect"), esc(r.etiquettes || "")]), "") : "") : "") +
      (x.resultat ? section("Résultat", "", `<p>${x.resultat.ajoutes} ajouté${x.resultat.ajoutes > 1 ? "s" : ""}, ${x.resultat.completes} complété${x.resultat.completes > 1 ? "s" : ""}.</p>${(x.resultat.erreurs || []).length ? `<p class="note alerte">${x.resultat.erreurs.map(esc).join("<br>")}</p>` : ""}`) : "");
  }

  // Une personne vue dans une app mais sans fiche : la fiche est créée au premier geste (note, tâche, étiquette…)
  async function assurerFiche(p) {
    if (p.contact) return p.contact.id;
    const r = await crm({ action: "contact.enregistrer", contact: { nom: p.nom, courriel: p.courriel, cellulaire: p.cellulaire, type: "client", holdingai_uid: p.uid, apps: [...p.apps] } });
    etat.crmFiche = "c:" + r.contact.id;
    return r.contact.id;
  }
  async function gesteCrm(corps, fait) {
    try { await crm(corps); if (fait) toast(fait); await crmCharger(); return true; }
    catch (e) { toast(e.message, true); return false; }
  }
  function ficheCourante() { return etat.d && etat.crmFiche ? personnesCrm(etat.d).find((g) => g.cle === etat.crmFiche) : null; }

  async function clicCrm(b) {
    const g = b.dataset.crm;
    if (b.dataset.fiche) { const aCote = etat.vue === "crm" && (etat.crmOnglet || "utilisateurs") === "utilisateurs" && crmLarge(); etat.crmFiche = b.dataset.fiche; etat.crmEdition = false; rendre();
      if (aCote) { const v = document.querySelector(".volet"); if (v) v.scrollTop = 0; } else window.scrollTo({ top: 0 }); return true; }
    if (b.dataset.crmFiltre) { etat.crmFiltre = b.dataset.crmFiltre; rendre(); return true; }
    if (b.dataset.crmPfEffacer) { etat.crmProfil = {}; rendre(); return true; }
    if (b.dataset.crmOrgStatut !== undefined) { etat.crmOrgStatut = b.dataset.crmOrgStatut; rendre(); return true; }
    if (b.hasAttribute("data-crm-etape-fiche")) { const p = ficheCourante(); if (!p) return true;
      try { const id = await assurerFiche(p); await gesteCrm({ action: "contact.enregistrer", contact: { id, etape: b.dataset.crmEtapeFiche } }, `Étape : ${NOM_ETAPE[b.dataset.crmEtapeFiche]}.`); } catch (e) { toast(e.message, true); }
      return true; }
    // Organisations (fiches), étape de vente, problèmes d'envoi
    if (b.dataset.crmOrgfiche) { etat.vue = "crm"; etat.crmOnglet = "organisations"; etat.crmOrgFiche = b.dataset.crmOrgfiche; etat.crmOrgEdition = false; etat.crmFiche = null; etat.ajouterHistorique = true; rendre(); window.scrollTo({ top: 0 }); return true; }
    if (b.dataset.crmOrgEtape) { const o = orgsCrm().find((x) => x.id === etat.crmOrgFiche); if (o) await gesteCrm({ action: "organisation.enregistrer", organisation: { id: o.id, etape: b.dataset.crmOrgEtape } }, `Étape : ${NOM_ETAPE[b.dataset.crmOrgEtape]}.`); return true; }
    if (b.dataset.crmOrgCreer) { const r = await gesteCrm({ action: "organisation.enregistrer", organisation: { nom: b.dataset.crmOrgCreer } }, "Fiche d’entreprise créée."); if (r) rendre(); return true; }
    if (b.dataset.problemeRegler) { await gesteCrm({ action: "probleme.regler", id: b.dataset.problemeRegler, regle: b.dataset.regle !== "non" }, b.dataset.regle === "non" ? "Problème rouvert." : "Problème marqué réglé."); return true; }
    if (b.dataset.crmNoteSuppr) { if (await confirmer({ titre: "Supprimer cette note ?", texte: "Elle sera effacée pour de bon.", bouton: "Supprimer" })) gesteCrm({ action: "note.supprimer", id: b.dataset.crmNoteSuppr }, "Note supprimée."); return true; }
    if (!g) return false;
    if (g === "liste") { etat.crmFiche = null; etat.crmEdition = false; etat.crmImport = null; etat.crmNouveauCode = null; rendre(); return true; }
    if (g === "nouveau") { etat.crmFiche = "nouveau"; etat.crmEdition = true; rendre(); return true; }
    if (g === "modifier") { etat.crmEdition = true; rendre(); return true; }
    if (g === "annuler") { etat.crmEdition = false; etat.crmNouveauCode = null; if (etat.crmFiche === "nouveau") etat.crmFiche = null; rendre(); return true; }
    if (g === "supprimer") { const p = ficheCourante(); if (!p || !p.contact) return true;
      if (await confirmer({ titre: `Supprimer la fiche de ${p.nom} ?`, texte: "Ses notes et ses tâches seront effacées pour de bon. Son compte dans les apps n'est pas touché.", bouton: "Supprimer" })) {
        if (await gesteCrm({ action: "contact.supprimer", id: p.contact.id }, "Fiche supprimée.")) { etat.crmFiche = null; rendre(); } }
      return true; }
    if (g === "oublier-invitation") { const p = ficheCourante(); if (!p || !p.contact) return true;
      await gesteCrm({ action: "contact.enregistrer", contact: { id: p.contact.id, invite_par: null, invite_app: null, invite_le: null } }, "Invitation retirée.");
      return true; }
    if (g === "org-liste") { etat.crmOrgFiche = null; etat.crmOrgEdition = false; rendre(); return true; }
    if (g === "org-ajout" || g === "org-ajout-fermer") { etat.crmOrgAjout = g === "org-ajout"; rendre(); const i = document.querySelector("#f-crm-org [name=nom]"); if (i && etat.crmOrgAjout) i.focus(); return true; }
    if (g === "org-modifier") { etat.crmOrgEdition = true; rendre(); return true; }
    if (g === "org-annuler") { etat.crmOrgEdition = false; rendre(); return true; }
    if (g === "org-supprimer") { const o = orgsCrm().find((x) => x.id === etat.crmOrgFiche); if (!o) return true;
      if (await confirmer({ titre: `Supprimer ${o.nom} ?`, texte: "La fiche d’entreprise est effacée pour de bon. Les contacts restent, sans entreprise reliée.", bouton: "Supprimer" })) {
        if (await gesteCrm({ action: "organisation.supprimer", id: o.id }, "Entreprise supprimée.")) { etat.crmOrgFiche = null; rendre(); } }
      return true; }
    if (g === "importer") { etat.crmImport = { type: "prospect" }; rendre(); return true; }
    if (g === "apercu") { const x = etat.crmImport; x.texte = $("#crm-import-texte").value; x.type = $("#crm-import-type").value; x.etiquette = $("#crm-import-etiquette").value.trim(); x.apercu = lireCsv(x.texte); x.resultat = null; rendre(); return true; }
    if (g === "lancer-import") { const x = etat.crmImport, a = x.apercu; if (!a || !a.rangs.length) return true;
      if (a.rangs.length > 1000) { toast("Maximum de 1000 lignes à la fois.", true); return true; }
      const lignes = a.rangs.map((r) => ({ ...r, type: r.type || x.type, etiquettes: [r.etiquettes, x.etiquette].filter(Boolean).join(",") }));
      b.disabled = true;
      try { x.resultat = await crm({ action: "importer", lignes }); x.apercu = null; x.texte = ""; toast("Import terminé."); await crmCharger(); }
      catch (e) { toast(e.message, true); b.disabled = false; }
      return true; }
    return false;
  }
  async function soumettreCrm(form) {
    const fd = new FormData(form), v = (k) => String(fd.get(k) || "").trim();
    if (form.id === "f-crm-contact") {
      const org = orgsCrm().find((o) => o.id === v("organisation_id"));
      const contact = { nom: v("nom"), organisation_id: org ? org.id : null, organisation: v("organisation") || (org ? org.nom : ""), courriel: v("courriel"), cellulaire: v("cellulaire"), type: v("type"), etape: v("etape") || (v("type") === "prospect" && !form.dataset.id ? "a_contacter" : null), source: v("source"),
        etiquettes: v("etiquettes").split(",").map((x) => x.trim()).filter(Boolean), apps: fd.getAll("apps"),
        code_testeur: v("code_testeur").toUpperCase(), profil: v("profil"), aisance: v("aisance"), cohorte: v("cohorte"), campagne: v("campagne").toLowerCase() };
      const p = ficheCourante();
      if (form.dataset.id) contact.id = form.dataset.id; else if (p && p.uid) contact.holdingai_uid = p.uid;
      try { const r = await crm({ action: "contact.enregistrer", contact }); toast(contact.id ? "Fiche enregistrée." : "Contact ajouté."); etat.crmFiche = "c:" + r.contact.id; etat.crmEdition = false; etat.crmNouveauCode = null; await crmCharger(); }
      catch (e) { toast(e.message, true); }
      return;
    }
    if (form.id === "f-crm-org") {
      const organisation = { nom: v("nom"), genre: v("genre"), ville: v("ville"), site: v("site"), app: v("app") || null, etape: v("etape"), groupe: v("groupe") };
      if (form.dataset.id) organisation.id = form.dataset.id;
      try { const r = await crm({ action: "organisation.enregistrer", organisation }); toast(organisation.id ? "Entreprise enregistrée." : "Entreprise ajoutée."); etat.crmOrgAjout = false; etat.crmOrgFiche = r.organisation.id; etat.crmOrgEdition = false; await crmCharger(); }
      catch (e) { toast(e.message, true); }
      return;
    }
    if (form.id === "f-crm-invitation") {
      const gens = personnesCrm(etat.d), invite = gens.find((g) => g.cle === v("invite")), par = gens.find((g) => g.cle === v("par"));
      if (!invite || !par) { toast("Choisissez les deux personnes.", true); return; }
      if (invite.cle === par.cle) { toast("Une personne ne peut pas s'inviter elle-même.", true); return; }
      try {
        const garder = etat.crmFiche;
        const idPar = await assurerFiche(par), idInvite = await assurerFiche(invite);
        etat.crmFiche = garder;
        await gesteCrm({ action: "contact.enregistrer", contact: { id: idInvite, invite_par: idPar, invite_app: v("app") || null, invite_le: v("le") || null } }, `Invitation inscrite : ${par.nom} › ${invite.nom}.`);
      } catch (e) { toast(e.message, true); }
      return;
    }
    const p = ficheCourante(); if (!p) return;
    try {
      const id = await assurerFiche(p);
      if (form.id === "f-crm-note") await gesteCrm({ action: "note.ajouter", contact_id: id, texte: v("texte") }, "Note ajoutée.");
      if (form.id === "f-crm-tache") await gesteCrm({ action: "tache.ajouter", contact_id: id, titre: v("titre"), echeance: v("echeance") || null }, "Tâche ajoutée.");
      if (form.id === "f-crm-courriel") {
        if (!(await confirmer({ titre: `Envoyer ce courriel à ${p.courriel} ?`, texte: `De ${v("de")}, objet « ${v("sujet")} ».`, bouton: "Envoyer" }))) return;
        await gesteCrm({ action: "courriel.envoyer", contact_id: id, de: v("de"), sujet: v("sujet"), texte: v("texte") }, "Courriel envoyé.");
        await charger(true); // le courriel envoyé paraît dans l'activité
      }
    } catch (e) { toast(e.message, true); }
  }
  const MOTS = { "crm.ajout": "CRM", "crm.suppression": "CRM", "crm.etape": "CRM", "crm.courriel": "CRM", "crm.import": "CRM", "commis.idee": "Idée", "commis.nouveaute": "Nouveauté", "fanion.idee": "Idée", "fanion.nouveaute": "Nouveauté", "plumeau.idee": "Idée", "plumeau.nouveaute": "Nouveauté", "plumeau.compte": "Compte", "tiroir.foyer": "Foyer", "gousset.demande": "Demande d'accès", "commis.avis": "Avis", "commis.foyer": "Foyer", "fanion.avis": "Avis", "fanion.groupe": "Groupe", "fanion.demande": "Demande de jeu", "fanion.terrain": "Terrain", "acces.inviter": "Accès", "acces.role": "Accès", "acces.retirer": "Accès", "courriel.etat": "Courriel", "courriel.repondre": "Courriel", "compte.testeurs": "Testeurs bêta", "compte.testeur": "Testeur bêta", "compte.avis_testeur": "Avis de testeur", "compte.animation": "Animation", "vigie.decouverte": "Découverte", "vigie.mission": "Mission", "vigie.passage": "Passage de La Vigie", "prospecteur.decision": "Prospecteur", "prospecteur.verification": "Prospecteur", "prospecteur.idees": "Prospecteur", "gtm.brouillon": "Brouillon GTM" };
  const GESTES = { publie: "publié sur le site", attente: "remis en attente", ecarte: "écarté", essai: "essai prolongé", activer: "forfait activé pour 12 mois", retirer: "forfait retiré", traitee: "marquée comme traitée", traite: "marqué comme traité", atraiter: "remis à traiter", repondu: "réponse envoyée", annoncer: "annoncée dans l'app", recue: "à lire", etudiee: "à l'étude", prevue: "prévue", faite: "faite", non: "non retenue" };
  const ROLES = { proprio: "Propriétaire", gestion: "Gestion", lecture: "Consultation" };
  const gesteJournal = (j) => { const x = j.detail || {};
    if (/^crm\./.test(j.action)) return j.action === "crm.ajout" ? `contact ajouté (${TYPES_CRM[x.type] || ""})` : j.action === "crm.suppression" ? "fiche supprimée" : j.action === "crm.etape" ? `étape : ${NOM_ETAPE[x.etape] || x.etape}` : j.action === "crm.courriel" ? `courriel envoyé : ${x.sujet || ""}` : j.action === "crm.import" ? "import d'une liste" : "";
    if (j.app === "console") return x.geste === "inviter" ? `accès donné (${ROLES[x.role] || ""})` : x.geste === "role" ? `rôle changé (${ROLES[x.role] || ""})` : "accès retiré";
    if (j.action === "gousset.demande") return (ETATS_DEMANDE[x.statut] || [x.statut])[0].toLowerCase();
    if (j.action === "vigie.mission") return x.nouvelle ? "mission créée" : x.statut === "pause" ? "mission en pause" : "mission modifiée";
    if (j.action === "vigie.passage") return `${x.lus || 0} lus, ${x.gardes || 0} gardés${x.erreurs ? `, ${x.erreurs} sources en erreur` : ""}`;
    if (j.action === "vigie.decouverte") return (STATUTS_DECOUVERTE[x.statut] || [x.statut || ""])[0].toLowerCase();
    if (j.action === "gtm.brouillon") return "brouillon créé depuis La Vigie";
    if (j.action === "prospecteur.verification") return `vérifiée par Samuel : ${((VERDICTS_PR[x.verdict] || [""])[0]).toLowerCase()}`;
    if (j.action === "prospecteur.idees") return `${x.nombre || ""} idées de Samuel`;
    if (j.action === "prospecteur.decision") return x.statut === "envoyee" ? "envoyée dans Nouvelle app" : (STATUTS_PR[x.statut] || [x.statut || ""])[0].toLowerCase();
    if (j.action === "plumeau.compte") return x.geste === "bloquer" ? "IA coupée" : "IA rendue";
    if (j.action === "commis.idee" || j.action === "plumeau.idee") return [GESTES[x.statut] || "", x.repondu ? "réponse envoyée" : ""].filter(Boolean).join(", ");
    return GESTES[x.etat || x.geste] || ""; };
  function vueAcces(d) {
    const gens = d.acces || [];
    return section("Donner l'accès à quelqu'un", "La personne ouvre console.letabli.ai, entre son courriel et reçoit un code de connexion, comme vous. Aucun courriel d'invitation n'est envoyé : donnez-lui l'adresse vous-même.",
      `<form class="invite" id="f-invite"><label>Courriel<input id="in-invite" type="email" required maxlength="200" autocomplete="off" placeholder="prenom@exemple.com"></label>
        <label>Ce qu'elle peut faire<select id="in-role"><option value="lecture">Consulter seulement</option><option value="gestion">Consulter, publier les avis et gérer les forfaits</option></select></label>
        <button class="btn" type="submit">Autoriser</button></form>`) +
      section("Qui a accès", "Vous seul pouvez donner, changer ou retirer un accès.",
        table([{ t: "Personne" }, { t: "Rôle" }, { t: "Depuis" }, { t: "Dernière connexion" }, { t: "Geste" }], gens.map((g) => [
          `<span class="nom">${esc(g.courriel)}</span>`, `<span class="tampon ${g.role === "lecture" ? "neutre" : ""}">${esc(ROLES[g.role] || g.role)}</span>`, esc(jour(g.ajoute)), esc(g.vu ? ilYA(g.vu) : "jamais"),
          g.role === "proprio" ? "" : `<div class="gestes"><button class="lien" data-acces="${esc(g.id)}" data-role="${g.role === "lecture" ? "gestion" : "lecture"}">${g.role === "lecture" ? "Autoriser" : "Restreindre"}</button><button class="lien" data-acces="${esc(g.id)}" data-role="">Retirer</button></div>`]), "")) + sectionChatgpt();
  }
  // Accès › ChatGPT : la connexion MCP en lecture seulement (Francois, 18 décembre 2026)
  let CHATGPT = null;
  async function chargerChatgpt() {
    CHATGPT = { en: true };
    try { CHATGPT = await appel({ action: "chatgpt.connexions" }); } catch (e) { CHATGPT = { erreur: e.message }; }
    if (etat.vue === "acces") rendre();
  }
  function sectionChatgpt() {
    if (etat.role !== "proprio") return "";
    if (!CHATGPT) setTimeout(chargerChatgpt, 0);
    const x = CHATGPT || { en: true };
    const corps = x.en ? `<p class="charge">Lecture de la connexion…</p>` : x.erreur ? `<p class="vide alerte">${esc(x.erreur)}</p>`
      : !x.connexions.length ? `<p class="vide">ChatGPT n’est pas connecté.</p>`
      : `<p>Connecté depuis le ${esc(jour(x.connexions[x.connexions.length - 1].cree))}. Dernier appel : ${esc(x.connexions[0].dernier_appel ? ilYA(x.connexions[0].dernier_appel) : "jamais")}. Appels des dernières 24 heures : ${x.appels_24h} sur 200.</p><div class="gestes"><button class="btn pale" data-chatgpt-retirer>Retirer l’accès de ChatGPT</button></div>`;
    return section("ChatGPT", "En lecture seulement : les apps et leurs fonctions, les trouvailles et la liste du matin. Ce qu’il lit est envoyé à OpenAI. Jamais les briefs.", corps);
  }
  function vueJournal(d) {
    return section("Journal", "Chaque geste fait dans la console, du plus récent au plus ancien.",
      table([{ t: "Geste" }, { t: "Par" }, { t: "App" }, { t: "Quand" }], d.commis.journal.map((j) => {
        const x = j.detail || {};
        return [`<span class="nom">${esc(MOTS[j.action] || j.action)} : ${esc(j.cible || "")}</span><small>${esc([gesteJournal(j), x.raison || ""].filter(Boolean).join(", "))}</small>`, esc(j.qui || ""), j.app === "console" ? "Console" : puce(j.app), esc(moment(j.cree))];
      }), "Aucun geste pour l'instant."));
  }

  // ---------- Viralité : combien de nouveaux chaque utilisateur amène, par app
  // Commis, Gousset, Tiroir : console_viralite() de chaque projet (parrainages, membres invités, partages propres à l'app).
  // L’Établi – Compte : console_viralite() des invitations communes à toutes les apps (bouton « Inviter quelqu'un »,
  //   lien compte.letabli.ai/i/CODE/app) : partages, ouvertures du lien, arrivées (nouveau compte ou première visite).
  // Fanion (groupes, parrain « ref ») et Plumeau : calculés avec les données déjà chargées.
  // Tout est lu seulement à l'ouverture de l'onglet.
  async function viralite() {
    if (etat.viraliteEnCours) return;
    etat.viraliteEnCours = true;
    const apps = ["commis", "gousset", "tiroir", "compte"];
    const res = await Promise.allSettled(apps.map((a) => pontApp(a, { action: "viralite" })));
    etat.viralite = Object.fromEntries(apps.map((a, i) => [a, res[i].status === "fulfilled" ? res[i].value : { unites: [], membres: [], partages: [], erreur: res[i].reason.message }]));
    etat.viraliteEnCours = false;
    if (etat.vue === "viralite") rendre();
  }
  const pct = (n, sur) => (sur ? `${Math.round((100 * n) / sur)} %` : "–");
  const facteur = (n) => (n == null ? "–" : n.toFixed(2).replace(".", ","));
  const mediane = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const duree = (ms) => (ms == null ? "–" : ms < 3600e3 ? "moins d'une heure" : ms < 2 * JOUR ? pl(Math.round(ms / 3600e3), "heure", "heures") : pl(Math.round(ms / JOUR), "jour", "jours"));
  // x = { unites:[{id,nom,cree,parrain}], membres:[{unite,cree,invite}], partages:[{unite,cree,canal}] } (données propres à l'app)
  // h = invitations HoldingAI de cette app : { partages, ouvertures, arrivees } (déjà filtrées sur l'app)
  function mesureVirale(x, h, depuis) {
    const dans = (c) => t(c) >= depuis;
    const us = x.unites || [], parId = new Map(us.map((u) => [u.id, u]));
    const nouveaux = us.filter((u) => dans(u.cree)), parraines = nouveaux.filter((u) => u.parrain);
    const invites = (x.membres || []).filter((m) => m.invite && dans(m.cree));
    const arrivees = h.arrivees.filter((a) => dans(a.cree));
    const ouvertures = h.ouvertures.filter((o) => dans(o.cree)).length;
    const partages = (x.partages || []).filter((p) => dans(p.cree)).length + h.partages.filter((p) => dans(p.cree)).length;
    const venus = parraines.length + arrivees.length;
    const cycles = [...parraines.map((u) => { const p = parId.get(u.parrain); return p ? t(u.cree) - t(p.cree) : null; }), ...arrivees.map((a) => a.delai)].filter((v) => v != null && v >= 0);
    return { total: us.length, nouveaux: nouveaux.length, venus, nouveauxComptes: arrivees.filter((a) => a.nouveau).length, invites: invites.length, partages, ouvertures,
      conversion: ouvertures ? arrivees.length / ouvertures : partages ? venus / partages : null, k: us.length ? (venus + invites.length) / us.length : null, cycle: mediane(cycles) };
  }
  function ambassadeurs(app, x, h, nomDe, depuis) {
    const us = x.unites || [], parId = new Map(us.map((u) => [u.id, u])), score = new Map();
    const plus = (cle, nom, champ) => { if (!cle) return; const s = score.get(cle) || { app, nom, venus: 0, invites: 0, partages: 0 }; s[champ]++; score.set(cle, s); };
    const nomU = (id) => (parId.get(id) || {}).nom || "Compte retiré";
    us.filter((u) => u.parrain && t(u.cree) >= depuis).forEach((u) => plus(app + u.parrain, nomU(u.parrain), "venus"));
    (x.membres || []).filter((m) => m.invite && t(m.cree) >= depuis).forEach((m) => plus(app + m.unite, nomU(m.unite), "invites"));
    (x.partages || []).filter((p) => t(p.cree) >= depuis).forEach((p) => plus(app + p.unite, nomU(p.unite), "partages"));
    h.arrivees.filter((a) => t(a.cree) >= depuis).forEach((a) => plus(app + "h" + a.parrain, nomDe(a.parrain), "venus"));
    h.partages.filter((p) => t(p.cree) >= depuis).forEach((p) => plus(app + "h" + p.profil, nomDe(p.profil), "partages"));
    return [...score.values()];
  }
  const APPS_VIRALES = [["commis", "foyers"], ["fanion", "groupes"], ["gousset", "comptes"], ["tiroir", "foyers"], ["plumeau", "comptes"], ["seuil", "comptes"], ["voute", "comptes"], ["pourquoi", "comptes"], ["nostalgie", "comptes"], ["echange", "comptes"], ["vestibule", "comptes"], ["donne", "comptes"], ["escale", "comptes"], ["debours", "comptes"], ["coupdemain", "comptes"], ["remise", "comptes"], ["bobine", "comptes"], ["accord", "comptes"]];
  // Sondage de recommandation (NPS) : déplacé de Messages › Idées vers GTM › Viralité (Francois, 8 décembre 2026)
  function sectionSondage(d) {
    const so = ((d.retour || {}).sondages || []).slice().sort((a, b) => t(b.cree) - t(a.cree));
    const recents = so.filter((x) => Date.now() - t(x.cree) < 90 * JOUR);
    const nps = recents.length ? Math.round(100 * (recents.filter((x) => x.note >= 9).length - recents.filter((x) => x.note <= 6).length) / recents.length) : null;
    return section("Sondage : recommanderiez-vous l'app?", "Posé dans l'app après 10 jours d'usage, puis tous les 3 mois. 9-10 : promoteurs (l'app leur propose de la faire découvrir). 0-6 : détracteurs (l'app leur demande ce qui accroche).",
      chiffres([[nps == null ? "–" : (nps > 0 ? "+" : "") + nps, "recommandation (NPS, 90 jours)"], [recents.length, "réponses au sondage (90 jours)"]]) +
      table([{ t: "Note", n: 1 }, { t: "Pourquoi" }, { t: "Foyer ou groupe" }, { t: "Quand" }], so.slice(0, 100).map((x) => [`<b>${x.note}</b> ${puce(x.app || "commis")}`, esc(x.raison || ""), esc(x.foyer || ""), esc(moment(x.cree))]), "Aucune réponse au sondage pour l'instant."));
  }
  // ---------- GTM › Agents et Bêta en direct (Francois, 15 décembre 2026 : « Envoie 1 et 2 »)
  // Les agents viennent de gtm_agents (base de la console); rien n’est inventé : sans action, la carte dit « Pas encore actif ».
  // L’entonnoir lit les codes testeur, les événements et les réponses du bêta (compte commun) : lecture seulement, rien n’est envoyé.
  const ETAPES_BETA = [["code", "Code créé"], ["arrivee", "Arrivée"], ["m1", "1re mission réussie"], ["m3", "3e mission réussie"], ["reponses", "Réponse de fin"]];
  // Une seule correction par étape, écrite d’avance (aucun appel à l’IA); Francois l’approuve, la modifie ou la refuse
  const CORRECTIONS_BETA = {
    arrivee: "Francois écrit lui-même aux testeurs qui n’ont pas encore utilisé leur code, avec le lien direct. La console ne leur envoie rien.",
    m1: "Proposer la première mission dès l’arrivée, avec le guide, au lieu de la laisser dans le menu.",
    m3: "Dès qu’une mission est réussie, montrer tout de suite la suivante et combien il en reste.",
    reponses: "Afficher les questions de fin juste après la 3e mission, quand le testeur est encore dans l’app.",
  };
  const lireAgents = (d) => rpc("console_gtm_agents", { p_espace: etat.espace }).then((r) => { d.gtmAgents = (r || {}).agents || []; d.gtmBeta = (r || {}).beta || []; }, (e) => { d.gtmAgents = { erreur: e.message }; });
  function entonnoirBeta(d) {
    const e = d.betaEntonnoir; if (!e || e.erreur) return null;
    const apps = (e.apps || []).map((a) => { const n = ETAPES_BETA.map(([k]) => (a.etapes || {})[k] || 0); let pire = null;
      for (let i = 1; i < n.length; i++) { const perdus = n[i - 1] - n[i]; if (perdus > 0 && (!pire || perdus > pire.perdus)) pire = { i, perdus, de: n[i - 1] }; }
      return { ...a, n, pire }; });
    let pire = null; for (const a of apps) if (a.pire && (!pire || a.pire.perdus > pire.perdus)) pire = { ...a.pire, app: a };
    return { ...e, apps, pire };
  }
  function blocDecrochage(en) {
    if (!en || !en.pire) return `<p class="vide">Pas encore de décrochage à montrer : aucun testeur n’a encore franchi d’étape.</p>`;
    const p = en.pire, k = ETAPES_BETA[p.i][0], app = p.app.app, prop = ((etat.d || {}).gtmBeta || []).find((x) => x.cle === `beta:${app}:${k}`);
    const texte = prop && prop.texte ? prop.texte : CORRECTIONS_BETA[k] || "", st = prop ? prop.statut : "a_valider";
    const fin = st === "approuvee" ? "Approuvée par vous. Rien n’est envoyé : c’est à vous de l’appliquer." : st === "refusee" ? `Refusée${prop.motif ? ` : ${prop.motif}` : "."}` : "";
    const gestes = `data-app="${esc(app)}" data-etape="${k}" data-perdus="${p.perdus}" data-de="${p.de}"`;
    return `<div class="ag-decroche"><b>Où ça décroche :</b> ${esc(nomApp[app] || app)}, entre « ${esc(ETAPES_BETA[p.i - 1][1])} » et « ${esc(ETAPES_BETA[p.i][1])} » : ${p.perdus} sur ${p.de} s’arrêtent.
      <p><b>Correction proposée${prop && prop.version > 1 ? " (votre version)" : ""} :</b> ${esc(texte)}</p>
      ${fin ? `<p class="ag-dec">${esc(fin)}</p>` : `<div class="rangee"><button class="btn" data-beta-dec="approuver" ${gestes}>Approuver</button><button class="btn pale" data-beta-dec="modifier" ${gestes}>Modifier</button><button class="btn pale" data-beta-dec="refuser" ${gestes}>Refuser</button></div>`}</div>`;
  }
  function vueAgents(d) {
    const A = d.gtmAgents;
    if (!A) return `<p class="charge">Lecture…</p>`;
    if (A.erreur) return `<p class="vide alerte">Les agents n’ont pas pu être lus : ${esc(A.erreur)}</p>`;
    const actifs = A.filter((a) => a.etat === "actif").length, en = entonnoirBeta(d);
    const carte = (a) => { const marche = a.etat === "actif", prop = a.proposition, cout = a.cout_mois_cents;
      const decroche = a.role === "analyste" || a.role === "activation";
      return `<article class="fx-theme ag-carte"><div class="ag-tete"><h4>${esc(a.nom)}</h4><span class="eng-et ${marche ? "partage" : "pause"}">${marche ? "En marche" : "En pause"}</span></div>
        <p class="ag-cadence">${esc(a.cadence || "")}</p>
        <dl class="ag-dl"><dt>Rôle</dt><dd>${esc(a.mission || "")}</dd>
        <dt>Indicateur suivi</dt><dd>${a.indicateur ? esc(a.indicateur) : `<span class="vide-mot">À préciser</span>`}</dd>
        <dt>Proposition de la semaine</dt><dd>${prop ? esc(prop.texte) : `<span class="vide-mot">Pas encore actif</span>`}</dd>
        <dt>Coût IA du mois</dt><dd>${cout != null ? esc(argent(cout, "usd")) : `<span class="vide-mot">Pas encore actif</span>`}</dd></dl>
        ${decroche ? `<div class="ag-beta"><h5>Bêta en direct</h5>${blocDecrochage(en)}</div>` : ""}
        <button class="btn pale" data-agent-etat="${esc(a.role)}" data-vers="${marche ? "arrete" : "actif"}">${marche ? "Pause" : "Démarrer"}</button></article>`; };
    return section(`Agent <span class="compte-titre">${A.length}</span>`, actifs ? `${actifs} en marche sur ${A.length}.` : "Tous en pause : aucun agent n’agit encore. Un agent en marche prépare des propositions; rien ne part sans votre accord.",
      `<div class="fx-grille ag-grille">${A.map(carte).join("")}</div>`);
  }
  function vueBetaDirect(d) {
    const en = entonnoirBeta(d);
    if (!d.betaEntonnoir) return `<p class="charge">Lecture…</p>`;
    if (!en) return `<p class="vide alerte">Le bêta n’a pas pu être lu : ${esc(d.betaEntonnoir.erreur || "")}</p>`;
    const app = (a) => { const max = Math.max(1, ...a.n);
      return `<article class="fx-theme bd-app"><h4>${esc(nomApp[a.app] || a.nom || a.app)}</h4>
        <ol class="bd-etapes">${ETAPES_BETA.map(([k, mot], i) => { const pire = a.pire && a.pire.i === i;
          return `<li class="${pire ? "pire" : ""}"><span class="bd-mot">${esc(mot)}</span><progress class="bd-barre" max="${max}" value="${a.n[i]}" aria-hidden="true"></progress><b>${a.n[i]}</b>${i && a.n[i - 1] && a.n[i] <= a.n[i - 1] ? `<small>${Math.round(a.n[i] / a.n[i - 1] * 100)} %</small>` : "<small></small>"}</li>`; }).join("")}</ol>
        ${(a.etapes || {}).passes != null ? `<p class="bd-note">À part : <b>${a.etapes.passes}</b> ${a.etapes.passes > 1 ? "ont passé" : "a passé"} les premiers pas${a.n[1] ? ` (sur ${a.n[1]} arrivée${a.n[1] > 1 ? "s" : ""})` : ""}.</p>` : ""}
        ${!a.n[0] && a.n[1] ? `<p class="bd-note">Ses codes n’ont pas d’app attachée : ils sont comptés plus bas, dans « Codes sans app ». Ses arrivées viennent de ces codes.</p>` : ""}
        ${!a.n[1] ? `<p class="bd-note">Aucune arrivée reçue de cette app pour l’instant.</p>` : ""}
        ${a.pire ? `<p class="bd-note">Le plus gros décrochage : entre « ${esc(ETAPES_BETA[a.pire.i - 1][1])} » et « ${esc(ETAPES_BETA[a.pire.i][1])} » (${a.pire.perdus} sur ${a.pire.de}).</p>` : `<p class="bd-note">Personne n’a encore commencé.</p>`}
        ${a.note ? `<p class="bd-note">${esc(a.note)}</p>` : ""}</article>`; };
    return section("Bêta en direct", `Lu à ${esc(new Intl.DateTimeFormat("fr-CA", { hour: "numeric", minute: "2-digit" }).format(new Date(en.maj || Date.now())))}. Lecture seulement : rien n’est envoyé aux testeurs. Les testeurs internes ne sont pas comptés.`,
      `<div class="fx-grille bd-grille">${en.apps.map(app).join("")}</div>` +
      (en.sans_app && en.sans_app.code ? `<p class="bd-note">Codes sans app : ${en.sans_app.code} créé${en.sans_app.code > 1 ? "s" : ""}, ${en.sans_app.arrivee || 0} utilisé${(en.sans_app.arrivee || 0) > 1 ? "s" : ""}. Chacun compte dans l’app où le testeur arrive.</p>` : "")) +
      section("Analyste et Activation", "L’étape où le plus de gens décrochent, toutes apps confondues, et une seule correction.", `<article class="fx-theme">${blocDecrochage(en)}</article>`);
  }
  // Gestes des Agents et du Bêta en direct : tout passe par la base (propriétaire seulement); rien n’est envoyé aux testeurs
  // Choix de la marque : gardé dans ce navigateur, puis la console relit l’espace choisi (le serveur refuse un espace non permis)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-espace]"); if (!b || b.dataset.espace === etat.espace) return;
    etat.espace = b.dataset.espace; try { localStorage.setItem("console.espace", etat.espace); } catch {}
    charger(true);
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-agent-etat],[data-beta-dec]"); if (!b || !etat.d || b.disabled) return;
    const d = etat.d;
    try {
      b.disabled = true;
      if (b.dataset.agentEtat) {
        await rpc("console_gtm_agent_etat", { p_espace: etat.espace, p_role: b.dataset.agentEtat, p_etat: b.dataset.vers });
        await lireAgents(d); rendre(); toast(b.dataset.vers === "actif" ? "En marche. Il ne fera rien sans votre accord." : "En pause."); return;
      }
      const { app, etape } = b.dataset, perdus = Number(b.dataset.perdus), de = Number(b.dataset.de), quoi = b.dataset.betaDec;
      const deja = (d.gtmBeta || []).find((x) => x.cle === `beta:${app}:${etape}`), texte = deja && deja.texte ? deja.texte : CORRECTIONS_BETA[etape];
      let motif = null, contenu = null;
      if (quoi === "modifier") {
        const r = await saisir({ titre: "Modifier la correction", info: "Votre version remplace celle proposée. Elle reste à approuver.", texte, bouton: "Garder", etiquette: "Correction" });
        if (!r || !r.texte) { b.disabled = false; return; }
        contenu = { schema_version: 1, agent: "analyste", action: "correction_beta", etape, texte: r.texte.slice(0, 500), perdus, de };
      }
      if (quoi === "refuser") {
        const r = await saisir({ titre: "Refuser la correction", info: `« ${texte} »`, bouton: "Refuser", etiquette: "Pourquoi? (une phrase)" });
        if (!r || !r.texte) { b.disabled = false; return; }
        motif = r.texte.slice(0, 500);
      }
      const p = await rpc("console_beta_correction", { p_espace: etat.espace, p_app: app, p_etape: etape, p_texte: texte, p_perdus: perdus, p_de: de });
      await rpc("gtm_decider", { p_id: p.id, p_version: p.version, p_action: quoi, p_motif: motif, p_contenu: contenu });
      await lireAgents(d); rendre(); toast(quoi === "approuver" ? "Approuvée. Rien n’est envoyé aux testeurs." : quoi === "refuser" ? "Refusée." : "Votre version est gardée; elle reste à approuver.");
    } catch (err) { b.disabled = false; toast(err.message, true); }
  });
  function vueViralite(d) {
    const per = etat.viralitePeriode || "30", depuis = per === "30" ? Date.now() - 30 * JOUR : 0;
    const v = etat.viralite;
    if (!v) { viralite(); }
    const hai = (v && v.compte) || { profils: [], partages: [], ouvertures: [], arrivees: [], acces: [] };
    const profil = new Map((hai.profils || []).map((p) => [p.id, p]));
    const nomDe = (id) => (profil.get(id) || {}).nom || "Sans prénom";
    const haiDe = (app) => ({
      partages: (hai.partages || []).filter((p) => cleApp(p.app) === app),
      ouvertures: (hai.ouvertures || []).filter((o) => cleApp(o.app) === app),
      arrivees: (hai.arrivees || []).filter((a) => cleApp(a.app) === app).map((a) => ({ ...a, delai: profil.get(a.parrain) ? t(a.cree) - t(profil.get(a.parrain).cree) : null })),
    });
    // Apps sans données propres : leurs comptes HoldingAI (première visite) et les arrivées
    const parCompte = (app) => ({ unites: (hai.acces || []).filter((x) => cleApp(x.app) === app).map((x) => ({ id: x.profil, nom: nomDe(x.profil), cree: x.premiere })), membres: [], partages: [] });
    const f = d.fanion || { groupes: [] }, gr = f.groupes || [];
    const parRef = (r) => gr.find((g) => g.id === r || g.nom === r || g.code === r);
    const propres = {
      commis: v && v.commis, gousset: v && v.gousset, tiroir: v && v.tiroir,
      fanion: { unites: gr.map((g) => ({ id: g.id, nom: g.nom, cree: g.cree, parrain: g.ref ? (parRef(g.ref) || {}).id || g.ref : null })), membres: [], partages: [] },
      plumeau: { unites: ((d.plumeau || {}).comptes || []).map((c) => ({ id: c.user_id, nom: c.prenom, cree: c.cree, parrain: null })), membres: [], partages: [] },
    };
    const joueursInvites = gr.reduce((s, g) => s + Math.max(0, (Number(g.joueurs) || 0) - 1), 0);
    const mesures = APPS_VIRALES.map(([app, unite]) => {
      const x = app in propres ? propres[app] : v ? parCompte(app) : null;
      return { app, unite, x, h: haiDe(app), m: x ? mesureVirale(x, haiDe(app), depuis) : null };
    });
    if (per === "tout") { const mf = mesures.find((l) => l.app === "fanion").m; mf.invites = joueursInvites; mf.k = mf.total ? (mf.venus + joueursInvites) / mf.total : null; }
    const ok = mesures.filter((l) => l.m);
    const somme = (k) => ok.reduce((s, l) => s + l.m[k], 0);
    const tot = { nouveaux: somme("nouveaux"), venus: somme("venus"), invites: somme("invites"), partages: somme("partages"), ouvertures: somme("ouvertures"), total: somme("total") };
    const kGlobal = tot.total ? (tot.venus + tot.invites) / tot.total : null;
    const erreurs = ["commis", "gousset", "tiroir", "compte"].filter((a) => v && v[a] && v[a].erreur).map((a) => `${a === "compte" ? "Invitations L’Établi" : nomApp[a]} : ${esc(v[a].erreur)}`);
    const choix = `<div class="filtres" role="group" aria-label="Période">${[["30", "30 derniers jours"], ["tout", "Depuis le début"]].map(([k, m]) => `<button class="filtre" data-viralite-periode="${k}" aria-pressed="${per === k}">${m}</button>`).join("")}</div>`;
    const amb = [...(v ? mesures.flatMap((l) => (l.x ? ambassadeurs(l.app, l.app in propres ? l.x : { unites: [], membres: [], partages: [] }, l.h, nomDe, depuis) : [])) : [])]
      .filter((a) => a.venus || a.invites || a.partages).sort((a, b) => b.venus + b.invites - (a.venus + a.invites) || b.partages - a.partages).slice(0, 15);
    const passages = (hai.arrivees || []).filter((a) => !a.nouveau && t(a.cree) >= depuis);
    const cp = (d.compte || {}).comptes || [];
    const multi = cp.filter((c) => (c.apps || []).filter((a) => cleApp(a.app) !== "holdingai").length >= 2);
    return `<section class="section"><h2>Viralité</h2><p class="sous">Combien de nouveaux chaque utilisateur amène. Au-dessus de 1, chaque utilisateur en amène plus d'un et l'app grandit seule ; sous 1, la croissance dépend de vos efforts.</p>${choix}
      ${v ? "" : `<p class="charge">Lecture des parrainages, des invitations et des partages…</p>`}
      ${erreurs.length ? `<div class="bandeau">Certaines données n'ont pas pu être lues. ${erreurs.join(" ; ")}</div>` : ""}
      ${chiffres([[tot.nouveaux, per === "30" ? "nouveaux depuis 30 jours" : "inscrits au total"], [pct(tot.venus, tot.nouveaux), "venus par une invitation"], [tot.invites, "invités dans un foyer ou un groupe"], [tot.partages, "partages de l'app"], [tot.ouvertures, "liens d'invitation ouverts"], [facteur(kGlobal), "facteur K, toutes apps"]])}</section>` +
      section("Par app", "Venus : parrainages propres à l'app et arrivées par le lien d'invitation L’Établi. Ouvertures : visites du lien d'invitation. Conversion : arrivées ÷ ouvertures (ou venus ÷ partages quand le lien n'est pas encore utilisé). Facteur K : (venus + invités) ÷ inscrits. Cycle viral : délai typique entre l'inscription de la personne qui invite et l'arrivée de celle qu'elle amène.",
        table([{ t: "App" }, { t: "Nouveaux", n: 1 }, { t: "Venus", n: 1 }, { t: "Invités", n: 1 }, { t: "Partages", n: 1 }, { t: "Ouvertures", n: 1 }, { t: "Conversion", n: 1 }, { t: "Facteur K", n: 1 }, { t: "Cycle viral" }],
          mesures.map(({ app, unite, m }) => m ? [`${puce(app)}<small>${esc(pl(m.total, unite.replace(/s$/, ""), unite))}</small>`, m.nouveaux, `${m.venus}<small>${pct(m.venus, m.nouveaux)}</small>`,
            app === "fanion" && per === "30" ? "<small>total seulement</small>" : ["commis", "tiroir", "fanion"].includes(app) ? m.invites : "<small>–</small>", m.partages, m.ouvertures,
            m.conversion == null ? "–" : `${Math.round(m.conversion * 100)} %`, `<b>${facteur(m.k)}</b>`, esc(duree(m.cycle))] : [puce(app), "…", "", "", "", "", "", "", ""]), "")) +
      section("Ambassadeur", "Les personnes, foyers et groupes qui amènent le plus de monde. Un bon endroit pour dire merci, ou leur offrir un mois.",
        table([{ t: "Qui" }, { t: "App" }, { t: "Venus", n: 1 }, { t: "Invités", n: 1 }, { t: "Partages", n: 1 }],
          amb.map((a) => [`<span class="nom">${esc(a.nom)}</span>`, puce(a.app), a.venus, a.invites, a.app === "fanion" ? "–" : a.partages]),
          per === "30" ? "Personne n'a invité, parrainé ou partagé depuis 30 jours." : "Personne n'a encore invité, parrainé ou partagé.")) +
      section("D'une app à l'autre", "Les comptes L’Établi qui utilisent au moins deux apps, et ceux qui ont découvert une autre app grâce à une invitation.",
        `${chiffres([[multi.length, multi.length > 1 ? "personnes sur 2 apps ou plus" : "personne sur 2 apps ou plus"], [pct(multi.length, cp.length), "des comptes L’Établi"], [passages.length, passages.length > 1 ? "comptes venus d'une autre app par invitation" : "compte venu d'une autre app par invitation"]])}` +
        table([{ t: "Personne" }, { t: "App utilisée" }], multi.map((c) => [`<span class="nom">${esc(c.nom || "Sans nom")}</span>`, pucesApps(c.apps || [])]), "Aucune personne n'utilise encore deux apps.")) +
      section("Pas encore mesuré", "",
        `<ul class="note-liste"><li>L'Escale n'a pas encore d'app : ses invitations seront comptées dès qu'elle chargera porte.js.</li>
        <li>Le Fanion : les partages restent dans Firebase jusqu'à sa sortie ; seuls les groupes parrainés et les joueurs ajoutés sont comptés.</li>
        <li>Les liens de parrainage propres au Commis (?ref=) ne comptent pas leurs ouvertures ; ceux du bouton « Inviter quelqu'un » les comptent.</li></ul>`);
  }

  // ---------- infra : où vit chaque app, état des sites et ce qui reste à faire.
  // Relevé du 28 novembre 2026 (tour des 15 sites sur ordinateur et téléphone), mis à jour le 6 décembre 2026
  // (messagerie, forfait Cloudflare, fenêtre « écran d'accueil »), puis le 8 décembre 2026 (bêta du Fanion, 20 projets Supabase). À tenir à jour quand une app change d'hébergement ou de base.
  const INFRA_RELEVE = "8 décembre 2026";
  // [app, site, adresse de l'app, hébergement, projet Supabase, état du site, note]
  const INFRA = [
    ["commis", "lecommis.ai", "app.lecommis.ai", "Worker lecommis (sert aussi la console)", "L’Établi – Console et Commis", "pret", ""],
    ["voute", "lavoute.ai", "app.lavoute.ai/app", "Worker la-voute; relais du guide : la-voute-agent", "Le Seuil et La Voûte", "pret", "Partage sa base avec Le Seuil et La Nostalgie."],
    ["seuil", "leseuil.ai", "app.leseuil.ai", "Worker leseuil", "Le Seuil et La Voûte", "pret", ""],
    ["nostalgie", "lanostalgie.ai", "app.lanostalgie.ai", "Worker lanostalgie", "Le Seuil et La Voûte", "pret", ""],
    ["debours", "ledebours.ai", "app.ledebours.ai", "Worker le-debours", "Le Débours", "corrige", "Pages Conditions et Confidentialité ajoutées; « Nous écrire » vers bonjour@letabli.ai."],
    ["fanion", "lefanion.ai", "app.lefanion.ai", "GitHub Pages (app) + Worker pelland (site); bêta : Worker fanion-beta (beta.lefanion.ai)", "Le Fanion; bêta : Le Fanion bêta", "pret", "Bêta en ligne depuis le 7 décembre : beta.lefanion.ai, base de test à part, textos et courriels simulés."],
    ["echange", "lechange.ai", "app.lechange.ai", "Worker lechange (dépôt le-fanion)", "L'Échange", "pret", ""],
    ["gousset", "legousset.ai", "app.legousset.ai", "Cloudflare Pages + Worker le-gousset-site", "Le Gousset", "pret", ""],
    ["plumeau", "leplumeau.ai", "app.leplumeau.ai", "Cloudflare Pages + Worker le-plumeau-site", "Le Plumeau", "pret", ""],
    ["donne", "ladonne.ai", "app.ladonne.ai", "GitHub Pages (dépôt le-tapis)", "Le Tapis", "pret", ""],
    ["tiroir", "letiroir.ai", "app.letiroir.ai", "Worker le-tiroir", "Le Tiroir", "corrige", "Portrait de Louis-Philippe permis; visites suivantes réparées le 27 nov."],
    ["pourquoi", "lepourquoi.ai", "app.lepourquoi.ai", "Cloudflare Pages", "Le Pourquoi", "pret", ""],
    ["escale", "lescale.ai", "app.lescale.ai", "Worker lescale", "L'Escale", "corrige", "Pages Conditions et Confidentialité ajoutées."],
    ["vestibule", "levestibule.ai", "app.levestibule.ai", "Cloudflare Pages + Worker levestibule-courriel", "Le Vestibule", "pret", ""],
    ["coupdemain", "lecoupdemain.ai", "app.lecoupdemain.ai", "Workers lecoupdemain-app et lecoupdemain-site", "Le Coup de main", "pret", ""],
    ["remise", "laremise.ai", "app.laremise.ai", "Workers laremise-app et laremise-site", "La Remise", "pret", ""],
    ["bobine", "", "", "Worker bobine-beta (bêta); app pas encore publiée", "La Bobine", "horsligne", "Bêta seulement, réservé aux testeurs."],
    ["accord", "", "", "Worker laccord-app (app.laccord.ai), pas encore publié", "L’Accord", "horsligne", "Créée le 1er décembre 2026 : reliée au compte commun, base vide, site et app pas encore en ligne. Couleur provisoire."],
    ["holdingai", "letabli.ai", "compte.letabli.ai", "Worker holdingai-compte (compte); site dans le dépôt Epicerie", "L’Établi – Compte", "corrige", "Bouton « Console » retiré du site le 29 nov."],
  ];
  // À faire › Infra (14 décembre 2026) : lu dans infra-a-faire.md (equipe-produit, tenu par la session My Prompt), comme la plateforme.
  // Plus de liste écrite dans le code : la console suit le fichier envoyé par « Actualiser ». « Fait » retire la ligne.
  // « En cours » (Francois, 15 décembre 2026) : seulement les tâches d’infra à très court terme, marquées [urgent] dans le fichier,
  // juste sous Plateforme. Sans marque, rien ne paraît ici; toute la liste reste dans « Travail à faire » avec son estimation.
  function sectionInfraAFaire() {
    if (etat.role !== "proprio") return "";
    const l = lignesPlateforme("infra").filter((t) => t.urgent);
    if (!l.length) return "";
    return section(`Infra <span class="compte-titre">${l.length}</span>`, "", `<div class="taches">${l.map((t) => `<div class="ligne-tache">${puce("holdingai")}<div class="ligne-raison"><span class="sorte">Infra</span><b>${esc(t.texte)}</b><small>${esc([t.ou ? `Où : ${t.ou}` : "", t.qui !== "Francois" ? t.qui : "", t.taille ? (TAILLES.find(([k]) => k === t.taille) || [])[1] : "À estimer"].filter(Boolean).join(" · "))}</small></div><div class="ligne-gestes"><button class="btn pale" type="button" data-plateforme-fait="${esc(t.texte)}" data-liste="infra">Fait</button></div></div>`).join("")}</div>`);
  }
  // En direct (demande de Francois, 8 décembre 2026) : le Worker de la console visite chaque adresse (/api/etat-sites,
  // résultat gardé 2 minutes) et dit si elle répond, en combien de temps et quelle version est en ligne.
  function chargerSites(forcer) {
    if (etat.sitesEnCours) return;
    etat.sitesEnCours = true; if (etat.vue === "infra") rendre();
    fetch("/api/etat-sites" + (forcer ? "?frais=1" : ""), { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error("code " + r.status); return r.json(); })
      .then((j) => { etat.sites = j; })
      .catch((e) => { etat.sites = { erreur: String(e && e.message || e) }; })
      .finally(() => { etat.sitesEnCours = false; if (etat.vue === "infra") rendre(); });
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-infra-verifier]")) chargerSites(true); });
  // 1. État des apps (Francois, 12 décembre 2026) : une ligne par app, un point vert ou rouge par adresse, l’app ouverte ou fermée
  // (lu sur la vraie page : la page « arrive bientôt » des apps fermées jusqu’à la fin du bêta) et la version. Seuls les problèmes ressortent.
  const sansTitre = (sous, corps) => `<section class="section">${sous ? `<p class="sous">${sous}</p>` : ""}${corps}</section>`;
  function sectionEtatApps() {
    if (!etat.sites && !etat.sitesEnCours) setTimeout(() => chargerSites(false), 0);
    const bouton = `<button type="button" class="btn pale" data-infra-verifier ${etat.sitesEnCours ? "disabled" : ""}>${etat.sitesEnCours ? "Vérification…" : "Vérifier"}</button>`; // « Vérifier », en haut à droite (Francois, 17 décembre 2026)
    const j = etat.sites;
    if (!j) return sansTitre("", `<p class="note">Vérification en cours…</p>`);
    if (j.erreur) return sansTitre("", `<p class="note">La vérification n'a pas pu se faire (${esc(j.erreur)}).</p>${bouton}`);
    const par = Object.fromEntries(j.sites.map((x) => [x.h, x]));
    const sec = (ms) => (ms / 1000).toLocaleString("fr-CA", { maximumFractionDigits: 1 }) + " s";
    const point = (x, h) => !h ? `<span class="gris">—</span>` : !x ? `<span class="gris">non vérifié</span>`
      : x.ici ? `<span class="point-etat ok" aria-hidden="true"></span>Répond`
      : !x.ok ? `<span class="point-etat panne" aria-hidden="true"></span><b>En panne</b> <small>${esc(x.code ? "code " + x.code : x.erreur || "")}</small>`
      : x.ms > 3000 ? `<span class="point-etat lent" aria-hidden="true"></span>Lent · ${sec(x.ms)}` : `<span class="point-etat ok" aria-hidden="true"></span>Répond`;
    const ouverte = (x, h) => !h || !x || !x.ok ? `<span class="gris">—</span>` : x.fermee ? `<span class="tampon neutre">Fermée</span>` : `<span class="tampon">Ouverte</span>`;
    const beta = (k) => { const x = (j.betas || {})[k]; return BETAS[k] ? (x ? point(x, x.h) : `<span class="point-etat ok" aria-hidden="true"></span>Répond`) : `<span class="gris">—</span>`; };
    const lignes = INFRA.filter(([k, site, app]) => site || app || BETAS[k]).map(([k, site, app]) => { const a = par[app];
      return [k === "holdingai" ? `<span class="app">${mini("holdingai")}L'Établi</span>` : puce(k), point(par[site], site), point(a, app), ouverte(a, app), beta(k), a && a.version ? `<small>${esc(a.version)}</small>` : `<span class="gris">—</span>`]; });
    const en = j.sites.filter((x) => !x.ok), quand = new Date(j.quand).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" });
    return sansTitre("", `<div class="titre-ligne"><p class="sous">Vérifié à ${quand}.</p>${bouton}</div>` +
      (en.length ? `<div class="bandeau"><b>En panne :</b> ${en.map((x) => esc(x.h)).join(", ")}</div>` : `<p class="note">Toutes les adresses répondent.</p>`) +
      table([{ t: "App" }, { t: "Site" }, { t: "App" }, { t: "Ouverte?" }, { t: "Bêta" }, { t: "Version" }], lignes, ""));
  }
  // Infra en quatre blocs, du plus urgent au moins consulté (Francois, 12 décembre 2026) : État des apps, Envois, Courriels reçus,
  // Où vit chaque app. « Reste à faire » va dans À faire (gestes de Francois); « Bon à savoir » et la phrase d’introduction sont retirés.
  // Une page par bloc, choisie dans le sous-menu d’Infra (Francois, 12 décembre 2026)
  function vueInfra(d) {
    const v = etat.vue;
    if (v === "infra-envois") return sectionEnvoisEchec() + sectionEnvoisApps() + sectionMessagerie();
    if (v === "infra-courriels") return vueAiguillage() + sectionBloques(d || etat.d || {});
    if (v === "infra-ou") return sectionOuVit();
    return sectionEtatApps();
  }
  function sectionMessagerie() {
    // Section « Info » visible, sans le titre repliable « Comment part un message » (Francois, 17 décembre 2026)
    return section("Info", "", `<ul class="note-liste"><li><b>Textos</b> : Twilio, numéro +1 438 901-7219 (région de Montréal), service de messagerie « L'Établi ». Envoi vers le Canada seulement, décision du 8 décembre 2026. Il ne reste qu'un service Verify, « Letabli », pour les codes de connexion par texto.</li>
        <li><b>Courriels</b> : depuis bonjour@letabli.ai, par Cloudflare Email Sending (activé le 1er décembre; DNS cf-bounce et DMARC ajoutés). Le Worker lecommis a la liaison EMAIL (console.letabli.ai/api/envoyer).</li>
        <li><b>Fonction « envoyer »</b> du projet L’Établi – Compte : limites de 10 envois par heure, 30 par jour et par personne, 3 par jour au même destinataire; seuls les liens vers les apps de L'Établi passent.</li>
        <li><b>Cloudflare</b> : forfait Workers Paid depuis le 1er décembre (${cad(5 * TAUX)} par mois).</li></ul>`);
  }
  // Un seul tableau : site, adresse de l’app, hébergement, projet Supabase, et comment rouvrir une app fermée.
  // Colonne « Tour du 28 nov. » : le verdict du tour des 15 sites (6e champ d’INFRA), remis le 13 décembre 2026 (Francois)
  const VERDICT_TOUR = { pret: ["Prêt", ""], corrige: ["Corrigé", "attente"], horsligne: ["Hors ligne", "neutre"] };
  function sectionOuVit() {
    const lien = (a) => (a ? `<a href="https://${esc(a)}/" target="_blank" rel="noopener">${esc(a)}</a>` : `<span class="gris">—</span>`);
    const par = Object.fromEntries(((etat.sites || {}).sites || []).map((x) => [x.h, x]));
    return `<section class="section">` +
      table([{ t: "App" }, { t: "Site" }, { t: "App en ligne" }, { t: "Tour du 28 nov." }, { t: "Hébergement" }, { t: "Projet Supabase" }],
        INFRA.map(([k, site, app, h, sb, tour, note]) => [k === "holdingai" ? `<span class="app">${mini("holdingai")}L'Établi</span>` : puce(k), lien(site), lien(app),
          VERDICT_TOUR[tour] ? `<span class="tampon ${VERDICT_TOUR[tour][1]}">${VERDICT_TOUR[tour][0]}</span>` : `<span class="gris">—</span>`,
          esc(h) + ((par[app] || {}).fermee ? `<small>Fermée jusqu’à la fin du bêta. Pour la rouvrir : README de l’app, section « Fermeture ».</small>` : "") + (note ? `<small>${esc(note)}</small>` : ""), esc(sb)]), "") + `</section>`;
  }

  // ---------- V3 (brief « Nouvelle console », 6 décembre 2026) : menu principal, puis les outils. Pas de sélecteur global :
  // chaque écran a ses propres filtres. Un écran à sous-onglets a une clé par sous-onglet (ex. « couts » dans Finance).
  // Arborescence de Francois (document « Arborescence », 8 décembre 2026) : Messages juste sous Aujourd’hui; CRM et Finance au menu principal;
  // Outils = Automatisations, Infra, Journal, Accès
  // « À décider » et « En cours » dans le menu (Francois, 16 décembre 2026) : En cours = le travail à faire, propriétaire seulement
  const SECTIONS = [["aujourdhui", "À décider"], ["travail", "En cours"], ["developpement", "Développement"], ["soutien", "Communication"], ["applications", "Application"], ["contenu", "Contenu"], ["vigie", "La Vigie"], ["gtm", "GTM"], ["crm", "CRM"], ["finance", "Finance"]];
  const OUTILS = [["automatisations", "Automatisation"], ["infra", "Infra"], ["journal", "Journal"]]; // + Engins et Accès pour le propriétaire
  // Icônes du menu et de la barre du bas (maquette de la console, 7 décembre 2026)
  const ICONES = {
    developpement: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg>',
    mosaika: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"/></svg>',
    travail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
    aujourdhui: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    applications: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    contenu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H8l-4 4z"/></svg>',
    vigie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    gtm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 19l6-6 4 4 6-8"/></svg>',
    outils: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.6-.6-.6-2.6z"/></svg>',
    engins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
    automatisations: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5"/></svg>',
    crm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.7c1.7.8 2.7 2.5 3 5.3"/></svg>',
    soutien: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18v12H3z"/><path d="M3 7l9 6 9-6"/></svg>',
    finance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M16.5 7.5c-.8-1.3-2.4-2-4.5-2-2.6 0-4.3 1.3-4.3 3.2 0 4.6 9.1 2.2 9.1 6.9 0 1.9-1.9 3.4-4.8 3.4-2.2 0-4-.8-4.8-2.4"/></svg>',
    infra: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/></svg>',
    journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
    acces: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  };
  const SOUS = {
    automatisations: [["automatisations", "Service"], ["taches", "Tâche"]],
    // Infra repliable comme Contenu : une page par bloc (Francois, 12 décembre 2026; « Outils » reste un simple titre)
    infra: [["infra", "État des apps"], ["infra-envois", "Envoi"], ["infra-courriels", "Courriel reçu"], ["infra-ou", "Où vit chaque app"]],
    contenu: [["contenu", "Animation"], ["textes", "Texte"], ["standards", "Standard"]], // « Apps » déplacé dans Communication › Idée › Nouvelle app (Francois, 16 décembre 2026)
    gtm: [["gtm", "Campagne"], ["agents", "Agent"], ["viralite", "Viralité"]], // Agents (Francois, 15 décembre 2026); Bêta en direct est sur Applications
    soutien: [["courriels", "Courriel"], ["idees", "Idée"], ["trouvailles", "Trouvaille"], ["echanges", "Échanges"], ["problemes", "Problème"], ["beta", "Bêta"]], // Trouvaille déplacée de La Vigie (Francois, 17 décembre 2026) // Bêta ajouté (Francois, 12 décembre 2026); ce qui attend un geste est dans À faire
    // La Vigie : une seule page, sans onglets (Missions, Découvertes, Trouvailles, Sources; Francois, 12 décembre 2026)
    finance: [["finance", "Sommaire"], ["revenus", "Revenu"], ["couts", "Coût"]],
  };
  // Rubriques dont les sous-onglets vivent dans le menu (sous-menu) plutôt qu’en pastilles en haut de la page : Contenu et Soutien (Francois, 7 décembre 2026)
  // Depuis l’arborescence (8 décembre 2026) : toutes les rubriques à sous-pages, sauf Finance qui garde ses onglets en haut de la page
  const SOUS_MENU = ["contenu", "gtm", "crm", "automatisations", "infra"];
  const CRM_ONGLETS = [["utilisateurs", "Utilisateur"], ["organisations", "Entreprise"]]; // « Ventes et partenariats » : statut d’une entreprise; « Testeurs » : statut d’un utilisateur (Francois, 12 décembre 2026). // Testeurs : déplacé d’Applications (Francois, 11 décembre 2026)
  const PARENT = {}; for (const [p, l] of Object.entries(SOUS)) for (const [k] of l) PARENT[k] = p;
  // Les anciennes adresses et les anciens onglets mènent à leur nouvelle place
  const ANCIENNES = { "beta-direct": "applications", activation: "applications", comptes: "crm", traiter: "aujourdhui", soutien: "courriels", atraiter: "courriels", aiguillage: "infra-courriels", veille: "vigie" };
  const APPS = ["echange", "gousset", "pourquoi", "commis", "fanion", "seuil", "plumeau", "vestibule", "tiroir", "voute", "donne", "nostalgie", "escale", "debours", "coupdemain", "remise", "bobine", "accord"] /* Réception IA retirée : elle ne fait pas partie de L’Établi (Francois, 12 décembre 2026) */.map((k) => [k, nomApp[k]]);
  const DESCRIPTIONS = {
    standards: "", // phrase retirée (Francois, 12 décembre 2026)
    travail: "Tout le travail qui reste, app par app, avec une estimation de temps.",
    developpement: "Publié par Claude chaque matin à 7 h : le travail de développement par app et ce qui attend votre décision.",
    aujourdhui: "Ce qui demande un geste : les décisions à prendre, les suivis du CRM, puis les essais à documenter.",
    applications: "Inscriptions, activations et taux par application, avec la liste des utilisateurs dans le CRM.",
    nouvelles: "Vos idées pour les apps, nouvelles ou actuelles, de la première phrase jusqu’à la vraie fonction.",
    contenu: "Les outils de production et de révision du contenu des applications.", terrains: "Les terrains de golf du Fanion, du club reçu jusqu’à l’app : le même parcours que les animations.", textes: "Les textes des applications.",
    vigie: "Missions et leurs sources, découvertes, Le Prospecteur.",
    veille: "Les sites que La Vigie surveille.",
    gtm: "Campagnes, brouillons et résultats commerciaux.", viralite: "Invitations, recommandations et inscriptions qu’elles amènent, et le sondage de recommandation.",
    automatisations: "Dernier et prochain passage, erreurs et dépenses des services automatiques.", taches: "Les tâches planifiées dans les bases : dernier et prochain passage, erreurs.",
    crm: "", // phrase retirée (Francois, 12 décembre 2026)
    atraiter: "Tout ce qui arrive : courriels, idées, trouvailles, problèmes et avis des testeurs. Ce qui est traité sort de la liste.",
    courriels: "Les courriels reçus aux adresses de L’Établi.", idees: "Idées des membres et nouveautés.", trouvailles: "", echanges: "Les dossiers de ChatGPT, de Claude et les vôtres : propositions, analyses, objections et décisions. Vous seul approuvez.",
    problemes: "Questions et problèmes signalés par les membres dans les apps.",
    beta: "Les commentaires des testeurs : leurs avis de vive voix et ce qu’ils envoient depuis un bêta.",
    aiguillage: "Les courriels envoyés aux adresses recus+…@letabli.ai, et les apps qui les reçoivent.",
    mosaika: "Les trois marques au même endroit, et où on en est des objectifs de l’année 1.",
    finance: "Revenus, coûts et résultat net en dollars canadiens, par application.", revenus: "Ventes lues dans Stripe et paiements reçus.", couts: "Frais fixes et variables, en dollars canadiens.",
    engins: "Les morceaux de code qu’une app peut prendre à une autre : où ils vivent, s’ils sont déjà partagés, qui en profiterait.", infra: "", "infra-envois": "", "infra-courriels": "", "infra-ou": "", journal: "Les gestes faits dans la console.", acces: "Qui peut ouvrir la console.",
  };
  const titreVue = (v) => PARENT[v] === "infra" ? (SOUS.infra.find(([k]) => k === v) || [])[1] : // sans « Infra · » devant (Francois, 15 décembre 2026)
    (PARENT[v] ? [...SECTIONS, ...OUTILS].find(([k]) => k === PARENT[v])[1] : ([["mosaika", "Mosaika"], ...SECTIONS, ...OUTILS, ["engins", "Engin"], ["acces", "Accès"]].find(([k]) => k === v) || [])[1]);
  // Filtre par application, posé sur les écrans qui en ont besoin
  const filtreApp = (garder) => `<label class="filtre-app">Application <select data-filtre-app><option value="">Toutes les applications</option>${APPS.filter(([k]) => !garder || garder.includes(k)).map(([k, m]) => `<option value="${k}" ${etat.app === k ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>`;
  const J30 = (v) => t(v) && Date.now() - t(v) < 30 * JOUR;
  const tamponRaccord = `<span class="tampon neutre">À raccorder</span>`;
  const indispo = (raison) => `<span class="gris">Indisponible</span><small>${esc(raison)}</small>`;

  // Chiffres d’une app, avec leur source. null = la console ne lit pas cette donnée pour cette app.
  function chiffresApp(d, k) {
    const c = d.compte || {};
    if (k === "commis") { const fo = d.commis.foyers || []; return { inscrits: fo.length, mot: "foyers", nouveaux: fo.filter((f) => J30(f.cree)).length, clients: fo.filter((f) => forfaitCommis(f).cle === "paye").length, source: "base du Commis" }; }
    if (k === "fanion") { const g = d.fanion.groupes || []; return { inscrits: g.length, mot: "groupes", nouveaux: g.filter((x) => J30(x.cree)).length, clients: g.filter((x) => forfaitFanion(x).cle === "paye").length, source: "Fanion" }; }
    if (k === "tiroir") { const x = d.tiroir || {}, fo = x.foyers || []; return { inscrits: fo.length, mot: "foyers", nouveaux: fo.filter((f) => J30(f.cree)).length, clients: fo.filter((f) => forfaitTiroir(f).cle === "paye").length, source: "base du Tiroir", erreur: x.erreur }; }
    if (k === "plumeau") { const x = d.plumeau || {}, cp = x.comptes || []; return { inscrits: cp.length, mot: "comptes", nouveaux: cp.filter((f) => J30(f.cree)).length, clients: null, gratuit: true, source: "base du Plumeau", erreur: x.erreur }; }
    if (k === "gousset") { const x = d.gousset || {}, cp = x.comptes || []; return { inscrits: cp.length, mot: "comptes", nouveaux: cp.filter((f) => J30(f.cree)).length, clients: null, source: "base du Gousset", erreur: x.erreur }; }
    if (k === "reception") return { horsConsole: "Comptes propres à l’app, pas encore lus par la console." };
    const g = (c.comptes || []).map((x) => (x.apps || []).find((a) => cleApp(a.app) === k)).filter(Boolean);
    return { inscrits: g.length, mot: g.length > 1 ? "personnes l’ont ouverte" : "personne l’a ouverte", nouveaux: g.filter((v) => J30(v.premiere)).length, clients: null, source: "compte L’Établi", erreur: c.erreur };
  }
  const AVEC_AVIS = ["commis", "fanion"];
  const avisDe = (d, k) => (k === "commis" ? d.commis.avis : k === "fanion" ? d.fanion.avis : []) || [];
  const coutsDe = (d, k) => (d.couts || []).filter((c) => J30(c.cree) && (!k || (c.app || "commis") === k)).reduce((s, c) => s + Number(c.cout_usd || 0), 0);

  // Aperçu : avis, clients, inscriptions et coûts, selon l’application choisie dans l’en-tête
  function tuiles(d) {
    const k = etat.app, apps = k ? [k] : APPS.map(([a]) => a);
    const tuile = (mot, v, detail, raison) => `<div class="tuile"><span class="tuile-mot">${mot}</span>${raison ? `<b class="indispo">Indisponible</b><small>${esc(raison)}</small>` : `<b>${v}</b>${detail ? `<small>${detail}</small>` : ""}`}</div>`;
    const ch = apps.map((a) => [a, chiffresApp(d, a)]);
    const payants = ch.filter(([, x]) => x.clients != null && !x.erreur);
    const fiche = k ? ch[0][1] : null;
    // Seule la tuile « Clients payants » reste, sans sa ligne de détail; « Avis reçus » et « Inscriptions » retirées (Francois, 12 décembre 2026)
    return `<div class="tuiles">` +
      tuile("Clients payants", payants.reduce((s, [, x]) => s + x.clients, 0), "",
        payants.length ? "" : fiche && fiche.erreur ? `Données illisibles : ${fiche.erreur}` : fiche && fiche.gratuit ? "L’app est gratuite." : "La console ne lit pas de forfait payant pour cette app.") +
      // Le tableau blanc des apps est dans Développement (Francois, 18 décembre 2026)
      `</div>`;
  }

  // La file « À traiter » : une ligne par app et par raison, avec le geste à faire
  // En cours › « Produire » (Francois, 18 décembre 2026) : une tâche « Une session » va dans la file de travail (console_production).
  // La tâche planifiée « Produire les tâches » la fait sans rien publier, puis la marque prête; le résumé revient ici et dans À décider.
  // PROD : déclarée plus haut, près de lignesPlateforme
  const ETATS_PROD = { demandee: ["Demandée", "attente"], en_cours: ["En cours", "neutre"], prete: ["Prête : à approuver", ""], bloquee: ["Bloquée", "refus"] };
  async function chargerProd() {
    PROD = { en: true, taches: [] };
    try { PROD = await appel({ action: "production" }); } catch (e) { PROD = { erreur: e.message, taches: [] }; }
    // Les tâches faites par Claude sont aussi notées « faites » dans la liste du brief, pour qu’elles n’y reviennent pas
    for (const y of (PROD.taches || []).filter((y) => y.statut === "faite")) {
      const f = ((BRIEFS[y.liste] || {}).fiche || {}); if (!f.brief) continue;
      let faits = []; try { faits = JSON.parse((f.feuille || {}).texte || "[]"); } catch { faits = []; }
      if (!faits.includes(cleLigne(y.tache)) && !PROD_NOTEES.has(y.id) && String(f.brief.texte).toLowerCase().includes(cleLigne(y.tache).slice(0, 40))) { PROD_NOTEES.add(y.id); try { await plateformeFait(y.tache, y.liste, true); } catch { /* réessayé au prochain chargement */ } }
    }
    if (["travail", "aujourdhui"].includes(etat.vue)) rendre();
  }
  const prodPret = () => { if (etat.role !== "proprio") return null; if (!PROD) setTimeout(chargerProd, 0); return PROD && !PROD.en && !PROD.erreur ? PROD : null; };
  const prodTache = (liste, quoi) => { const P = prodPret(); return P ? P.taches.find((y) => y.liste === liste && cleLigne(y.tache) === cleLigne(quoi) && ETATS_PROD[y.statut]) : null; };
  function celluleProd(x) {
    if (!x.fait || x.qui !== "Une session") return "";
    if (!prodPret()) return PROD && PROD.erreur ? `<small class="gris">File illisible</small>` : "";
    const p = prodTache(x.fait, x.quoi);
    if (!p) return `<button class="btn" type="button" data-prod-demander="${esc(x.quoi)}" data-liste="${esc(x.fait)}" data-ou="${esc(x.ou || "")}" data-taille="${esc(x.taille || "")}">Produire</button>`;
    const [mot, cls] = ETATS_PROD[p.statut];
    const quand = p.statut === "demandee" ? `demandée ${moment(p.cree)}` : p.statut === "en_cours" ? `commencée ${moment(p.debut || p.maj)}` : moment(p.maj);
    return `<span class="tampon ${cls}">${esc(mot)}</span><small>${esc(quand)}</small>${p.statut === "prete" || p.statut === "bloquee" ? `<button class="lien" type="button" data-prod-voir="${esc(p.id)}">Voir</button>` : ""}${["demandee", "bloquee"].includes(p.statut) ? ` <button class="lien" type="button" data-prod-annuler="${esc(p.id)}">Annuler</button>` : ""}`;
  }
  async function voirProd(p) {
    const lignes = [p.resume ? `Ce que Claude a fait : ${p.resume}` : "", p.attend ? `Attend votre oui : ${p.attend}` : "", p.branche ? `Où est le travail : ${p.branche}` : ""].filter(Boolean).join("\n\n");
    if (p.statut !== "prete") return confirmer({ titre: p.tache, texte: lignes || "Claude n’a pas laissé de note.", bouton: "OK" });
    if (await confirmer({ titre: p.tache, texte: `${lignes || "Claude n’a pas laissé de note."}\n\nPour publier, dites « publie » dans la session de la console. « Fait » retire la tâche de la liste.`, bouton: "Fait", non: "Plus tard" })) {
      try { await appel({ action: "production.faite", id: p.id }); await plateformeFait(p.tache, p.liste); await chargerProd(); } catch (err) { toast(err.message, true); }
    }
  }
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-prod-demander],[data-prod-annuler],[data-prod-voir]"); if (!b) return;
    const P = PROD && PROD.taches ? PROD.taches : [];
    if (b.dataset.prodVoir) { const p = P.find((y) => y.id === b.dataset.prodVoir); if (p) voirProd(p); return; }
    if (b.dataset.prodAnnuler) {
      if (!(await confirmer({ titre: "Annuler la demande?", texte: "Claude ne fera pas cette tâche. Elle reste dans la liste, avec son bouton « Produire ».", bouton: "Annuler la demande" }))) return;
      b.disabled = true; try { await appel({ action: "production.annuler", id: b.dataset.prodAnnuler }); await chargerProd(); toast("Demande annulée."); } catch (err) { b.disabled = false; toast(err.message, true); } return;
    }
    const quoi = b.dataset.prodDemander;
    if (!(await confirmer({ titre: "Produire cette tâche?", texte: `« ${quoi} »\n\nClaude la fait seul, dans une copie à part du code, au prochain passage de la tâche « Produire les tâches » (toutes les heures de 7 h à minuit, puis à 2 h et 5 h; votre ordinateur doit être allumé et l’app Claude ouverte). Il ne publie rien, ne change aucune base de données et ne dépense rien : ce qui demande votre oui vous attendra dans À décider.`, bouton: "Produire" }))) return;
    b.disabled = true; b.textContent = "Envoi…";
    try { await appel({ action: "production.demander", liste: b.dataset.liste, tache: quoi, ou: b.dataset.ou, taille: b.dataset.taille }); await chargerProd(); toast("Demandée. Claude la prendra au prochain passage."); }
    catch (err) { b.disabled = false; b.textContent = "Produire"; toast(err.message, true); }
  });
  function fileTaches(d, appSeule, suivis = "") {
    const a = aTraiter(d), r = [];
    const parApp = (items, cle) => { const m = new Map(); for (const x of items) { const k = cle(x) || "holdingai"; m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()]; };
    for (const x of a.avis) {
      const cle = `${x.app}:${x.id}`, qui = (x.app === "commis" ? [x.prenom, x.ville] : [x.prenom, x.groupe]).filter(Boolean).join(", ") || "Sans nom";
      const txt = String(x.texte || ""), court = txt.length > 160 ? txt.slice(0, 157).trimEnd() + "…" : txt;
      r.push({ app: x.app, sorte: "Avis", raison: `Avis de ${qui}${x.etoiles ? ` ${"★".repeat(x.etoiles)}` : ""}`, detail: `« ${court} »` + (x.accord ? "" : " La personne n’a pas accepté l’affichage : l’avis reste privé."),
        gestes: `<button class="btn" data-avis="${esc(cle)}" data-etat="publie" ${x.accord ? "" : "disabled"}>Publier</button><button class="btn pale" data-avis="${esc(cle)}" data-etat="ecarte">Écarter</button>` });
    }
    if (a.paiements.length) r.push({ app: "commis", raison: pl(a.paiements.length, "paiement à relier", "paiements à relier"), sorte: "Paiement", geste: "Relier", vue: "commis" });
    if (a.paiementsTiroir.length) r.push({ app: "tiroir", raison: pl(a.paiementsTiroir.length, "paiement à relier", "paiements à relier"), sorte: "Paiement", geste: "Relier", vue: "tiroir" });
    if (a.acces.length) r.push({ app: "gousset", raison: pl(a.acces.length, "demande d’accès", "demandes d’accès"), sorte: "Accès", geste: "Répondre", vue: "gousset" });
    if (a.demandes.length) r.push({ app: "fanion", raison: pl(a.demandes.length, "demande de jeu", "demandes de jeux"), sorte: "Demande", geste: "Répondre", vue: "fanion" });
    if (a.essais.length) r.push({ app: "commis", raison: pl(a.essais.length, "essai finit cette semaine", "essais finissent cette semaine"), sorte: "Essai", geste: "Voir", vue: "commis", detail: "Rien à faire, sauf pour donner plus de temps." });
    for (const [k, n] of parApp(a.fils, (x) => x.app)) r.push({ app: k, raison: pl(n, "courriel à traiter", "courriels à traiter"), sorte: "Courriel", geste: "Répondre", vue: "courriels" });
    for (const [k, n] of parApp(a.idees.filter((x) => x.type !== "question" && x.source !== "beta"), lieuIdee)) r.push({ app: k, raison: pl(n, "idée à lire", "idées à lire"), sorte: "Idée", geste: "Lire", vue: "idees" });
    for (const [k, n] of parApp(a.idees.filter((x) => x.type !== "question" && x.source === "beta"), lieuIdee)) r.push({ app: k, raison: pl(n, "commentaire du bêta à lire", "commentaires du bêta à lire"), sorte: "Bêta", geste: "Lire", vue: "beta" });
    for (const [k, n] of parApp(a.idees.filter((x) => x.type === "question"), lieuIdee)) r.push({ app: k, raison: pl(n, "question ou problème à traiter", "questions ou problèmes à traiter"), sorte: "Problème", geste: "Ouvrir", vue: "problemes" });
    // Envois en échec (journal des envois) : les essais ne comptent pas
    for (const [k, n] of parApp(problemesCrm().filter((p) => p.statut === "ouvert" && !p.simule), (x) => cleApp(x.app))) r.push({ app: k, raison: pl(n, "invitation non reçue", "invitations non reçues"), sorte: "Envoi", geste: "Voir", vue: "infra", detail: "Prévenir l’organisateur, puis marquer réglé." });
    const erreurs = [["plumeau", d.plumeau], ["tiroir", d.tiroir], ["gousset", d.gousset], ["seuil", d.seuilvoute], ["holdingai", d.compte]]
      .filter(([, x]) => x && x.erreur).map(([k, x]) => ({ app: k, sorte: "Erreur", raison: "Données illisibles", detail: x.erreur, geste: "Réessayer", vue: "actualiser" }));
    if ((d.compte || {}).idees_erreur) erreurs.push({ app: "holdingai", sorte: "Erreur", raison: "Messages de la petite fenêtre commune illisibles", detail: d.compte.idees_erreur, geste: "Réessayer", vue: "actualiser" });
    // Échanges : les propositions soumises à la décision de Francois (Francois, 18 décembre 2026)
    const C = collabPret();
    for (const p of C ? C.propositions.filter((x) => x.statut === "a_approuver") : []) r.push({ app: p.app || "holdingai", sorte: SORTES_PROP[p.sorte] || "Proposition", raison: p.titre,
      detail: `Proposé par ${AUTEURS[p.auteur] || p.auteur}. ${pl(contribsDe(C, "proposition", p.id).length, "contribution", "contributions")} au dossier.`, gestes: `<button class="btn" data-collab-ouvrir="${esc(p.id)}">Ouvrir</button>` });
    // « Produire » : les tâches prêtes ou bloquées attendent Francois (18 décembre 2026)
    const P = prodPret();
    for (const p of P ? P.taches.filter((y) => y.statut === "prete" || y.statut === "bloquee") : []) r.push({ app: "holdingai", sorte: p.statut === "prete" ? "Tâche prête" : "Tâche bloquée", raison: p.tache,
      detail: p.statut === "prete" ? (p.attend ? `Attend votre oui : ${p.attend}` : "Claude l’a faite, sans rien publier.") : p.attend || "Claude a besoin de vous.", gestes: `<button class="btn" data-prod-voir="${esc(p.id)}">Voir</button>` });
    const garde = (x) => appSeule ? x.app === appSeule : !etat.app || x.app === etat.app;
    const ligne = (x) => `<div class="ligne-tache">${puce(x.app)}<div class="ligne-raison">${x.sorte ? `<span class="sorte">${esc(x.sorte)}</span>` : ""}<b>${esc(x.raison)}</b>${x.detail ? `<small>${esc(x.detail)}</small>` : ""}</div><div class="ligne-gestes">${x.gestes ? x.gestes : `${x.plus || ""}${x.brouillon ? `<button class="btn pale" data-ouvrir-brouillon="${esc(x.brouillon)}">${esc(x.geste)}</button>` : `<button class="btn pale" data-aller="${esc(x.vue)}">${esc(x.geste)}</button>`}`}</div></div>`;
    for (const x of d.auto || []) if (x.echecs_7j) erreurs.push({ app: (TACHES[x.nom] || {}).app || "holdingai", sorte: "Erreur", raison: `${(TACHES[x.nom] || {}).mot || x.nom} : ${pl(x.echecs_7j, "échec", "échecs")} en 7 jours`, detail: x.erreur || "", geste: "Voir", vue: "taches" });
    if (d.autoErreur) erreurs.push({ app: "holdingai", sorte: "Erreur", raison: "Tâches planifiées illisibles", detail: d.autoErreur, geste: "Réessayer", vue: "actualiser" });
    if (vigieDe(d).erreur) erreurs.push({ app: "holdingai", sorte: "Erreur", raison: "La Vigie n’a pas pu être lue", detail: vigieDe(d).erreur, geste: "Réessayer", vue: "actualiser" });
    if (gtmDe(d).erreur) erreurs.push({ app: "holdingai", sorte: "Erreur", raison: "Le GTM n’a pas pu être lu", detail: gtmDe(d).erreur, geste: "Réessayer", vue: "actualiser" });
    if (!appSeule) { verifierBriefs();
      if (briefsEtat === "change") r.push({ app: "holdingai", sorte: "Briefs", raison: `Les briefs ont changé : ${nomsApps(briefsApps)}`, detail: `${pl(briefsApps.length, "app à actualiser", "apps à actualiser")} depuis le dossier equipe-produit.`, gestes: `<button class="btn" type="button" data-brief="choisir" ${briefEnvoi ? "disabled" : ""}>${esc(briefEnvoi || "Actualiser")}</button>` });
      if (briefsEtat === "autoriser") r.push({ app: "holdingai", sorte: "Briefs", raison: "Vérifier si les briefs ont changé", detail: "Le navigateur demande de redonner l’accès au dossier equipe-produit. Choisissez « Autoriser à chaque visite » pour ne plus avoir à le faire.", gestes: `<button class="btn pale" type="button" data-brief="choisir" ${briefEnvoi ? "disabled" : ""}>${esc(briefEnvoi || "Vérifier et actualiser")}</button>` }); }
      // « Briefs des apps » n’est plus dans La Vigie (Francois, 15 décembre 2026) : si ce navigateur n’a jamais reçu le dossier, la ligne le demande ici
      if (briefsEtat === "aucun") r.push({ app: "holdingai", sorte: "Briefs", raison: "Choisir le dossier equipe-produit", detail: "Une seule fois par navigateur : ensuite la console voit d’elle-même quand un brief, une feuille de route ou une liste de tâches change.", gestes: `<button class="btn pale" type="button" data-brief="choisir" ${briefEnvoi ? "disabled" : ""}>${esc(briefEnvoi || "Choisir")}</button>` });
    // « Plateforme » (Francois, 14 décembre 2026) : ce qui touche toutes les apps, à part, en haut de « À faire »
    // Les tâches de plateforme-a-faire.md sont dans l’onglet « Travail à faire », avec leur estimation (Francois, 14 décembre 2026)
    const plateforme = appSeule ? [] : [...erreurs.filter((x) => x.app === "holdingai"), ...r.filter((x) => x.app === "holdingai")];
    if (!appSeule) { for (let i = r.length - 1; i >= 0; i--) if (r[i].app === "holdingai") r.splice(i, 1); for (let i = erreurs.length - 1; i >= 0; i--) if (erreurs[i].app === "holdingai") erreurs.splice(i, 1); }
    const demandes = r.filter(garde), errs = erreurs.filter(garde);
    // Découvertes : on peut créer le brouillon GTM d’ici, sans passer par La Vigie
    const decouvertes = vigieDe(d).decouvertes.filter((x) => x.statut === "a_examiner" && garde(x)).map((x) => {
      const b = brouillonDe(d, x.id), enCours = (etat.creations || {})[x.id];
      return { app: x.app, sorte: "La Vigie", raison: x.titre, detail: [x.demo ? "Démonstration" : "", (VERDICTS_CATALOGUE[(x.catalogue || {}).verdict] || "")].filter(Boolean).join(" · "), geste: "Examiner", vue: "vigie",
        plus: b ? `<button class="btn" data-ouvrir-brouillon="${esc(b.id)}">Voir</button>` : `<button class="btn" data-gtm-creer="${esc(x.id)}" ${enCours ? "disabled" : ""}>${enCours ? "Création…" : "Brouillon"}</button>` }; });
    const brouillons = gtmDe(d).brouillons.filter((b) => b.statut === "a_valider" && garde(b)).map((b) => {
      const dec = vigieDe(d).decouvertes.find((x) => x.id === b.decouverte_id);
      return { app: b.app, sorte: "GTM", raison: dec ? `Brouillon tiré de « ${dec.titre} »` : "Brouillon à valider", detail: `Simulation${b.demo ? " · démonstration" : ""}`, geste: "Ouvrir", brouillon: b.id }; });
    // Une seule liste « À faire » (le geste est sur la ligne), puis « À jour » : ce qui n’attend rien, en lignes calmes (maquette, 7 décembre 2026)
    const tout = [...errs, ...demandes, ...decouvertes, ...brouillons];
    const ok = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const pour = etat.app ? ` pour ${esc(nomApp[etat.app])}` : "";
    const aJour = [
      [!errs.length && !plateforme.some((x) => x.sorte === "Erreur"), "Aucune erreur : toutes les sources ont été lues."],
      [!demandes.some((x) => x.sorte === "Avis"), "Aucun avis à approuver."],
      [!demandes.some((x) => x.sorte === "Courriel" || x.sorte === "Idée" || x.sorte === "Bêta" || x.sorte === "Problème"), "Aucun courriel, idée, commentaire du bêta ou problème en attente."],
      [!demandes.some((x) => x.sorte === "Envoi"), "Aucun envoi en échec."],
      [!decouvertes.length, "Aucune découverte de La Vigie à examiner."],
      [!brouillons.length, "Aucun brouillon GTM à valider."],
    ].filter(([v]) => v);
    if (appSeule) return section(`Ce qui vous attend${tout.length ? ` <span class="compte-titre">${tout.length}</span>` : ""}`, "",
      tout.length ? `<div class="taches">${tout.map(ligne).join("")}</div>` : `<div class="taches"><p class="calme">${ok}<span>Rien n’attend de geste pour cette app.</span></p></div>`);
    const secPlateforme = etat.app ? "" : section(`Plateforme${plateforme.length ? ` <span class="compte-titre">${plateforme.length}</span>` : ""}`, "Ce qui touche toutes les apps : le compte commun, l’enveloppe des testeurs, les courriels, les briefs, la console.",
      plateforme.length ? `<div class="taches">${plateforme.map(ligne).join("")}</div>` : `<div class="taches"><p class="calme">${ok}<span>Rien à faire pour la plateforme.</span></p></div>`);
    // Ordre de la page (Francois, 16 décembre 2026) : À jour, Décisions, Suivis, Plateforme, Infra
    return (aJour.length ? section("À jour", "", `<div class="taches">${aJour.map(([, m]) => `<p class="calme">${ok}<span>${m}</span></p>`).join("")}</div>`) : "") +
      section("Décision", "Ce qui touche une app. Le bouton pour décider est au bout de chaque ligne.", // titre court, sans chiffre : le chiffre reste dans le menu (Francois, 19 décembre 2026)
        tout.length ? `<div class="taches">${tout.map(ligne).join("")}</div>` : `<div class="taches"><p class="calme">${ok}<span><b>Tout est fait.</b> Rien n’attend de geste${pour} aujourd’hui.</span></p></div>`) +
      suivis + secPlateforme + (etat.app ? "" : sectionInfraAFaire());
  }
  // « À faire » (ancien « Aujourd’hui », renommé par Francois le 12 décembre 2026) : 1. Décisions à prendre; 2. Suivis du CRM
  // (à faire aujourd’hui, à venir, à planifier; chaque suivi reste aussi sur sa fiche); 3. Essais à documenter. Les chiffres sont dans Applications et Finance.
  function vueAujourdhui(d) { return vueDecider(d); }
  function vueDecider(d) {
    if (!etat.crm && !etat.crmEnCours) { etat.crmEnCours = true; setTimeout(() => crmCharger().finally(() => { etat.crmEnCours = false; rendre(); }), 0); }
    const suivis = etat.crm ? vueCrmSuivis(personnesCrm(d)) : section("Suivi", "", `<p class="charge">Lecture du CRM…</p>`);
    return fileTaches(d, null, suivis) +
      section("Essai à documenter", "", `<p class="vide">Pas encore branché. Ici paraîtront les essais d’une idée à documenter (ce qu’on a observé, et la décision qui suit), quand le dossier d’une idée existera dans la console.</p>`);
  }
  // ---------- « Travail à faire » (Francois, 14 décembre 2026) : tout le travail qui reste, avec une estimation de temps.
  // Aucune date, aucun calendrier : seulement ce qui reste et combien de temps ça prendrait. Une tâche faite disparaît.
  // Sources, sans double saisie : les idées « Retenue » de la section « Fonctions à développer » de chaque feuille de route (colonne Effort)
  // et plateforme-a-faire.md (étiquettes [petit] … [gros], [session]). Les deux arrivent par « Actualiser ».
  // Grille : un jour = 6 h de travail. Les totaux additionnent les heures ci-dessous; une idée retenue qui attend une condition n’y entre pas.
  const TAILLES = [["petit à moyen", "Petit à moyen", "2 à 4 h", 3], ["moyen à gros", "Moyen à gros", "environ 2 jours", 12],
    ["petit", "Petit", "moins d’une heure", 1], ["moyen", "Moyen", "une demi-journée à une journée", 6], ["gros", "Gros", "plusieurs jours", 18]];
  const tailleDe = (t) => { const x = String(t || "").replace(/[*_`]/g, "").trim().toLowerCase(); return (TAILLES.find(([k]) => x.startsWith(k)) || [])[0] || null; };
  const HEURES = Object.fromEntries(TAILLES.map(([k, , , h]) => [k, h]));
  const dureeTravail = (h) => h < 6 ? `≈ ${h} h` : `≈ ${String(Math.round(h / 6 * 10) / 10).replace(".", ",")} jour${h / 6 >= 2 ? "s" : ""}`;
  // Les idées retenues d’une feuille de route : le tableau de la section « Fonctions à développer »
  function ideesRetenues(texte) {
    const m = /Fonctions à développer[^\n]*\n([\s\S]*?)(?=\n## |$)/.exec(String(texte || "")); if (!m) return [];
    let tete = null; const l = [];
    for (const ligne of m[1].split(/\r?\n/)) {
      if (!ligne.startsWith("|")) continue;
      const c = ligne.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
      if (!tete) { tete = c.map((x) => x.toLowerCase()); continue; }
      if (/^[\s|:-]+$/.test(ligne)) continue;
      const v = Object.fromEntries(tete.map((k, i) => [k, c[i] || ""])), st = v.statut || "";
      if (!/^retenue?\b/i.test(st)) continue;
      const cond = st.replace(/\s*\(\d+ déc[^)]*\)/g, "").replace(/^retenue?\s*[,:]?\s*/i, "").trim();
      l.push({ quoi: (v["idée"] || "").replace(/[*`]/g, ""), taille: tailleDe(v.effort), cond, attente: /repouss|plus tard|ensuite|après/i.test(cond), qui: "Session de l’app" });
    }
    return l;
  }
  // Les trouvailles envoyées « → En cours » (17 décembre 2026) : une tâche sous leur app, ou Plateforme; « Fait » les passe à « Réalisée »
  function tachesTrouv(k, apps) {
    if (etat.trouv === undefined) { chargerTrouvailles(); return []; }
    return etat.trouv.filter((x) => x.destination === "encours" && trouvActive(x) && (apps.includes(x.app) ? x.app : "plateforme") === k)
      .map((x) => ({ quoi: x.titre || "Trouvaille", qui: "Francois", taille: null, ou: "Communication › Trouvaille", trouv: x.id, lien: ((x.liens || [])[0] || {}).url || "" }));
  }
  // Développement (Francois, 18 décembre 2026) : la liste que Claude publie chaque matin à 7 h, la plus récente en haut; les autres repliées
  async function chargerDeveloppement() {
    if (etat.devCharge) return; etat.devCharge = true;
    try { etat.dev = (await appel({ action: "developpement" })).developpement || []; etat.devErreur = ""; }
    catch (err) { etat.dev = []; etat.devErreur = err.message; }
    if (etat.vue === "developpement") rendre();
  }
  // Texte simple : les lignes et les listes gardent leur forme; **gras** et ### titres sont rendus
  const texteDev = (t) => esc(t).replace(/^#{1,4} (.+)$/gm, "<b>$1</b>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>");
  const ficheDev = (x) => `<article class="fiche"><div class="tete"><b>${esc(moment(x.cree))}</b><span>${esc(x.par)}</span></div><div class="texte-dev">${texteDev(x.texte)}</div></article>`;
  // Les tableaux blancs, déplacés d’Applications et d’Engins (Francois, 18 décembre 2026); s’ouvrent dans Claude
  const TABLEAUX = [["https://claude.ai/artifact/3W55ZMB7N4eyyyGAzH61rG", "Apps", "Toutes les apps : statut, prochaines dates et prochaine étape."],
    ["https://claude.ai/artifact/Jn87fvXRSZGEGk8UXTBb8F", "Plan de lancement", "Les étapes jusqu’au lancement, avec le trait Aujourd’hui."],
    ["https://claude.ai/artifact/T9613MDwXGchsP8wDNhnzG", "Engins", "Chaque engin en carte, selon son état."]];
  const sectionTableaux = () => section("Tableau blanc", "Mis à jour chaque matin. Chacun s’ouvre dans Claude.",
    `<div class="tuiles">${TABLEAUX.map(([url, mot, det]) => `<a class="tuile tuile-lien" href="${url}" target="_blank" rel="noopener noreferrer"><span class="tuile-mot">${esc(mot)}</span><small>${esc(det)}</small></a>`).join("")}</div>`);
  // ---------- Échanges (Francois, 18 décembre 2026) : « une seule console, plusieurs intelligences, un seul décideur ».
  // ChatGPT (MCP) et Claude proposent, analysent et se répondent; Francois lit, commente et décide (action « collab »).
  let COLLAB = null;
  const AUTEURS = { chatgpt: "ChatGPT", claude: "Claude", francois: "Francois" };
  const SORTES_PROP = { idee: "Idée", recommandation: "Recommandation", cahier: "Cahier des charges", animation: "Scénario d’animation", mandat: "Mandat" };
  const SORTES_CONTRIB = { commentaire: "Commentaire", analyse: "Analyse", objection: "Objection", recommandation: "Recommandation", avancement: "Avancement", decision: "Décision" };
  const ETATS_PROP = [["a_approuver", "À approuver"], ["ouverte", "En discussion"], ["approuvee", "Approuvée"], ["realisee", "Réalisée"], ["refusee", "Refusée"], ["retiree", "Retirée"]];
  async function chargerCollab() {
    COLLAB = { en: true };
    try { COLLAB = await appel({ action: "collab" }); } catch (e) { COLLAB = { erreur: e.message }; }
    if (["echanges", "aujourdhui"].includes(etat.vue) || pageApp(etat.vue)) rendre();
  }
  const collabPret = () => { if (etat.role !== "proprio") return null; if (!COLLAB) setTimeout(chargerCollab, 0); return COLLAB && !COLLAB.en && !COLLAB.erreur ? COLLAB : null; };
  const contribsDe = (C, cle, id) => C.contributions.filter((x) => x[cle] === id);
  const ficheContrib = (x) => `<div class="contrib contrib-${esc(x.auteur)}"><p class="note"><b>${esc(AUTEURS[x.auteur] || x.auteur)}</b> · ${esc(SORTES_CONTRIB[x.sorte] || x.sorte)} · ${esc(moment(x.cree))}</p><div class="texte-dev">${esc(x.texte)}</div></div>`;
  function vueEchanges() {
    if (etat.role !== "proprio") return section("Échanges", "", `<p class="vide">Réservé au propriétaire de la console.</p>`);
    const C = collabPret();
    if (!C) return COLLAB && COLLAB.erreur ? section("Échanges", "", `<p class="vide alerte">${esc(COLLAB.erreur)}</p>`) : `<p class="charge">Lecture des échanges…</p>`;
    const p = C.propositions.find((x) => x.id === etat.dossier);
    if (p) {
      const l = contribsDe(C, "proposition", p.id), decide = ["ouverte", "a_approuver"].includes(p.statut);
      const gestes = decide ? `<button class="btn" type="button" data-collab-decider="${esc(p.id)}" data-geste="approuver">Approuver</button><button class="btn pale" type="button" data-collab-decider="${esc(p.id)}" data-geste="refuser">Refuser</button>`
        : p.statut === "approuvee" ? `<button class="btn pale" type="button" data-collab-decider="${esc(p.id)}" data-geste="realisee">Marquer réalisée</button>` : "";
      return `<p><button class="lien" data-collab-retour>← Tous les dossiers</button></p>` +
        section(p.titre, `${SORTES_PROP[p.sorte] || p.sorte}${p.app ? " · " + (nomApp[p.app] || p.app) : ""} · proposé par ${AUTEURS[p.auteur] || p.auteur} le ${jour(p.cree)} · ${(ETATS_PROP.find(([k]) => k === p.statut) || [])[1] || p.statut}`,
          `<div class="texte-dev">${esc(p.texte)}</div>` + (p.decision_note ? `<p class="note">Note de décision : ${esc(p.decision_note)}</p>` : "")) +
        section("Historique", l.length ? `${pl(l.length, "contribution", "contributions")}, de la plus ancienne à la plus récente.` : "", l.length ? l.map(ficheContrib).join("") : `<p class="vide">Aucune contribution pour l’instant. Claude et ChatGPT peuvent analyser et répondre.</p>`) +
        section("Votre contribution", "Ajoutée à l’historique; elle ne se modifie pas ensuite. Seul vous pouvez approuver ou refuser.",
          `<form id="f-collab" data-id="${esc(p.id)}"><textarea id="in-collab" rows="4" maxlength="20000" placeholder="Votre commentaire, ou une question à ChatGPT ou à Claude…"></textarea><div class="gestes"><button class="btn pale" type="submit">Ajouter</button>${gestes}</div></form>`);
    }
    const blocs = ETATS_PROP.map(([k, mot]) => {
      const l = C.propositions.filter((x) => x.statut === k); if (!l.length) return "";
      return section(mot, "", table([{ t: "Dossier" }, { t: "Par" }, { t: "Contributions" }, { t: "Dernier échange" }], l.map((x) => [
        `<button class="lien nom" data-collab-ouvrir="${esc(x.id)}">${esc(x.titre)}</button><small>${esc([SORTES_PROP[x.sorte] || x.sorte, x.app ? nomApp[x.app] || x.app : ""].filter(Boolean).join(" · "))}</small>`,
        esc(AUTEURS[x.auteur] || x.auteur), String(contribsDe(C, "proposition", x.id).length), esc(moment(x.maj))]), ""));
    }).join("");
    const surTrouv = C.trouvailles.map((t) => { const l = contribsDe(C, "trouvaille", t.id); return section(`Trouvaille : ${t.titre || "sans titre"}`, pl(l.length, "contribution", "contributions"), l.map(ficheContrib).join("")); }).join("");
    return (blocs || section("Dossiers", "", `<p class="vide">Aucun dossier pour l’instant. ChatGPT et Claude y déposeront leurs idées, recommandations, cahiers des charges, scénarios d’animation et mandats.</p>`)) + surTrouv;
  }
  $("#page").addEventListener("click", async (e) => {
    const o = e.target.closest("[data-collab-ouvrir]"), r = e.target.closest("[data-collab-retour]"), d = e.target.closest("[data-collab-decider]");
    if (o) { etat.vue = "echanges"; etat.dossier = o.dataset.collabOuvrir; etat.ajouterHistorique = true; rendre(); window.scrollTo({ top: 0 }); }
    else if (r) { etat.dossier = null; rendre(); }
    else if (d) {
      const g = d.dataset.geste, p = (COLLAB.propositions || []).find((x) => x.id === d.dataset.collabDecider); if (!p) return;
      const ok = await confirmer({ titre: g === "approuver" ? `Approuver « ${p.titre} »?` : g === "refuser" ? `Refuser « ${p.titre} »?` : `Marquer « ${p.titre} » réalisée?`,
        texte: g === "approuver" ? "La proposition devient approuvée. Toute dépense ou mise en production demandera encore votre accord." : "La décision est ajoutée à l’historique du dossier.",
        bouton: g === "approuver" ? "Approuver" : g === "refuser" ? "Refuser" : "Réalisée", raison: true, raisonMot: "Note (facultatif)", raisonExemple: "ex. oui, mais seulement pour Le Fanion" });
      if (!ok) return;
      try { await appel({ action: "collab.decider", proposition: p.id, geste: g, texte: ok.raison }); toast("Décision enregistrée."); } catch (err) { toast(err.message, true); }
      chargerCollab();
    }
  });
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-collab") return; e.preventDefault();
    const t = $("#in-collab").value.trim(); if (!t) return;
    try { await appel({ action: "collab.contribuer", proposition: e.target.dataset.id, texte: t }); toast("Contribution ajoutée."); } catch (err) { toast(err.message, true); return; }
    chargerCollab();
  });
  function vueDeveloppement() {
    if (etat.dev === undefined) { chargerDeveloppement(); return `<p class="charge">Lecture…</p>`; }
    const [dernier, ...avant] = etat.dev;
    return (etat.devErreur ? `<div class="bandeau">Développement n'a pas pu être lu : ${esc(etat.devErreur)}.</div>` : "") +
      sectionTableaux() +
      section("Aujourd’hui", "", dernier ? ficheDev(dernier) : `<p class="vide">La liste de demain matin arrivera ici vers 7 h.</p>`) +
      (avant.length ? section("Avant", "", `<details><summary>${pl(avant.length, "réponse précédente", "réponses précédentes")}</summary>${avant.map(ficheDev).join("")}</details>`) : "");
  }
  function vueTravail(d) {
    const apps = APPS.map(([k]) => k).filter(pageApp);
    const manque = ["plateforme", "infra", ...apps].filter((k) => !BRIEFS[k]);
    if (manque.length && !etat.travailEn) { etat.travailEn = true; setTimeout(() => Promise.all(manque.map(chargerBrief)).finally(() => { etat.travailEn = false; rendre(); }), 0); }
    if (["plateforme", "infra", ...apps].some((k) => !BRIEFS[k] || BRIEFS[k].en)) return section("Travail à faire", "", `<p class="charge">Lecture des feuilles de route…</p>`);
    const statut = statutsApps(d), F = [["tous", "Tout"], ["beta", "Bêta"], ["dev", "Dev"], ["enligne", "En ligne"], ["veille", "En veille"]];
    const filtre = F.some(([k]) => k === etat.filtreTravail) ? etat.filtreTravail : "tous";
    const erreurs = apps.filter((k) => BRIEFS[k].erreur);
    const groupes = [...["plateforme", "infra"].map((k) => [k, lignesPlateforme(k).map((l) => ({ quoi: l.texte, taille: l.taille, qui: l.qui, ou: l.ou, fait: k }))]),
      ...apps.filter((k) => filtre === "tous" || statut[k] === filtre).map((k) => [k, ideesRetenues((((BRIEFS[k] || {}).fiche || {}).feuille || {}).texte)])]
      .map(([k, l]) => [k, [...l, ...tachesTrouv(k, apps)]])
      .filter(([, l]) => l.length);
    const pretes = (l) => l.filter((x) => !x.attente), heures = (l) => pretes(l).reduce((s, x) => s + (HEURES[x.taille] || 0), 0);
    const tout = groupes.flatMap(([, l]) => l), aEstimer = pretes(tout).filter((x) => !x.taille).length;
    const tampon = (x) => x.taille ? ((t) => `<span class="tampon neutre">${esc(t[1])}</span><small>${esc(t[2])}</small>`)(TAILLES.find(([k]) => k === x.taille)) : `<span class="tampon attente">À estimer</span>`;
    const rang = (x) => [`<span class="nom">${x.lien ? `<a href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">${esc(x.quoi)}</a>` : esc(x.quoi)}</span>${x.attente && x.cond ? `<small>Attend : ${esc(x.cond)}</small>` : x.ou ? `<small>Où : ${esc(x.ou)}</small>` : ""}`,
      esc(x.qui), tampon(x), celluleProd(x), x.trouv ? `<button class="btn pale" type="button" data-trouv="${esc(x.trouv)}" data-statut="utilisee">Fait</button>`
        : x.fait && x.qui !== "Une session" ? `<button class="btn pale" type="button" data-plateforme-fait="${esc(x.quoi)}" data-liste="${esc(x.fait)}">Fait</button>` : ""];
    // Tâches numérotées 1, 2, 3… dans chaque section, dans l’ordre affiché (Francois, 17 décembre 2026)
    const no = (i) => `<span class="no-tache">${i + 1}</span>`, COL_NO = { t: "N°", html: `<span class="no-tache-tete">N°</span>` };
    // « Attendent une condition » : une section à part, sous les autres; ces tâches quittent les blocs des apps (Francois, 16 décembre 2026)
    const nomGroupe = (k) => k === "plateforme" ? "Plateforme" : k === "infra" ? "Infra" : nomApp[k] || k;
    const enAttente = groupes.flatMap(([k, l]) => l.filter((x) => x.attente).map((x) => [k, x]));
    const sectionAttente = enAttente.length ? `<div id="attente-condition">${section(`En attente d’une condition <small class="gris resume-bloc">${esc(pl(enAttente.length, "tâche", "tâches"))} · pas dans le total</small>`,
      "Des tâches retenues qui ne peuvent pas commencer avant qu’une condition soit remplie. Elles reviennent dans le bloc de leur app quand la feuille de route les dit prêtes.",
      table([COL_NO, { t: "App" }, { t: "Tâche" }, { t: "Condition" }, { t: "Estimation" }],
        enAttente.map(([k, x], i) => [no(i), `<span class="nom">${esc(nomGroupe(k))}</span>`, esc(x.quoi), esc(x.cond || "—"), tampon(x)]), ""))}</div>` : "";
    const bloc = ([k, l]) => { const p = pretes(l), h = heures(l), sans = p.filter((x) => !x.taille).length;
      const resume = [pl(p.length, "tâche", "tâches"), h ? dureeTravail(h) : "", sans ? `${sans} à estimer` : ""].filter(Boolean).join(" · ");
      const titre = `${k === "plateforme" ? "Plateforme" : k === "infra" ? "Infra" : esc(nomApp[k] || k)} <small class="gris resume-bloc">${esc(resume)}</small>${k === "plateforme" || k === "infra" ? "" : " " + tamponStatut(statut[k] || "sans")}`;
      const prod = k === "plateforme" || k === "infra"; // « Produire » : seulement les listes où « Qui agit » peut valoir « Une session »
      return section(titre, "", table([COL_NO, { t: "Tâche" }, { t: "Qui agit" }, { t: "Estimation" }, ...(prod ? [{ t: "Production" }] : []), { t: "" }],
        p.map((x, i) => { const c = rang(x); if (!prod) c.splice(3, 1); return [no(i), ...c]; }), "")); };
    const totalH = groupes.reduce((s, [, l]) => s + heures(l), 0);
    return `<section class="section">${tuilesListe([["Tâches prêtes", pretes(tout).length, "", ""], ["Travail estimé", totalH ? dureeTravail(totalH) : "—", "", ""],
        ["À estimer", aEstimer, "", ""], ["En attente d’une condition", enAttente.length, `pas dans le total${enAttente.length ? ` · <button class="lien" type="button" data-voir-attente="1">Voir</button>` : ""}`, ""]])}
      <p class="sous">Tout le travail qui reste, avec le temps qu’il prendrait. Aucune date ni calendrier : une tâche faite disparaît. Grille : petit, moins d’une heure (1 h); petit à moyen, 2 à 4 h (3 h); moyen, une demi-journée à une journée (6 h); gros, plusieurs jours (3 jours). Un jour = 6 h.</p>
      <div class="filtres" role="group" aria-label="Filtrer par statut d’app">${F.map(([k, m]) => `<button class="filtre" type="button" data-filtre-travail="${k}" aria-pressed="${filtre === k}">${m}</button>`).join("")}</div></section>` +
      (erreurs.length ? `<div class="bandeau">Feuilles de route illisibles : ${esc(erreurs.map((k) => nomApp[k] || k).join(", "))}. Rechargez la page pour réessayer.</div>` : "") +
      (groupes.some(([, l]) => pretes(l).length) ? groupes.filter(([, l]) => pretes(l).length).map(bloc).join("") : section("Travail à faire", "", `<p class="vide">Rien à faire${filtre === "tous" ? "" : " pour ce statut"}. Les tâches arrivent avec « Actualiser » (À décider).</p>`)) + sectionAttente;
  }
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-afaire], [data-filtre-travail], [data-voir-attente]"); if (!b) return;
    if (b.dataset.voirAttente) { const x = document.getElementById("attente-condition"); if (x) x.scrollIntoView({ block: "start" }); return; }
    if (b.dataset.afaire) etat.afaire = b.dataset.afaire; else etat.filtreTravail = b.dataset.filtreTravail; rendre(); });
  // Le Fanion : l'événement utile est « première invitation envoyée » (journal des envois, 30 derniers jours, sans les essais)
  function activationFanion() {
    if (!etat.crm) return { cellule: `<span class="gris">Lecture…</span>`, taux: `<span class="gris">—</span>` };
    const l = envoisCrm().filter((e) => e.app === "fanion" && !e.simule && e.sorte === "invitation" && Date.now() - t(e.cree) < 30 * JOUR);
    const orgas = new Set(l.map((e) => e.expediteur).filter(Boolean)), b = bilanEnvois(l);
    return { cellule: `<b>${orgas.size}</b><small>${orgas.size > 1 ? "organisateurs ont" : "organisateur a"} envoyé une invitation · ${pl(b.total, "texto", "textos")} en 30 jours</small>`,
      taux: b.taux === null ? `<span class="gris">—</span>` : `<b>${b.taux} %</b><small>des invitations sont parties</small>` };
  }
  // Le Fanion : les clubs (organisations du CRM) et leurs invitations
  function sectionClubsFanion() {
    const clubs = orgsCrm().filter((o) => o.app === "fanion" || o.genre === "club");
    return section("Le Fanion · Club pilote", "Les clubs suivis dans le CRM, leur étape (À contacter, Échange commencé, Démo, Proposition, Gagné ou Perdu) et les invitations envoyées par leur groupe.",
      !etat.crm ? `<p class="charge">Lecture…</p>` : table([{ t: "Club" }, { t: "Étape" }, { t: "Invitation" }, { t: "" }],
        clubs.sort((a, b) => ETAPES_CRM.findIndex(([k]) => k === b.etape) - ETAPES_CRM.findIndex(([k]) => k === a.etape)).map((o) => [`${orgBtn(o)}<small>${esc(o.ville || "")}</small>`, o.etape ? tamponEtape(o.etape) : "",
          texteInvitations(bilanEnvois(envoisOrg(o))), `<button class="lien" data-crm-orgfiche="${esc(o.id)}">Ouvrir</button>`]),
        `Aucun club suivi pour l’instant. Ajoutez-en un dans CRM, Entreprises.`));
  }
  // Applications : adoption par app (chiffres réels lus), accès à la liste du CRM, puis la bêta (statut des apps et testeurs)
  // L’album n’est pas encore dans les listes d’apps (chiffres, filtres), mais il a une page pour son brief
  const pageApp = (k) => k === "album" || APPS.some(([a]) => a === k);
  // Statut d’une app (décision de Francois, 12 décembre 2026) : une seule vérité, apps.statut du compte commun.
  // Vide = En ligne. Le verrou de publication suit le statut (ce que dit la 3e colonne).
  // « Dev » ajouté et « Ne pas bâtir » retiré (Francois, 13 décembre 2026)
  const STATUTS_APP = [["dev", "Dev", "En développement, pas encore de bêta ouvert aux testeurs. Rien ne part vers la vraie app, même sur « publie »."],
    ["beta", "Bêta", "Rien ne part vers la vraie app, même sur « publie »."],
    ["", "En ligne", "Les nouveautés passent une à une, sur « publie »."],
    ["veille", "En veille", "Seulement une correction (texte faux, sécurité, coût), sur « publie »."]];
  const MOT_STATUT = { dev: ["Dev", " attente"], beta: ["Bêta", " attente"], enligne: ["En ligne", ""], veille: ["En veille", " neutre"], sans: ["Sans statut", " neutre"] };
  const tamponStatut = (s) => `<span class="tampon${MOT_STATUT[s][1]}">${MOT_STATUT[s][0]}</span>`;
  function statutsApps(d) {
    const parCle = Object.fromEntries(((d.compte || {}).apps || []).filter((a) => a.slug !== "holdingai").map((a) => [cleApp(a.slug), a]));
    return Object.fromEntries(APPS.map(([k]) => { const a = parCle[k];
      return [k, !a ? "sans" : MOT_STATUT[a.statut] ? a.statut : a.statut == null && a.active !== false ? "enligne" : "sans"]; }));
  }
  function pastillesStatut(d, k) {
    const fiche = (((d.compte || {}).apps) || []).find((a) => cleApp(a.slug) === k), st = statutsApps(d)[k];
    if (!fiche || etat.role === "lecture") return `<div class="statut-pastilles"><span class="statut-mot">Statut</span>${st ? tamponStatut(st) : `<span class="tampon neutre">Sans statut</span>`}</div>`;
    const ordre = [["dev", "Dev"], ["beta", "Bêta"], ["", "En ligne"], ["veille", "En veille"]], courant = fiche.statut || "";
    return `<div class="statut-pastilles" role="group" aria-label="Statut de ${esc(nomApp[k] || k)}"><span class="statut-mot">Statut</span>${ordre.map(([v, m]) =>
      `<button class="filtre" type="button" data-statut-choix="${esc(fiche.slug)}" data-v="${v}" aria-pressed="${courant === v}" title="${esc((STATUTS_APP.find(([x]) => x === v) || ["", "", ""])[2])}">${m}</button>`).join("")}</div>`;
  }
  const choixStatut = (a) => `<label class="choix-app">Statut <select data-statut-app="${esc(a.slug)}">${STATUTS_APP.map(([v, m]) => `<option value="${v}" ${(a.statut || "") === v ? "selected" : ""}>${m}</option>`).join("")}</select></label>`;
  function vueActivation(d) {
    const c = d.compte || {}, cp = c.comptes || [];
    // Une carte par app, avec son symbole officiel; filtres Toutes, Avec inscriptions, En bêta (maquette, 7 décembre 2026)
    // « Bêta » seulement pour une app qui a une vraie version bêta (BETAS); les autres sont « En cours », sauf celles marquées disponibles (Francois, 10 décembre 2026)
    const statut = statutsApps(d);
    const toutes = APPS.map(([k]) => [k, chiffresApp(d, k)]);
    const F = [["toutes", "Tout", () => true], ["inscrits", "Avec inscription", ([, x]) => x.inscrits > 0], ["dev", "Dev", ([k]) => statut[k] === "dev"], ["beta", "Bêta", ([k]) => statut[k] === "beta"], ["enligne", "En ligne", ([k]) => statut[k] === "enligne"], ["veille", "En veille", ([k]) => statut[k] === "veille"], ["sans", "Sans statut", ([k]) => statut[k] === "sans"]].filter(([k], n) => n < 2 || APPS.some(([a]) => statut[a] === k));
    const f = F.find(([k]) => k === etat.filtreApps) || F[0];
    // « Chercher une app » (Francois, 16 décembre 2026) : filtre les cartes sans redessiner la page
    const trouveApp = (k) => !etat.chercheApps || sansAccent(nomApp[k] || k).includes(sansAccent(etat.chercheApps));
    const carte = ([k, x]) => {
      const fa = k === "fanion" ? activationFanion() : null;
      const vals = x.horsConsole || x.erreur ? `<p class="gris">${esc(x.horsConsole || `Données illisibles : ${x.erreur}`)}</p>`
        : `<div class="vals"><div><b>${x.inscrits}</b><span>${esc(x.mot)}</span></div><div><b>${x.nouveaux}</b><span>en 30 jours</span></div></div>`;
      return `<article class="app-carte" data-nom-app="${esc(sansAccent(nomApp[k] || k))}"${trouveApp(k) ? "" : " hidden"}>
        <button class="haut" data-aller="${k}">${symboleApp(k)}<b>${esc(nomApp[k] || k)}</b>${tamponStatut(statut[k])}</button>
        ${vals}
        <div class="bas">${fa ? `Activation : ${fa.cellule}` : "Activation : événement utile à définir"}</div>
        <button class="lien" data-aller="${k}/brief">Voir</button>
      </article>`;
    };
    const vus = toutes.filter(f[2]);
    return `<section class="section">${tuiles(d)}</section>` +
      (d.betasErreur ? `<p class="vide alerte">Les adresses bêta n’ont pas pu être vérifiées. Rechargez la page pour réessayer.</p>` : "") +
      section("Liste", "", // phrase d’explication retirée (Francois, 16 décembre 2026)
        `<div class="filtres" role="group" aria-label="Filtre">${F.map(([k, m, g]) => `<button class="filtre" data-filtre-apps="${k}" aria-pressed="${f[0] === k}">${m} <span class="n">${toutes.filter(g).length}</span></button>`).join("")}</div>` +
        `<div class="filtres terr-outils"><input type="search" id="cherche-apps" data-cherche-apps placeholder="Chercher une app" value="${esc(etat.chercheApps || "")}" aria-label="Chercher une app"></div>` +
        (vus.length ? `<div class="grille-apps">${vus.map(carte).join("")}</div>` : `<p class="vide">Aucune app dans ce filtre.</p>`)) +
      (etat.role === "proprio" ? vueBetaDirect(d) : "") + // Bêta en direct déplacé sous la liste des apps (Francois, 15 décembre 2026) // « En préparation » et « Clubs pilotes » retirés (Francois, 12 décembre 2026)
      bandeauErreur(c, "Compte L’Établi"); // « Comptes L’Établi » retiré; « Statut des apps » : sur l’Aperçu de chaque app (Francois, 12 décembre 2026)
  }
  // Contenu → Animation → Le Fanion : Banque d’idées, Création, Approbation, Publication (demande de Francois, 7 décembre 2026).
  // Banque d’idées et Création : table idees_animation du compte commun (choix de Francois, 7 décembre 2026), lue et changée
  // par le pont console-pont. « Transférer vers Création » fait passer l’idée à l’étape Création, jusqu’à sa livraison.
  // La Banque d’idées montre aussi les trouvailles déplacées vers « animation » : leur « Transférer vers Création » crée l’idée
  // directement à l’étape Création et marque la trouvaille utilisée.
  // Symbole officiel de chaque app (copié de maquettes-letabli/symboles); sans symbole : la première lettre sur sa couleur
  const SYMBOLES = ["commis", "coupdemain", "debours", "donne", "echange", "escale", "etabli", "fanion", "gousset", "nostalgie", "plumeau", "pourquoi", "remise", "seuil", "tiroir", "vestibule", "voute"];
  const symboleApp = (k) => SYMBOLES.includes(k) ? `<img class="sym" src="symboles/${k}-symbole.svg" alt="" width="36" height="36">`
    : `<span class="sym lettre app-${esc(String(k).replace(/[^a-z0-9-]/gi, ""))}">${esc(String(nomApp[k] || k).replace(/^(L[’']|Le |La )/, "")[0] || "?")}</span>`;
  const SYMBOLE_FANION = `<svg class="symbole-app" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="54" rx="22" ry="6" fill="#2D562B"/><ellipse cx="32" cy="53.5" rx="4" ry="1.6" fill="#FAF3E6"/><rect x="29.5" y="10" width="3" height="44" rx="1.5" fill="#2D562B"/><circle cx="31" cy="9" r="2.6" fill="#2D562B"/><path d="M32.5 11c6 0 10 3 18 3-4 3-6 5-6 7-5-1-8-2-12-2z" fill="#2D562B"/></svg>`;
  const SECTIONS_ANIM = ["Règles", "Académie", "Étiquette", "Laboratoire", "Histoire", "Jeux"]; // Histoire et Jeux (Francois, 16 décembre 2026)
  // Parcours d’une animation, app par app (Francois, 9 décembre 2026) :
  // Idées reçues (trouvailles, idées des membres, ajout à la main) → Banque d’idées → Création (l’IA écrit le texte dès l’arrivée)
  // → À produire (fabriquée par une session Claude dans le code de l’app, ajoutée cachée) → Produite → Publiée (ou Écartée).
  // Rien ne paraît dans l’app sans « Publier dans l’app ».
  const SOURCES_ANIM = { trouvaille: "Trouvaille", membre: "Idée d’un membre", equipe: "Ajoutée par l’équipe" };
  const ETAPES_ANIM = { recue: "reçue", idee: "dans la banque depuis le", creation: "en création depuis le", a_produire: "à produire depuis le", produite: "produite le", en_attente: "en attente depuis le", publiee: "publiée le", ecartee: "écartée le" };
  const btnIa = (x, etape, mot, pale) => `<button class="btn${pale ? " pale" : ""}" data-idanim="${esc(x.id)}" data-etape="${etape}">${mot}</button>`;
  // Le champ de changements n’apparaît qu’après un clic sur « Demander des changements », avec Envoyer et Annuler (Francois, 12 décembre 2026)
  // Puis (même jour) : une fenêtre s’ouvre avec le champ, plutôt qu’un champ sur la fiche
  const demandeIa = (x, attr, mot, autres) => ({ champ: "", gestes: `<button class="btn pale" type="button" ${attr}="${esc(x.id)}">${mot}</button>` + autres });
  const fenetreChangements = (x) => saisir({ titre: `Changements : « ${x.titre} »`, info: "L’animation retourne à « Création » avec vos changements.", etiquette: "Changements voulus",
    exemple: "ex. Plus lent au début, le texte est trop petit", bouton: "Envoyer" }).then((r) => (r && r.texte) || null);
  // L’aperçu passe par le bêta : la vraie app est fermée pendant le bêta (12 décembre 2026)
  // Le bêta demande la connexion d’un testeur : dans un cadre de la console, il montre l’écran de connexion. L’aperçu s’ouvre donc dans un onglet (bouton « Aperçu »),
  // là où la connexion de testeur est gardée. Remettre à true quand le bêta acceptera ?apercu= sans connexion.
  const APERCU_INTEGRE = false;
  const urlApercu = (u) => String(u || "").replace(/^https:\/\/app\./, "https://beta.");
  const btnApercu = (an) => an && an.apercu_url ? `<a class="btn pale" href="${esc(urlApercu(an.apercu_url))}" target="_blank" rel="noopener">Revoir</a>` : "";
  const noteIa = (x, etiquette, exemple) => `<label class="anim-note">${etiquette}<textarea id="ia-note-${esc(x.id)}" rows="2" maxlength="2000" placeholder="${esc(exemple)}"></textarea></label>`;
  // Nouvelle version d’une animation publiée (Francois, 11 décembre 2026) : l’idée publiée ne bouge pas; la demande est une autre idée, reconnue
  // par son « source_detail ». L’animation fabriquée porte la clé « <cle>-v2 » (ou v3…) et remplace l’ancienne une fois publiée.
  const NOUV_VERSION = "Nouvelle version de ";
  const cleNouvelleVersion = (x) => String(x.source_detail || "").startsWith(NOUV_VERSION) ? x.source_detail.slice(NOUV_VERSION.length) : "";
  const demandeOuverte = (c, cle) => ((c || {}).idees_animation || []).find((y) => cleNouvelleVersion(y) === cle && !["publiee", "ecartee"].includes(y.etape));
  // Les jeux et les tournois : l’app du Fanion les montre encore sans regarder le statut, donc la console ne peut pas les retirer
  const CLES_FIXES = /^(jeu|comp)-/;
  const nonRetirable = (x) => x.etape === "publiee" && CLES_FIXES.test((animDe(x) || {}).cle || "");
  function ficheIdeeAnim(x, c, deplacer) {
    const an = ((c || {}).animations || []).find((a) => a.id === x.animation_id);
    const ecrit = (etat.iaTexte || {})[x.id];
    const texte = x.scenario ? `<div class="scenario">${esc(x.scenario).replace(/\n/g, "<br>")}</div>`
      : x.etape === "creation" ? `<p class="note">${ecrit ? "Écriture du texte…" : "Le texte n’est pas encore écrit."}</p>` : "";
    const version = cleNouvelleVersion(x), bonneCle = (a) => !version || (String(a.cle || "").startsWith(`${version}-v`) && /^\d+$/.test(a.cle.slice(version.length + 2)));
    const libres = ((c || {}).animations || []).filter((a) => a.app === x.app && bonneCle(a) && !((c || {}).idees_animation || []).some((i) => i.animation_id === a.id));
    let gestes = "", champ = "";
    if (x.etape === "recue") gestes = btnIa(x, "idee", "Banque") + btnIa(x, "creation", "Créer") + btnIa(x, "ecartee", "Écarter", true);
    else if (x.etape === "idee") gestes = btnIa(x, "creation", "Créer") + btnIa(x, "ecartee", "Écarter", true);
    else if (x.etape === "creation" && x.scenario && !ecrit) ({ champ, gestes } = demandeIa(x, "data-ia-changer", "Changement", btnIa(x, "a_produire", "Produire") + btnIa(x, "idee", "Remettre", true) + btnIa(x, "ecartee", "Écarter", true)));
    else if (x.etape === "creation") gestes = (x.scenario ? `<button class="btn pale" disabled>Écriture…</button>`
      : `<button class="btn" data-ia-texte="${esc(x.id)}" ${ecrit ? "disabled" : ""}>${ecrit ? "Écriture…" : "Écrire"}</button>`) + btnIa(x, "idee", "Remettre", true) + btnIa(x, "ecartee", "Écarter", true); // Écarter aussi en création (Francois, 14 décembre 2026)
    else if (x.etape === "a_produire") { champ = libres.length ? `<label class="anim-note">Animation fabriquée<select id="ia-anim-${esc(x.id)}">${libres.map((a) => `<option value="${esc(a.id)}">${esc(a.titre)}</option>`).join("")}</select></label>`
        : `<p class="note">À fabriquer : une fois l’animation ajoutée cachée dans l’app, elle se choisit ici.</p>`;
      gestes = (libres.length ? `<button class="btn" data-ia-produite="${esc(x.id)}">Produite</button>` : "") + btnIa(x, "creation", "Revenir au texte", true); }
    // Sans animation rattachée, rien à regarder : pas de « Publier » (demande de Francois, 9 décembre 2026 : on accepte après avoir vu l’animation)
    else if ((x.etape === "produite" || x.etape === "en_attente") && !(an && an.apercu_url)) { champ = `<p class="note">Aucune animation n’est rattachée à cette idée : il n’y a rien à regarder, donc rien à publier. Renvoyez-la à produire; une fois l’animation fabriquée, choisissez-la et « Marquer produite ».</p>`;
      gestes = btnIa(x, "a_produire", "Renvoyer à produire") + btnIa(x, "ecartee", "Écarter", true); }
    else if (x.etape === "produite" || x.etape === "en_attente") ({ champ, gestes } = demandeIa(x, "data-ia-modifier", "Changement", btnIa(x, "publiee", "Publier") + btnIa(x, "creation", "Retourner", true) + btnIa(x, "ecartee", "Écarter", true)));
    // Animation produite : « Envoyer à Publié » et « Retour à la création » (Francois, 14 décembre 2026)
    // Fiche produite : Aperçu, Changement, Accepter, Écarter (Francois, 12 décembre 2026)
    if (x.etape === "produite" || x.etape === "en_attente") gestes = btnApercu(an) + gestes;
    else if (x.etape === "publiee") {
      const ouverte = an && an.cle ? demandeOuverte(c, an.cle) : null;
      if (ouverte) champ = `<p class="note"><b>Nouvelle version en préparation.</b> <button class="lien" type="button" data-ee="anim" data-geste="ouvrir" data-id="${esc(ouverte.id)}">Voir</button></p>`;
      else if (an && an.cle) ({ champ, gestes } = demandeIa(x, "data-ia-version", "Changement", ""));
      gestes = btnApercu(an) + gestes;
      if (!nonRetirable(x)) gestes += btnIa(x, "idee", "Renvoyer à la banque", true); } // publiée : Aperçu, Changement, Écarter (Francois, 12 décembre 2026)
    else gestes = btnIa(x, "idee", "Remettre", true);
    return `<article class="fiche" id="ia-${esc(x.id)}">
      <div class="tete"><span class="tampon neutre">${esc(SOURCES_ANIM[x.source] || SOURCES_ANIM.equipe)}</span>${x.section ? `<span class="tampon neutre">${esc(x.section)}</span>` : ""}<b>${esc(x.titre)}</b><span>${esc(ETAPES_ANIM[x.etape] || "")} ${esc(x.etape === "recue" ? moment(x.cree_le) : jour(x.etape_le))}</span></div>
      ${x.source_detail ? `<p class="note">${esc(x.source_detail)}</p>` : ""}
      ${x.description ? `<p>${esc(x.description)}</p>` : ""}
      ${verifRecue(x) ? `<p class="note"><b>Samuel :</b> ${verifRecue(x)}</p>` : ""}
      ${texte}
      ${x.note && x.etape !== "recue" && x.etape !== "idee" ? `<p class="note"><b>Dernière demande :</b> ${esc(x.note)}</p>` : ""}
      ${APERCU_INTEGRE && an && an.apercu_url && ["produite", "en_attente", "publiee"].includes(x.etape) ? `<div class="anim-apercu"><iframe src="${esc(urlApercu(an.apercu_url))}" title="Aperçu : ${esc(an.titre)}" loading="lazy" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe></div>` : ""}
      ${champ}
      <div class="gestes">${gestes}${deplacer || ""}</div></article>`;
  }
  // L’IA écrit (ou réécrit selon la note) le texte d’une animation, puis il est gardé dans L’Établi – Compte
  async function ecrireTexteAnim(x, note, quandMeme) {
    etat.iaTexte = etat.iaTexte || {}; if (etat.iaTexte[x.id]) return;
    etat.iaTexte[x.id] = true; rendre();
    try {
      const corps = { action: "animation", idee: { id: x.id, app: x.app, titre: x.titre, section: x.section, description: x.description, source_detail: x.source_detail }, ancien: note ? x.scenario : undefined, note: note || undefined, quand_meme: quandMeme || undefined,
        autres: x.app === "fanion" ? ((etat.d.compte || {}).idees_animation || []).filter((y) => y.app === "fanion" && y.id !== x.id).map((y) => ({ titre: y.titre, section: y.section, etape: y.etape, description: y.description, scenario: y.scenario })) : undefined };
      let r = await appelAvis(corps);
      // L’animateur pense que ça existe déjà : on demande avant d’écrire
      if (r.doublon) {
        if (!(await confirmer({ titre: `« ${x.titre} » ressemble à une autre animation`, texte: `Elle ressemble à « ${r.doublon.titre} ». ${r.doublon.raison || ""} Écrire le texte quand même ?`, bouton: "Écrire" }))) { toast("Texte non écrit. Vous pouvez écarter cette idée."); delete etat.iaTexte[x.id]; return rendre(); }
        r = await appelAvis({ ...corps, quand_meme: true });
      }
      if (note && x.app === "fanion") ANIM.charge = false;
      if (r.propose) setTimeout(() => toast("L’animateur propose un nouveau standard : voyez « Standards de l’animateur »."), 4500);
      const s = await pontApp("compte", { action: "idee_animation_scenario", id: x.id, scenario: r.scenario });
      Object.assign(x, s.idee);
      if (note) { const n = await pontApp("compte", { action: "idee_animation_etape", id: x.id, etape: "creation", note }); Object.assign(x, n.idee); }
      toast(note ? `Texte de « ${x.titre} » réécrit.` : `Texte de « ${x.titre} » écrit.`);
    } catch (err) { toast(`Le texte n’a pas pu être écrit : ${err.message}`, true); }
    delete etat.iaTexte[x.id]; rendre();
  }
  // ---------- L’animateur du Fanion (10 décembre 2026) : il garde chaque réaction et propose des standards, que Francois accepte ou non
  const ANIM = { charge: false, en: false, erreur: "", standards: [], reactions: [], edit: null };
  const noterReaction = (x, sorte, note) => { if ((x.app || "fanion") !== "fanion") return; ANIM.charge = false;
    appelAvis({ action: "animateur_reaction", idee_id: x.id, titre: x.titre, sorte, note: note || "", avant: x.scenario || "" }).catch((e) => console.warn("Réaction non gardée :", e.message)); };
  async function chargerAnimateur() {
    if (ANIM.en) return; ANIM.en = true;
    try { const d = await appelAvis({ action: "animateur_lire" }); Object.assign(ANIM, { standards: d.standards || [], reactions: d.reactions || [], erreur: d.erreur || "" }); }
    catch (e) { ANIM.erreur = e.message; }
    ANIM.en = false; ANIM.charge = true; if (surAnimations() || etat.vue === "standards") rendre();
  }
  function sectionAnimateur() {
    if (!ANIM.charge && !ANIM.en) setTimeout(chargerAnimateur, 0);
    const haut = ""; // page à part (Contenu › Standards) : plus de lien de retour
    if (ANIM.erreur) return haut + `<div class="bandeau">${esc(ANIM.erreur)} <button class="lien" type="button" data-animateur="relire">Réessayer</button></div>`;
    if (!ANIM.charge && !ANIM.standards.length) return haut + `<p class="charge">Lecture…</p>`;
    const ecrire = etat.role !== "lecture", de = (k) => ANIM.standards.filter((x) => x.statut === k);
    const g = (geste, id, mot, cls = "lien") => `<button class="${cls}" type="button" data-animateur="${geste}" data-id="${id}">${mot}</button>`;
    const fiche = (x) => `<article class="fiche">${ANIM.edit === x.id ? `<label class="anim-note">Standard<textarea id="an-texte" rows="3" maxlength="400">${esc(x.texte)}</textarea></label>` : `<p><b>${esc(x.texte)}</b></p>`}
      ${x.raison ? `<p class="note">Vient de ${esc(x.raison)}</p>` : ""}${!ecrire ? "" : `<div class="gestes">${ANIM.edit === x.id ? g("garder", x.id, "Enregistrer", "btn") + g("annuler", x.id, "Annuler")
        : x.statut === "propose" ? g("accepter", x.id, "Accepter", "btn") + g("modifier", x.id, "Corriger") + g("ecarter", x.id, "Écarter") : x.statut === "actif" ? g("modifier", x.id, "Corriger") + g("ecarter", x.id, "Retirer") : g("accepter", x.id, "Remettre")}</div>`}</article>`;
    const SORTE = { changement: "Changement demandé au texte", modification: "Changement demandé à l’animation", refus: "Refusée", acceptation: "Acceptée" };
    const reaction = (x) => `<article class="fiche"><div class="tete"><span class="tampon${x.sorte === "refus" ? " refus" : x.sorte === "acceptation" ? "" : " attente"}">${SORTE[x.sorte] || esc(x.sorte)}</span><b>${esc(x.titre)}</b><span>${esc(jour(x.cree))}</span></div>
      ${x.note ? `<p>« ${esc(x.note)} »</p>` : x.sorte === "refus" ? `<p class="note">Raison inconnue : l’animateur n’en conclut rien.</p>${ecrire ? `<label class="anim-note">Pourquoi ? (facultatif)<textarea id="an-raison-${x.id}" rows="2" maxlength="2000"></textarea></label><div class="gestes">${g("raison", x.id, "Enregistrer", "btn pale")}</div>` : ""}` : ""}</article>`;
    const prop = de("propose"), ecartes = de("ecarte");
    const tete = `<div class="titre-ligne"><h2 class="detail-titre">Animation</h2>${ecrire && !ANIM.ajout ? `<button class="btn" type="button" data-std-ajout="ouvrir">Ajouter</button>` : ""}</div>`;
    const form = ecrire && ANIM.ajout ? `<form class="invite idanim" id="f-standard"><label class="large">Nouveau standard<input id="an-neuf" required minlength="5" maxlength="400" placeholder="ex. Toujours finir par une phrase à retenir"></label><div class="gestes"><button class="btn" type="submit">Ajouter</button><button class="lien" type="button" data-std-ajout="fermer">Annuler</button></div></form>` : "";
    return haut + tete + form + section("Standard proposé", "L’animateur les a tirés de vos réactions. Aucun ne s’applique avant votre accord.", liste(prop.map(fiche), "Rien à décider.")) +
      section("Standard en vigueur", "L’animateur les suit pour chaque texte du Fanion.", liste(de("actif").map(fiche), "Aucun standard.")) +
      (ecartes.length ? `<details class="plus"><summary>Standard écarté (${ecartes.length})</summary>${liste(ecartes.map(fiche), "")}</details>` : "") +
      section("Réaction", "L’animateur relit les 12 dernières avant d’écrire.", liste(ANIM.reactions.map(reaction), "Aucune réaction pour l’instant."));
  }
  async function gesteAnimateur(corps, mot) {
    try { const d = await appelAvis(corps); Object.assign(ANIM, { standards: d.standards || [], reactions: d.reactions || [], charge: true, edit: null, ajout: corps.action === "animateur_standard" ? false : ANIM.ajout }); toast(mot); rendre(); }
    catch (err) { toast(err.message, true); }
  }
  $("#page").addEventListener("click", (e) => {
    const n = e.target.closest("[data-na-ajout]");
    if (n) { NA.ajout = n.dataset.naAjout === "ouvrir"; rendre(); const i = document.getElementById("in-nouvelle"); if (i) i.focus(); return; }
    const b = e.target.closest("[data-std-ajout],[data-tx-ajout]"); if (!b) return;
    if (b.dataset.stdAjout) ANIM.ajout = b.dataset.stdAjout === "ouvrir"; else { TX.ajout = b.dataset.txAjout === "ouvrir"; if (TX.ajout) { TX.etape = "recu"; TX.id = null; } }
    rendre(); const i = document.getElementById(ANIM.ajout && b.dataset.stdAjout ? "an-neuf" : "in-tx-titre"); if (i) i.focus();
  });
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-animateur]"); if (!b) return;
    const g = b.dataset.animateur, id = Number(b.dataset.id), val = (i) => ((document.getElementById(i) || {}).value || "").trim();
    if (g === "relire") { ANIM.charge = false; ANIM.erreur = ""; return rendre(); }
    if (g === "modifier") { ANIM.edit = id; rendre(); const f = document.getElementById("an-texte"); if (f) f.focus(); return; }
    if (g === "annuler") { ANIM.edit = null; return rendre(); }
    if (g === "garder") { if (val("an-texte").length < 5) return toast("Écrivez le standard.", true); return gesteAnimateur({ action: "animateur_standard", id, texte: val("an-texte"), statut: "actif" }, "Standard en vigueur."); }
    if (g === "accepter") return gesteAnimateur({ action: "animateur_standard", id, statut: "actif" }, "Standard en vigueur.");
    if (g === "ecarter") return gesteAnimateur({ action: "animateur_standard", id, statut: "ecarte" }, "Standard écarté.");
    if (g === "raison") { const n = val(`an-raison-${id}`); if (!n) return toast("Écrivez d’abord la raison.", true); return gesteAnimateur({ action: "animateur_raison", id, note: n }, "Raison gardée."); }
  });
  $("#page").addEventListener("submit", (e) => { if (e.target.id !== "f-standard") return; e.preventDefault(); gesteAnimateur({ action: "animateur_standard", texte: document.getElementById("an-neuf").value.trim(), statut: "actif" }, "Standard ajouté."); });
  function majAnimationLiee(x) {
    const a = ((etat.d.compte || {}).animations || []).find((y) => y.id === x.animation_id); if (!a) return;
    if (x.etape === "publiee") a.statut = "approuvee"; else if (a.statut === "approuvee") a.statut = "a_approuver";
  }
  // ---------- Le format des terrains pour tout le Contenu (10 décembre 2026, demande de Francois) : les étapes en onglets,
  // une liste compacte, des cases à cocher, « Voir la fiche » et « Déplacer vers ». Sert aux Animations et aux Textes.
  const AN = { etape: "", id: null, filtre: "", cherche: "", coches: new Set(), tout: false };
  const TX = { etape: "", id: null, filtre: "", cherche: "", coches: new Set(), tout: false };
  const ECRANS = { anim: AN, texte: TX };
  const choixDeplacer = (cle, id, nom, options, tete = "Déplacer vers…") => options.length ? `<select class="tt-deplacer" data-deplacer="${cle}" data-id="${esc(id)}" aria-label="Déplacer ${esc(nom)}"><option value="">${tete}</option>${options.map(([k, m]) => `<option value="${k}">${esc(m)}</option>`).join("")}</select>` : "";
  const ongletsEtapes = (cle, S, etapes, nb) => `<div class="tt-etapes" role="group" aria-label="Étape">${etapes.map(([k, m]) => `<button class="filtre" type="button" data-ee="${cle}" data-geste="etape" data-k="${k}" aria-pressed="${S.etape === k}">${m} (${nb(k)})</button>`).join("")}</div>`;
  // o : { cle, items, ligne(x) → [titre, détail, milieu], options(x), lot: [[étape, mot]…] ou null, suite: [étape, mot] ou null, filtres: [mot, valeurs] ou null, valeur(x), vide }
  function listeEtapes(o) {
    const S = ECRANS[o.cle], ecrire = etat.role !== "lecture";
    const vus = o.items.filter((x) => (!o.filtres || !S.filtre || o.valeur(x) === S.filtre) && (!S.cherche || sansAccent(`${x.titre} ${x.description || ""}`).includes(sansAccent(S.cherche))));
    const montres = S.tout ? vus : vus.slice(0, 40), lot = ecrire && o.lot && vus.length > 0, coches = lot ? vus.filter((x) => S.coches.has(x.id)) : [];
    const valeurs = o.filtres ? o.filtres[1] : [];
    // Des pastilles au lieu du menu déroulant (« Toutes », puis une par valeur, avec leur nombre) (Francois, 16 décembre 2026)
    const deBase = o.items.filter((x) => !S.cherche || sansAccent(`${x.titre} ${x.description || ""}`).includes(sansAccent(S.cherche)));
    const pastilles = valeurs.length ? `<div class="filtres" role="group" aria-label="${esc(o.filtres[0])}">${[["", "Tout", deBase.length], ...valeurs.map(([k, m]) => [k, m, deBase.filter((x) => o.valeur(x) === k).length])]
      .map(([k, m, n]) => `<button class="filtre" type="button" data-ee-pastille="${o.cle}" data-k="${esc(k)}" aria-pressed="${(S.filtre || "") === k}">${esc(m)} (${n})</button>`).join("")}</div>` : "";
    return `${pastilles}<div class="filtres terr-outils">
      <input type="search" id="ee-cherche-${o.cle}" data-ee-cherche="${o.cle}" placeholder="Chercher un titre" value="${esc(S.cherche)}" aria-label="Chercher un titre"></div>
      ${lot ? `<p><button class="lien" type="button" data-ee="${o.cle}" data-geste="tout" data-ids="${esc(vus.map((x) => x.id).join(","))}">Cocher</button></p>` : ""}
      <div class="tu-liste${lot ? " tt-lot" : ""}">${montres.map((x) => { const [titre, detail, milieu] = o.ligne(x);
        return `<div class="tu-ligne tt-ligne">${lot ? `<input type="checkbox" data-ee-coche="${o.cle}" data-id="${esc(x.id)}" ${S.coches.has(x.id) ? "checked" : ""} aria-label="Cocher ${esc(x.titre)}">` : ""}
        <span><b>${esc(titre)}</b><small>${esc(detail)}</small></span><span>${milieu}</span><span class="gestes">${ecrire && o.gestes ? o.gestes(x) : ""}${o.sansFiche ? "" : `<button class="lien" type="button" data-ee="${o.cle}" data-geste="ouvrir" data-id="${esc(x.id)}">Voir</button>`}</span></div>`; }).join("") || /* plus de « Déplacer vers… » (Francois, 12 décembre 2026) */
        `<p class="vide">${(o.filtres && S.filtre) || S.cherche ? "Rien ici avec ces filtres." : esc(o.vide)}</p>`}</div>
      ${vus.length > 40 ? `<p><button class="btn pale" type="button" data-ee="${o.cle}" data-geste="plus">${S.tout ? "Moins" : "Plus"}</button></p>` : ""}
      ${coches.length ? `<div class="tu-barre"><span>${pl(coches.length, o.mots[0], o.mots[1])}</span>${o.suite ? `<button class="btn" type="button" data-ee="${o.cle}" data-geste="lot" data-k="${o.suite[0]}">${o.suite[1]}</button>` : ""}${(() => { const e = (o.lot || []).find(([k]) => /^ecart/.test(k)); return e ? `<button class="btn pale" type="button" data-ee="${o.cle}" data-geste="lot" data-k="${e[0]}">Écarter</button>` : ""; })()}<button class="lien" type="button" data-ee="${o.cle}" data-geste="decocher">Décocher</button></div>` : ""}`;
  }
  // Après un geste sur une fiche : on reste dans la révision, la fiche suivante de la même étape s’ouvre; s’il n’en reste plus, retour à la liste (Francois, 12 décembre 2026)
  const suivante = (file, id, encore) => { if (encore(id)) return id; /* encore dans la même étape : on y reste */ const i = file.indexOf(id); for (const y of [...file.slice(i + 1), ...file.slice(0, Math.max(i, 0))]) if (y !== id && encore(y)) return y; return null; };
  const hautFiche = () => { const f = document.querySelector(".ee-fiche, #tt-dossier"); if (f) f.scrollIntoView({ block: "start" }); else window.scrollTo({ top: 0 }); };
  const finEtape = (nom) => toast(`Il n’en reste plus dans « ${nom} ».`);
  const animSuivanteApres = (id) => { if (AN.id !== id) return rendre(); const ici = AN.etape, tous = (etat.d.compte || {}).idees_animation || [];
    AN.id = suivante(AN.file || [], id, (y) => { const x = tous.find((z) => z.id === y); return y !== id && !!x && ongletAnim(x.etape) === ici; });
    rendre(); hautFiche(); if (!AN.id) setTimeout(() => finEtape(nomOnglet(ONGLETS_ANIM, ici)), 2500); };
  const teteFiche = (cle, items, id) => { const i = items.findIndex((x) => x.id === id);
    return `<div class="tt-haut"><button class="lien" type="button" data-ee="${cle}" data-geste="retour">← Retour</button>${i >= 0 && items.length > 1 ? `<span class="note">${i + 1} sur ${items.length}</span><button class="lien" type="button" data-ee="${cle}" data-geste="ouvrir" data-id="${esc(items[(i + 1) % items.length].id)}">Suivant →</button>` : ""}</div>`; };
  const nomOnglet = (onglets, k) => (onglets.find(([x]) => x === k) || ["", ""])[1].replace(/^\d\. /, "");
  async function deplacerParLot(cle, ids, etape) {
    const fait = cle === "anim" ? await deplacerAnims(ids, etape) : await deplacerTextes(ids, etape);
    if (fait) ECRANS[cle].coches.clear();
    rendre();
  }
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ee]"); if (!b) return;
    const cle = b.dataset.ee, S = ECRANS[cle], g = b.dataset.geste;
    if (g === "etape") { S.etape = b.dataset.k; S.id = null; S.tout = false; S.coches.clear(); return rendre(); }
    if (g === "ouvrir") { S.id = b.dataset.id; if (cle === "anim") AN.note = null; rendre(); const f = document.querySelector(".ee-fiche"); if (f) f.scrollIntoView({ block: "start" }); return; }
    if (g === "retour") { S.id = null; return rendre(); }
    if (g === "plus") { S.tout = !S.tout; return rendre(); }
    if (g === "tout") { for (const x of b.dataset.ids.split(",")) S.coches.add(x); return rendre(); }
    if (g === "decocher") { S.coches.clear(); return rendre(); }
    if (g === "lot") { b.disabled = true; return deplacerParLot(cle, [...S.coches], b.dataset.k); }
    if (g === "texte-garder" || g === "texte-effacer") return gesteTexte(b, g);
    if (g === "texte-vers") { const id = b.dataset.id, file = TX.file || [], ici = TX.etape; b.disabled = true;
      return deplacerTextes([id], b.dataset.k).then((ok) => { if (!ok) { b.disabled = false; return rendre(); }
        TX.id = suivante(file, id, (y) => { const t = (etat.trouv || []).find((z) => z.id === y); return !!t && etapeTexte(t) === ici; });
        rendre(); hautFiche(); if (!TX.id) setTimeout(() => finEtape(nomOnglet(ONGLETS_TEXTE, ici)), 2500); }); }
  });
  $("#page").addEventListener("change", async (e) => {
    const x = e.target, dd = x.dataset || {};
    if (dd.eeCoche) { const S = ECRANS[dd.eeCoche]; x.checked ? S.coches.add(dd.id) : S.coches.delete(dd.id); return rendre(); }
    if (dd.eeFiltre) { const S = ECRANS[dd.eeFiltre]; S.filtre = x.value; S.coches.clear(); return rendre(); }
    if (!dd.deplacer || !x.value) return;
    const vers = x.value; x.disabled = true;
    try {
      if (dd.deplacer === "terr") await choisirTerr(dd.id, vers);
      else if (dd.id === "lot") await deplacerParLot(dd.deplacer, [...ECRANS[dd.deplacer].coches], vers);
      else { if (dd.deplacer === "anim") await deplacerAnims([dd.id], vers); else await deplacerTextes([dd.id], vers); rendre(); }
    } finally { if (x.isConnected) { x.disabled = false; x.value = ""; } }
  });
  $("#page").addEventListener("input", (e) => {
    if (e.target.dataset && "chercheApps" in e.target.dataset) { etat.chercheApps = e.target.value.trim(); const q = sansAccent(etat.chercheApps);
      document.querySelectorAll(".grille-apps .app-carte").forEach((c) => { c.hidden = !!q && !c.dataset.nomApp.includes(q); }); return; }
    const cle = e.target.dataset && e.target.dataset.eeCherche; if (!cle) return;
    ECRANS[cle].cherche = e.target.value; ECRANS[cle].coches.clear(); const pos = e.target.selectionStart; rendre();
    const f = document.getElementById(`ee-cherche-${cle}`); if (f) { f.focus(); f.setSelectionRange(pos, pos); }
  });
  // ---------- Le Fanion › Opérations › Animations
  // Francois, 12 décembre 2026 : « 1. Reçu » revient en tête (les idées qui arrivent : La Vigie, trouvailles, idées des membres), puis la Banque;
  // « À produire » n’est plus un onglet : ces animations (à fabriquer) s’affichent dans « Création », sans changer leur étape dans la base.
  const ONGLETS_ANIM = [["recue", "1. Reçu"], ["idee", "2. Banque"], ["creation", "3. Création"], ["produite", "4. Produite"], ["publiee", "5. Publiée"], ["ecartee", "Écartée"]];
  const ongletAnim = (e) => e === "en_attente" ? "produite" : e === "a_produire" ? "creation" : e;
  const AIDE_ANIM = { recue: "Les trouvailles, les idées des membres (Communication › Idée, « Vers les animations ») et celles ajoutées à la main. On les écarte ou on les met dans la banque.",
    idee: "Les animations qu’on veut faire un jour. « Créer » : l’IA écrit aussitôt le texte.",
    creation: "Le texte : ce qu’on veut dire et ce qu’on veut voir. Demandez des changements (l’IA réécrit) ou « Produire ».",
    a_produire: "En fabrication. Une fois l’animation ajoutée cachée dans l’app, choisissez-la dans la fiche et « Marquer produite ».",
    produite: "", // phrase retirée (Francois, 12 décembre 2026)
    publiee: "Dans l’app : les membres les voient. Une modification demandée prépare une nouvelle version; l’actuelle reste en place.", ecartee: "Idées qu’on ne veut pas faire." };
  const animDe = (x) => ((etat.d.compte || {}).animations || []).find((a) => a.id === x.animation_id);
  // Où cette animation peut aller : « À produire » demande un texte, « Produites » une animation rattachée, « Publiées » un aperçu à regarder
  // Une animation publiée ne peut aller que vers « Produites » ou « Écartées » : la déplacer la retire de l’app (confirmation demandée)
  const versAnim = (x) => nonRetirable(x) ? [] : ONGLETS_ANIM.filter(([k]) => x.etape !== "publiee" || ["idee", "produite", "ecartee"].includes(k)).filter(([k]) => k !== x.etape && (k !== "a_produire" || x.scenario || x.animation_id) && (k !== "produite" || x.animation_id) && (k !== "publiee" || (animDe(x) || {}).apercu_url));
  async function deplacerAnims(ids, etape, raison) {
    const tous = (etat.d.compte || {}).idees_animation || [], xs = ids.map((id) => tous.find((y) => y.id === id)).filter((x) => x && x.etape !== etape), un = xs.length === 1 ? xs[0] : null;
    if (!xs.length) return false;
    if (xs.some(nonRetirable)) { toast("Cette animation ne peut pas encore être retirée de l’app.", true); return false; }
    if (!un && xs.some((x) => x.etape === "publiee")) { toast("Retirez les animations publiées une à la fois.", true); return false; }
    if (etape === "publiee" && !(un && await confirmer({ titre: `Publier « ${un.titre} » ?`, texte: "Les membres de l’app la verront au prochain chargement.", bouton: "Publier" }))) return false;
    if (un && un.etape === "publiee" && !(await confirmer(etape === "ecartee" ? { titre: `Écarter « ${un.titre} » ?`, texte: "Elle sort de l’app : les membres ne la verront plus. Vous pourrez la reprendre depuis « Écartée ».", bouton: "Écarter" }
      : etape === "idee" ? { titre: `Annuler la publication de « ${un.titre} » ?`, texte: `Elle disparaît de l’app pour les joueurs et retourne dans la Banque ${String(nomApp[un.app] || un.app).replace(/^Le /, "du ").replace(/^(?!du )/, "de ")}.`, bouton: "Confirmer", non: "Garder" }
      : { titre: `Retirer « ${un.titre} » de l’app ?`, texte: "Les membres ne la verront plus. Vous pourrez la publier de nouveau.", bouton: "Retirer" }))) return false;
    if (etape === "a_produire" && un && un.etape === "creation" && !(await avantProduire(un))) return false;
    const aEcrire = etape === "creation" ? xs.filter((x) => !x.scenario) : [];
    if (aEcrire.length > 1 && !(await confirmer({ titre: `Envoyer ${xs.length} animations à la création ?`, texte: `L’IA écrit le texte de ${aEcrire.length} animations (quelques sous chacune).`, bouton: "Envoyer" }))) return false;
    if (etape === "ecartee" && xs.length > 1 && !(await confirmer({ titre: `Écarter ${xs.length} animations ?`, texte: "Vous pourrez les remettre depuis « Écartée ».", bouton: "Écarter" }))) return false;
    try { for (const x of xs) { const r = await pontApp("compte", { action: "idee_animation_etape", id: x.id, etape }); const d0 = x.etape; Object.assign(x, r.idee); majAnimationLiee(x);
      if (x.scenario || x.animation_id) { if (etape === "ecartee") noterReaction(x, "refus", raison); else if (etape === "publiee" || (etape === "a_produire" && d0 === "creation")) noterReaction(x, "acceptation"); } } }
    catch (err) { toast(err.message, true); return false; }
    toast(etape === "publiee" ? `« ${un.titre} » publiée : elle paraît dans l’app au prochain chargement.` : un ? `« ${un.titre} » est dans « ${nomOnglet(ONGLETS_ANIM, etape)} ».` : `${xs.length} animations déplacées dans « ${nomOnglet(ONGLETS_ANIM, etape)} ».`);
    (async () => { for (const x of aEcrire) await ecrireTexteAnim(x); })();
    return true;
  }
  // ---------- « À démêler » (11 décembre 2026, demande de Francois) : Samuel repère les animations pareilles, qui se recoupent, se complètent
  // ou se contredisent. Il propose, Francois décide. Rien n’est effacé : une animation écartée se reprend dans « Écartées ».
  const DEM = { charge: false, en: false, erreur: "", groupes: [], enCours: false, faitLe: null, ouvert: "", agit: false, verif: {}, verifEn: false };
  const TYPES_DEM = { contredisent: ["Se contredisent", " refus"], pareilles: ["Pareilles", " attente"], recoupent: ["Se recoupent", " attente"], completent: ["Se complètent", ""] };
  const DECISIONS_DEM = { different: "Pas pareil", serie: "En série", regle: "Réglé", garde: "Une seule gardée", fusion: "Fusionnées" };
  const poserDem = (r) => Object.assign(DEM, { charge: true, groupes: r.groupes || [], enCours: !!r.en_cours, erreur: r.erreur || "", faitLe: r.fait_le || null });
  const animsFanion = () => ((etat.d.compte || {}).idees_animation || []).filter((x) => x.app === "fanion" && x.etape !== "ecartee" && !cleNouvelleVersion(x));
  const membresDem = (g) => g.ids.map((id) => animsFanion().find((x) => x.id === id)).filter(Boolean);
  const groupesOuverts = () => { const rang = Object.keys(TYPES_DEM);
    return DEM.groupes.filter((g) => !g.decision && membresDem(g).length >= (g.type === "contredisent" ? Math.min(g.ids.length, 2) : 2)).sort((a, b) => rang.indexOf(a.type) - rang.indexOf(b.type)); };
  // Les animations qui attendent une décision dans « À démêler » (Francois, 15 décembre 2026) : celles de Création sortent de son compte
  // et « À démêler » compte celles-là seulement; dès qu’un groupe est tranché, elles reviennent dans « Création ».
  const animsADemeler = () => new Set(groupesOuverts().flatMap((g) => membresDem(g).map((x) => x.id)));
  async function chargerDemeler() {
    if (DEM.en) return; DEM.en = true;
    try { poserDem(await appelAvis({ action: "demeler_lire" })); if (DEM.enCours) suivreDemeler().catch(() => {}); setTimeout(verifierRecus, 0); }
    catch (e) { DEM.erreur = e.message; DEM.charge = true; }
    DEM.en = false; if (surAnimations() && (AN.etape === "demeler" || (DEM.groupes.length && !AN.id))) rendre();
  }
  let suiviDem = null;
  const suivreDemeler = () => suiviDem || (suiviDem = (async () => {
    try {
      for (let i = 0; i < 75 && DEM.enCours; i++) { await new Promise((r) => setTimeout(r, 5000)); try { poserDem(await appelAvis({ action: "demeler_lire" })); } catch { /* on réessaie */ } }
      if (DEM.enCours) { DEM.enCours = false; DEM.erreur = "L’analyse est plus longue que prévu. Réessayez dans un moment."; }
    } finally { suiviDem = null; if (surAnimations() && AN.etape === "demeler") rendre(); }
  })());
  async function demeler(cible, cibles) {
    if (suiviDem) await suiviDem;
    const r = await appelAvis({ action: "demeler", cible, cibles, sujets: animsFanion().map((x) => ({ id: x.id, titre: x.titre, section: x.section, etape: x.etape, description: x.description, scenario: x.scenario })) });
    poserDem(r); if (r.inchange) return r;
    if (DEM.enCours) { if (surAnimations() && AN.etape === "demeler") rendre(); await suivreDemeler(); }
    if (DEM.erreur) throw new Error(DEM.erreur);
    return r;
  }
  // Une nouvelle idée arrive (appelé par pontApp) : Samuel la compare aux autres
  async function demelerArrivee(x) {
    if (!etat.d || etat.role === "lecture" || cleNouvelleVersion(x) || /^Fusion de /.test(x.source_detail || "")) return;
    try { await demeler(x.id); } catch (e) { console.warn("Samuel n’a pas pu comparer :", e.message); return; }
    const g = groupesOuverts().find((y) => y.ids.includes(x.id) && y.type !== "completent"); if (!g) return;
    const autre = membresDem(g).find((y) => y.id !== x.id);
    toast(`« ${x.titre} » ressemble à ${autre ? `« ${autre.titre} »` : "une autre"} : voyez « À démêler ».`);
  }
  // Chaque idée qui arrive dans « Reçus » (de l’app, de Samuel, d’une trouvaille ou de la console) : Samuel la compare tout de suite aux autres
  // animations, sans qu’on le demande (Francois, 14 décembre 2026). Déjà comparée et inchangée : le serveur répond sans rappeler l’IA.
  async function verifierRecus() {
    if (DEM.verifEn || !etat.d || etat.role === "lecture") return; DEM.verifEn = true;
    const montrer = () => { if (surAnimations() && AN.etape === "recue") rendre(); };
    try {
      // Une idée à la fois (avec « cible ») : sans cible, plus de 25 changements font relire les 135 animations d’un coup et la réponse
      // de Samuel est coupée (essai du 14 décembre 2026). Une idée déjà comparée et inchangée ne rappelle pas l’IA.
      const xs = animsFanion().filter((y) => y.etape === "recue" && !DEM.verif[y.id]); if (!xs.length) return;
      xs.forEach((x) => { DEM.verif[x.id] = "en"; }); montrer();
      for (const x of xs) {
        try { await demeler(x.id); DEM.verif[x.id] = "fait"; } catch (e) { DEM.verif[x.id] = "erreur"; console.warn("Samuel n’a pas pu comparer :", e.message); }
        montrer();
      }
    } finally { DEM.verifEn = false; }
  }
  // Ce que Samuel a trouvé pour une idée reçue (ligne et fiche)
  const verifRecue = (x) => {
    if (x.etape !== "recue" || x.app !== "fanion" || cleNouvelleVersion(x)) return "";
    const g = groupesOuverts().find((y) => y.ids.includes(x.id) && y.type !== "completent");
    if (g) { const autres = membresDem(g).filter((y) => y.id !== x.id).map((y) => `« ${esc(y.titre)} »`).join(", ");
      return `<span class="manque">${esc(TYPES_DEM[g.type][0])}${autres ? ` avec ${autres}` : ""} : voir « À démêler »</span>`; }
    const v = DEM.verif[x.id];
    return v === "en" ? "Samuel compare aux autres animations…" : v === "fait" ? "Rien de semblable" : v === "erreur" ? `<span class="manque">Comparaison impossible</span>` : "";
  };
  // Juste avant « Produire » : si le texte a changé depuis la dernière comparaison, Samuel regarde encore
  async function avantProduire(x) {
    if (x.app !== "fanion" || cleNouvelleVersion(x)) return true;
    toast("Samuel vérifie si elle ressemble à une autre…");
    try { await demeler(x.id); }
    catch (e) { return confirmer({ titre: "Samuel n’a pas pu vérifier", texte: `${e.message} Produire « ${x.titre} » quand même ?`, bouton: "Produire" }); }
    const g = groupesOuverts().find((y) => y.ids.includes(x.id) && y.type !== "completent"); if (!g) return true;
    const autres = membresDem(g).filter((y) => y.id !== x.id).map((y) => `« ${y.titre} »`).join(", ");
    // Trois choix : produire quand même, envoyer à « À démêler » (Francois, 15 décembre 2026), ou annuler (rien ne bouge)
    const choix = await confirmer({ titre: `« ${x.titre} » est à démêler`, texte: `${TYPES_DEM[g.type][0]}${autres ? ` (avec ${autres})` : ""}. ${g.raison} Produire quand même ?`, bouton: "Produire", autre: "Démêler" });
    if (choix && !choix.autre) return true;
    if (choix && choix.autre) { AN.etape = "demeler"; AN.id = null; DEM.ouvert = g.cle; toast(`« ${x.titre} » est dans « À démêler ».`); rendre(); }
    return false;
  }
  function sectionDemeler() {
    const haut = `<p><button class="lien" type="button" data-ee="anim" data-geste="etape" data-k="idee">← Retour</button></p>`, ecrire = etat.role !== "lecture";
    if (!DEM.charge) { if (!DEM.en) setTimeout(chargerDemeler, 0); return haut + `<p class="charge">Lecture…</p>`; }
    const b = (g, geste, mot, cls = "btn pale", id = "") => `<button class="${cls}" type="button" data-dem="${geste}" data-g="${esc(g.cle)}" data-id="${esc(id)}" ${DEM.agit ? "disabled" : ""}>${mot}</button>`;
    const cote = (g, x, n) => { const an = animDe(x), choix = g.type !== "contredisent" && ecrire && n > 1;
      return `<div class="dem-cote"><p class="dem-nom"><b>${esc(x.titre)}</b>${g.garder === x.id && choix ? ` <span class="tampon">Samuel garderait celle-ci</span>` : ""}<small>${esc([x.section, nomOnglet(ONGLETS_ANIM, x.etape === "en_attente" ? "produite" : x.etape)].filter(Boolean).join(" · "))}</small></p>
        ${APERCU_INTEGRE && an && an.apercu_url ? `<div class="anim-apercu"><iframe src="${esc(urlApercu(an.apercu_url))}" title="Aperçu : ${esc(x.titre)}" loading="lazy" sandbox="allow-scripts allow-same-origin" referrerpolicy="no-referrer"></iframe></div>` : ""}
        ${x.description ? `<p>${esc(String(x.description).slice(0, 700))}</p>` : ""}${x.scenario ? `<details><summary>Lire le texte</summary><div class="scenario">${esc(x.scenario).replace(/\n/g, "<br>")}</div></details>` : ""}
        <div class="gestes">${choix ? (n === 2 ? b(g, "garder", "Garder", "btn", x.id) : b(g, "ecarter", "Écarter", "btn pale", x.id)) : ""}${b(g, "fiche", "Voir", "lien", x.id)}</div></div>`; };
    const fiche = (g) => { const xs = membresDem(g), [mot, cls] = TYPES_DEM[g.type] || TYPES_DEM.recoupent, ouvert = DEM.ouvert === g.cle;
      return `<article class="fiche"><div class="tete"><span class="tampon${cls}">${mot}</span><b>${xs.map((x) => esc(x.titre)).join(" · ")}</b></div>
        <p>${esc(g.raison)}</p>${(g.passages || []).map((p) => `<blockquote>${esc(p)}</blockquote>`).join("")}${g.type === "contredisent" ? `<p class="note alerte">À vérifier dans les règles officielles avant de corriger.</p>` : ""}${g.proposition ? `<p class="note"><b>Samuel propose :</b> ${esc(g.proposition)}</p>` : ""}
        ${ouvert ? `<div class="dem-deux">${xs.map((x) => cote(g, x, xs.length)).join("")}</div>` : ""}
        <div class="gestes">${b(g, "ouvrir", ouvert ? "Fermer" : xs.length > 1 ? "Comparer" : "Regarder", ouvert ? "lien" : "btn")}${!ecrire ? "" : g.type === "contredisent" ? b(g, "regle", "C’est réglé") + b(g, "different", "Pas de contradiction", "lien")
          : b(g, "fusion", "Fusionner") + b(g, "serie", "En faire une série") + b(g, "different", "Ce n’est pas pareil", "lien")}</div></article>`; };
    const ouverts = groupesOuverts(), tranches = DEM.groupes.filter((g) => g.decision), titreDe = (id) => { const x = ((etat.d.compte || {}).idees_animation || []).find((y) => y.id === id); return x ? x.titre : "(effacée)"; };
    const ligne = (g) => `<article class="fiche"><div class="tete"><span class="tampon neutre">${esc(DECISIONS_DEM[g.decision] || g.decision)}</span><b>${g.ids.map((i) => esc(titreDe(i))).join(" · ")}</b></div>${ecrire ? `<div class="gestes">${b(g, "rouvrir", "Remettre à démêler", "lien")}</div>` : ""}</article>`;
    const series = tranches.filter((g) => g.decision === "serie"), reste = tranches.filter((g) => g.decision !== "serie");
    return haut + section("À démêler", "Samuel compare les animations du Fanion sur le sens. Il propose, vous décidez. Rien n’est effacé, et rien ne quitte l’app sans votre accord.",
      (DEM.enCours || DEM.lot ? `<p class="charge">Samuel compare les animations${DEM.lot ? ` (lot ${esc(DEM.lot)})` : ""}… Cela peut prendre quelques minutes. Vous pouvez continuer ailleurs.</p>` : ecrire ? `<p><button class="btn${ouverts.length ? " pale" : ""}" type="button" data-dem="tout">Démêler</button></p>` : "") +
      (DEM.erreur ? `<div class="bandeau">${esc(DEM.erreur)}</div>` : "") + (DEM.faitLe ? `<p class="note">Dernière comparaison : ${esc(moment(DEM.faitLe))}</p>` : "") +
      liste(ouverts.map(fiche), DEM.faitLe ? "Rien à démêler." : "Samuel n’a pas encore comparé la banque.")) +
      (series.length ? section("Série", "Des animations à montrer ensemble.", liste(series.map(ligne), "")) : "") +
      (reste.length ? `<details class="plus"><summary>Déjà décidé (${reste.length})</summary>${liste(reste.map(ligne), "")}</details>` : "");
  }
  async function gesteDemeler(b) {
    const geste = b.dataset.dem, g = DEM.groupes.find((y) => y.cle === b.dataset.g), xs = g ? membresDem(g) : [], id = b.dataset.id, x = xs.find((y) => y.id === id);
    if (DEM.agit || (geste !== "tout" && !g) || (geste === "tout" && DEM.lot)) return;
    if (geste === "ouvrir") { DEM.ouvert = DEM.ouvert === g.cle ? "" : g.cle; return rendre(); }
    if (geste === "fiche") { if (!x) return; AN.etape = x.etape === "en_attente" ? "produite" : x.etape; AN.id = id; rendre(); return window.scrollTo({ top: 0 }); }
    const decider = async (decision, neuf) => poserDem(await appelAvis({ action: "demeler_decider", groupe: g.cle, decision, neuf }));
    DEM.agit = true;
    try {
      if (geste === "tout") {
        if (!(await confirmer({ titre: "Démêler toute la banque ?", texte: "Samuel compare toutes les animations du Fanion, 15 à la fois. Environ 6 ¢ par lot qui a changé (jusqu’à 60 ¢ si tout a changé); ce qui n’a pas changé ne coûte rien.", bouton: "Démêler" }))) return;
        DEM.agit = false;
        // En lots de 15, chacun comparé à toutes les autres : d’un seul coup, la réponse pour 135 animations était coupée (Francois, 14 décembre 2026)
        const ids = animsFanion().map((y) => y.id), lots = []; for (let i = 0; i < ids.length; i += 15) lots.push(ids.slice(i, i + 15));
        let neuf = 0;
        for (let i = 0; i < lots.length; i++) {
          DEM.lot = `${i + 1} sur ${lots.length}`; if (surAnimations() && AN.etape === "demeler") rendre();
          try { const r = await demeler(undefined, lots[i]); if (!r.inchange) neuf++; }
          catch (e) { DEM.lot = ""; toast(`Samuel s’est arrêté au lot ${i + 1} sur ${lots.length} : ${e.message} Relancez : les lots déjà faits ne coûtent plus rien.`, true); return; }
        }
        DEM.lot = ""; toast(neuf ? "Samuel a fini de comparer toute la banque." : "Rien de nouveau depuis la dernière comparaison.");
      } else if (geste === "garder" || geste === "ecarter") {
        const p = geste === "garder" ? xs.find((y) => y.id !== id) : x, garde = xs.find((y) => y !== p); if (!p || !garde) return;
        const mot = `Doublon de « ${garde.titre} ».`;
        // Une animation publiée : deplacerAnims demande elle-même avant de la retirer de l’app
        if (p.etape !== "publiee" && !(await confirmer({ titre: `Écarter « ${p.titre} » ?`, texte: `${geste === "garder" ? `On garde « ${garde.titre} ». ` : ""}Vous pourrez la reprendre dans « Écartée ».`, bouton: "Écarter" }))) return;
        if (await deplacerAnims([p.id], "ecartee", mot) && xs.length === 2) await decider("garde");
      } else if (geste === "fusion") {
        const noms = xs.map((y) => `« ${y.titre} »`), publiees = xs.filter((y) => y.etape === "publiee");
        if (!(await confirmer({ titre: "Fusionner en une animation ?", texte: `Samuel écrit un seul texte à partir de ${noms.join(" et ")} (quelques sous). Il arrive dans « Création ». ${publiees.length ? "Celles déjà dans l’app y restent; les autres vont" : "Les anciennes vont"} dans « Écartée ».`, bouton: "Fusionner" }))) return;
        const base = xs.find((y) => y.id === g.garder) || xs[0], part = Math.floor(3800 / xs.length);
        const n = (await pontApp("compte", { action: "idee_animation_ecrire", app: "fanion", titre: base.titre.slice(0, 200), section: SECTIONS_ANIM.includes(base.section) ? base.section : "", source: "equipe", etape: "creation", source_detail: `Fusion de ${noms.join(" et ")}`.slice(0, 300),
          description: xs.map((y) => `« ${y.titre} » : ${[y.description, y.scenario].filter(Boolean).join(" ")}`.slice(0, part)).join("\n\n").slice(0, 4000) })).idee;
        etat.d.compte.idees_animation = [n, ...(etat.d.compte.idees_animation || [])];
        await decider("fusion", n.id);
        for (const y of xs.filter((z) => z.etape !== "publiee")) await deplacerAnims([y.id], "ecartee", `Fusionnée dans « ${n.titre} ».`);
        toast("Samuel écrit le texte fusionné : voyez « Création »."); ecrireTexteAnim(n, "", true);
      } else {
        await decider(geste === "rouvrir" ? "ouvrir" : geste);
        toast({ serie: "Gardées comme une série.", different: g.type === "contredisent" ? "Retenu : pas de contradiction." : "Retenu : Samuel ne les proposera plus ensemble.", regle: "Réglé.", rouvrir: "Remis à démêler." }[geste]);
      }
    } catch (err) { toast(err.message, true); }
    finally { DEM.agit = false; if (surAnimations()) rendre(); }
  }
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-dem]"); if (b) gesteDemeler(b); });
  // Fenêtre « Aperçu » d’une animation publiée (Francois, 16 décembre 2026) : le texte, puis l’animation. Le bêta du Fanion exige une connexion
  // de testeur dans un cadre (voir APERCU_INTEGRE) : l’animation s’ouvre donc dans un onglet, par « Jouer l’animation ».
  // Aperçu d’un terrain publié : la fiche dans une fenêtre, comme les animations (Francois, 17 décembre 2026)
  function ouvrirApercuTerrain(id) {
    const c = TERR.terrains.find((y) => y.id === id); if (!c) return;
    $("#dlg-apercu-titre").textContent = c.name || "Terrain";
    const departs = (c.tees || []).map((t) => [t.name || t.nom, t.yards ? `${(t.yards || []).reduce((s, v) => s + (Number(v) || 0), 0) || ""} verges` : ""].filter(Boolean).join(" · ")).filter(Boolean);
    $("#dlg-apercu-corps").innerHTML = `<p class="note">${esc(["Le Fanion", [c.city, c.region].filter(Boolean).join(", "), c.retire ? "retiré de l’app" : "publié"].filter(Boolean).join(" · "))}</p>` +
      `<p>${(c.holes || []).length} trous · normale ${parTerrain(c) || "–"}</p>` + (departs.length ? `<p>Départs : ${esc(departs.join(" ; "))}</p>` : "") +
      (c.descriptif ? paras(c.descriptif) : `<p class="vide">Aucune description.</p>`) + (c.site ? `<p><a href="${esc(/^https?:/.test(c.site) ? c.site : "https://" + c.site)}" target="_blank" rel="noopener">Visiter</a></p>` : "");
    $("#dlg-apercu-jouer").hidden = true;
    $("#dlg-apercu").showModal();
  }
  function ouvrirApercuAnim(id) {
    const x = (((etat.d || {}).compte || {}).idees_animation || []).find((y) => y.id === id); if (!x) return;
    const an = animDe(x), dlg = $("#dlg-apercu");
    $("#dlg-apercu-titre").textContent = x.titre || "Animation";
    $("#dlg-apercu-corps").innerHTML = `<p class="note">${esc([nomApp[x.app] || x.app, x.section, x.etape_le ? `publiée le ${jour(x.etape_le)}` : ""].filter(Boolean).join(" · "))}</p>` +
      (x.scenario ? paras(x.scenario) : x.description ? paras(x.description) : `<p class="vide">Aucun texte écrit pour cette animation.</p>`) +
      (an && an.apercu_url ? "" : `<p class="note">Aucune animation à jouer.</p>`);
    const jouer = $("#dlg-apercu-jouer"); jouer.hidden = !(an && an.apercu_url); if (an && an.apercu_url) jouer.href = urlApercu(an.apercu_url);
    dlg.showModal();
  }
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-an-apercu]"); if (b) ouvrirApercuAnim(b.dataset.anApercu);
    const f = e.target.closest("[data-ee-pastille]"); if (f) { const S = ECRANS[f.dataset.eePastille]; S.filtre = f.dataset.k; S.coches.clear(); rendre(); }
    const p = e.target.closest("[data-biblio-app]"); if (p) { etat.biblioApp = p.dataset.biblioApp; rendre(); } });
  // Les animations vivent dans l’app : Opérations › Animations (Francois, 16 décembre 2026). Le Fanion › Opérations › Animations est retiré du menu.
  const surAnimations = () => etat.vue === "contenu" || (pageApp(etat.vue) && etat.appOnglet === "brief" && etat.briefOnglet === "operations" && (etat.ops || {})[etat.vue] === "animations");
  function vueContenu(d) {
    const c = d.compte || {}, ia = c.idees_animation, ecrire = etat.role !== "lecture";
    // Le bouton d’ajout en haut, à droite du titre; le formulaire s’ouvre seulement sur demande (Francois, 12 décembre 2026)
    // Contenu › Animations : les animations publiées de toutes les apps, sans étapes; le travail se fait dans chaque app, Opérations › Animations (Francois, 16 décembre 2026)
    const biblio = etat.vue === "contenu";
    const titre = biblio ? `<div class="titre-ligne"><h2 class="detail-titre">Animation publiée</h2></div>`
      : `<div class="titre-ligne"><h2 class="detail-titre">Animation</h2>${ecrire && !AN.ajout ? `<button class="btn" type="button" data-an-ajout="ouvrir">Ajouter</button>` : ""}</div>`;
    if (!ia) return titre + `<div class="bandeau">Les idées d’animation n’ont pas pu être lues${c.idees_animation_erreur ? ` : ${esc(c.idees_animation_erreur)}` : ""}.</div>`;
    const aDem = (!etat.app || etat.app === "fanion") && DEM.charge ? animsADemeler() : new Set();
    const siennes = ia.filter((x) => !etat.app || x.app === etat.app), de = (k) => siennes.filter((x) => ongletAnim(x.etape) === k && !(k === "creation" && aDem.has(x.id))); // « En attente » retirée le 10 décembre 2026
    // Le chiffre « À démêler » : seulement les animations sorties de Création, pour que les deux chiffres bougent ensemble (Francois, 15 décembre 2026)
    const nbDem = siennes.filter((x) => ongletAnim(x.etape) === "creation" && aDem.has(x.id)).length;
    const liees = new Set(ia.map((i) => i.animation_id).filter(Boolean)), horsParcours = (s) => (c.animations || []).filter((a) => a.statut === s && !liees.has(a.id) && (!etat.app || cleApp(a.app) === etat.app));
    // Les animations ajoutées cachées dans l’app sans passer par les étapes vivent dans les étapes elles-mêmes (Francois, 12 décembre 2026) :
    // à approuver = 5. Produites; approuvées = 6. Publiées; refusées = Écartées (avec « Remettre à approuver »). Rien ne change dans l’app.
    const HORS = { produite: "a_approuver", publiee: "approuvee", ecartee: "refusee" };
    if (AN.etape === "standards") AN.etape = ""; // Standards : sa propre page (Contenu › Standards) depuis le 12 décembre 2026
    // « À démêler » : une puce de plus dans la rangée des étapes (animations semblables ou contradictoires, Le Fanion)
    // « À démêler » ne paraît que s’il y a quelque chose à démêler (Francois, 12 décembre 2026)
    const avecDemeler = (!etat.app || etat.app === "fanion") && (groupesOuverts().length > 0 || AN.etape === "demeler"), ETAPES_BASE = ONGLETS_ANIM, ETAPES = avecDemeler ? [...ETAPES_BASE, ["demeler", "À démêler"]] : ETAPES_BASE;
    if (AN.etape === "demeler") return titre + ongletsEtapes("anim", AN, ETAPES, (k) => k === "demeler" ? nbDem : de(k).length + (HORS[k] ? horsParcours(HORS[k]).length : 0)) + sectionDemeler();
    if (!DEM.charge && !DEM.en) setTimeout(chargerDemeler, 0);
    else if (DEM.charge && !DEM.verifEn) setTimeout(verifierRecus, 0); // nouvelles arrivées pendant que la console est ouverte
    if (AN.etape === "a_produire") AN.etape = "creation";
    if (!AN.etape) AN.etape = ["recue", "produite", "creation", "idee"].find((k) => de(k).length) || "idee";
    // Classées par app, l’app sous chaque titre (Francois, 12 décembre 2026)
    // Page des publiées : des pastilles d’app (Toutes, puis chaque app qui a une animation publiée) au lieu du menu des sections (Francois, 16 décembre 2026)
    const toutesPub = biblio ? de("publiee") : [], appsPub = [...new Set(toutesPub.map((x) => x.app).filter(Boolean))].sort((a, b) => (nomApp[a] || a).localeCompare(nomApp[b] || b, "fr"));
    const appPub = appsPub.includes(etat.biblioApp) ? etat.biblioApp : "";
    const pastillesPub = biblio ? `<div class="filtres" role="group" aria-label="App">${[["", "Tout", toutesPub.length], ...appsPub.map((k) => [k, nomApp[k] || k, toutesPub.filter((x) => x.app === k).length])]
      .map(([k, m, n]) => `<button class="filtre" type="button" data-biblio-app="${esc(k)}" aria-pressed="${appPub === k}">${k ? mini(k) : ""}${esc(m)} (${n})</button>`).join("")}</div>` : "";
    const items = de(AN.etape).filter((x) => !biblio || !appPub || x.app === appPub).slice().sort((a, b) => (nomApp[a.app] || a.app || "").localeCompare(nomApp[b.app] || b.app || "", "fr")), ouverte = AN.id && siennes.find((x) => x.id === AN.id);
    AN.file = items.map((x) => x.id);
    if (ouverte) return titre + `<div class="ee-fiche">${teteFiche("anim", items, AN.id)}${ficheIdeeAnim(ouverte, c, "") /* plus de « Déplacer vers… » : seulement les gestes de l’étape (Francois, 12 décembre 2026) */}</div>`;
    const apps = [...new Set(siennes.map((x) => x.app))], plusieurs = apps.length > 1;
    const nb = (k) => k === "demeler" ? nbDem : de(k).length + (HORS[k] ? horsParcours(HORS[k]).length : 0);
    const ajout = AN.ajout && ecrire ? `<form class="invite idanim" id="f-idanim" data-app="${esc(etat.app || "fanion")}"><label>Idée<input id="in-ia-titre" required maxlength="200" placeholder="ex. Le coup d’approche roulé"></label>
      <label>App<select id="in-ia-app"><option value="">Philippe choisit</option>${APPS_TROUV.filter((k) => k !== "holdingai").map((k) => `<option value="${k}">${esc(nomApp[k] || k)}</option>`).join("")}</select></label>
      <label>Section<select id="in-ia-section"><option value="">À choisir</option>${SECTIONS_ANIM.map((x) => `<option>${x}</option>`).join("")}</select></label>
      <label class="large">Ce qu’elle doit montrer (facultatif)<input id="in-ia-desc" maxlength="4000" placeholder="Une phrase : le geste, la règle ou la situation"></label>
      <div class="gestes"><button class="btn" type="submit">Ajouter</button><button class="lien" type="button" data-an-ajout="fermer">Annuler</button></div></form>${blocPhilippe()}` : "";
    const milieu = (x) => { const an = animDe(x);
      return x.etape === "recue" ? verifRecue(x) : x.etape === "creation" ? ((etat.iaTexte || {})[x.id] ? "L’IA écrit le texte…" : x.scenario ? "Texte écrit" : `<span class="manque">Texte à écrire</span>`)
        : x.etape === "publiee" ? (an && an.cle && demandeOuverte(c, an.cle) ? "Nouvelle version en préparation" : "") : x.etape === "a_produire" ? (x.note ? "Modifications demandées" : "À fabriquer") : ["produite", "en_attente"].includes(x.etape) ? (an && an.apercu_url ? "Aperçu prêt" : `<span class="manque">Aucune animation rattachée</span>`) : ""; };
    const lot = AN.etape === "publiee" ? null : [["idee", "Banque"], ["creation", "Création"], ["ecartee", "Écartée"]].filter(([k]) => k !== AN.etape);
    // Les boutons de l’étape sur chaque ligne, comme dans Contenu › Apps (Francois, 13 décembre 2026); « Voir la fiche » reste pour lire et demander des changements
    const gestesLigne = (x) => { const an = animDe(x), ecrit = (etat.iaTexte || {})[x.id];
      if (x.etape === "recue") return btnIa(x, "idee", "Banque") + btnIa(x, "creation", "Créer", true) + btnIa(x, "ecartee", "Écarter", true);
      if (x.etape === "idee") return btnIa(x, "creation", "Créer") + btnIa(x, "ecartee", "Écarter", true);
      if (x.etape === "creation") return ecrit ? "" : x.scenario ? btnIa(x, "a_produire", "Produire") + btnIa(x, "idee", "Remettre", true) + btnIa(x, "ecartee", "Écarter", true) : `<button class="btn" data-ia-texte="${esc(x.id)}">Écrire</button>` + btnIa(x, "idee", "Remettre", true);
      if (x.etape === "produite" || x.etape === "en_attente") return an && an.apercu_url ? btnApercu(an) + btnIa(x, "publiee", "Publier") + btnIa(x, "creation", "Retourner", true) + btnIa(x, "ecartee", "Écarter", true) : btnIa(x, "ecartee", "Écarter", true);
      // Page des publiées : « Aperçu » ouvre une fenêtre (texte + animation) et remplace « Voir la fiche »; « Annuler » la renvoie à la banque (Francois, 16 décembre 2026)
      if (x.etape === "publiee" && biblio) return `<button class="btn pale" type="button" data-an-apercu="${esc(x.id)}">Revoir</button>` + (nonRetirable(x) ? "" : btnIa(x, "idee", "Annuler", true));
      if (x.etape === "publiee") return btnApercu(an) + (nonRetirable(x) ? "" : btnIa(x, "idee", "Renvoyer à la banque", true)); // au lieu d’« Écarter » (Francois, 16 décembre 2026)
      if (x.etape === "ecartee") return btnIa(x, "idee", "Remettre", true);
      return ""; };
    const filtres = plusieurs ? ["App", apps.map((a) => [a, nomApp[a] || a])] : etat.app && etat.app !== "fanion" ? null /* types du Fanion seulement (Francois, 16 décembre 2026) */ : ["Section", [...SECTIONS_ANIM.map((x) => [x, x]), ["-", "Sans type"]]]; // « Sans type » (Francois, 16 décembre 2026)
    const deplacees = (etat.trouv || []).filter((x) => x.destination === "animation");
    const trouv = AN.etape === "idee" && (!etat.app || etat.app === "fanion") ? `<details class="plus"${deplacees.some(trouvActive) ? " open" : ""}><summary>Trouvaille déplacée ici${etat.trouv ? ` (${deplacees.length})` : ""}</summary>${trouvaillesVers("animation", "Aucune trouvaille déplacée ici pour l’instant.")}</details>` : "";
    return titre + (biblio ? "" : ongletsEtapes("anim", AN, ETAPES, nb)) + `<section class="section">${biblio ? pastillesPub : ajout}` /* plus de paragraphe d’explication sous les étapes (Francois, 12 décembre 2026) */ +
      listeEtapes({ cle: "anim", sansFiche: biblio, items, options: versAnim, lot, gestes: gestesLigne, mots: ["animation cochée", "animations cochées"], suite: AN.etape === "recue" ? ["idee", "Banque"] : AN.etape === "idee" ? ["creation", "Créer"] : null, filtres, valeur: (x) => plusieurs ? x.app : SECTIONS_ANIM.includes(x.section) ? x.section : "-", vide: "Aucune animation ici.", ...(biblio ? { filtres: null } : {}),
        ligne: (x) => [x.titre, [nomApp[x.app] || x.app, x.section, SOURCES_ANIM[x.source], `${ETAPES_ANIM[x.etape] || ""} ${x.etape === "recue" ? moment(x.cree_le) : jour(x.etape_le)}`].filter(Boolean).join(" · "), milieu(x)] }) + trouv + `</section>` +
      (HORS[AN.etape] && horsParcours(HORS[AN.etape]).length ? `<section class="section">${liste(horsParcours(HORS[AN.etape]).map((a) => ficheAnimation(a, AN.etape === "produite")), "")}</section>` : "");
  }
  // ---------- Contenu › Textes : les mêmes étapes (10 décembre 2026). Un texte est une trouvaille déplacée ici (Communication › Trouvaille) ou une idée
  // ajoutée à la main; la console ne l’envoie nulle part : « Publiés » veut dire qu’on l’a mis soi-même dans l’app ou sur le site.
  // Francois, 12 décembre 2026 : la console n’écrit pas les textes, c’est le menu vers l’app. Reçus → Banque → Vers l’app (étape « publie » dans la base).
  // Les anciennes étapes Création, Produits et En attente s’affichent dans la Banque, sans rien changer dans la base.
  // Francois, 13 décembre 2026 : les mêmes 6 étapes qu’Animations reviennent (Reçus, Banque, Création, Produits, Publiés, Écartés).
  const ONGLETS_TEXTE = [["recu", "1. Reçu"], ["banque", "2. Banque"], ["creation", "3. Création"], ["produit", "4. Produit"], ["publie", "5. Publié"], ["ecarte", "Écarté"]];
  const AIDE_TEXTE = { recu: "Les trouvailles déplacées ici (Communication › Trouvaille) et les idées ajoutées à la main. On les écarte ou on les met dans la banque.",
    banque: "Les textes qu’on veut écrire un jour.", creation: "En écriture : ouvrez la fiche pour écrire le texte et le garder.", produit: "Le texte est prêt : relisez-le, copiez-le, puis déplacez-le dans « Publié » une fois en ligne.",
    publie: "Les textes mis en ligne. La console ne publie pas elle-même : c’est un suivi.", attente: "Textes gardés pour plus tard.", ecarte: "Idées qu’on ne veut pas écrire." };
  const etapeTexte = (x) => { const e = x.etape || (x.statut === "utilisee" ? "publie" : x.statut === "ecartee" ? "ecarte" : "recu"); return e === "attente" ? "banque" : e; };
  const versTexte = (x) => ONGLETS_TEXTE.filter(([k]) => k !== etapeTexte(x));
  async function deplacerTextes(ids, etape) {
    const xs = ids.map((id) => (etat.trouv || []).find((y) => y.id === id)).filter((x) => x && etapeTexte(x) !== etape); if (!xs.length) return false;
    if (etape === "ecarte" && xs.length > 1 && !(await confirmer({ titre: `Écarter ${xs.length} textes ?`, texte: "Vous pourrez les remettre depuis « Écarté ».", bouton: "Écarter" }))) return false;
    try { for (const x of xs) Object.assign(x, (await appel({ action: "trouvaille.texte", id: x.id, etape })).texte); }
    catch (err) { toast(err.message, true); return false; }
    toast(xs.length === 1 ? `« ${xs[0].titre || "Texte"} » est dans « ${nomOnglet(ONGLETS_TEXTE, etape)} ».` : `${xs.length} textes déplacés dans « ${nomOnglet(ONGLETS_TEXTE, etape)} ».`);
    return true;
  }
  async function gesteTexte(b, g) {
    const x = (etat.trouv || []).find((y) => y.id === b.dataset.id); if (!x) return;
    if (g === "texte-effacer") {
      if (!(await confirmer({ titre: "Effacer ce texte ?", texte: `« ${x.titre} » sera effacé. On ne peut pas revenir en arrière.`, bouton: "Effacer" }))) return;
      b.disabled = true;
      try { await appel({ action: "trouvaille.supprimer", id: x.id }); etat.trouv = etat.trouv.filter((y) => y.id !== x.id); TX.id = null; rendre(); toast("Texte effacé."); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    const champ = document.getElementById("tx-contenu"), contenu = champ ? champ.value.trim() : "";
    if (b.dataset.k && !contenu) { if (champ) champ.focus(); return toast("Écrivez d’abord le texte.", true); }
    b.disabled = true;
    try { Object.assign(x, (await appel({ action: "trouvaille.texte", id: x.id, contenu, ...(b.dataset.k ? { etape: b.dataset.k } : {}) })).texte); rendre(); toast(b.dataset.k ? `« ${x.titre} » est dans « Produit ».` : "Texte gardé."); }
    catch (err) { b.disabled = false; toast(err.message, true); }
  }
  function vueTextes() {
    const ecrire = etat.role !== "lecture"; // bouton d’ajout en haut à droite, formulaire sur demande (Francois, 12 décembre 2026)
    const titre = `<div class="titre-ligne"><h2 class="detail-titre">Texte</h2>${ecrire && !TX.ajout ? `<button class="btn" type="button" data-tx-ajout="ouvrir">Ajouter</button>` : ""}</div>`;
    if (etat.trouv === undefined) { chargerTrouvailles(); return titre + `<p class="charge">Lecture des textes…</p>`; }
    if (etat.trouvErreur) return titre + `<div class="bandeau">Les textes n’ont pas pu être lus : ${esc(etat.trouvErreur)}.</div>`;
    const tous = etat.trouv.filter((x) => x.destination === "texte" && (!etat.app || x.app === etat.app)), de = (k) => tous.filter((x) => etapeTexte(x) === k); // dans une app : ses textes seulement (16 décembre 2026)
    if (!ONGLETS_TEXTE.some(([k]) => k === TX.etape)) TX.etape = "";
    if (!TX.etape) TX.etape = ["recu", "banque"].find((k) => de(k).length) || "recu";
    const items = de(TX.etape), x = TX.id && tous.find((y) => y.id === TX.id); TX.file = items.map((y) => y.id);
    if (x) {
      const k = etapeTexte(x), ecrit = ecrire && (k === "creation" || k === "produit"), g = (geste, mot, cls, extra = "") => `<button class="${cls}" type="button" data-ee="texte" data-geste="${geste}" data-id="${esc(x.id)}" ${extra}>${mot}</button>`;
      const app = `<label class="choix-app">App <select data-trouv-app="${esc(x.id)}">${[...APPS_TROUV, "aclasser"].map((a) => `<option value="${a}" ${x.app === a ? "selected" : ""}>${esc(nomApp[a] || a)}</option>`).join("")}</select></label>`;
      const champ = ecrit ? `<label class="anim-note">Le texte<textarea id="tx-contenu" rows="10" maxlength="20000" placeholder="Écrivez le texte ici">${esc(x.contenu || "")}</textarea></label>` : x.contenu ? `<div class="scenario">${esc(x.contenu).replace(/\n/g, "<br>")}</div>` : "";
      const gestes = (ecrit ? (k === "creation" ? g("texte-garder", "Garder", "btn", 'data-k="produit"') : "") + g("texte-garder", "Garder", "btn pale") : "") + ({ recu: g("texte-vers", "Banque", "btn", 'data-k="banque"') + g("texte-vers", "Écarter", "btn pale", 'data-k="ecarte"'),
        banque: g("texte-vers", "Créer", "btn", 'data-k="creation"') + g("texte-vers", "Écarter", "btn pale", 'data-k="ecarte"'),
        creation: g("texte-vers", "Remettre", "lien", 'data-k="banque"'),
        produit: g("texte-vers", "Publié", "btn", 'data-k="publie"') + g("texte-vers", "Remettre", "btn pale", 'data-k="creation"'),
        publie: g("texte-vers", "Remettre", "btn pale", 'data-k="produit"'), ecarte: g("texte-vers", "Remettre", "btn pale", 'data-k="recu"') }[k] || "") + app + g("texte-effacer", "Effacer", "lien");
      return titre + `<div class="ee-fiche">${teteFiche("texte", items, x.id)}${ficheTrouvaille(x, { tampon: nomOnglet(ONGLETS_TEXTE, k), corps: champ, gestes: ecrire ? gestes : "" })}</div>`;
    }
    const apps = [...new Set(tous.map((y) => y.app))];
    const ajout = TX.ajout && ecrire ? `<form class="invite idanim" id="f-texte"><label>Idée de texte<input id="in-tx-titre" required maxlength="200" placeholder="ex. Comment jouer un neuf trous"></label>
      <label>App<select id="in-tx-app">${[...APPS_TROUV, "aclasser"].map((a) => `<option value="${a}" ${a === (etat.app || "fanion") ? "selected" : ""}>${esc(nomApp[a] || a)}</option>`).join("")}</select></label>
      <label class="large">Ce qu’il doit dire (facultatif)<input id="in-tx-desc" maxlength="4000"></label><div class="gestes"><button class="btn" type="submit">Ajouter</button><button class="lien" type="button" data-tx-ajout="fermer">Annuler</button></div></form>` : "";
    const lot = [["recu", "Reçu"], ["banque", "Banque"], ["creation", "Création"], ["produit", "Produit"], ["publie", "Publié"], ["ecarte", "Écarté"]].filter(([k]) => k !== TX.etape);
    return titre + ongletsEtapes("texte", TX, ONGLETS_TEXTE, (k) => de(k).length) + `<section class="section">${ajout}` + /* plus de paragraphe d’explication (Francois, 12 décembre 2026) */
      listeEtapes({ cle: "texte", items, options: versTexte, lot, mots: ["texte coché", "textes cochés"], suite: TX.etape === "recu" ? ["banque", "Banque"] : TX.etape === "banque" ? ["creation", "Créer"] : TX.etape === "produit" ? ["publie", "Publié"] : null,
        filtres: apps.length > 1 ? ["App", apps.map((a) => [a, nomApp[a] || a])] : null, valeur: (y) => y.app, vide: "Aucun texte ici.",
        ligne: (y) => [y.titre || "Trouvaille", `${nomApp[y.app] || y.app} · ${moment(y.cree)}`, ""] }) + `</section>`;
  }
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-texte") return; e.preventDefault();
    const bt = e.target.querySelector("button"), titre = document.getElementById("in-tx-titre").value.trim(); if (!titre) return;
    bt.disabled = true;
    try { const r = await appel({ action: "trouvaille.texte_ajouter", titre, app: document.getElementById("in-tx-app").value, texte: document.getElementById("in-tx-desc").value.trim() });
      etat.trouv = [r.texte, ...(etat.trouv || [])]; TX.ajout = false; rendre(); toast(`« ${titre} » ajouté aux reçus.`); }
    catch (err) { bt.disabled = false; toast(err.message, true); }
  });
  // ---------- Contenu › Apps (11 décembre 2026, demande de Francois) : noter une idée d’app et suivre son étape.
  // Rangées avec les trouvailles (app « nouvelle »). Une fois liée à une vraie app, son état se lit dans Applications : jamais deux vérités.
  const NA = { etape: "", ouvert: "", devenue: "", app: {}, enCours: "", dernier: "", ajout: false };
  // Contenu › Apps (Francois, 12 décembre 2026) : aussi les idées pour une app actuelle (app = la clé, destination « amelioration »)
  const ideeApp = (x) => x.app !== "nouvelle" && x.destination === "amelioration";
  // Francois, 13 décembre 2026 : Reçu, À l’étude, Déplacées, Écartées. Reçu → À l’étude ou Écarter; À l’étude → Vers une app, Nouvelle app ou Écarter.
  const ETAPES_NOUV = [["recu", "Reçu"], ["banque", "À l’étude"], ["creation", "En construction"], ["produit", "En bêta"], ["ecarte", "Écartée"]];
  const ONGLETS_NOUV = [["recu", "Reçu"], ["banque", "À l’étude"], ["envoyee", "Déplacée"], ["ecarte", "Écartée"], ["creation", "En construction"], ["produit", "En bêta"], ["app", "Devenue une app"]];
  const envoiNouv = (x) => { const m = /^envoye:(idee|texte|animation):([a-z]+)$/.exec(x.contenu || ""); return m && { sorte: m[1], app: m[2] }; };
  const refNouv = (x) => `Vient de Nouvelles apps · réf. ${String(x.id).slice(0, 8)}`;
  const copieNouv = (x) => { const v = envoiNouv(x); return !v ? null : v.sorte === "animation" ? ((etat.d.compte || {}).idees_animation || []).find((y) => y.source_detail === refNouv(x) && y.etape !== "ecartee") : (etat.trouv || []).find((y) => y.origine === x.id); };
  const lienNouv = (x) => { const k = (/^app:([a-z]+)$/.exec(x.contenu || "") || [])[1]; return k && APPS.some(([a]) => a === k) ? k : ""; };
  const ongletNouv = (x) => ONGLETS_NOUV.find(([k]) => k === (lienNouv(x) ? "app" : envoiNouv(x) ? "envoyee" : x.etape)) || ONGLETS_NOUV[0];
  function vueNouvelles(d, dansIdees) {
    const ecrire = etat.role !== "lecture";
    const titre = `<div class="titre-ligne">${dansIdees ? "<span></span>" : `<h2 class="detail-titre">App</h2>`}${ecrire && !NA.ajout ? `<button class="btn" type="button" data-na-ajout="ouvrir">Ajouter</button>` : ""}</div>`;
    if (etat.trouv === undefined) { if (!etat.trouvEnCours) setTimeout(chargerTrouvailles, 0); return titre + `<p class="charge">Lecture des idées…</p>`; }
    if (etat.trouvErreur) return titre + `<div class="bandeau">Les idées n’ont pas pu être lues : ${esc(etat.trouvErreur)}.</div>`;
    const tous = etat.trouv.filter((x) => x.app === "nouvelle" || ideeApp(x)), de = (k) => tous.filter((x) => ongletNouv(x)[0] === k), statut = statutsApps(d);
    // « En construction », « En bêta » et « Écartées » retirés (Francois, 12 décembre 2026); ils reparaissent seulement s’ils contiennent une idée
    const onglets = ONGLETS_NOUV.filter(([k]) => ["recu", "banque", "envoyee", "ecarte"].includes(k) || de(k).length);
    if (!onglets.some(([k]) => k === NA.etape)) NA.etape = (onglets.find(([k]) => !["ecarte", "envoyee"].includes(k) && de(k).length) || onglets[0])[0];
    const btn = (x, geste, mot, cls, plus = "") => `<button class="${cls}" type="button" data-nouv="${geste}" data-id="${esc(x.id)}"${plus} ${NA.enCours ? "disabled" : ""}>${mot}</button>`;
    const envoi = (x) => { const app = NA.app[x.id] || (ideeApp(x) ? x.app : "");
      return `<div class="preuve vg-suite">
        <label class="choix-app">Déplacer vers <select data-nouv-app="${esc(x.id)}"><option value="">Choisir</option>${appsTriees().map(([a, m]) => `<option value="${a}" ${a === app ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
        <div class="gestes">${btn(x, "envoyer", "Déplacer", "btn", ` data-sorte="idee" ${app ? "" : "disabled"}`)}${app ? `<span class="note">ou en faire</span>` + btn(x, "envoyer", "Texte", "btn pale", ` data-sorte="texte"`) + (APPS_ANIMEES.includes(app) && (d.compte || {}).idees_animation ? btn(x, "envoyer", "Animation", "btn pale", ` data-sorte="animation"`) : "") : ""}${btn(x, "fermer", "Fermer", "lien")}</div></div>`; };
    const partie = (x) => { const v = envoiNouv(x), y = copieNouv(x), lieu = { idee: "Communication › Trouvaille", texte: "Contenu › Texte", animation: "Le Fanion › Opération › Animation" }[v.sorte];
      return `<article class="fiche"><div class="tete"><span class="tampon neutre">Déplacée vers ${esc(versApp(v.app))}</span><span>${esc(moment(x.cree))}</span></div><h3 class="objet">${esc(x.titre)}</h3>${x.texte ? `<details><summary>Lire la suite</summary><p class="lettre">${esc(x.texte)}</p></details>` : ""}
        <p class="note">${y ? `Dans ${lieu}.` : `Elle n’est plus dans ${lieu}.`}</p><div class="gestes">${y ? btn(x, "voir", "Voir", "btn") : ""}${ecrire ? btn(x, "annuler", "Annuler le déplacement", "lien") : ""}</div></article>`; };
    const recus = [...((d.retour || {}).idees || []).filter((i) => lieuIdee(i) === "nouvelle").map(ficheIdee), ...((d.compte || {}).avis_testeurs || []).filter((a) => lieuTesteur(a) === "nouvelle").map(ficheAvisTesteur)];
    const messages = recus.length ? section("Message déplacé ici", dansIdees ? "La personne qui a écrit n’est pas avisée." : "Ils restent aussi dans Communication, sous « Nouvelle app ». La personne qui a écrit n’est pas avisée.", liste(recus, "")) : "";
    const dernier = tous.find((x) => x.id === NA.dernier && envoiNouv(x));
    // Les gestes selon l’étape (Francois, 13 décembre 2026) : plus de liste « Étape » ni d’« Effacer » avant « Écartées »
    const etapeBtn = (x, e, mot, cls) => `<button class="${cls}" type="button" data-nouv="etape" data-e="${e}" data-id="${esc(x.id)}" ${NA.enCours ? "disabled" : ""}>${mot}</button>`;
    const gestesNouv = (x, ia) => { const e = ongletNouv(x)[0];
      if (e === "recu") return etapeBtn(x, "banque", "À l’étude", "btn") + etapeBtn(x, "ecarte", "Écarter", "btn pale");
      if (e === "banque") return (NA.ouvert === x.id ? "" : btn(x, "ouvrir", "Vers une app", "btn")) + (ia ? btn(x, "nouvelle", "Nouvelle app", "btn pale") : NA.devenue === x.id ? "" : btn(x, "devenue", "Nouvelle app", "btn pale")) + etapeBtn(x, "ecarte", "Écarter", "btn pale");
      if (e === "ecarte") return etapeBtn(x, "recu", "Remettre dans Reçu", "btn pale") + `<button class="lien" type="button" data-nouv-effacer="${esc(x.id)}">Effacer</button>`;
      return etapeBtn(x, "banque", "Remettre à l’étude", "btn pale"); };
    // « Nouvelle app » d’une idée d’app nouvelle : elle est devenue une app de la liste
    const devenue = (x) => `<div class="preuve vg-suite"><label class="choix-app">Devenue l’app <select data-nouv-lien="${esc(x.id)}"><option value="">Choisir</option>${APPS.map(([a, m]) => `<option value="${a}">${esc(m)}</option>`).join("")}</select></label><div class="gestes">${btn(x, "fermer", "Fermer", "lien")}</div></div>`;
    const fiche = (x) => { if (envoiNouv(x)) return partie(x); const ia = ideeApp(x), k = ia ? "" : lienNouv(x), l = (x.liens || [])[0];
      return `<article class="fiche"><div class="tete"><span class="tampon neutre">${k ? MOT_STATUT[statut[k]][0] : esc(ongletNouv(x)[1])}</span><span><b>${ia ? esc(nomApp[x.app] || x.app) : "Nouvelle app"}</b></span>${x.vigie ? `<span>La Vigie</span>` : x.destination !== "amelioration" ? `<span>Trouvaille</span>` : ""}<span>${esc(moment(x.cree))}</span></div>
        <h3 class="objet">${esc(x.titre)}</h3>${x.texte ? `<details><summary>Lire la suite</summary><p class="lettre">${esc(x.texte)}</p></details>` : ""}${l && /^https?:/.test(l.url) ? `<p class="note"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 80))}</a></p>` : ""}${(x.pieces || []).some((p) => p.url && /^image\//.test(p.type)) ? `<div class="images">${x.pieces.filter((p) => p.url && /^image\//.test(p.type) && !p.apercu).map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(p.url)}" alt="${esc(p.nom)}" loading="lazy"></a>`).join("")}</div>` : ""}
        <div class="gestes">${k ? `<button class="btn" type="button" data-aller="${k}">Voir ${esc(nomApp[k])} dans Application</button>` : ""}${!ecrire || k ? "" : gestesNouv(x, ia)}</div>${!ecrire || k ? "" : NA.ouvert === x.id ? envoi(x) : NA.devenue === x.id ? devenue(x) : ""}</article>`; };
    return titre + (dernier ? `<div class="bandeau" role="status">« ${esc(dernier.titre)} » : déplacé vers ${esc(versApp(envoiNouv(dernier).app))}. ${btn(dernier, "voir", "Voir", "lien")} ${btn(dernier, "annuler", "Annuler", "lien")}</div>` : "") + (ecrire && NA.ajout ? `<form class="invite idanim" id="f-nouvelle"><label>Votre idée, en une phrase<input id="in-nouvelle" required maxlength="200" autocomplete="off"></label>
      <label>Pour<select id="in-nouvelle-app"><option value="nouvelle">Une nouvelle app</option>${appsTriees().map(([a, m]) => `<option value="${a}">${esc(m)}</option>`).join("")}</select></label>
      <div class="gestes"><button class="btn" type="submit">Noter</button><button class="lien" type="button" data-na-ajout="fermer">Annuler</button></div></form>` : "") +
      `<div class="tt-etapes" role="group" aria-label="Étape">${onglets.map(([k, m]) => `<button class="filtre" type="button" data-nouv-onglet="${k}" aria-pressed="${NA.etape === k}">${k === "ecarte" ? "Écartée" : m} (${de(k).length})</button>`).join("")}</div>` +
      `<section class="section">${NA.etape === "app" ? `<p class="sous">Leur état vient de la page Applications.</p>` : ""}${liste(de(NA.etape).map(fiche), tous.length ? "Aucune idée à cette étape." : "Aucune idée notée pour l’instant.")}</section>` + messages;
  }
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-nouvelle") return; e.preventDefault();
    const bt = e.target.querySelector("button"), titre = document.getElementById("in-nouvelle").value.trim(), app = document.getElementById("in-nouvelle-app").value || "nouvelle"; if (!titre || bt.disabled) return;
    if (etat.trouv.some((x) => x.app === app && (app === "nouvelle" || ideeApp(x)) && sansAccent(x.titre).trim() === sansAccent(titre))) return toast("Cette idée est déjà notée.", true);
    bt.disabled = true;
    try { const r = await appel({ action: "trouvaille.nouvelle_ajouter", titre, app }); etat.trouv = [r.idee, ...(etat.trouv || [])]; NA.etape = "recu"; NA.ajout = false; rendre(); toast("Idée notée."); }
    catch (err) { bt.disabled = false; toast(err.message, true); }
  });
  $("#page").addEventListener("change", async (e) => {
    const dd = e.target.dataset || {}, id = dd.nouvEtape || dd.nouvLien; if (!id) return;
    const x = (etat.trouv || []).find((y) => y.id === id); if (!x) return;
    e.target.disabled = true;
    try { const r = await appel({ action: "trouvaille.nouvelle", id, ...(dd.nouvEtape ? { etape: e.target.value } : { lien: e.target.value }) }); Object.assign(x, r.idee); toast(`Rangée dans « ${ongletNouv(x)[1]} ».`); }
    catch (err) { toast(err.message, true); }
    rendre();
  });
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-nouv-onglet],[data-nouv-effacer]"); if (!b) return;
    if (b.dataset.nouvOnglet) { NA.dernier = ""; NA.etape = b.dataset.nouvOnglet; return rendre(); }
    const x = (etat.trouv || []).find((y) => y.id === b.dataset.nouvEffacer); if (!x) return;
    if (!(await confirmer({ titre: "Effacer cette idée ?", texte: `« ${x.titre} » sera effacée. On ne peut pas revenir en arrière. Pour la garder sans la faire, choisissez l’étape « Écartée ».`, bouton: "Effacer" }))) return;
    try { await appel({ action: "trouvaille.supprimer", id: x.id }); etat.trouv = etat.trouv.filter((y) => y.id !== x.id); toast("Idée effacée."); }
    catch (err) { toast(err.message, true); }
    rendre();
  });
  async function changerEtapeNouv(x, etape) {
    if (NA.enCours) return;
    if (etape === "ecarte" && !(await confirmer({ titre: "Écarter cette idée ?", texte: `« ${x.titre} » ira dans « Écartée ». Vous pourrez la remettre dans Reçu.`, bouton: "Écarter" }))) return;
    NA.enCours = x.id; rendre();
    try { Object.assign(x, (await appel({ action: "trouvaille.nouvelle", id: x.id, etape })).idee); toast(`« ${x.titre} » : ${ongletNouv(x)[1]}.`); }
    catch (err) { toast(err.message, true); }
    finally { NA.enCours = ""; NA.ouvert = ""; NA.devenue = ""; rendre(); }
  }
  // « Nouvelle app » d’une idée pour une app actuelle : elle devient une idée de nouvelle app, à l’étude
  async function versNouvelleApp(x) {
    if (NA.enCours) return;
    NA.enCours = x.id; rendre();
    try { await appel({ action: "trouvaille.app", id: x.id, app: "nouvelle" }); x.app = "nouvelle"; toast(`« ${x.titre} » : idée de nouvelle app.`); }
    catch (err) { toast(err.message, true); }
    finally { NA.enCours = ""; rendre(); }
  }
  // « Déplacer » une idée notée ici : c’est une idée pour une app qui existe déjà (à ne pas confondre avec « Devenue l’app »)
  async function envoyerNouv(x, sorte) {
    const app = NA.app[x.id] || (ideeApp(x) ? x.app : ""); if (!app || NA.enCours) return;
    NA.enCours = x.id; rendre();
    try {
      const r = await appel({ action: "trouvaille.nouvelle_envoyer", id: x.id, sorte, app });
      x.contenu = r.contenu;
      const v = envoiNouv(x);
      if (v && v.sorte === "animation") {
        try {
          const y = await animationDepuis(v.app, refNouv(x), x.titre, ["Vient de Nouvelles apps.", x.texte, ((x.liens || [])[0] || {}).url]);
          if (y.etape === "ecartee") Object.assign(y, (await pontApp("compte", { action: "idee_animation_etape", id: y.id, etape: "idee" })).idee);
        } catch (err) { x.contenu = (await appel({ action: "trouvaille.nouvelle_annuler", id: x.id })).contenu; throw err; }
      }
      if (r.copie) etat.trouv = [r.copie, ...etat.trouv.filter((y) => y.id !== r.copie.id)];
      if (v) { NA.ouvert = ""; NA.dernier = x.id; toast(`${r.deja ? "Déjà déplacé" : "Déplacé"} vers ${versApp(v.app)}.`); window.scrollTo({ top: 0 }); }
    } catch (err) { toast(err.message, true); }
    finally { NA.enCours = ""; rendre(); }
  }
  async function annulerNouv(x) {
    const v = envoiNouv(x); if (!v || NA.enCours) return;
    NA.enCours = x.id; rendre();
    try {
      if (v.sorte === "animation") {
        const frais = await pontApp("compte", { action: "tout" }); if (frais.idees_animation) etat.d.compte.idees_animation = frais.idees_animation;
        const y = copieNouv(x);
        if (y && !["recue", "idee"].includes(y.etape)) throw new Error("L’app a déjà commencé à traiter cette idée : elle y reste.");
        if (y) Object.assign(y, (await pontApp("compte", { action: "idee_animation_etape", id: y.id, etape: "ecartee" })).idee);
      }
      x.contenu = (await appel({ action: "trouvaille.nouvelle_annuler", id: x.id })).contenu;
      etat.trouv = etat.trouv.filter((y) => y.origine !== x.id);
      NA.dernier = ""; NA.etape = ongletNouv(x)[0]; toast("Annulé : l’idée est revenue dans la liste.");
    } catch (err) { toast(err.message, true); }
    finally { NA.enCours = ""; rendre(); }
  }
  $("#page").addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.nouvApp; if (id) { NA.app[id] = e.target.value; rendre(); } });
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-nouv]"); if (!b) return;
    const x = (etat.trouv || []).find((y) => y.id === b.dataset.id); if (!x) return;
    const g = b.dataset.nouv;
    if (g === "envoyer") return envoyerNouv(x, b.dataset.sorte);
    if (g === "annuler") return annulerNouv(x);
    if (g === "voir") { const y = copieNouv(x); return y && allerSuite(y, envoiNouv(x).sorte); }
    if (g === "etape") return changerEtapeNouv(x, b.dataset.e);
    if (g === "nouvelle") return versNouvelleApp(x);
    NA.dernier = ""; NA.ouvert = g === "ouvrir" ? x.id : ""; NA.devenue = g === "devenue" ? x.id : ""; rendre();
  });
  // ---------- Soutien : Courriels, Idées, Problèmes
  // Infra : les envois des apps (textos et confirmations) et les expéditeurs bloqués, sortis de Messages (Francois, 12 décembre 2026)
  function sectionBloques(d) {
    return ((d.bloques || []).length ? section("Expéditeur bloqué", "Leurs courriels ne sont plus notés dans Communication. Une copie peut encore arriver dans votre boîte personnelle.",
        table([{ t: "Expéditeur" }, { t: "Bloqué" }, { t: "Geste" }], d.bloques.map((x) => [`<span class="nom">${esc(x.adresse.startsWith("@") ? "Tout le domaine " + x.adresse.slice(1) : x.adresse)}</span>`, esc(moment(x.cree)), `<div class="gestes"><button class="lien" data-debloquer="${esc(x.adresse)}">Débloquer</button></div>`]), "")) : "");
  }
  function sectionEnvoisApps() {
    if (!etat.crm && !etat.crmEnCours) { etat.crmEnCours = true; setTimeout(() => crmCharger().finally(() => { etat.crmEnCours = false; if (etat.vue === "infra" || etat.vue === "infra-envois") rendre(); }), 0); }
    const env = envoisCrm(), b = bilanEnvois(env.filter((e) => Date.now() - t(e.cree) < 30 * JOUR));
    return section("Apps", "Les textos envoyés par les apps (Le Fanion d’abord : les invitations), avec la confirmation de l’opérateur. Seuls les 4 derniers chiffres du numéro sont gardés. Les courriels des apps s’ajouteront ici.",
        (!etat.crm ? `<p class="charge">Lecture du journal…</p>` :
          chiffres([[b.total, "textos en 30 jours"], [b.livres, b.livres > 1 ? "livrés" : "livré"], [b.enRoute, "en route (sans confirmation)"], [b.echoues, b.echoues > 1 ? "en échec" : "en échec"]]) +
          (b.essais ? `<p class="note">Plus ${pl(b.essais, "envoi d’essai", "envois d’essai")} (rien n’est parti), marqué${b.essais > 1 ? "s" : ""} « Essai ».</p>` : "") +
          tableEnvois(env, "Aucun envoi noté pour l’instant. Les prochaines invitations du Fanion paraîtront ici.")));
  }
  // Idées : seulement les idées des membres. Trouvailles a sa propre page dans La Vigie; « Idées d’amélioration » est retiré (Francois, 8 décembre 2026)
  function vueSoutienIdees(d) {
    const r = d.retour || { idees: [], sondages: [], nouveautes: [] };
    return vueIdees({ ...d, retour: { ...r, idees: (r.idees || []).filter((x) => x.type !== "question" && x.source !== "beta") } });
  }
  // Bêta : les commentaires des testeurs (Francois, 12 décembre 2026) : avis de vive voix (menu de Philippe) et idées envoyées depuis un bêta
  // ---------- Programme bêta (brief de Francois, pilote Le Fanion du 2 au 9 janvier 2027, reporté le 18 décembre; lot 1, 13 décembre 2026)
  // Missions et profils du pilote : configuration dans le code (version « pilote-1 »), comme le permet le lot 1 du brief.
  const PROFILS_BETA = [["organisateur-gang", "Organisateur de gang"], ["joueur-invite", "Joueur invité"], ["joueur-ligue", "Joueur de ligue ou de club"], ["pro-club", "Pro ou gérant de club"]];
  const AISANCE_BETA = [["a-l-aise", "À l’aise avec le numérique"], ["moyenne", "Moyennement à l’aise"], ["peu-a-l-aise", "Peu à l’aise"]];
  const MISSIONS_BETA = {
    fanion: { version: "pilote-1", organisateur: [["profil", "Complète ton profil"], ["gang", "Prépare ta gang"], ["sortie", "Prépare ta prochaine sortie", "succes"],
      ["jeu", "Choisis le jeu"], ["quatuors", "Forme les quatuors"], ["labo", "Explore le Laboratoire", "facultative"]],
      participant: [["reponse", "Réponds à une invitation", "succes"]] },
  };
  const QUESTIONS_BETA = [["expliquer", "Comment expliquerais-tu l’app à un ami ?"], ["aide", "Qu’est-ce qui t’a le plus aidé ?"], ["hesite", "Où as-tu hésité ou décidé d’arrêter ?"], ["pourquoi", "Pourquoi ?"]];
  const EVENEMENTS_BETA = { invite_sent: "invitation envoyée", invite_delivered: "invitation livrée", invite_failed: "invitation en échec", first_login: "première connexion",
    role_selected: "rôle choisi", video_shown: "vidéo proposée", video_started: "vidéo commencée", video_progress: "vidéo en cours", video_completed: "vidéo terminée",
    video_skipped: "vidéo passée", video_error: "vidéo en erreur", tour_started: "visite commencée", step_viewed: "étape vue", step_completed: "étape réussie",
    step_skipped: "étape passée", tour_paused: "visite en pause", tour_resumed: "visite reprise", tour_completed: "visite terminée", mission_offered: "mission proposée",
    mission_started: "mission commencée", help_requested: "indice demandé", facilitator_help: "aide de l’animateur", mission_deferred: "mission remise à plus tard",
    mission_succeeded: "mission réussie", outing_saved: "partie enregistrée", attendance_confirmed: "présence confirmée", teams_saved: "quatuors enregistrés",
    invitation_confirmed: "invitation confirmée", meaningful_action: "action utile", feedback_submitted: "avis envoyé", survey_answered: "sondage répondu",
    reminder_sent: "relance envoyée", reminder_opened: "relance ouverte", app_error: "erreur de l’app" };
  const BETA = {};
  const nSur = (n, sur) => (sur ? `${n}/${sur} (${Math.round((100 * n) / sur)} %)` : "Non mesurable");
  const quantile = (l, q) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; };
  const dureeBeta = (ms) => ms == null ? "–" : ms < 3600000 ? `${Math.round(ms / 60000)} min` : `${(ms / 3600000).toFixed(1).replace(".", ",")} h`;
  async function chargerBeta(app) {
    BETA[app] = { en: true };
    try { BETA[app] = { d: await pontApp("compte", { action: "beta_programme", app }) }; } catch (e) { BETA[app] = { erreur: e.message }; }
    if (pageApp(etat.vue) && etat.briefOnglet === "programme-beta") rendre();
  }
  // Commentaires du bêta d’une app : de vive voix et par l’ampoule, dans une seule liste (Francois, 16 décembre 2026)
  function commentairesApp(d, k) {
    const voix = ((d.compte || {}).avis_testeurs || []).filter((a) => lieuTesteur(a) === k);
    const plat = ((d.retour || {}).idees || []).filter((x) => x.source === "beta" && (x.type !== "question" || x.origine === "compte") && lieuIdee(x) === k);
    const quand = (x) => t(x.cree_le || x.cree || x.created_at || 0);
    const tous = [...voix.map((a) => ({ x: a, neuf: a.statut === "nouveau", f: ficheAvisTesteur })), ...plat.map((i) => ({ x: i, neuf: i.statut === "recue", f: ficheIdee }))]
      .sort((a, b) => quand(b.x) - quand(a.x));
    const neufs = tous.filter((c) => c.neuf), vus = tous.filter((c) => !c.neuf);
    return section(`Commentaires${tous.length ? ` (${neufs.length} à traiter)` : ""}`, "Ce que les testeurs disent de cette app, de vive voix ou par l’ampoule.",
      liste(neufs.map((c) => c.f(c.x)), "Aucun commentaire à traiter pour cette app.") +
      (vus.length ? `<details class="plus"><summary>Commentaire traité (${vus.length})</summary>${liste(vus.map((c) => c.f(c.x)), "")}</details>` : ""));
  }
  function vueProgrammeBeta(d, k) {
    const ficheApp = (((d.compte || {}).apps) || []).find((a) => cleApp(a.slug) === k);
    if (!ficheApp) return section("Bêta", "", `<p class="vide">Cette app n’est pas encore dans le compte commun : pas de programme bêta.</p>`);
    const app = ficheApp.slug, x = BETA[app], cfg = MISSIONS_BETA[k];
    if (etat.betaApp !== app) { etat.betaApp = app; etat.betaFiltres = {}; etat.betaFiche = null; etat.betaRegler = null; }
    if (!x) setTimeout(() => chargerBeta(app), 0);
    const choixApp = "";
    if (!x || x.en) return `<div class="filtres-beta">${choixApp}</div><p class="charge">Lecture du programme…</p>`;
    if (x.erreur) return `<div class="filtres-beta">${choixApp}</div><p class="vide alerte">Données indisponibles : ${esc(x.erreur)}</p>`;
    // Profil, aisance, cohorte et campagne : lus sur la fiche CRM de chaque testeur (Francois, 16 décembre 2026)
    if (!etat.crm && !etat.crmEnCours) { etat.crmEnCours = true; setTimeout(() => crmCharger().finally(() => { etat.crmEnCours = false; }), 0); }
    const gens = gensCrm(), TS = x.d.testeurs.map((tt) => ({ ...tt, ...profilDuCode(tt.code, tt, gens) }));
    etat.betaFiltres = {}; // filtres retirés de l’onglet Bêta (Francois, 16 décembre 2026)
    const D = x.d, F = etat.betaFiltres, vals = (k) => [...new Set(TS.map((t) => t[k]).filter(Boolean))].sort();
    const sel = (k, mot, l) => `<label>${mot}<select data-beta-choix="${k}"><option value="">Tous</option>${l.map(([v, m]) => `<option value="${esc(v)}"${F[k] === v ? " selected" : ""}>${esc(m)}</option>`).join("")}</select></label>`;
    const nomProfil = (v) => (PROFILS_BETA.find(([k]) => k === v) || [v, v || "–"])[1], nomAisance = (v) => (AISANCE_BETA.find(([k]) => k === v) || [v, v || "–"])[1];
    const filtres = `<div class="filtres-beta">${choixApp}${sel("campagne", "Campagne", vals("campagne").map((v) => [v, v]))}${sel("cohorte", "Cohorte", vals("cohorte").map((v) => [v, v]))}` +
      `${sel("profil", "Profil", PROFILS_BETA)}${sel("aisance", "Aisance", AISANCE_BETA)}${sel("role", "Rôle", [["organisateur", "Organisateur"], ["participant", "Participant"]])}</div>`;
    // Les testeurs retenus : ni internes, ni hors des filtres. Les événements du mode pratique restent à part.
    const internes = TS.filter((t) => t.interne).length;
    const parCode = new Map(), evs = D.evenements.filter((e) => e.mode !== "pratique");
    for (const e of evs) { if (!parCode.has(e.code)) parCode.set(e.code, []); parCode.get(e.code).push(e); }
    const roleDe = (c) => { const l = parCode.get(c) || []; const r = [...l].reverse().find((e) => e.role); return r ? r.role : (TS.find((t) => t.code === c) || {}).profil === "joueur-invite" ? "participant" : "organisateur"; };
    if (!cfg && !D.testeurs.some((tt) => tt.app === app) && !D.evenements.length) return section("Bêta", "", `<p class="vide">Pas de programme bêta pour ${esc(nomApp[k] || k)} pour l’instant. Il paraîtra ici quand l’app aura des missions et des codes testeur à son nom.</p>`);
    const T = TS.filter((t) => !t.interne && ["campagne", "cohorte", "profil", "aisance"].every((k) => !F[k] || t[k] === F[k]) && (!F.role || roleDe(t.code) === F.role));
    const codes = new Set(T.map((t) => t.code)), a = (nom, c) => (parCode.get(c) || []).filter((e) => e.nom === nom);
    const entres = T.filter((t) => t.utilise_le || a("first_login", t.code).length);
    const avec = (nom, m) => [...codes].filter((c) => (parCode.get(c) || []).some((e) => e.nom === nom && (!m || e.mission === m)));
    // Par mission : commencée, réussie seule ou avec aide (indice ou animateur avant la première réussite), remise, jamais commencée
    const lignesMission = (role) => (cfg ? cfg[role] : []).map(([m, mot, sorte]) => {
      const debut = [...codes].filter((c) => (parCode.get(c) || []).some((e) => e.mission === m && ["mission_started", "mission_succeeded", "help_requested"].includes(e.nom)));
      const exposes = avec("mission_offered", m), jamais = exposes.filter((c) => !debut.includes(c));
      let seuls = 0, aides = 0, inconnue = 0;
      for (const c of debut) {
        const l = parCode.get(c), ok = l.find((e) => e.nom === "mission_succeeded" && e.mission === m); if (!ok) continue;
        const aide = l.some((e) => e.mission === m && ["help_requested", "facilitator_help"].includes(e.nom) && t(e.le) <= t(ok.le));
        if (aide) aides++; else seuls++;
      }
      const demandes = debut.filter((c) => parCode.get(c).some((e) => e.mission === m && e.nom === "help_requested")).length;
      const remises = debut.filter((c) => parCode.get(c).some((e) => e.mission === m && e.nom === "mission_deferred")).length;
      return [`${esc(mot)}${sorte === "succes" ? ` <span class="tampon">Premier succès</span>` : sorte === "facultative" ? ` <small>facultative</small>` : ""}`,
        nSur(debut.length, codes.size), nSur(seuls + aides, debut.length), nSur(seuls, debut.length), nSur(aides, debut.length), nSur(demandes, debut.length), nSur(remises, debut.length), String(jamais.length)];
    });
    // Premier succès réel : temps écoulé entre la première connexion et la réussite (pas encore le temps actif)
    const temps = [], succesM = cfg ? [...cfg.organisateur, ...cfg.participant].filter(([, , s]) => s === "succes").map(([m]) => m) : [];
    let seuls24 = 0, admissibles = 0;
    for (const c of codes) {
      const l = parCode.get(c) || [], login = l.find((e) => e.nom === "first_login"), ok = l.find((e) => e.nom === "mission_succeeded" && succesM.includes(e.mission));
      if (login && Date.now() - t(login.le) >= JOUR) { admissibles++; if (ok && t(ok.le) - t(login.le) <= JOUR && !l.some((e) => ["help_requested", "facilitator_help"].includes(e.nom) && e.mission === ok.mission && t(e.le) <= t(ok.le))) seuls24++; }
      if (login && ok) temps.push(t(ok.le) - t(login.le));
    }
    const vid = (n) => avec(n).length, tour = (n) => avec(n).length, erreurs = avec("app_error").length;
    const rep = D.reponses.filter((r) => codes.has(r.code)), notes = rep.filter((r) => r.question === "facilite" && r.note);
    const moyenne = notes.length ? (notes.reduce((s, r) => s + r.note, 0) / notes.length).toFixed(1).replace(".", ",") : null;
    const fiche = etat.betaFiche && codes.has(etat.betaFiche) ? etat.betaFiche : null;
    const derniere = (c) => { const l = parCode.get(c) || []; return l.length ? l[l.length - 1] : null; };
    const etatTesteur = (tt) => { const l = parCode.get(tt.code) || [], der = derniere(tt.code);
      if (!tt.utilise_le && !l.length) return "Jamais connecté";
      if (l.some((e) => e.nom === "mission_succeeded" && succesM.includes(e.mission))) return "Premier succès";
      if (der && ["app_error", "help_requested"].includes(der.nom)) return "Bloqué ?";
      return der && Date.now() - t(der.le) > JOUR ? "Interrompu" : "En cours"; };
    const regler = etat.betaRegler && TS.find((tt) => tt.code === etat.betaRegler);
    return /* filtres et note « Lu… » retirés (Francois, 16 décembre 2026) */ (false ? filtres +
      `<p class="note">Lu ${esc(moment(D.lu_le))}. Profil, aisance, cohorte et campagne viennent de la fiche CRM de chaque testeur${etat.crm ? "" : " (lecture du CRM…)"}. ${pl(T.length, "testeur retenu", "testeurs retenus")}${internes ? `, ${pl(internes, "compte interne écarté", "comptes internes écartés")}` : ""}. Les événements du mode pratique sont comptés à part. <button class="lien" type="button" data-beta-geste="relire">Relire</button></p>` : "") +
      section("Vue d’ensemble", "Toujours en nombre sur total. « Non mesurable » quand personne n’est encore concerné.",
        chiffres([[nSur(entres.length, T.length), "sont entrés (code utilisé)"], [nSur(seuls24, admissibles), "premier succès seuls en 24 h"],
          [temps.length ? `${dureeBeta(quantile(temps, 0.5))} · ${dureeBeta(quantile(temps, 0.9))}` : "–", "médiane · 90e percentile jusqu’au premier succès"],
          [nSur(erreurs, entres.length), "ont eu une erreur de l’app"]]) +
        "") + commentairesApp(d, k) + // ligne « Vidéo… » retirée; Commentaires de l’app ici, voix et plateforme ensemble (Francois, 16 décembre 2026)
      (cfg ? section("Mission de l’organisateur", `Parcours ${esc(cfg.version)}. Une réussite après un indice ou l’aide de l’animateur compte comme « avec aide ».`,
          table([{ t: "Mission" }, { t: "Commencée" }, { t: "Réussie en tout" }, { t: "Réussie seule" }, { t: "Réussie avec aide" }, { t: "Indice demandé" }, { t: "Remise à plus tard" }, { t: "Proposée, jamais commencée", n: 1 }], lignesMission("organisateur"), "")) +
        section("Mission du participant", "Les participants sans invitation ne comptent pas tant qu’ils ne peuvent pas agir.",
          table([{ t: "Mission" }, { t: "Commencée" }, { t: "Réussie en tout" }, { t: "Réussie seule" }, { t: "Réussie avec aide" }, { t: "Indice demandé" }, { t: "Remise à plus tard" }, { t: "Proposée, jamais commencée", n: 1 }], lignesMission("participant"), ""))
        : section("Mission", "", `<p class="vide">Aucune mission définie pour cette app pour l’instant.</p>`)) +
      section("Question de sortie", moyenne ? `Facilité : ${moyenne} sur 5 (${pl(notes.length, "note", "notes")}).` : "Aucune note de facilité pour l’instant.",
        QUESTIONS_BETA.map(([q, mot]) => { const l = rep.filter((r) => r.question === q && r.texte);
          return `<h3>${esc(mot)} <small>${pl(l.length, "réponse", "réponses")}</small></h3>${l.length ? `<ul class="beta-reponses">${l.map((r) => `<li>${esc(r.texte)} <small>${esc(r.code)} · ${esc(jour(r.maj))}</small></li>`).join("")}</ul>` : `<p class="vide">Aucune réponse.</p>`}`; }).join("")) +
      section("Testeur", "Le code sert de pseudonyme. Cliquez un code pour voir sa chronologie; « Fiche CRM » pour son profil, son aisance, sa cohorte et sa campagne; « Régler » pour l’écarter des chiffres (compte interne).",
        (regler ? `<form id="f-beta-regler" class="crm-form" data-code="${esc(regler.code)}"><b>Régler ${esc(regler.code)}</b>
          <p class="note">Le profil, l’aisance, la cohorte et la campagne se règlent sur la fiche CRM de la personne. <button class="lien" type="button" data-beta-crm="${esc(regler.code)}">Ouvrir</button></p>
          <label><input type="checkbox" name="interne"${regler.interne ? " checked" : ""}> Compte interne (écarté des chiffres)</label>
          <div class="dlg-actions"><button class="btn" type="submit">Enregistrer</button><button class="lien" type="button" data-beta-geste="fermer">Annuler</button></div></form>` : "") +
        (() => { // Trier (clic sur une colonne) et filtrer la liste, comme les codes de Messages › Bêta (Francois, 14 décembre 2026)
          const BF = etat.bTstF = etat.bTstF || {}, BT = etat.bTstTri = etat.bTstTri || { col: "", sens: 1 };
          const tous = TS.filter((tt) => ["campagne", "cohorte", "profil", "aisance"].every((k) => !F[k] || tt[k] === F[k]));
          const cherche = String(BF.cherche || "").toLowerCase().trim();
          const vus = tous.filter((tt) => (!BF.etat || etatTesteur(tt) === BF.etat) && (!BF.interne || (BF.interne === "oui") === !!tt.interne)
            && (!cherche || [tt.code, tt.cohorte, tt.campagne, nomProfil(tt.profil)].filter(Boolean).join(" ").toLowerCase().includes(cherche)));
          const cles = { code: (tt) => tt.code, profil: (tt) => tt.profil ? nomProfil(tt.profil) : "~", aisance: (tt) => tt.aisance ? nomAisance(tt.aisance) : "~", cohorte: (tt) => tt.cohorte || "~",
            campagne: (tt) => tt.campagne || "~", etat: (tt) => etatTesteur(tt), activite: (tt) => (derniere(tt.code) || {}).le || "" };
          if (BT.col && cles[BT.col]) vus.sort((a, b) => BT.sens * String(cles[BT.col](a)).localeCompare(String(cles[BT.col](b)), "fr", { numeric: true }));
          const opt = (v, mot, cur) => `<option value="${esc(v)}"${cur === v ? " selected" : ""}>${esc(mot)}</option>`;
          const tri = (col, mot) => ({ t: mot, html: `<button class="lien tri-col" type="button" data-btst-tri="${col}" aria-label="Trier par ${esc(mot)}">${esc(mot)}${BT.col === col ? (BT.sens > 0 ? " ▲" : " ▼") : ""}</button>` });
          const etats = [...new Set(tous.map(etatTesteur))].sort((a, b) => a.localeCompare(b, "fr"));
          return `<div class="filtres terr-outils"><input type="search" data-btst-f="cherche" id="btst-cherche" placeholder="Chercher un code, une cohorte ou une campagne" value="${esc(BF.cherche || "")}" aria-label="Chercher un testeur">
            <select data-btst-f="etat" aria-label="État">${opt("", "Tous les états", BF.etat || "")}${etats.map((v) => opt(v, v, BF.etat)).join("")}</select>
            <select data-btst-f="interne" aria-label="Compte interne">${opt("", "Internes ou non", BF.interne || "")}${opt("non", "Sans les internes", BF.interne)}${opt("oui", "Internes seulement", BF.interne)}</select>
            ${vus.length !== tous.length ? `<small>${vus.length} sur ${tous.length}</small> <button class="lien" type="button" data-btst-tri="effacer">Afficher</button>` : ""}</div>` +
        table([tri("code", "Code"), tri("profil", "Profil"), tri("aisance", "Aisance"), tri("cohorte", "Cohorte"), tri("campagne", "Campagne"), tri("etat", "État"), tri("activite", "Dernière activité"), { t: "" }],
          vus.map((tt) => { const der = derniere(tt.code);
            return [`<button class="lien" type="button" data-beta-fiche="${esc(tt.code)}">${esc(tt.code)}</button>${tt.interne ? ` <span class="tampon neutre">Interne</span>` : ""}`,
              esc(nomProfil(tt.profil)), esc(nomAisance(tt.aisance)), esc(tt.cohorte || "–"), esc(tt.campagne || "–"), esc(etatTesteur(tt)),
              der ? `${esc(EVENEMENTS_BETA[der.nom] || der.nom)} <small>${esc(moment(der.le))}</small>` : "–",
              (ficheDuCode(tt.code, gens) ? `<button class="lien" type="button" data-beta-crm="${esc(tt.code)}">CRM</button> ` : etat.role !== "lecture" ? `<button class="lien" type="button" data-beta-crm="${esc(tt.code)}">Créer</button> ` : "") +
              (etat.role !== "lecture" ? `<button class="lien" type="button" data-beta-regler="${esc(tt.code)}">Régler</button>${btnInviter({ ...tt, app: tt.app || app })}` : "")]; }),
          tous.length ? "Aucun testeur ne correspond aux filtres." : "Aucun code testeur pour cette app. Créez-en dans Communication › Bêta."); })()) +
      (fiche ? section(`Chronologie de ${esc(fiche)}`, "Heure de Montréal. Les gestes du mode pratique sont marqués.",
          `<ol class="beta-chrono">${D.evenements.filter((e) => e.code === fiche).map((e) => `<li><small>${esc(moment(e.le))}</small> ${esc(EVENEMENTS_BETA[e.nom] || e.nom)}${e.mission ? ` · ${esc(e.mission)}` : ""}${e.mode === "pratique" ? " · pratique" : ""}${e.source === "console" ? " · noté dans la console" : ""}${e.erreur ? ` · ${esc(e.erreur)}` : ""}</li>`).join("") || "<li>Aucun événement.</li>"}</ol>
          ${cfg && etat.role !== "lecture" ? `<form id="f-beta-aide" class="crm-form" data-code="${esc(fiche)}"><b>Noter une aide de l’animateur</b>
            <label>Mission<select name="mission">${[...cfg.organisateur.map((m) => [m[0], m[1], "organisateur"]), ...cfg.participant.map((m) => [m[0], m[1], "participant"])].map(([m, mot, r]) => `<option value="${m}|${r}">${esc(mot)}</option>`).join("")}</select></label>
            <div class="dlg-actions"><button class="btn" type="submit">Noter</button></div></form>` : ""}`) : "");
  }
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-btst-tri]"); if (!b) return;
    const c = b.dataset.btstTri, T = etat.bTstTri = etat.bTstTri || { col: "", sens: 1 };
    if (c === "effacer") etat.bTstF = {}; else if (T.col === c) T.sens = -T.sens; else { T.col = c; T.sens = c === "activite" ? -1 : 1; }
    rendre(); });
  $("#page").addEventListener("input", (e) => { const f = e.target.closest("[data-btst-f]"); if (!f) return;
    (etat.bTstF = etat.bTstF || {})[f.dataset.btstF] = f.value; const fin = f.selectionEnd; rendre();
    if (f.id === "btst-cherche") { const n = document.getElementById("btst-cherche"); if (n) { n.focus(); try { n.setSelectionRange(fin, fin); } catch {} } } });
  $("#page").addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.betaChoix; if (!k) return;
    if (k === "app") { etat.betaApp = e.target.value; etat.betaFiltres = {}; etat.betaFiche = null; } else etat.betaFiltres = { ...(etat.betaFiltres || {}), [k]: e.target.value };
    rendre();
  });
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-beta-geste],[data-beta-fiche],[data-beta-regler],[data-beta-crm]"); if (!b) return;
    if (b.dataset.betaCrm) { // la fiche CRM du testeur; sans fiche, un nouveau contact avec le code déjà inscrit
      const code = b.dataset.betaCrm, p = ficheDuCode(code);
      etat.vue = "crm"; etat.crmOnglet = "utilisateurs"; etat.crmOrgFiche = null; etat.crmOrgEdition = false; etat.crmImport = null; etat.betaRegler = null;
      etat.crmFiche = p ? p.cle : "nouveau"; etat.crmEdition = !(p && p.contact); etat.crmNouveauCode = p && p.contact ? null : code;
      etat.ajouterHistorique = true; rendre(); window.scrollTo({ top: 0 }); return; }
    if (b.dataset.betaFiche) { etat.betaFiche = etat.betaFiche === b.dataset.betaFiche ? null : b.dataset.betaFiche; return rendre(); }
    if (b.dataset.betaRegler) { etat.betaRegler = b.dataset.betaRegler; return rendre(); }
    if (b.dataset.betaGeste === "fermer") { etat.betaRegler = null; return rendre(); }
    if (b.dataset.betaGeste === "relire") { delete BETA[etat.betaApp]; return rendre(); }
  });
  $("#page").addEventListener("submit", async (e) => {
    const f = e.target; if (f.id !== "f-beta-regler" && f.id !== "f-beta-aide") return;
    e.preventDefault(); const v = (n) => (f.elements[n] || {}).value || "", app = etat.betaApp, bouton = f.querySelector("button[type=submit]"); bouton.disabled = true;
    try {
      if (f.id === "f-beta-regler") {
        const r = await pontApp("compte", { action: "testeur_regler", code: f.dataset.code, ...(() => { const a = ((BETA[app] || {}).d || { testeurs: [] }).testeurs.find((tt) => tt.code === f.dataset.code) || {}; return { profil: a.profil || "", aisance: a.aisance || "", cohorte: a.cohorte || "", campagne: a.campagne || "" }; })(), interne: f.elements.interne.checked });
        if (etat.d && etat.d.compte) etat.d.compte.testeurs = r.testeurs; etat.betaRegler = null; delete BETA[app]; toast("Réglages enregistrés.");
      } else {
        const [mission, role] = v("mission").split("|");
        BETA[app] = { d: await pontApp("compte", { action: "beta_aide", code: f.dataset.code, app, mission, role }) }; toast("Aide de l’animateur notée.");
      }
      rendre();
    } catch (err) { bouton.disabled = false; toast(err.message, true); }
  });
  function vueBeta(d) {
    const r = d.retour || { idees: [] }, F = [["recue", "À lire"], ["etudiee", "À l'étude"], ["prevue", "Prévue"], ["faite", "Faite"], ["non", "Non retenue"], ["tous", "Tout"]];
    const ids = (r.idees || []).filter((x) => x.source === "beta" && (x.type !== "question" || x.origine === "compte")), av = (d.compte || {}).avis_testeurs || [];
    if (!etat.avisIdees) setTimeout(chargerAvisIdees, 0);
    // Titres « Avis » et « Reçus », explications sur toute la largeur (Francois, 15 décembre 2026)
    return `<div class="pleine-largeur">` + ( // trois chiffres du haut retirés (Francois, 12 décembre 2026)
      sectionAvisTesteurs(d.compte || {}, ids) +
      // Les codes testeur reviennent ici (13 décembre 2026) : ils n’étaient plus visibles depuis le retrait de la pastille Testeurs du CRM
      sectionTesteurs(d.compte || {}, personnesCrm(d))) + `</div>`;
  }
  // L'aiguillage des courriels (recus+<code>@letabli.ai), lu dans HoldingAI Compte (console_aiguillage) à l'ouverture de la rubrique.
  // Le journal ne garde que l'expéditeur, l'objet, les apps et le résultat, pendant 90 jours : jamais le contenu du courriel.
  async function chargerAiguillage() {
    if (etat.aiguillageEnCours) return;
    etat.aiguillageEnCours = true;
    try { etat.aiguillage = await pontApp("compte", { action: "aiguillage" }); } catch (e) { etat.aiguillage = { erreur: e.message }; }
    etat.aiguillageEnCours = false;
    if (etat.vue === "infra" || etat.vue === "infra-courriels") rendre(); // la page « Courriel reçu » restait sur « Lecture… » (Francois, 18 décembre 2026)
  }
  const RESULTATS_AIG = { remis: ["", "Remis"], rien: ["neutre", "Rien à faire"], gmail: ["neutre", "Confirmation Gmail"], inconnue: ["attente", "Adresse inconnue"], aucune_app: ["attente", "Aucune app"], echec: ["refus", "Échec"] };
  function vueAiguillage() {
    const a = etat.aiguillage, gris = (s) => `<span class="gris">${esc(s)}</span>`;
    if (!a) { setTimeout(chargerAiguillage, 0); return `<p class="charge">Lecture de l’aiguillage…</p>`; }
    if (a.erreur) return `<div class="bandeau">L’aiguillage n’a pas pu être lu : ${esc(a.erreur)}</div>`;
    const apps = (l) => ((l || []).length ? l.map(puce).join(" ") : gris("—"));
    const rate = (j) => j.resultat === "echec" || (j.echecs || []).length > 0;
    const tampon = (j) => { const [c, mot] = j.resultat === "remis" && rate(j) ? ["attente", "Remis en partie"] : RESULTATS_AIG[j.resultat] || ["neutre", j.resultat]; return `<span class="tampon ${c}">${esc(mot)}</span>`; };
    const journal = a.journal || [], adresses = a.adresses || [], rates = journal.filter(rate), parApp = a.par_app_7j || {};
    const f = etat.filtreAiguillage === "echecs" ? "echecs" : "tous", vus = f === "echecs" ? rates : journal;
    const sept = chiffres([[a.total_7j || 0, (a.total_7j || 0) > 1 ? "courriels en 7 jours" : "courriel en 7 jours"], ...["debours", "escale", "gousset"].map((k) => [parApp[k] || 0, `vers ${esc(nomApp[k])}`]), [a.echecs_7j || 0, "en échec"]]);
    return section("7 derniers jours", "Un courriel peut aller à plusieurs apps : Le Débours reçoit tout, L’Escale les voyages, Le Gousset les promos. Le journal commence le 10 décembre 2026.", sept) +
      section("Adresse", "Une adresse par personne. « Confirmation reçue » veut dire que Gmail a envoyé son message de confirmation; la console ne peut pas voir si le renvoi a ensuite été activé.",
        table([{ t: "Personne" }, { t: "Adresse" }, { t: "App" }, { t: "Renvoi Gmail" }, { t: "Dernier courriel" }, { t: "7 jours", n: true }],
          adresses.map((x) => [`<span class="nom">${esc(x.nom || x.courriel || "Sans nom")}</span>${x.nom && x.courriel ? `<small>${esc(x.courriel)}</small>` : ""}`, esc(`recus+${x.code}@letabli.ai`), apps(x.apps),
            x.gmail_recu_le ? `Confirmation reçue<small>${esc(moment(x.gmail_recu_le))}</small>` : gris("aucune confirmation"), x.dernier_courriel ? esc(moment(x.dernier_courriel)) : gris("jamais"), x.n_7j || 0]),
          "Personne n’a encore d’adresse.")) +
      section("Dernier courriel", "Les 300 derniers, gardés 90 jours. Le contenu des courriels n’est jamais gardé.",
        `<div class="filtres">${[["tous", `Tous (${journal.length})`], ["echecs", `Échecs (${rates.length})`]].map(([k, m]) => `<button class="filtre" data-filtre-aiguillage="${k}" aria-pressed="${f === k}">${m}</button>`).join("")}</div>` +
        table([{ t: "Courriel" }, { t: "Reçu" }, { t: "Compte" }, { t: "App visée" }, { t: "Reçu par" }, { t: "Résultat" }],
          vus.map((j) => [`${esc(j.objet || "(sans objet)")}<small>${esc(j.expediteur || "")}</small>`, esc(moment(j.recu_le)), j.personne ? esc(j.personne) : gris("inconnu"), apps(j.visees), apps(j.remis),
            tampon(j) + ((j.echecs || []).length ? `<small>${esc(j.echecs.join(" · "))}</small>` : "")]),
          f === "echecs" ? "Aucun échec." : "Aucun courriel noté pour l’instant."));
  }
  function vueProblemes(d) {
    const tousQs = ((d.retour || {}).idees || []).filter((x) => x.type === "question"), apps = [...new Set(tousQs.map(lieuIdee))].sort((a, b) => (nomApp[a] || a).localeCompare(nomApp[b] || b, "fr"));
    const appF = apps.includes(etat.appIdee) ? etat.appIdee : "tous", qs = tousQs.filter((x) => appF === "tous" || lieuIdee(x) === appF);
    const F = [["recue", "À traiter"], ["etudiee", "À l’étude"], ["prevue", "Prévu"], ["faite", "Réglé"], ["non", "Non retenu"], ["tous", "Tout"]];
    const f = F.some(([k]) => k === etat.filtreProbleme) ? etat.filtreProbleme : "recue";
    const vus = qs.filter((x) => f === "tous" || x.statut === f);
    if (!etat.avisIdees) setTimeout(chargerAvisIdees, 0);
    const nRegles = tousQs.filter((x) => x.statut === "faite").length; // trois chiffres en haut, comme dans Idées (Francois, 12 décembre 2026)
    return `<section class="section">${chiffres([[tousQs.filter((x) => x.statut === "recue").length, "à traiter"], [tousQs.length, tousQs.length > 1 ? "questions et problèmes" : "question ou problème"], [nRegles, nRegles > 1 ? "réglés" : "réglé"]])}</section>` +
      section("Question ou problème", "", // phrase d’explication effacée (Francois, 16 décembre 2026)
        (apps.length > 1 ? `<div class="filtres">${[["tous", "Tout"], ...apps.map((k) => [k, nomApp[k] || k])].map(([k, m]) => `<button class="filtre" data-appidee="${k}" aria-pressed="${appF === k}">${k === "tous" ? "" : mini(k)}${esc(m)}</button>`).join("")}</div>` : "") +
        `<div class="filtres">${F.map(([k, m]) => `<button class="filtre" data-filtre-probleme="${k}" aria-pressed="${f === k}">${m}${k !== "tous" ? ` (${qs.filter((x) => x.statut === k).length})` : ""}</button>`).join("")}</div>` +
        liste(vus.map(ficheIdee), f === "recue" ? "Aucun problème à traiter." : "Aucun problème dans cette liste.")) +
      ""; // Avis des testeurs : Messages › Bêta; « Envois en échec » : dans Outils › Infra depuis le 12 décembre 2026
  }
  // Envois en échec : un problème s'ouvre tout seul quand un texto n'arrive pas; il se règle seul si un renvoi réussit
  function sectionEnvoisEchec(k) {
    if (!etat.crm) return section("Échec", "", `<p class="charge">Lecture…</p>`);
    const ps = problemesCrm().filter((p) => !k || cleApp(p.app) === k), ouverts = ps.filter((p) => p.statut === "ouvert"), regles = ps.filter((p) => p.statut === "regle");
    const env = new Map(envoisCrm().map((e) => [e.id, e]));
    const orgDe = (e) => e && e.groupe && orgsCrm().find((o) => o.groupe === e.groupe);
    const ligne = (p) => { const e = env.get(p.envoi), o = orgDe(e);
      return `<div class="ligne-tache">${puce(cleApp(p.app))}<div class="ligne-raison"><b>${esc(p.titre)}${p.simule ? " (essai)" : ""}</b><small>${esc([p.detail, moment(p.cree)].filter(Boolean).join(" · "))}</small></div>
        <div class="ligne-gestes">${o ? `<button class="btn pale" data-crm-orgfiche="${esc(o.id)}">${esc(o.nom)}</button>` : ""}<button class="btn" data-probleme-regler="${esc(p.id)}" data-crm-ecrit>Réglé</button></div></div>`; };
    return section("Échec", "Une invitation qui n’arrive pas ouvre un problème ici, avec la raison. Prévenez l’organisateur (numéro à corriger, cellulaire éteint…). Si l’invitation est renvoyée avec succès, le problème se règle tout seul.",
      (ouverts.length ? `<div class="taches">${ouverts.map(ligne).join("")}</div>` : `<p class="vide">Aucun envoi en échec. Tout est arrivé.</p>`) +
      (regles.length ? `<details class="plus"><summary>Réglé (${regles.length})</summary>` + table([{ t: "Problème" }, { t: "Réglé" }, { t: "" }],
        regles.slice(0, 100).map((p) => [`${esc(p.titre)}${essai(p)}<small>${esc(p.detail || "")}</small>`, `${esc(p.regle_le ? moment(p.regle_le) : "")}<small>${esc(p.regle_comment || (p.regle_par ? `par ${p.regle_par}` : ""))}</small>`,
          `<button class="lien" data-probleme-regler="${esc(p.id)}" data-regle="non" data-crm-ecrit>Rouvrir</button>`]), "") + `</details>` : ""));
  }
  // ---------- Finance : Sommaire, Revenus (Coûts = vueCouts)
  function sourcesFinance(f, a, tw, st) {
    const etatSrc = (x, nom) => (x.pret ? `<span class="tampon">Raccordé</span>` : x.erreur ? `<span class="tampon refus">Erreur</span><small>${esc(x.erreur)}</small>` : `<span class="tampon neutre">À brancher</span><small>${esc(nom)}</small>`);
    return section("Source", `${f.lu ? `Dernière lecture ${esc(moment(f.lu))}.` : ""} <button class="lien" data-factures="1">Relire</button>`,
      table([{ t: "Source" }, { t: "Donne" }, { t: "État" }], [
        [`<span class="nom">Stripe</span>`, "ventes et frais de paiement", etatSrc(st, "clé de lecture à ajouter")],
        [`<span class="nom">Anthropic</span>`, "factures de Claude", etatSrc(a, "clé d’administration à ajouter")],
        [`<span class="nom">Twilio</span>`, "textos", etatSrc(tw, "clé de lecture à ajouter")],
        [`<span class="nom">Frais fixes</span>`, "abonnements et domaines, tenus dans la console", `<span class="tampon">Saisis</span>`],
        [`<span class="nom">Écritures manuelles</span>`, "revenus ou dépenses hors des sources", `<span class="tampon neutre">À venir</span>`]], ""));
  }
  function vueSommaire() {
    const f = etat.factures;
    if (!f) { factures(); return `<p class="charge">Lecture des factures…</p>`; }
    if (f.erreur) return section("Sommaire", "", `<p class="vide">Les factures n'ont pas pu être lues (${esc(f.erreur)}). <button class="lien" data-factures>Réessayer</button></p>`);
    const { a, tw, st, lignes } = calculFrais(f);
    const fixes = FRAIS_FIXES.reduce((s, x) => s + (x.usd || 0), 0) * TAUX;
    const variable = (l) => l.claude + l.textos + l.stripe;
    const commun = fixes + variable(lignes.get("holdingai")) + variable(lignes.get("autre"));
    const apps = ORDRE_APPS.filter((k) => k !== "holdingai");
    const rev = (k) => (st.pret ? lignes.get(k).ventes : null);
    const totRev = st.pret ? apps.reduce((s, k) => s + lignes.get(k).ventes, 0) + lignes.get("autre").ventes : null;
    const totCout = commun + apps.reduce((s, k) => s + variable(lignes.get(k)), 0);
    const m = (v) => (v == null ? `<span class="gris">—</span>` : esc(cad(v)));
    const rangs = apps.map((k) => [puce(k), m(rev(k)), m(variable(lignes.get(k))), rev(k) == null ? `<span class="gris">—</span>` : `<b>${esc(cad(rev(k) - variable(lignes.get(k))))}</b>`]);
    rangs.push([`<span class="nom">L’Établi · Frais communs</span><small>frais fixes d’un mois, textos de connexion, coûts sans app</small>`, m(st.pret ? lignes.get("autre").ventes : null), m(commun), totRev == null ? `<span class="gris">—</span>` : `<b>${esc(cad(-commun + lignes.get("autre").ventes))}</b>`]);
    rangs.push([`<span class="nom">Total</span>`, m(totRev), `<b>${esc(cad(totCout))}</b>`, totRev == null ? `<span class="gris">—</span>` : `<b>${esc(cad(totRev - totCout))}</b>`]);
    return `<section class="section">${tuilesListe([
        ["Revenus", esc(cad(totRev || 0)), "30 derniers jours · ventes Stripe", st.pret ? "" : "Stripe n’est pas encore branché."],
        ["Coûts", esc(cad(totCout)), "30 derniers jours · factures et frais fixes d’un mois", ""],
        ["Résultat net", esc(cad((totRev || 0) - totCout)), "revenus moins coûts", st.pret ? "" : "Il manque les revenus (Stripe)."]])}</section>` +
      sectionPlafondIA(true) +
      section("Par application", "En dollars canadiens, sur les 30 derniers jours. Un tiret veut dire une source pas encore branchée; 0,00 $ veut dire zéro. Les estimations de Claude mesurées dans les apps ne sont pas additionnées ici (voir Coûts).",
        table([{ t: "Application" }, { t: "Revenu", n: 1 }, { t: "Coût", n: 1 }, { t: "Résultat net", n: 1 }], rangs, "")) +
      sourcesFinance(f, a, tw, st);
  }
  function vueRevenus(d) {
    const f = etat.factures;
    if (!f) { factures(); return `<p class="charge">Lecture des factures…</p>`; }
    const { a, tw, st, lignes } = f.erreur ? { a: {}, tw: {}, st: {}, lignes: null } : calculFrais(f);
    const paiements = [...((d.commis || {}).paiements || []).map((p) => ({ ...p, app: "commis" })), ...((d.tiroir || {}).paiements || []).map((p) => ({ ...p, app: "tiroir" }))].sort((x, y) => t(y.cree) - t(x.cree));
    const ventes = st.pret && lignes ? ORDRE_APPS.filter((k) => lignes.get(k).ventes > 0.004).map((k) => [puce(k), esc(cad(lignes.get(k).ventes))]) : [];
    return `<section class="section">${tuilesListe([["Ventes, 30 derniers jours", st.pret && lignes ? esc(cad([...lignes.values()].reduce((s, l) => s + l.ventes, 0))) : "", "lues dans Stripe", st.pret ? "" : f.erreur ? `Factures illisibles : ${f.erreur}` : "Stripe n’est pas encore branché."],
        ["Paiements reçus", paiements.length, "depuis le début · Le Commis et Le Tiroir", ""]])}</section>` +
      section("Chiffre d’affaires par application", "Synchronisées depuis Stripe (30 derniers jours).",
        st.pret ? table([{ t: "Application" }, { t: "Ventes", n: 1 }], ventes, "Aucune vente dans les 30 derniers jours.") : `<p class="vide">Stripe n’est pas encore branché : aucune vente lue.</p>`) +
      section("Paiement reçu", "Le détail des paiements que les apps ont reçus (synchronisés). Les écritures manuelles arriveront ici, marquées « Manuelle ».",
        table([{ t: "Application" }, { t: "Client" }, { t: "Reçu" }, { t: "Montant", n: 1 }, { t: "Origine" }],
          paiements.map((p) => [puce(p.app), `<span class="nom">${esc(p.nom || p.courriel || "Inconnu")}</span><small>${esc(p.foyer || "")}</small>`, esc(moment(p.cree)), esc(argent(p.montant, p.devise)), `<span class="tampon neutre">Synchronisé</span>`]),
          "Aucun paiement reçu pour l'instant.")) +
      (f.erreur ? "" : sourcesFinance(f, a, tw, st));
  }
  // ---------- La Vigie et le GTM (tranche 2) : lus par les fonctions vigie_lire et gtm_lire, dans l’espace choisi
  const STATUTS_DECOUVERTE = { a_examiner: ["À examiner", "attente"], pertinent: ["Pertinente", ""], non_pertinent: ["Non pertinente", "refus"], archive: ["Archivée", "neutre"] };
  const VERDICTS_CATALOGUE = { nouveau: "Sujet nouveau pour le catalogue", amelioration: "Amélioration d’une capsule existante", doublon: "Doublon : déjà couvert" };
  const STATUTS_MISSION = { brouillon: ["Brouillon", "neutre"], active: ["Active", ""], pause: ["En pause", "attente"] };
  const FREQUENCES = { manuelle: "Lancement manuel", quotidienne: "Chaque jour", hebdomadaire: "Chaque semaine" };
  const tamponDemo = `<span class="tampon neutre">Démonstration</span>`;
  const vigieDe = (d) => d.vigie || { missions: [], decouvertes: [], sources: [], passages: [] };
  // Les vraies sources (Francois, 18 décembre 2026) : une mission a ses fils RSS et ses pages web; « Lancer maintenant » les lit
  // (fonction console-vigie), Claude Haiku trie les nouveaux articles selon les critères, et ceux qui comptent arrivent « à examiner ».
  const VS = { nouvelle: false, modifier: "", enCours: new Set() };
  const SORTES_SRC = { rss: "Fil RSS", page: "Page web" };
  const ETATS_SRC = { jamais: ["Jamais lue", "neutre"], ok: ["Lue", ""], erreur: ["En erreur", "refus"] };
  const listeCrit = (v) => String(v || "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 12);
  async function appelVigie(corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new Error("Connexion requise.");
    const r = await fetch(`${URL_SB}/functions/v1/console-vigie`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify(corps) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erreur || `Erreur ${r.status}`);
    return d;
  }
  function formMission(m) {
    const cr = (m && m.criteres) || {}, id = m ? m.id : "";
    const apps = Object.keys(nomApp).filter((k) => k !== "aclasser");
    return `<form class="invite vs-form" data-vs-form="${esc(id)}">
      ${m ? "" : `<label>Pour quelle app<select name="app">${apps.map((k) => `<option value="${k}" ${k === "nouvelle" ? "selected" : ""}>${esc(nomApp[k])}</option>`).join("")}</select></label>`}
      <label>Titre<input name="titre" required minlength="3" maxlength="120" value="${esc(m ? m.titre : "")}" placeholder="ex. Golf avancé pour l’Académie"></label>
      <label>Ce qu’on cherche<textarea name="demande" rows="3" maxlength="2000" placeholder="ex. Des exercices concrets de golf avancé, en verges, pour l’Académie du Fanion">${esc(m ? m.demande || "" : "")}</textarea></label>
      <label>Obligatoire (séparé par des virgules)<input name="obligatoires" maxlength="600" value="${esc((cr.obligatoires || []).join(", "))}" placeholder="ex. golf avancé, distances en verges"></label>
      <label>Préféré<input name="preferences" maxlength="600" value="${esc((cr.preferences || []).join(", "))}" placeholder="ex. exercices concrets"></label>
      <label>Exclu<input name="exclusions" maxlength="600" value="${esc((cr.exclusions || []).join(", "))}" placeholder="ex. initiation, promotions"></label>
      <label>Plafond par mois ($ CA)<input name="plafond" type="number" min="0" max="70" step="0.5" value="${esc(m ? (Math.round(Number(m.plafond_cout_usd || 0) * TAUX * 2) / 2) : 3)}"></label>
      <div class="gestes"><button class="btn" type="submit">${m ? "Enregistrer" : "Créer la mission"}</button><button class="btn pale" type="button" data-vs="fermer">Annuler</button></div></form>`;
  }
  function ficheMission(d, m, ecrire) {
    const v = vigieDe(d), [mot, cls] = STATUTS_MISSION[m.statut] || [m.statut, "neutre"], cr = m.criteres || {};
    const srcs = (v.sources || []).filter((x) => x.mission_id === m.id), p = (v.passages || []).find((x) => x.mission_id === m.id);
    const occupe = VS.enCours.has(m.id), utilise = Number(m.depense_mois_usd || 0) * TAUX, plafond = Number(m.plafond_cout_usd || 0) * TAUX;
    const ligneSrc = (x) => { const [em, ec] = ETATS_SRC[x.etat] || ETATS_SRC.jamais;
      return `<li><b>${esc(x.nom)}</b> · ${esc(SORTES_SRC[x.sorte] || x.sorte)} · <span class="tampon ${ec}">${esc(em)}</span> <a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https:\/\//, "").slice(0, 60))}</a>${x.derniere_erreur ? ` <span class="gris">${esc(x.derniere_erreur)}</span>` : ""}${ecrire ? ` <button class="lien" type="button" data-vs="retirer-source" data-id="${esc(x.id)}">Retirer</button>` : ""}</li>`; };
    return `<article class="fiche" id="mission-${esc(m.id)}">
      <div class="tete">${puce(m.app)}<span class="tampon ${cls}">${esc(mot)}</span>${m.demo ? tamponDemo : ""}<span>${esc(FREQUENCES[m.frequence] || m.frequence)}</span></div>
      <h3 class="objet">${esc(m.titre)}</h3>
      ${m.demande ? `<p>${esc(m.demande)}</p>` : ""}
      <p class="note">Obligatoire : ${esc((cr.obligatoires || []).join(", ") || "—")} · Exclu : ${esc((cr.exclusions || []).join(", ") || "—")}</p>
      <p class="note">${pl(srcs.length, "source", "sources")} · Dernier passage : ${m.dernier_passage ? esc(moment(m.dernier_passage)) : "jamais"} · Ce mois-ci : <b>${esc(cad(utilise))}</b> sur ${esc(cad(plafond))}</p>
      ${p ? `<p class="note">Dernier passage : ${pl(p.lus, "article lu", "articles lus")}, ${p.nouveaux} nouveaux, <b>${pl(p.gardes, "découverte gardée", "découvertes gardées")}</b>${p.erreurs ? `, ${pl(p.erreurs, "source en erreur", "sources en erreur")}` : ""}.${p.note ? ` ${esc(p.note)}` : ""}</p>` : ""}
      ${ecrire ? `<div class="gestes"><button class="btn" type="button" data-vs="lancer" data-id="${esc(m.id)}" ${occupe || m.statut === "pause" || !srcs.length ? "disabled" : ""}>${occupe ? "Lecture en cours…" : "Lancer maintenant"}</button>
        <button class="btn pale" type="button" data-vs="modifier" data-id="${esc(m.id)}">Modifier</button>
        <button class="btn pale" type="button" data-vs="statut" data-id="${esc(m.id)}">${m.statut === "pause" ? "Réactiver" : "Mettre en pause"}</button></div>` : ""}
      ${VS.modifier === m.id && ecrire ? formMission(m) : ""}
      <details class="plus"${!srcs.length && ecrire ? " open" : ""}><summary>Sources (${srcs.length})</summary>
        ${srcs.length ? `<ul class="note-liste">${srcs.map(ligneSrc).join("")}</ul>` : `<p class="note">Aucune source : ajoutez un fil RSS ou une page web à surveiller.</p>`}
        ${ecrire ? `<form class="invite vs-form" data-vs-source="${esc(m.id)}">
          <label>Nom<input name="nom" maxlength="80" placeholder="ex. Golf Canada"></label>
          <label>Adresse<input name="url" required maxlength="500" placeholder="https://…" inputmode="url" autocapitalize="off" spellcheck="false"></label>
          <label>Sorte<select name="sorte"><option value="rss">Fil RSS (le plus fiable)</option><option value="page">Page web (ses liens d’articles)</option></select></label>
          <button class="btn" type="submit">Ajouter</button></form>
          <p class="note gris">Chaque passage lit au plus 25 articles par source; Claude Haiku trie les nouveaux (environ 0,001 $ pour 20 articles). Un article déjà trié ne l’est jamais deux fois.</p>` : ""}
      </details></article>`;
  }
  async function lancerMission(m) {
    VS.enCours.add(m.id); rendre();
    try {
      const r = await appelVigie({ action: "lancer", mission: m.id }), v = vigieDe(etat.d);
      v.decouvertes = [...(r.decouvertes || []), ...v.decouvertes];
      v.sources = [...(v.sources || []).filter((x) => x.mission_id !== m.id), ...(r.sources || [])];
      v.passages = [r.passage, ...(v.passages || [])]; m.dernier_passage = new Date().toISOString(); m.depense_mois_usd = r.depense_mois_usd;
      const g = (r.decouvertes || []).length;
      toast(g ? `${pl(g, "découverte", "découvertes")} à examiner.` : r.passage.nouveaux ? "Rien de pertinent cette fois." : "Aucun nouvel article depuis le dernier passage.");
      if (g) etat.filtreVigie = "a_examiner";
    } catch (err) { toast(err.message, true); }
    VS.enCours.delete(m.id); rendre();
  }
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-vs]"); if (!b) return;
    const v = vigieDe(etat.d), g = b.dataset.vs, m = v.missions.find((x) => x.id === b.dataset.id);
    if (g === "nouvelle") { VS.nouvelle = true; VS.modifier = ""; return rendre(); }
    if (g === "fermer") { VS.nouvelle = false; VS.modifier = ""; return rendre(); }
    if (g === "modifier" && m) { VS.modifier = VS.modifier === m.id ? "" : m.id; VS.nouvelle = false; return rendre(); }
    if (g === "lancer" && m && !VS.enCours.has(m.id)) return lancerMission(m);
    if (g === "statut" && m) {
      try { const r = await rpc("vigie_mission_ecrire", { p_espace: etat.espace, p_id: m.id, p_app: m.app, p_titre: m.titre, p_demande: m.demande || "", p_criteres: m.criteres || {}, p_plafond_usd: Number(m.plafond_cout_usd || 0), p_statut: m.statut === "pause" ? "active" : "pause" });
        Object.assign(m, r); toast(r.statut === "pause" ? "Mission en pause." : "Mission active."); } catch (err) { toast(err.message, true); }
      return rendre();
    }
    if (g === "retirer-source") {
      const x = (v.sources || []).find((y) => y.id === b.dataset.id); if (!x) return;
      if (!(await confirmer({ titre: `Retirer ${x.nom}?`, texte: "La Vigie ne lira plus cette source. Les découvertes déjà trouvées restent.", bouton: "Retirer" }))) return;
      try { await rpc("vigie_source_retirer", { p_id: x.id }); v.sources = v.sources.filter((y) => y.id !== x.id); toast("Source retirée."); } catch (err) { toast(err.message, true); }
      rendre();
    }
  });
  $("#page").addEventListener("submit", async (e) => {
    const f = e.target; if (!f.matches("[data-vs-form],[data-vs-source]")) return; e.preventDefault();
    const x = new FormData(f), bt = f.querySelector("button[type=submit]"), v = vigieDe(etat.d); bt.disabled = true;
    try {
      if (f.dataset.vsSource) {
        const s = await rpc("vigie_source_ajouter", { p_mission: f.dataset.vsSource, p_nom: x.get("nom"), p_url: String(x.get("url") || "").trim(), p_sorte: x.get("sorte") });
        v.sources = [...(v.sources || []).filter((y) => y.id !== s.id), s]; toast("Source ajoutée.");
      } else {
        const m = v.missions.find((y) => y.id === f.dataset.vsForm);
        const r = await rpc("vigie_mission_ecrire", { p_espace: etat.espace, p_id: m ? m.id : null, p_app: m ? m.app : x.get("app"), p_titre: x.get("titre"), p_demande: x.get("demande"),
          p_criteres: { obligatoires: listeCrit(x.get("obligatoires")), preferences: listeCrit(x.get("preferences")), exclusions: listeCrit(x.get("exclusions")) },
          p_plafond_usd: Math.round((Number(x.get("plafond")) || 0) / TAUX * 100) / 100, p_statut: m ? m.statut : "active" });
        if (m) Object.assign(m, r); else v.missions = [{ ...r, depense_mois_usd: 0 }, ...v.missions];
        VS.nouvelle = false; VS.modifier = ""; toast(m ? "Mission enregistrée." : "Mission créée : ajoutez-lui une source.");
      }
    } catch (err) { toast(err.message, true); bt.disabled = false; return; }
    rendre();
  });
  const gtmDe = (d) => d.gtm || { produits: [], brouillons: [] };
  const brouillonDe = (d, decouverteId) => gtmDe(d).brouillons.find((b) => b.decouverte_id === decouverteId);
  const pourApp = (x) => !etat.app || x.app === etat.app;
  // « On en fait quoi ? » (Francois, 11 décembre 2026) : une découverte pertinente devient une idée, un texte, une animation ou une annonce.
  // Une idée va dans Communication › Trouvaille et un texte dans Contenu › Textes (console_trouvailles); une animation dans « Idées reçues »
  // (idees_animation); une annonce est le brouillon GTM. Chaque choix ne se fait qu’une fois par découverte.
  const APPS_ANIMEES = ["fanion"]; // les apps qui ont le circuit des animations
  const refVigie = (x) => `La Vigie · réf. ${String(x.id).slice(0, 8)}`;
  const VG = { app: {}, plusTard: new Set(), enCours: new Set() };
  const appVigie = (x) => VG.app[x.id] || x.app;
  function suitesVigie(d, x) {
    const tr = (s) => (etat.trouv || []).find((y) => y.vigie === x.id && y.vigie_sorte === s);
    return { idee: tr("idee"), texte: tr("texte"), nouvelle: tr("nouvelle"), app: tr("app"), animation: ((d.compte || {}).idees_animation || []).find((y) => y.source_detail === refVigie(x) && y.app === appVigie(x)), annonce: brouillonDe(d, x.id) };
  }
  function suiteDecouverte(d, x) {
    if (etat.trouv === undefined) { if (!etat.trouvEnCours) setTimeout(chargerTrouvailles, 0); return { boutons: `<p class="note">Lecture…</p>`, envoye: "", archiver: "" }; }
    const s = suitesVigie(d, x), app = appVigie(x), ecrire = etat.role !== "lecture";
    const ou = { idee: (y) => ["Une idée pour l’app", y.destination === "texte" ? "Contenu › Texte" : y.destination === "animation" ? "Le Fanion › Opération › Animation" : "Communication › Trouvaille"], texte: (y) => ["Un texte", y.destination === "texte" ? `Contenu › Texte, ${nomOnglet(ONGLETS_TEXTE, etapeTexte(y))}` : "Communication › Trouvaille"],
      animation: (y) => ["Une animation", `Le Fanion › Opération › Animation, ${nomOnglet(ONGLETS_ANIM, ongletAnim(y.etape))}`], annonce: () => ["Une annonce", "GTM, brouillon"], nouvelle: (y) => ["Une nouvelle app", `Communication › Idée › Nouvelle app, ${ongletNouv(y)[1]}`],
      app: (y) => ["Une idée d’app", `Communication › Idée › Nouvelle app, ${ongletNouv(y)[1]}`] };
    // « Une animation » : une par app (n’importe quelle app depuis le 12 décembre 2026, Francois); toutes celles déjà faites sont listées
    const anims = ((d.compte || {}).idees_animation || []).filter((y) => y.source_detail === refVigie(x));
    const faits = Object.keys(ou).flatMap((k) => k === "animation" ? anims.map((y) => [k, y]) : s[k] ? [[k, s[k]]] : []).map(([k, y]) => { const [mot, lieu] = ou[k](y);
      return `<li><b>${mot}</b>${y.app && y.app !== "nouvelle" ? ` pour ${esc(nomApp[y.app] || y.app)}` : ""} : ${esc(lieu)} <button class="lien" type="button" data-vg="voir" data-sorte="${k}" data-id="${esc(x.id)}"${k === "animation" ? ` data-anim="${esc(y.id)}"` : ""}>Voir</button></li>`; }).join("");
    const bouton = (k, mot) => s[k] ? "" : `<button class="btn pale" type="button" data-vg="faire" data-sorte="${k}" data-id="${esc(x.id)}" ${VG.enCours.has(x.id) ? "disabled" : ""}>${mot}</button>`;
    // Quatre choix seulement (Francois, 12 décembre 2026) : une animation, un texte, une idée d’app (Contenu › Apps) ou archiver.
    // L’app est celle de la découverte; une découverte sans app réelle devient une idée de nouvelle app.
    const reelle = !["holdingai", "aclasser", "nouvelle"].includes(app), sorteApp = reelle ? "app" : "nouvelle";
    const choix = ((d.compte || {}).idees_animation && reelle && !anims.length ? bouton("animation", "→ Animation") : "") + bouton("texte", "→ Texte") + (s.app || s.nouvelle ? "" : bouton(sorteApp, "→ Idée"));
    // Carte dépouillée (Francois, 12 décembre 2026) : trois boutons seulement; ce qui a été envoyé et « Archiver » vont dans « Détails »
    return { boutons: ecrire && choix ? `<div class="gestes">${choix}</div>` : "", envoye: faits ? `<p class="note"><b>Envoyée :</b></p><ul class="note-liste">${faits}</ul>` : "",
      archiver: !ecrire ? "" : x.statut === "a_examiner" ? `<button class="lien" data-vigie-statut="${esc(x.id)}" data-statut="archive">Archiver</button>` : x.statut === "archive" ? `<button class="lien" data-vigie-statut="${esc(x.id)}" data-statut="a_examiner">Remettre</button>` : "" };
  }
  function voirSuite(x, sorte, anim) {
    const y = anim ? ((etat.d.compte || {}).idees_animation || []).find((z) => z.id === anim) : suitesVigie(etat.d, x)[sorte]; if (y) allerSuite(y, sorte);
  }
  function allerSuite(y, sorte) {
    if (sorte === "annonce") return ouvrirBrouillon(y.id);
    etat.app = "";
    if (sorte === "animation") { AN.etape = y.etape === "en_attente" ? "produite" : y.etape; AN.id = y.id; if (y.etape === "publiee") return aller("contenu"); (etat.ops = etat.ops || {})[y.app || "fanion"] = "animations"; return aller(`${y.app || "fanion"}/operations`); }
    if (sorte === "nouvelle") { NA.etape = ongletNouv(y)[0]; return aller("nouvelles"); }
    if (y.destination === "texte") { TX.etape = etapeTexte(y); TX.id = y.id; return aller("textes"); }
    if (y.destination === "animation") { AN.etape = "idee"; AN.id = null; (etat.ops = etat.ops || {})[y.app || "fanion"] = "animations"; return aller(`${y.app || "fanion"}/operations`); }
    if (y.destination === "amelioration") { NA.etape = ongletNouv(y)[0]; return aller("nouvelles"); }
    if (y.destination === "encours") return aller("travail");
    etat.trouvTraitees = y.statut === "ecartee"; if (!etat.trouvTraitees) etat.statutTrouv = y.statut; aller("trouvailles");
  }
  // Une animation de plus dans « Idées reçues », au plus une par référence (relu juste avant : une autre fenêtre a pu la créer)
  async function animationDepuis(app, ref, titre, parties) {
    const c = etat.d.compte, frais = await pontApp("compte", { action: "tout" }); if (frais.idees_animation) c.idees_animation = frais.idees_animation;
    const la = c.idees_animation.find((y) => y.source_detail === ref);
    if (la) return la;
    const r = await pontApp("compte", { action: "idee_animation_ecrire", app, titre: titre.slice(0, 200), section: "", description: parties.filter(Boolean).join("\n\n").slice(0, 4000), source: "trouvaille", source_detail: ref, etape: "recue" });
    c.idees_animation = [r.idee, ...c.idees_animation];
    return r.idee;
  }
  async function faireSuite(x, sorte) {
    if (VG.enCours.has(x.id)) return;
    if (sorte === "annonce") return creerBrouillon(x.id);
    const app = appVigie(x); VG.enCours.add(x.id); rendre();
    try {
      if (sorte === "animation") {
        await animationDepuis(app, refVigie(x), (x.demo ? "Démonstration : " : "") + x.titre, [x.resume, x.raison && `Pourquoi : ${x.raison}`, x.url, x.extrait && `Extrait : ${x.extrait}`]);
        // Envoyée : elle quitte « À examiner », comme pour un texte ou une idée (le serveur le fait pour eux)
        if (x.statut === "a_examiner") { await rpc("vigie_decouverte_statut", { p_id: x.id, p_statut: "pertinent" }); }
      } else {
        const r = await appel({ action: "trouvaille.vigie", decouverte: x.id, sorte, app: sorte === "nouvelle" ? "nouvelle" : app });
        etat.trouv = [r.trouvaille, ...(etat.trouv || []).filter((y) => y.id !== r.trouvaille.id)];
      }
      if (x.statut === "a_examiner") x.statut = "pertinent";
      toast({ app: "Ajoutée dans Communication › Idée › Nouvelle app.", idee: "Ajoutée dans Communication › Trouvaille.", texte: "Ajoutée dans Contenu › Texte, « Reçu ».", nouvelle: "Ajoutée dans Communication › Idée › Nouvelle app.", animation: "Ajoutée dans Le Fanion › Opération › Animation, « Banque »." }[sorte]);
    } catch (err) { toast(err.message, true); }
    VG.enCours.delete(x.id); rendre();
  }
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-vg]"); if (!b) return;
    const x = vigieDe(etat.d).decouvertes.find((y) => y.id === b.dataset.id); if (!x) return;
    const g = b.dataset.vg;
    if (g === "faire") return faireSuite(x, b.dataset.sorte);
    if (g === "voir") return voirSuite(x, b.dataset.sorte, b.dataset.anim);
    if (g === "plus-tard") { VG.plusTard.add(x.id); rendre(); return toast("Elle reste dans « Pertinentes »."); }
    if (g === "rouvrir") { VG.plusTard.delete(x.id); rendre(); }
  });
  $("#page").addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.vgApp; if (id) { VG.app[id] = e.target.value; rendre(); } });
  function ficheDecouverte(d, x) {
    const [mot, cls] = STATUTS_DECOUVERTE[x.statut] || [x.statut, "neutre"];
    const c = x.catalogue || null, b = brouillonDe(d, x.id), su = suiteDecouverte(d, x);
    // Carte dépouillée (Francois, 12 décembre 2026) : l’app, la date, le titre, le résumé et trois boutons; le reste est gardé dans « Détails »
    return `<article class="fiche" id="decouverte-${esc(x.id)}">
      <div class="tete">${puce(x.app)}${x.demo ? tamponDemo : ""}<span>${esc(moment(x.collecte_le))}</span></div>
      <h3 class="objet">${esc(x.titre)}</h3>
      <p>${esc(x.resume)}</p>
      ${su.boutons}
      <details class="plus"><summary>Détail</summary>
      <p class="note"><b>État :</b> ${esc(mot)}${x.publie_le ? ` · publiée le ${esc(jour(x.publie_le))}` : ""}</p>
      <p class="note"><b>Pourquoi c’est pertinent :</b> ${esc(x.raison)}</p>
      <div class="preuve"><p class="note"><b>Preuve :</b> ${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https:\/\//, ""))}</a>` : "aucune adresse (donnée de démonstration)"}</p>
        ${x.extrait ? `<blockquote>${esc(x.extrait)}</blockquote>` : ""}</div>
      ${x.incertitude ? `<p class="note alerte"><b>Incertitude :</b> ${esc(x.incertitude)}</p>` : ""}
      ${c ? `<p class="note"><b>Catalogue de ${esc(nomApp[x.app] || x.app)} :</b> ${esc(VERDICTS_CATALOGUE[c.verdict] || c.verdict || "")}${(c.proches || []).length ? ` (proche de ${c.proches.map((p) => `« ${esc(p)} »`).join(", ")})` : ""}. ${esc(c.note || "")}</p>` : `<p class="note">Comparaison avec le catalogue : indisponible.</p>`}
      ${su.envoye}${b ? `<p><button class="lien" data-ouvrir-brouillon="${esc(b.id)}">Voir</button></p>` : ""}${su.archiver ? `<p>${su.archiver}</p>` : ""}</details></article>`;
  }
  function vueVigie(d) {
    const v = vigieDe(d);
    if (v.erreur) return section("La Vigie", "", `<div class="bandeau">La Vigie n’a pas pu être lue : ${esc(v.erreur)}. <button class="lien" data-aller="actualiser">Réessayer</button></div>`);
    // Filtres Missions, Sources, Découvertes : une partie à la fois, sans menu d’application (demande de Francois, 8 décembre 2026)
    const missions = v.missions, toutes = v.decouvertes;
    // Plus de « Pertinentes » ni « Toutes » (Francois, 12 décembre 2026) : une découverte envoyée va avec les archivées
    const groupe = (x) => x.statut === "pertinent" ? "archive" : x.statut;
    const F = [["a_examiner", "À examiner"], ["archive", "Archivée"]].concat(toutes.some((x) => x.statut === "non_pertinent") ? [["non_pertinent", "Non pertinente"]] : []);
    const f = F.some(([k]) => k === etat.filtreVigie) ? etat.filtreVigie : etat.filtreVigie === "pertinent" ? "archive" : "a_examiner";
    const vues = toutes.filter((x) => groupe(x) === f);
    const libre = (x) => x ? esc(moment(x)) : `<span class="gris">—</span>`;
    // Une seule page qui se lit de haut en bas : Missions, Découvertes, Trouvailles, Sources (Francois, 12 décembre 2026)
    return (v.decouvertes.some((x) => x.demo) ? `<section class="section"><div class="bandeau"><b>Données de démonstration.</b> La collecte réelle des sites n’est pas encore raccordée : la mission et la découverte marquées « Démonstration » servent à essayer le parcours vers le GTM.</div></section>` : "") +
      `<section class="section">${tuilesListe((() => {
        const juges = toutes.filter((x) => x.statut === "pertinent" || x.statut === "non_pertinent"), bons = toutes.filter((x) => x.statut === "pertinent");
        return [["Jugées pertinentes", juges.length ? `${Math.round(100 * bons.length / juges.length)} %` : "", `${bons.length} sur ${juges.length} découvertes jugées`, juges.length ? "" : "Aucune découverte jugée pour l’instant."],
          ["Doublons du catalogue", toutes.filter((x) => (x.catalogue || {}).verdict === "doublon").length, `sur ${pl(toutes.length, "découverte", "découvertes")}`, ""],
          (() => { const s = v.sources || [], err = s.filter((x) => x.etat === "erreur").length; return ["Sources en erreur", err, s.length ? `sur ${pl(s.length, "source", "sources")}` : "aucune source pour l’instant", ""]; })()] /* « Coût par découverte utile » retirée (Francois, 12 décembre 2026) : les coûts sont dans Finance */; })())}</section>` +
      section("Mission", "Ce que La Vigie cherche, pour quelle app, dans quelles sources et avec quel plafond. « Lancer maintenant » lit les sources et garde seulement ce qui répond aux critères.",
        (etat.role !== "lecture" ? (VS.nouvelle ? formMission(null) : `<p><button class="btn" type="button" data-vs="nouvelle">Nouvelle mission</button></p>`) : "") +
        liste(missions.map((m) => ficheMission(d, m, etat.role !== "lecture")), "Aucune mission pour l’instant.")) +
      section("Découverte", "Un clic l’envoie dans Contenu : une animation, un texte ou une idée d’app. La preuve et la source sont dans « Détail ».",
        `<div class="filtres" role="group" aria-label="Filtre">${F.map(([k, mot]) => `<button class="filtre" data-filtre-vigie="${k}" aria-pressed="${f === k}">${mot} (${toutes.filter((x) => groupe(x) === k).length})</button>`).join("")}</div>` +
        liste(vues.map((x) => ficheDecouverte(d, x)), f === "a_examiner" ? "Aucune découverte à examiner." : "Aucune découverte dans cette liste.")) +
      sectionProspecteur(d) +
      section("Source", "Les sites que La Vigie lit, toutes missions confondues. On les ajoute ou les retire dans chaque mission.",
        table([{ t: "Source" }, { t: "Mission" }, { t: "Sorte" }, { t: "État" }, { t: "Dernière lecture" }],
          (v.sources || []).map((x) => { const [em, ec] = ETATS_SRC[x.etat] || ETATS_SRC.jamais, mi = missions.find((y) => y.id === x.mission_id);
            return [`<span class="nom">${esc(x.nom)}</span><small><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https:\/\//, "").slice(0, 60))}</a></small>`,
              esc(mi ? mi.titre : "—"), esc(SORTES_SRC[x.sorte] || x.sorte), `<span class="tampon ${ec}">${esc(em)}</span>${x.derniere_erreur ? `<small>${esc(x.derniere_erreur)}</small>` : ""}`, libre(x.derniere_lecture)]; }),
          "Aucune source : ajoutez-en une dans une mission."));
  }
  // ---------- La Vigie › Le Prospecteur, étape 1 (Francois, 18 décembre 2026) : sans IA et sans coût.
  // Des apps qui marchent déjà (à refaire mieux et moins cher), des concepts tirés de ces apps et des idées originales de l’IA,
  // importés de l’étude du 17 décembre 2026 : tout est « à vérifier ». Francois garde, écarte ou envoie dans Nouvelle app,
  // toujours avec une raison; chaque décision reste dans l’historique (prospecteur_decisions). Lus par prospecteur_lire.
  const PR = { sorte: "app", statut: "a_verifier", cherche: "", segment: "", tri: "note", montre: 20, enCours: new Set() };
  const SORTES_PR = [["app", "App existante"], ["concept", "Concept"], ["idee", "Idée de l’IA"]];
  const STATUTS_PR = { a_verifier: ["À vérifier", "attente"], gardee: ["Gardée", ""], ecartee: ["Écartée", "refus"], envoyee: ["Envoyée", "neutre"] };
  const DEST_PR = { etabli: "L’Établi", independante: "Entreprise indépendante", a_decider: "À décider" };
  const CRITERES_PR = ["Demande", "Douleur", "Économie", "Avantage IA", "Faisabilité", "Acquisition"];
  const prosDe = (d) => d.prospecteur || { fiches: [], decisions: [], verifications: [] };
  // Étape 2 (Francois, 18 décembre 2026) : Samuel sur clic seulement (fonction console-prospecteur), plafond de 15 $ CA par mois.
  const VERDICTS_PR = { confirme: ["L’étude tient", ""], nuance: ["En partie", "attente"], contredit: ["L’étude se trompe", "refus"] };
  const PLAFOND_PR_CAD = 15, TAUX_PR = 1.40;
  const cadPr = (n) => `${(Math.round(n * 100) / 100).toFixed(2).replace(".", ",")} $`;
  async function appelProspecteur(corps) {
    const { data: s } = await sb.auth.getSession();
    if (!s.session) throw new Error("Connexion requise.");
    const r = await fetch(`${URL_SB}/functions/v1/console-prospecteur`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CLE_SB, Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify({ espace: etat.espace || "etabli", ...corps }) });
    const d = await r.json().catch(() => ({}));
    if (typeof d.depense_mois_cad === "number") prosDe(etat.d).depense_mois_usd = d.depense_mois_cad / TAUX_PR;
    if (!r.ok) throw new Error(d.erreur || `Erreur ${r.status}`);
    return d;
  }
  // La fiche de l’app remplie par Samuel (Francois, 18 décembre 2026) : on comprend de quoi il s’agit sans rien ouvrir.
  const lienPr = (u, m) => /^https:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(m)}</a>` : "";
  function ficheAppPr(fa) {
    if (!fa) return "";
    const l = (titre, val) => `<p class="note"><b>${titre} :</b> ${val && val !== "inconnu" ? esc(val) : `<span class="gris">inconnu</span>`}</p>`;
    const liens = [lienPr(fa.site, "Site"), lienPr(fa.app, "Fiche de l’app")].filter(Boolean).join(" · ");
    return `<div class="preuve"><p class="note"><b>La fiche de l’app</b> (remplie par Samuel, sources ci-dessous)</p>
      ${l("Ce qu’elle fait", fa.quoi)}${l("Pour qui", fa.pour_qui)}${l("Le problème réglé", fa.probleme)}${l("Comment elle fait de l’argent", fa.argent)}
      <p class="note"><b>Signes de succès :</b>${(fa.succes || []).length ? "" : ` <span class="gris">inconnu</span>`}</p>${(fa.succes || []).length ? `<ul class="note-liste">${fa.succes.map((y) => `<li>${esc(y.fait)}${y.source ? ` (${lienPr(y.source, "source")}${y.date ? `, ${esc(y.date)}` : ""})` : y.date ? ` (${esc(y.date)})` : ""}</li>`).join("")}</ul>` : ""}
      <p class="note"><b>Liens :</b> ${liens || `<span class="gris">inconnu</span>`}</p>
      <p class="note"><b>Pourquoi au Québec :</b>${(fa.quebec || []).length ? "" : ` <span class="gris">inconnu</span>`}</p>${(fa.quebec || []).length ? `<ul class="note-liste">${fa.quebec.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}</div>`;
  }
  function ficheProspecteur(d, x, ecrire) {
    const [mot, cls] = STATUTS_PR[x.statut] || [x.statut, "neutre"], o = x.donnees || {};
    const ligne = (titre, val) => val ? `<p class="note"><b>${titre} :</b> ${esc(val)}</p>` : "";
    const fiches = prosDe(d).fiches, decisions = prosDe(d).decisions.filter((y) => y.fiche_id === x.id);
    const occupe = PR.enCours.has(x.id) ? "disabled" : "";
    const geste = (g, m, pale = true) => `<button class="btn${pale ? " pale" : ""}" type="button" data-pros-geste="${g}" data-id="${esc(x.id)}" ${occupe}>${m}</button>`;
    const verif = (prosDe(d).verifications || []).find((v) => v.fiche_id === x.id), vr = verif ? verif.resultat || {} : null;
    const iaBtn = ecrire && x.sorte === "app" ? `<button class="btn pale" type="button" data-pros-ia="verifier" data-id="${esc(x.id)}" ${occupe}>${PR.enCours.has(x.id) ? "Samuel cherche…" : verif ? "Revérifier" : "Vérifier"}</button>` : "";
    const gestes = !ecrire ? "" : x.statut === "envoyee" ? (iaBtn ? `<div class="gestes">${iaBtn}</div>` : "") : `<div class="gestes">${x.statut === "a_verifier" ? geste("gardee", "Garder") + geste("ecartee", "Écarter") : geste("a_verifier", "Remettre")}${geste("nouvelle", "→ Idée")}${iaBtn}</div>`;
    const [vMot, vCls] = vr ? VERDICTS_PR[vr.verdict] || VERDICTS_PR.nuance : ["", ""], fa = vr && vr.fiche;
    const vSources = vr ? (vr.sources || []).filter((s) => /^https:\/\//.test(s.url || "")) : [];
    const verification = vr ? `<div class="preuve"><p class="note"><span class="tampon ${vCls}">${esc(vMot)}</span> <b>Vérifiée par Samuel</b> ${esc(moment(verif.le))}</p>
      ${vr.resume ? `<p>${esc(vr.resume)}</p>` : ""}${ligne("Prix aujourd’hui", vr.prix)}${ligne("Avis", vr.avis)}${ligne("Ce qui a changé", vr.ecart)}
      ${(vr.plaintes || []).length ? `<p class="note"><b>Plaintes qui reviennent :</b></p><ul class="note-liste">${vr.plaintes.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}
      ${(vr.concurrents || []).length ? `<p class="note"><b>Déjà au Québec ou au Canada :</b></p><ul class="note-liste">${vr.concurrents.map((y) => `<li>${esc(y)}</li>`).join("")}</ul>` : ""}
      ${(vr.doutes || []).length ? `<p class="note gris"><b>Pas trouvé ou incertain :</b> ${vr.doutes.map(esc).join(" · ")}</p>` : ""}
      ${vSources.length ? `<p class="note"><b>Sources de Samuel :</b> ${vSources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.titre || s.url.replace(/^https:\/\//, ""))}</a>`).join(" · ")}</p>` : ""}
      <p class="note gris">Coût : ${esc(cadPr(Number(verif.cout_usd || 0) * TAUX_PR))} · ${esc(verif.recherches || 0)} recherches web</p></div>` : "";
    const notes = Array.isArray(x.notes) && x.notes.length === 6 ? `<p class="note"><b>Détail de la note :</b> ${CRITERES_PR.map((c, i) => `${c} ${esc(x.notes[i])}/5`).join(" · ")}</p>` : "";
    const liees = (o.apps_liees || []).map((cle) => fiches.find((y) => y.cle === cle)).filter(Boolean);
    const destination = x.sorte === "app" ? "" : ecrire && x.statut !== "envoyee"
      ? `<p class="note"><label>Destination <select data-pros-dest="${esc(x.id)}"><option value="">—</option>${Object.entries(DEST_PR).map(([k, m]) => `<option value="${k}" ${x.destination === k ? "selected" : ""}>${m}</option>`).join("")}</select></label></p>`
      : ligne("Destination", DEST_PR[x.destination]);
    const sources = (x.sources || []).filter((s) => /^https:\/\//.test(s.url || ""));
    return `<article class="fiche" id="pros-${esc(x.id)}">
      <div class="tete"><span class="tampon ${cls}">${esc(mot)}</span>${x.segment ? `<span>${esc(x.segment)}</span>` : ""}${x.score != null ? `<span title="Note d’étude, pas encore vérifiée">Note exploratoire ${esc(x.score)}/100</span>` : x.sorte === "app" ? `<span class="gris">Pas notée</span>` : ""}${x.sorte === "idee" ? `<span class="tampon neutre">Hypothèse</span>` : ""}${vr ? `<span class="tampon ${vCls}" title="Vérification de Samuel">Vérifiée : ${esc(vMot.toLowerCase())}</span>` : ""}${x.destination ? `<span>${esc(DEST_PR[x.destination] || "")}</span>` : ""}</div>
      <h3 class="objet">${esc(x.nom)}</h3>
      ${fa && fa.quoi && fa.quoi !== "inconnu" ? `<p>${esc(fa.quoi)}</p>` : x.sorte === "app" ? `<p class="note gris">Ce que fait l’app : pas encore complété par Samuel.${x.resume ? ` Ce qui accroche, selon l’étude : ${esc(x.resume)}` : ""}</p>` : x.resume ? `<p>${esc(x.resume)}</p>` : ""}
      ${gestes}
      <details class="plus"${vr && PR.ouvert === x.id ? " open" : ""}><summary>Détail</summary>
      ${ficheAppPr(fa)}${verification}${vr ? `<p class="note gris"><b>Ce que disait l’étude du 17 décembre :</b></p>` : ""}
      ${ligne("Prix observé", o.prix)}${ligne("Signal de demande", o.demande)}${ligne("Ce qui accroche", o.friction)}${ligne("Idée avec l’IA", o.idee_ia)}
      ${ligne("Acquisition (hypothèse)", o.acquisition)}${ligne("Barrières (hypothèse)", o.barrieres)}${notes}
      ${ligne("Problème", o.probleme)}${ligne("Hypothèse", o.hypothese)}${ligne("Pour qui", o.cible)}${ligne("Prix à tester (hypothèse)", o.prix_test)}${ligne("Canal", o.canal)}${ligne("Premier test", o.test)}${ligne("Plan de validation", o.plan)}
      ${liees.length ? `<p class="note"><b>Apps d’où vient le concept :</b> ${liees.map((y) => `<button class="lien" type="button" data-pros-voir="${esc(y.nom)}">${esc(y.nom)}</button>`).join(", ")}</p>` : ""}
      ${x.sorte === "idee" ? `<p class="note alerte"><b>Idée de l’IA :</b> aucun client, prix ni concurrent vérifié. À valider avant tout développement.</p>` : ""}
      ${destination}
      <div class="preuve"><p class="note"><b>Sources :</b> ${sources.length ? sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.titre || s.url.replace(/^https:\/\//, ""))}</a>`).join(" · ") : "aucune (concept ou idée de l’étude)"}</p></div>
      <p class="note gris">${o.origine && /^Samuel/.test(o.origine) ? `Proposée par ${esc(o.origine)}${o.theme ? ` (thème : ${esc(o.theme)})` : ""}` : `Étude du ${esc(x.observe_le ? jour(`${x.observe_le}T12:00`) : "?")}`} · à vérifier</p>
      ${x.statut === "envoyee" ? `<p class="note"><b>Envoyée :</b> Communication › Idée › Nouvelle app <button class="lien" type="button" data-pros-nouvelles="1">Voir</button></p>` : ""}
      ${decisions.length ? `<p class="note"><b>Historique :</b></p><ul class="note-liste">${decisions.map((y) => `<li>${esc(moment(y.le))} : ${esc((STATUTS_PR[y.apres] || [y.apres])[0])}. ${esc(y.raison)}</li>`).join("")}</ul>` : ""}
      </details></article>`;
  }
  function sectionProspecteur(d) {
    const p = prosDe(d), sous = "Des apps qui marchent déjà, à refaire mieux et moins cher, et des idées d’apps nouvelles. Tout vient d’une étude du 17 décembre 2026 : prix, avis et notes sont à vérifier avant de décider.";
    if (p.erreur) return section("Le Prospecteur", sous, `<div class="bandeau">Le Prospecteur n’a pas pu être lu : ${esc(p.erreur)}. <button class="lien" data-aller="actualiser">Réessayer</button></div>`);
    const ecrire = etat.role !== "lecture", dansSorte = p.fiches.filter((x) => x.sorte === PR.sorte);
    const segments = [...new Set(dansSorte.map((x) => x.segment).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
    if (PR.segment && !segments.includes(PR.segment)) PR.segment = "";
    const mots = sansAccent(PR.cherche).split(/\s+/).filter(Boolean);
    const trouve = (x) => { const t = sansAccent([x.nom, x.segment, x.resume, ...Object.values(x.donnees || {}).flat()].join(" ")); return mots.every((m) => t.includes(m)); };
    const filtrees = dansSorte.filter((x) => (!PR.segment || x.segment === PR.segment) && trouve(x));
    const vues = filtrees.filter((x) => x.statut === PR.statut)
      .sort((a, b) => PR.tri === "nom" ? a.nom.localeCompare(b.nom, "fr") : (b.score ?? -1) - (a.score ?? -1) || a.nom.localeCompare(b.nom, "fr"));
    const bouton = (attr, k, m, actif) => `<button class="filtre" type="button" ${attr}="${k}" aria-pressed="${actif}">${m}</button>`;
    const depense = Number(p.depense_mois_usd || 0) * TAUX_PR;
    const aCompleter = lotPr(p);
    const lot = ecrire && PR.sorte === "app" && (aCompleter.length || PR.lot) ? ` <button class="btn pale" type="button" data-pros-lot ${PR.lot ? "disabled" : ""}>${PR.lot ? `Samuel complète ${PR.lot.fait + 1} sur ${PR.lot.total}…` : `${aCompleter.length > 1 ? `Compléter les ${aCompleter.length} meilleures fiches` : "Compléter la dernière fiche"} (≈ ${cadPr(aCompleter.length * 0.25)})`}</button>` : "";
    const ia = `<p class="note">Samuel ce mois-ci : <b>${esc(cadPr(depense))}</b> sur ${esc(cadPr(PLAFOND_PR_CAD))}. « Vérifier » une app coûte environ 0,25 $; « Proposer des idées », environ 0,05 $.${lot}${ecrire && PR.sorte === "idee" ? ` <button class="btn pale" type="button" data-pros-ia="idees" ${PR.idees ? "disabled" : ""}>${PR.idees ? "Samuel réfléchit…" : "Proposer des idées"}</button>` : ""}</p>`;
    return section("Le Prospecteur", sous,
      ia + `<div class="filtres" role="group" aria-label="Sorte">${SORTES_PR.map(([k, m]) => bouton("data-pros-sorte", k, `${m} (${p.fiches.filter((x) => x.sorte === k).length})`, PR.sorte === k)).join("")}</div>` +
      `<div class="filtres" role="group" aria-label="État">${Object.entries(STATUTS_PR).map(([k, [m]]) => bouton("data-pros-statut", k, `${m} (${filtrees.filter((x) => x.statut === k).length})`, PR.statut === k)).join("")}</div>` +
      `<div class="filtres terr-outils"><input type="search" id="pros-cherche" placeholder="Chercher un nom, un métier, une idée" value="${esc(PR.cherche)}" aria-label="Chercher dans Le Prospecteur">
        ${segments.length > 1 ? `<label class="filtre-app">Segment <select data-pros-segment><option value="">Tous</option>${segments.map((s) => `<option ${PR.segment === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>` : ""}
        <label class="filtre-app">Ordre <select data-pros-tri><option value="note" ${PR.tri === "note" ? "selected" : ""}>Note d’abord</option><option value="nom" ${PR.tri === "nom" ? "selected" : ""}>Nom</option></select></label></div>` +
      liste(vues.slice(0, PR.montre).map((x) => ficheProspecteur(d, x, ecrire)), p.fiches.length ? "Aucune fiche dans cette liste." : "Aucune fiche pour l’instant.") +
      (vues.length > PR.montre ? `<p><button class="btn pale" type="button" data-pros-plus="1">Voir ${Math.min(20, vues.length - PR.montre)} de plus (${vues.length - PR.montre} restantes)</button></p>` : ""));
  }
  // Compléter les fiches (Francois, 18 décembre 2026) : les 50 apps les mieux notées dont la fiche n’est pas encore remplie,
  // une à la fois. S’arrête au plafond de 15 $ par mois (la fonction refuse) ou si on quitte la page.
  const LOT_PR = 50;
  const lotPr = (p) => p.fiches.filter((x) => x.sorte === "app").sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, LOT_PR)
    .filter((x) => !((p.verifications || []).find((v) => v.fiche_id === x.id)?.resultat || {}).fiche);
  async function lotProspecteur() {
    const l = lotPr(prosDe(etat.d)); if (!l.length) return;
    if (!(await confirmer({ titre: `Compléter ${l.length} fiches?`, texte: `Samuel remplit la fiche de chaque app (ce qu’elle fait, pour qui, le problème, l’argent, les succès avec leurs sources, les liens, le Québec), une à la fois, les mieux notées d’abord. Environ ${cadPr(l.length * 0.25)} et une minute par fiche : gardez cette page ouverte. Il s’arrête au plafond de 15 $ par mois. Ce qu’il ne trouve pas reste « inconnu ».`, bouton: "Compléter" }))) return;
    PR.lot = { fait: 0, total: l.length }; rendre();
    let ok = 0;
    for (const x of l) {
      PR.enCours.add(x.id); rendre();
      try { const r = await appelProspecteur({ action: "verifier", fiche: x.id }); const p = prosDe(etat.d); p.verifications = [r.verification, ...(p.verifications || [])]; ok++; }
      catch (err) { PR.enCours.delete(x.id); toast(`${x.nom} : ${err.message}`, true); if (/Plafond/.test(err.message)) break; }
      PR.enCours.delete(x.id); PR.lot.fait++; rendre();
    }
    PR.lot = null; rendre(); toast(`${ok} fiche${ok > 1 ? "s" : ""} complétée${ok > 1 ? "s" : ""}.`);
  }
  async function decisionProspecteur(x, geste) {
    const nouvelle = geste === "nouvelle";
    const r = await confirmer({ titre: nouvelle ? `« ${x.nom} » vers Nouvelle app` : `${geste === "gardee" ? "Garder" : geste === "ecartee" ? "Écarter" : "Remettre à vérifier"} « ${x.nom} »`,
      texte: nouvelle ? "Une idée sera ajoutée dans Communication › Idée › Nouvelle app, onglet « Reçu », avec les sources. Rien n’est lancé ni validé. Pourquoi?" : "Pourquoi? La raison reste dans l’historique de la fiche.",
      bouton: nouvelle ? "Envoyer" : geste === "gardee" ? "Garder" : geste === "ecartee" ? "Écarter" : "Remettre", raison: true,
      raisonMot: "Raison (obligatoire)", raisonExemple: nouvelle ? "ex. marché prouvé, à valider avec 10 entrevues" : geste === "ecartee" ? "ex. trop loin de nos clients" : "ex. prix élevé, clients mécontents" });
    if (!r) return;
    if (r.raison.length < 3) return toast("Écrivez une raison (3 caractères au moins).", true);
    PR.enCours.add(x.id); rendre();
    try {
      const f = nouvelle ? await rpc("prospecteur_vers_nouvelle", { p_id: x.id, p_raison: r.raison }) : await rpc("prospecteur_decider", { p_id: x.id, p_statut: geste, p_raison: r.raison });
      const p = prosDe(etat.d), i = p.fiches.findIndex((y) => y.id === x.id); if (i >= 0) p.fiches[i] = f;
      if (f.statut !== x.statut) p.decisions.unshift({ fiche_id: x.id, avant: x.statut, apres: f.statut, raison: r.raison, le: new Date().toISOString() });
      if (nouvelle) { etat.trouv = undefined; } // la liste Nouvelle app sera relue à la prochaine ouverture
      toast(nouvelle ? "Ajoutée dans Communication › Idée › Nouvelle app." : `${x.nom} : ${STATUTS_PR[f.statut][0].toLowerCase()}.`);
    } catch (err) { toast(err.message, true); }
    PR.enCours.delete(x.id); rendre();
  }
  async function samuelProspecteur(geste, x) {
    if (geste === "verifier") {
      if (!(await confirmer({ titre: `Vérifier « ${x.nom} »?`, texte: "Samuel cherche sur le web le prix, les avis et les concurrents d’aujourd’hui, puis dit si l’étude tient. Il remplit aussi la fiche de l’app (ce qu’elle fait, pour qui, l’argent, les succès sourcés, le Québec). Environ 0,25 $, compté dans le plafond de 15 $ par mois. Une minute environ. La fiche reste à vérifier : vous décidez.", bouton: "Vérifier" }))) return;
      PR.enCours.add(x.id); rendre();
      try {
        const r = await appelProspecteur({ action: "verifier", fiche: x.id });
        const p = prosDe(etat.d); p.verifications = [r.verification, ...(p.verifications || [])]; PR.ouvert = x.id;
        toast(`${x.nom} : ${(VERDICTS_PR[r.verification.resultat.verdict] || VERDICTS_PR.nuance)[0].toLowerCase()}. Le résultat est dans « Détail ».`);
      } catch (err) { toast(err.message, true); }
      PR.enCours.delete(x.id); return rendre();
    }
    const r = await confirmer({ titre: "Proposer des idées", texte: "Samuel propose 3 idées d’apps nouvelles sur ce thème (sans recherche web, environ 0,05 $). Elles arrivent dans « Idée de l’IA », à vérifier.", bouton: "Proposer", raison: true, raisonMot: "Thème", raisonExemple: "ex. clubs sportifs, petites garderies, propriétaires de chalets" });
    if (!r) return;
    if (r.raison.length < 3) return toast("Écrivez un thème (3 caractères au moins).", true);
    PR.idees = true; rendre();
    try {
      const d = await appelProspecteur({ action: "idees", theme: r.raison });
      const p = prosDe(etat.d); p.fiches = [...(d.idees || []), ...p.fiches];
      PR.sorte = "idee"; PR.statut = "a_verifier"; PR.cherche = ""; PR.segment = "";
      toast(`${(d.idees || []).length} idées ajoutées, à vérifier.`);
    } catch (err) { toast(err.message, true); }
    PR.idees = false; rendre();
  }
  $("#page").addEventListener("click", (e) => {
    if (e.target.closest("[data-pros-lot]")) { if (!PR.lot) lotProspecteur(); return; }
    const ia = e.target.closest("[data-pros-ia]");
    if (ia) { const x = ia.dataset.id ? prosDe(etat.d).fiches.find((y) => y.id === ia.dataset.id) : null; if (ia.dataset.prosIa === "idees" ? !PR.idees : x && !PR.enCours.has(x.id)) samuelProspecteur(ia.dataset.prosIa, x); return; }
    const b = e.target.closest("[data-pros-sorte],[data-pros-statut],[data-pros-plus],[data-pros-geste],[data-pros-voir],[data-pros-nouvelles]"); if (!b) return;
    if (b.dataset.prosSorte) { PR.sorte = b.dataset.prosSorte; PR.montre = 20; return rendre(); }
    if (b.dataset.prosStatut) { PR.statut = b.dataset.prosStatut; PR.montre = 20; return rendre(); }
    if (b.dataset.prosPlus) { PR.montre += 20; return rendre(); }
    if (b.dataset.prosVoir) { PR.sorte = "app"; PR.cherche = b.dataset.prosVoir; PR.segment = ""; const x = prosDe(etat.d).fiches.find((y) => y.sorte === "app" && y.nom === b.dataset.prosVoir); if (x) PR.statut = x.statut; rendre(); const el = x && document.getElementById(`pros-${x.id}`); if (el) el.scrollIntoView({ block: "center" }); return; }
    if (b.dataset.prosNouvelles) { NA.etape = "recu"; return aller("nouvelles"); }
    const x = prosDe(etat.d).fiches.find((y) => y.id === b.dataset.id); if (x && !PR.enCours.has(x.id)) decisionProspecteur(x, b.dataset.prosGeste);
  });
  $("#page").addEventListener("change", async (e) => {
    if (e.target.matches("[data-pros-segment]")) { PR.segment = e.target.value; PR.montre = 20; return rendre(); }
    if (e.target.matches("[data-pros-tri]")) { PR.tri = e.target.value; return rendre(); }
    const id = e.target.dataset && e.target.dataset.prosDest; if (!id) return;
    try {
      const f = await rpc("prospecteur_destination", { p_id: id, p_destination: e.target.value || null });
      const p = prosDe(etat.d), i = p.fiches.findIndex((y) => y.id === id); if (i >= 0) p.fiches[i] = f;
      toast("Destination changée."); rendre();
    } catch (err) { toast(err.message, true); rendre(); }
  });
  $("#page").addEventListener("input", (e) => {
    if (e.target.id !== "pros-cherche") return;
    PR.cherche = e.target.value; PR.montre = 20; const pos = e.target.selectionStart; rendre();
    const f = document.getElementById("pros-cherche"); if (f) { f.focus(); f.setSelectionRange(pos, pos); }
  });
  function ficheBrouillon(d, b) {
    const dec = vigieDe(d).decouvertes.find((x) => x.id === b.decouverte_id), ouvert = etat.brouillonOuvert === b.id;
    const champ = (mot, val) => `<p><b>${mot} :</b> ${esc(val || "—")}</p>`;
    return `<article class="fiche brouillon${ouvert ? " ouvert" : ""}" id="brouillon-${esc(b.id)}" tabindex="-1">
      <span class="tampon attente">${b.statut === "a_valider" ? "À valider" : esc(b.statut)}</span>
      <div class="tete">${puce(b.app)}<span class="tampon neutre">Simulation</span>${b.demo ? tamponDemo : ""}<span>créé ${esc(moment(b.cree))}</span><span>${b.origine === "vigie" ? "depuis La Vigie" : "saisi à la main"}</span></div>
      <div class="champs">${champ("Objectif", b.objectif)}${champ("Public", b.public_cible)}${champ("Canal proposé", b.canal)}${champ("Offre", b.offre)}${champ("Action de conversion", b.appel_action)}${champ("Mesure prévue", b.mesure)}</div>
      ${b.decouverte_id ? `<p class="note"><b>Découverte liée :</b> ${dec ? esc(dec.titre) : "introuvable dans cet espace"}${(b.preuves || [])[0] && b.preuves[0].extrait ? ` · preuve : « ${esc(b.preuves[0].extrait)} »` : ""}</p>
        <div class="gestes"><button class="btn pale" data-voir-decouverte="${esc(b.decouverte_id)}">Voir</button></div>` : ""}
    </article>`;
  }
  // Activation : sur 30 jours, la part des groupes (ou comptes) qui ont fait leur première vraie tâche. Jamais de chiffre inventé.
  const MOTS_ACTIVATION = { fanion: ["groupe créé", "groupes créés", "a joué sa première partie", "ont joué leur première partie"] };
  function activationApp(d, app) {
    const a = (d.gtmActivation || []).find((x) => x.app === app);
    if (!a || !a.demarres) return null;
    const m = MOTS_ACTIVATION[app] || ["compte démarré", "comptes démarrés", "a fait sa première tâche", "ont fait leur première tâche"];
    return { taux: a.taux, texte: `${a.premiere_tache} sur ${a.demarres} ${a.demarres > 1 ? m[1] : m[0]} ${a.premiere_tache > 1 ? m[3] : m[2]} (30 derniers jours)` };
  }
  function vueGtm(d) {
    const g = gtmDe(d), fa = activationApp(d, "fanion"), sy = d.gtmSynchro;
    if (g.erreur) return section("GTM", "", `<div class="bandeau">Le GTM n’a pas pu être lu : ${esc(g.erreur)}. <button class="lien" data-aller="actualiser">Réessayer</button></div>`);
    const brouillons = g.brouillons.filter(pourApp), produits = g.produits.filter(pourApp);
    return `<section class="section">${tuilesListe([
        ["Brouillons", brouillons.length, `${brouillons.filter((b) => b.statut === "a_valider").length} à valider`, ""],
        ["Campagnes", 0, "aucune lancée (simulation)", ""],
        fa ? ["Activation · Le Fanion", `${fa.taux} %`, fa.texte, ""] : ["Activation · Le Fanion", "", "", sy && sy.pret === false ? "Données indisponibles : Le Fanion n’a pas pu être lu au complet." : sy && sy.erreur ? `Données indisponibles : ${sy.erreur}` : "Données indisponibles : aucun groupe créé dans les 30 derniers jours."]] /* tuile « Dépenses » retirée : l’argent est dans Finance (Francois, 12 décembre 2026) */).replace('<div class="tuiles">', '<div class="tuiles gtm-tuiles">').replace(/<\/div>$/, `<a class="tuile tuile-lien" href="https://claude.ai/artifact/Jn87fvXRSZGEGk8UXTBb8F" target="_blank" rel="noopener noreferrer"><span class="tuile-mot">Plan de lancement</span><small>Le Commis, puis Le Fanion : étapes, dates et seuils. S’ouvre dans Claude.</small></a></div>`) /* tableau blanc du plan de lancement en tuile (Francois, 15 décembre 2026) */}</section>` +
      section("Mode d’exécution", "",
        table([{ t: "" }, { t: "État" }, { t: "Détail" }], [
          [`<span class="nom">Mode</span>`, `<span class="tampon attente">Simulation</span>`, "Le GTM prépare et trace; il n’envoie, ne publie et n’achète rien."],
          [`<span class="nom">Budget publicitaire</span>`, "<b>0 $</b>", "Aucune dépense permise."],
          [`<span class="nom">Arrêt d’urgence</span>`, `<span class="tampon neutre">Pas nécessaire</span>`, "Il sera vérifié avant chaque envoi quand un canal réel sera raccordé."]], "")) +
      section("Brouillon", "Chaque brouillon garde le lien vers sa découverte et ses preuves. Un deuxième clic ou une relance retrouve le même brouillon.",
        liste(brouillons.map((b) => ficheBrouillon(d, b)), `Aucun brouillon${etat.app ? ` pour ${esc(nomApp[etat.app])}` : ""}. Créez-en un depuis une découverte de La Vigie.`)) +
      section("Fiche produit", "Elles préremplissent les brouillons : promesse, public, canal et action de conversion.",
        table([{ t: "App" }, { t: "Promesse" }, { t: "Public" }, { t: "Action de conversion" }],
          produits.map((p) => [`${puce(p.app)}${p.demo ? `<small>fiche de démonstration, à compléter</small>` : ""}`, esc(p.promesse), esc(p.public_cible), esc(p.action_conversion)]),
          "Aucune fiche produit dans cet espace.")) +
      section("Campagne", "", `<p class="vide">Aucune campagne.</p>`) +
      section("Résultat", "Attribués aux campagnes quand les événements des apps seront raccordés.",
        table([{ t: "Mesure" }, { t: "Valeur" }], [
          [`<span class="nom">Activation · Le Fanion</span><small>vrais groupes, lus sans rien changer dans l’app</small>`, fa ? `<b>${fa.taux} %</b><small>${esc(fa.texte)}</small>` : indispo("Aucun groupe créé dans les 30 derniers jours, ou Le Fanion n’a pas pu être lu.")],
          [`<span class="nom">Activation · autres apps</span>`, indispo("Pas encore raccordées : Le Commis et Le Débours viennent ensuite.")],
          [`<span class="nom">Conversion payante</span>`, indispo("Les paiements ne sont pas encore reliés aux campagnes.")],
          [`<span class="nom">Coûts attribués</span>`, indispo("Aucune campagne.")]], "")) +
      section("Canal", "", table([{ t: "Canal" }, { t: "État" }], [
        [`<span class="nom">Courriel</span><small>Cloudflare Email Sending, déjà utilisé par les réponses de la console</small>`, tamponRaccord],
        [`<span class="nom">Page de démonstration</span>`, tamponRaccord],
        [`<span class="nom">Réseaux sociaux</span>`, tamponRaccord],
        [`<span class="nom">Publicité payante</span>`, `<span class="tampon refus">Bloquée</span><small>simulation, 0 $</small>`]], ""));
  }
  // Créer un brouillon GTM : un seul appel à la fois par découverte; en cas d’échec, la découverte reste et le bouton revient
  async function creerBrouillon(id) {
    etat.creations = etat.creations || {};
    if (etat.creations[id]) return;
    etat.creations[id] = true; rendre();
    try {
      const r = await rpc("gtm_brouillon_depuis_decouverte", { p_decouverte: id });
      const b = r.brouillon, g = gtmDe(etat.d);
      etat.d.gtm = { ...g, brouillons: [b, ...g.brouillons.filter((x) => x.id !== b.id)] };
      delete etat.creations[id];
      ouvrirBrouillon(b.id, r.cree ? "Brouillon créé dans le GTM." : "Ce brouillon existait déjà : le voici.");
    } catch (e) {
      delete etat.creations[id]; rendre();
      toast(`Le brouillon n’a pas pu être créé (${e.message}). La découverte reste là : réessayez.`, true);
    }
  }
  function ouvrirBrouillon(id, message) {
    const b = gtmDe(etat.d).brouillons.find((x) => x.id === id);
    etat.brouillonOuvert = id; if (b) etat.app = b.app;
    etat.vue = "gtm"; rendre();
    const el = document.getElementById(`brouillon-${id}`);
    if (el) { el.scrollIntoView({ block: "center" }); el.focus({ preventScroll: true }); }
    if (message) toast(message);
  }
  // ---------- Automatisations (tranche 3) : tâches planifiées réelles de la base du Commis (pg_cron, heures en UTC)
  const TACHES = { "rappel-bilan": { app: "commis", mot: "Rappel du bilan", detail: "texto aux foyers qui n’ont pas fait leur bilan" } };
  const ETATS_TACHE = { succeeded: ["Réussi", ""], failed: ["Échec", "refus"], running: ["En cours", "attente"], starting: ["Démarre", "attente"] };
  // Prochain passage d’un horaire « minute heure * * * » (le seul format utilisé); sinon null
  function prochainCron(h) {
    const p = String(h || "").trim().split(/\s+/);
    if (p.length !== 5 || p.slice(2).some((x) => x !== "*")) return null;
    const liste = (x, max) => (x === "*" ? [...Array(max).keys()] : x.split(",").map(Number));
    const mins = liste(p[0], 60), heures = liste(p[1], 24);
    if ([...mins, ...heures].some((n) => !Number.isInteger(n))) return null;
    const now = new Date();
    for (let j = 0; j < 2; j++) for (const hh of [...heures].sort((a, b) => a - b)) for (const mm of [...mins].sort((a, b) => a - b)) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + j, hh, mm));
      if (d > now) return d;
    }
    return null;
  }
  const tuilesListe = (l) => `<div class="tuiles">${l.map(([mot, v, detail, raison]) => `<div class="tuile"><span class="tuile-mot">${mot}</span>${raison ? `<b class="indispo">Indisponible</b><small>${esc(raison)}</small>` : `<b>${v}</b><small>${detail}</small>`}</div>`).join("")}</div>`;
  function vueAutomatisations(d, quoi) {
    const f = etat.factures, recus = (d.courriels || []).filter((c) => c.sens === "recu").sort((a, b) => t(b.cree) - t(a.cree));
    const gris = (s) => `<span class="gris">${esc(s)}</span>`;
    const taches = (d.auto || []).map((x) => {
      const info = TACHES[x.nom] || { app: "holdingai", mot: x.nom, detail: "" }, [mot, cls] = ETATS_TACHE[x.etat] || [x.etat || "Jamais lancée", "neutre"], pro = x.active ? prochainCron(x.horaire) : null;
      return [`${puce(info.app)} <span class="nom">${esc(info.mot)}</span><small>${esc(info.detail)}${info.detail ? " · " : ""}horaire ${esc(x.horaire)} (UTC)</small>`,
        x.dernier ? `${esc(moment(x.dernier))}<small>${x.passages_7j} passage${x.passages_7j > 1 ? "s" : ""} en 7 jours</small>` : gris("jamais"),
        x.active ? (pro ? esc(moment(pro)) : gris("horaire non reconnu")) : gris("tâche arrêtée"),
        x.echecs_7j ? `<b>${x.echecs_7j} en 7 jours</b>${x.erreur ? `<small>${esc(x.erreur)}</small>` : ""}` : gris("aucune en 7 jours"),
        gris("—"), x.active ? `<span class="tampon ${cls}">${esc(mot)}</span>` : `<span class="tampon neutre">Arrêtée</span>`];
    });
    const services = () => section("Service", "La console lit ces passages; elle ne peut pas encore mettre un service en pause ni l’arrêter. Les commandes paraîtront ici quand un service les prendra en charge.",
      table([{ t: "Service" }, { t: "Dernier passage" }, { t: "Prochain passage" }, { t: "Erreur" }, { t: "Dépense" }, { t: "État" }], [
        [`<span class="nom">La Vigie</span><small>${esc(pl(vigieDe(d).missions.length, "mission", "missions"))}, lancement manuel (« Lancer maintenant » dans La Vigie)</small>`,
          ((x) => x ? esc(moment(x)) : gris("jamais"))(vigieDe(d).missions.map((m) => m.dernier_passage).filter(Boolean).sort().pop()), gris("aucun prévu"), vigieDe(d).erreur ? esc(vigieDe(d).erreur) : ((n) => n ? `${pl(n, "source", "sources")} en erreur` : gris("—"))((vigieDe(d).sources || []).filter((x) => x.etat === "erreur").length), esc(cad(vigieDe(d).missions.reduce((t, m) => t + Number(m.depense_mois_usd || 0), 0) * TAUX)), `<span class="tampon">Manuel</span>`],
        [`<span class="nom">GTM</span><small>mode simulation · aucun canal raccordé</small>`, gris("—"), gris("—"), gris("—"), "0 $", `<span class="tampon attente">Simulation</span>`],
        [`<span class="nom">Courriels reçus</span><small>notés dans Courriels</small>`, recus.length ? esc(moment(recus[0].cree)) : gris("aucun"), "À chaque courriel", gris("—"), gris("—"), `<span class="tampon">Raccordé</span>`],
        [`<span class="nom">Lecture des factures</span><small>Anthropic, Twilio, Stripe</small>`, f && f.lu ? esc(moment(f.lu)) : gris("pas encore dans cette séance"), "À l’ouverture de Coûts", f && f.erreur ? esc(f.erreur) : gris("—"), gris("—"), `<span class="tampon">Raccordé</span>`]], ""));
    const planifiees = () => section("Tâche planifiée", "Lues dans la base du Commis. « Réussi » veut dire que la base a bien lancé l’appel; le résultat de l’envoi est dans les journaux de la fonction.",
        d.autoErreur ? `<div class="bandeau">Les tâches planifiées n’ont pas pu être lues : ${esc(d.autoErreur)}.</div>` :
        table([{ t: "Tâche" }, { t: "Dernier passage" }, { t: "Prochain passage" }, { t: "Erreur" }, { t: "Dépense" }, { t: "État" }], taches, "Aucune tâche planifiée dans la base du Commis.") +
        `<p class="note">Tâches des autres bases (Tiroir, Gousset, Seuil et Voûte, Compte L’Établi, Fanion) : <b>indisponibles</b>, pas encore lues par la console.</p>`);
    return quoi === "taches" ? planifiees() : services();
  }

  // Applications d’une autre marque : une carte par app, avec son état et son adresse; les chiffres viendront d’un lien en lecture avec chaque app
  const ETATS_MARQUE = { beta: ["Bêta", "attente"], en_ligne: ["En ligne", "ok"], pas_en_ligne: ["Pas en ligne", "neutre"], veille: ["En veille", "neutre"] };
  function chiffresMarque(a) {
    const c = a.chiffres;
    if (!a.pont) return `<p class="note">Chiffres (comptes, activité) : à brancher.</p>`;
    if (!c) return `<p class="note">Lecture des chiffres…</p>`;
    if (c.erreur) return `<p class="note alerte">Chiffres non lus : ${esc(c.erreur)}</p>`;
    const k = (n, l) => `<div><dt>${esc(l)}</dt><dd>${esc(String(n ?? "—"))}</dd></div>`;
    const usd = (x) => cad(Number(x || 0) * TAUX); // affiché en $ CA (Francois, 17 décembre 2026)
    return `<dl class="marque-chiffres">${k(c.comptes?.total, "Comptes")}${k(c.comptes?.nouveaux_7j, "Nouveaux (7 j)")}${k(c.comptes?.actifs_7j, "Actifs (7 j)")}
      ${k(c.recus?.lus, "Reçus lus")}${k(c.recus?.echecs, "Lectures ratées")}${k(c.depenses?.a_verifier, "Dépenses à vérifier")}${k(usd(c.cout_ia_usd?.derniers_30j), "Coût IA (30 j)")}</dl>`;
  }
  function vueMarqueApps(d, nom) {
    const l = d.marqueApps;
    if (!l) return `<p class="charge">Lecture…</p>`;
    if (l.erreur) return `<p class="vide alerte">Les apps de ${esc(nom)} n’ont pas pu être lues : ${esc(l.erreur)}</p>`;
    if (!l.length) return section("Liste", "", `<p class="vide">« ${esc(nom)} » : aucune app inscrite pour l’instant.</p>`);
    const carte = (a) => { const [mot, ton] = ETATS_MARQUE[a.statut] || [a.statut, "neutre"];
      return `<article class="app-carte marque-app"><div class="marque-app-tete"><h3>${esc(a.nom)}</h3><span class="tampon ${ton}">${esc(mot)}</span></div>
        ${a.description ? `<p class="marque-app-desc">${esc(a.description)}</p>` : ""}
        <p class="marque-app-lien">${a.adresse ? `<a href="${esc(a.adresse)}" target="_blank" rel="noopener">Ouvrir l’app ↗</a>` : `<span class="gris">Pas encore d’adresse</span>`}</p>
        ${chiffresMarque(a)}</article>`; };
    return section("Liste", `Les apps de ${esc(nom)}. Leurs chiffres viendront quand chacune sera reliée à la console.`, `<div class="grille-apps">${l.map(carte).join("")}</div>`);
  }
  // ---------- Mosaika : les trois marques et les objectifs de l’année 1 (propriétaire seulement, Francois, 15 décembre 2026)
  // Les objectifs et les noms des marques viennent de la base (console_objectifs, console_espaces), jamais du code (dépôt public).
  function vueMosaika(d) {
    const m = d.mosaika;
    if (!m) return `<p class="charge">Lecture des marques et des objectifs…</p>`;
    const f = etat.factures; if (!f) factures();
    const lignes = f && !f.erreur ? calculFrais(f) : null;
    const ventes = lignes && lignes.st.pret && lignes.lignes ? [...lignes.lignes.values()].reduce((x, l) => x + l.ventes, 0) : null;
    const payantsEtabli = APPS.map(([a]) => chiffresApp(d, a)).filter((x) => x.clients != null && !x.erreur).reduce((x, c) => x + c.clients, 0);
    const appsDe = (mq) => Array.isArray(mq.apps) ? mq.apps : [];
    const payantsAutres = m.marques.flatMap(appsDe).map((a) => a.chiffres && a.chiffres.comptes && a.chiffres.comptes.payants).filter((x) => x != null);
    const reel = { etabli_payants: payantsEtabli, renfort_payants: payantsAutres.reduce((x, n) => x + n, 0), revenu_mois: ventes };
    const nb = (n) => new Intl.NumberFormat("fr-CA").format(n);
    const valeur = (o, n) => n == null ? "—" : o.unite === "cad_mois" ? `${cad(n)} / mois` : nb(n);
    const objectifs = Array.isArray(m.objectifs) ? m.objectifs : [];
    const ligneObj = (o) => { const n = reel[o.mesure], c = Number(o.cible), pc = n == null ? 0 : Math.min(100, Math.round(100 * n / c));
      const note = o.mesure === "revenu_mois" ? (n == null ? "Ventes Stripe pas encore lues." : "Ventes des 30 derniers jours, lues dans Stripe.")
        : o.mesure === "renfort_payants" && !payantsAutres.length ? "Aucun forfait payant lu pour l’instant." : "Clients payants lus par la console.";
      return `<article class="fiche objectif"><div class="objectif-tete"><b>${esc(o.libelle)}</b><span class="objectif-chiffres"><span class="objectif-reel">${esc(valeur(o, n))}</span> sur ${esc(valeur(o, c))}</span></div>
        <progress class="barre-prog" max="100" value="${pc}" aria-label="${esc(o.libelle)} : ${pc} %">${pc} %</progress>
        <p class="note">${esc(note)}${o.echeance ? ` Échéance : ${esc(o.echeance)}.` : ""}</p></article>`; };
    const blocObj = m.objectifs && m.objectifs.erreur ? `<p class="vide alerte">Objectifs non lus : ${esc(m.objectifs.erreur)}</p>`
      : objectifs.length ? `<div class="objectifs">${objectifs.map(ligneObj).join("")}</div>` : `<p class="vide">Aucun objectif inscrit.</p>`;
    // Une carte par marque
    const k = (n, l) => `<div><dt>${esc(l)}</dt><dd>${esc(n == null ? "—" : typeof n === "number" ? nb(n) : n)}</dd></div>`;
    const apps = ((d.compte || {}).apps || []).filter((a) => a.active !== false && cleApp(a.slug) !== "holdingai" && a.slug !== "holdingai");
    const parStatut = (l, cle) => l.filter((a) => (a.statut || "") === cle).length;
    const etabli = (d.espaces || []).find((x) => x.id === "etabli") || { nom: "L’Établi" };
    const gens = personnesCrm(d).filter((p) => !horsCompte(p));
    const carteEtabli = `<article class="app-carte marque-carte"><h3>${esc(etabli.nom)}</h3><dl class="marque-chiffres">${k(apps.length, "Apps")}${k(parStatut(apps, "beta"), "En bêta")}${k(parStatut(apps, ""), "En ligne")}${k(parStatut(apps, "veille"), "En veille")}
      ${k(gens.length, "Utilisateurs")}${k(payantsEtabli, "Clients payants")}${k(cadUsd(coutsDe(d)), "Coût IA (30 j)")}</dl></article>`;
    const carteAutre = (mq) => { const l = appsDe(mq), ch = l.map((a) => a.chiffres).filter((c) => c && !c.erreur);
      const somme = (f) => ch.length ? ch.reduce((x, c) => x + (Number(f(c)) || 0), 0) : null;
      const STAT = { beta: "Bêta", en_ligne: "En ligne", pas_en_ligne: "Pas en ligne", veille: "En veille" };
      return `<article class="app-carte marque-carte"><h3>${esc(mq.nom)}</h3>${mq.apps && mq.apps.erreur ? `<p class="note alerte">Non lue : ${esc(mq.apps.erreur)}</p>`
        : !l.length ? `<p class="vide">Aucune app inscrite pour l’instant.</p>`
        : `<dl class="marque-chiffres">${k(l.length, "Apps")}${k(l.filter((a) => a.statut === "beta").length, "En bêta")}${k(l.filter((a) => a.statut === "en_ligne").length, "En ligne")}
          ${k(somme((c) => c.comptes && c.comptes.total), "Comptes")}${k(payantsAutres.length ? somme((c) => c.comptes && c.comptes.payants) : 0, "Clients payants")}${k(ch.length ? cadUsd(somme((c) => c.cout_ia_usd && c.cout_ia_usd.derniers_30j)) : null, "Coût IA (30 j)")}</dl>
          <p class="note">${l.map((a) => `${esc(a.nom)} : ${esc(STAT[a.statut] || a.statut)}`).join(" · ")}</p>`}</article>`; };
    return section("Objectif de l’année 1", "Le plan Mosaika. Ce sont des repères, pas des contraintes.", blocObj) +
      section("Marque", "Chaque marque, ses apps et ses chiffres. Les comptes de l’équipe et d’essai ne sont pas comptés pour L’Établi.",
        `<div class="grille-apps marques">${carteEtabli}${m.marques.map(carteAutre).join("")}</div>`);
  }
  function rendre() {
    const d = etat.d; if (!d) return;
    // Marques (Mosaika – Console, 15 décembre 2026) : L’Établi garde toutes ses pages; une autre marque n’a que des pages vides
    // tant que ses apps ne sont pas branchées. Les noms des marques viennent de la base (console_espaces), jamais du code.
    const autreMarque = !!etat.espace && etat.espace !== "etabli";
    const n = autreMarque ? 0 : aTraiter(d).n + vigieDe(d).decouvertes.filter((x) => x.statut === "a_examiner").length + gtmDe(d).brouillons.filter((b) => b.statut === "a_valider").length
      + problemesCrm().filter((p) => p.statut === "ouvert" && !p.simule).length;
    // Engins juste au-dessus de Journal (Francois, 14 décembre 2026)
    const outils = etat.role === "proprio" ? [...OUTILS.slice(0, -1), ["engins", "Engin"], OUTILS[OUTILS.length - 1], ["acces", "Accès"]] : OUTILS;
    if (ANCIENNES[etat.vue]) etat.vue = ANCIENNES[etat.vue];
    const sections = etat.role === "proprio" ? [["mosaika", "Mosaika"], ...SECTIONS] : SECTIONS.filter(([k]) => k !== "travail" && k !== "developpement"); // vue des trois marques, en tête (Francois, 15 décembre 2026)
    const feuilles = [...sections, ...outils].flatMap(([k]) => (SOUS[k] ? SOUS[k].map(([x]) => x) : [k])).filter((x) => x !== "acces" || etat.role === "proprio");
    if (!feuilles.includes(etat.vue) && !pageApp(etat.vue) && etat.vue !== "terrains") etat.vue = "aujourdhui";
    const v = etat.vue, terrains = v === "terrains", estApp = pageApp(v) || terrains; // Terrains : Le Fanion › Opérations (12 décembre 2026)
    const actif = estApp ? "applications" : PARENT[v] || v;
    // Menu : un bouton par rubrique; une rubrique à sous-onglets ouvre son premier sous-onglet
    // Contenu et Soutien : leurs rubriques forment un sous-menu dans le menu, sans pastilles en haut de la page
    // Le CRM garde ses onglets internes (#crm/organisations…) : son sous-menu y mène directement
    const sousDe = (k) => k === "crm" ? CRM_ONGLETS.map(([x, m]) => ["crm/" + x, m, v === "crm" && (etat.crmOnglet || "utilisateurs") === x]) : SOUS[k].filter(([x]) => x !== "acces" || etat.role === "proprio").map(([x, m]) => [x, m, v === x]);
    const sousMenu = (k, mot) => `<div class="sous-menu" role="group" aria-label="${esc(mot)}">${sousDe(k).map(([x, m, ici]) => `<button class="onglet sous" data-vue="${x}" ${ici ? 'aria-current="page"' : ""}>${esc(m)}</button>`).join("")}</div>`;
    // Sous-rubriques repliées : seule la rubrique ouverte montre les siennes; un clic sur une rubrique l’ouvre (Francois, 9 décembre 2026)
    const bouton = ([k, mot]) => `<button class="onglet${SOUS_MENU.includes(k) ? " parent" : ""}" data-vue="${SOUS[k] ? SOUS[k][0][0] : k}" ${SOUS_MENU.includes(k) ? `aria-expanded="${actif === k}"` : ""} ${actif === k ? (SOUS_MENU.includes(k) ? 'aria-current="true"' : 'aria-current="page"') : ""}>${ICONES[k] || ""}<span class="mot">${mot}</span>${k === "aujourdhui" && n ? `<span class="compte">${n}</span>` : ""}${SOUS_MENU.includes(k) ? `<span class="chevron" aria-hidden="true"></span>` : ""}</button>` + (SOUS_MENU.includes(k) && actif === k ? sousMenu(k, mot) : "");
    const espaces = (d.espaces || []).length > 1 ? `<div class="espaces" role="group" aria-label="Marque">${d.espaces.map((x) => `<button type="button" class="espace" data-espace="${esc(x.id)}" aria-pressed="${x.id === etat.espace}">${esc(x.nom)}</button>`).join("")}</div>` : "";
    // « Mosaika » monte au-dessus du sélecteur de marque : elle couvre les trois marques (Francois, 16 décembre 2026)
    const enTete = sections.filter(([k]) => k === "mosaika"), reste = sections.filter(([k]) => k !== "mosaika");
    $("#onglets").innerHTML = (enTete.length ? `<div class="menu-groupe" role="group" aria-label="Mosaika">${enTete.map(bouton).join("")}</div>` : "") + espaces + `<div class="menu-groupe" role="group" aria-label="Menu principal">${reste.map(bouton).join("")}</div>` +
      `<p class="menu-titre" id="m-outils">Outils</p><div class="menu-groupe outils" role="group" aria-labelledby="m-outils">${outils.map(bouton).join("")}</div>`;
    $("#ouvrir-menu").setAttribute("aria-expanded", "false"); document.body.classList.remove("menu-ouvert");
    // Téléphone : accès rapides en bas de l’écran (Aujourd’hui, Messages, Apps, CRM, Menu)
    $("#barre-bas").innerHTML = [["aujourdhui", "À décider"], ["soutien", "Communication"], ["applications", "App"], ["crm", "CRM"]].map(([k, mot]) =>
      `<button type="button" data-vue="${SOUS[k] ? SOUS[k][0][0] : k}" ${actif === k ? 'aria-current="page"' : ""}>${ICONES[k]}<span>${mot}</span>${k === "aujourdhui" && n ? `<span class="compte">${n}</span>` : ""}</button>`).join("") +
      `<button type="button" data-menu aria-controls="cote">${ICONES.menu}<span>Menu</span></button>`;
    // Titre, sous-onglets et filtres propres à l’écran
    const va = terrains ? "fanion" : v, titre = estApp ? nomApp[va] : titreVue(v);
    const sous = SOUS[actif] && !SOUS_MENU.includes(actif) ? `<div class="onglets-app" role="tablist" aria-label="Rubrique de ${esc(titre)}">${SOUS[actif].map(([k, m]) => `<button class="onglet-app" role="tab" type="button" data-vue="${k}" aria-selected="${v === k}">${esc(m)}</button>`).join("")}</div>`
      : "";
    const mode = v === "gtm" || v === "viralite" ? `<span class="pastille-mode">Simulation · aucun envoi</span>` : etat.role === "lecture" ? `<span class="pastille-mode">Consultation seulement</span>` : "";
    // Tableau blanc des apps : un bouton en haut à droite d’Applications, l’explication en infobulle (Francois, 15 décembre 2026)
    // Tableau blanc des engins réutilisables, au même endroit sur la page Engins (Francois, 15 décembre 2026)
    // Applications : le tableau blanc est une tuile à côté de « Clients payants » (Francois, 15 décembre 2026)
    const coin = ""; // Engins : le tableau blanc est maintenant une tuile, comme sur Applications (Francois, 15 décembre 2026)
    const filtres = v === "gtm" ? `<div class="barre-filtres">${filtreApp()}</div>` : "";
    // Page d’une app : les liens « Bêta » et « App » à droite du nom; le statut en pastilles sous le nom (Francois, 13 décembre 2026)
    const tete = `<header class="tete-page"><div class="tete-ligne"><h1 tabindex="-1">${estApp ? symboleApp(va) : ""}${esc(titre)}</h1>${mode}${coin}</div>${estApp ? `<div class="ligne-statut">${pastillesStatut(d, va)}${ouvrirApp(d, va)}</div>` : `<p class="sous">${esc(autreMarque && v === "applications" ? "" : DESCRIPTIONS[v] || "")}</p>`}${sous}${filtres}</header>`;
    const vues = { aujourdhui: vueAujourdhui, travail: (x) => vueTravail(x), applications: vueActivation, contenu: (x) => { const e = AN.etape; AN.etape = "publiee"; try { return vueContenu(x); } finally { AN.etape = e; } }, terrains: () => vueTerrains(), textes: vueTextes, nouvelles: vueNouvelles, standards: () => sectionAnimateur(), vigie: vueVigie, gtm: (x) => vueGtm(x) + sectionAnnoncer(x), viralite: (x) => vueViralite(x) + sectionSondage(x), agents: (x) => vueAgents(x), "beta-direct": (x) => vueBetaDirect(x), automatisations: vueAutomatisations, trouvailles: () => vueTrouvailles(),
      veille: () => section("Source", "", table([{ t: "Source" }, { t: "État" }], (vigieDe(etat.d).sources || []).map((x) => [esc(x.nom), esc((ETATS_SRC[x.etat] || ETATS_SRC.jamais)[0])]), "Aucune source : ajoutez-en une dans une mission de La Vigie.")), taches: (x) => vueAutomatisations(x, "taches"),
      mosaika: vueMosaika, developpement: () => vueDeveloppement(), crm: vueCrm, courriels: vueCourriels, idees: vueSoutienIdees, trouvailles: () => vueTrouvailles(), echanges: () => vueEchanges(), problemes: vueProblemes, beta: vueBeta, finance: vueSommaire, revenus: vueRevenus, couts: vueCouts,
      engins: vueEngins, infra: vueInfra, "infra-envois": vueInfra, "infra-courriels": vueInfra, "infra-ou": vueInfra, journal: vueJournal, acces: vueAcces,
      commis: vueCommis, fanion: vueFanion, plumeau: vuePlumeau, tiroir: vueTiroir, gousset: vueGousset, seuil: vueSeuil, voute: vueVoute, reception: vueReception };
    if (!estApp) etat.appOnglet = "";
    const COMMUNES = ["developpement", "mosaika", "finance", "revenus", "couts", "engins", "infra", "infra-envois", "infra-courriels", "infra-ou", "journal", "acces"];
    const nomMarque = ((d.espaces || []).find((x) => x.id === etat.espace) || {}).nom || "cette marque";
    const contenu = autreMarque && v === "applications" ? vueMarqueApps(d, nomMarque)
      : autreMarque && (estApp || !COMMUNES.includes(v)) // page d’une autre marque : vide, sans lire les données de L’Établi
      ? section(nomMarque, "", `<p class="vide">« ${esc(nomMarque)} » : rien n’est encore branché dans la console. Cette page se remplira quand ses apps le seront.</p><p class="note">Finance, Infra, Engins, Journal et Accès sont communs à toutes les marques.</p>`)
      : terrains ? ongletsApp("fanion", "operations") + pillsOps("fanion", "catalogue", donneesOps("fanion").nb) + vueTerrains() : estApp && v !== "fanion" ? (etat.appOnglet === "brief" ? sectionBrief(v) : ongletsApp(v, "apercu") + apresTuiles(enBrefApp(d, v), vues[v] ? vues[v](d) : vueAppCompte(d, v)))
      : vues[v] ? vues[v](d) : vueAppCompte(d, v);
    $("#page").innerHTML = tete + bandeauDep() + contenu;
    // Les boutons marqués « data-monter » vont en haut à droite, à côté du titre de la page (CRM, Francois, 12 décembre 2026)
    $("#page").querySelectorAll("[data-monter]").forEach((el) => { const l = $("#page .tete-ligne"); if (l) l.appendChild(el); });
    // Un état vide qui annonce une erreur de lecture porte un avertissement, pas le crochet du « tout va bien »
    $("#page").querySelectorAll(".vide").forEach((p) => { if (/pas pu être lu|illisible/i.test(p.textContent)) p.classList.add("alerte"); });
    // Consultation seulement : aucun bouton de geste (le serveur les refuserait de toute façon)
    if (etat.role === "lecture") $("#page").querySelectorAll("[data-trouv],.choix-app,[data-avis],[data-debloquer],[data-foyer],[data-groupe],[data-demande],[data-courriel],[data-idee],[data-nouveaute],[data-plumeau-compte],[data-tiroir],[data-gousset],#f-nouveaute,[data-crm-ecrit],[data-statut-app],[data-testeur-actif],#f-testeurs,[data-avis-testeur-statut],[data-avis-testeur-claude],[data-animation],.anim-note,[data-idanim],#f-idanim,[data-trouv-creation],[data-ia-texte],[data-ia-changer],[data-ia-modifier],[data-ia-version],[data-ia-produite],[data-idee-anim],[data-gtm-creer],[data-vigie-statut],[data-vs],.vs-form,[data-pros-geste],[data-pros-dest],[data-pros-ia],#f-terrain,[data-terr=nouveau],[data-terr=modifier],[data-terr=retirer],[data-terr=remettre],[data-terr=refuser],[data-terr=ouvrir-demande],[data-terr=rep-regions],[data-terr=rep-une-region],[data-terr=rep-fiches],[data-terr=rep-une-fiche],[data-terr=rep-creer],[data-terr=rep-ecarter],[data-terr=rep-remettre],[data-terr=rep-crm],[data-src-retirer],[data-src-portee],#f-source,[data-deplacer],[data-ee-coche],[data-geste^=texte-],#f-texte").forEach((b) => b.remove());
    $("#pied").textContent = etat.role === "lecture" ? "Consultation seulement." : ""; // ligne « Connecté : … » retirée (Francois, 15 décembre 2026)
    document.title = "Console";  // seulement « Console » dans l’onglet (demande de Francois)
    // Adresse de l’écran (#crm/suivis, #couts…) : on peut la garder en favori ou revenir avec le bouton Précédent
    const adresse = "#" + v + (v === "crm" && etat.crmOnglet && etat.crmOnglet !== "utilisateurs" ? "/" + etat.crmOnglet : estApp && etat.appOnglet ? "/" + (etat.briefOnglet || etat.appOnglet) : "");
    if (location.hash !== adresse) history[etat.ajouterHistorique ? "pushState" : "replaceState"](null, "", adresse);
    etat.ajouterHistorique = false;
    etat.frais = null;
  }
  // Lit l’adresse (#vue ou #crm/onglet). Les anciennes adresses (#comptes, #applications…) mènent à leur nouvelle place.
  function lireAdresse() {
    let [vue, sous] = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
    if (!vue) return false;
    if (vue === "testeurs") [vue, sous] = ["crm", "testeurs"]; // ancienne adresse (avant le 11 décembre 2026)
    if (vue === "nouvelles") { vue = "idees"; etat.filtreIdee = "nouvelles"; } // ancienne adresse (Contenu › Apps, avant le 16 décembre 2026)
    if (vue === "programme-beta") [vue, sous] = ["fanion", "programme-beta"]; // ancienne adresse (Messages, avant le 13 décembre 2026)
    etat.vue = ANCIENNES[vue] || vue;
    etat.appOnglet = ["fonctions", "brief", "feuille", "docs", "programme-beta", "operations"].includes(sous) ? "brief" : ""; if (etat.appOnglet) etat.briefOnglet = sous;
    if (etat.vue === "crm" && sous === "suivis") { etat.vue = "aujourdhui"; return true; }
    if (etat.vue === "crm" && sous === "ventes") sous = "organisations";
    if (etat.vue === "crm" && sous === "testeurs") { sous = "utilisateurs"; etat.crmFiltre = "testeurs"; }
    if (etat.vue === "crm") { etat.crmOnglet = CRM_ONGLETS.some(([k]) => k === sous) ? sous : "utilisateurs"; etat.crmFiche = null; etat.crmImport = null; etat.crmOrgFiche = null; etat.crmOrgEdition = false; }
    return true;
  }
  async function charger(silence) {
    if (!silence && !etat.d) $("#page").innerHTML = `<p class="charge">Lecture des données…</p>`;
    try {
      const d = await appel({ action: "tout" });
      try { d.retour = await rpc("console_retour"); } catch (e) { d.retour = { idees: [], sondages: [], nouveautes: [] }; }
      // Le Plumeau (projet à part) : comptes, idées, nouveautés, questions à Edda et coûts, ajoutés aux listes communes
      try {
        const p = await pont({ action: "tout" });
        d.plumeau = { comptes: p.comptes || [] };
        d.retour.idees = [...d.retour.idees, ...(p.idees || [])].sort((a, b) => t(b.cree) - t(a.cree));
        d.retour.nouveautes = [...(d.retour.nouveautes || []), ...(p.nouveautes || [])].sort((a, b) => t(b.cree) - t(a.cree));
        d.commis.questions = [...(d.commis.questions || []), ...(p.questions || [])].sort((a, b) => t(b.cree) - t(a.cree));
        d.couts = [...(d.couts || []), ...(p.couts || [])];
      } catch (e) { d.plumeau = { comptes: [], erreur: e.message }; }
      // Le Tiroir et Le Gousset (projets à part), lus en parallèle
      const [ti, go, se, co, fa, be, cl] = await Promise.allSettled([pontApp("tiroir", { action: "tout" }), pontApp("gousset", { action: "tout" }), pontApp("seuil", { action: "tout" }), pontApp("compte", { action: "tout" }), pontApp("fanion", { action: "fanion" }), appel({ action: "betas" }), appel({ action: "classement" })]);
      CLASSE = cl.status === "fulfilled" ? cl.value.classement || {} : {}; classeErreur = cl.status === "fulfilled" ? "" : cl.reason.message;
      // Adresses bêta qui répondent; si la vérification échoue, la page Applications le dit
      d.betasErreur = be.status !== "fulfilled"; BETAS = d.betasErreur ? {} : be.value.betas || {};
      // Le Fanion : groupes, avis et demandes de jeux lus dans sa base Supabase (plus Firebase, 6 décembre 2026)
      d.fanion = fa.status === "fulfilled" ? fa.value : { pret: false, erreur: fa.reason.message, groupes: [], avis: [], demandes: [] };
      d.seuilvoute = se.status === "fulfilled" ? se.value : { seuil: [], voute: [], erreur: se.reason.message };
      d.compte = co.status === "fulfilled" ? co.value : { comptes: [], apps: [], erreur: co.reason.message };
      // Les animations des jeux et des tournois (jeu-*, comp-*) sont dans le code du Fanion, sans adresse d’aperçu :
      // le bêta les montre quand même avec ?apercu=<clé> (Francois, 16 décembre 2026 : « pourquoi aperçu n’a pas d’animation »)
      for (const a of d.compte.animations || []) if (!a.apercu_url && /^(jeu|comp)-/.test(a.cle || "")) a.apercu_url = `https://beta.lefanion.ai/?apercu=${encodeURIComponent(a.cle)}`;
      d.retour.idees = [...(d.retour.idees || []), ...ideesDuCompte(d.compte.idees)].sort((a, b) => t(b.cree) - t(a.cree));
      d.tiroir = ti.status === "fulfilled" ? ti.value : { foyers: [], paiements: [], erreur: ti.reason.message };
      d.gousset = go.status === "fulfilled" ? go.value : { comptes: [], demandes: [], erreur: go.reason.message };
      d.couts = [...(d.couts || []), ...((d.tiroir || {}).couts || [])];
      await chargerEspace(d);
      etat.d = d; etat.courriel = d.courriel || ""; etat.role = d.role || "lecture"; rendre();
      crmCharger(); // le CRM se lit à part, puis la page se met à jour
    } catch (e) {
      if (e.code === 401) { await sb.auth.signOut(); BRIEFS = {}; $("#page").innerHTML = ""; montrerPorte("Votre session est terminée. Reconnectez-vous."); }
      else if (e.code === 403) { await sb.auth.signOut(); BRIEFS = {}; $("#page").innerHTML = ""; montrerPorte("Ce compte n'a pas accès à la console.", true); }
      else if (etat.d) toast(e.message, true);
      else $("#page").innerHTML = `<p class="vide">Les données n'ont pas pu être lues (${esc(e.message)}). Rechargez la page pour réessayer.</p>`;
    }
  }
  // Espaces, La Vigie et le GTM : lus pour l’espace choisi seulement (le serveur refuse les autres)
  // Apps d’une autre marque, avec leurs chiffres lus par leur lien en lecture (adresse dans la base, colonne pont; totaux seulement)
  async function lireMarqueApps(espace) {
    let l; try { l = await rpc("console_marque_apps", { p_espace: espace }); } catch (e) { return { erreur: e.message }; }
    await Promise.all(l.filter((a) => a.pont).map(async (a) => {
      try { const { data: s } = await sb.auth.getSession();
        const r = await fetch(a.pont, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` }, body: "{}" });
        const j = await r.json().catch(() => ({})); a.chiffres = r.ok ? j : { erreur: j.erreur || `Erreur ${r.status}` }; }
      catch (e) { a.chiffres = { erreur: e.message }; } }));
    return l;
  }
  // Vue Mosaika (propriétaire seulement) : objectifs (console_objectifs) et apps de chaque autre marque, lus en arrière-plan
  async function lireMosaika(d) {
    const autres = (d.espaces || []).filter((x) => x.id !== "etabli");
    const [ob, ...ms] = await Promise.allSettled([rpc("console_objectifs"), ...autres.map((x) => lireMarqueApps(x.id))]);
    d.mosaika = { objectifs: ob.status === "fulfilled" ? ob.value : { erreur: ob.reason.message },
      marques: autres.map((x, i) => ({ ...x, apps: ms[i].status === "fulfilled" ? ms[i].value : { erreur: ms[i].reason.message } })) };
  }
  async function chargerEspace(d) {
    try { d.espaces = await rpc("console_espaces"); } catch (e) { d.espaces = []; }
    try { d.auto = await rpc("console_automatisations"); d.autoErreur = ""; } catch (e) { d.auto = []; d.autoErreur = e.message; }
    if (!d.espaces.some((x) => x.id === etat.espace)) etat.espace = (d.espaces[0] || {}).id || "";
    if (!etat.espace) { d.vigie = { missions: [], decouvertes: [], erreur: "aucun espace ouvert à ce compte" }; d.gtm = { produits: [], brouillons: [], erreur: "aucun espace ouvert à ce compte" }; d.prospecteur = { fiches: [], decisions: [], erreur: "aucun espace ouvert à ce compte" }; return; }
    const [vi, gt, pr] = await Promise.allSettled([rpc("vigie_lire", { p_espace: etat.espace }), rpc("gtm_lire", { p_espace: etat.espace }), rpc("prospecteur_lire", { p_espace: etat.espace })]);
    d.prospecteur = pr.status === "fulfilled" ? pr.value : { fiches: [], decisions: [], verifications: [], erreur: pr.reason.message }; // La Vigie › Le Prospecteur
    // Apps d’une autre marque (console_marque_apps) : nom, état et adresse, lus de la base (Mosaika – Console, 15 décembre 2026)
    if (etat.espace !== "etabli") d.marqueApps = await lireMarqueApps(etat.espace);
    d.vigie = vi.status === "fulfilled" ? vi.value : { missions: [], decouvertes: [], erreur: vi.reason.message };
    d.gtm = gt.status === "fulfilled" ? gt.value : { produits: [], brouillons: [], erreur: gt.reason.message };
    // Activation réelle (GTM lot 1, 14 décembre 2026) : les événements du Fanion sont relus, puis comptés par la base (sans les comptes test)
    // La relecture se fait en arrière-plan (au plus une fois aux 10 minutes) pour ne pas ralentir l’ouverture de la console.
    // GTM › Agents (base de la console) et Bêta en direct (compte commun, lecture seulement), 15 décembre 2026
    if ((d.role || etat.role) === "proprio") { // le rôle n’est pas encore dans etat au premier chargement
      lireMosaika(d).then(() => { if (etat.vue === "mosaika") rendre(); });
      lireAgents(d).then(() => { if (["agents", "applications"].includes(etat.vue)) rendre(); });
      pontApp("compte", { action: "beta_entonnoir" }).then((r) => { d.betaEntonnoir = r; }, (e) => { d.betaEntonnoir = { erreur: e.message }; }).then(() => { if (["agents", "applications"].includes(etat.vue)) rendre(); });
    }
    const lireActivation = async () => { try { d.gtmActivation = (await rpc("gtm_aujourdhui", { p_espace: etat.espace })).activation || []; } catch (e) { d.gtmActivation = null; } };
    await lireActivation();
    if (etat.espace === "etabli" && !(Date.now() - (etat.gtmSynchroLe || 0) < 10 * 60e3)) {
      etat.gtmSynchroLe = Date.now();
      appel({ action: "gtm.synchro" }).then(async (r) => { d.gtmSynchro = r; if (r.recus) { await lireActivation(); if (etat.vue === "gtm") rendre(); } })
        .catch((e) => { d.gtmSynchro = { erreur: e.message }; etat.gtmSynchroLe = 0; });
    }
  }
  async function agir(corps, fait, frais) {
    try { await appel(corps); etat.frais = frais || null; toast(fait); await charger(true); }
    catch (e) { toast(e.message, true); }
  }

  // Petite fenêtre de saisie (réponse à une idée, nouveauté)
  function saisir({ titre, info, texte, bouton, champTitre, statut, statutActuel, etiquette, exemple }) {
    return new Promise((res) => {
      const dlg = $("#dlg-saisie");
      $('label[for="sa-texte"]').textContent = etiquette || "Texte"; $("#sa-texte").placeholder = exemple || "";
      $("#sa-titre").textContent = titre; $("#sa-info").textContent = info || "";
      $("#sa-l-titre").hidden = !champTitre; $("#sa-champ-titre").value = ""; $("#sa-champ-titre").required = !!champTitre;
      $("#sa-texte").value = texte || ""; $("#sa-ok").textContent = bouton;
      $("#sa-l-statut").hidden = !statut;
      if (statut) $("#sa-statut").value = statutActuel === "recue" ? "etudiee" : statutActuel;
      $("#sa-form").onsubmit = (e) => { e.preventDefault(); dlg.close(); res({ titre: $("#sa-champ-titre").value.trim(), texte: $("#sa-texte").value.trim(), statut: statut ? $("#sa-statut").value : undefined }); };
      $("#sa-annuler").onclick = () => { dlg.close(); res(null); };
      dlg.showModal(); setTimeout(() => (champTitre ? $("#sa-champ-titre") : $("#sa-texte")).focus(), 30);
    });
  }
  // Testeurs bêta : le bouton dit le nombre de codes; la création renvoie la liste à jour
  $("#page").addEventListener("input", (e) => {
    if (e.target.id !== "in-nb-codes") return;
    const n = Math.max(1, Math.min(100, Number(e.target.value) || 1)); etat.nbCodes = n;
    $("#b-creer-codes").textContent = `Créer ${n} code${n > 1 ? "s" : ""}`;
  });
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-testeurs") return;
    e.preventDefault();
    const nombre = Number($("#in-nb-codes").value), prefixe = $("#in-prefixe").value.trim().toUpperCase() || "BETA", b = $("#b-creer-codes"), app = $("#in-app-codes").value;
    etat.nbCodes = nombre; etat.prefixeCodes = prefixe; etat.appCodes = app; b.disabled = true;
    try { const r = await pontApp("compte", { action: "testeurs_creer", nombre, prefixe, app }); etat.d.compte.testeurs = r.testeurs; rendre(); toast(`${(r.crees || []).length} codes créés.`); }
    catch (err) { b.disabled = false; toast(err.message, true); }
  });
  // Banque d’idées d’animation : ajouter une idée
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-idanim") return;
    e.preventDefault();
    const b = e.target.querySelector("button[type=submit]"), titre = $("#in-ia-titre").value.trim(); if (!titre) return;
    b.disabled = true;
    const f = { titre, section: $("#in-ia-section").value, description: $("#in-ia-desc").value.trim() }, choisie = $("#in-ia-app").value;
    try {
      if (choisie) { const x = await ajouterAnim(f, choisie); rendre(); return toast(`« ${x.titre} » ajoutée à la banque.`); }
      b.textContent = "Philippe lit l’idée…";
      const p = await appelAvis({ action: "philippe_app", idee: f });
      if (p.sur && p.app) { const x = await ajouterAnim(f, p.app); rendre(); return toast(`« ${x.titre} » ajoutée à la banque. Philippe l’a mise dans ${nomApp[p.app] || p.app}.`); }
      PHIL = { ...f, app: p.app, autres: p.autres, raison: p.raison }; rendre();
    } catch (err) { b.disabled = false; b.textContent = "Ajouter"; toast(err.message, true); }
  });
  // Philippe, le gestionnaire : quand il doute de l’app d’une nouvelle animation, il le demande ici (rien n’est ajouté avant la réponse)
  let PHIL = null;
  function blocPhilippe() {
    if (!PHIL) return "";
    const choix = [PHIL.app, ...(PHIL.autres || [])].filter(Boolean);
    return `<div class="bandeau philippe"><p><b>Philippe se demande : pour quelle app est « ${esc(PHIL.titre)} »?</b>${PHIL.raison ? ` ${esc(PHIL.raison)}` : ""}</p>
      <div class="gestes">${choix.map((k) => `<button class="btn pale" type="button" data-philippe="${esc(k)}">${esc(nomApp[k] || k)}</button>`).join("")}
      <label class="choix-app">Autre <select data-philippe-autre><option value="">Choisir…</option>${APPS_TROUV.filter((k) => k !== "holdingai" && !choix.includes(k)).map((k) => `<option value="${k}">${esc(nomApp[k] || k)}</option>`).join("")}</select></label>
      <button class="lien" type="button" data-philippe="">Annuler</button></div></div>`;
  }
  async function ajouterAnim(f, app) {
    const r = await pontApp("compte", { action: "idee_animation_ecrire", app, titre: f.titre, section: f.section, description: f.description, source: "equipe", etape: "idee" });
    etat.d.compte.idees_animation = [r.idee, ...(etat.d.compte.idees_animation || [])]; AN.ajout = false; return r.idee;
  }
  async function reponsePhilippe(app) {
    const f = PHIL; PHIL = null; if (!app || !f) return rendre();
    try { const x = await ajouterAnim(f, app); toast(`« ${x.titre} » ajoutée à la banque, dans ${nomApp[app] || app}.`); } catch (err) { PHIL = f; toast(err.message, true); }
    rendre();
  }
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-philippe]"); if (b) reponsePhilippe(b.dataset.philippe); });
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-an-ajout]"); if (!b) return;
    AN.ajout = b.dataset.anAjout === "ouvrir"; if (AN.ajout) { AN.etape = "idee"; AN.id = null; } else PHIL = null;
    rendre(); if (AN.ajout) { const i = $("#in-ia-titre"); if (i) i.focus(); }
  });
  $("#page").addEventListener("change", (e) => { if (e.target.matches && e.target.matches("[data-philippe-autre]") && e.target.value) reponsePhilippe(e.target.value); });
  $("#page").addEventListener("submit", (e) => {
    if (e.target.id !== "f-nouveaute") return;
    e.preventDefault();
    agir({ action: "commis.nouveaute", titre: $("#in-nv-titre").value, texte: $("#in-nv-texte").value, app: $("#in-nv-app").value }, `Nouveauté annoncée dans ${nomApp[$("#in-nv-app").value] || "l'app"}.`);
  });

  // ---------- gestes
  // Navigation : le titre de la page reçoit le focus (clavier et lecteur d'écran)
  const aller = (vue) => {
    if (vue === "actualiser") return $("#actualiser").click();
    if (vue === "testeurs") vue = "crm/testeurs";
    if (vue === "crm/suivis") vue = "aujourdhui";
    if (vue === "crm/ventes") vue = "crm/organisations";
    if (vue === "crm/testeurs") { vue = "crm/utilisateurs"; etat.crmFiltreVoulu = "testeurs"; }
    if (vue.startsWith("crm/")) { etat.crmOnglet = vue.slice(4); etat.crmFiche = null; etat.crmImport = null; etat.crmOrgFiche = null; etat.crmOrgEdition = false; vue = "crm"; }
    // Page d’une app : « commis/fonctions » ouvre son onglet Brief
    if (vue === "nouvelles") { etat.filtreIdee = "nouvelles"; vue = "idees"; } // Contenu › Apps est dans Messages › Idées (16 décembre 2026)
    if (vue === "programme-beta") vue = "fanion/programme-beta"; // Programme bêta : quitte Messages pour la page de chaque app (Francois, 13 décembre 2026)
    const sousBrief = (/\/(fonctions|brief|feuille|docs|programme-beta|operations)$/.exec(vue) || [])[1];
    etat.appOnglet = sousBrief ? "brief" : ""; if (sousBrief) etat.briefOnglet = sousBrief;
    vue = vue.replace(/\/(fonctions|brief|feuille|docs|programme-beta|operations)$/, "");
    vue = ANCIENNES[vue] || vue;
    // Changer de rubrique par le menu remet les filtres à zéro; un sous-onglet garde le filtre d'application
    if (PARENT[vue] !== PARENT[etat.vue] || !PARENT[vue]) etat.app = "";
    if (vue === "crm" && etat.vue !== "crm") { etat.crmFiche = null; etat.crmImport = null; etat.crmOrgFiche = null; etat.crmOrgEdition = false; etat.crmApp = ""; }
    etat.vue = vue; etat.ajouterHistorique = true; rendre(); window.scrollTo({ top: 0 });
    const h = $("#page h1"); if (h) h.focus({ preventScroll: true });
  };
  // Bouton Précédent du navigateur, ou adresse tapée à la main
  window.addEventListener("popstate", () => { if (etat.d && lireAdresse()) { rendre(); window.scrollTo({ top: 0 }); } });
  // Téléphone : le menu se replie derrière le bouton « Menu »
  $("#ouvrir-menu").addEventListener("click", () => {
    const ouvert = document.body.classList.toggle("menu-ouvert");
    $("#ouvrir-menu").setAttribute("aria-expanded", String(ouvert));
    if (ouvert) { const b = $("#onglets [aria-current]") || $("#onglets button"); if (b) b.focus(); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("menu-ouvert")) { document.body.classList.remove("menu-ouvert"); $("#ouvrir-menu").setAttribute("aria-expanded", "false"); $("#ouvrir-menu").focus(); } });
  $("#onglets").addEventListener("click", (e) => { const b = e.target.closest("[data-vue]"); if (b) aller(b.dataset.vue); });
  $("#barre-bas").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.hasAttribute("data-menu")) { $("#ouvrir-menu").click(); window.scrollTo({ top: 0 }); } else { aller(b.dataset.vue); window.scrollTo({ top: 0 }); } });
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-aller],[data-gtm-creer],[data-vigie-statut],[data-ouvrir-brouillon],[data-voir-decouverte],[data-filtre-vigie],[data-vigie-partie]"); if (!b) return;
    if (b.dataset.aller) return aller(b.dataset.aller);
    if (b.dataset.gtmCreer) return creerBrouillon(b.dataset.gtmCreer);
    if (b.dataset.ouvrirBrouillon) return ouvrirBrouillon(b.dataset.ouvrirBrouillon);
    if (b.dataset.filtreVigie) { etat.filtreVigie = b.dataset.filtreVigie; return rendre(); }
    if (b.dataset.vigiePartie) { etat.vigiePartie = b.dataset.vigiePartie; return rendre(); }
    if (b.dataset.voirDecouverte) {
      const x = vigieDe(etat.d).decouvertes.find((y) => y.id === b.dataset.voirDecouverte);
      etat.filtreVigie = x ? (x.statut === "pertinent" ? "archive" : x.statut) : "a_examiner"; etat.vue = "vigie"; rendre();
      const el = document.getElementById(`decouverte-${b.dataset.voirDecouverte}`); if (el) el.scrollIntoView({ block: "center" });
      return;
    }
    if (b.dataset.vigieStatut) {
      const id = b.dataset.vigieStatut, statut = b.dataset.statut; b.disabled = true;
      try {
        await rpc("vigie_decouverte_statut", { p_id: id, p_statut: statut });
        const x = vigieDe(etat.d).decouvertes.find((y) => y.id === id); if (x) x.statut = statut;
        // « Pertinent » : la fiche reste à l’écran, dans « Pertinentes », avec « On en fait quoi ? »
        if (statut === "pertinent") { VG.plusTard.delete(id); etat.filtreVigie = "pertinent"; rendre(); const el = document.getElementById(`decouverte-${id}`); if (el) el.scrollIntoView({ block: "center" }); return toast("Pertinente. On en fait quoi ?"); }
        rendre(); toast(`Découverte : ${STATUTS_DECOUVERTE[statut][0].toLowerCase()}.`);
      } catch (err) { b.disabled = false; toast(err.message, true); }
    }
  });
  // Filtres propres aux écrans : application (La Vigie, GTM), sous-onglets (Soutien, Finance, GTM, CRM)
  $("#page").addEventListener("change", (e) => { if (e.target.matches("[data-filtre-app]")) { etat.app = e.target.value; etat.brouillonOuvert = null; rendre(); const s = $("#page [data-filtre-app]"); if (s) s.focus(); } });
  $("#page").addEventListener("click", (e) => {
    const b = e.target.closest("[data-vue],[data-crm-onglet],[data-crm-app],[data-crm-org],[data-idees-source],[data-filtre-beta],[data-comm-via],[data-filtre-probleme],[data-filtre-aiguillage],[data-filtre-apps],[data-ops-prod],[data-ops]"); if (!b) return;
    if (b.dataset.vue) return aller(b.dataset.vue);
    if (b.dataset.crmOnglet) { etat.crmOnglet = b.dataset.crmOnglet; etat.crmFiche = null; etat.crmImport = null; etat.crmOrgFiche = null; etat.crmOrgEdition = false; etat.vue = "crm"; etat.ajouterHistorique = true; rendre(); return; }
    if (b.hasAttribute("data-crm-app")) { etat.crmApp = b.dataset.crmApp || ""; etat.crmOnglet = "utilisateurs"; etat.crmFiche = null; etat.crmImport = null; etat.crmOrgFiche = null; etat.crmOrgEdition = false; etat.vue = "crm"; etat.ajouterHistorique = true; rendre(); window.scrollTo({ top: 0 }); return; }
    if (b.dataset.crmOrg) { etat.crmRecherche = b.dataset.crmOrg; etat.crmOnglet = "utilisateurs"; etat.ajouterHistorique = true; rendre(); return; }
    if (b.dataset.commVia) { etat.commVia = b.dataset.commVia; rendre(); return; }
    if (b.dataset.filtreBeta) { etat.filtreBeta = b.dataset.filtreBeta; rendre(); return; }
    if (b.dataset.ideesSource) { etat.ideesSource = b.dataset.ideesSource; rendre(); return; }
    if (b.dataset.filtreAiguillage) { etat.filtreAiguillage = b.dataset.filtreAiguillage; rendre(); }
    if (b.dataset.filtreProbleme) { etat.filtreProbleme = b.dataset.filtreProbleme; rendre(); }
    if (b.dataset.filtreApps) { etat.filtreApps = b.dataset.filtreApps; rendre(); }
    // Depuis la page Terrains (une page à part), il faut revenir à l’onglet Opérations du Fanion : avant, la pastille ne faisait rien (Francois, 12 décembre 2026)
    if (b.dataset.opsProd) { (etat.opsProd = etat.opsProd || {})[b.dataset.app] = b.dataset.opsProd; rendre(); return; }
    if (b.dataset.ops) { const k = b.dataset.app; (etat.ops = etat.ops || {})[k] = b.dataset.ops; if (etat.vue !== k || etat.appOnglet !== "brief" || etat.briefOnglet !== "operations") return aller(`${k}/operations`); rendre(); }
  });  // Banque de terrains du Fanion
  $("#page").addEventListener("click", (e) => { const b = e.target.closest("[data-terr]"); if (b) { e.preventDefault(); gesteTerrain(b); } });
  $("#page").addEventListener("submit", (e) => { if (e.target.id === "f-terrain") { e.preventDefault(); enregistrerTerrain(); } });
  // Sources de Samuel : ajouter, changer où elle sert, retirer
  $("#page").addEventListener("submit", (e) => { if (e.target.id !== "f-source") return; e.preventDefault();
    const f = new FormData(e.target), b = e.target.querySelector("button"); b.disabled = true;
    gesteSource({ p_action: "ajouter", p_nom: f.get("nom"), p_site: f.get("site"), p_portee: f.get("portee") }, "Source ajoutée.").finally(() => { b.disabled = false; }); });
  $("#page").addEventListener("change", (e) => { const id = e.target.dataset && e.target.dataset.srcPortee; if (id) gesteSource({ p_action: "portee", p_id: id, p_portee: e.target.value }, "C’est noté."); });
  $("#page").addEventListener("click", async (e) => { const b = e.target.closest("[data-src-retirer]"); if (!b) return;
    const x = (SRC.liste || []).find((y) => y.id === b.dataset.srcRetirer); if (!x) return;
    if (!(await confirmer({ titre: `Retirer ${x.nom}?`, texte: `Samuel ne consultera plus ${x.site} en priorité. Vous pourrez le rajouter plus tard.`, bouton: "Retirer" }))) return;
    gesteSource({ p_action: "retirer", p_id: x.id }, "Source retirée."); });
  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-terr-ajout") return; e.preventDefault();
    const v = (i) => (document.getElementById(i) || {}).value?.trim() || "", nom = v("tt-nom"), site = siteValide(v("tt-site")), lieu = lieuChoisi(), bt = e.target.querySelector("button");
    // Le site est obligatoire à l’ajout à la main (Francois, 14 décembre 2026); une page Facebook ou Chronogolf fait l’affaire
    if (!site) { toast("Le site web du club est obligatoire : son site, ou à défaut sa page Facebook ou Chronogolf.", true); document.getElementById("tt-site").focus(); return; }
    if (!lieu.region) { toast(lieu.manque, true); return; }
    bt.disabled = true;
    try { const r = await pontApp("fanion", { action: "repertoire_ajouter", region: lieu.region, clubs: [{ nom, ville: v("tt-ville"), site, region: lieu.region, ...(lieu.pays !== "Canada" || lieu.province !== "Québec" ? { pays: lieu.pays, province: lieu.province } : {}), parcours: [] }] });
      toast(r.ajoutes ? `« ${nom} » ajouté aux reçus.` : `« ${nom} » est déjà dans la liste.`, !r.ajoutes); REP.charge = false; return chargerRepertoire(); }
    catch (err) { bt.disabled = false; toast(err.message, true); }
  });
  $("#page").addEventListener("change", (e) => { if (e.target.id === "rep-acces") { REP.acces = e.target.value; rendre(); } });
  $("#page").addEventListener("change", (e) => {
    const id = e.target.dataset && e.target.dataset.tuCoche;
    if (id) { e.target.checked ? TU.coches.add(id) : TU.coches.delete(id); rendre(); return; }
    if (e.target.id === "tu-region") { TU.region = e.target.value; rendre(); }
  });
  $("#page").addEventListener("input", (e) => {
    if (e.target.id === "tt-note") { TT.note = e.target.value; return; }
    if (e.target.id === "tu-cherche") { TU.cherche = e.target.value; const pos = e.target.selectionStart; rendre(); const f = document.getElementById("tu-cherche"); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
    else if (e.target.id === "rep-cherche") { REP.cherche = e.target.value; const pos = e.target.selectionStart; rendre(); const f = document.getElementById("rep-cherche"); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
    else if (e.target.id === "terr-filtre") { TERR.filtre = e.target.value; const pos = e.target.selectionStart; rendre(); const f = document.getElementById("terr-filtre"); if (f) { f.focus(); f.setSelectionRange(pos, pos); } }
    else if (/^par\d+$/.test(e.target.name || "") && TERR.edit) { lireTerrain(); const el = document.getElementById("terr-par"); if (el) el.textContent = parTerrain(TERR.edit) || "–"; }
  });
  $("#actualiser").addEventListener("click", async () => { BRIEFS = {}; TERR.charge = false; TERR.edit = null; REP.charge = false; etat.viralite = null; etat.aiguillage = null; etat.crmInv = null; etat.trouv = undefined; etat.avisTesteurEchec = false; for (const k in FONCTIONS) delete FONCTIONS[k]; await charger(true); toast("Données à jour."); });
  $("#sortir").addEventListener("click", async () => { await sb.auth.signOut(); etat.d = null; BRIEFS = {}; $("#page").innerHTML = ""; montrerPorte(""); });
  $("#page").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.hasAttribute("data-factures")) { etat.factures = null; rendre(); etat.plafondIA = null; factures(true); return; }
    if (b.hasAttribute("data-plafond-ia")) { etat.plafondIA = null; rendre(); return; }
    if (b.hasAttribute("data-plafond-essai")) {
      b.disabled = true;
      try {
        const { data: s } = await sb.auth.getSession();
        const r = await fetch("https://lefanion.ai/api/ia/depense", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify({ essai: true }) });
        const d = await r.json().catch(() => ({}));
        toast(r.ok ? "Texto d’essai envoyé." : d.error || `Erreur ${r.status}`, !r.ok);
      } catch (e) { toast(e.message, true); }
      b.disabled = false; return;
    }
    if (b.hasAttribute("data-vers-crm") || (b.dataset.fiche && etat.vue !== "crm")) { etat.vue = "crm"; etat.crmImport = null; etat.ajouterHistorique = true; }
    if (await clicCrm(b)) return;
    const d = etat.d;
    if (b.dataset.viralitePeriode) { etat.viralitePeriode = b.dataset.viralitePeriode; rendre(); return; }
    if (b.dataset.filtre) { etat.filtre = b.dataset.filtre; rendre(); return; }
    if (b.dataset.filtreidee) { etat.filtreIdee = b.dataset.filtreidee; rendre(); return; }
    if (b.dataset.appidee) { etat.appIdee = b.dataset.appidee; rendre(); return; }
    if (b.dataset.nouveaute) {
      const ok = await confirmer({ titre: "Retirer cette nouveauté ?", texte: "Les membres qui ne l'ont pas encore vue ne la verront pas.", bouton: "Retirer" });
      if (ok) agir({ action: "commis.nouveaute", geste: "retirer", id: b.dataset.nouveaute }, "Nouveauté retirée.");
      return;
    }
    if (b.dataset.trouvCreation) {
      const x = (etat.trouv || []).find((y) => y.id === b.dataset.trouvCreation); if (!x) return;
      const l = (x.liens || [])[0] || {}, desc = [l.titre && l.titre !== x.titre ? l.titre : "", l.url || ""].filter(Boolean).join(" · ");
      b.disabled = true;
      try {
        const r2 = await pontApp("compte", { action: "idee_animation_ecrire", app: x.app && x.app !== "aclasser" && x.app !== "holdingai" ? x.app : "fanion", titre: String(x.titre || "Trouvaille").slice(0, 200), section: "", description: desc.slice(0, 4000),
          source: "trouvaille", source_detail: "Communication › Trouvaille", etape: "recue" });
        etat.d.compte.idees_animation = [r2.idee, ...(etat.d.compte.idees_animation || [])];
        try { await appel({ action: "trouvaille.statut", id: x.id, statut: "utilisee" }); x.statut = "utilisee"; } catch (e2) { /* l’idée est créée; la trouvaille reste à marquer */ }
        rendre(); toast(`« ${r2.idee.titre} » ajoutée à « Reçu » des animations, pour ${nomApp[r2.idee.app] || r2.idee.app}.`);
      } catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.idanim) {
      const id = b.dataset.idanim, file = AN.id === id ? (AN.file || []) : null, ici = AN.etape;
      b.disabled = true; const ok = await deplacerAnims([id], b.dataset.etape);
      if (ok && file) { const tous = (etat.d.compte || {}).idees_animation || [];
        AN.id = suivante(file, id, (y) => { const x = tous.find((z) => z.id === y); return !!x && ongletAnim(x.etape) === ici; });
        rendre(); hautFiche(); if (!AN.id) setTimeout(() => finEtape(nomOnglet(ONGLETS_ANIM, ici)), 2500); return; }
      if (!ok) b.disabled = false; rendre();
      return;
    }
    if (b.dataset.iaTexte || b.dataset.iaChanger) {
      const x = ((d.compte || {}).idees_animation || []).find((y) => y.id === (b.dataset.iaTexte || b.dataset.iaChanger)); if (!x) return;
      const note = b.dataset.iaChanger ? await fenetreChangements(x) : ""; if (b.dataset.iaChanger && !note) return;
      if (b.dataset.iaChanger) { AN.note = null; toast(`« ${x.titre} » : le texte est réécrit avec vos changements, dans « Création ».`); animSuivanteApres(x.id); }
      ecrireTexteAnim(x, note);
      return;
    }
    if (b.dataset.iaModifier) {
      const x = ((d.compte || {}).idees_animation || []).find((y) => y.id === b.dataset.iaModifier); if (!x) return;
      const note = await fenetreChangements(x); if (!note) return;
      b.disabled = true;
      try { const r = await pontApp("compte", { action: "idee_animation_etape", id: x.id, etape: "a_produire", note }); Object.assign(x, r.idee); noterReaction(x, "modification", note); AN.note = null;
        toast(`« ${x.titre} » retourne à « Création » avec vos changements.`); animSuivanteApres(x.id); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.iaVersion) {
      const c = d.compte || {}, x = (c.idees_animation || []).find((y) => y.id === b.dataset.iaVersion), an = x && animDe(x); if (!an || !an.cle) return;
      if (demandeOuverte(c, an.cle)) return rendre();
      const note = await fenetreChangements(x); if (!note) return;
      b.disabled = true;
      const detail = NOUV_VERSION + an.cle; let n = null;
      try {
        // Relu juste avant : une autre fenêtre a pu faire la même demande
        const frais = await pontApp("compte", { action: "tout" }); if (frais.idees_animation) c.idees_animation = frais.idees_animation;
        if (demandeOuverte(c, an.cle)) { toast("Une nouvelle version est déjà en préparation."); return rendre(); }
        // Les modifications sont aussi gardées dans la description : rien n’est perdu si une étape échoue
        n = (await pontApp("compte", { action: "idee_animation_ecrire", app: x.app, titre: `${x.titre.slice(0, 180)} : nouvelle version`, section: SECTIONS_ANIM.includes(x.section) ? x.section : "",
          description: `Modifications voulues : ${note}`, source: "equipe", source_detail: detail, etape: "creation" })).idee;
        c.idees_animation = [n, ...c.idees_animation];
        if (x.scenario) Object.assign(n, (await pontApp("compte", { action: "idee_animation_scenario", id: n.id, scenario: x.scenario })).idee);
        Object.assign(n, (await pontApp("compte", { action: "idee_animation_etape", id: n.id, etape: "a_produire", note })).idee);
        noterReaction(x, "modification", note); AN.note = null;
        toast(`Demande envoyée dans « Création ». « ${x.titre} » reste dans l’app en attendant.`); animSuivanteApres(x.id);
      } catch (err) { if (n) { rendre(); toast(`La demande est créée, mais elle est restée dans « Création » : ${err.message}`, true); } else { b.disabled = false; toast(err.message, true); } }
      return;
    }
    if (b.dataset.iaProduite) {
      const x = ((d.compte || {}).idees_animation || []).find((y) => y.id === b.dataset.iaProduite); if (!x) return;
      const choix = document.getElementById(`ia-anim-${x.id}`); if (!choix || !choix.value) return;
      b.disabled = true;
      try { const r = await pontApp("compte", { action: "idee_animation_etape", id: x.id, etape: "produite", animation: choix.value }); Object.assign(x, r.idee); rendre(); toast(`« ${x.titre} » produite : regardez l’aperçu, puis décidez.`); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.ideeAnim) {
      const i = ((d.retour || {}).idees || []).find((y) => String(y.id) === b.dataset.ideeAnim); if (!i) return;
      const texte = String(i.texte || "").trim(), titre = (texte.split(/(?<=[.!?])\s/)[0] || texte).slice(0, 200);
      b.disabled = true;
      try { const r = await pontApp("compte", { action: "idee_animation_ecrire", app: lieuIdee(i) === "nouvelle" ? cleApp(i.app || "fanion") : lieuIdee(i), titre: titre || "Idée d’un membre", section: "", description: texte.slice(0, 4000),
          source: "membre", source_detail: `${i.prenom || "Un membre"} · ${nomApp[i.app] || i.app || ""}`.slice(0, 300), etape: "recue" });
        if (etat.d.compte) etat.d.compte.idees_animation = [r.idee, ...(etat.d.compte.idees_animation || [])];
        b.textContent = "Dans les animations"; toast(`Ajoutée à « Reçu » des animations (Le Fanion › Opérations).`); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.animation) {
      const a = ((d.compte || {}).animations || []).find((x) => x.id === b.dataset.animation); if (!a) return;
      const champ = document.getElementById(`anim-note-${a.id}`), note = champ ? champ.value.trim() : a.note || null;
      b.disabled = true;
      try { const r = await pontApp("compte", { action: "animation_decider", id: a.id, statut: b.dataset.statut, note: note || null }); Object.assign(a, r.animation); if (a.statut !== "a_approuver") noterReaction({ ...a, app: a.app || "fanion", scenario: "" }, a.statut === "refusee" ? "refus" : "acceptation", a.statut === "refusee" ? note : ""); rendre();
        toast(a.statut === "approuvee" ? `« ${a.titre} » approuvée : elle paraît dans l'app au prochain chargement.` : a.statut === "refusee" ? `« ${a.titre} » refusée.` : `« ${a.titre} » remise à approuver.`); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.avisTesteurStatut) {
      const a = ((d.compte || {}).avis_testeurs || []).find((x) => x.id === b.dataset.avisTesteurStatut); if (!a) return;
      b.disabled = true;
      try { await pontApp("compte", { action: "avis_statut", id: a.id, statut: b.dataset.statut }); a.statut = b.dataset.statut; rendre();
        toast(a.statut === "fait" ? "Avis marqué fait." : a.statut === "ecarte" ? "Avis écarté." : "Avis remis à traiter."); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.avisTesteurClaude) {
      const a = ((d.compte || {}).avis_testeurs || []).find((x) => x.id === b.dataset.avisTesteurClaude); if (!a) return;
      etat.avisTesteurEchec = false;
      return analyserAvisTesteurs([a], !!(etat.avisIdees || {})[cleAvisTesteur(a)]);
    }
    if (b.dataset.copierCode) {
      // Un code pour une app : le code et l’adresse à essayer (le bêta s’il répond, sinon le site), prêts à envoyer
      const k = b.dataset.copierApp ? cleApp(b.dataset.copierApp) : "", url = k ? BETAS[k] || SITES[k] || "" : "";
      const texte = url ? `Ton code testeur pour ${nomApp[k] || k} : ${b.dataset.copierCode}\n${url}` : b.dataset.copierCode;
      try { await navigator.clipboard.writeText(texte); toast(url ? `Code ${b.dataset.copierCode} copié avec l’adresse de ${nomApp[k] || k}.` : `Code ${b.dataset.copierCode} copié.`); } catch (err) { toast("La copie n'a pas fonctionné : sélectionnez le code à la main.", true); }
      return;
    }
    if (b.dataset.testeurActif) {
      const actif = b.dataset.actif === "1", code = b.dataset.testeurActif;
      if (!actif && !(await confirmer({ titre: `Retirer le code ${code} ?`, texte: "La personne retrouve l'app normale (sans mode bêta). Vous pourrez réactiver le code plus tard : ses choix reviendront.", bouton: "Retirer" }))) return;
      b.disabled = true;
      try { const r = await pontApp("compte", { action: "testeur_actif", code, actif }); d.compte.testeurs = r.testeurs; rendre(); toast(actif ? `Code ${code} réactivé.` : `Code ${code} retiré.`); }
      catch (err) { b.disabled = false; toast(err.message, true); }
      return;
    }
    if (b.dataset.tiroir) {
      const f = ((d.tiroir || {}).foyers || []).find((x) => x.id === b.dataset.tiroir); if (!f) return;
      if (b.dataset.geste === "retirer" && !confirm(`Retirer le forfait du foyer « ${f.nom} »? Il retombe à 5 fiches.`)) return;
      return agir({ action: "tiroir.foyer", id: f.id, geste: b.dataset.geste, paiement: b.dataset.paiement || null }, b.dataset.geste === "activer" ? `Forfait de 12 mois activé pour « ${f.nom} ».` : "Forfait retiré.");
    }
    if (b.dataset.gousset) {
      const mots = { approved: "Demande approuvée.", declined: "Demande refusée.", pending: "Demande remise en attente." };
      return agir({ action: "gousset.demande", id: b.dataset.gousset, statut: b.dataset.statut }, mots[b.dataset.statut]);
    }
    if (b.dataset.plumeauCompte) {
      const bloque = b.dataset.bloque === "1";
      if (bloque && !confirm("Couper l'IA de ce compte? Edda ne lira plus ses liens et ne répondra plus à ses questions.")) return;
      return agir({ action: "plumeau.bloquer", user_id: b.dataset.plumeauCompte, bloque }, bloque ? "IA coupée pour ce compte." : "IA rendue à ce compte.");
    }
    if (b.dataset.ideeAvis) {
      const k = b.dataset.ideeAvis, i = ((d.retour || {}).idees || []).find((x) => cleAvis(x) === k); if (!i) return;
      const encore = !!(etat.avisIdees || {})[k];
      etat.avisEnCours = { ...(etat.avisEnCours || {}), [k]: true }; rendre();
      try {
        const r = await appelAvis({ action: "avis", rafraichir: encore, idee: { id: i.id, app: i.app || "commis", type: i.type, texte: i.texte, ecran: i.ecran || null } });
        etat.avisIdees = { ...(etat.avisIdees || {}), [k]: { ...r.avis, cree: r.cree } };
      } catch (err) { toast(err.message, true); }
      delete etat.avisEnCours[k]; rendre();
      return;
    }
    if (b.dataset.idee) {
      const i = ((d.retour || {}).idees || []).find((x) => x.id === b.dataset.idee); if (!i) return;
      const g = b.dataset.g;
      if (g === "statut") return agir({ action: "commis.idee", id: i.id, statut: b.dataset.statut }, `Idée marquée « ${STATUTS[b.dataset.statut]} ».`);
      if (g === "repondre") {
        const r = await saisir({ titre: "Répondre dans l'app", info: `« ${i.texte.slice(0, 200)} »`, texte: i.reponse || `Merci ${i.prenom || ""}! `.replace(" !", "!"), bouton: "Envoyer", statut: true, statutActuel: i.statut });
        if (r) agir({ action: "commis.idee", id: i.id, reponse: r.texte, statut: r.statut }, "Réponse envoyée : la personne la verra dans l'app.");
        return;
      }
      if (g === "annoncer") {
        const r = await saisir({ titre: "Annoncer cette amélioration à tous", info: `Demandée : « ${i.texte.slice(0, 200)} »`, champTitre: true, texte: "", bouton: "Annoncer" });
        if (r) agir({ action: "commis.nouveaute", titre: r.titre, texte: r.texte, idee_id: i.id, app: i.app || "commis" }, "Nouveauté annoncée. L'idée est marquée comme faite.");
        return;
      }
    }
    if (b.dataset.debloquer) {
      const x = b.dataset.debloquer;
      if (!(await confirmer({ titre: "Débloquer?", texte: `Les prochains courriels de ${x.startsWith("@") ? "tout le domaine " + x.slice(1) : x} seront de nouveau notés dans la console.`, bouton: "Débloquer" }))) return;
      return agir({ action: "courriel.debloquer", adresse: x }, "Expéditeur débloqué.");
    }
    if (b.dataset.courriel) {
      const c = (d.courriels || []).find((x) => x.id === b.dataset.courriel), g = b.dataset.geste; if (!c) return;
      if (g === "repondre") return repondre(c);
      if (g === "effacer") {
        const n = (d.courriels || []).filter((x) => x.fil === c.fil).length;
        if (!(await confirmer({ titre: "Effacer ce courriel?", texte: `${n > 1 ? `Les ${n} messages de cet échange seront effacés` : "Ce courriel sera effacé"} de la console, pour de bon. La copie reçue dans votre boîte personnelle n'est pas touchée.`, bouton: "Effacer" }))) return;
        return agir({ action: "courriel.supprimer", id: c.id }, n > 1 ? "Échange effacé." : "Courriel effacé.");
      }
      if (g === "desabonner") {
        const mode = c.desabonner_url && c.desabonner_un_clic ? "un_clic" : c.desabonner_mailto ? "courriel" : "page";
        const texte = mode === "un_clic" ? `La console demande à ${c.de} de vous retirer de sa liste, sans ouvrir son site.`
          : mode === "courriel" ? `La console écrit à l'adresse de désabonnement de ${c.de}, depuis ${c.a}.`
          : `La page de désabonnement de ${c.de} s'ouvrira dans un nouvel onglet : confirmez-y le désabonnement.`;
        if (!(await confirmer({ titre: "Se désabonner?", texte: texte + " Pour un pourriel, mieux vaut bloquer l'expéditeur : se désabonner lui confirme que l'adresse est active.", bouton: "Désabonner" }))) return;
        try {
          const r = await appel({ action: "courriel.desabonner", id: c.id });
          if (r && r.mode === "page" && r.url) window.open(r.url, "_blank", "noopener");
          toast(r && r.mode === "page" ? "Page de désabonnement ouverte." : "Désabonnement envoyé."); await charger(true);
        } catch (e) { toast(e.message, true); }
        return;
      }
      if (g === "bloquer" || g === "bloquer-domaine") {
        const dom = c.de.split("@")[1] || "", tout = g === "bloquer-domaine";
        const qui = tout ? `toute adresse @${dom}` : c.de;
        if (!(await confirmer({ titre: `Bloquer ${qui}?`, texte: `Ses prochains courriels ne seront plus notés dans la console, et ceux déjà reçus ici seront effacés. Vous pourrez le débloquer plus bas dans cet onglet.`, bouton: "Bloquer" }))) return;
        return agir({ action: "courriel.bloquer", id: c.id, domaine: tout }, tout ? `Tout le domaine ${dom} est bloqué.` : `${c.de} est bloqué.`);
      }
      return agir({ action: "courriel.etat", id: c.id, traite: g === "traite" }, g === "traite" ? "Courriel marqué comme traité." : "Courriel remis à traiter.");
    }
    if (b.dataset.avis) {
      const [app, id] = b.dataset.avis.split(":"), cible = b.dataset.etat;
      const site = app === "commis" ? "lecommis.ai" : "lefanion.ai";
      const a = (app === "commis" ? d.commis.avis : d.fanion.avis).find((x) => String(x.id) === id); if (!a) return;
      const ok = await confirmer(cible === "publie" ? { titre: "Publier cet avis ?", texte: `Il paraîtra sur ${site}, signé ${a.prenom || "sans nom"}. La mise à jour du site peut prendre une dizaine de minutes.`, bouton: "Publier" }
        : cible === "ecarte" ? { titre: "Écarter cet avis ?", texte: "Il ne paraîtra pas sur le site et quittera la liste à traiter. Vous pourrez le remettre en attente.", bouton: "Écarter" }
        : etatAvis(a) === "publie" ? { titre: "Retirer cet avis du site ?", texte: `Il ne paraîtra plus sur ${site} et reviendra dans la liste à traiter.`, bouton: "Retirer" }
        : { titre: "Remettre cet avis en attente ?", texte: "Il reviendra dans la liste à traiter.", bouton: "Remettre" });
      if (ok) agir({ action: `${app}.avis`, id, etat: cible }, cible === "publie" ? "Avis publié." : cible === "ecarte" ? "Avis écarté." : "Avis remis en attente.", b.dataset.avis);
    } else if (b.dataset.foyer) {
      const f = d.commis.foyers.find((x) => x.id === b.dataset.foyer), g = b.dataset.geste; if (!f) return;
      const ok = await confirmer(g === "essai" ? { titre: `Prolonger l'essai de « ${f.nom} » ?`, texte: "Le foyer garde l'app complète 30 jours de plus, sans payer.", bouton: "Prolonger" }
        : g === "activer" ? { titre: `Activer « ${f.nom} » pour 12 mois ?`, texte: "À utiliser pour un paiement reçu hors Stripe ou un accès offert. Les 12 mois s'ajoutent à la fin de l'essai ou du forfait en cours.", bouton: "Activer", raison: true }
        : { titre: `Retirer le forfait de « ${f.nom} » ?`, texte: "Le foyer retombe sur son essai : s'il est terminé, les membres ne pourront plus modifier leurs listes.", bouton: "Retirer" });
      if (ok) agir({ action: "commis.foyer", id: f.id, geste: g, jours: 30, raison: ok.raison }, g === "essai" ? "Essai prolongé." : g === "activer" ? "Forfait activé pour 12 mois." : "Forfait retiré.");
    } else if (b.dataset.groupe) {
      const gr = d.fanion.groupes.find((x) => x.id === b.dataset.groupe), g = b.dataset.geste; if (!gr) return;
      const ok = await confirmer(g === "activer" ? { titre: `Activer le forfait Groupe de « ${gr.nom} » ?`, texte: "Le groupe pourra inscrire jusqu'à 32 joueurs pendant 12 mois. Si un forfait est déjà en cours, les 12 mois s'y ajoutent.", bouton: "Activer", raison: true }
        : { titre: `Retirer le forfait de « ${gr.nom} » ?`, texte: "Le groupe revient au forfait Gratuit, limité à 4 joueurs.", bouton: "Retirer" });
      if (ok) agir({ action: "fanion.groupe", id: gr.id, geste: g, raison: ok.raison }, g === "activer" ? "Forfait Groupe activé." : "Forfait retiré.");
    } else if (b.hasAttribute("data-chatgpt-retirer")) {
      const ok = await confirmer({ titre: "Retirer l’accès de ChatGPT?", texte: "ChatGPT ne pourra plus lire la console. Pour le reconnecter, il faudra approuver une nouvelle demande.", bouton: "Retirer" });
      if (ok) { try { CHATGPT = await appel({ action: "chatgpt.retirer" }); CHATGPT.appels_24h = 0; } catch (e) { CHATGPT = { erreur: e.message }; } rendre(); }
    } else if (b.dataset.acces) {
      const g = (d.acces || []).find((x) => x.id === b.dataset.acces), r = b.dataset.role; if (!g) return;
      const ok = await confirmer(!r ? { titre: `Retirer l'accès de ${g.courriel} ?`, texte: "Cette personne ne pourra plus ouvrir la console, dès maintenant.", bouton: "Retirer" }
        : r === "gestion" ? { titre: `Donner plus de pouvoirs à ${g.courriel} ?`, texte: "Cette personne pourra publier ou écarter des avis, prolonger des essais et activer ou retirer des forfaits.", bouton: "Autoriser" }
        : { titre: `Limiter ${g.courriel} à la consultation ?`, texte: "Cette personne verra tout, mais ne pourra plus rien publier ni activer.", bouton: "Restreindre" });
      if (ok) agir(r ? { action: "acces.role", id: g.id, role: r } : { action: "acces.retirer", id: g.id }, r ? "Rôle changé." : "Accès retiré.");
    } else if (b.dataset.demande) {
      agir({ action: "fanion.demande", id: b.dataset.demande }, "Demande marquée comme traitée.");
    }
  });

  // ---------- réponse à un courriel
  let reponseA = null;
  function repondre(c) {
    // Le brouillon est gardé si on referme et rouvre la réponse au même courriel
    if (!reponseA || reponseA.id !== c.id) $("#rep-texte").value = "";
    reponseA = c;
    $("#rep-titre").textContent = `Répondre à ${c.de_nom || c.de}`;
    $("#rep-info").textContent = `De ${c.a} (${nomApp[c.app]}), à ${c.repondre_a || c.de}. Objet : ${/^\s*re\s*:/i.test(c.sujet) ? c.sujet : "Re: " + (c.sujet || "")}. Son message sera cité sous votre réponse.`;
    $("#rep-msg").textContent = ""; $("#rep-ok").disabled = false;
    $("#dlg-rep").showModal(); $("#rep-texte").focus();
  }
  $("#rep-annuler").addEventListener("click", () => $("#dlg-rep").close());
  $("#rep-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const texte = $("#rep-texte").value.trim(); if (!texte || !reponseA) return;
    $("#rep-ok").disabled = true; $("#rep-msg").className = "msg"; $("#rep-msg").textContent = "Envoi…";
    try {
      const r = await appel({ action: "courriel.repondre", id: reponseA.id, texte });
      $("#dlg-rep").close(); $("#rep-texte").value = ""; reponseA = null;
      toast(r.note === false ? "Réponse envoyée, mais elle n'a pas pu être notée dans la console." : "Réponse envoyée.", r.note === false);
      await charger(true);
    } catch (err) {
      // La réponse reste à l'écran : rien n'est perdu si l'envoi échoue
      $("#rep-msg").className = "msg err"; $("#rep-msg").textContent = `${err.message} Votre réponse n'est pas partie.`; $("#rep-ok").disabled = false;
    }
  });

  $("#page").addEventListener("submit", async (e) => {
    if (e.target.id !== "f-invite") return;
    e.preventDefault();
    const courriel = $("#in-invite").value.trim().toLowerCase(), role = $("#in-role").value;
    const ok = await confirmer({ titre: `Donner l'accès à ${courriel} ?`, texte: role === "gestion" ? "Cette personne verra tous les foyers, groupes, avis et questions, et pourra publier des avis et gérer les forfaits." : "Cette personne verra tous les foyers, groupes, avis et questions, y compris les coordonnées des clients, sans pouvoir rien modifier.", bouton: "Autoriser" });
    if (ok) agir({ action: "acces.inviter", courriel, role }, "Accès donné.");
  });

  $("#page").addEventListener("submit", (e) => { if (!/^f-crm-/.test(e.target.id)) return; e.preventDefault(); soumettreCrm(e.target); });
  $("#page").addEventListener("input", (e) => {
    if (e.target.id !== "crm-q") return;
    const pos = e.target.selectionStart; etat.crmRecherche = e.target.value; rendre();
    const q = $("#crm-q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); }
  });
  $("#page").addEventListener("change", async (e) => {
    const el = e.target;
    if (el.id === "crm-etape") { etat.crmEtape = el.value || null; rendre(); }
    if (el.id === "crm-etiquette") { etat.crmEtiquette = el.value || null; rendre(); }
    if (el.dataset && el.dataset.crmPf) { (etat.crmProfil = etat.crmProfil || {})[el.dataset.crmPf] = el.value || ""; rendre(); }
    if (el.dataset && el.dataset.crmTache) { el.disabled = true; await gesteCrm({ action: "tache.faite", id: el.dataset.crmTache, faite: el.checked }, el.checked ? "Tâche faite." : null); }
    if (el.id === "crm-import-fichier" && el.files && el.files[0]) {
      if (el.files[0].size > 2e6) { toast("Fichier trop gros (2 Mo au maximum).", true); return; }
      $("#crm-import-texte").value = await el.files[0].text();
    }
  });

  // ---------- connexion par code reçu par courriel
  let courriel = "";
  const msg = (m, err) => { const el = $("#porte-msg"); el.textContent = m || ""; el.className = "msg" + (err ? " err" : ""); };
  function montrerPorte(m, err) {
    $("#console").hidden = true; $("#porte").hidden = false; $("#f-code").hidden = true; $("#f-courriel").hidden = false; msg(m, err);
  }
  $("#f-courriel").addEventListener("submit", async (e) => {
    e.preventDefault();
    courriel = $("#in-courriel").value.trim().toLowerCase();
    const b = e.target.querySelector("button"); b.disabled = true; msg("Envoi du code…");
    // Le lien du courriel ramène à la console (sinon Supabase envoie vers l'adresse par défaut du projet : app.lecommis.ai).
    // console.letabli.ai/** est dans les Redirect URLs du projet « L’Établi – Console et Commis ».
    const { error } = await sb.auth.signInWithOtp({ email: courriel, options: { shouldCreateUser: false, emailRedirectTo: location.origin + "/" } });
    b.disabled = false;
    // Même message que le courriel existe ou non : la page ne dit pas qui a un compte
    if (error && /rate|seconds|trop/i.test(error.message)) return msg("Un code vient d'être envoyé. Attendez une minute avant d'en demander un autre.", true);
    $("#f-courriel").hidden = true; $("#f-code").hidden = false; $("#in-code").value = ""; $("#in-code").focus();
    msg(`Si ${courriel} a accès à la console, un code vient d'y être envoyé.`);
  });
  $("#f-code").addEventListener("submit", async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button"); b.disabled = true; msg("Vérification…");
    const { error } = await sb.auth.verifyOtp({ email: courriel, token: $("#in-code").value.trim(), type: "email" });
    b.disabled = false;
    if (error) return msg("Ce code n'est pas bon ou il est expiré. Vérifiez le dernier courriel reçu.", true);
    ouvrir();
  });
  $("#autre-courriel").addEventListener("click", () => montrerPorte(""));
  function ouvrir() { $("#porte").hidden = true; $("#console").hidden = false; msg(""); lireAdresse(); charger(); demandeChatgpt(); }
  async function demandeChatgpt() {
    const brut = sessionStorage.getItem(DEMANDE_CHATGPT); if (!brut) return;
    sessionStorage.removeItem(DEMANDE_CHATGPT);
    const q = Object.fromEntries(new URLSearchParams(brut));
    try {
      const { client } = await appel({ ...q, action: "chatgpt.demande" });
      const ok = await confirmer({ titre: "Connecter ChatGPT à la console?", bouton: "Autoriser", non: "Refuser",
        texte: `« ${client.nom} » demande à lire la console, en lecture seulement : les apps et leurs fonctions, les trouvailles et la liste du matin. Ce qu’il lit est envoyé à OpenAI. Jamais les briefs, et rien ne peut être changé. Vous pourrez retirer l’accès dans Accès.` });
      const { redirection } = await appel({ ...q, action: ok ? "chatgpt.autoriser" : "chatgpt.refuser" });
      location.href = redirection;
    } catch (e) { confirmer({ titre: "Connexion de ChatGPT impossible", texte: e.message, bouton: "OK" }); }
  }

  sb.auth.getSession().then(({ data }) => (data.session ? ouvrir() : montrerPorte("")));
  // pas de onclick en ligne : la politique de sécurité de la console le bloque
  document.addEventListener("focusin", (e) => { if (e.target.classList && e.target.classList.contains("cle-raccourci")) e.target.select(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && etat.d && !$("#dlg").open && !$("#dlg-rep").open) charger(true); });
})();
