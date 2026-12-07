-- Essais du pilote Fanion (journal des envois, problèmes, organisations). Chaque bloc finit par une erreur
-- volontaire (« TOUT VA BIEN », « refus: 7 sur 7 ») : tout est annulé, rien ne reste dans la base.

-- 1. Désordre, doublons, échec → problème, renvoi réussi → problème réglé
do $$
declare l1 uuid; l2 uuid; n int; s text; p text;
begin
  insert into console_envoi_lots (app, sorte, offre, nb, jeton_hash) values ('fanion','invitation','OFFRE1',2, repeat('a',64)) returning id into l1;
  perform console_noter_envoi(l1,'0142','livre','SM1');
  perform console_noter_envoi(l1,'0142','envoye','SM1');
  select statut into s from console_envois where lot=l1 and dest='0142';
  if s <> 'livre' then raise exception 'désordre: %', s; end if;
  perform console_noter_envoi(l1,'0142','livre','SM1');
  select count(*) into n from console_envois where lot=l1; if n <> 1 then raise exception 'doublon %', n; end if;
  perform console_noter_envoi(l1,'0199','envoye','SM2');
  perform console_noter_envoi(l1,'0199','echoue','SM2','Numéro injoignable','30003');
  perform console_noter_envoi(l1,'0199','echoue','SM2','Numéro injoignable','30003');
  perform console_noter_envoi(l1,'0199','livre','SM2');
  select statut into s from console_envois where lot=l1 and dest='0199'; if s <> 'echoue' then raise exception 'final change: %', s; end if;
  select count(*) into n from console_problemes p join console_envois e on e.id=p.envoi where e.lot=l1; if n <> 1 then raise exception 'problemes %', n; end if;
  insert into console_envoi_lots (app, sorte, offre, nb, jeton_hash, cree) values ('fanion','invitation','OFFRE1',1, repeat('b',64), now()+interval '1 minute') returning id into l2;
  perform console_noter_envoi(l2,'0199','envoye','SM3');
  select p.statut into p from console_problemes p join console_envois e on e.id=p.envoi where e.lot=l1; if p <> 'regle' then raise exception 'pas réglé: %', p; end if;
  begin perform console_noter_envoi(gen_random_uuid(),'0000','envoye'); raise exception 'lot inconnu accepté'; exception when others then if sqlerrm <> 'lot inconnu' then raise; end if; end;
  if jsonb_array_length(crm_donnees()->'envois') < 3 or jsonb_array_length(crm_donnees()->'problemes') < 1 then raise exception 'crm_donnees'; end if;
  raise exception 'TOUT VA BIEN';
end $$;

-- 2. Aucun accès direct pour les visiteurs ni pour les comptes connectés
do $$
declare ok int := 0;
begin
  set local role authenticated;
  begin perform 1 from public.console_envois limit 1; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform 1 from public.console_problemes limit 1; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform 1 from public.crm_organisations limit 1; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform 1 from public.console_envoi_lots limit 1; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.console_noter_envoi(gen_random_uuid(),'0000','envoye'); exception when insufficient_privilege then ok := ok + 1; end;
  set local role anon;
  begin perform 1 from public.console_envois limit 1; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.console_noter_envoi(gen_random_uuid(),'0000','envoye'); exception when insufficient_privilege then ok := ok + 1; end;
  raise exception 'refus: % sur 7', ok;
end $$;
