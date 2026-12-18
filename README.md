# Le Commis

Liste d'épicerie partagée à deux, installable sur le téléphone, avec :

- la **liste** en temps réel (ce que l'un ajoute, l'autre le voit aussitôt);
- les articles **à surveiller**, qu'on achète seulement en spécial;
- les **spéciaux** trouvés chaque jeudi dans les circulaires d'IGA, Metro, Maxi, Super C et Provigo;
- un **catalogue de produits** avec le prix dans chaque épicerie et le magasin le moins cher pour la liste en cours;
- l'**ajout par photo** : on photographie un produit, Claude l'identifie et la photo reste jointe à l'article.

## Comment c'est bâti

| Morceau | Service | Coût |
|---|---|---|
| Application web (dossier `web/`) | Netlify | gratuit |
| Base de données | Supabase, projet « Notre épicerie » | gratuit |
| Connexion | Compte HoldingAI (compte.letabli.ai), client OAuth « Le Commis »; le projet du Commis accepte ses jetons (Third-Party Auth > Custom OIDC). `web/holdingai.js`. Un membre est reconnu par le cellulaire de son compte HoldingAI. `commis`, `identifier-produit`, `lire-facture`, `soupers`, `liste-partagee`, `importer-recette` et `epiceries-proches` : « Verify JWT » désactivé (elles vérifient l'appartenance au foyer dans la base). La console garde sa connexion propre au Commis. | |
| Agent du jeudi (dossier `agent/`) | GitHub Actions | gratuit (quelques minutes par semaine) |
| Recherche dans les circulaires | API d'Anthropic | quelques dollars par mois, selon le nombre de produits |

---

## Mise en ligne (environ 30 minutes)

### 1. Supabase : la base de données (déjà faite)

Le projet **Notre épicerie** existe déjà dans votre organisation Supabase, avec les tables, la sécurité, le temps réel et vos deux adresses comme membres. `web/config.js` contient déjà son adresse et sa clé publique. Il reste deux réglages à faire dans le tableau de bord Supabase :

1. **Authentication > Emails > Templates > Magic Link** : remplacez le contenu du courriel par :
   ```html
   <h2>Votre code Notre épicerie</h2>
   <p>Entrez ce code dans l'application :</p>
   <p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
   ```
   L'application utilise un code à 6 chiffres plutôt qu'un lien, parce qu'un lien s'ouvrirait dans le navigateur au lieu de l'app installée.
2. **Project Settings > API Keys** : copiez la clé secrète (**service_role**, ou une clé « secret » `sb_secret_…`). Elle servira à l'étape 4, uniquement dans les secrets GitHub.

### 2. Le code sur GitHub

1. Créez un dépôt **privé** sur GitHub, par exemple `notre-epicerie`.
2. Envoyez tout le dossier dans le dépôt (avec GitHub Desktop, ou par glisser-déposer sur la page du dépôt avec **Add file > Upload files**; le dossier `.github` doit être inclus).

### 3. Cloudflare : l'application et le site

L'hébergement est un Worker Cloudflare (`wrangler.jsonc`, `worker/index.js`) branché sur le dépôt GitHub avec Workers Builds.
Il sert le dossier `web/` selon l'adresse : `app.lecommis.ai` (l'app), `lecommis.ai` (le site, `web/site`) et `console.letabli.ai` (la console, `web/console`; l'ancienne adresse `console.holdingai.app` redirige ici).
Dans Supabase, **Authentication > URL Configuration** : Site URL `https://app.lecommis.ai`, Redirect URL `https://app.lecommis.ai/**`.

Chaque fois que le code change sur GitHub (branche main), Cloudflare republie automatiquement.

### 4. L'agent du jeudi

1. Créez une clé sur [console.anthropic.com](https://console.anthropic.com) (**API Keys**) et ajoutez un peu de crédit. Réglez une limite de dépense mensuelle (par exemple 10 $) dans **Limits**.
2. Dans le dépôt GitHub : **Settings > Secrets and variables > Actions > New repository secret**, et ajoutez :
   - `ANTHROPIC_API_KEY` : la clé Anthropic;
   - `SUPABASE_URL` : `https://gandliltstmtfsmsjaew.supabase.co`;
   - `SUPABASE_SERVICE_ROLE_KEY` : la clé secrète copiée à l'étape 1.
3. Pour tester tout de suite : onglet **Actions > Circulaires de la semaine > Run workflow**. Le rapport s'affiche dans le résumé de l'exécution, et les résultats apparaissent dans l'app.

L'agent roule ensuite tout seul chaque jeudi matin.

**Réglages facultatifs** (dans **Settings > Secrets and variables > Actions > Variables**) :
- `MAX_PRODUITS` : nombre de produits dont les prix sont vérifiés chaque semaine (30 par défaut). Les articles surveillés sont toujours vérifiés.
- `MODEL` : modèle Claude utilisé (`claude-sonnet-5-5` par défaut).

### 5. Installer l'app sur le téléphone

- **iPhone** : ouvrez l'adresse Netlify dans Safari, bouton Partager, puis **Sur l'écran d'accueil**.
- **Android** : ouvrez l'adresse dans Chrome, menu ⋮, puis **Installer l'application**.

Connectez-vous avec votre courriel et le code reçu. Seules les adresses inscrites dans la table `membres` ont accès.

---

## Ajout par photo

Le bouton appareil photo à gauche du champ « Ajouter un article » ouvre la caméra. La photo est réduite, envoyée dans le stockage privé de Supabase, puis analysée par la fonction `identifier-produit` (dossier `supabase/functions/`), qui propose le nom, la marque, le format et la catégorie. On peut corriger le nom avant d'appuyer sur « Ajouter ». La photo s'affiche dans la liste et dans le catalogue; touchez-la pour l'agrandir.

**Épiceries du lieu ouvert** : si elles manquent, une fenêtre demande (pour ce lieu seulement; « Plus tard » la ferme jusqu'à la prochaine ouverture) le code postal du lieu et au moins une épicerie à surveiller. La fonction `epiceries-proches` (Claude Haiku 5.5 + recherche web, environ 2 à 4 ¢ par code postal, notée dans `couts_ia`) propose les épiceries du coin; les grandes chaînes sont toujours proposées. Le code postal est gardé dans `lieux.code_postal` et se change dans Réglages, « Mes épiceries ». La fenêtre mentionne Le Gousset pour les autres achats.

**Produits (maquettes de décembre 2026).** En haut, quatre boutons sans titre : Facture, Photo, Manuel, Web. Les 🛒 vont dans la liste ouverte dans Liste (la rangée « Ajouter à » est retirée au bêta depuis le 18 décembre 2026). Filtres : Tous, Je n'en ai plus (produit suivi dans l'inventaire du lieu, tombé à 0), Sous le minimum, ★ Surveillés. Un bandeau « Tout ajouter » met dans la liste choisie les produits épuisés qui n'y sont pas.

**Liste (maquettes de décembre 2026).** On n'ajoute plus d'article dans la Liste (on le fait dans Produits avec 🛒) et on ne l'envoie plus (les membres du foyer y ont accès) : le champ d'ajout, le bouton du pouce et « Envoyer cette liste » sont cachés. Quand un prix régulier change, l'app (facture, prix écrit) et l'agent du jeudi gardent l'ancien dans l'entrée de prix (`regAvant`, `regChange`); un article dont le prix a monté depuis moins de 60 jours porte « a monté », et la comparaison du panier montre « Prix qui ont monté » en rouge. Trier par allées et la liste préparée par Catherine viendront plus tard.

**Spéciaux (maquettes de décembre 2026).** Une seule liste « Spéciaux de la semaine » : chaque carte dit pourquoi elle est là (★ Sous votre prix cible, ★ Vous le surveillez, Vous l'achetez souvent), le spécial du siècle en tête avec 🔥, et « ↗ Partager » ouvre le message prêt à envoyer avec le lien de 60 jours gratuits. On surveille un produit avec ☆ dans Produits (la section « Ajouter des articles à surveiller » est cachée); les épiceries restent dans le volet replié en haut, en attendant les Réglages.

**Liste préparée par Catherine (samedi).** Fonction `liste-catherine` appelée par pg_cron (`liste-catherine`, samedi 12 h et 13 h UTC; seul l'appel de 8 h à Montréal agit). Pour chaque foyer actif dont `config.liste_samedi` n'est pas coupé, et chaque lieu, elle ajoute à la première liste du lieu ce qui va probablement manquer bientôt ou ce qui est sous le minimum (même calcul que « Catherine prévoit pour vous »), avec `par = 'catherine'` (✨ dans la Liste), sans retirer rien ni doubler un article, puis envoie « Catherine a préparé votre liste ». Aucun appel à l'IA. `{essai:true}` renvoie ce qui serait ajouté sans rien écrire. La case est dans Réglages > Mon foyer.

**Réglages (maquettes de décembre 2026).** Pas de « Mon profil » commun (caché par le CSS, comme Le Fanion : le nom vit dans le compte commun). En tête : « Un seul compte pour toutes les apps de L'Établi », le nom et l'état du forfait. Puis Mon foyer (membres, « Inviter un membre » en haut à droite, Lieux avec leurs rangements et « ＋ Créer un lieu »), Mes épiceries (déplacées depuis les Spéciaux), Notifications (21 h; le jeudi, envoyée par l'agent après la lecture des circulaires; le bilan le 1er du mois à 8 h par pg_cron `bilan-mois`; chaque appareil coupe le jeudi ou le bilan avec `abonnements.notif_jeudi` / `notif_bilan`), le bloc commun `reglages.js` (inchangé) et « Votre compte ↗ ».

**Gros rabais à découvrir (décembre 2026).** Chaque jeudi, l'agent cherche aussi les plus gros rabais de chaque épicerie, hors des produits des foyers : une demande par épicerie et par semaine, commune à tous (table `offres_semaine`, au plus `MAX_RECHERCHES_OFFRES` = 18 recherches, coût noté « offres » dans `couts_ia`). Une offre n'est gardée que si le prix courant du même article et du même format a une source (`validerOffre`). L'app montre celles des épiceries du lieu, dans une section à part des Spéciaux, et elles peuvent devenir le spécial du siècle; « Masquer » est noté dans `offres_masquees`.

**Accueil (maquettes de décembre 2026).** « Bonjour » et la date; le **spécial du siècle** (un produit, ★ ou non, d'une épicerie du lieu à au moins 30 % sous le prix régulier, avec une date de fin, sans prix courant plus bas; le rabais doit viser le même article : confirmé par l'agent dans `produits.prix[magasin].offre`, ou produit avec un format; sinon une petite carte dit qu'il n'y en a pas; ✕ le cache pour la session); **Catherine prévoit pour vous** : ce qui va manquer d'ici 7 jours, calculé dans le navigateur à partir de la table `mouvements` (60 derniers jours; `prevoirProduit`, bloc identique dans `liste-catherine`, vérifié par `node outils/tester-prevoir.mjs`). Passent d'abord : ce qu'on vient de dire (tour du garde-manger et −, notés `correction` avec ce qu'il reste; +), le minimum, puis les soirées notées (3 au moins, dont une depuis 21 jours). Sinon, avec 2 jours d'achat au moins, on estime ce qui reste par le rythme d'achat et le temps passé depuis le dernier achat (l'inventaire n'est jamais baissé tout seul). Sans inventaire (aucun rangement ni réserve), seuls les achats comptent : cocher un article le note comme achat même sans rangement. Toujours dit « probablement », avec la raison, avec une barre « elle apprend » (semaines actives sur les 4 dernières); trois tuiles (À acheter, À la maison, Ce soir) et trois petites cartes (spéciaux, économies du mois, « Qu'avez-vous mangé? », l'ancienne Ma journée). **Bilan du mois** : du 1er au 7, une bande « Votre bilan de novembre est prêt » (✕ la cache pour ce mois); la fenêtre compare le mois passé au précédent (économisé, spéciaux pris, articles payés sous le prix, soirées notées) avec les tables `economies` et `mouvements`, et « ↗ Partager mon bilan » ouvre le message avec le lien de 60 jours. Les produits jetés ne sont pas encore notés.

**Qu'est-ce qu'on mange ce soir?** Sur l'Accueil, la tuile « Ce soir » ouvre une feuille : nombre de personnes, temps, ce qui passe date bientôt (coché d'office) et les ingrédients qu'on écrit. La fonction `soupers` demande à Claude (modèle `MODEL_SOUPERS`, par défaut Haiku 5.5) trois soupers, avec les étapes et ce qui manque; « Ajouter ce qui manque » le met sur la liste ouverte. Limite : 10 demandes par foyer en 24 heures, comptées dans `couts_ia` (fonction « soupers »).

**Souper relié (bêta, 13 décembre 2026).** La feuille envoie aussi ce qui est noté à la maison dans le lieu ouvert (`maison`); ça marche avec une maison vide. Claude rend un premier choix et deux options, avec « à vérifier » (`a_verifier`). On peut remplacer un ingrédient (`remplacer: { souper, ingredient, par }`, un seul souper rendu, compté dans la limite). « On l'a cuisiné » enlève 1 de chaque produit de la maison qui a servi (mouvements `conso`, source `souper`) et note les restes comme produit « Restes : <plat> », à finir dans 3 jours.

**Filmer mon garde-manger (bêta seulement, 13 décembre 2026).** Dans « Ajouter des articles » (montré si `cfg.beta`). Le téléphone tire au plus 10 images nettes et différentes de la vidéo (ou 1 à 5 photos), en JPEG d'environ 1024 px : la vidéo ne part jamais. La fonction `filmer` (modèle `MODEL_FILMER`, Haiku 5.5 par défaut; dans la base d'essai, `modele` peut être choisi pour comparer) rend les articles reconnus, 🟢 `sure` ou 🟠 `a_confirmer`, et ce qui est déjà noté. Aucune image n'est gardée. La personne coche et corrige; un article déjà à la maison n'est jamais augmenté. Limite : 5 par foyer en 24 heures (`couts_ia`, fonction « filmer »). À déployer sans vérification JWT (`--no-verify-jwt`), comme les autres : la fonction vérifie elle-même le membre.

**Plafonds d'IA (bêta, 13 décembre 2026).** Par foyer et par 24 heures, comptés dans `couts_ia` : Catherine (`commis`, fonction « rosalie ») 30, factures 10, photos de produit 30, épiceries du coin 3, soupers 10, filmer 5.

**Ma journée.** Sur l'Accueil (et à 21 h), Catherine propose ce qui a probablement été mangé aujourd'hui; on corrige avec − et + et on confirme. Chaque confirmation écrit des lignes dans la table `mouvements` (type `conso`, source `propose` ou `bilan`, par lieu et par jour; migration `20261205_mouvements.sql`). Un produit revenu au moins 3 jours sur les 14 derniers est proposé avec la médiane d'une journée (« à vérifier » sous 6 jours). Sans assez de soirées, Catherine se fie au rythme d'achat (table `mouvements`, type `achat` : facture, liste cochée, + dans Lieu; 2 achats au moins) puis, le premier soir, à une consommation type par personne pour quelques aliments de base (`CONSO_TYPE` dans `app.js`). Sans la table, Ma journée retombe sur la liste habituelle. « Racontez votre journée » (voix) est marqué Bientôt.

**Envoyer cette liste à quelqu'un.** Sous la liste ouverte, ce bouton fabrique un lien `app.lecommis.ai/liste.html?t=…` valide 7 jours, à envoyer par texto. La personne voit la liste rangée par rayon et coche au magasin, sans compte; la maison le voit aussitôt, et l'article coché entre dans la réserve comme dans l'app. La fonction `liste-partagee` signe le lien (HMAC tiré de la clé service_role) : il ne donne accès qu'à cette liste, en lecture et pour cocher.

La fonction a besoin du secret `ANTHROPIC_API_KEY` dans Supabase (**Edge Functions > Secrets**). Chaque photo coûte une fraction de cent.

**Recettes.** Dans le menu (Recettes). `web/recettes.js` affiche la bibliothèque : recherche, filtres, collections, fiche avec portions, ingrédients « à la maison / à vérifier / à acheter » (comparés aux produits en réserve du lieu ouvert), remplacements approuvés et « Ajouter ce qui manque » à la liste ouverte. Le catalogue est le fichier `web/recettes.json`, produit dans `recettes/` par `node recettes-build.js .` à partir de `recettes-src.js` (qui vérifie ingrédients, temps et collections; `A-RELIRE.md` est la version lisible). Les favoris du foyer sont dans la table `recettes_favoris` (migration `20261205_recettes_favoris.sql`), par identifiant de recette stable. **On l'a cuisiné** : le bouton de la fiche ajoute une ligne à `recettes_journal` (migration `20261209_recettes_journal.sql` : qui, quel jour, note de 1 à 5 étoiles et un commentaire, tous deux facultatifs), puis demande la note. Chaque carte montre « ★ 4,5 · faite 3 fois · il y a 2 semaines », la fiche montre l'historique du foyer, les filtres « Vos préférées » (note de 4 ou plus, ou favori) et « À essayer » (jamais faite) s'ajoutent, et le classement fait remonter les recettes bien notées, surtout celles qu'on n'a pas faites depuis 3 semaines. Le journal fait partie de « Télécharger mes données ». À venir : retirer les ingrédients de la réserve quand on a cuisiné (une seule fois, lié à Ma journée), un journal par mois et les spéciaux. **Ajouter une recette** : depuis une page web, des photos ou à la main. La fonction Supabase `importer-recette` (« Verify JWT » désactivé, 20 lectures par jour et par foyer, coût noté dans `couts_ia`) lit la page ou les photos et propose une fiche; la personne la corrige, puis elle est gardée dans `recettes_foyer` (migration `20261210_recettes_foyer.sql`), visible du foyer seulement et comprise dans « Télécharger mes données ». **Ce soir, Catherine a trouvé** : en haut de Recettes, un souper proposé avec le même classement que la bibliothèque (aucun appel à l'IA); les dessins de `web/recettes-img/` viennent de `node recettes/illustrations.js`; `recettes_journal.origine = 'proposition'` (migration `20261211_recettes_proposition.sql`) note les recettes cuisinées à partir de la proposition.

## Le bêta (beta.lecommis.ai)

Une copie de l'app pour les testeurs, avec sa propre base d'essai (« Le Commis bêta ») : chaque testeur y a un foyer fictif,
et rien ne touche aux vrais foyers. Les changements vont d'abord sur la branche `beta` et sur beta.lecommis.ai ;
« publie » les fait passer sur `main` (app.lecommis.ai). Détails : CLAUDE.md, section « Le bêta ».

- Serveur : Worker `commis-beta` (`wrangler.beta.jsonc`, `worker/beta.js`), mis en ligne avec `npx wrangler deploy -c wrangler.beta.jsonc`.
- Porte des testeurs, pastille « BÊTA », accueil par Catherine, premiers pas, questions de sortie et filet (rien ne part) : l’**enveloppe bêta commune**
  (enveloppe.letabli.ai, dépôt `letabli-enveloppe`), branchée le 17 décembre 2026. `worker/beta.js` importe `worker/enveloppe-serveur.js` (copie telle quelle de
  son `serveur.js`), qui ajoute `web/beta-fiche.js` (tout ce qui est propre au Commis) puis l’enveloppe. `config.js` expose aussi `window.APP_CONFIG`; `app.js`
  appelle `EnveloppeBeta.prise({ sb, vue, showView })` à l’ouverture. L’ancienne porte `web/beta.js` reste dans le dépôt, plus chargée (revenir en arrière : la réinjecter).
  Un testeur choisit « comme une nouvelle personne » (foyer vide) ou « une maison déjà remplie ».
- Tour du garde-manger : `web/tour.js` (écran et essentiels) et `appliquerTour` dans `web/app.js` (enregistrement dans le foyer). Le tour et l'inventaire sont facultatifs partout : « Commencer sans faire le tour » (page d'essai), « Passer pour l'instant » (Liste), et un souper est proposé même sans inventaire.
- Base d'essai : `supabase/beta/schema-beta.sql` (structure) et `supabase/beta/monde-essai.sql` (le foyer fictif de chaque testeur). La liste du samedi y est programmée par `supabase/beta/cron-beta.sql` (sans notifications).

