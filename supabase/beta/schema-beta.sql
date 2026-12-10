-- Base d'essai « Le Commis bêta » (ziexohcbdaisjosfqxwi), pour beta.lecommis.ai (décision de Francois, 9 décembre 2026).
-- Copie de la structure des tables du Commis prises dans la vraie base (« L'Établi – Console et Commis », gandliltstmtfsmsjaew),
-- sans aucune donnée réelle et sans les tables de la console. Tout y est bidon : chaque testeur a son foyer d'essai,
-- créé à sa première visite par beta_accueillir() et remis à neuf par beta_recommencer() (beta/monde-essai.sql).
-- Toute migration du Commis se fait dans les deux bases, la même : d'abord ici (avec le changement sur la branche beta),
-- puis dans la vraie base au moment de « publie ».

create extension if not exists pgcrypto;
create schema if not exists private;
grant usage on schema private to anon, authenticated;
set check_function_bodies = off;

-- ---------- fonctions
CREATE OR REPLACE FUNCTION private.mon_foyer()
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select m.foyer_id from public.membres m
  where (m.email is not null and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
     or (m.telephone is not null and coalesce(auth.jwt() ->> 'phone', '') <> ''
         and regexp_replace(m.telephone, '\D', '', 'g') = regexp_replace(auth.jwt() ->> 'phone', '\D', '', 'g'))
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION private.est_membre()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ select private.mon_foyer() is not null; $function$;

CREATE OR REPLACE FUNCTION private.tel_e164(t text)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$
  select case
    when t is null or btrim(t) = '' then null
    when length(regexp_replace(t, '\D', '', 'g')) = 10 then '+1' || regexp_replace(t, '\D', '', 'g')
    when length(regexp_replace(t, '\D', '', 'g')) = 11 and left(regexp_replace(t, '\D', '', 'g'), 1) = '1' then '+' || regexp_replace(t, '\D', '', 'g')
    else 'invalide' end;
$function$;

CREATE OR REPLACE FUNCTION private.foyer_actif()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.foyers f where f.id = private.mon_foyer()
                 and (f.essai_fin > now() or coalesce(f.paye_jusqua, '-infinity') > now()));
$function$;

CREATE OR REPLACE FUNCTION private.code_parrain()
 RETURNS text LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp'
AS $function$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.foyers where code_parrain = c);
  end loop;
  return c;
end $function$;

CREATE OR REPLACE FUNCTION private.rang_envoi(s text)
 RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$
  select case s when 'envoye' then 1 when 'simule' then 2 when 'livre' then 2 when 'echoue' then 2 else 0 end
$function$;

CREATE OR REPLACE FUNCTION private.verifier_membres()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'private'
AS $function$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
    new.nom := trim(coalesce(new.nom, ''));
    new.telephone := private.tel_e164(new.telephone);
    if new.telephone = 'invalide' then raise exception 'cellulaire_invalide' using errcode = 'P0001'; end if;
    if new.email is not null and new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'courriel_invalide' using errcode = 'P0001'; end if;
    if new.email is null and new.telephone is null then raise exception 'contact_requis' using errcode = 'P0001'; end if;
    if tg_op = 'INSERT' then
      if new.foyer_id is null then raise exception 'foyer_requis' using errcode = 'P0001'; end if;
      if (select count(*) from public.membres where foyer_id = new.foyer_id) >= 4 then raise exception 'limite_membres' using errcode = 'P0001'; end if;
      if new.invite_par is null then new.invite_par := coalesce(auth.jwt() ->> 'email', auth.jwt() ->> 'phone'); end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if (select count(*) from public.membres where foyer_id = old.foyer_id) <= 1 then raise exception 'dernier_membre' using errcode = 'P0001'; end if;
    return old;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.maj_prix(p_id uuid, p_magasin text, p_entree jsonb)
 RETURNS void LANGUAGE sql SET search_path TO 'public'
AS $function$
  update public.produits
     set prix = prix || jsonb_build_object(p_magasin, coalesce(prix -> p_magasin, '{}'::jsonb) || p_entree)
   where id = p_id;
$function$;

