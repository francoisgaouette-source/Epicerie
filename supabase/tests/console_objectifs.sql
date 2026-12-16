-- Tests des objectifs de Mosaika (15 décembre 2026). Tout est annulé : le bloc finit par une exception qui affiche les résultats.
-- Objectif d’essai seulement; les vrais objectifs ne sont pas écrits ici (dépôt public).
do $$
declare
  pr uuid := (select user_id from public.console_admins where role = 'proprio' limit 1);
  g uuid := gen_random_uuid(); l uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  r jsonb; n int; res text[] := '{}';
begin
  insert into auth.users (id, email, aud, role) values (g, g || '@test.invalid', 'authenticated', 'authenticated'), (l, l || '@test.invalid', 'authenticated', 'authenticated'), (x, x || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (g, 'gestion'), (l, 'lecture');
  insert into public.console_objectifs (cle, libelle, mesure, cible, unite, ordre) values ('essai_a', 'Objectif d’essai', 'etabli_payants', 10, 'nombre', 1);

  -- 1 et 2. Le propriétaire lit et change une cible; le changement est noté au journal
  perform set_config('request.jwt.claims', json_build_object('sub', pr, 'role', 'authenticated')::text, true);
  r := public.console_objectifs();
  res := res || (case when exists (select 1 from jsonb_array_elements(r) e where e ->> 'cle' = 'essai_a') then 'ok 1 proprio lit' else 'ÉCHEC 1' end);
  r := public.console_objectif_cible('essai_a', 12);
  select count(*) into n from public.console_journal where action = 'objectif.cible' and cible = 'essai_a' and admin = pr;
  res := res || (case when (select cible from public.console_objectifs where cle = 'essai_a') = 12 and n = 1 then 'ok 2 proprio change, noté au journal' else 'ÉCHEC 2' end);

  -- 3 et 4. Objectif inconnu et cible négative refusés
  begin perform public.console_objectif_cible('inconnu', 5); res := res || 'ÉCHEC 3'::text;
  exception when others then res := res || (case when sqlerrm = 'objectif_inconnu' then 'ok 3 objectif inconnu refusé' else 'ÉCHEC 3 ' || sqlerrm end); end;
  begin perform public.console_objectif_cible('essai_a', -1); res := res || 'ÉCHEC 4'::text;
  exception when check_violation then res := res || 'ok 4 cible négative refusée'::text; end;

  -- 5 et 6. « gestion », « lecture » et un inconnu ne lisent ni ne changent rien
  foreach x in array array[g, l, x] loop
    perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
    begin perform public.console_objectifs(); res := res || 'ÉCHEC 5 lecture'::text;
    exception when others then res := res || (case when sqlerrm = 'reserve_au_proprio' then 'ok 5 lecture refusée' else 'ÉCHEC 5 ' || sqlerrm end); end;
    begin perform public.console_objectif_cible('essai_a', 99); res := res || 'ÉCHEC 6 écriture'::text;
    exception when others then res := res || (case when sqlerrm = 'reserve_au_proprio' then 'ok 6 écriture refusée' else 'ÉCHEC 6 ' || sqlerrm end); end;
  end loop;

  -- 7. Table fermée; anon sans accès aux fonctions
  res := res || (case when not has_table_privilege('authenticated', 'public.console_objectifs', 'select') and not has_table_privilege('anon', 'public.console_objectifs', 'select')
    and not has_function_privilege('anon', 'public.console_objectifs()', 'execute') and not has_function_privilege('anon', 'public.console_objectif_cible(text, numeric)', 'execute') then 'ok 7 fermé à anon et à la table' else 'ÉCHEC 7' end);

  raise exception 'RÉSULTATS : %', array_to_string(res, ' | ');
end $$;
