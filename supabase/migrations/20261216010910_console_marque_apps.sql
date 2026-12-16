-- Apps de chaque marque de la console (Mosaika – Console, 15 décembre 2026).
-- Les noms et adresses sont des données, jamais dans le code (dépôt public). Lecture seulement par la fonction, pour un espace permis.
create table public.console_marque_apps (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  espace_id text not null references public.console_espaces(id) on delete cascade,
  nom text not null check (char_length(nom) between 2 and 60),
  description text check (char_length(description) <= 200),
  adresse text check (adresse is null or adresse ~ '^https://[^\s]{4,200}$'),
  statut text not null default 'pas_en_ligne' check (statut in ('pas_en_ligne', 'beta', 'en_ligne', 'veille')),
  ordre int not null default 0,
  cree timestamptz not null default now()
);
create index console_marque_apps_espace on public.console_marque_apps (espace_id, ordre);
alter table public.console_marque_apps enable row level security;
revoke all on public.console_marque_apps from anon, authenticated;
-- aucune politique : la table ne se lit que par console_marque_apps(p_espace)

create or replace function public.console_marque_apps(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'espace non permis' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nom', a.nom, 'description', a.description, 'adresse', a.adresse, 'statut', a.statut) order by a.ordre, a.nom)
    from public.console_marque_apps a where a.espace_id = p_espace), '[]'::jsonb);
end $$;
revoke execute on function public.console_marque_apps(text) from public, anon;
grant execute on function public.console_marque_apps(text) to authenticated;
