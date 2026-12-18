-- Tests des vraies sources de La Vigie : missions, sources, préparation d'un passage, dépense du mois, accès par espace et par rôle.
-- Un seul proprio permis dans console_admins : les tests utilisent « gestion ». Tout est annulé : le bloc finit par une exception.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  r jsonb; m uuid; s uuid; n int; k int; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (a, a || '@test.invalid', 'authenticated', 'authenticated'), (b, b || '@test.invalid', 'authenticated', 'authenticated'), (c, c || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (a, 'gestion'), (b, 'gestion'), (c, 'lecture');
  insert into public.console_espaces (id, nom) values ('test-autre', 'Espace de test');
  delete from public.console_espace_acces where user_id = b;
  insert into public.console_espace_acces (espace_id, user_id) values ('test-autre', b);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform 1 from public.vigie_sources limit 1;
    res := res || 'ÉCHEC 1 table lisible'::text;
  exception when insufficient_privilege then res := res || 'ok 1 tables fermees'::text; end;
  r := public.vigie_mission_ecrire('etabli', null, 'fanion', 'Golf avancé', 'Du contenu avancé', '{"obligatoires": ["golf avancé", " ", "verges"], "exclusions": ["initiation"]}', 2.14, null);
  m := (r->>'id')::uuid;
  res := res || (case when r->>'statut' = 'active' and r->>'frequence' = 'manuelle' and jsonb_array_length(r->'criteres'->'obligatoires') = 2 then 'ok 2 mission creee' else 'ÉCHEC 2 ' || r::text end);
  begin perform public.vigie_mission_ecrire('etabli', null, 'fanion', 'Go', '', '{}', 1, null); res := res || 'ÉCHEC 3'::text;
  exception when others then res := res || (case when sqlerrm = 'vigie_titre_requis' then 'ok 3 titre requis' else 'ÉCHEC 3 ' || sqlerrm end); end;
  begin perform public.vigie_mission_ecrire('etabli', null, 'fanion', 'Golf', '', '{}', 60, null); res := res || 'ÉCHEC 4'::text;
  exception when others then res := res || (case when sqlerrm = 'plafond_invalide' then 'ok 4 plafond borne' else 'ÉCHEC 4 ' || sqlerrm end); end;
  r := public.vigie_source_ajouter(m, 'Golf Canada', 'https://www.golfcanada.ca/fr/nouvelles/', 'page');
  s := (r->>'id')::uuid;
  begin perform public.vigie_source_ajouter(m, 'X', 'http://exemple.ca/rss', 'rss'); res := res || 'ÉCHEC 5 http'::text;
  exception when others then res := res || (case when sqlerrm = 'adresse_invalide' then 'ok 5 https seulement' else 'ÉCHEC 5 ' || sqlerrm end); end;
  r := public.vigie_source_ajouter(m, 'Golf Canada bis', 'https://www.golfcanada.ca/fr/nouvelles/', 'page');
  r := public.vigie_passage_preparer(m);
  res := res || (case when jsonb_array_length(r->'sources') = 1 and r->'sources'->0->>'nom' = 'Golf Canada bis' and (r->>'depense_mois_usd')::numeric = 0 then 'ok 6 meme adresse une fois' else 'ÉCHEC 6 ' || r::text end);
  for k in 1..9 loop perform public.vigie_source_ajouter(m, 'Fil ' || k, 'https://exemple' || k || '.ca/rss', 'rss'); end loop;
  begin perform public.vigie_source_ajouter(m, 'Fil 11', 'https://exemple11.ca/rss', 'rss'); res := res || 'ÉCHEC 7'::text;
  exception when others then res := res || (case when sqlerrm = 'vigie_trop_de_sources' then 'ok 7 dix sources au plus' else 'ÉCHEC 7 ' || sqlerrm end); end;
  perform public.vigie_source_retirer(s);
  r := public.vigie_lire('etabli');
  res := res || (case when jsonb_array_length(r->'sources') = 9 and jsonb_array_length(r->'missions'->0->'sources') = 9 then 'ok 8 source retiree' else 'ÉCHEC 8 ' || jsonb_array_length(r->'sources') end);

  execute 'reset role';
  insert into public.vigie_passages (espace_id, mission_id, lus, gardes, cout_usd, le) values ('etabli', m, 20, 2, 0.5, now()), ('etabli', m, 20, 1, 9, now() - interval '40 days');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.vigie_passage_preparer(m);
  res := res || (case when (r->>'depense_mois_usd')::numeric = 0.5 then 'ok 9 depense du mois seulement' else 'ÉCHEC 9 ' || (r->>'depense_mois_usd') end);
  r := public.vigie_lire('etabli');
  res := res || (case when jsonb_array_length(r->'passages') = 2 and (r->'missions'->0->>'depense_mois_usd')::numeric = 0.5 then 'ok 10 lire rend passages et depense' else 'ÉCHEC 10 ' || r::text end);
  r := public.vigie_mission_ecrire('etabli', m, 'fanion', 'Golf avancé', 'Du contenu avancé', '{}', 2.14, 'pause');
  res := res || (case when r->>'statut' = 'pause' and (r->>'version')::int = 2 then 'ok 11 pause' else 'ÉCHEC 11 ' || r::text end);
  begin perform private.vigie_depense_mois(m); res := res || 'ÉCHEC 12'::text;
  exception when insufficient_privilege then res := res || 'ok 12 fonction privee fermee'::text; end;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin perform public.vigie_passage_preparer(m); res := res || 'ÉCHEC 13'::text;
  exception when insufficient_privilege then res := res || 'ok 13 autre espace ne lance pas'::text; end;
  begin perform public.vigie_source_ajouter(m, 'Intrus', 'https://intrus.ca/rss', 'rss'); res := res || 'ÉCHEC 14'::text;
  exception when insufficient_privilege then res := res || 'ok 14 autre espace n ajoute pas'::text; end;
  begin perform public.vigie_mission_ecrire('etabli', m, 'fanion', 'Volée', '', '{}', 1, null); res := res || 'ÉCHEC 15'::text;
  exception when insufficient_privilege then res := res || 'ok 15 autre espace ne modifie pas'::text; end;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  r := public.vigie_lire('etabli');
  begin perform public.vigie_passage_preparer(m); res := res || 'ÉCHEC 16'::text;
  exception when insufficient_privilege then res := res || 'ok 16 lecture ne lance pas'::text; end;
  begin perform public.vigie_mission_ecrire('etabli', null, 'fanion', 'Lecture', '', '{}', 1, null); res := res || 'ÉCHEC 17'::text;
  exception when insufficient_privilege then res := res || 'ok 17 lecture ne cree pas'::text; end;
  execute 'reset role';
  select count(*) into n from public.console_journal where action = 'vigie.mission';
  res := res || (case when n = 2 then 'ok 18 journal' else 'ÉCHEC 18 ' || n end);
  raise exception 'Résultats : %', array_to_string(res, ' | ');
end $$;
