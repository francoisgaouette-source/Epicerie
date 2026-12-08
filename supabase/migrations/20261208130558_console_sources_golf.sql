-- Sources de Samuel : les sites où l'assistant du Fanion cherche d'abord les terrains, cartes de pointage et fiches de clubs.
-- Modifiables dans la console (Le Fanion › Sources de Samuel), lues par le Worker du Fanion (lefanion.ai/api/terrains).
create table public.console_sources_golf (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 2 and 60),
  site text not null check (site ~ '^[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"]*)?$' and char_length(site) <= 120),
  portee text not null default 'partout' check (portee in ('quebec', 'monde', 'partout')),
  note text check (char_length(note) <= 200),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  unique (site)
);
comment on table public.console_sources_golf is
  'Sites consultés en priorité par Samuel (Le Fanion) : portee = quebec (terrains du Québec), monde (hors Québec) ou partout. Écrit par la fonction « console » (clé secrète); lu par tous via public.sources_golf().';
alter table public.console_sources_golf enable row level security;
revoke all on public.console_sources_golf from anon, authenticated;
grant all on public.console_sources_golf to service_role;

-- Lecture publique de la liste (des sites publics, rien de privé) pour le Worker du Fanion
create or replace function public.sources_golf()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nom', s.nom, 'site', s.site, 'portee', s.portee) order by s.cree, s.nom), '[]'::jsonb)
  from public.console_sources_golf s;
$$;
revoke all on function public.sources_golf() from public;
grant execute on function public.sources_golf() to anon, authenticated, service_role;

-- La liste donnée par Francois le 7 décembre 2026
insert into public.console_sources_golf (nom, site, portee, cree) values
  ('Golf Québec', 'golfquebec.org', 'quebec', now() - interval '6 minutes'),
  ('GolfPass', 'golfpass.com', 'partout', now() - interval '5 minutes'),
  ('Chronogolf', 'chronogolf.ca', 'quebec', now() - interval '4 minutes'),
  ('Chronogolf', 'chronogolf.com', 'monde', now() - interval '3 minutes'),
  ('18Birdies', '18birdies.com', 'partout', now() - interval '2 minutes'),
  ('SCOREGolf', 'scoregolf.com', 'quebec', now() - interval '1 minute');
