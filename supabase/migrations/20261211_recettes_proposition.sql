-- « Ce soir, Catherine a trouvé » : savoir si la recette cuisinée venait de la proposition (null : choisie dans la bibliothèque).
alter table public.recettes_journal add column if not exists origine text check (origine in ('proposition'));
