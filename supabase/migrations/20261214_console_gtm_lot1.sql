-- Console › GTM, lot 1 : fondations de l’équipe IA de commercialisation (accord de Francois, 14 décembre 2026).
-- Tout est en simulation : aucune table ni fonction ici n’envoie, ne publie ni n’achète quoi que ce soit.
--   gtm_reglages     : le module (coupé par défaut), l’arrêt global et le plafond de dépenses (0 $).
--   gtm_agents       : les agents, leur état et la version de leurs consignes (aucun ne tourne encore).
--   gtm_evenements   : les événements des apps (dédoublonnés par source + identifiant), mode test à part.
--   gtm_propositions : ce qu’un agent propose, versionné; une même clé ne donne qu’une seule carte.
--   gtm_decisions    : chaque geste sur une proposition, jamais modifié ni effacé.
--   gtm_executions   : une tâche par destinataire, clé unique; réservation du coût avant tout départ.
-- Mêmes règles que la Vigie et le GTM : aucune lecture directe des tables, tout passe par des fonctions
-- qui vérifient l’espace et le rôle (écrire : proprio ou gestion; plafond et reprise : proprio).
-- Les fonctions gtm_evenement_recevoir, gtm_proposer et gtm_dispatch sont réservées au serveur (service_role).
-- Seule la marque L’Établi existe : les autres marques s’ajouteront par migration quand elles auront des apps.
-- Appliquée le 14 décembre 2026 (version 20261214225951).
-- Retour arrière : 20261214_console_gtm_lot1_retour.sql

create table public.gtm_reglages (
  espace_id text primary key references public.console_espaces(id),
  module_actif boolean not null default false,
  arret_global boolean not null default false,
  arret_motif text check (char_length(arret_motif) <= 300),
  arret_par uuid,
  arret_le timestamptz,
  plafond_cents int not null default 0 check (plafond_cents >= 0), -- en cents CA, toutes dépenses de la période
  maj timestamptz not null default now()
);

create table public.gtm_agents (
  espace_id text not null references public.console_espaces(id),
  role text not null check (role ~ '^[a-z_]{3,30}$'),
  nom text not null check (char_length(nom) between 2 and 60),
  mission text not null check (char_length(mission) <= 500),
  cadence text not null check (char_length(cadence) <= 60),
  etat text not null default 'arrete' check (etat in ('arrete', 'actif', 'suspendu')),
  version_consignes int not null default 1,
  maj timestamptz not null default now(),
  primary key (espace_id, role)
);

create table public.gtm_evenements (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  marque text not null default 'etabli' check (marque in ('etabli')),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  source text not null check (char_length(source) between 2 and 60),
  source_id text not null check (char_length(source_id) between 1 and 200),
  type text not null check (type in ('task_started', 'first_task_completed', 'repeat_use', 'invite_accepted', 'trial_started',
    'subscription_paid', 'cancel_requested', 'subscription_ended', 'message_replied', 'permission_revoked', 'cost_recorded')),
  entite text not null check (char_length(entite) between 8 and 128), -- identifiant pseudonymisé, jamais un nom ni un courriel
  survenu timestamptz not null,
  mode_test boolean not null default false, -- comptes de démonstration et bêtas « payant » simulés : jamais comptés
  schema_version int not null default 1,
  recu timestamptz not null default now(),
  unique (espace_id, source, source_id)
);
create index gtm_evenements_entite on public.gtm_evenements (espace_id, app, entite, type);

create table public.gtm_propositions (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  marque text not null default 'etabli' check (marque in ('etabli')),
  app text not null check (app ~ '^[a-z]{2,20}$'),
  agent text not null,
  cle text not null check (char_length(cle) between 3 and 200), -- ex. « activation:fanion:2026-12-14 » : une seule carte par clé
  version int not null default 1,
  statut text not null default 'a_valider' check (statut in ('brouillon', 'a_valider', 'approuvee', 'planifiee', 'en_cours', 'executee',
    'mesuree', 'bloquee', 'refusee', 'reportee', 'expiree', 'annulee', 'erreur')),
  contenu jsonb not null check (jsonb_typeof(contenu) = 'object'),
  audience jsonb not null default '[]' check (jsonb_typeof(audience) = 'array'), -- entités pseudonymisées
  canal text not null default 'dans_app' check (canal in ('dans_app')), -- seul canal du lot 1, sans envoi externe
  cout_max_cents int check (cout_max_cents >= 0), -- par tâche; vide = coût inconnu, donc tâche payante bloquée
  empreinte text not null,
  echeance timestamptz,
  retour_le date,
  motif text check (char_length(motif) <= 500),
  mode text not null default 'simulation' check (mode = 'simulation'),
  cree timestamptz not null default now(),
  maj timestamptz not null default now(),
  unique (espace_id, cle),
  foreign key (espace_id, agent) references public.gtm_agents(espace_id, role)
);

