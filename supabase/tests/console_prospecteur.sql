-- Tests de La Vigie › Le Prospecteur : import sans doublon, accès par espace et par rôle, raison obligatoire,
-- historique, envoi unique vers Nouvelle app. Un seul proprio permis dans console_admins : les tests utilisent « gestion ».
-- Tout est annulé : le bloc finit par une exception qui affiche les résultats.
do $$
declare
  a uuid := gen_random_uuid(); -- gestion, espace L'Établi
  b uuid := gen_random_uuid(); -- gestion, seulement l'espace « test-autre »
  c uuid := gen_random_uuid(); -- lecture, espace L'Établi
  spectora uuid := (select id from public.prospecteur_fiches where espace_id = 'etabli' and cle = 'app:17');
  relais uuid := (select id from public.prospecteur_fiches where espace_id = 'etabli' and cle = 'idee:i1');
  r jsonb; n int; n2 int; t uuid; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (a, a || '@test.invalid', 'authenticated', 'authenticated'), (b, b || '@test.invalid', 'authenticated', 'authenticated'), (c, c || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (a, 'gestion'), (b, 'gestion'), (c, 'lecture');
  insert into public.console_espaces (id, nom) values ('test-autre', 'Espace de test');
  delete from public.console_espace_acces where user_id = b;
  insert into public.console_espace_acces (espace_id, user_id) values ('test-autre', b);

  -- 1. Les données du kit : 112 fiches uniques, toutes « à vérifier », Spectora 93 (note exploratoire)
  select count(*) into n from public.prospecteur_fiches where espace_id = 'etabli';
  res := res || (case when n = 112 then 'ok 1 112 fiches' else 'ÉCHEC 1 ' || n end);
  select count(*) into n from public.prospecteur_fiches where espace_id = 'etabli' and statut <> 'a_verifier';
  select score into n2 from public.prospecteur_fiches where id = spectora;
  res := res || (case when n = 0 and n2 = 93 then 'ok 2 a verifier, Spectora 93' else 'ÉCHEC 2 ' || n || '/' || coalesce(n2, -1) end);
  -- Une app non notée n'a aucune note
  select count(*) into n from public.prospecteur_fiches where sorte = 'app' and score is not null;
  res := res || (case when n = 20 then 'ok 3 20 apps notees' else 'ÉCHEC 3 ' || n end);

  -- 4. Rejouer l'import ne crée aucun doublon (clé unique espace + cle)
  insert into public.prospecteur_fiches (espace_id, cle, sorte, nom) values ('etabli', 'app:17', 'app', 'Spectora') on conflict (espace_id, cle) do nothing;
  select count(*) into n from public.prospecteur_fiches where espace_id = 'etabli';
  res := res || (case when n = 112 then 'ok 4 import idempotent' else 'ÉCHEC 4 ' || n end);

  -- Comme A (gestion, L'Établi)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 5. Aucune lecture directe de la table
  begin
    perform 1 from public.prospecteur_fiches limit 1;
    res := res || 'ÉCHEC 5 table lisible'::text;
  exception when insufficient_privilege then res := res || 'ok 5 table fermee'::text; end;

  r := public.prospecteur_lire('etabli');
  res := res || (case when jsonb_array_length(r->'fiches') = 112 then 'ok 6 lire' else 'ÉCHEC 6 ' || jsonb_array_length(r->'fiches') end);

  -- 7. Garder sans raison : refusé
  begin
    perform public.prospecteur_decider(spectora, 'gardee', '  ');
    res := res || 'ÉCHEC 7 sans raison'::text;
  exception when others then res := res || (case when sqlerrm = 'raison_requise' then 'ok 7 raison requise' else 'ÉCHEC 7 ' || sqlerrm end); end;

  -- 8. Garder avec une raison, deux fois (double clic) : une seule décision
  r := public.prospecteur_decider(spectora, 'gardee', 'Marché prouvé, à creuser');
  r := public.prospecteur_decider(spectora, 'gardee', 'Marché prouvé, à creuser');
  res := res || (case when r->>'statut' = 'gardee' then 'ok 8 gardee' else 'ÉCHEC 8 ' || r::text end);

  -- 9. Vers Nouvelle app deux fois : une seule idée, liée à la fiche
  r := public.prospecteur_vers_nouvelle(relais, 'À explorer avec des proches aidants');
  r := public.prospecteur_vers_nouvelle(relais, 'À explorer avec des proches aidants');
  t := (r->>'trouvaille_id')::uuid;
  res := res || (case when r->>'statut' = 'envoyee' and t is not null then 'ok 9 envoyee' else 'ÉCHEC 9 ' || r::text end);

  -- 10. Une fiche envoyée ne change plus d'ici
  begin
    perform public.prospecteur_decider(relais, 'ecartee', 'Plus tard');
    res := res || 'ÉCHEC 10 envoyee modifiable'::text;
  exception when others then res := res || (case when sqlerrm = 'deja_envoyee' then 'ok 10 envoyee figee' else 'ÉCHEC 10 ' || sqlerrm end); end;

  -- 11. Historique : 2 décisions (gardée, envoyée)
  r := public.prospecteur_lire('etabli');
  res := res || (case when jsonb_array_length(r->'decisions') = 2 then 'ok 11 historique' else 'ÉCHEC 11 ' || jsonb_array_length(r->'decisions') end);

  -- 12. Destination
  r := public.prospecteur_destination(spectora, 'independante');
  res := res || (case when r->>'destination' = 'independante' then 'ok 12 destination' else 'ÉCHEC 12 ' || r::text end);

  -- Comme B (autre espace) : rien de L'Établi
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin
    perform public.prospecteur_lire('etabli');
    res := res || 'ÉCHEC 13 autre espace lit'::text;
  exception when insufficient_privilege then res := res || 'ok 13 autre espace refuse'::text; end;
  begin
    perform public.prospecteur_decider(spectora, 'ecartee', 'Pas pour nous');
    res := res || 'ÉCHEC 14 autre espace ecrit'::text;
  exception when insufficient_privilege then res := res || 'ok 14 autre espace ne decide pas'::text; end;

  -- Comme C (lecture) : lit, mais ne décide pas
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  r := public.prospecteur_lire('etabli');
  begin
    perform public.prospecteur_decider(spectora, 'ecartee', 'Pas pour nous');
    res := res || 'ÉCHEC 15 lecture ecrit'::text;
  exception when insufficient_privilege then res := res || 'ok 15 lecture ne decide pas'::text; end;
  begin
    perform public.prospecteur_vers_nouvelle(spectora, 'Essai');
    res := res || 'ÉCHEC 16 lecture envoie'::text;
  exception when insufficient_privilege then res := res || 'ok 16 lecture n envoie pas'::text; end;

  execute 'reset role';
  select count(*) into n from public.console_trouvailles where message_id = 'prospecteur:' || relais::text and app = 'nouvelle' and destination = 'amelioration' and etape = 'recu';
  res := res || (case when n = 1 then 'ok 17 une idee dans Nouvelle app' else 'ÉCHEC 17 ' || n end);

  raise exception 'Résultats : %', array_to_string(res, ' | ');
end $$;
