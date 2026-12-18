-- La Vigie : les vraies sources (Francois, 18 décembre 2026). Une mission a ses sources (fil RSS ou page web);
-- « Lancer maintenant » les lit (fonction console-vigie), Claude Haiku trie les nouveaux articles selon les critères
-- de la mission, et ceux qui comptent arrivent dans « Découverte », à examiner. Aucun passage automatique à cette étape.
-- Plafond par mission et par mois (vigie_missions.plafond_cout_usd), compté dans vigie_passages.
-- Retour : 20261219_console_vigie_sources_retour.sql.

-- Les sources d'une mission
create table public.vigie_sources (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null,
  mission_id uuid not null,
  app text not null,
  nom text not null check (char_length(nom) between 2 and 80),
  url text not null check (url ~ '^https://[^\s/$.?#][^\s]*$' and char_length(url) <= 500),
  sorte text not null check (sorte in ('rss', 'page')),
  etat text not null default 'jamais' check (etat in ('jamais', 'ok', 'erreur')),
  derniere_lecture timestamptz,
  derniere_erreur text check (char_length(derniere_erreur) <= 300),
  cree timestamptz not null default now(),
  unique (mission_id, url),
  foreign key (mission_id, espace_id, app) references public.vigie_missions(id, espace_id, app) on delete cascade
);

-- Les articles déjà triés (gardés ou non), pour ne jamais payer deux fois le même tri
create table public.vigie_vus (
  espace_id text not null,
  empreinte text not null,
  mission_id uuid,
  garde boolean not null default false,
  vu_le timestamptz not null default now(),
  primary key (espace_id, empreinte)
);

-- Chaque passage : ce qui a été lu, gardé, raté et ce que ça a coûté
create table public.vigie_passages (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null,
  mission_id uuid not null references public.vigie_missions(id) on delete cascade,
  lus integer not null default 0,
  nouveaux integer not null default 0,
  gardes integer not null default 0,
  erreurs integer not null default 0,
  cout_usd numeric(10,4) not null default 0,
  note text check (char_length(note) <= 500),
  par uuid,
  le timestamptz not null default now()
);
create index vigie_passages_mission on public.vigie_passages (mission_id, le desc);

alter table public.vigie_sources enable row level security;
alter table public.vigie_vus enable row level security;
alter table public.vigie_passages enable row level security;
revoke all on public.vigie_sources, public.vigie_vus, public.vigie_passages from anon, authenticated;

