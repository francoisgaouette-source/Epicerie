-- La carte « Recette reçue par courriel » ne montre que les recettes à décider : acceptée ou refusée, elle disparaît
-- (Francois, 18 décembre 2026 : « faire disparaître après l'action »).
create or replace function public.mes_recettes_envoyees()
returns table (id uuid, nom text, etape text, decision text, cree timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.id, r.nom, r.etape, r.foyer_decision, r.cree from recettes_circuit r
  where r.foyer_id = private.mon_foyer() and r.cree > now() - interval '30 days' and r.foyer_decision is null
  order by r.cree desc limit 20;
$$;