CREATE OR REPLACE FUNCTION public.cellulaire_inscrit(tel text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'private'
AS $function$
  select exists (select 1 from public.membres where telephone is not null and telephone = private.tel_e164(tel));
$function$;

CREATE OR REPLACE FUNCTION public.activer_foyer(p_foyer uuid, p_annees integer DEFAULT 1)
 RETURNS timestamp with time zone LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  update public.foyers
     set paye_jusqua = greatest(now(), coalesce(paye_jusqua, now()), essai_fin) + make_interval(years => greatest(1, p_annees))
   where id = p_foyer
  returning paye_jusqua;
$function$;

CREATE OR REPLACE FUNCTION public.mon_foyer_actif()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'private'
AS $function$ select private.foyer_actif(); $function$;

CREATE OR REPLACE FUNCTION public.temoignages_publies()
 RETURNS TABLE(texte text, prenom text, ville text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select t.texte, t.prenom, t.ville from public.temoignages t
  where t.publie and t.affichage_ok and not t.ecarte
  order by t.created_at desc limit 12;
$function$;

CREATE OR REPLACE FUNCTION public.parrain_prenom(p_code text)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select nullif(split_part(trim(m.nom), ' ', 1), '')
  from public.foyers f join public.membres m on m.foyer_id = f.id and m.role = 'proprio'
  where f.code_parrain = upper(trim(p_code)) limit 1
$function$;

CREATE OR REPLACE FUNCTION public.mon_parrainage()
 RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'private'
AS $function$
  select json_build_object(
    'code', f.code_parrain,
    'amis', (select count(*) from public.parrainages p where p.parrain_foyer = f.id),
    'mois', (select count(*) from public.parrainages p where p.parrain_foyer = f.id and p.mois_offert))
  from public.foyers f where f.id = private.mon_foyer()
$function$;

CREATE OR REPLACE FUNCTION public.creer_foyer(p_nom text, p_prenom text, p_ref text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'private'
AS $function$
declare f uuid; l uuid; parrain uuid; gagnes int;
  tel text := nullif(auth.jwt() ->> 'phone', ''); mail text := nullif(auth.jwt() ->> 'email', '');
begin
  if auth.uid() is null then raise exception 'connexion_requise' using errcode = 'P0001'; end if;
  if private.mon_foyer() is not null then raise exception 'deja_membre' using errcode = 'P0001'; end if;
  insert into public.foyers (nom, proprio) values (coalesce(nullif(trim(p_nom), ''), 'Mon foyer'), auth.uid()) returning id into f;
  insert into public.membres (foyer_id, nom, email, telephone, invite_par, role)
    values (f, trim(coalesce(p_prenom, '')), mail, case when tel is null then null else '+' || regexp_replace(tel, '\D', '', 'g') end, 'creation', 'proprio');
  insert into public.config (foyer_id) values (f);
  insert into public.lieux (foyer_id, nom, ordre, magasins) values (f, 'Maison', 1, array['IGA','Metro','Maxi','Super C','Provigo']) returning id into l;
  insert into public.espaces (foyer_id, lieu_id, nom, ordre)
    select f, l, n, o from (values ('Garde-manger',1),('Réfrigérateur',2),('Congélateur',3),('Sous-sol',4)) v(n, o);
  insert into public.listes (foyer_id, nom, ordre, lieu_id) values (f, 'Épicerie', 1, l);
  if nullif(trim(coalesce(p_ref, '')), '') is not null then
    select id into parrain from public.foyers where code_parrain = upper(trim(p_ref)) and id <> f;
    if parrain is not null then
      update public.foyers set essai_fin = now() + interval '60 days' where id = f;
      select count(*) into gagnes from public.parrainages where parrain_foyer = parrain and mois_offert;
      insert into public.parrainages (parrain_foyer, filleul_foyer, mois_offert) values (parrain, f, gagnes < 12);
      if gagnes < 12 then
        update public.foyers set
          paye_jusqua = case when paye_jusqua > now() then paye_jusqua + interval '30 days' else paye_jusqua end,
          essai_fin = case when paye_jusqua > now() then essai_fin else greatest(essai_fin, now()) + interval '30 days' end
        where id = parrain;
      end if;
    end if;
  end if;
  return f;
end $function$;

-- reprendre_compte : sur le bêta, aucun ancien compte à reprendre
CREATE OR REPLACE FUNCTION public.reprendre_compte()
 RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$ select 0; $function$;

CREATE OR REPLACE FUNCTION public.mes_donnees(p_app text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
declare
  s text := nullif(auth.jwt() ->> 'sub', '');
  f uuid := private.mon_foyer();
begin
  if s is null then raise exception 'non_connecte' using errcode = '42501'; end if;
  return jsonb_build_object(
    'foyer', (select to_jsonb(x) from public.foyers x where x.id = f),
    'membres_du_foyer', coalesce((select jsonb_agg(jsonb_build_object('nom', x.nom, 'role', x.role)) from public.membres x where x.foyer_id = f), '[]'),
    'config', coalesce((select jsonb_agg(to_jsonb(x)) from public.config x where x.foyer_id = f), '[]'),
    'economies', coalesce((select jsonb_agg(to_jsonb(x)) from public.economies x where x.foyer_id = f), '[]'),
    'epicerie', coalesce((select jsonb_agg(to_jsonb(x)) from public.epicerie x where x.foyer_id = f), '[]'),
    'inventaire', coalesce((select jsonb_agg(to_jsonb(x)) from public.inventaire x where x.foyer_id = f), '[]'),
    'lieux', coalesce((select jsonb_agg(to_jsonb(x)) from public.lieux x where x.foyer_id = f), '[]'),
    'produits', coalesce((select jsonb_agg(to_jsonb(x)) from public.produits x where x.foyer_id = f), '[]'),
    'speciaux', coalesce((select jsonb_agg(to_jsonb(x)) from public.speciaux x where x.foyer_id = f), '[]'));
end $function$;

-- ---------- tables
create sequence if not exists public.couts_ia_id_seq;

create table public.foyers (
  id uuid default gen_random_uuid() not null,
  nom text default 'Mon foyer'::text not null,
  proprio uuid,
  essai_fin timestamp with time zone default (now() + '30 days'::interval) not null,
  paye_jusqua timestamp with time zone,
  circulaires boolean default false not null,
  cree timestamp with time zone default now() not null,
  code_parrain text default private.code_parrain() not null
);
create table public.membres (
  email text,
  nom text default ''::text not null,
  invite_par text,
  cree timestamp with time zone default now() not null,
  id uuid default gen_random_uuid() not null,
  telephone text,
  foyer_id uuid default private.mon_foyer(),
  role text default 'membre'::text not null
);
create table public.abonnements (
  id uuid default gen_random_uuid() not null,
  email text default lower((auth.jwt() ->> 'email'::text)),
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  cree timestamp with time zone default now() not null,
  user_id uuid default auth.uid(),
  foyer_id uuid default private.mon_foyer(),
  notif_jeudi boolean default true not null,
  notif_bilan boolean default true not null
);
create table public.config (
  id integer,
  magasins text[] default ARRAY['IGA'::text, 'Metro'::text, 'Maxi'::text, 'Super C'::text, 'Provigo'::text] not null,
  region text default 'Montréal, QC'::text not null,
  derniere_verif timestamp with time zone,
  semaine text,
  resume text,
  bilan_heure integer default 21 not null,
  dernier_bilan date,
  foyer_id uuid default private.mon_foyer(),
  liste_samedi boolean default true not null
);
create table public.console_questions (
  id bigint generated always as identity not null,
  cree timestamp with time zone default now() not null,
  app text not null,
  qui text default (auth.uid())::text,
  foyer_id uuid default private.mon_foyer(),
  question text not null,
  reponse text,
  contexte text
);
create table public.couts_ia (
  id bigint default nextval('couts_ia_id_seq'::regclass) not null,
  cree timestamp with time zone default now() not null,
  app text default 'commis'::text not null,
  fonction text not null,
  foyer_id uuid,
  modele text not null,
  entree integer default 0 not null,
  sortie integer default 0 not null,
  cache_ecrit integer default 0 not null,
  cache_lu integer default 0 not null,
  recherches integer default 0 not null,
  cout_usd numeric(12,6) default 0 not null
);
create table public.economies (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  produit_id uuid,
  nom text not null,
  magasin text,
  date_achat date default CURRENT_DATE not null,
  quantite numeric default 1 not null,
  prix_paye numeric not null,
  prix_ref numeric not null,
  montant numeric not null,
  source text not null,
  cree timestamp with time zone default now() not null
);
create table public.epicerie (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  qte text default ''::text not null,
  fait boolean default false not null,
  par text default COALESCE((auth.jwt() ->> 'email'::text), (auth.jwt() ->> 'phone'::text)),
  cree timestamp with time zone default now() not null,
  photo text,
  liste_id uuid,
  foyer_id uuid default private.mon_foyer()
);
create table public.espaces (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  ordre integer default 0 not null,
  cree timestamp with time zone default now() not null,
  lieu_id uuid,
  foyer_id uuid default private.mon_foyer()
);
create table public.idees (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  user_id uuid default auth.uid() not null,
  prenom text,
  type text default 'idee'::text not null,
  texte text not null,
  ecran text,
  appareil text,
  contact_ok boolean default false not null,
  source text default 'app'::text not null,
  statut text default 'recue'::text not null,
  reponse text,
  repondu timestamp with time zone,
  cree timestamp with time zone default now() not null,
  maj timestamp with time zone default now() not null
);
create table public.inventaire (
  id uuid default gen_random_uuid() not null,
  produit_id uuid not null,
  lieu_id uuid not null,
  espace_id uuid,
  stock numeric default 0 not null,
  minimum numeric,
  peremption date,
  maj timestamp with time zone default now() not null,
  foyer_id uuid default private.mon_foyer()
);
create table public.lieux (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  ordre integer default 0 not null,
  cree timestamp with time zone default now() not null,
  foyer_id uuid default private.mon_foyer(),
  magasins text[],
  code_postal text
);
create table public.listes (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  ordre integer default 0 not null,
  cree timestamp with time zone default now() not null,
  foyer_id uuid default private.mon_foyer(),
  lieu_id uuid
);
create table public.mouvements (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  produit_id uuid not null,
  lieu_id uuid,
  type text not null,
  quantite numeric not null,
  source text,
  jour date default CURRENT_DATE not null,
  cree timestamp with time zone default now() not null
);
create table public.nouveautes (
  id uuid default gen_random_uuid() not null,
  titre text not null,
  texte text,
  ecran text,
  idee_id uuid,
  cree timestamp with time zone default now() not null
);
create table public.panier (
  id uuid default gen_random_uuid() not null,
  lot uuid not null,
  magasin text default ''::text not null,
  date_achat date,
  texte text default ''::text not null,
  produit_id uuid,
  nom text not null,
  marque text default ''::text not null,
  format text default ''::text not null,
  categorie text default 'Autre'::text not null,
  quantite numeric default 1 not null,
  prix_unitaire numeric,
  prix_total numeric,
  espace_id uuid,
  peremption date,
  confiance text default 'moyenne'::text not null,
  photo text,
  par text default (auth.jwt() ->> 'email'::text),
  cree timestamp with time zone default now() not null,
  foyer_id uuid default private.mon_foyer()
);
create table public.parrainages (
  id uuid default gen_random_uuid() not null,
  parrain_foyer uuid not null,
  filleul_foyer uuid not null,
  mois_offert boolean default false not null,
  cree timestamp with time zone default now() not null
);
create table public.partages (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  user_id uuid default auth.uid() not null,
  canal text not null,
  moment text,
  cree timestamp with time zone default now() not null
);
create table public.produits (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  marque text default ''::text not null,
  format text default ''::text not null,
  categorie text default 'Autre'::text not null,
  prix jsonb default '{}'::jsonb not null,
  cree timestamp with time zone default now() not null,
  photo text,
  espace_id uuid,
  stock numeric default 0 not null,
  minimum numeric,
  peremption date,
  surveiller boolean default false not null,
  prix_cible numeric,
  liste_id uuid,
  foyer_id uuid default private.mon_foyer(),
  lieux uuid[]
);
create table public.push_cles (nom text not null, valeur text not null);
create table public.recettes_favoris (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  recette_id text not null,
  cree timestamp with time zone default now() not null
);
create table public.sondages (
  id uuid default gen_random_uuid() not null,
  foyer_id uuid default private.mon_foyer() not null,
  user_id uuid default auth.uid() not null,
  note integer not null,
  raison text,
  cree timestamp with time zone default now() not null
);
create table public.speciaux (
  id uuid default gen_random_uuid() not null,
  item text not null,
  magasin text not null,
  prix numeric,
  prix_reg numeric,
  detail text default ''::text not null,
  debut date,
  fin date,
  lien text default ''::text not null,
  semaine text default ''::text not null,
  trouve timestamp with time zone default now() not null,
  ignore boolean default false not null,
  foyer_id uuid default private.mon_foyer()
);
create table public.surveiller (
  id uuid default gen_random_uuid() not null,
  nom text not null,
  prix_cible numeric,
  par text default (auth.jwt() ->> 'email'::text),
  cree timestamp with time zone default now() not null,
  foyer_id uuid default private.mon_foyer()
);
create table public.temoignages (
  id uuid default gen_random_uuid() not null,
  created_at timestamp with time zone default now() not null,
  user_id uuid default auth.uid() not null,
  foyer_id uuid default private.mon_foyer(),
  texte text not null,
  prenom text,
  ville text,
  affichage_ok boolean default false not null,
  publie boolean default false not null,
  ecarte boolean default false not null
);
create table public.veille_prix (
  cle text not null,
  semaine date not null,
  resultat jsonb default '{}'::jsonb not null,
  magasins text[] default '{}'::text[] not null,
  maj timestamp with time zone default now() not null
);

-- ---------- contraintes
alter table public.couts_ia add constraint couts_ia_pkey PRIMARY KEY (id);
alter table public.idees add constraint idees_pkey PRIMARY KEY (id);
alter table public.sondages add constraint sondages_pkey PRIMARY KEY (id);
alter table public.abonnements add constraint abonnements_pkey PRIMARY KEY (id);
alter table public.economies add constraint economies_pkey PRIMARY KEY (id);
alter table public.surveiller add constraint surveiller_pkey PRIMARY KEY (id);
alter table public.console_questions add constraint console_questions_pkey PRIMARY KEY (id);
alter table public.produits add constraint produits_pkey PRIMARY KEY (id);
alter table public.espaces add constraint espaces_pkey PRIMARY KEY (id);
alter table public.foyers add constraint foyers_pkey PRIMARY KEY (id);
alter table public.speciaux add constraint speciaux_pkey PRIMARY KEY (id);
alter table public.partages add constraint partages_pkey PRIMARY KEY (id);
alter table public.parrainages add constraint parrainages_pkey PRIMARY KEY (id);
alter table public.panier add constraint panier_pkey PRIMARY KEY (id);
alter table public.inventaire add constraint inventaire_pkey PRIMARY KEY (id);
alter table public.nouveautes add constraint nouveautes_pkey PRIMARY KEY (id);
alter table public.mouvements add constraint mouvements_pkey PRIMARY KEY (id);
alter table public.lieux add constraint lieux_pkey PRIMARY KEY (id);
alter table public.membres add constraint membres_pkey PRIMARY KEY (id);
alter table public.listes add constraint listes_pkey PRIMARY KEY (id);
alter table public.temoignages add constraint temoignages_pkey PRIMARY KEY (id);
alter table public.veille_prix add constraint veille_prix_pkey PRIMARY KEY (cle, semaine);
alter table public.recettes_favoris add constraint recettes_favoris_pkey PRIMARY KEY (id);
alter table public.epicerie add constraint epicerie_pkey PRIMARY KEY (id);
alter table public.push_cles add constraint push_cles_pkey PRIMARY KEY (nom);
alter table public.abonnements add constraint abonnements_endpoint_key UNIQUE (endpoint);
alter table public.recettes_favoris add constraint recettes_favoris_foyer_id_recette_id_key UNIQUE (foyer_id, recette_id);
alter table public.parrainages add constraint parrainages_filleul_foyer_key UNIQUE (filleul_foyer);
alter table public.inventaire add constraint inventaire_produit_id_lieu_id_key UNIQUE (produit_id, lieu_id);
alter table public.foyers add constraint foyers_code_parrain_key UNIQUE (code_parrain);
alter table public.sondages add constraint sondages_note_check CHECK (((note >= 0) AND (note <= 10)));
alter table public.console_questions add constraint console_questions_app_check CHECK ((app = ANY (ARRAY['commis'::text, 'fanion'::text, 'plumeau'::text])));
alter table public.console_questions add constraint console_questions_contexte_check CHECK ((char_length(contexte) <= 1000));
alter table public.console_questions add constraint console_questions_question_check CHECK ((char_length(question) <= 2000));
alter table public.console_questions add constraint console_questions_reponse_check CHECK ((char_length(reponse) <= 4000));
alter table public.economies add constraint economies_montant_check CHECK ((montant > (0)::numeric));
alter table public.economies add constraint economies_prix_paye_check CHECK ((prix_paye >= (0)::numeric));
alter table public.economies add constraint economies_prix_ref_check CHECK ((prix_ref > (0)::numeric));
alter table public.economies add constraint economies_quantite_check CHECK ((quantite > (0)::numeric));
alter table public.economies add constraint economies_source_check CHECK ((source = ANY (ARRAY['special'::text, 'habituel'::text])));
alter table public.idees add constraint idees_appareil_check CHECK ((char_length(appareil) <= 200));
alter table public.idees add constraint idees_ecran_check CHECK ((char_length(ecran) <= 40));
alter table public.idees add constraint idees_prenom_check CHECK ((char_length(prenom) <= 60));
alter table public.idees add constraint idees_reponse_check CHECK ((char_length(reponse) <= 2000));
alter table public.idees add constraint idees_source_check CHECK ((source = ANY (ARRAY['app'::text, 'sondage'::text, 'rosalie'::text, 'beta'::text])));
alter table public.idees add constraint idees_statut_check CHECK ((statut = ANY (ARRAY['recue'::text, 'etudiee'::text, 'prevue'::text, 'faite'::text, 'non'::text])));
alter table public.idees add constraint idees_texte_check CHECK (((char_length(texte) >= 2) AND (char_length(texte) <= 2000)));
alter table public.idees add constraint idees_type_check CHECK ((type = ANY (ARRAY['idee'::text, 'probleme'::text, 'aime'::text, 'autre'::text])));
alter table public.membres add constraint membres_contact CHECK (((email IS NOT NULL) OR (telephone IS NOT NULL)));
alter table public.mouvements add constraint mouvements_type_check CHECK ((type = ANY (ARRAY['conso'::text, 'achat'::text, 'gaspillage'::text, 'correction'::text])));
alter table public.nouveautes add constraint nouveautes_ecran_check CHECK ((char_length(ecran) <= 40));
alter table public.nouveautes add constraint nouveautes_texte_check CHECK ((char_length(texte) <= 1000));
alter table public.nouveautes add constraint nouveautes_titre_check CHECK (((char_length(titre) >= 2) AND (char_length(titre) <= 120)));
alter table public.partages add constraint partages_canal_check CHECK ((canal = ANY (ARRAY['partage'::text, 'texto'::text, 'courriel'::text, 'whatsapp'::text, 'copie'::text, 'contacts'::text, 'facebook'::text])));
alter table public.recettes_favoris add constraint recettes_favoris_recette_id_check CHECK (((length(recette_id) >= 1) AND (length(recette_id) <= 120)));
alter table public.sondages add constraint sondages_raison_check CHECK ((char_length(raison) <= 2000));
alter table public.temoignages add constraint temoignages_prenom_check CHECK ((char_length(prenom) <= 40));
alter table public.temoignages add constraint temoignages_texte_check CHECK (((char_length(texte) >= 3) AND (char_length(texte) <= 1000)));
alter table public.temoignages add constraint temoignages_ville_check CHECK ((char_length(ville) <= 60));
alter table public.inventaire add constraint inventaire_produit_id_fkey FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE CASCADE;
alter table public.surveiller add constraint surveiller_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.console_questions add constraint console_questions_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.panier add constraint panier_espace_id_fkey FOREIGN KEY (espace_id) REFERENCES espaces(id) ON DELETE SET NULL;
alter table public.panier add constraint panier_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.inventaire add constraint inventaire_lieu_id_fkey FOREIGN KEY (lieu_id) REFERENCES lieux(id) ON DELETE CASCADE;
alter table public.panier add constraint panier_produit_id_fkey FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE SET NULL;
alter table public.parrainages add constraint parrainages_filleul_foyer_fkey FOREIGN KEY (filleul_foyer) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.inventaire add constraint inventaire_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.parrainages add constraint parrainages_parrain_foyer_fkey FOREIGN KEY (parrain_foyer) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.inventaire add constraint inventaire_espace_id_fkey FOREIGN KEY (espace_id) REFERENCES espaces(id) ON DELETE SET NULL;
alter table public.temoignages add constraint temoignages_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE SET NULL;
alter table public.partages add constraint partages_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.idees add constraint idees_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.produits add constraint produits_espace_id_fkey FOREIGN KEY (espace_id) REFERENCES espaces(id) ON DELETE SET NULL;
alter table public.produits add constraint produits_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.produits add constraint produits_liste_id_fkey FOREIGN KEY (liste_id) REFERENCES listes(id) ON DELETE SET NULL;
alter table public.espaces add constraint espaces_lieu_id_fkey FOREIGN KEY (lieu_id) REFERENCES lieux(id) ON DELETE CASCADE;
alter table public.espaces add constraint espaces_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.recettes_favoris add constraint recettes_favoris_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.epicerie add constraint epicerie_liste_id_fkey FOREIGN KEY (liste_id) REFERENCES listes(id) ON DELETE CASCADE;
alter table public.epicerie add constraint epicerie_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.config add constraint config_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.sondages add constraint sondages_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.economies add constraint economies_produit_id_fkey FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE SET NULL;
alter table public.economies add constraint economies_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.listes add constraint listes_lieu_id_fkey FOREIGN KEY (lieu_id) REFERENCES lieux(id) ON DELETE CASCADE;
alter table public.abonnements add constraint abonnements_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.membres add constraint membres_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.listes add constraint listes_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.mouvements add constraint mouvements_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.mouvements add constraint mouvements_lieu_id_fkey FOREIGN KEY (lieu_id) REFERENCES lieux(id) ON DELETE CASCADE;
alter table public.lieux add constraint lieux_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.mouvements add constraint mouvements_produit_id_fkey FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE CASCADE;
alter table public.speciaux add constraint speciaux_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE CASCADE;
alter table public.couts_ia add constraint couts_ia_foyer_id_fkey FOREIGN KEY (foyer_id) REFERENCES foyers(id) ON DELETE SET NULL;
alter table public.nouveautes add constraint nouveautes_idee_id_fkey FOREIGN KEY (idee_id) REFERENCES idees(id) ON DELETE SET NULL;

-- ---------- index
CREATE INDEX epicerie_foyer_idx ON public.epicerie USING btree (foyer_id);
CREATE INDEX couts_ia_cree ON public.couts_ia USING btree (cree DESC);
CREATE INDEX lieux_foyer_idx ON public.lieux USING btree (foyer_id);
CREATE INDEX membres_foyer_idx ON public.membres USING btree (foyer_id);
CREATE UNIQUE INDEX membres_tel_unique ON public.membres USING btree (telephone) WHERE (telephone IS NOT NULL);
CREATE INDEX inventaire_foyer_idx ON public.inventaire USING btree (foyer_id);
CREATE INDEX espaces_foyer_idx ON public.espaces USING btree (foyer_id);
CREATE INDEX temoignages_user_idx ON public.temoignages USING btree (user_id);
CREATE INDEX idees_user ON public.idees USING btree (user_id, cree DESC);
CREATE INDEX mouvements_foyer_jour ON public.mouvements USING btree (foyer_id, jour);
CREATE INDEX panier_foyer_idx ON public.panier USING btree (foyer_id);
CREATE UNIQUE INDEX membres_email_unique ON public.membres USING btree (lower(email)) WHERE (email IS NOT NULL);
CREATE INDEX abonnements_foyer_idx ON public.abonnements USING btree (foyer_id);
CREATE INDEX inventaire_lieu_idx ON public.inventaire USING btree (lieu_id);
CREATE INDEX couts_ia_foyer ON public.couts_ia USING btree (foyer_id);
CREATE INDEX config_foyer_idx ON public.config USING btree (foyer_id);
CREATE INDEX economies_foyer_date_idx ON public.economies USING btree (foyer_id, date_achat DESC);
CREATE INDEX surveiller_foyer_idx ON public.surveiller USING btree (foyer_id);
CREATE INDEX temoignages_foyer_idx ON public.temoignages USING btree (foyer_id);
CREATE INDEX listes_foyer_idx ON public.listes USING btree (foyer_id);
CREATE INDEX console_questions_foyer_idx ON public.console_questions USING btree (foyer_id);
CREATE UNIQUE INDEX config_foyer_unique ON public.config USING btree (foyer_id);
CREATE INDEX produits_espace_idx ON public.produits USING btree (espace_id);
CREATE INDEX listes_lieu_idx ON public.listes USING btree (lieu_id);
CREATE INDEX speciaux_foyer_idx ON public.speciaux USING btree (foyer_id);
CREATE INDEX produits_foyer_idx ON public.produits USING btree (foyer_id);
CREATE INDEX console_questions_cree_idx ON public.console_questions USING btree (app, cree DESC);
CREATE UNIQUE INDEX produits_foyer_nom_unique ON public.produits USING btree (foyer_id, lower(nom));
CREATE INDEX economies_produit_idx ON public.economies USING btree (produit_id);

-- ---------- déclencheurs
CREATE TRIGGER membres_verif_del BEFORE DELETE ON public.membres FOR EACH ROW EXECUTE FUNCTION private.verifier_membres();
CREATE TRIGGER membres_verif_ins BEFORE INSERT OR UPDATE ON public.membres FOR EACH ROW EXECUTE FUNCTION private.verifier_membres();

-- ---------- règles d'accès (les mêmes que la vraie base)
alter table public.abonnements enable row level security;
alter table public.config enable row level security;
alter table public.console_questions enable row level security;
alter table public.couts_ia enable row level security;
alter table public.economies enable row level security;
alter table public.epicerie enable row level security;
alter table public.espaces enable row level security;
alter table public.foyers enable row level security;
alter table public.idees enable row level security;
alter table public.inventaire enable row level security;
alter table public.lieux enable row level security;
alter table public.listes enable row level security;
alter table public.membres enable row level security;
alter table public.mouvements enable row level security;
alter table public.nouveautes enable row level security;
alter table public.panier enable row level security;
alter table public.parrainages enable row level security;
alter table public.partages enable row level security;
alter table public.produits enable row level security;
alter table public.push_cles enable row level security;
alter table public.recettes_favoris enable row level security;
alter table public.sondages enable row level security;
alter table public.speciaux enable row level security;
alter table public.surveiller enable row level security;
alter table public.temoignages enable row level security;
alter table public.veille_prix enable row level security;

create policy abonnements_siens on public.abonnements as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND (user_id = auth.uid()))) with check (((foyer_id = private.mon_foyer()) AND (user_id = auth.uid())));
create policy foyer_ecriture on public.config as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.config as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy console_questions_ajout on public.console_questions as PERMISSIVE for INSERT to authenticated with check (((app = 'commis'::text) AND (qui = (( SELECT auth.uid() AS uid))::text) AND (foyer_id IS NOT NULL) AND (foyer_id = private.mon_foyer())));
create policy foyer_ecriture on public.economies as PERMISSIVE for ALL to authenticated using (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif))) with check (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif)));
create policy foyer_lecture on public.economies as PERMISSIVE for SELECT to authenticated using ((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)));
create policy foyer_ecriture on public.epicerie as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.epicerie as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.espaces as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.espaces as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_renommer on public.foyers as PERMISSIVE for UPDATE to authenticated using (((id = private.mon_foyer()) AND (proprio = auth.uid()))) with check (((id = private.mon_foyer()) AND (proprio = auth.uid())));
create policy foyer_voir on public.foyers as PERMISSIVE for SELECT to authenticated using ((id = private.mon_foyer()));
create policy idee_ajout on public.idees as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (foyer_id = private.mon_foyer()) AND (statut = 'recue'::text) AND (reponse IS NULL) AND (repondu IS NULL)));
create policy idee_lecture on public.idees as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));
create policy foyer_ecriture on public.inventaire as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.inventaire as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.lieux as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.lieux as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.listes as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.listes as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy membres_ajout on public.membres as PERMISSIVE for INSERT to authenticated with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy membres_lecture on public.membres as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy membres_modif on public.membres as PERMISSIVE for UPDATE to authenticated using ((foyer_id = private.mon_foyer())) with check ((foyer_id = private.mon_foyer()));
create policy membres_retrait on public.membres as PERMISSIVE for DELETE to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.mouvements as PERMISSIVE for ALL to authenticated using (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif))) with check (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif)));
create policy foyer_lecture on public.mouvements as PERMISSIVE for SELECT to authenticated using ((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)));
create policy nouveaute_lecture on public.nouveautes as PERMISSIVE for SELECT to authenticated using (true);
create policy foyer_ecriture on public.panier as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.panier as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy parrain_lecture on public.parrainages as PERMISSIVE for SELECT to authenticated using ((parrain_foyer = private.mon_foyer()));
create policy partage_ajout on public.partages as PERMISSIVE for INSERT to authenticated with check (((foyer_id = private.mon_foyer()) AND (user_id = auth.uid())));
create policy foyer_ecriture on public.produits as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.produits as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.recettes_favoris as PERMISSIVE for ALL to authenticated using (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif))) with check (((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)) AND ( SELECT private.foyer_actif() AS foyer_actif)));
create policy foyer_lecture on public.recettes_favoris as PERMISSIVE for SELECT to authenticated using ((foyer_id = ( SELECT private.mon_foyer() AS mon_foyer)));
create policy sondage_ajout on public.sondages as PERMISSIVE for INSERT to authenticated with check (((user_id = auth.uid()) AND (foyer_id = private.mon_foyer())));
create policy sondage_lecture on public.sondages as PERMISSIVE for SELECT to authenticated using ((user_id = auth.uid()));
create policy sondage_maj on public.sondages as PERMISSIVE for UPDATE to authenticated using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
create policy foyer_ecriture on public.speciaux as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.speciaux as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy foyer_ecriture on public.surveiller as PERMISSIVE for ALL to authenticated using (((foyer_id = private.mon_foyer()) AND private.foyer_actif())) with check (((foyer_id = private.mon_foyer()) AND private.foyer_actif()));
create policy foyer_lecture on public.surveiller as PERMISSIVE for SELECT to authenticated using ((foyer_id = private.mon_foyer()));
create policy temoignages_ajout on public.temoignages as PERMISSIVE for INSERT to authenticated with check (((user_id = ( SELECT auth.uid() AS uid)) AND (publie = false)));
create policy temoignages_lecture on public.temoignages as PERMISSIVE for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy temoignages_retrait on public.temoignages as PERMISSIVE for DELETE to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));

