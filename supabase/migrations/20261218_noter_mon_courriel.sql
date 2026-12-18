-- Le Commis : le courriel du compte inscrit dans le foyer (18 décembre 2026).
-- Une personne entrée par téléphone n'avait pas de courriel dans « membres » : ajouter@lecommis.ai ne la reconnaissait pas.
-- À chaque ouverture de l'app, ce courriel (celui du jeton du compte commun) s'inscrit sur sa propre ligne, si elle n'en a pas
-- et si aucune autre ligne ne l'utilise déjà (une invitation en attente, par exemple). Rien d'autre ne change.
create or replace function public.noter_mon_courriel()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  mail text := lower(nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''));
  tel text := regexp_replace(coalesce(auth.jwt() ->> 'phone', ''), '\D', '', 'g');
  n int;
begin
  if auth.uid() is null or mail is null or tel = '' then return false; end if;
  if exists (select 1 from membres where lower(email) = mail) then return false; end if;
  update membres set email = mail
   where email is null and telephone is not null and regexp_replace(telephone, '\D', '', 'g') = tel;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.noter_mon_courriel() from public, anon;
grant execute on function public.noter_mon_courriel() to authenticated;
