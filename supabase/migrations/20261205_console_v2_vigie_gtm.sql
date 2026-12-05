-- Console V2, tranche 2 : espaces, La Vigie (missions, découvertes) et GTM (fiches produit, brouillons).
-- Appliquée le 5 décembre 2026 (version 20261205150717).
-- Tout passe par des fonctions de la base réservées aux comptes de la console (comme console_idee) :
-- aucune table n'est lisible directement par anon ou authenticated.
-- Isolation : chaque ligne porte son espace; les clés étrangères composées obligent la découverte,
-- la mission et le brouillon à relever du même espace et de la même app.
-- Retour arrière : 20261205_console_v2_vigie_gtm_retour.sql

create table public.console_espaces (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  nom text not null check (char_length(nom) between 2 and 60),
  cree timestamptz not null default now()
);
create table public.console_espace_acces (
  espace_id text not null references public.console_espaces(id) on delete cascade,
  user_id uuid not null references public.console_admins(user_id) on delete cascade,
  ajoute timestamptz not null default now(),
  primary key (espace_id, user_id)
);

create table public.vigie_missions (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  titre text not null check (char_length(titre) between 3 and 120),
  demande text check (char_length(demande) <= 2000),
  criteres jsonb not null default '{"obligatoires": [], "preferences": [], "exclusions": []}',
  sources jsonb not null default '[]',
  frequence text not null default 'manuelle' check (frequence in ('manuelle', 'quotidienne', 'hebdomadaire')),
  fuseau text not null default 'America/Toronto',
  plafond_cout_usd numeric(8,2) not null default 0 check (plafond_cout_usd >= 0),
  statut text not null default 'brouillon' check (statut in ('brouillon', 'active', 'pause')),
  version int not null default 1,
  dernier_passage timestamptz,
  prochain_passage timestamptz,
  demo boolean not null default false,
  cree timestamptz not null default now(),
  unique (id, espace_id, app)
);

create table public.vigie_decouvertes (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  mission_id uuid,
  titre text not null check (char_length(titre) between 3 and 200),
  resume text not null check (char_length(resume) <= 2000),
  raison text not null check (char_length(raison) <= 1000),
  url text check (url is null or url ~ '^https://'),
  extrait text check (char_length(extrait) <= 1000),
  collecte_le timestamptz not null default now(),
  publie_le date,
  incertitude text check (char_length(incertitude) <= 500),
  catalogue jsonb, -- { verdict: nouveau | amelioration | doublon, proches: [...], note }
  statut text not null default 'a_examiner' check (statut in ('a_examiner', 'pertinent', 'non_pertinent', 'archive')),
  empreinte text not null check (char_length(empreinte) between 3 and 128),
  demo boolean not null default false,
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  unique (espace_id, empreinte),
  unique (id, espace_id, app),
  foreign key (mission_id, espace_id, app) references public.vigie_missions(id, espace_id, app)
);

create table public.gtm_produits (
  espace_id text not null references public.console_espaces(id),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  promesse text not null,
  public_cible text not null,
  langue text not null default 'fr-CA',
  canal_propose text not null,
  action_conversion text not null,
  mesure text not null,
  affirmations jsonb not null default '[]',
  tarifs_verifies boolean not null default false,
  demo boolean not null default false,
  maj timestamptz not null default now(),
  primary key (espace_id, app)
);

create table public.gtm_brouillons (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  decouverte_id uuid,
  origine text not null check (origine in ('vigie', 'manuel')),
  objectif text not null,
  public_cible text not null,
  canal text not null,
  offre text,
  appel_action text not null,
  mesure text not null,
  preuves jsonb not null default '[]',
  statut text not null default 'a_valider' check (statut in ('a_valider', 'valide', 'archive')),
  mode text not null default 'simulation' check (mode = 'simulation'), -- aucun envoi tant qu'un canal réel n'est pas raccordé
  cree_par uuid not null,
  cree timestamptz not null default now(),
  demo boolean not null default false,
  -- Idempotence : un seul brouillon par espace + app + découverte (double clic, relance après erreur)
  unique (espace_id, app, decouverte_id),
  foreign key (decouverte_id, espace_id, app) references public.vigie_decouvertes(id, espace_id, app),
  check ((origine = 'vigie') = (decouverte_id is not null))
);