## Bon à savoir

- **Banque de terrains du Fanion (console, fiche Le Fanion)** : depuis le 6 décembre 2026, les terrains du Fanion se gèrent seulement ici (plus dans l'app) : liste et recherche, demandes reçues des organisateurs (avec les photos de la carte) à vérifier puis approuver ou refuser, ajout et correction d'un terrain (trous, tertres, descriptif, photo), retrait et remise, description proposée par Samuel à accepter. Les tables vivent dans le projet Supabase « Le Fanion » (`iuoaiambosdpsvsymupz`), lues et changées par `console-pont` déployé dans ce projet (`terrains`, `terrain_photos`, `terrain_enregistrer`, `terrain_refuser`, `terrain_retirer`). « Samuel cherche la carte » et « Samuel prépare la photo et le descriptif » appellent `lefanion.ai/api/terrains`, qui accepte le jeton de la console (rôle proprio ou gestion).
- **Répertoire des terrains du Québec (console, fiche Le Fanion, sous la banque)** : depuis le 6 décembre 2026, Samuel dresse la liste des clubs de golf des 17 régions (`/api/terrains`, action `region`), puis prépare pour chacun l'accès (public, semi-privé, privé), l'adresse, le site, une photo et un descriptif (action `fiche`). Les clubs vivent dans la table `terrains_repertoire` du projet « Le Fanion » (migration `supabase/migrations/20261206_terrains_repertoire.sql` du dépôt le-fanion), par `console-pont` (`repertoire`, `repertoire_ajouter`, `repertoire_fiche`, `repertoire_statut`). Rien n'entre dans la banque sans vérification : « Créer le terrain » ouvre la fiche habituelle, préremplie; il reste à faire chercher la carte (trous et tertres). Les terrains de la banque gardent aussi `acces` et `adresse`. Chaque recherche est facturée par Anthropic (environ 10 à 25 sous par fiche) : la console le rappelle avant de lancer.
- **Testeurs bêta (console, CRM › Testeurs)** : « Créer 10 codes » (nombre et début du code modifiables, ex. `BETA-7K2Q`), copier un code, voir qui l'a utilisé, quand, et son mode par app; retirer ou réactiver un code. Les codes vivent dans HoldingAI Compte (table `testeurs`), lus et changés par le pont `console-pont` de ce projet (`console_testeurs`, `console_testeurs_creer`, `console_testeur_actif`). Après un changement de `console-pont`, le redéployer dans HoldingAI Compte (et dans les autres projets qui l'ont).
- **Profil des testeurs bêta dans le CRM** (Francois, 16 décembre 2026) : profil (organisateur de gang, joueur invité, joueur de ligue, pro de club), aisance avec le numérique, cohorte et campagne se règlent sur la fiche CRM de la personne (bloc « Testeur bêta », avec son code testeur; colonnes de `crm_contacts`, migration `20261216120000_crm_profil_testeur.sql`, `console-crm`). L'onglet Bêta d'une app ne garde que les résultats : ses filtres lisent la fiche CRM trouvée par le code testeur, sinon par le même cellulaire ou courriel; « Fiche CRM » ou « Créer sa fiche CRM » y mène. « Régler » ne garde que « Compte interne ». Les anciennes colonnes de `testeurs` (HoldingAI Compte) restent, inutilisées.
- **Avis des testeurs (console, CRM › Testeurs)** : les avis de vive voix envoyés depuis le menu de Philippe (HoldingAI Compte, `avis_testeurs`). Claude analyse chaque nouvel avis à l'ouverture (`console-idee-avis`, action `testeur`) : résumé, genre, urgence, action recommandée. « C'est fait » / « Écarter » passent par `console-pont` (`avis_statut`).
- **Infra en direct (console, Outils › Infra)** : depuis le 8 décembre 2026, la section « En direct » montre si chaque site et chaque app de L'Établi répond, en combien de temps et quelle version est en ligne. Le Worker visite une liste fixe (`HOTES` dans `worker/index.js`, à tenir à jour avec `INFRA` dans console.js) par `console.letabli.ai/api/etat-sites`; le résultat est gardé 2 minutes, et « Vérifier de nouveau » ne refait la tournée qu'après 30 secondes.
- **Animations à approuver (console, CRM › Testeurs)** : animations ajoutées cachées dans une app (HoldingAI Compte, table `animations`), avec un aperçu qui joue dans un cadre; Approuver / Refuser avec note (`console-pont`, `animation_decider`). La politique de sécurité de la console (`worker/index.js`, `frame-src`) n'accepte que les adresses `app.<domaine>` des apps de L'Établi : ajouter là toute nouvelle app.
- **La Vigie › Le Prospecteur (console, étape 1, 18 décembre 2026)** : 100 apps existantes (20 avec une note exploratoire), 8 concepts et 4 idées originales de l'IA, importés de l'étude du 17 décembre 2026 (kit « Le Prospecteur »), tous « à vérifier ». Francois garde, écarte ou envoie une fiche dans Communication › Idée › Nouvelle app, toujours avec une raison gardée dans l'historique. Tables `prospecteur_fiches` et `prospecteur_decisions`, lues et écrites seulement par les fonctions `prospecteur_*` de la base (migrations `20261218_console_prospecteur.sql` et `_donnees.sql`; retour : `_retour.sql`; tests : `supabase/tests/console_prospecteur.sql`). Étape 2 (accord de Francois, 18 décembre 2026) : Samuel, sur clic seulement, par la fonction `console-prospecteur` (déployée avec `--no-verify-jwt`; elle vérifie l'accès avec `prospecteur_ia_preparer` et la session de la personne). « Vérifier » une app cherche sur le web le prix, les avis et les concurrents d'aujourd'hui (environ 0,20 $ CA, gardé dans `prospecteur_verifications`); « Proposer des idées » sur un thème ajoute 3 idées « à vérifier » (environ 0,05 $ CA). Plafond de 15 $ CA par mois (`couts_ia`, fonctions `prospecteur-…`), affiché dans la section. Migration `20261219_console_prospecteur_ia.sql` (retour : `_retour.sql`; tests : `supabase/tests/console_prospecteur_ia.sql`).
- **La Vigie, vraies sources (console, 18 décembre 2026)** : une mission (créée dans la console : app, ce qu'on cherche, obligatoire, préféré, exclu, plafond par mois) a jusqu'à 10 sources, fil RSS ou page web. « Lancer maintenant » appelle la fonction `console-vigie` (déployée avec `--no-verify-jwt`; accès vérifié par `vigie_passage_preparer` avec la session de la personne) : elle lit les sources (https seulement, pas d'adresse interne, 10 secondes au plus), garde les articles jamais vus (`vigie_vus`, jamais payés deux fois), les fait trier par Claude Haiku selon les critères (environ 0,001 $ US pour 20 articles, noté dans `couts_ia` sous `vigie-tri`) et ajoute ceux qui comptent dans `vigie_decouvertes`, « à examiner ». Chaque passage est noté dans `vigie_passages` (lus, gardés, erreurs, coût), qui sert aussi au plafond du mois. Une source illisible passe « En erreur » avec la raison; la tuile « Sources en erreur » les compte. Les passages automatiques (chaque jour ou chaque semaine) ne sont pas encore branchés. Migration `20261219_console_vigie_sources.sql` (retour : `_retour.sql`; tests : `supabase/tests/console_vigie_sources.sql`).
- **Bouton de partage « L'Établi » (console, La Vigie › Trouvailles)** : un raccourci Apple (menu Partager de l'iPhone et de l'iPad) envoie un lien, un texte ou une image à la fonction `trouvaille-partage` (déployée avec `--no-verify-jwt`), qui suit le même chemin qu'un courriel à trouvailles@letabli.ai (`recevoirTrouvaille`). Elle exige la clé du compte, créée dans la console et montrée une seule fois ; la table `console_cles_partage` (migration `20261213_console_cles_partage.sql`) n'en garde que l'empreinte. « Nouvelle clé » ou « Annuler la clé » coupe l'ancienne tout de suite. Le mode d'emploi du raccourci est dans la console.
- **Banque d'idées et Création des animations (console, Contenu › Animations)** : depuis le 7 décembre 2026, les idées d'animation vivent dans HoldingAI Compte (table `idees_animation`, migration `20261207_idees_animation.sql` du dépôt holdingai-compte). On les ajoute dans la Banque d'idées, puis « Transférer vers Création », « Marquer livrée », « Remettre dans la banque » ou « Écarter » passent par `console-pont` (`idee_animation_ecrire`, `idee_animation_etape`). Une trouvaille déplacée vers Contenu › Animations a aussi « Transférer vers Création » (l'idée est créée à l'étape Création et la trouvaille marquée utilisée). Contenu et Soutien ont leurs rubriques en sous-menu dans le menu de gauche (`SOUS_MENU` dans console.js).
- **Aiguillage des courriels (console, Messages › Aiguillage)** : depuis le 10 décembre 2026, les adresses `recus+<code>@letabli.ai`, le journal des 300 derniers courriels aiguillés (apps visées, apps qui ont reçu, échecs) et le résumé de 7 jours. Lu dans HoldingAI Compte (`console_aiguillage`) par `console-pont` (action `aiguillage`, rôles proprio et gestion seulement), à l'ouverture de la rubrique. Le Worker `aiguillage` (dépôt laiguillage) écrit le journal; le contenu des courriels n'est jamais gardé. Depuis le 13 décembre 2026, l'adresse donnée aux gens est `recus+<code>@in.letabli.ai` (sous-domaine resté chez Cloudflare quand letabli.ai passe à Google Workspace); `worker/index.js` traite `@in.letabli.ai` comme `@letabli.ai` (aiguillage et `trouvailles@in.letabli.ai`). Depuis la bascule du 13 décembre 2026, le MX de letabli.ai pointe vers Google Workspace. Une règle de routage chez Google renvoie toute adresse @letabli.ai qui n'est pas une vraie boîte (bonjour@, trouvailles@, recus+…) vers la même adresse @in.letabli.ai. La console reçoit donc ces courriels comme avant, notés sous @letabli.ai. Les envois (Cloudflare Email Sending, bonjour@letabli.ai) ne changent pas, et le SPF inclut maintenant Google et Cloudflare.

- **Fonctions de chaque app (console, page de l’app, onglet Fonctions)** : depuis le 9 décembre 2026, la liste des fonctions, par thème, avec leur état (en ligne, en bêta, prête, à confirmer, prévue) et la date de mise à jour. Depuis le 14 décembre 2026, présentée comme la page de revue de La Donne : un bandeau à la couleur de l’app avec une tuile par étape (Aujourd’hui, À venir, Idées à décider, ou les étapes propres à la fiche), des liens vers chaque section, les thèmes en cartes et un encadré « À trancher ». Une fiche par app : `web/console/fonctions/<app>.json`. `node outils/fonctions.mjs` vérifie les fiches et dit quelles apps ont changé depuis. Attention : comme `console.js`, ces fichiers sont lisibles par qui connaît leur adresse ; ne jamais y mettre de secret. Mode d’emploi : compétence `etabli-fonctions`.
- **Ajouter ou retirer une personne** : Supabase > Table Editor > `membres`.
- **Prix réguliers** : l'agent les lit sur les sites des épiceries, qui affichent souvent les prix d'une succursale de référence. Ils peuvent différer un peu de ceux de votre magasin. Un prix corrigé à la main n'est pas écrasé par l'agent pendant 30 jours.
- **Coût de l'agent** : chaque produit vérifié demande quelques recherches web. Si la facture monte, baissez `MAX_PRODUITS`.
- **Sécurité** : la clé `anon` dans `config.js` est faite pour être publique; ce sont les règles de la base (RLS) qui limitent l'accès à vos deux adresses. Ne mettez jamais la clé `service_role` dans le dossier `web`.

## Structure

```
web/                  l'application (HTML, CSS, JS, icônes, manifeste, service worker)
supabase/schema.sql   tables, sécurité et temps réel
agent/                script de l'agent du jeudi
.github/workflows/    planification de l'agent dans GitHub Actions
wrangler.jsonc        réglages Cloudflare (Worker et domaines)
worker/index.js       aiguillage par adresse : app, site, console
```
