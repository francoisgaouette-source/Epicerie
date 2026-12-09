-- Le Commis : « On l'a cuisiné ». Chaque fois que le foyer fait une recette du catalogue, une ligne ici,
-- avec la note (1 à 5 étoiles, facultative) et un petit commentaire facultatif (« moins de sel la prochaine fois »).
-- Sert à afficher « ★ 4,5 · faite 3 fois · il y a 2 semaines » et à mieux classer les suggestions.
-- Tout le foyer voit le journal; membre_id dit qui l'a noté (null si ce membre a quitté le foyer).
create table if not exists public.recettes_journal (
  id          uuid primary key default gen_random_uuid(),
  foyer_id    uuid not null default private.mon_foyer() references public.foyers(id) on delete cascade,
  recette_id  text not null check (length(recette_id) between 1 and 120),
  membre_id   uuid references public.membres(id) on delete set null,
  jour        date not null default current_date,
  note        smallint check (note between 1 and 5),
  commentaire text check (length(commentaire) <= 500),
  cree        timestamptz not null default now()
);
create index if not exists recettes_journal_foyer_recette on public.recettes_journal (foyer_id, recette_id);

alter table public.recettes_journal enable row level security;
drop policy if exists foyer_lecture on public.recettes_journal;
create policy foyer_lecture on public.recettes_journal for select to authenticated
  using (foyer_id = (select private.mon_foyer()));
drop policy if exists foyer_ecriture on public.recettes_journal;
create policy foyer_ecriture on public.recettes_journal for all to authenticated
  using (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif()))
  with check (foyer_id = (select private.mon_foyer()) and (select private.foyer_actif())
    and (membre_id is null or exists (select 1 from public.membres m where m.id = membre_id and m.foyer_id = (select private.mon_foyer()))));

-- « Télécharger mes données » (Loi 25) : le journal des recettes en fait partie. Même fonction qu'au 20261206, avec recettes_journal en plus.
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
    'recettes_journal', coalesce((select jsonb_agg(to_jsonb(x)) from public.recettes_journal x where x.foyer_id = f), '[]'),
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