-- ---------- temps réel (les mêmes tables que la vraie base)
alter publication supabase_realtime add table public.membres, public.epicerie, public.surveiller, public.produits, public.speciaux,
  public.config, public.espaces, public.panier, public.listes, public.lieux, public.inventaire, public.foyers, public.economies;

-- ---------- photos (même seau et mêmes règles, sans l'exception du premier foyer)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy photos_membres_lecture on storage.objects for select to authenticated
  using (bucket_id = 'photos' and private.mon_foyer() is not null and (storage.foldername(name))[1] = private.mon_foyer()::text);
create policy photos_membres_ajout on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = private.mon_foyer()::text and private.foyer_actif());
create policy photos_membres_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = private.mon_foyer()::text);

-- La table config n'as pas de clé primaire : comme dans la vraie base, le temps réel la publie en entier (sinon on ne peut pas effacer un foyer).
alter table public.config replica identity full;

-- Ajouté le 9 décembre 2026 (migration 20261209_recettes_journal.sql, qui remplace aussi mes_donnees par la version complète)
create table if not exists public.recettes_journal (
  id          uuid primary key default gen_random_uuid(),
  foyer_id    uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  recette_id  text not null check (length(recette_id) between 1 and 120),
  membre_id   uuid references public.membres(id) on delete set null,
  jour        date not null default current_date,
  note        smallint check (note between 1 and 5),
  commentaire text check (length(commentaire) <= 500),
  cree        timestamptz not null default now()
);
create index if not exists recettes_journal_foyer_recette on public.recettes_journal (foyer_id, recette_id);

