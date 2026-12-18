# Le Commis — consignes pour Claude Code

Le Commis : la liste d'épicerie partagée du foyer, avec les articles à surveiller, les spéciaux des circulaires du jeudi, le catalogue de prix par épicerie et l'ajout par photo. Le dépôt s'appelle `epicerie`, et le projet Supabase « Notre épicerie » : ce sont des noms techniques.

Lis le README avant tout changement important.

## Particularités de ce dépôt

- **Mise en ligne** : Worker Cloudflare (`wrangler.jsonc`, `worker/index.js`) relié à GitHub (Workers Builds). Chaque modification de `main` est publiée. Il n'y a aucune étape de compilation.
- **Mise à jour des téléphones** : après un changement de l'app, augmente le numéro de `CACHE` dans `web/sw.js` (par exemple `commis-v58` → `commis-v59`). Sinon, les apps installées gardent l'ancienne version.
- **Fonctions Supabase** : `supabase/functions/`. Elles ne se déploient pas toutes seules : il faut les redéployer dans Supabase après un changement.
- **Console commune** : `console`, `console-pont` et les autres fonctions `console-*` servent à **toutes** les apps de L'Établi, pas seulement au Commis. Avant de les changer, pense aux autres apps.
- **Agent du jeudi** (`agent/`) : il tourne avec GitHub Actions et cherche les spéciaux dans les circulaires avec l'API d'Anthropic. Il coûte un peu à chaque exécution.
- **L'inventaire de départ est préférable, jamais essentiel** (règle de Francois, 11 décembre 2026) : c'est un frein à l'adoption. Aucun écran ne doit l'exiger ni présenter son absence comme un problème. Le tour du garde-manger reste offert, avec une façon évidente de le passer.

## Le bêta (beta.lecommis.ai)

- **beta.lecommis.ai** : le bêta, servi par le Worker `commis-beta` (`wrangler.beta.jsonc`, `worker/beta.js`) depuis la branche **`beta`**.
  Réservé aux testeurs (code de testeur actif, créé dans la console de L'Établi, onglet Comptes) : l'enveloppe bêta commune (enveloppe.letabli.ai, fiche `web/beta-fiche.js`, depuis le 17 décembre 2026) montre la porte aux autres
  et la pastille « BÊTA » aux testeurs (recommencer le foyer d'essai, donner son avis). Les idées 💡 envoyées du bêta sont notées « beta ».
- **Tout changement demandé va d'abord sur `beta`**, jamais directement sur `main` : `git checkout beta && git pull`, faire le changement
  (mêmes règles : `CACHE` dans `web/sw.js`), envoyer sur `beta`, puis mettre en ligne : `npx wrangler deploy -c wrangler.beta.jsonc`.
  Dis à Francois : « C'est sur le bêta (beta.lecommis.ai). Dis « publie » quand c'est bon. »
- **« publie »** : fusionner `beta` dans `main` (`git checkout main && git pull && git merge beta`), envoyer `main` (Workers Builds met app.lecommis.ai à jour).
  Le site (lecommis.ai) et la console (console.letabli.ai) ne passent pas par le bêta : leurs changements peuvent aller sur `main` directement, puis `git checkout beta && git merge main`.
- **Urgence sur la vraie app** : corriger sur `main`, puis ramener la correction dans `beta` (`git checkout beta && git merge main`). Après chaque publication, `beta` et `main` doivent être pareils.
- **Rien ne part pour vrai depuis le bêta** : partages, textos et courriels sont simulés (filet de l'enveloppe commune, plus `envois` dans `web/beta-fiche.js`). Tout nouvel envoi doit faire de même sur le bêta.
- **Base de données : le bêta a sa propre base d'essai** (décision de Francois, 9 décembre 2026, 10 $ par mois) : projet Supabase « Le Commis bêta »
  (`ziexohcbdaisjosfqxwi`), à côté de la vraie base (`gandliltstmtfsmsjaew`). `web/config.js` choisit selon l'adresse.
  Structure : `supabase/beta/schema-beta.sql` (les tables du Commis seulement, sans la console). Tout y est bidon : chaque testeur a son foyer d'essai
  (« Foyer de <prénom> », avec Julie, Maison et Chalet, 14 produits, spéciaux, liste), créé à sa première visite par `beta_accueillir()` et remis à neuf
  par `beta_recommencer()` (`supabase/beta/monde-essai.sql`). Ces deux fonctions n'existent QUE dans la base d'essai.
  **Toute migration se fait dans les deux bases, la même** : d'abord la base d'essai (avec le changement sur `beta`), puis la vraie base au moment de « publie ».
  **Les fonctions Supabase aussi** : les redéployer dans la base d'essai d'abord, puis dans la vraie au moment de « publie ».

## Avec qui tu travailles

- Francois, le propriétaire. Il n'est pas développeur : réponds-lui en français, en mots simples, avec le résultat d'abord et sans jargon inutile.
- Avant toute action difficile à défaire (base de données en production, tables du compte, DNS, suppression), explique ce que tu vas faire et attends son accord.

## Famille d'apps : L'Établi

Cette app fait partie de **L'Établi**, la maison qui regroupe les apps de Francois. L'ancien nom HoldingAI reste dans le code (`holdingai.js`, `HOLDINGAI`, projet Supabase « HoldingAI Compte ») : ces noms techniques ne changent pas, les gens ne les voient jamais.

- Noms officiels des apps : L'Échange, Le Gousset, Le Pourquoi, Le Commis, Le Fanion, Le Seuil, Le Plumeau, Le Vestibule, Le Tiroir, La Voûte, La Donne, La Nostalgie, L'Escale, Le Débours. Scotland Cup est un projet à part.
- Structure commune des adresses : `<domaine>` sert le site, `app.<domaine>` sert l'app, `www.<domaine>` renvoie vers `<domaine>`. Le compte commun est à `compte.letabli.ai`.
- Les domaines sont achetés et gérés dans Cloudflare. Un nouveau domaine doit être relié à l'app dans Cloudflare avant qu'on change une adresse dans le code ou dans le compte.
- Compte commun : projet Supabase « HoldingAI Compte » (`wwakxuzuhmdmweluafiz`), dépôt `holdingai-compte`. Le projet Supabase de chaque app accepte ses jetons (Third-Party Auth > Custom OIDC). Ne touche pas aux tables de ce projet sans l'accord de Francois.
- Vocabulaire dans les apps : on dit « votre compte », jamais « compte L'Établi ». Le bouton dit « Continuer ». L'Établi n'apparaît qu'en petit : « Un seul compte pour toutes les apps de L'Établi ».
- `holdingai.js` doit rester **identique** dans toutes les apps. Ne le modifie pas dans une seule app : un changement doit être reporté partout.

## Règles communes

- Le code, les noms de variables et les commentaires sont en français, comme dans le reste du dépôt.
- Ne commite jamais de secret. La clé publique Supabase peut être dans le code ; les clés secrètes (Anthropic, Stripe, Twilio, service_role) vivent seulement dans les secrets Supabase, Cloudflare ou GitHub.
- Tiens le README à jour quand tu changes l'architecture, la mise en ligne ou la liste « À faire ».
