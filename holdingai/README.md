# Site L'Établi (letabli.ai)

Page vitrine du studio. Modifier les fichiers dans `site/`, puis pousser sur `main` : Cloudflare publie tout seul (Worker « holdingai », dossier racine « holdingai »).

Attention : Cloudflare ne republie le site que si le **dernier** commit d’un envoi touche `holdingai/`. Si un envoi se termine par un commit d’une autre app, le site reste à l’ancienne version : faire un petit commit dans `holdingai/` et le pousser.

Icônes des cartes d’apps : `site/icones/` (le favicon de chaque app, copié de son dépôt).