create table public.gtm_decisions (
  id bigint generated always as identity primary key,
  proposition_id uuid not null references public.gtm_propositions(id),
  version int not null,
  empreinte text not null,
  acteur uuid not null,
  action text not null check (action in ('approuver', 'modifier', 'refuser', 'reporter', 'annuler')),
  motif text check (char_length(motif) <= 500),
  cree timestamptz not null default now()
);

create table public.gtm_executions (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null references public.console_espaces(id),
  proposition_id uuid not null references public.gtm_propositions(id),
  version int not null,
  empreinte text not null,
  action text not null,
  app text not null,
  entite text not null,
  occurrence int not null default 1,
  cle text not null unique, -- proposition + version + action + destinataire + occurrence
  statut text not null default 'en_attente' check (statut in ('en_attente', 'simulee', 'envoyee', 'inconnue', 'reussie', 'bloquee', 'annulee', 'erreur')),
  motif text check (char_length(motif) <= 300),
  tentative int not null default 0,
  ref_fournisseur text,
  cout_reserve_cents int check (cout_reserve_cents >= 0),
  cout_reel_cents int check (cout_reel_cents >= 0),
  cree timestamptz not null default now(),
  maj timestamptz not null default now()
);
create index gtm_executions_prop on public.gtm_executions (proposition_id);

alter table public.gtm_reglages enable row level security;
alter table public.gtm_agents enable row level security;
alter table public.gtm_evenements enable row level security;
alter table public.gtm_propositions enable row level security;
alter table public.gtm_decisions enable row level security;
alter table public.gtm_executions enable row level security;
-- Aucune politique : seules les fonctions ci-dessous (security definer) lisent et écrivent.
revoke all on public.gtm_reglages, public.gtm_agents, public.gtm_evenements, public.gtm_propositions, public.gtm_decisions, public.gtm_executions from anon, authenticated;

-- Les décisions ne se modifient ni ne s’effacent
create function private.gtm_decision_immuable() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'decision_immuable'; end $$;
revoke all on function private.gtm_decision_immuable() from public, anon, authenticated;
create trigger gtm_decisions_immuables before update or delete on public.gtm_decisions for each row execute function private.gtm_decision_immuable();

create function private.gtm_proprio() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.console_admins where user_id = auth.uid() and role = 'proprio')
$$;
revoke all on function private.gtm_proprio() from public, anon, authenticated;

create function private.gtm_empreinte(p_contenu jsonb, p_audience jsonb, p_cout int) returns text language sql immutable set search_path = '' as $$
  select md5(p_contenu::text || '|' || p_audience::text || '|' || coalesce(p_cout::text, 'inconnu'))
$$;
revoke all on function private.gtm_empreinte(jsonb, jsonb, int) from public, anon, authenticated;

-- ---------- Serveur seulement ----------