alter table public.console_espaces enable row level security;
alter table public.console_espace_acces enable row level security;
alter table public.vigie_missions enable row level security;
alter table public.vigie_decouvertes enable row level security;
alter table public.gtm_produits enable row level security;
alter table public.gtm_brouillons enable row level security;
-- Aucune politique : seules les fonctions ci-dessous (security definer) lisent et écrivent.
revoke all on public.console_espaces, public.console_espace_acces, public.vigie_missions, public.vigie_decouvertes, public.gtm_produits, public.gtm_brouillons from anon, authenticated;

-- Accès à un espace : compte de la console ET membre de l'espace (écrire : proprio ou gestion)
create function private.espace_permis(p_espace text, p_ecrire boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.console_admins a join public.console_espace_acces e on e.user_id = a.user_id
    where a.user_id = auth.uid() and e.espace_id = p_espace and (not p_ecrire or a.role in ('proprio', 'gestion')))
$$;
revoke all on function private.espace_permis(text, boolean) from public, anon, authenticated;

-- Les espaces que la session peut ouvrir (sélecteur de l'en-tête)
create function public.console_espaces()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.nom) order by s.cree), '[]')
  from public.console_espaces s join public.console_espace_acces e on e.espace_id = s.id
  join public.console_admins a on a.user_id = e.user_id where a.user_id = auth.uid()
$$;

create function public.vigie_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'missions', coalesce((select jsonb_agg(to_jsonb(m) order by m.cree desc) from public.vigie_missions m where m.espace_id = p_espace), '[]'),
    'decouvertes', coalesce((select jsonb_agg(to_jsonb(d) - 'empreinte' order by d.collecte_le desc) from (select * from public.vigie_decouvertes where espace_id = p_espace order by collecte_le desc limit 500) d), '[]'));
end $$;

create function public.vigie_decouverte_statut(p_id uuid, p_statut text)
returns void language plpgsql security definer set search_path = public, private as $$
declare d public.vigie_decouvertes;
begin
  if p_statut not in ('a_examiner', 'pertinent', 'non_pertinent', 'archive') then raise exception 'statut_invalide'; end if;
  select * into d from public.vigie_decouvertes where id = p_id;
  if not found or not private.espace_permis(d.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  update public.vigie_decouvertes set statut = p_statut, maj = now() where id = p_id;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), d.app, 'vigie.decouverte', left(d.titre, 60), jsonb_build_object('statut', p_statut, 'espace', d.espace_id));
end $$;

create function public.gtm_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'produits', coalesce((select jsonb_agg(to_jsonb(p)) from public.gtm_produits p where p.espace_id = p_espace), '[]'),
    'brouillons', coalesce((select jsonb_agg(to_jsonb(b) order by b.cree desc) from public.gtm_brouillons b where b.espace_id = p_espace), '[]'));
end $$;

-- Créer un brouillon GTM depuis une découverte. Même espace et même app, vérifiés ici et par les clés.
-- Un deuxième appel (double clic, relance après une erreur) retourne le brouillon existant.
create function public.gtm_brouillon_depuis_decouverte(p_decouverte uuid)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare d public.vigie_decouvertes; p public.gtm_produits; b public.gtm_brouillons;
begin
  select * into d from public.vigie_decouvertes where id = p_decouverte;
  if not found or not private.espace_permis(d.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  select * into b from public.gtm_brouillons where espace_id = d.espace_id and app = d.app and decouverte_id = d.id;
  if found then return jsonb_build_object('cree', false, 'brouillon', to_jsonb(b)); end if;
  select * into p from public.gtm_produits where espace_id = d.espace_id and app = d.app;
  insert into public.gtm_brouillons (espace_id, app, decouverte_id, origine, objectif, public_cible, canal, offre, appel_action, mesure, preuves, cree_par, demo)
  values (d.espace_id, d.app, d.id, 'vigie',
    'Tirer un contenu de la découverte « ' || d.titre || ' » et mener à : ' || coalesce(p.action_conversion, '[À COMPLÉTER]'),
    coalesce(p.public_cible, '[À COMPLÉTER]'), coalesce(p.canal_propose, '[À COMPLÉTER]'), p.promesse,
    coalesce(p.action_conversion, '[À COMPLÉTER]'), coalesce(p.mesure, '[À COMPLÉTER]'),
    jsonb_build_array(jsonb_build_object('decouverte', d.id, 'titre', d.titre, 'url', d.url, 'extrait', d.extrait, 'catalogue', d.catalogue)),
    auth.uid(), d.demo)
  on conflict (espace_id, app, decouverte_id) do nothing
  returning * into b;
  if b.id is null then -- un autre appel l'a créé en même temps
    select * into b from public.gtm_brouillons where espace_id = d.espace_id and app = d.app and decouverte_id = d.id;
    return jsonb_build_object('cree', false, 'brouillon', to_jsonb(b));
  end if;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), d.app, 'gtm.brouillon', left(d.titre, 60), jsonb_build_object('espace', d.espace_id, 'decouverte', d.id, 'brouillon', b.id, 'origine', 'vigie'));
  return jsonb_build_object('cree', true, 'brouillon', to_jsonb(b));
