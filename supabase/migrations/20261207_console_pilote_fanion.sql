-- Pilote Fanion (console V3, étape 2, accord de Francois le 7 décembre 2026) :
-- 1. journal des envois de textos des apps (lots + envois), avec les confirmations de Twilio;
-- 2. problèmes ouverts automatiquement quand un envoi échoue;
-- 3. organisations du CRM (clubs de golf, partenaires) et nouvelles étapes de vente.
-- Tout passe par les fonctions de la console (clé secrète) : aucun accès direct pour anon ou authenticated.

-- ---------- 1. Envois ----------
create table public.console_envoi_lots (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  app text not null check (app in ('fanion', 'lechange')),
  sorte text not null default 'texto' check (sorte in ('invitation', 'texto')),
  expediteur text check (char_length(expediteur) <= 80),       -- compte (uid) de l'organisateur
  groupe text check (char_length(groupe) <= 80),               -- groupe de l'app
  offre text check (char_length(offre) <= 80),                 -- invitation (offre) visée, si connue
  nb int not null default 0 check (nb between 0 and 100),
  simule boolean not null default false,                       -- essai : aucun texto n'est parti
  jeton_hash text not null check (char_length(jeton_hash) = 64) -- empreinte du jeton donné aux confirmations Twilio
);
create index console_envoi_lots_cree on public.console_envoi_lots (cree desc);

create table public.console_envois (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  lot uuid not null references public.console_envoi_lots (id) on delete cascade,
  dest text not null check (dest ~ '^[0-9]{4}$'),              -- 4 derniers chiffres seulement (données minimales)
  statut text not null check (statut in ('envoye', 'livre', 'echoue', 'simule')),
  raison text check (char_length(raison) <= 300),
  code_erreur text check (char_length(code_erreur) <= 20),
  sid text unique check (char_length(sid) <= 64),
  unique (lot, dest)
);
create index console_envois_cree on public.console_envois (cree desc);

-- ---------- 2. Problèmes ----------
create table public.console_problemes (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  app text not null check (char_length(app) <= 40),
  genre text not null default 'envoi_echoue' check (genre in ('envoi_echoue')),
  titre text not null check (char_length(titre) between 1 and 200),
  detail text check (char_length(detail) <= 1000),
  envoi uuid unique references public.console_envois (id) on delete cascade,
  statut text not null default 'ouvert' check (statut in ('ouvert', 'regle')),
  regle_le timestamptz,
  regle_par uuid,
  regle_comment text check (char_length(regle_comment) <= 300)
);
create index console_problemes_statut on public.console_problemes (statut, cree desc);

-- Rang d'un statut : une confirmation qui arrive en retard ne fait jamais reculer un envoi
create function private.rang_envoi(s text) returns int language sql immutable set search_path = '' as $$
  select case s when 'envoye' then 1 when 'simule' then 2 when 'livre' then 2 when 'echoue' then 2 else 0 end
$$;

