-- « Voir » une recette reçue par courriel avant de l'accepter (Francois, 18 décembre 2026) : son texte, pour son propre foyer seulement.
create or replace function public.voir_recette_envoyee(p_id uuid)
returns table (nom text, texte text, site text)
language sql stable security definer set search_path = public
as $$
  select r.nom, left(coalesce(r.texte, ''), 20000), r.site from recettes_circuit r
  where r.id = p_id and r.foyer_id = private.mon_foyer();
$$;
revoke all on function public.voir_recette_envoyee(uuid) from public, anon;
grant execute on function public.voir_recette_envoyee(uuid) to authenticated;
