-- Le Commis : les recettes favorites du foyer (« Mes recettes »). Le catalogue lui-même est un fichier versionné (web/recettes.json) :
-- un identifiant de recette stable (ex. « poulet-brocoli-plaque ») garde les favoris quand une fiche est corrigée.
create table if not exists public.recettes_favoris (
  id         uuid primary key default gen_random_uuid(),
  foyer_id   uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  recette_id text not null check (length(recette_id) between 1 and 120),
  cree       timestamptz not null default now(),
  unique (foyer_id, recette_id)   -- ajouter deux fois le même favori ne donne qu'une entrée
);

alter table public.recettes_favoris enable row level security;
drop policy if exists foyer_lecture on public.recettes_favoris;
create policy foyer_lecture on public.recettes_favoris for select to authenticated
  using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_favoris;
create policy foyer_ecriture on public.recettes_favoris for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()));
