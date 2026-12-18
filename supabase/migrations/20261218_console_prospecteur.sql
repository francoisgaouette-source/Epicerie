-- La Vigie › Le Prospecteur, étape 1 (Francois, 18 décembre 2026) : sans IA et sans coût.
-- Des fiches d'occasions d'affaires (apps existantes à refaire mieux et moins cher, concepts tirés de ces apps, idées originales)
-- que Francois garde, écarte ou envoie dans Communication › Idée › Nouvelle app. Rien n'est validé d'avance : tout arrive « à vérifier ».
-- Comme La Vigie : aucune table n'est lisible directement; seules les fonctions ci-dessous (security definer) lisent et écrivent,
-- pour les comptes de la console membres de l'espace (écrire : proprio ou gestion).
-- Chaque décision demande une raison et reste dans prospecteur_decisions (on n'y efface ni ne modifie rien).
-- Retour arrière : 20261218_console_prospecteur_retour.sql

create table public.prospecteur_fiches (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  -- Clé stable pour l'import (app:17, concept:inspect, idee:i1) : un deuxième import ne crée aucun doublon
  cle text not null check (cle ~ '^[a-z]+:[a-z0-9_-]{1,40}$'),
  sorte text not null check (sorte in ('app', 'concept', 'idee')),
  nom text not null check (char_length(nom) between 1 and 120),
  segment text check (char_length(segment) <= 60),
  resume text check (char_length(resume) <= 2000),
  -- Le reste de la fiche, tel qu'observé (prix en texte brut, hypothèses, canal, test…) : jamais transformé
  donnees jsonb not null default '{}',
  sources jsonb not null default '[]', -- [{ titre, url }]
  -- Note exploratoire sur 100 et les six notes (demande, douleur, économie, IA, faisabilité, acquisition) : jamais calculée ici
  score int check (score between 0 and 100),
  notes jsonb,
  destination text check (destination in ('etabli', 'independante', 'a_decider')),
  statut text not null default 'a_verifier' check (statut in ('a_verifier', 'gardee', 'ecartee', 'envoyee')),
  trouvaille_id uuid references public.console_trouvailles(id) on delete set null,
  observe_le date,
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  unique (espace_id, cle),
  unique (id, espace_id)
);

create table public.prospecteur_decisions (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null,
  fiche_id uuid not null,
  avant text not null,
  apres text not null,
  raison text not null check (char_length(raison) between 3 and 1000),
  par uuid not null,
  le timestamptz not null default now(),
  foreign key (fiche_id, espace_id) references public.prospecteur_fiches(id, espace_id) on delete cascade
);
create index prospecteur_decisions_fiche on public.prospecteur_decisions (fiche_id, le desc);

alter table public.prospecteur_fiches enable row level security;
alter table public.prospecteur_decisions enable row level security;
revoke all on public.prospecteur_fiches, public.prospecteur_decisions from anon, authenticated;

-- Tout le Prospecteur d'un espace : les fiches et leurs décisions (les plus récentes d'abord)
create function public.prospecteur_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fiches', coalesce((select jsonb_agg(to_jsonb(f) order by f.score desc nulls last, f.nom) from public.prospecteur_fiches f where f.espace_id = p_espace), '[]'),
    'decisions', coalesce((select jsonb_agg(to_jsonb(d) order by d.le desc) from public.prospecteur_decisions d where d.espace_id = p_espace), '[]'));
end $$;

-- Garder, écarter ou remettre « à vérifier ». La raison est obligatoire; une fiche envoyée ne change plus d'ici.
create function public.prospecteur_decider(p_id uuid, p_statut text, p_raison text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare f public.prospecteur_fiches; r text := btrim(coalesce(p_raison, ''));
begin
  if p_statut not in ('a_verifier', 'gardee', 'ecartee') then raise exception 'statut_invalide'; end if;
  if char_length(r) < 3 then raise exception 'raison_requise'; end if;
  select * into f from public.prospecteur_fiches where id = p_id for update;
  if not found or not private.espace_permis(f.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if f.statut = 'envoyee' then raise exception 'deja_envoyee'; end if;
  if f.statut = p_statut then return to_jsonb(f); end if; -- double clic : rien de plus
  insert into public.prospecteur_decisions (espace_id, fiche_id, avant, apres, raison, par) values (f.espace_id, f.id, f.statut, p_statut, left(r, 1000), auth.uid());
  update public.prospecteur_fiches set statut = p_statut, maj = now() where id = p_id returning * into f;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), 'holdingai', 'prospecteur.decision', left(f.nom, 60), jsonb_build_object('statut', p_statut, 'espace', f.espace_id));
  return to_jsonb(f);
end $$;

