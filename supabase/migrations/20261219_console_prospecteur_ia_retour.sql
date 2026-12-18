-- Retour de 20261219_console_prospecteur_ia.sql : retire l'IA du Prospecteur (les idées déjà ajoutées restent des fiches).
drop function if exists public.prospecteur_ia_preparer(text, uuid);
create or replace function public.prospecteur_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fiches', coalesce((select jsonb_agg(to_jsonb(f) order by f.score desc nulls last, f.nom) from public.prospecteur_fiches f where f.espace_id = p_espace), '[]'),
    'decisions', coalesce((select jsonb_agg(to_jsonb(d) order by d.le desc) from public.prospecteur_decisions d where d.espace_id = p_espace), '[]'));
end $$;
drop function if exists private.prospecteur_depense_mois();
drop table if exists public.prospecteur_verifications;
