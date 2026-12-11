// Les versions bêta en ligne : la console n'affiche « Bêta » que pour une adresse qui répond (Francois, 10 décembre 2026).
// Liste FIXE d'adresses : le navigateur n'en envoie jamais. La première qui répond est la bonne.
// Le Worker (worker/index.js, /api/etat-sites) lit la même liste pour la colonne « Bêta » de la page Infrastructure.
// Nouvelle app : ajouter sa ligne ici; son bouton paraîtra tout seul dès que son bêta sera en ligne.
export const ADRESSES: Record<string, string[]> = {
  echange: ["https://beta.lechange.ai/"], gousset: ["https://beta.legousset.ai/"], pourquoi: ["https://beta.lepourquoi.ai/"],
  commis: ["https://beta.lecommis.ai/"], fanion: ["https://beta.lefanion.ai/"], seuil: ["https://beta.leseuil.ai/"],
  plumeau: ["https://beta.leplumeau.ai/"], vestibule: ["https://beta.levestibule.ai/"], tiroir: ["https://beta.letiroir.ai/"],
  voute: ["https://beta.lavoute.ai/"], donne: ["https://beta.ladonne.ai/"], nostalgie: ["https://beta.lanostalgie.ai/"],
  escale: ["https://beta.lescale.ai/"], debours: ["https://beta.ledebours.ai/"], coupdemain: ["https://beta.lecoupdemain.ai/"],
  remise: ["https://beta.laremise.ai/"], accord: ["https://beta.laccord.ai/"],
  bobine: ["https://beta.labobine.ai/", "https://bobine-beta.francois-gaouette.workers.dev/"],
};

// Répond : une page (2xx), une connexion demandée (401) ou un renvoi vers une page de connexion (3xx).
// Un renvoi vers la vraie app (app.<domaine> ou <domaine>) n'est pas un bêta. Les renvois ne sont jamais suivis.
export function repond(url: string, statut: number, renvoi: string | null): boolean {
  if (statut >= 300 && statut < 400) {
    if (!renvoi) return false;
    try {
      const domaine = new URL(url).hostname.replace(/^beta\./, "");
      return ![domaine, `app.${domaine}`, `www.${domaine}`].includes(new URL(renvoi, url).hostname);
    } catch { return false; }
  }
  return (statut >= 200 && statut < 300) || statut === 401;
}

async function essayer(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(4000) });
    await r.body?.cancel();
    return repond(url, r.status, r.headers.get("location"));
  } catch { return false; }
}

export async function listeBetas(adresses = ADRESSES): Promise<Record<string, string>> {
  const l = await Promise.all(Object.entries(adresses).map(async ([app, urls]) => {
    const ok = await Promise.all(urls.map(essayer));
    return [app, urls.find((_, i) => ok[i])] as const;
  }));
  return Object.fromEntries(l.filter((x): x is readonly [string, string] => !!x[1]));
}