-- Recevoir un événement d’une app. Le même événement reçu deux fois n’est gardé qu’une fois.
create function public.gtm_evenement_recevoir(p_espace text, p_app text, p_source text, p_source_id text, p_type text,
  p_entite text, p_survenu timestamptz, p_mode_test boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.gtm_evenements (espace_id, app, source, source_id, type, entite, survenu, mode_test)
  values (p_espace, p_app, p_source, p_source_id, p_type, p_entite, p_survenu, coalesce(p_mode_test, false))
  on conflict (espace_id, source, source_id) do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- Déposer la proposition d’un agent. Une clé déjà vue retourne la même carte; un contenu identique
-- à une proposition refusée n’est pas soumis de nouveau.
create function public.gtm_proposer(p_espace text, p_app text, p_agent text, p_cle text, p_contenu jsonb,
  p_audience jsonb default '[]', p_cout_max_cents int default 0, p_echeance timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare p public.gtm_propositions; e text := private.gtm_empreinte(p_contenu, coalesce(p_audience, '[]'), p_cout_max_cents);
begin
  if jsonb_typeof(p_contenu) <> 'object' or (p_contenu ->> 'schema_version') is distinct from '1' or coalesce(p_contenu ->> 'action', '') = '' then
    raise exception 'sortie_invalide';
  end if;
  select * into p from public.gtm_propositions where espace_id = p_espace and cle = p_cle;
  if found then return jsonb_build_object('cree', false, 'raison', 'meme_cle', 'id', p.id); end if;
  if exists (select 1 from public.gtm_propositions where espace_id = p_espace and app = p_app and agent = p_agent and empreinte = e and statut = 'refusee') then
    return jsonb_build_object('cree', false, 'raison', 'deja_refusee');
  end if;
  insert into public.gtm_propositions (espace_id, app, agent, cle, contenu, audience, cout_max_cents, empreinte, echeance)
  values (p_espace, p_app, p_agent, p_cle, p_contenu, coalesce(p_audience, '[]'), p_cout_max_cents, e, p_echeance)
  on conflict (espace_id, cle) do nothing returning * into p;
  if p.id is null then
    select * into p from public.gtm_propositions where espace_id = p_espace and cle = p_cle;
    return jsonb_build_object('cree', false, 'raison', 'meme_cle', 'id', p.id);
  end if;
  return jsonb_build_object('cree', true, 'id', p.id);
end $$;

-- Faire partir une tâche approuvée. En simulation, rien ne sort : la tâche passe à « simulee » avec son coût réservé.
-- Tout est revérifié au dernier moment : module, arrêt global, version approuvée, permission, état du client, plafond.
create function public.gtm_dispatch(p_execution uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.gtm_executions; r public.gtm_reglages; p public.gtm_propositions; depense bigint;
begin
  select * into x from public.gtm_executions where id = p_execution for update;
  if not found then raise exception 'introuvable'; end if;
  if x.statut = 'inconnue' then return jsonb_build_object('statut', x.statut, 'motif', 'verifier_chez_le_fournisseur'); end if;
  if x.statut <> 'en_attente' then return jsonb_build_object('statut', x.statut, 'motif', 'deja_traitee'); end if;
  select * into r from public.gtm_reglages where espace_id = x.espace_id for update; -- une réservation à la fois par espace
  if not found or not r.module_actif then return jsonb_build_object('statut', x.statut, 'motif', 'module_coupe'); end if;
  if r.arret_global then
    update public.gtm_executions set statut = 'annulee', motif = 'arret_global', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'annulee', 'motif', 'arret_global');
  end if;
  select * into p from public.gtm_propositions where id = x.proposition_id;
  if p.statut <> 'approuvee' or p.version <> x.version or p.empreinte <> x.empreinte then
    update public.gtm_executions set statut = 'annulee', motif = 'version_perimee', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'annulee', 'motif', 'version_perimee');
  end if;
  if exists (select 1 from public.gtm_evenements where espace_id = x.espace_id and app = x.app and entite = x.entite and type = 'permission_revoked') then
    update public.gtm_executions set statut = 'bloquee', motif = 'permission_retiree', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'bloquee', 'motif', 'permission_retiree');
  end if;
  if x.action = 'propose_in_app_help' and exists (select 1 from public.gtm_evenements where espace_id = x.espace_id and app = x.app
      and entite = x.entite and type = 'first_task_completed' and not mode_test) then
    update public.gtm_executions set statut = 'annulee', motif = 'deja_fait', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'annulee', 'motif', 'deja_fait');
  end if;
  if x.cout_reserve_cents is null then
    update public.gtm_executions set statut = 'bloquee', motif = 'cout_inconnu', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'bloquee', 'motif', 'cout_inconnu');
  end if;
  select coalesce(sum(coalesce(cout_reel_cents, cout_reserve_cents)), 0) into depense from public.gtm_executions
    where espace_id = x.espace_id and statut in ('simulee', 'envoyee', 'inconnue', 'reussie');
  if depense + x.cout_reserve_cents > r.plafond_cents then
    update public.gtm_executions set statut = 'bloquee', motif = 'plafond', maj = now() where id = x.id;
    return jsonb_build_object('statut', 'bloquee', 'motif', 'plafond');
  end if;
  update public.gtm_executions set statut = 'simulee', tentative = tentative + 1, maj = now() where id = x.id;
  return jsonb_build_object('statut', 'simulee', 'reserve_cents', x.cout_reserve_cents);
end $$;

revoke all on function public.gtm_evenement_recevoir(text, text, text, text, text, text, timestamptz, boolean),
  public.gtm_proposer(text, text, text, text, jsonb, jsonb, int, timestamptz), public.gtm_dispatch(uuid) from public, anon, authenticated;
