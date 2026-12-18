-- Les gros rabais de la semaine, hors des produits du foyer. Lecture commune à tous les foyers (agent du jeudi) :
-- des prix publics de circulaires, aucune donnée d'un foyer. L'app ne montre que les épiceries du lieu ouvert.
create table if not exists public.offres_semaine (
  id uuid primary key default gen_random_uuid(),
  semaine date not null,
  magasin text not null,
  produit text not null,
  format text not null,
  categorie text not null default 'Autre',
  prix numeric not null check (prix > 0),
  prix_reg numeric not null check (prix_reg > prix),
  detail text not null default '',
  debut date,
  fin date not null,
  lien text not null,
  lien_reg text not null,
  exemple boolean not null default false,
  cree timestamptz not null default now(),
  unique (semaine, magasin, produit, format)
);
alter table public.offres_semaine enable row level security;
revoke all on public.offres_semaine from anon, authenticated;
grant select on public.offres_semaine to authenticated;
create policy foyer_lecture on public.offres_semaine for select to authenticated using (private.foyer_actif());

-- Ce que le foyer ne veut plus voir (« Masquer ») : le nom du produit, sans accents ni majuscules, pour toutes les semaines
create table if not exists public.offres_masquees (
  foyer_id uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  produit text not null,
  cree timestamptz not null default now(),
  primary key (foyer_id, produit)
);
alter table public.offres_masquees enable row level security;
revoke all on public.offres_masquees from anon, authenticated;
grant select, insert, delete on public.offres_masquees to authenticated;
create policy foyer_lecture on public.offres_masquees for select to authenticated using (foyer_id = private.mon_foyer());
create policy foyer_ajout on public.offres_masquees for insert to authenticated with check (foyer_id = private.mon_foyer() and private.foyer_actif());
create policy foyer_retrait on public.offres_masquees for delete to authenticated using (foyer_id = private.mon_foyer() and private.foyer_actif());
