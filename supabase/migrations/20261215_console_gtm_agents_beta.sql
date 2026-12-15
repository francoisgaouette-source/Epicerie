-- GTM › Agents et Bêta en direct (Francois, 15 décembre 2026 : « Envoie 1 et 2 », puis « Yes, go ahead »).
--   gtm_agents.indicateur        : l’indicateur que suit chaque agent (texte court).
--   console_gtm_agents(espace)    : les agents, leur proposition de la semaine, leur coût IA du mois, et les corrections du bêta.
--   console_gtm_agent_etat(...)   : En marche / En pause. Rien ne tourne encore : l’état dit seulement si l’agent a le droit d’agir.
--   console_beta_correction(...)  : dépose la correction du bêta (calculée par la console, sans IA) comme proposition de l’Analyste,
--                                   pour que Francois l’approuve, la modifie ou la refuse par gtm_decider. Audience vide : rien ne part.
-- Le texte des sept autres agents est ajouté directement dans la base (données), pas dans ce fichier : le cahier GTM est confidentiel.
-- Propriétaire seulement, comme la page.

alter table public.gtm_agents add column indicateur text check (char_length(indicateur) <= 200);

create function public.console_gtm_agents(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare debut timestamptz := date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto';
begin
  if not private.espace_permis(p_espace) or not private.gtm_proprio() then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'agents', coalesce((select jsonb_agg(jsonb_build_object(
        'role', a.role, 'nom', a.nom, 'cadence', a.cadence, 'mission', a.mission, 'indicateur', a.indicateur, 'etat', a.etat,
        'proposition', (select jsonb_build_object('id', p.id, 'statut', p.statut, 'texte', coalesce(p.contenu ->> 'texte', p.contenu ->> 'action'), 'cree', p.cree)
                        from public.gtm_propositions p where p.espace_id = a.espace_id and p.agent = a.role and p.cree > now() - interval '7 days'
                          and p.cle not like 'beta:%' order by p.cree desc limit 1),
        'cout_mois_cents', (select sum(coalesce(x.cout_reel_cents, 0)) from public.gtm_executions x join public.gtm_propositions p on p.id = x.proposition_id
                            where p.espace_id = a.espace_id and p.agent = a.role and x.cree >= debut))
      order by a.nom) from public.gtm_agents a where a.espace_id = p_espace), '[]'),
    'beta', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'version', p.version, 'cle', p.cle, 'app', p.app, 'statut', p.statut,
        'texte', p.contenu ->> 'texte', 'etape', p.contenu ->> 'etape', 'motif', p.motif, 'maj', p.maj) order by p.maj desc)
      from public.gtm_propositions p where p.espace_id = p_espace and p.cle like 'beta:%'), '[]'));
end $$;

create function public.console_gtm_agent_etat(p_espace text, p_role text, p_etat text)
returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace, true) or not private.gtm_proprio() then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_etat not in ('arrete', 'actif') then raise exception 'etat_invalide'; end if;
  update public.gtm_agents set etat = p_etat, maj = now() where espace_id = p_espace and role = p_role;
  if not found then raise exception 'agent_inconnu'; end if;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), 'console', 'gtm.agent', p_role, jsonb_build_object('espace', p_espace, 'etat', p_etat));
end $$;

create function public.console_beta_correction(p_espace text, p_app text, p_etape text, p_texte text, p_perdus int, p_de int)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare p public.gtm_propositions; c jsonb;
begin
  if not private.espace_permis(p_espace, true) or not private.gtm_proprio() then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_etape not in ('arrivee', 'm1', 'm3', 'reponses') or coalesce(btrim(p_texte), '') = '' or char_length(p_texte) > 500 then raise exception 'correction_invalide'; end if;
  select * into p from public.gtm_propositions where espace_id = p_espace and cle = 'beta:' || p_app || ':' || p_etape;
  if found then return jsonb_build_object('id', p.id, 'version', p.version, 'statut', p.statut); end if;
  c := jsonb_build_object('schema_version', 1, 'agent', 'analyste', 'action', 'correction_beta', 'etape', p_etape, 'texte', p_texte,
    'perdus', greatest(p_perdus, 0), 'de', greatest(p_de, 0));
  insert into public.gtm_propositions (espace_id, app, agent, cle, contenu, audience, cout_max_cents, empreinte)
  values (p_espace, p_app, 'analyste', 'beta:' || p_app || ':' || p_etape, c, '[]', 0, private.gtm_empreinte(c, '[]', 0))
  returning * into p;
  insert into public.console_journal (admin, app, action, cible, detail)
    values (auth.uid(), p_app, 'gtm.beta_correction', p_etape, jsonb_build_object('espace', p_espace, 'proposition', p.id));
  return jsonb_build_object('id', p.id, 'version', p.version, 'statut', p.statut);
end $$;

revoke all on function public.console_gtm_agents(text), public.console_gtm_agent_etat(text, text, text),
  public.console_beta_correction(text, text, text, text, int, int) from public, anon;
grant execute on function public.console_gtm_agents(text), public.console_gtm_agent_etat(text, text, text),
  public.console_beta_correction(text, text, text, text, int, int) to authenticated;
