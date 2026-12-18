-- Le Commis : « C'est quoi? » et « Par quoi le remplacer? » pour un ingrédient de recette (Francois, 18 décembre 2026 :
-- « un petit point d'interrogation… une image avec une description » et « un icône… par quoi on peut remplacer »).
-- Une fiche par ingrédient, commune à tous les foyers : Catherine la prépare une seule fois (fonction ingredient-info).
create table if not exists public.ingredients_info (
  cle text primary key,                 -- le nom de l'ingrédient en minuscules, sans accents ni espaces doubles
  nom text not null,
  description text not null default '',
  image text,                           -- photo de Wikipédia (upload.wikimedia.org), si elle existe
  image_source text,                    -- la page Wikipédia d'où vient la photo
  remplacements jsonb not null default '[]'::jsonb,   -- [{ "par": "...", "note": "..." }]
  cree timestamptz not null default now()
);
alter table public.ingredients_info enable row level security;
drop policy if exists "ingredients_info lecture" on public.ingredients_info;
create policy "ingredients_info lecture" on public.ingredients_info for select to authenticated using (true);
grant select on public.ingredients_info to authenticated;
