-- La Vigie › Le Prospecteur, étape 2 (Francois, 18 décembre 2026) : Samuel, l'IA de la console, sur clic seulement.
--   « Vérifier » une app : Samuel cherche sur le web le prix, les avis et les concurrents d'aujourd'hui (environ 0,20 $ CA).
--   « Proposer des idées » sur un thème : 3 idées d'apps nouvelles, ajoutées « à vérifier » (environ 0,05 $ CA).
-- Plafond : 15 $ CA par mois pour tout le Prospecteur (vérifié par la fonction console-prospecteur avant chaque appel).
-- Les résultats sont écrits par la fonction (clé du serveur) après la vérification d'accès faite ici avec la session de la personne.
-- Retour : 20261219_console_prospecteur_ia_retour.sql.

-- Les vérifications de Samuel (on garde toutes les vérifications : la plus récente est affichée)
create table public.prospecteur_verifications (
  id uuid primary key default gen_random_uuid(),
  espace_id text not null,
  fiche_id uuid not null,
  resultat jsonb not null,
  cout_usd numeric(10,4) not null default 0,
  recherches integer not null default 0,
  modele text,
  par uuid,
  le timestamptz not null default now(),
  foreign key (fiche_id, espace_id) references public.prospecteur_fiches(id, espace_id) on delete cascade
);
create index prospecteur_verifications_fiche on public.prospecteur_verifications (fiche_id, le desc);
alter table public.prospecteur_verifications enable row level security;
revoke all on public.prospecteur_verifications from anon, authenticated;

-- Ce que l'IA du Prospecteur a coûté depuis le 1er du mois (heure de Montréal), en $ US
create function private.prospecteur_depense_mois()
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(cout_usd), 0) from public.couts_ia
  where app = 'console' and fonction like 'prospecteur-%'
    and cree >= (date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto')
$$;
revoke all on function private.prospecteur_depense_mois() from public, anon, authenticated;

-- Avant un appel à Samuel : la personne peut-elle écrire dans cet espace? Rend la fiche (si demandée) et la dépense du mois.
create function public.prospecteur_ia_preparer(p_espace text, p_fiche uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare f public.prospecteur_fiches;
begin
  if not private.espace_permis(p_espace, true) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_fiche is not null then
    select * into f from public.prospecteur_fiches where id = p_fiche and espace_id = p_espace;
    if not found then raise exception 'acces_refuse' using errcode = '42501'; end if;
  end if;
  return jsonb_build_object('fiche', case when p_fiche is null then null else to_jsonb(f) end,
    'depense_mois_usd', private.prospecteur_depense_mois(),
    'noms', coalesce((select jsonb_agg(x.nom) from public.prospecteur_fiches x where x.espace_id = p_espace and x.sorte <> 'app'), '[]'));
end $$;

-- La lecture rend aussi les vérifications et la dépense du mois
create or replace function public.prospecteur_lire(p_espace text)
returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not private.espace_permis(p_espace) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return jsonb_build_object(
    'fiches', coalesce((select jsonb_agg(to_jsonb(f) order by f.score desc nulls last, f.nom) from public.prospecteur_fiches f where f.espace_id = p_espace), '[]'),
    'decisions', coalesce((select jsonb_agg(to_jsonb(d) order by d.le desc) from public.prospecteur_decisions d where d.espace_id = p_espace), '[]'),
    'verifications', coalesce((select jsonb_agg(to_jsonb(v) order by v.le desc) from public.prospecteur_verifications v where v.espace_id = p_espace), '[]'),
    'depense_mois_usd', private.prospecteur_depense_mois());
end $$;

revoke all on function public.prospecteur_ia_preparer(text, uuid) from public, anon;
grant execute on function public.prospecteur_ia_preparer(text, uuid) to authenticated;
