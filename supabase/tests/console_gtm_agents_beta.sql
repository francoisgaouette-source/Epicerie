-- Tests de GTM › Agents et Bêta en direct (15 décembre 2026). Tout est annulé : le bloc finit par une exception qui affiche les résultats.
-- Le seul proprio de console_admins sert aux gestes permis; un compte « gestion » et un compte « lecture » de test doivent être refusés.
do $$
declare
  pr uuid := (select user_id from public.console_admins where role = 'proprio' limit 1);
  g uuid := gen_random_uuid(); l uuid := gen_random_uuid();
  r jsonb; r2 jsonb; ok boolean; n int; res text[] := '{}';
  qui text;
begin
  insert into auth.users (id, email, aud, role) values (g, g || '@test.invalid', 'authenticated', 'authenticated'), (l, l || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (g, 'gestion'), (l, 'lecture');

  -- 1. Le proprio lit les dix agents, tous en pause, sans proposition ni coût inventés
  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  r := public.console_gtm_agents('etabli');
  res := res || (case when jsonb_array_length(r -> 'agents') = 10
    and not exists (select 1 from jsonb_array_elements(r -> 'agents') a where a ->> 'etat' <> 'arrete' or a -> 'proposition' <> 'null' or a -> 'cout_mois_cents' <> 'null')
    then 'ok 1 dix agents en pause, rien d’inventé' else 'ÉCHEC 1 ' || r::text end);

  -- 2. En marche puis en pause; un état inconnu et un agent inconnu sont refusés
  perform public.console_gtm_agent_etat('etabli', 'analyste', 'actif');
  select etat = 'actif' into ok from public.gtm_agents where espace_id = 'etabli' and role = 'analyste';
  perform public.console_gtm_agent_etat('etabli', 'analyste', 'arrete');
  select ok and etat = 'arrete' into ok from public.gtm_agents where espace_id = 'etabli' and role = 'analyste';
  res := res || (case when ok then 'ok 2a en marche puis en pause' else 'ÉCHEC 2a' end);
  begin perform public.console_gtm_agent_etat('etabli', 'analyste', 'suspendu'); res := res || 'ÉCHEC 2b'::text;
  exception when others then res := res || (case when sqlerrm = 'etat_invalide' then 'ok 2b état inconnu refusé' else 'ÉCHEC 2b ' || sqlerrm end); end;
  begin perform public.console_gtm_agent_etat('etabli', 'personne', 'actif'); res := res || 'ÉCHEC 2c'::text;
  exception when others then res := res || (case when sqlerrm = 'agent_inconnu' then 'ok 2c agent inconnu refusé' else 'ÉCHEC 2c ' || sqlerrm end); end;
  select count(*) into n from public.console_journal where action = 'gtm.agent' and admin = pr and cree > now() - interval '1 minute';
  res := res || (case when n >= 2 then 'ok 2d gestes au journal' else 'ÉCHEC 2d' end);

  -- 3. Correction du bêta : une seule proposition par app et par étape, sans audience ni coût, puis décision
  r := public.console_beta_correction('etabli', 'commis', 'arrivee', 'Correction de test.', 6, 10);
  r2 := public.console_beta_correction('etabli', 'commis', 'arrivee', 'Autre texte.', 6, 10);
  res := res || (case when r ->> 'id' = r2 ->> 'id' and r ->> 'statut' = 'a_valider' then 'ok 3a une seule proposition par étape' else 'ÉCHEC 3a' end);
  select audience = '[]' and cout_max_cents = 0 and agent = 'analyste' into ok from public.gtm_propositions where id = (r ->> 'id')::uuid;
  res := res || (case when ok then 'ok 3b audience vide, coût 0 $' else 'ÉCHEC 3b' end);
  r2 := public.gtm_decider((r ->> 'id')::uuid, 1, 'approuver');
  select count(*) into n from public.gtm_executions where proposition_id = (r ->> 'id')::uuid;
  res := res || (case when n = 0 and (select statut from public.gtm_propositions where id = (r ->> 'id')::uuid) = 'approuvee'
    then 'ok 3c approuvée, aucune tâche créée (rien ne part)' else 'ÉCHEC 3c' end);
  r := public.console_gtm_agents('etabli');
  res := res || (case when jsonb_array_length(r -> 'beta') >= 1 and (r -> 'agents' -> 0 -> 'proposition') = 'null'
    then 'ok 3d correction listée à part, pas comme proposition de la semaine' else 'ÉCHEC 3d' end);
  begin perform public.console_beta_correction('etabli', 'commis', 'code', 'x', 1, 1); res := res || 'ÉCHEC 3e'::text;
  exception when others then res := res || (case when sqlerrm = 'correction_invalide' then 'ok 3e étape inconnue refusée' else 'ÉCHEC 3e ' || sqlerrm end); end;

  -- 4. Gestion, lecture et anonyme : refusés partout
  foreach qui in array array[g::text, l::text] loop
    perform set_config('request.jwt.claims', json_build_object('sub', qui, 'role', 'authenticated')::text, true);
    begin perform public.console_gtm_agents('etabli'); res := res || 'ÉCHEC 4a'::text; exception when others then res := res || (case when sqlstate = '42501' then 'ok 4a lecture refusée' else 'ÉCHEC 4a ' || sqlerrm end); end;
    begin perform public.console_gtm_agent_etat('etabli', 'analyste', 'actif'); res := res || 'ÉCHEC 4b'::text; exception when others then res := res || (case when sqlstate = '42501' then 'ok 4b état refusé' else 'ÉCHEC 4b ' || sqlerrm end); end;
    begin perform public.console_beta_correction('etabli', 'fanion', 'm1', 'x', 1, 1); res := res || 'ÉCHEC 4c'::text; exception when others then res := res || (case when sqlstate = '42501' then 'ok 4c correction refusée' else 'ÉCHEC 4c ' || sqlerrm end); end;
  end loop;
  select not has_function_privilege('anon', 'public.console_gtm_agents(text)', 'execute')
    and not has_function_privilege('anon', 'public.console_gtm_agent_etat(text, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.console_beta_correction(text, text, text, text, int, int)', 'execute') into ok;
  res := res || (case when ok then 'ok 4d anonyme sans accès' else 'ÉCHEC 4d' end);

  raise exception 'RÉSULTATS : %', array_to_string(res, ' | ');
end $$;
