-- Le Commis : les livres de recettes du foyer (Francois, 19 décembre 2026 : « on met le titre Livres de recettes;
-- on peut décider de créer plusieurs livres ou non »). « Mon carnet » reste les favoris (recettes_favoris); ces livres-ci s'ajoutent.
create table if not exists public.recettes_livres (
  id       uuid primary key default gen_random_uuid(),
  foyer_id uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  nom      text not null check (length(btrim(nom)) between 1 and 40),
  cree     timestamptz not null default now(),
  unique (foyer_id, nom)
);
create table if not exists public.recettes_livre_items (
  id         uuid primary key default gen_random_uuid(),
  foyer_id   uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  livre_id   uuid not null references public.recettes_livres(id) on delete cascade,
  recette_id text not null check (length(recette_id) between 1 and 120),
  cree       timestamptz not null default now(),
  unique (livre_id, recette_id)
);
create index if not exists recettes_livre_items_livre on public.recettes_livre_items (livre_id);

alter table public.recettes_livres enable row level security;
alter table public.recettes_livre_items enable row level security;
drop policy if exists foyer_lecture on public.recettes_livres;
create policy foyer_lecture on public.recettes_livres for select to authenticated using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_livres;
create policy foyer_ecriture on public.recettes_livres for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()));
drop policy if exists foyer_lecture on public.recettes_livre_items;
create policy foyer_lecture on public.recettes_livre_items for select to authenticated using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_livre_items;
create policy foyer_ecriture on public.recettes_livre_items for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif())
    and exists (select 1 from public.recettes_livres l where l.id = livre_id and l.foyer_id = (select private.mon_foyer())));
grant select, insert, update, delete on public.recettes_livres, public.recettes_livre_items to authenticated;
