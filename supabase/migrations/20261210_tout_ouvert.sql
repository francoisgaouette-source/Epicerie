-- Tout est ouvert gratuitement jusqu'à l'ouverture des paiements (décision de Francois, 10 décembre 2026).
-- essai_fin passe en 2099 pour tous les foyers, présents et futurs ; l'app y lit « gratuit pour l'instant ».
-- Les vraies dates d'essai sont gardées dans private.essais_avant_ouverture.
-- Pour revenir aux essais de 30 jours (choisir la date avec Francois) :
--   drop trigger tout_ouvert on public.foyers;
--   update public.foyers set essai_fin = now() + interval '30 days' where essai_fin >= '2090-01-01';
create table if not exists private.essais_avant_ouverture (foyer_id uuid primary key, essai_fin timestamptz not null, note_le timestamptz not null default now());
alter table private.essais_avant_ouverture enable row level security;
revoke all on private.essais_avant_ouverture from public, anon, authenticated;
insert into private.essais_avant_ouverture (foyer_id, essai_fin) select id, essai_fin from public.foyers on conflict do nothing;

create or replace function private.tout_ouvert() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.essai_fin := '2099-12-31 00:00:00+00'::timestamptz;
  return new;
end $$;
revoke all on function private.tout_ouvert() from public, anon, authenticated;
drop trigger if exists tout_ouvert on public.foyers;
create trigger tout_ouvert before insert or update on public.foyers for each row execute function private.tout_ouvert();
update public.foyers set essai_fin = '2099-12-31 00:00:00+00';
