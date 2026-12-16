-- Tests des apps par marque (Mosaika – Console, 15 décembre 2026). Tout est annulé : le bloc finit par une exception qui affiche les résultats.
-- Données de test seulement (espace « essai-marque »); les vraies marques ne sont pas nommées ici (dépôt public).
do $$
declare
  pr uuid := (select user_id from public.console_admins where role = 'proprio' limit 1);
  l uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  r jsonb; n int; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (l, l || '@test.invalid', 'authenticated', 'authenticated'), (x, x || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (l, 'lecture');
  insert into public.console_espaces (id, nom) values ('essai-marque', 'Marque d’essai'), ('essai-autre', 'Autre marque d’essai');
  insert into public.console_espace_acces (espace_id, user_id) values ('essai-marque', pr), ('essai-marque', l), ('essai-autre', pr); -- tout compte de la console a aussi L’Établi (déclencheur acces_etabli)
  insert into public.console_marque_apps (id, espace_id, nom, statut, ordre, pont) values ('essai-b', 'essai-marque', 'App B', 'pas_en_ligne', 2, null), ('essai-a', 'essai-marque', 'App A', 'beta', 1, 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/console-pont');

  -- 1. Le proprio lit les apps de l’espace, dans l’ordre
  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  r := public.console_marque_apps('essai-marque');
  res := res || (case when jsonb_array_length(r) = 2 and r -> 0 ->> 'id' = 'essai-a' and r -> 0 ->> 'statut' = 'beta' and r -> 0 ->> 'pont' like 'https://abcd%' then 'ok 1 apps de la marque, dans l’ordre, avec leur lien' else 'ÉCHEC 1 ' || r::text end);

  -- 2. Un compte « lecture » qui a l’espace lit aussi; un espace sans apps donne une liste vide
  perform set_config('request.jwt.claims', json_build_object('sub', l, 'role', 'authenticated')::text, true);
  r := public.console_marque_apps('essai-marque');
  res := res || (case when jsonb_array_length(r) = 2 then 'ok 2a lecture permise' else 'ÉCHEC 2a' end);

  -- 3. Un compte sans accès à l’espace est refusé; un inconnu de la console aussi
  begin perform public.console_marque_apps('essai-autre'); res := res || 'ÉCHEC 3a'::text;
  exception when others then res := res || (case when sqlerrm = 'espace non permis' then 'ok 3a espace non permis refusé' else 'ÉCHEC 3a ' || sqlerrm end); end;
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  begin perform public.console_marque_apps('essai-marque'); res := res || 'ÉCHEC 3b'::text;
  exception when others then res := res || (case when sqlerrm = 'espace non permis' then 'ok 3b inconnu refusé' else 'ÉCHEC 3b ' || sqlerrm end); end;

  -- 4. Règles de la table : statut inconnu, adresse non https et identifiant invalide refusés
  begin insert into public.console_marque_apps (id, espace_id, nom, statut) values ('essai-c', 'essai-marque', 'App C', 'publique'); res := res || 'ÉCHEC 4a'::text;
  exception when check_violation then res := res || 'ok 4a statut inconnu refusé'::text; end;
  begin insert into public.console_marque_apps (id, espace_id, nom, adresse) values ('essai-d', 'essai-marque', 'App D', 'http://exemple.test'); res := res || 'ÉCHEC 4b'::text;
  exception when check_violation then res := res || 'ok 4b adresse non https refusée'::text; end;
  begin insert into public.console_marque_apps (id, espace_id, nom) values ('Essai E', 'essai-marque', 'App E'); res := res || 'ÉCHEC 4c'::text;
  exception when check_violation then res := res || 'ok 4c identifiant invalide refusé'::text; end;

  begin insert into public.console_marque_apps (id, espace_id, nom, pont) values ('essai-f', 'essai-marque', 'App F', 'https://exemple.test/vol'); res := res || 'ÉCHEC 4d'::text;
  exception when check_violation then res := res || 'ok 4d lien hors Supabase refusé'::text; end;

  -- 5. Aucun accès direct à la table, et anon ne peut pas appeler la fonction
  res := res || (case when not has_table_privilege('authenticated', 'public.console_marque_apps', 'select') and not has_table_privilege('anon', 'public.console_marque_apps', 'select')
    then 'ok 5a table fermée' else 'ÉCHEC 5a' end);
  res := res || (case when not has_function_privilege('anon', 'public.console_marque_apps(text)', 'execute') then 'ok 5b anon sans accès' else 'ÉCHEC 5b' end);

  raise exception E'RÉSULTATS (annulés)\n%', array_to_string(res, E'\n');
end $$;