-- Changer la destination (L'Établi, entreprise indépendante, à décider) : un simple classement, sans raison
create function public.prospecteur_destination(p_id uuid, p_destination text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare f public.prospecteur_fiches;
begin
  if p_destination is not null and p_destination not in ('etabli', 'independante', 'a_decider') then raise exception 'destination_invalide'; end if;
  select * into f from public.prospecteur_fiches where id = p_id;
  if not found or not private.espace_permis(f.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  update public.prospecteur_fiches set destination = p_destination, maj = now() where id = p_id returning * into f;
  return to_jsonb(f);
end $$;

-- « Vers Nouvelle app » : une idée dans Communication › Idée › Nouvelle app (onglet « Reçu »), une seule fois par fiche.
-- Le texte vient des fiches du kit (données d'étude) : gardé comme du texte simple, avec ses sources.
create function public.prospecteur_vers_nouvelle(p_id uuid, p_raison text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare f public.prospecteur_fiches; t uuid; r text := btrim(coalesce(p_raison, '')); cle text := 'prospecteur:' || p_id::text; texte text;
begin
  if char_length(r) < 3 then raise exception 'raison_requise'; end if;
  select * into f from public.prospecteur_fiches where id = p_id for update;
  if not found or not private.espace_permis(f.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  select id into t from public.console_trouvailles where message_id = cle;
  if t is null then
    texte := concat_ws(E'\n\n', 'Vient de La Vigie › Le Prospecteur (étude exploratoire du ' || coalesce(to_char(f.observe_le, 'YYYY-MM-DD'), '?') || ', à vérifier).',
      f.resume,
      case when f.donnees ? 'probleme' then 'Problème : ' || (f.donnees->>'probleme') end,
      case when f.donnees ? 'prix' then 'Prix observé : ' || (f.donnees->>'prix') end,
      case when f.donnees ? 'prix_test' then 'Prix à tester (hypothèse) : ' || (f.donnees->>'prix_test') end,
      case when f.donnees ? 'friction' then 'Ce qui accroche : ' || (f.donnees->>'friction') end,
      case when f.donnees ? 'idee_ia' then 'Idée IA : ' || (f.donnees->>'idee_ia') end,
      case when f.donnees ? 'cible' then 'Pour qui : ' || (f.donnees->>'cible') end,
      case when f.donnees ? 'hypothese' then 'Hypothèse : ' || (f.donnees->>'hypothese') end,
      case when f.donnees ? 'canal' then 'Canal : ' || (f.donnees->>'canal') end,
      case when f.donnees ? 'acquisition' then 'Acquisition (hypothèse) : ' || (f.donnees->>'acquisition') end,
      case when f.donnees ? 'test' then 'Premier test : ' || (f.donnees->>'test') end,
      case when f.donnees ? 'plan' then 'Plan de validation : ' || (f.donnees->>'plan') end,
      'Pourquoi : ' || r);
    insert into public.console_trouvailles (app, aiguillage, titre, texte, raison, liens, de, message_id, destination, etape)
    values ('nouvelle', 'manuel', left(f.nom, 200), left(texte, 4000), left(r, 1000),
      coalesce((select jsonb_agg(jsonb_build_object('url', s->>'url', 'titre', s->>'titre')) from jsonb_array_elements(f.sources) s where (s->>'url') ~ '^https://'), '[]'),
      'Le Prospecteur', cle, 'amelioration', 'recu')
    on conflict (message_id) do nothing returning id into t;
    if t is null then select id into t from public.console_trouvailles where message_id = cle; end if;
  end if;
  if f.statut <> 'envoyee' then
    insert into public.prospecteur_decisions (espace_id, fiche_id, avant, apres, raison, par) values (f.espace_id, f.id, f.statut, 'envoyee', left(r, 1000), auth.uid());
    update public.prospecteur_fiches set statut = 'envoyee', trouvaille_id = t, maj = now() where id = p_id returning * into f;
    insert into public.console_journal (admin, app, action, cible, detail)
      values (auth.uid(), 'holdingai', 'prospecteur.decision', left(f.nom, 60), jsonb_build_object('statut', 'envoyee', 'espace', f.espace_id, 'trouvaille', t));
  end if;
  return to_jsonb(f);
end $$;

revoke all on function public.prospecteur_lire(text), public.prospecteur_decider(uuid, text, text), public.prospecteur_destination(uuid, text), public.prospecteur_vers_nouvelle(uuid, text) from public, anon;
grant execute on function public.prospecteur_lire(text), public.prospecteur_decider(uuid, text, text), public.prospecteur_destination(uuid, text), public.prospecteur_vers_nouvelle(uuid, text) to authenticated;
