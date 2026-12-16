-- Adresse du lien en lecture d’une app d’une autre marque (Mosaika – Console, 15 décembre 2026).
alter table public.console_marque_apps add column pont text check (pont is null or pont ~ '^https://[a-z0-9]{20}\.supabase\.co/functions/v1/console-pont$');
create or replace function public.console_marque_apps(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'espace non permis' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nom', a.nom, 'description', a.description, 'adresse', a.adresse, 'statut', a.statut, 'pont', a.pont) order by a.ordre, a.nom)
    from public.console_marque_apps a where a.espace_id = p_espace), '[]'::jsonb);
end $$;
revoke execute on function public.console_marque_apps(text) from public, anon;
grant execute on function public.console_marque_apps(text) to authenticated;
