-- Le Commis : le foyer accepte ou refuse chaque recette envoyée par courriel (Francois, 18 décembre 2026 :
-- « il faut un bouton pour accepter chacune »). Accepter = la garder dans Mon carnet (recettes_foyer), après relecture
-- dans l'app; refuser = elle sort de la carte et de la console (écartée), sauf si l'équipe l'a déjà publiée.
alter table public.recettes_circuit add column if not exists foyer_decision text check (foyer_decision in ('garde', 'refuse'));

drop function if exists public.mes_recettes_envoyees();
create function public.mes_recettes_envoyees()
returns table (id uuid, nom text, etape text, decision text, cree timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.id, r.nom, r.etape, r.foyer_decision, r.cree from recettes_circuit r
  where r.foyer_id = private.mon_foyer() and r.cree > now() - interval '30 days'
    and coalesce(r.foyer_decision, '') <> 'refuse'
    and (r.foyer_decision is null or r.maj > now() - interval '7 days')
  order by r.cree desc limit 20;
$$;
revoke all on function public.mes_recettes_envoyees() from public, anon;
grant execute on function public.mes_recettes_envoyees() to authenticated;

create or replace function public.decider_recette_envoyee(p_id uuid, p_decision text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if p_decision not in ('garde', 'refuse') or private.mon_foyer() is null or not private.foyer_actif() then return false; end if;
  update recettes_circuit set foyer_decision = p_decision, maj = now(),
    etape = case when p_decision = 'refuse' and etape <> 'publie' then 'ecarte' else etape end
   where id = p_id and foyer_id = private.mon_foyer();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.decider_recette_envoyee(uuid, text) from public, anon;
grant execute on function public.decider_recette_envoyee(uuid, text) to authenticated;