-- Ce qu'une mission a coûté depuis le 1er du mois (heure de Montréal), en $ US
create function private.vigie_depense_mois(p_mission uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(cout_usd), 0) from public.vigie_passages
  where mission_id = p_mission and le >= (date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto')
$$;
revoke all on function private.vigie_depense_mois(uuid) from public, anon, authenticated;

-- Créer ou modifier une mission (lancement manuel seulement à cette étape)
create function public.vigie_mission_ecrire(p_espace text, p_id uuid, p_app text, p_titre text, p_demande text, p_criteres jsonb, p_plafond_usd numeric, p_statut text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare m public.vigie_missions; t text := btrim(coalesce(p_titre, ''));
  crit jsonb := jsonb_build_object(
    'obligatoires', coalesce((select jsonb_agg(left(btrim(x), 80)) from jsonb_array_elements_text(coalesce(p_criteres->'obligatoires', '[]')) x where btrim(x) <> ''), '[]'),
    'preferences', coalesce((select jsonb_agg(left(btrim(x), 80)) from jsonb_array_elements_text(coalesce(p_criteres->'preferences', '[]')) x where btrim(x) <> ''), '[]'),
    'exclusions', coalesce((select jsonb_agg(left(btrim(x), 80)) from jsonb_array_elements_text(coalesce(p_criteres->'exclusions', '[]')) x where btrim(x) <> ''), '[]'));
begin
  if not private.espace_permis(p_espace, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if char_length(t) < 3 then raise exception 'vigie_titre_requis'; end if;
  if coalesce(p_plafond_usd, -1) < 0 or p_plafond_usd > 50 then raise exception 'plafond_invalide'; end if;
  if coalesce(p_statut, 'active') not in ('active', 'pause') then raise exception 'statut_invalide'; end if;
  if p_id is null then
    insert into public.vigie_missions (espace_id, app, titre, demande, criteres, frequence, plafond_cout_usd, statut)
    values (p_espace, coalesce(nullif(p_app, ''), 'nouvelle'), left(t, 120), left(btrim(coalesce(p_demande, '')), 2000), crit, 'manuelle', p_plafond_usd, coalesce(p_statut, 'active'))
    returning * into m;
  else
    update public.vigie_missions set titre = left(t, 120), demande = left(btrim(coalesce(p_demande, '')), 2000), criteres = crit,
      plafond_cout_usd = p_plafond_usd, statut = coalesce(p_statut, statut), version = version + 1
    where id = p_id and espace_id = p_espace returning * into m;
    if not found then raise exception 'acces_refuse' using errcode = '42501'; end if;
  end if;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), m.app, 'vigie.mission', left(m.titre, 60), jsonb_build_object('espace', p_espace, 'mission', m.id, 'statut', m.statut, 'nouvelle', p_id is null));
  return to_jsonb(m);
end $$;

-- Ajouter une source à une mission
create function public.vigie_source_ajouter(p_mission uuid, p_nom text, p_url text, p_sorte text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare m public.vigie_missions; s public.vigie_sources; u text := btrim(coalesce(p_url, ''));
begin
  select * into m from public.vigie_missions where id = p_mission;
  if not found or not private.espace_permis(m.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if u !~ '^https://[^\s/$.?#][^\s]*$' or char_length(u) > 500 then raise exception 'adresse_invalide'; end if;
  if p_sorte not in ('rss', 'page') then raise exception 'sorte_invalide'; end if;
  if (select count(*) from public.vigie_sources where mission_id = p_mission) >= 10 then raise exception 'vigie_trop_de_sources'; end if;
  insert into public.vigie_sources (espace_id, mission_id, app, nom, url, sorte)
  values (m.espace_id, m.id, m.app, left(coalesce(nullif(btrim(p_nom), ''), regexp_replace(u, '^https://([^/]+).*$', '\1')), 80), u, p_sorte)
  on conflict (mission_id, url) do update set nom = excluded.nom, sorte = excluded.sorte
  returning * into s;
  update public.vigie_missions set sources = coalesce((select jsonb_agg(jsonb_build_object('nom', x.nom, 'url', x.url, 'sorte', x.sorte)) from public.vigie_sources x where x.mission_id = m.id), '[]') where id = m.id;
  return to_jsonb(s);
end $$;

-- Retirer une source (les découvertes déjà trouvées restent)
create function public.vigie_source_retirer(p_id uuid)
returns void language plpgsql security definer set search_path = public, private as $$
declare s public.vigie_sources;
begin
  select * into s from public.vigie_sources where id = p_id;
  if not found or not private.espace_permis(s.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  delete from public.vigie_sources where id = p_id;
  update public.vigie_missions set sources = coalesce((select jsonb_agg(jsonb_build_object('nom', x.nom, 'url', x.url, 'sorte', x.sorte)) from public.vigie_sources x where x.mission_id = s.mission_id), '[]') where id = s.mission_id;
end $$;

-- Avant un passage (fonction console-vigie, avec la session de la personne) : droit d'écrire, mission, sources, dépense du mois
create function public.vigie_passage_preparer(p_mission uuid)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare m public.vigie_missions;
begin
  select * into m from public.vigie_missions where id = p_mission;
  if not found or not private.espace_permis(m.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object('mission', to_jsonb(m),
    'sources', coalesce((select jsonb_agg(to_jsonb(s) order by s.cree) from public.vigie_sources s where s.mission_id = m.id), '[]'),
    'depense_mois_usd', private.vigie_depense_mois(m.id));
end $$;

-- La lecture rend aussi les sources, les derniers passages et la dépense du mois de chaque mission
create or replace function public.vigie_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'missions', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('depense_mois_usd', private.vigie_depense_mois(m.id)) order by m.cree desc) from public.vigie_missions m where m.espace_id = p_espace), '[]'),
    'decouvertes', coalesce((select jsonb_agg(to_jsonb(d) - 'empreinte' order by d.collecte_le desc) from (select * from public.vigie_decouvertes where espace_id = p_espace order by collecte_le desc limit 500) d), '[]'),
    'sources', coalesce((select jsonb_agg(to_jsonb(s) order by s.cree) from public.vigie_sources s where s.espace_id = p_espace), '[]'),
    'passages', coalesce((select jsonb_agg(to_jsonb(p) order by p.le desc) from (select * from public.vigie_passages where espace_id = p_espace order by le desc limit 50) p), '[]'));
end $$;

revoke all on function public.vigie_mission_ecrire(text, uuid, text, text, text, jsonb, numeric, text), public.vigie_source_ajouter(uuid, text, text, text),
  public.vigie_source_retirer(uuid), public.vigie_passage_preparer(uuid) from public, anon;
grant execute on function public.vigie_mission_ecrire(text, uuid, text, text, text, jsonb, numeric, text), public.vigie_source_ajouter(uuid, text, text, text),
  public.vigie_source_retirer(uuid), public.vigie_passage_preparer(uuid) to authenticated;
