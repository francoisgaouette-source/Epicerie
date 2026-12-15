-- Tests du lot 1 GTM : les 9 scénarios d’acceptation du cahier, plus les droits.
-- Données de test seulement (app « essai »), tout est annulé : le bloc finit par une exception qui affiche les résultats.
-- Un seul proprio permis dans console_admins : les réglages sont posés ici comme serveur, et les tests utilisent « gestion ».
do $$
declare
  a uuid := gen_random_uuid(); -- gestion, L’Établi
  a2 uuid := gen_random_uuid(); -- gestion, L’Établi (deuxième approbateur)
  b uuid := gen_random_uuid(); -- gestion, autre espace seulement
  c uuid := gen_random_uuid(); -- lecture, L’Établi
  r jsonb; r2 jsonb; p1 uuid; p2 uuid; p3 uuid; p4 uuid; x1 uuid; x2 uuid; n int; i int; ok boolean; res text[] := '{}';
  ent text[] := '{}';
  aide jsonb := '{"schema_version": 1, "agent": "activation", "action": "propose_in_app_help", "observation": "test", "metric": "first_task_rate"}';
begin
  insert into auth.users (id, email, aud, role) values (a, a || '@test.invalid', 'authenticated', 'authenticated'), (a2, a2 || '@test.invalid', 'authenticated', 'authenticated'),
    (b, b || '@test.invalid', 'authenticated', 'authenticated'), (c, c || '@test.invalid', 'authenticated', 'authenticated');
  insert into public.console_admins (user_id, role) values (a, 'gestion'), (a2, 'gestion'), (b, 'gestion'), (c, 'lecture');
  insert into public.console_espaces (id, nom) values ('test-autre', 'Espace de test');
  delete from public.console_espace_acces where user_id = b;
  insert into public.console_espace_acces (espace_id, user_id) values ('test-autre', b);

  -- 0. Valeurs de départ : module coupé, plafond à 0 $, pas d’arrêt
  select (not module_actif and plafond_cents = 0 and not arret_global) into ok from public.gtm_reglages where espace_id = 'etabli';
  res := res || (case when ok then 'ok 0 module coupé, plafond 0 $' else 'ÉCHEC 0' end);

  -- 1. Même événement reçu deux fois : une seule activation, une seule proposition, une seule carte
  ok := public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'evt-1', 'task_started', 'entite-0001', now());
  res := res || (case when ok and not public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'evt-1', 'task_started', 'entite-0001', now())
    then 'ok 1a événement gardé une fois' else 'ÉCHEC 1a' end);
  r := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:evt-1', aide, '["entite-0001"]', 0);
  r2 := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:evt-1', aide, '["entite-0001"]', 0);
  p1 := (r ->> 'id')::uuid;
  res := res || (case when (r ->> 'cree')::boolean and not (r2 ->> 'cree')::boolean and r2 ->> 'id' = r ->> 'id' then 'ok 1b une seule proposition' else 'ÉCHEC 1b ' || r::text || r2::text end);
  begin perform public.gtm_proposer('etabli', 'essai', 'activation', 'mauvaise', '{"agent": "x"}'); res := res || 'ÉCHEC 1c sortie invalide acceptée'::text;
  exception when others then res := res || 'ok 1c sortie invalide refusée'::text; end;

  -- 2. 8 premières tâches sur 20 : 40 %
  for i in 2..20 loop perform public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'deb-' || i, 'task_started', 'entite-' || lpad(i::text, 4, '0'), now()); end loop;
  for i in 1..8 loop perform public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'fin-' || i, 'first_task_completed', 'entite-' || lpad(i::text, 4, '0'), now()); end loop;
  for i in 9..20 loop ent := ent || ('entite-' || lpad(i::text, 4, '0')); end loop;
  -- comptes test : jamais comptés
  perform public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'demo-1', 'task_started', 'entite-demo1', now(), true);

  -- Les réglages, posés comme le ferait le proprio : module allumé, plafond 60 $
  update public.gtm_reglages set module_actif = true, plafond_cents = 6000 where espace_id = 'etabli';
  r := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:cohorte', aide, to_jsonb(ent), 0);
  p2 := (r ->> 'id')::uuid;
  r := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:budget', aide || '{"observation": "budget"}', '["entite-b001", "entite-b002"]', 4000);
  p3 := (r ->> 'id')::uuid;
  r := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:version', aide || '{"observation": "v1"}', '["entite-v001"]', 0);
  p4 := (r ->> 'id')::uuid;

  -- Comme A (gestion)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  r := public.gtm_aujourdhui('etabli');
  select count(*) into n from jsonb_array_elements(r -> 'propositions') q where q ->> 'cle' = 'activation:essai:evt-1';
  res := res || (case when n = 1 then 'ok 1d une seule carte dans À faire' else 'ÉCHEC 1d ' || n end);
  select q into r2 from jsonb_array_elements(r -> 'activation') q where q ->> 'app' = 'essai';
  res := res || (case when (r2 ->> 'demarres')::int = 20 and (r2 ->> 'premiere_tache')::int = 8 and (r2 ->> 'taux')::int = 40 then 'ok 2a 8 sur 20 = 40 %, comptes test exclus' else 'ÉCHEC 2a ' || coalesce(r2::text, 'vide') end);

  -- 8. Connecteur absent : aucune ligne pour une app sans événement (la console affiche « Données indisponibles »)
  res := res || (case when not exists (select 1 from jsonb_array_elements(r -> 'activation') q where q ->> 'app' = 'commis') then 'ok 8 aucun chiffre inventé pour une app sans données' else 'ÉCHEC 8' end);

  -- 3. Deux approbateurs : une seule tâche par destinataire
  r := public.gtm_decider(p2, 1, 'approuver');
  perform set_config('request.jwt.claims', json_build_object('sub', a2, 'role', 'authenticated')::text, true);
  r2 := public.gtm_decider(p2, 1, 'approuver');
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  res := res || (case when (r ->> 'taches')::int = 12 and (r2 ->> 'deja')::boolean then 'ok 3a double approbation = 12 tâches, pas 24' else 'ÉCHEC 3a ' || r::text || r2::text end);
  -- Changement du texte : la version périmée est refusée
  perform public.gtm_decider(p4, 1, 'modifier', null, aide || '{"observation": "v2"}');
  begin perform public.gtm_decider(p4, 1, 'approuver'); res := res || 'ÉCHEC 3b version périmée approuvée'::text;
  exception when others then res := res || (case when sqlerrm = 'version_perimee' then 'ok 3b version périmée refusée' else 'ÉCHEC 3b ' || sqlerrm end); end;
  -- Un refus garde son motif et empêche la même proposition
  begin perform public.gtm_decider(p1, 1, 'refuser'); res := res || 'ÉCHEC 3c refus sans motif'::text;
  exception when others then res := res || 'ok 3c refus sans motif refusé'::text; end;
  perform public.gtm_decider(p1, 1, 'refuser', 'Pas pertinent');
  begin perform 1 from public.gtm_propositions; res := res || 'ÉCHEC 3d lecture directe'::text;
  exception when insufficient_privilege then res := res || 'ok 3d lecture directe des tables refusée'::text; end;
  begin perform public.gtm_dispatch(p1); res := res || 'ÉCHEC 3e la console peut faire partir une tâche'::text;
  exception when insufficient_privilege then res := res || 'ok 3e départ réservé au serveur'::text; end;
  begin perform public.gtm_reglages_modifier('etabli', true, 100000); res := res || 'ÉCHEC 3f gestion change le plafond'::text;
  exception when insufficient_privilege then res := res || 'ok 3f plafond réservé au proprio'::text; end;
  perform public.gtm_decider(p3, 1, 'approuver');

  -- Retour comme serveur pour les départs
  execute 'reset role';
  r := public.gtm_proposer('etabli', 'essai', 'activation', 'activation:essai:evt-1-bis', aide, '["entite-0001"]', 0);
  res := res || (case when r ->> 'raison' = 'deja_refusee' then 'ok 3g proposition refusée pas resoumise' else 'ÉCHEC 3g ' || r::text end);

  -- 2b. Les 12 autres sont contrôlés avant l’aide : celle qui a fini entre-temps n’en reçoit pas
  perform public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'fin-9', 'first_task_completed', 'entite-0009', now());
  select id into x1 from public.gtm_executions where proposition_id = p2 and entite = 'entite-0009';
  select id into x2 from public.gtm_executions where proposition_id = p2 and entite = 'entite-0010';
  r := public.gtm_dispatch(x1);
  res := res || (case when r ->> 'motif' = 'deja_fait' then 'ok 2b aide annulée : tâche déjà faite' else 'ÉCHEC 2b ' || r::text end);
  r := public.gtm_dispatch(x2);
  res := res || (case when r ->> 'statut' = 'simulee' then 'ok 2c aide en simulation (rien ne sort)' else 'ÉCHEC 2c ' || r::text end);

  -- 4. Désabonnement (permission retirée) après approbation : aucun envoi, motif visible
  perform public.gtm_evenement_recevoir('etabli', 'essai', 'test', 'perm-11', 'permission_revoked', 'entite-0011', now());
  select id into x1 from public.gtm_executions where proposition_id = p2 and entite = 'entite-0011';
  r := public.gtm_dispatch(x1);
  select motif into r2 from (select to_jsonb(motif) motif from public.gtm_executions where id = x1) s;
  res := res || (case when r ->> 'statut' = 'bloquee' and r2 #>> '{}' = 'permission_retiree' then 'ok 4 aucun envoi après retrait, motif gardé' else 'ÉCHEC 4 ' || r::text end);

  -- 5. 60 $ disponibles et deux tâches de 40 $ : une seule réservation
  select id into x1 from public.gtm_executions where proposition_id = p3 and entite = 'entite-b001';
  select id into x2 from public.gtm_executions where proposition_id = p3 and entite = 'entite-b002';
  r := public.gtm_dispatch(x1); r2 := public.gtm_dispatch(x2);
  res := res || (case when r ->> 'statut' = 'simulee' and r2 ->> 'motif' = 'plafond' then 'ok 5 une réservation de 40 $, la seconde bloquée' else 'ÉCHEC 5 ' || r::text || r2::text end);

  -- 6. Panne après soumission : statut inconnu, aucune répétition aveugle
  update public.gtm_executions set statut = 'inconnue' where id = x1;
  r := public.gtm_dispatch(x1);
  select tentative into n from public.gtm_executions where id = x1;
  res := res || (case when r ->> 'motif' = 'verifier_chez_le_fournisseur' and n = 1 then 'ok 6 vérification chez le fournisseur, pas de 2e départ' else 'ÉCHEC 6 ' || r::text end);
  r := public.gtm_dispatch(x2);
  res := res || (case when r ->> 'motif' = 'deja_traitee' then 'ok 6b une tâche bloquée ne repart pas toute seule' else 'ÉCHEC 6b ' || r::text end);

  -- 7. Deux espaces isolés; un bêta « payant » simulé (mode test) ne compte pas
  perform public.gtm_evenement_recevoir('etabli', 'essaib', 'test', 'beta-1', 'subscription_paid', 'entite-beta1', now(), true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.gtm_aujourdhui('etabli'); res := res || 'ÉCHEC 7a autre espace lit L’Établi'::text;
  exception when insufficient_privilege then res := res || 'ok 7a autre espace isolé'::text; end;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  r := public.gtm_aujourdhui('etabli');
  res := res || (case when not exists (select 1 from jsonb_array_elements(r -> 'activation') q where q ->> 'app' = 'essaib') then 'ok 7b mode test jamais compté' else 'ÉCHEC 7b' end);

  -- Lecture seule : C lit, ne décide pas
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  perform public.gtm_aujourdhui('etabli');
  begin perform public.gtm_decider(p4, 2, 'approuver'); res := res || 'ÉCHEC 7c lecture décide'::text;
  exception when insufficient_privilege then res := res || 'ok 7c compte lecture ne décide pas'::text; end;

  -- 9. Arrêt global puis reprise
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  r := public.gtm_arreter('etabli', 'Test d’arrêt');
  res := res || (case when (r ->> 'taches_annulees')::int = 9 then 'ok 9a arrêt : 9 tâches en attente annulées' else 'ÉCHEC 9a ' || r::text end);
  r := public.gtm_aujourdhui('etabli');
  res := res || (case when (r -> 'reglages' ->> 'arret_global')::boolean then 'ok 9b lecture toujours ouverte pendant l’arrêt' else 'ÉCHEC 9b' end);
  begin perform public.gtm_reprendre('etabli'); res := res || 'ÉCHEC 9c gestion relance'::text;
  exception when insufficient_privilege then res := res || 'ok 9c reprise réservée au proprio'::text; end;
  execute 'reset role';
  select id into x1 from public.gtm_executions where proposition_id = p2 and entite = 'entite-0012';
  r := public.gtm_dispatch(x1);
  res := res || (case when r ->> 'statut' = 'annulee' then 'ok 9d aucun nouveau départ après l’arrêt' else 'ÉCHEC 9d ' || r::text end);
  select count(*) into n from public.console_journal where action in ('gtm.decision', 'gtm.arret') and cree > now() - interval '1 minute';
  res := res || (case when n >= 5 then 'ok 9e décisions et arrêt au journal' else 'ÉCHEC 9e ' || n end);
  begin update public.gtm_decisions set motif = 'x'; res := res || 'ÉCHEC 9f décision modifiée'::text;
  exception when others then res := res || 'ok 9f décisions immuables'::text; end;

  raise exception E'RÉSULTATS (annulés)\n%', array_to_string(res, E'\n');
end $$;
