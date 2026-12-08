# Le Commis — interface sur ordinateur, iPad et téléphone (proposition, étape 1)

Demande de Francois (8 décembre 2026) : « il est temps de proposer un ui pour le commis qui s'inspire de ce qu'on a fait pour le fanion ».
Modèle : Le Fanion, `le-fanion/docs/etabli/ui-appareils.md`. Gabarit : compétence `etabli-ui-appareils`. Planche de disposition : `maquettes-letabli/appareils/commis.png` (disposition seulement, jamais le visage).
**État : proposition à valider par Francois.** Le code de l'app n'a pas été changé.
Maquettes cliquables (8 décembre 2026) : [`docs/ui/prototype/index.html`](../ui/prototype/index.html), à servir depuis la racine du dépôt
(`npx http-server . -p 8123`, puis `http://localhost:8123/docs/ui/prototype/`). Les 7 écrans sur les 5 formats, 2 vues (propriétaire, membre),
4 moments (nouveau foyer, avant l'épicerie, à l'épicerie, au retour) et la connexion interrompue ; toutes les données sont des exemples.

## 0. Ce que fait Le Commis aujourd'hui

| Où | Ce qu'on y fait |
|---|---|
| Accueil | À acheter, À manger en premier, « Qu'est-ce qu'on mange ce soir? » (3 soupers), Recettes, Ma journée, économies |
| Lieu (Maison, Chalet…) | Ce qu'on a, par rangement (frigo, garde-manger…) ; + / − ; péremption ; « Il n'y en a plus » ; plusieurs lieux |
| Produits | Le catalogue du foyer : prix par épicerie, photo, format, minimum ; lire une facture en photo |
| Liste épicerie | Plusieurs listes, triées par rayon ; cocher ; envoyer la liste à quelqu'un |
| Spéciaux | Les spéciaux des circulaires du jeudi pour les articles surveillés |
| Recettes | 25 recettes classées selon ce qu'on a ; favoris ; « Ajouter ce qui manque » |
| Fenêtres et panneaux | Catherine (l'assistante), Ma journée / bilan du soir, rappel de 21 h, membres du foyer, Réglages (profil, forfait, factures), offrir 60 jours, 💡 / ?, guide « Comment utiliser » |

Rôles réels : **propriétaire du foyer** (achète l'app, gère les membres) et **membre** (même usage, sans l'achat ni la gestion des membres).

## 1. Rôle de chaque appareil

| Appareil | Rôle | Disposition |
|---|---|---|
| Ordinateur (d'abord) | Préparer : liste, catalogue, prix, spéciaux, recettes de la semaine | Barre latérale : Accueil, Produits, Liste, Inventaire, Spéciaux, Recettes ; **Réglages en bas à gauche**. Barre du haut : seulement la couleur du Commis (standard de L'Établi, comme Le Fanion), avec 💡, ? et le rond à droite |
| iPad paysage | Cuisine : recette ouverte, ce qu'on a, ce qui manque | Rail d'icônes avec les 7 entrées ; 2 volets (liste + détail) |
| iPad portrait, écran partagé, téléphone | À l'épicerie et devant le frigo : cocher, + / −, photo de facture | Barre du haut de couleur seulement, avec 💡 ? et le rond ; barre du bas avec les 7 entrées ; un volet à la fois |

## 2. Écrans × appareils (navigation commune à 7 entrées)

| Écran | Ordinateur | iPad | Téléphone |
|---|---|---|---|
| **Accueil** | « Bonjour », puis trois tuiles, une par question de tous les jours : **À acheter** (la liste, ou ranger les achats au retour), **À la maison** (à manger en premier, produits épuisés), **Ce soir** (une recette). Dessous, trois petites cartes colorées avec un gros chiffre : spéciaux pour vous, économies du mois, et « Qu'avez-vous mangé? » (l'ancienne Ma journée) | Trois tuiles côte à côte | Les tuiles l'une sous l'autre |
| **Liste** | Listes récentes à gauche, liste par rayon au centre, **comparaison du panier** à droite (ce panier, panier précédent, écart ; d'où vient la différence : spéciaux, prix qui ont baissé, **prix qui ont monté** en rouge ; pour économiser encore, avec les hausses signalées) ; pas de bouton « Ajouter un article » ni « Envoyer la liste » | Liste + comparaison | Liste par rayon, rayons repliables |
| **Inventaire** (ancien « Lieu ») | En haut, les endroits où se trouvent les inventaires (🏠 Maison, 🌲 Chalet…, avec le nombre de produits, et « ＋ Un autre lieu » qui mène à Réglages) ; on touche un endroit pour voir son inventaire. Rangements en colonnes, À classer, péremptions ; « Il n'y en a plus » → « Le remettre dans la liste? » | Rangements + fiche du produit | Un rangement à la fois ; + / − de 52 px |
| **Produits** | En haut, sans titre, quatre boutons pour ajouter des articles : **Facture**, **Photo**, **Manuel**, **Web** (le choisi s'ouvre juste dessous) ; tableau : nom, format, prix par épicerie, minimum, liste habituelle ; fiche au-dessus | Tableau + fiche | Recherche, liste ; la fiche s'ouvre seule ; photo de facture |
| **Spéciaux** | Une seule liste des spéciaux du jeudi ; chaque carte dit pourquoi elle est là (« Vous l'achetez souvent », « ★ Sous votre prix cible »), Ajouter à la liste | Deux colonnes | Une carte sous l'autre |
| **Recettes** | Filtres, collections, fiche (portions, ce qu'on a / ce qui manque), favoris | Fiche en plein volet pour cuisiner | Fiche une étape à la fois |
| **Réglages** | En haut : « Un seul compte pour toutes les apps de L'Établi », nom et forfait (pas de « Mon profil », comme Le Fanion). **Mon foyer** (membres, « Inviter un membre » en haut à droite, lieux), **Mes épiceries**, Rappel du soir, Mon forfait, Factures et paiements, Testeur bêta, lien « Votre compte » | Menu + section | Une section à la fois |

Partout : **Catherine** (bouton rond en bas à droite) explique une proposition en une ou deux phrases tirées des vraies données ; 💡 et ? ouvrent la fenêtre commune (`aide.js`) sans quitter l'app.

## 3. Les trois premiers écrans à dessiner

1. **Ordinateur — Liste** (« au retour » de la planche) : barre latérale, liste par rayon, comparaison du panier, astuce de Catherine.
2. **Téléphone — Liste à l'épicerie** : rayons repliables, cocher d'un pouce, barre du bas.
3. **iPad paysage — Recette en cuisine** : fiche ouverte, ingrédients « on a / à vérifier / manque », Ajouter ce qui manque.

## 4. Règles communes reprises du Fanion

- Mêmes fonctions sur les trois appareils pour un même rôle ; seule la disposition change.
- Barre du haut : rien que la couleur de l'app, sur tous les appareils (décision de Francois, 8 déc. 2026) ; le nom et le symbole sont dans le menu latéral. 💡 « Une idée? » et ? « Une question? » ouvrent `aide.js` (connecté, sans prénom ni courriel ; copie dans « Mes idées et questions » du compte, réponse annoncée par texto).
- Plus aucun « pépin » ni « Mon compte » : le lien « Votre compte » mène à `compte.letabli.ai/compte?app=le-commis`.
- Un seul compte, celui de L'Établi ; inscription avec prénom, nom et cellulaire.
- Pas de bouton « Inviter » dans l'en-tête : on invite un membre dans Réglages > Mon foyer, avec l'aperçu du message ; « Offrir 60 jours » apparaît au bon moment, avec **Pas maintenant**.
- Demandes de contenu (une épicerie, une circulaire, une recette) : par l'ampoule 💡, avec un rappel là où on choisit.
- États à dessiner : liste vide · en cours d'épicerie · terminé · hors ligne (cochés gardés, « en attente de synchronisation »).
- Cibles ≥ 44 px (52 px pour cocher et + / −), prix en DM Mono, statuts écrits.

## 5. Dossier de référence (le même dans les trois maquettes)

À préparer à l'étape 2 : foyer de 3 personnes, lieu « Maison » (frigo, garde-manger, congélateur), liste « Épicerie du samedi » (12 articles, 2 cochés), panier 64,21 $ contre 68,37 $ la dernière fois, 3 spéciaux de la semaine, recette « Poulet et brocoli sur la plaque ». Prix et spéciaux : **exemples**.

## 6. Test de réception (à l'étape 2)

Ouvrir la liste sur ordinateur → cocher deux articles au téléphone (ils sont cochés sur l'ordinateur) → déclarer un produit terminé dans Inventaire et le remettre dans la liste → ouvrir une recette sur l'iPad et ajouter ce qui manque → ouvrir Réglages > Mon foyer → 💡 ouvre la fenêtre sans quitter l'app.

## 7. Écarts et questions pour Francois

- **Navigation** (décidé, 8 déc. 2026) : Accueil, **Produits**, Liste, Inventaire, Spéciaux, Recettes, Réglages. Produits vient avant la Liste : on fait la liste à partir de ce qu'on a et de ce qu'on n'a plus.
- **Produits** (décidé) : colonne « À la maison » (quantité et rangement, ou « Je n'en ai plus »), colonne « Liste » (« Dans la liste » ou 🛒 Ajouter), filtres Tous / Je n'en ai plus / Sous le minimum, et « Tout ajouter à la liste » pour les produits épuisés qui n'y sont pas.
- **Ajouter à la liste** (décidé) : l'app cherche toujours dans Produits ; si on en a encore à la maison, Catherine le dit (« Il vous reste 2 Beurre (frigo). Je l'ajoute quand même? ») avant d'ajouter.
- **Catherine prévoit** (décidé, 8 déc. 2026) : la carte vedette de l'Accueil, sous le bonjour. Catherine annonce ce qui va manquer avant que ça manque (« Café moulu : vous en manquerez dans 6 jours », avec la raison tirée des habitudes), 🛒 Ajouter et « Tout ajouter à la liste ». Une barre montre qu'elle apprend : « 3 semaines sur 4 ; plus vous vous servez du Commis, plus ses prévisions sont justes ».
- **La liste qui se fait toute seule** (décidé, 8 déc. 2026) : samedi à 7 h, Catherine ajoute à la liste ce qu'elle prévoit (marqué ✨). En haut de la Liste : « J'ai préparé cette liste… », chaque ajout avec × pour le retirer, et « C'est bon ».
- **La liste qui suit les allées** (décidé, 8 déc. 2026) : dans la Liste, « Trier : Par rayon · 📍 Allées du IGA · du Maxi · du Metro ». En ordre d'allées, chaque rayon porte son allée (Entrée, Allée 2, Fond du magasin…) dans l'ordre du trajet, de l'entrée à la caisse, et l'écran reste allumé. À l'épicerie, c'est l'ordre par défaut.
- **Le jeudi de Catherine** (décidé, 8 déc. 2026) : Réglages > Notifications (ancien « Rappel du soir ») : jeudi 8 h (spéciaux et liste prête, avec l'aperçu de la notification), le soir 21 h (« Qu'avez-vous mangé? »), le 1er du mois (bilan). Une seule notification par sujet.
- **Le bilan du mois** (décidé, 8 déc. 2026) : une bande dans l'Accueil, « Votre bilan de novembre est prêt », qui ouvre le bilan : économisé, produits jetés, spéciaux pris, prévisions justes, panier moyen, chacun comparé au mois d'avant ; « Partager mon bilan ».
- **Le spécial du siècle** (décidé, 8 déc. 2026) : quand Catherine trouve un spécial d'au moins 30 % sous le prix régulier et au plus bas prix vu depuis un an, il s'affiche en grand en haut de l'Accueil (Ajouter à la liste, Partager, Masquer) et porte « 🔥 Le spécial du siècle » dans Spéciaux.
- **Partager un spécial** (décidé, 8 déc. 2026) : « ↗ Partager » sur chaque carte des Spéciaux ; aperçu du message (le spécial, puis « Trouvé par Le Commis… Essaie-le 60 jours gratuitement » avec un lien personnel), Copier le lien ou Envoyer par texto. But : faire connaître l'app. Pas de récompense pour celui qui partage (décision de Francois, 8 déc. 2026).
- **Ajouter des articles** (décidé, 8 déc. 2026) : seulement dans Produits (Facture, Photo, Manuel, Web). La liste se remplit depuis Produits (🛒 Ajouter, Tout ajouter), les Spéciaux et les Recettes ; l'écran Liste n'a plus de bouton « Ajouter un article ».
- **Listes** (décidé, 8 déc. 2026) : on crée les listes dans Produits (« Ajouter à : » liste choisie, « ＋ Nouvelle liste ») et on y ajoute les produits de l'inventaire ; l'écran Liste sert à faire l'épicerie.
- **Facture** (décidé, 8 déc. 2026) : on la lit seulement dans Produits, plus dans Inventaire (Maison).
- **Envoyer la liste** (décidé, 8 déc. 2026) : retiré ; les membres du foyer ont déjà accès à la liste.
- **Inventaires** (décidé, 8 déc. 2026) : on ne dit plus « lieu » mais « inventaire » (Maison, Chalet…) ; l'entrée du menu s'appelle Inventaire, et les endroits s'appellent des **lieux** (Maison, Chalet…). On crée un lieu dans Réglages > Mon foyer, section « Lieux », « ＋ Créer un lieu » : nom du lieu, puis ses rangements (Frigo, Garde-manger, Congélateur cochés ; Cave, Armoire à cocher ; « Autre rangement » à ajouter). Réglages montre les rangements de chaque lieu ; chaque lieu a son inventaire.
- **Spéciaux** (décidé, 8 déc. 2026) : les épiceries se choisissent dans Réglages > Mes épiceries ; on surveille un produit avec ★ dans Produits, et son prix cible (facultatif) dans sa fiche ; l'écran Spéciaux n'est plus qu'une liste, avec la raison sur chaque carte.
- **Accueil** (décidé, 8 déc. 2026) : l'ancien Accueil mélangeait six boîtes différentes. Il devient trois tuiles (À acheter, À la maison, Ce soir) et trois petites cartes (spéciaux, économies, « Qu'avez-vous mangé? »).
- **Changer d'endroit** (décidé, 8 déc. 2026) : les endroits sont des boutons en haut de l'écran Inventaire.
- **Ma journée** (décidé) : le nom ne disait rien ; elle devient « Qu'avez-vous mangé? » (noter ce qu'on a mangé pour que le frigo reste à jour), une petite carte de l'Accueil.
- **Comparaison du panier** (planche) : il faut le total de chaque épicerie (factures lues) ; l'app a les prix et les factures, mais pas encore cette comparaison.
- **Mon profil** (décidé, 8 déc. 2026) : retiré des Réglages ; le nom et le cellulaire vivent dans le compte commun (« Votre compte »), comme dans Le Fanion.
- **Membres et lieux** : regroupés dans Réglages > Mon foyer?

## 8. Plus tard (décision de Francois, 8 déc. 2026)

- **Le meilleur trajet** : « Maxi seulement : −8 $ ; Maxi et Metro : −11 $, un arrêt de plus ».
- **Ajouter à la voix** : « Catherine, ajoute du lait. »
