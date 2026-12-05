-- Un seul proprio permis dans console_admins : les tests utilisent « gestion ».
-- Tests de la tranche 2 (Vigie et GTM) : isolation entre espaces, rôles, brouillon unique.
-- Tout est annulé : le bloc finit par une exception qui affiche les résultats.
do $$
declare
  a uuid := gen_random_uuid(); -- gestion, espace L'Établi
  b uuid := gen_random_uuid(); -- gestion, seulement l'espace « test-autre »
  c uuid := gen_random_uuid(); -- consultation, espace L'Établi
  v_demo uuid := (select id from public.vigie_decouvertes where empreinte = 'demo-fanion-longs-putts');
  autre uuid; r jsonb; r2 jsonb; n int; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (a, a || '@test.invalid', 'authenticated', 'authenticated'), (b, b || '@test.invalid', 'authenticated', 'authenticated'), (c, c || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (a, 'gestion'), (b, 'gestion'), (c, 'lecture');
  insert into public.console_espaces (id, nom) values ('test-autre', 'Espace de test');
  delete from public.console_espace_acces where user_id = b;
  insert into public.console_espace_acces (espace_id, user_id) values ('test-autre', b);
  insert into public.vigie_decouvertes (espace_id, app, titre, resume, raison, empreinte) values ('test-autre', 'breed', 'Découverte de test', 'r', 'r', 'test-autre-1') returning id into autre;

  -- 1. La clé composée refuse un brouillon d'un espace qui pointe vers la découverte d'un autre
  begin
    insert into public.gtm_brouillons (espace_id, app, decouverte_id, origine, objectif, public_cible, canal, appel_action, mesure, cree_par) values ('test-autre', 'fanion', v_demo, 'vigie', 'x', 'x', 'x', 'x', 'x', a);
    res := res || 'ÉCHEC 1 cle composee'::text;
  exception when foreign_key_violation then res := res || 'ok 1 cle composee'::text; end;

  -- Comme A (gestion, L'Établi)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.console_espaces();
  res := res || (case when r = '[{"id": "etabli", "nom": "L’Établi"}]'::jsonb then 'ok 2 espaces de A' else 'ÉCHEC 2 ' || r::text end);
  r := public.vigie_lire('etabli');
  res := res || (case when jsonb_array_length(r -> 'decouvertes') >= 1 and not (r -> 'decouvertes' -> 0 ? 'empreinte') then 'ok 3 A lit la Vigie' else 'ÉCHEC 3' end);
  begin perform public.vigie_lire('test-autre'); res := res || 'ÉCHEC 4 A lit un autre espace'::text;
  exception when insufficient_privilege then res := res || 'ok 4 A refusé sur un autre espace'::text; end;
  begin perform public.gtm_brouillon_depuis_decouverte(autre); res := res || 'ÉCHEC 5'::text;
  exception when insufficient_privilege then res := res || 'ok 5 A refusé sur la découverte d’un autre espace'::text; end;
  begin perform public.vigie_decouverte_statut(autre, 'archive'); res := res || 'ÉCHEC 6'::text;
  exception when insufficient_privilege then res := res || 'ok 6 A ne peut pas archiver ailleurs'::text; end;
  r := public.gtm_brouillon_depuis_decouverte(v_demo);
  r2 := public.gtm_brouillon_depuis_decouverte(v_demo); -- double clic / relance
  res := res || (case when (r ->> 'cree')::boolean and not (r2 ->> 'cree')::boolean and r -> 'brouillon' ->> 'id' = r2 -> 'brouillon' ->> 'id' then 'ok 7 un seul brouillon (2e appel = même brouillon)' else 'ÉCHEC 7 ' || r::text || r2::text end);
  res := res || (case when r -> 'brouillon' ->> 'espace_id' = 'etabli' and r -> 'brouillon' ->> 'app' = 'fanion' and r -> 'brouillon' ->> 'mode' = 'simulation' and jsonb_array_length(r -> 'brouillon' -> 'preuves') = 1 then 'ok 8 même espace, même app, simulation, preuve liée' else 'ÉCHEC 8' end);
  begin perform 1 from public.gtm_brouillons; res := res || 'ÉCHEC 9 lecture directe permise'::text;
  exception when insufficient_privilege then res := res || 'ok 9 lecture directe des tables refusée'::text; end;

  -- Comme B (autre espace seulement)
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  r := public.console_espaces();
  res := res || (case when r = '[{"id": "test-autre", "nom": "Espace de test"}]'::jsonb then 'ok 10 B ne voit que son espace' else 'ÉCHEC 10 ' || r::text end);
  begin perform public.gtm_lire('etabli'); res := res || 'ÉCHEC 11'::text;
  exception when insufficient_privilege then res := res || 'ok 11 B refusé sur le GTM de L’Établi'::text; end;
  begin perform public.gtm_brouillon_depuis_decouverte(v_demo); res := res || 'ÉCHEC 12'::text;
  exception when insufficient_privilege then res := res || 'ok 12 B ne peut pas créer de brouillon dans L’Établi'::text; end;

  -- Comme C (consultation seulement)
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  r := public.gtm_lire('etabli');
  res := res || (case when jsonb_array_length(r -> 'brouillons') >= 1 then 'ok 13 C lit le GTM' else 'ÉCHEC 13' end);
  begin perform public.vigie_decouverte_statut(v_demo, 'archive'); res := res || 'ÉCHEC 14'::text;
  exception when insufficient_privilege then res := res || 'ok 14 C ne peut pas archiver'::text; end;

  execute 'reset role';
  select count(*) into n from public.gtm_brouillons where decouverte_id = v_demo;
  res := res || (case when n = 1 then 'ok 15 une seule ligne en base' else 'ÉCHEC 15 ' || n end);
  raise exception 'RÉSULTATS (annulés) : %', array_to_string(res, ' | ');
end $$;

-- Tranche 3 : console_automatisations (lecture des tâches planifiées)
do $$
declare a uuid := (select user_id from public.console_admins limit 1); r jsonb; res text[] := '{}';
begin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.console_automatisations();
  res := res || ('ok 1 compte console : ' || jsonb_array_length(r) || ' tâche(s)')::text;
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  begin perform public.console_automatisations(); res := res || 'ÉCHEC 2'::text;
  exception when insufficient_privilege then res := res || 'ok 2 compte hors console refusé'::text; end;
  execute 'reset role'; execute 'set local role anon';
  begin perform public.console_automatisations(); res := res || 'ÉCHEC 3'::text;
  exception when insufficient_privilege then res := res || 'ok 3 anonyme refusé'::text; end;
  raise exception 'RÉSULTATS (annulés) : %', array_to_string(res, ' | ');
end $$;
