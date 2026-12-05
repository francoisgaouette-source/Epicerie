-- Le Commis : registre des mouvements (ce qui entre et sort de la réserve), pour que Catherine apprenne les habitudes du foyer.
-- Phase 1 : « Ma journée » y note ce qui a été mangé (type « conso »). Plus tard : achats, gaspillage, corrections.
create table if not exists public.mouvements (
  id         uuid primary key default gen_random_uuid(),
  foyer_id   uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  produit_id uuid not null references public.produits(id) on delete cascade,
  lieu_id    uuid references public.lieux(id) on delete cascade,
  type       text not null check (type in ('conso', 'achat', 'gaspillage', 'correction')),
  quantite   numeric not null,            -- en emballages (0,25 = un quart), comme la réserve
  source     text,                         -- « propose » (Catherine l'avait proposé), « bilan » (ajouté à la main)
  jour       date not null default current_date,
  cree       timestamptz not null default now()
);
create index if not exists mouvements_foyer_jour on public.mouvements (foyer_id, jour);

alter table public.mouvements enable row level security;
drop policy if exists foyer_lecture on public.mouvements;
create policy foyer_lecture on public.mouvements for select to authenticated
  using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.mouvements;
create policy foyer_ecriture on public.mouvements for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()));
