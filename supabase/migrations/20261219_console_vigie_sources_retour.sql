-- Retour de 20261219_console_vigie_sources.sql : retire les sources réelles de La Vigie.
-- Les missions et les découvertes déjà créées restent.
drop function if exists public.vigie_passage_preparer(uuid);
drop function if exists public.vigie_source_retirer(uuid);
drop function if exists public.vigie_source_ajouter(uuid, text, text, text);
drop function if exists public.vigie_mission_ecrire(text, uuid, text, text, text, jsonb, numeric, text);
create or replace function public.vigie_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'missions', coalesce((select jsonb_agg(to_jsonb(m) order by m.cree desc) from public.vigie_missions m where m.espace_id = p_espace), '[]'),
    'decouvertes', coalesce((select jsonb_agg(to_jsonb(d) - 'empreinte' order by d.collecte_le desc) from (select * from public.vigie_decouvertes where espace_id = p_espace order by collecte_le desc limit 500) d), '[]'));
end $$;
drop function if exists private.vigie_depense_mois(uuid);
drop table if exists public.vigie_passages;
drop table if exists public.vigie_vus;
drop table if exists public.vigie_sources;
