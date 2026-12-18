-- Tests de La Vigie › Le Prospecteur, étape 2 (Samuel) : accès avant un appel payant, dépense du mois, vérifications lues.
-- Tout est annulé : le bloc finit par une exception qui affiche les résultats.
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  spectora uuid := (select id from public.prospecteur_fiches where espace_id = 'etabli' and cle = 'app:17');
  r jsonb; n int; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (a, a || '@test.invalid', 'authenticated', 'authenticated'), (b, b || '@test.invalid', 'authenticated', 'authenticated'), (c, c || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (a, 'gestion'), (b, 'gestion'), (c, 'lecture');
  insert into public.console_espaces (id, nom) values ('test-autre', 'Espace de test');
  delete from public.console_espace_acces where user_id = b;
  insert into public.console_espace_acces (espace_id, user_id) values ('test-autre', b);
  -- Coûts : 2 $ US ce mois-ci pour le Prospecteur, 5 $ pour autre chose, 9 $ le mois passé : seuls les 2 $ comptent
  insert into public.couts_ia (app, fonction, modele, cout_usd, cree) values ('console', 'prospecteur-verifier', 'x', 1.5, now()), ('console', 'prospecteur-idees', 'x', 0.5, now()),
    ('console', 'trouvailles-brief', 'x', 5, now()), ('console', 'prospecteur-verifier', 'x', 9, now() - interval '40 days');
  insert into public.prospecteur_verifications (espace_id, fiche_id, resultat, cout_usd) values ('etabli', spectora, '{"verdict":"confirme"}', 0.12);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform 1 from public.prospecteur_verifications limit 1;
    res := res || 'ÉCHEC 1 table lisible'::text;
  exception when insufficient_privilege then res := res || 'ok 1 table fermee'::text; end;
  r := public.prospecteur_ia_preparer('etabli', spectora);
  res := res || (case when r->'fiche'->>'nom' = 'Spectora' then 'ok 2 preparer rend la fiche' else 'ÉCHEC 2 ' || r::text end);
  res := res || (case when (r->>'depense_mois_usd')::numeric = 2 then 'ok 3 depense du mois' else 'ÉCHEC 3 ' || (r->>'depense_mois_usd') end);
  res := res || (case when jsonb_array_length(r->'noms') = 12 then 'ok 4 noms des idees et concepts' else 'ÉCHEC 4 ' || jsonb_array_length(r->'noms') end);
  r := public.prospecteur_ia_preparer('etabli');
  res := res || (case when r->'fiche' = 'null'::jsonb then 'ok 5 preparer sans fiche' else 'ÉCHEC 5 ' || r::text end);
  r := public.prospecteur_lire('etabli');
  res := res || (case when jsonb_array_length(r->'verifications') = 1 and (r->>'depense_mois_usd')::numeric = 2 then 'ok 6 lire rend verifications et depense' else 'ÉCHEC 6 ' || (r->'verifications')::text end);
  begin
    perform private.prospecteur_depense_mois();
    res := res || 'ÉCHEC 7 fonction privee ouverte'::text;
  exception when insufficient_privilege then res := res || 'ok 7 fonction privee fermee'::text; end;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  begin
    perform public.prospecteur_ia_preparer('etabli', spectora);
    res := res || 'ÉCHEC 8 autre espace prepare'::text;
  exception when insufficient_privilege then res := res || 'ok 8 autre espace refuse'::text; end;
  begin
    perform public.prospecteur_ia_preparer('test-autre', spectora);
    res := res || 'ÉCHEC 9 fiche d un autre espace'::text;
  exception when insufficient_privilege then res := res || 'ok 9 fiche d un autre espace refusee'::text; end;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  r := public.prospecteur_lire('etabli');
  begin
    perform public.prospecteur_ia_preparer('etabli', spectora);
    res := res || 'ÉCHEC 10 lecture paie'::text;
  exception when insufficient_privilege then res := res || 'ok 10 lecture ne demande pas a Samuel'::text; end;
  execute 'reset role';
  raise exception 'Résultats : %', array_to_string(res, ' | ');
end $$;
