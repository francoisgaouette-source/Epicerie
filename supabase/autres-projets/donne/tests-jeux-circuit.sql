-- Tests des règles de jeux_circuit (bloc annulé). Résultats attendus : anon refusé (erreur de droits); un compte connecté
-- qui n'est pas dans admins lit 0 ligne; personne d'autre que la clé de service n'écrit.
begin;
insert into public.jeux_circuit (nom) values ('Essai règles');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000099","role":"authenticated"}', true);
select 'inconnu_lit (attendu 0)' t, count(*) from public.jeux_circuit;
rollback;
