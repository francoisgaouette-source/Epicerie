-- Objectifs de Mosaika (vue Mosaika de la console, 15 décembre 2026). Les chiffres sont des données, jamais dans le code (dépôt public).
-- Lecture et changement par le propriétaire seulement (private.gtm_proprio), vérifiés ici, côté serveur.
create table public.console_objectifs (
  cle text primary key check (cle ~ '^[a-z0-9_]{2,40}$'),
  libelle text not null check (char_length(libelle) between 2 and 80),
  mesure text not null check (mesure in ('etabli_payants', 'renfort_payants', 'revenu_mois')),
  cible numeric(14, 2) not null check (cible > 0 and cible < 1e12),
  unite text not null check (unite in ('nombre', 'cad_mois')),
  echeance text check (char_length(echeance) <= 40),
  ordre int not null default 0,
  maj timestamptz not null default now()
);
alter table public.console_objectifs enable row level security;
revoke all on public.console_objectifs from anon, authenticated;
-- aucune politique : lecture par console_objectifs(), changement par console_objectif_cible()

create or replace function public.console_objectifs()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not private.gtm_proprio() then raise exception 'reserve_au_proprio' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('cle', o.cle, 'libelle', o.libelle, 'mesure', o.mesure, 'cible', o.cible, 'unite', o.unite, 'echeance', o.echeance, 'maj', o.maj) order by o.ordre, o.cle)
    from public.console_objectifs o), '[]'::jsonb);
end $$;

create or replace function public.console_objectif_cible(p_cle text, p_cible numeric)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare avant numeric;
begin
  if not private.gtm_proprio() then raise exception 'reserve_au_proprio' using errcode = '42501'; end if;
  select cible into avant from public.console_objectifs where cle = p_cle for update;
  if not found then raise exception 'objectif_inconnu'; end if;
  update public.console_objectifs set cible = p_cible, maj = now() where cle = p_cle;
  insert into public.console_journal (admin, app, action, cible, detail) values (auth.uid(), 'plateforme', 'objectif.cible', p_cle, jsonb_build_object('avant', avant, 'apres', p_cible));
  return public.console_objectifs();
end $$;

revoke execute on function public.console_objectifs() from public, anon;
revoke execute on function public.console_objectif_cible(text, numeric) from public, anon;
grant execute on function public.console_objectifs() to authenticated;
grant execute on function public.console_objectif_cible(text, numeric) to authenticated;