grant execute on function public.gtm_evenement_recevoir(text, text, text, text, text, text, timestamptz, boolean),
  public.gtm_proposer(text, text, text, text, jsonb, jsonb, int, timestamptz), public.gtm_dispatch(uuid) to service_role;

-- ---------- Console (comptes de l’espace) ----------

-- « À faire » : réglages, agents, propositions qui attendent, et l’activation mesurée par app (sans les comptes test).
-- Une app sans événement n’apparaît pas dans « activation » : la console affiche alors « Données indisponibles ».
create function public.gtm_aujourdhui(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'reglages', (select to_jsonb(r) - 'arret_par' from public.gtm_reglages r where r.espace_id = p_espace),
    'agents', coalesce((select jsonb_agg(to_jsonb(a) order by a.role) from public.gtm_agents a where a.espace_id = p_espace), '[]'),
    'propositions', coalesce((select jsonb_agg(to_jsonb(p) - 'empreinte' order by p.echeance nulls last, p.cree)
      from public.gtm_propositions p where p.espace_id = p_espace
        and (p.statut = 'a_valider' or (p.statut = 'reportee' and p.retour_le <= (now() at time zone 'America/Toronto')::date))), '[]'),
    'activation', coalesce((select jsonb_agg(jsonb_build_object('app', s.app, 'demarres', s.demarres, 'premiere_tache', s.faits,
        'taux', case when s.demarres = 0 then null else round(100.0 * s.faits / s.demarres) end, 'derniere_synchro', s.synchro))
      from (select e.app, count(distinct e.entite) filter (where e.type = 'task_started') demarres,
              count(distinct e.entite) filter (where e.type = 'first_task_completed' and exists (select 1 from public.gtm_evenements d
                where d.espace_id = e.espace_id and d.app = e.app and d.entite = e.entite and d.type = 'task_started' and not d.mode_test)) faits,
              max(e.recu) synchro
            from public.gtm_evenements e where e.espace_id = p_espace and not e.mode_test and e.survenu > now() - interval '30 days'
            group by e.app) s), '[]'));
end $$;

-- Approuver, modifier, refuser, reporter ou annuler une proposition, sur une version précise.
-- Une version périmée est refusée; une double approbation ne crée qu’une seule tâche par destinataire.
create function public.gtm_decider(p_id uuid, p_version int, p_action text, p_motif text default null,
  p_contenu jsonb default null, p_audience jsonb default null, p_retour date default null)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare p public.gtm_propositions; n int := 0;
begin
  select * into p from public.gtm_propositions where id = p_id for update;
  if not found or not private.espace_permis(p.espace_id, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_action not in ('approuver', 'modifier', 'refuser', 'reporter', 'annuler') then raise exception 'action_invalide'; end if;
  if p.version <> p_version then raise exception 'version_perimee'; end if;
  if p_action = 'approuver' and p.statut = 'approuvee' then
    return jsonb_build_object('deja', true, 'statut', p.statut); -- deuxième approbateur ou double clic
  end if;
  if p.statut not in ('a_valider', 'reportee') then raise exception 'deja_decidee'; end if;

  if p_action = 'approuver' then
    update public.gtm_propositions set statut = 'approuvee', maj = now() where id = p.id;
    insert into public.gtm_executions (espace_id, proposition_id, version, empreinte, action, app, entite, cle, cout_reserve_cents)
    select p.espace_id, p.id, p.version, p.empreinte, p.contenu ->> 'action', p.app, d.entite,
      p.id || ':' || p.version || ':' || (p.contenu ->> 'action') || ':' || d.entite || ':1', p.cout_max_cents
    from jsonb_array_elements_text(p.audience) d(entite)
    on conflict (cle) do nothing;
    get diagnostics n = row_count;
  elsif p_action = 'modifier' then
    if p_contenu is null and p_audience is null then raise exception 'rien_a_modifier'; end if;
    update public.gtm_propositions set version = version + 1, contenu = coalesce(p_contenu, contenu), audience = coalesce(p_audience, audience),
      empreinte = private.gtm_empreinte(coalesce(p_contenu, contenu), coalesce(p_audience, audience), cout_max_cents), statut = 'a_valider', maj = now()
    where id = p.id;
  elsif p_action = 'refuser' then
    if coalesce(btrim(p_motif), '') = '' then raise exception 'motif_requis'; end if;
    update public.gtm_propositions set statut = 'refusee', motif = p_motif, maj = now() where id = p.id;
  elsif p_action = 'reporter' then
    if p_retour is null or p_retour <= (now() at time zone 'America/Toronto')::date then raise exception 'date_de_retour_requise'; end if;
    update public.gtm_propositions set statut = 'reportee', retour_le = p_retour, maj = now() where id = p.id;
  else
    update public.gtm_propositions set statut = 'annulee', motif = p_motif, maj = now() where id = p.id;
  end if;
  if p_action <> 'approuver' then
    update public.gtm_executions set statut = 'annulee', motif = 'proposition_' || p_action, maj = now() where proposition_id = p.id and statut = 'en_attente';
  end if;
  insert into public.gtm_decisions (proposition_id, version, empreinte, acteur, action, motif) values (p.id, p.version, p.empreinte, auth.uid(), p_action, p_motif);
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), p.app, 'gtm.decision', left(p.cle, 60), jsonb_build_object('espace', p.espace_id, 'proposition', p.id, 'version', p.version, 'geste', p_action, 'taches', n));
  return jsonb_build_object('deja', false, 'taches', n);