end $$;

revoke all on function public.console_espaces(), public.vigie_lire(text), public.vigie_decouverte_statut(uuid, text), public.gtm_lire(text), public.gtm_brouillon_depuis_decouverte(uuid) from public, anon;
grant execute on function public.console_espaces(), public.vigie_lire(text), public.vigie_decouverte_statut(uuid, text), public.gtm_lire(text), public.gtm_brouillon_depuis_decouverte(uuid) to authenticated;

-- L'espace L'Établi, ouvert à tous les comptes actuels et futurs de la console
insert into public.console_espaces (id, nom) values ('etabli', 'L’Établi');
insert into public.console_espace_acces (espace_id, user_id) select 'etabli', user_id from public.console_admins;
create function private.acces_etabli() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.console_espace_acces (espace_id, user_id) values ('etabli', new.user_id) on conflict do nothing; return new; end $$;
revoke all on function private.acces_etabli() from public, anon, authenticated;
create trigger console_admins_acces_etabli after insert on public.console_admins for each row execute function private.acces_etabli();

-- Données de démonstration (demo = true, affichées comme telles) : le parcours pilote du Fanion
insert into public.gtm_produits (espace_id, app, promesse, public_cible, canal_propose, action_conversion, mesure, demo) values
  ('etabli', 'fanion', '[À COMPLÉTER : la promesse du Fanion, en une phrase]', 'Golfeurs qui jouent en groupe et veulent progresser [À VALIDER]',
   'Capsule de l’Académie dans l’app, annoncée aux membres', 'Créer une première partie et y inviter ses partenaires',
   'Inscriptions, premières parties avec invitation, abonnements Groupe (à raccorder)', true);
with m as (
  insert into public.vigie_missions (espace_id, app, titre, demande, criteres, frequence, statut, demo) values
    ('etabli', 'fanion', 'Golf avancé · Académie et Laboratoire',
     'Trouver du contenu de golf avancé pour l’Académie, le Laboratoire, les Règles et l’Étiquette.',
     '{"obligatoires": ["Golf avancé", "Distances en verges", "Règles validées à la source officielle"], "preferences": ["Exercices concrets"], "exclusions": ["Initiation", "Promotions"]}',
     'manuelle', 'brouillon', true)
  returning id)
insert into public.vigie_decouvertes (espace_id, app, mission_id, titre, resume, raison, url, extrait, incertitude, catalogue, empreinte, demo)
select 'etabli', 'fanion', m.id, 'Pourquoi les longs putts finissent trop courts',
  'Sur les roulés de plus de 10 verges, la balle finit souvent courte. Viser une zone autour du trou et régler d’abord la vitesse réduit les trois-roulés.',
  'Contenu avancé sur le dosage, utile pour l’Académie et le Laboratoire. Ni initiation ni promotion.',
  null, '[Exemple fictif : aucune page réelle n’a été collectée]',
  'Démonstration : la source n’a pas été vérifiée.',
  '{"verdict": "amelioration", "proches": ["Le roulé de 40 pieds (environ 13 verges)", "Les roulés : la vitesse d’abord"], "note": "Le sujet existe déjà dans l’Académie : proposer une version avancée plutôt qu’une nouvelle capsule."}',
  'demo-fanion-longs-putts', true
from m;
