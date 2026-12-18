-- Le Commis : le foyer voit où en sont les recettes qu'il a envoyées par courriel (Francois, 18 décembre 2026 :
-- « le courriel pour recette n'a rien donné » : elles étaient bien arrivées dans la console, mais rien ne le disait dans l'app).
-- Seulement le titre, l'étape et la date; ni le texte ni les notes de l'équipe.
create or replace function public.mes_recettes_envoyees()
returns table (nom text, etape text, cree timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.nom, r.etape, r.cree from recettes_circuit r
  where r.foyer_id = private.mon_foyer() and r.cree > now() - interval '30 days'
    and (r.etape <> 'publie' or r.maj > now() - interval '7 days')
  order by r.cree desc limit 20;
$$;
revoke all on function public.mes_recettes_envoyees() from public, anon;
grant execute on function public.mes_recettes_envoyees() to authenticated;