end $$;

-- Arrêt global : bloque les nouveaux départs et annule les tâches en attente. La lecture et le journal restent ouverts.
create function public.gtm_arreter(p_espace text, p_motif text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare n int;
begin
  if not private.espace_permis(p_espace, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if coalesce(btrim(p_motif), '') = '' then raise exception 'motif_requis'; end if;
  update public.gtm_reglages set arret_global = true, arret_motif = p_motif, arret_par = auth.uid(), arret_le = now(), maj = now() where espace_id = p_espace;
  update public.gtm_executions set statut = 'annulee', motif = 'arret_global', maj = now() where espace_id = p_espace and statut = 'en_attente';
  get diagnostics n = row_count;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), 'console', 'gtm.arret', 'Arrêt global', jsonb_build_object('espace', p_espace, 'motif', p_motif, 'taches_annulees', n));
  return jsonb_build_object('taches_annulees', n,
    'deja_parties', (select count(*) from public.gtm_executions where espace_id = p_espace and statut in ('envoyee', 'inconnue')));
end $$;

-- Reprise : proprio seulement. Rien ne repart tout seul : chaque tâche annulée devra être reproposée.
create function public.gtm_reprendre(p_espace text)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace, true) or not private.gtm_proprio() then raise exception 'acces_refuse' using errcode = '42501'; end if;
  update public.gtm_reglages set arret_global = false, arret_motif = null, maj = now() where espace_id = p_espace;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), 'console', 'gtm.reprise', 'Reprise', jsonb_build_object('espace', p_espace));
end $$;

-- Réglages : allumer ou couper le module, changer le plafond. Proprio seulement (décision de direction).
create function public.gtm_reglages_modifier(p_espace text, p_module_actif boolean, p_plafond_cents int)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace, true) or not private.gtm_proprio() then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_plafond_cents is null or p_plafond_cents < 0 then raise exception 'plafond_invalide'; end if;
  update public.gtm_reglages set module_actif = coalesce(p_module_actif, module_actif), plafond_cents = p_plafond_cents, maj = now() where espace_id = p_espace;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), 'console', 'gtm.reglages', 'Réglages GTM', jsonb_build_object('espace', p_espace, 'module_actif', p_module_actif, 'plafond_cents', p_plafond_cents));
end $$;

revoke all on function public.gtm_aujourdhui(text), public.gtm_decider(uuid, int, text, text, jsonb, jsonb, date), public.gtm_arreter(text, text),
  public.gtm_reprendre(text), public.gtm_reglages_modifier(text, boolean, int) from public, anon;
grant execute on function public.gtm_aujourdhui(text), public.gtm_decider(uuid, int, text, text, jsonb, jsonb, date), public.gtm_arreter(text, text),
  public.gtm_reprendre(text), public.gtm_reglages_modifier(text, boolean, int) to authenticated;

-- L’espace L’Établi : module coupé, plafond à 0 $, et les trois agents du lot 1, arrêtés.
insert into public.gtm_reglages (espace_id) values ('etabli');
insert into public.gtm_agents (espace_id, role, nom, mission, cadence) values
  ('etabli', 'analyste', 'Analyste', 'Rapproche paiements, départs et coûts; signale les écarts de données avant toute recommandation.', 'quotidien'),
  ('etabli', 'activation', 'Activation', 'Repère un démarrage incomplet et prépare l’aide de l’étape bloquée; annule si la tâche est faite.', 'sur événement'),
  ('etabli', 'directeur_marketing', 'Directeur marketing', 'Lit les objectifs et les écarts; soumet au plus trois priorités chiffrées.', 'lundi');
