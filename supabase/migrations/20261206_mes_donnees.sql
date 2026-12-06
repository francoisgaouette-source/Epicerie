-- Mes données (Loi 25, compétence etabli-reglages, 6 décembre 2026) : tout ce que Le Commis garde de la personne connectée, en un jsonb.
-- Appelée par les Réglages de l'app (reglages.js, bouton « Télécharger mes données ») et par compte.letabli.ai, avec le jeton du compte commun.
-- Seulement les lignes de la personne connectée (ou de son foyer / ses groupes, là où l'app les partage); jamais un jeton, une clé ou un secret.
-- Le Commis est partagé par foyer (private.mon_foyer(), par courriel ou cellulaire du jeton). Des autres membres, seulement le nom et le rôle.
-- Les clés de notification ne sortent pas. Les tables de la console de l'équipe ne sont pas des données de la personne.
create or replace function public.mes_donnees(p_app text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s text := nullif(auth.jwt() ->> 'sub', '');
  f uuid := private.mon_foyer();
begin
  if s is null then raise exception 'non_connecte' using errcode = '42501'; end if;
  return jsonb_build_object(
    'foyer', (select to_jsonb(x) from public.foyers x where x.id = f),
    'moi', coalesce((select jsonb_agg(to_jsonb(x)) from public.membres x where x.foyer_id = f and ((x.email is not null and lower(x.email) = lower(coalesce(auth.jwt() ->> 'email', ''))) or (x.telephone is not null and coalesce(auth.jwt() ->> 'phone', '') <> '' and regexp_replace(x.telephone, '\D', '', 'g') = regexp_replace(auth.jwt() ->> 'phone', '\D', '', 'g')))), '[]'),
    'membres_du_foyer', coalesce((select jsonb_agg(jsonb_build_object('nom', x.nom, 'role', x.role)) from public.membres x where x.foyer_id = f), '[]'),
    'config', coalesce((select jsonb_agg(to_jsonb(x)) from public.config x where x.foyer_id = f), '[]'),
    'economies', coalesce((select jsonb_agg(to_jsonb(x)) from public.economies x where x.foyer_id = f), '[]'),
    'epicerie', coalesce((select jsonb_agg(to_jsonb(x)) from public.epicerie x where x.foyer_id = f), '[]'),
    'espaces', coalesce((select jsonb_agg(to_jsonb(x)) from public.espaces x where x.foyer_id = f), '[]'),
    'inventaire', coalesce((select jsonb_agg(to_jsonb(x)) from public.inventaire x where x.foyer_id = f), '[]'),
    'lieux', coalesce((select jsonb_agg(to_jsonb(x)) from public.lieux x where x.foyer_id = f), '[]'),
    'listes', coalesce((select jsonb_agg(to_jsonb(x)) from public.listes x where x.foyer_id = f), '[]'),
    'mouvements', coalesce((select jsonb_agg(to_jsonb(x)) from public.mouvements x where x.foyer_id = f), '[]'),
    'panier', coalesce((select jsonb_agg(to_jsonb(x)) from public.panier x where x.foyer_id = f), '[]'),
    'produits', coalesce((select jsonb_agg(to_jsonb(x)) from public.produits x where x.foyer_id = f), '[]'),
    'recettes_favoris', coalesce((select jsonb_agg(to_jsonb(x)) from public.recettes_favoris x where x.foyer_id = f), '[]'),
    'speciaux', coalesce((select jsonb_agg(to_jsonb(x)) from public.speciaux x where x.foyer_id = f), '[]'),
    'surveiller', coalesce((select jsonb_agg(to_jsonb(x)) from public.surveiller x where x.foyer_id = f), '[]'),
    'mes_notifications', coalesce((select jsonb_agg(to_jsonb(x) - array['endpoint','p256dh','auth']) from public.abonnements x where x.user_id::text = s), '[]'),
    'mes_idees', coalesce((select jsonb_agg(to_jsonb(x)) from public.idees x where x.user_id::text = s), '[]'),
    'mes_partages', coalesce((select jsonb_agg(to_jsonb(x)) from public.partages x where x.user_id::text = s), '[]'),
    'mes_sondages', coalesce((select jsonb_agg(to_jsonb(x)) from public.sondages x where x.user_id::text = s), '[]'),
    'mes_temoignages', coalesce((select jsonb_agg(to_jsonb(x)) from public.temoignages x where x.user_id::text = s), '[]'));
end $$;
revoke all on function public.mes_donnees(text) from public, anon;
grant execute on function public.mes_donnees(text) to authenticated;