-- Note un résultat d'envoi (réponse du serveur de l'app OU confirmation de Twilio, dans n'importe quel ordre).
-- Un même texto (lot + destinataire) n'est jamais compté deux fois. Un échec ouvre un problème;
-- un envoi réussi plus tard pour la même invitation et le même destinataire règle les problèmes ouverts.
create function public.console_noter_envoi(p_lot uuid, p_dest text, p_statut text, p_sid text default null,
  p_raison text default null, p_code text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.console_envois; l public.console_envoi_lots;
begin
  select * into l from public.console_envoi_lots where id = p_lot;
  if l.id is null then raise exception 'lot inconnu'; end if;
  insert into public.console_envois as v (lot, dest, statut, sid, raison, code_erreur)
  values (p_lot, p_dest, p_statut, nullif(p_sid, ''), left(p_raison, 300), left(p_code, 20))
  on conflict (lot, dest) do update set
    statut = case when private.rang_envoi(excluded.statut) > private.rang_envoi(v.statut) then excluded.statut else v.statut end,
    raison = case when private.rang_envoi(excluded.statut) > private.rang_envoi(v.statut) then coalesce(excluded.raison, v.raison) else coalesce(v.raison, excluded.raison) end,
    code_erreur = coalesce(v.code_erreur, excluded.code_erreur),
    sid = coalesce(v.sid, excluded.sid),
    maj = now()
  returning * into e;

  if e.statut = 'echoue' then
    insert into public.console_problemes (app, titre, detail, envoi)
    values (l.app,
      case when l.sorte = 'invitation' then 'Invitation non reçue' else 'Texto non reçu' end
        || ' · numéro se terminant par ' || e.dest,
      coalesce(e.raison, 'Raison inconnue') || case when l.offre is not null then ' (invitation ' || l.offre || ')' else '' end,
      e.id)
    on conflict (envoi) do nothing;
  elsif e.statut in ('envoye', 'livre') and l.offre is not null then
    update public.console_problemes p set statut = 'regle', regle_le = now(), maj = now(),
      regle_comment = 'Renvoyé avec succès'
    from public.console_envois x join public.console_envoi_lots y on y.id = x.lot
    where p.envoi = x.id and p.statut = 'ouvert' and x.dest = e.dest and y.offre = l.offre and y.app = l.app
      and y.cree < l.cree;
  end if;
  return e.id;
end $$;

-- ---------- 3. CRM : organisations et étapes ----------
create table public.crm_organisations (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  cree_par uuid,
  nom text not null check (char_length(nom) between 1 and 120),
  genre text not null default 'club' check (genre in ('club', 'partenaire', 'media', 'autre')),
  app text check (char_length(app) <= 40),
  ville text check (char_length(ville) <= 120),
  etape text check (etape is null or etape in ('a_contacter', 'echange', 'demo', 'proposition', 'gagne', 'perdu')),
  groupe text check (char_length(groupe) <= 80)              -- groupe de l'app (pour relier ses envois)
);
create unique index crm_organisations_nom on public.crm_organisations (lower(nom));

alter table public.crm_contacts add column organisation_id uuid references public.crm_organisations (id) on delete set null;
create index crm_contacts_organisation on public.crm_contacts (organisation_id);

-- Nouvelles étapes du brief : À contacter → Échange commencé → Démo → Proposition → Gagné / Perdu
alter table public.crm_contacts drop constraint crm_contacts_etape_check;
update public.crm_contacts set etape = case etape when 'contacte' then 'echange' when 'interesse' then 'demo' when 'converti' then 'gagne' else etape end;
alter table public.crm_contacts add constraint crm_contacts_etape_check
  check (etape is null or etape in ('a_contacter', 'echange', 'demo', 'proposition', 'gagne', 'perdu'));

-- ---------- Sécurité ----------
alter table public.console_envoi_lots enable row level security;
alter table public.console_envois enable row level security;
alter table public.console_problemes enable row level security;
alter table public.crm_organisations enable row level security;
revoke all on public.console_envoi_lots, public.console_envois, public.console_problemes, public.crm_organisations from anon, authenticated;
grant select, insert, update, delete on public.console_envoi_lots, public.console_envois, public.console_problemes, public.crm_organisations to service_role;
revoke all on function public.console_noter_envoi(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.console_noter_envoi(uuid, text, text, text, text, text) to service_role;
revoke all on function private.rang_envoi(text) from public, anon, authenticated;
grant execute on function private.rang_envoi(text) to service_role;

-- ---------- Données de la console CRM ----------
create or replace function public.crm_donnees()
 returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object(
    'contacts', coalesce((select jsonb_agg(to_jsonb(c) order by c.maj desc) from public.crm_contacts c), '[]'::jsonb),
    'organisations', coalesce((select jsonb_agg(to_jsonb(o) order by o.nom) from public.crm_organisations o), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'contact_id', n.contact_id, 'cree', n.cree, 'texte', n.texte,
        'auteur', (select u.email from auth.users u where u.id = n.auteur)) order by n.cree desc)
      from (select * from public.crm_notes order by cree desc limit 5000) n), '[]'::jsonb),
    'taches', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'contact_id', t.contact_id, 'cree', t.cree, 'titre', t.titre, 'echeance', t.echeance,
        'faite', t.faite, 'faite_le', t.faite_le, 'auteur', (select u.email from auth.users u where u.id = t.auteur)) order by t.faite, t.echeance nulls last, t.cree)
      from (select * from public.crm_taches order by faite, cree desc limit 5000) t), '[]'::jsonb),
    'envois', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'cree', e.cree, 'maj', e.maj, 'dest', e.dest, 'statut', e.statut,
        'raison', e.raison, 'code', e.code_erreur, 'lot', l.id, 'app', l.app, 'sorte', l.sorte, 'groupe', l.groupe, 'offre', l.offre,
        'expediteur', l.expediteur, 'simule', l.simule) order by e.cree desc)
      from (select * from public.console_envois where cree > now() - interval '90 days' order by cree desc limit 2000) e
      join public.console_envoi_lots l on l.id = e.lot), '[]'::jsonb),
    'problemes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'cree', p.cree, 'app', p.app, 'genre', p.genre, 'titre', p.titre,
        'detail', p.detail, 'statut', p.statut, 'regle_le', p.regle_le, 'regle_comment', p.regle_comment, 'envoi', p.envoi,
        'simule', (select l.simule from public.console_envois x join public.console_envoi_lots l on l.id = x.lot where x.id = p.envoi),
        'regle_par', (select u.email from auth.users u where u.id = p.regle_par)) order by p.statut, p.cree desc)
      from (select * from public.console_problemes where statut = 'ouvert' or cree > now() - interval '90 days' order by cree desc limit 1000) p), '[]'::jsonb)
  );
$function$;