alter table public.recettes_journal enable row level security;
drop policy if exists foyer_lecture on public.recettes_journal;
create policy foyer_lecture on public.recettes_journal for select to authenticated
  using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_journal;
create policy foyer_ecriture on public.recettes_journal for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif())
    and (membre_id is null or exists (select 1 from public.membres m where m.id = membre_id and m.foyer_id = (select private.mon_foyer()))));

-- Ajouté le 10 décembre 2026 (migration 20261210_recettes_foyer.sql, qui remplace aussi mes_donnees)
create table if not exists public.recettes_foyer (
  id        uuid primary key default gen_random_uuid(),
  foyer_id  uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  fiche     jsonb not null check (jsonb_typeof(fiche) = 'object' and length(fiche::text) <= 40000),
  source    text check (length(source) <= 2000),   -- l'adresse de la page, ou null (photo, recette écrite à la main)
  cree      timestamptz not null default now()
);
create index if not exists recettes_foyer_foyer on public.recettes_foyer (foyer_id);

alter table public.recettes_foyer enable row level security;
drop policy if exists foyer_lecture on public.recettes_foyer;
create policy foyer_lecture on public.recettes_foyer for select to authenticated
  using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_foyer;
create policy foyer_ecriture on public.recettes_foyer for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()));

-- Ajouté le 10 décembre 2026 (migration 20261211_recettes_proposition.sql)
alter table public.recettes_journal add column if not exists origine text check (origine in ('proposition'));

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
