-- Contenu > Textes de la console : les mêmes étapes que les terrains et les animations (10 décembre 2026, demande de Francois).
-- Projet « Le Commis » (la console y vit). À appliquer AVANT de redéployer la fonction « console ».
alter table public.console_trouvailles
  add column if not exists etape text
    check (etape in ('recu', 'banque', 'creation', 'produit', 'publie', 'attente', 'ecarte')),
  add column if not exists contenu text not null default '';
comment on column public.console_trouvailles.etape is 'Contenu > Textes : étape du texte. Vide = selon le statut (nouvelle = reçu, utilisée = publié, écartée = écarté).';
comment on column public.console_trouvailles.contenu is 'Contenu > Textes : le texte écrit dans la console.';
