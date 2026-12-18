-- « Annuler » et « Effacer » du Réglage commun (Francois, 18 décembre 2026 : « Oui, efface-les »).
-- public.effacer_mes_donnees(p_apres) :
--   * seul dans son foyer : le foyer et tout ce qu'il contient disparaissent (les tables suivent par « on delete cascade »).
--     p_apres null ou passé : tout de suite. p_apres futur (forfait payé jusqu'à cette date) : noté dans foyers.effacer_le,
--     effacé par la tâche quotidienne « effacer-foyers ».
--   * d'autres membres restent : seule la personne quitte le foyer (sa ligne de membres); les données du foyer restent aux autres.
--     Si elle en était la propriétaire, le plus ancien membre restant le devient.
-- Retour : 'efface', 'prevu', 'quitte' ou 'aucun'. Les photos du foyer (stockage « photos ») sont retirées par l'app avant l'appel.

alter table public.foyers add column if not exists effacer_le timestamptz;

-- La règle « dernier_membre » (verifier_membres) reste, sauf pendant l'effacement du foyer entier.
CREATE OR REPLACE FUNCTION private.verifier_membres()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    new.email := nullif(lower(trim(coalesce(new.email, ''))), '');
    new.nom := trim(coalesce(new.nom, ''));
    new.telephone := private.tel_e164(new.telephone);
    if new.telephone = 'invalide' then raise exception 'cellulaire_invalide' using errcode = 'P0001'; end if;
    if new.email is not null and new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'courriel_invalide' using errcode = 'P0001'; end if;
    if new.email is null and new.telephone is null then raise exception 'contact_requis' using errcode = 'P0001'; end if;
    if tg_op = 'INSERT' then
      if new.foyer_id is null then raise exception 'foyer_requis' using errcode = 'P0001'; end if;
      if (select count(*) from public.membres where foyer_id = new.foyer_id) >= 4 then raise exception 'limite_membres' using errcode = 'P0001'; end if;
      if new.invite_par is null then new.invite_par := coalesce(auth.jwt() ->> 'email', auth.jwt() ->> 'phone'); end if;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    -- Effacement du foyer entier (public.effacer_mes_donnees) : le dernier membre part avec son foyer
    if current_setting('commis.effacement', true) = 'oui' then return old; end if;
    if (select count(*) from public.membres where foyer_id = old.foyer_id) <= 1 then raise exception 'dernier_membre' using errcode = 'P0001'; end if;
    return old;
  end if;
  return new;
end $function$;

create or replace function private.effacer_foyer(p_foyer uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('commis.effacement', 'oui', true);
  delete from public.temoignages where foyer_id = p_foyer;   -- sinon gardés sans foyer (on delete set null)
  delete from public.foyers where id = p_foyer;             -- tout le reste suit (cascade); couts_ia reste, sans foyer ni nom
  perform set_config('commis.effacement', '', true);
end $$;
revoke all on function private.effacer_foyer(uuid) from public, anon, authenticated;

create or replace function public.effacer_mes_donnees(p_apres timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  f uuid := private.mon_foyer();
  moi uuid;
  autres int;
begin
  if f is null then return 'aucun'; end if;
  select m.id into moi from public.membres m
   where m.foyer_id = f
     and ((m.email is not null and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
       or (m.telephone is not null and coalesce(auth.jwt() ->> 'phone', '') <> ''
           and regexp_replace(m.telephone, '\D', '', 'g') = regexp_replace(auth.jwt() ->> 'phone', '\D', '', 'g')))
   limit 1;
  select count(*) into autres from public.membres where foyer_id = f and id <> moi;

  if autres > 0 then
    delete from public.membres where id = moi;
    update public.foyers set proprio = null where id = f and proprio = auth.uid();
    update public.membres set role = 'proprio'
     where id = (select id from public.membres where foyer_id = f order by cree limit 1)
       and not exists (select 1 from public.membres where foyer_id = f and role = 'proprio');
    return 'quitte';
  end if;

  if p_apres is not null and p_apres > now() then
    update public.foyers set effacer_le = p_apres where id = f;
    return 'prevu';
  end if;

  perform private.effacer_foyer(f);
  return 'efface';
end $$;
revoke all on function public.effacer_mes_donnees(timestamptz) from public, anon;
grant execute on function public.effacer_mes_donnees(timestamptz) to authenticated;

-- Chaque nuit : les foyers dont la date d'effacement est passée (forfait payé jusqu'à la fin)
create or replace function private.effacer_foyers_dus()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from public.foyers where effacer_le is not null and effacer_le <= now() loop
    perform private.effacer_foyer(r.id); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.effacer_foyers_dus() from public, anon, authenticated;

select cron.unschedule('effacer-foyers') where exists (select 1 from cron.job where jobname = 'effacer-foyers');
select cron.schedule('effacer-foyers', '30 7 * * *', $$ select private.effacer_foyers_dus(); $$);
