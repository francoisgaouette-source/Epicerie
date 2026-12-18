-- Le Commis : les articles reçus par courriel attendent l'accord du foyer (Francois, 18 décembre 2026 :
-- « c'est confusant car ça apparaît à travers les items. Il faudrait approuver avant »).
-- La fonction ajout-courriel écrit ici (clé de service); l'app montre une carte « Reçu par courriel » en haut de Liste :
-- « Ajouter » met les articles cochés dans la liste, « Refuser » efface l'envoi.
create table if not exists public.ajouts_attente (
  id uuid primary key default gen_random_uuid(),
  foyer_id uuid not null references public.foyers(id) on delete cascade,
  liste_id uuid references public.listes(id) on delete set null,
  de text,
  par text,
  sujet text check (char_length(sujet) <= 200),
  articles jsonb not null default '[]'::jsonb,
  recettes text[] not null default '{}',
  cree timestamptz not null default now()
);
create index if not exists ajouts_attente_foyer on public.ajouts_attente (foyer_id, cree);
alter table public.ajouts_attente enable row level security;
drop policy if exists foyer_lecture on public.ajouts_attente;
create policy foyer_lecture on public.ajouts_attente for select to authenticated using (foyer_id = private.mon_foyer());
drop policy if exists foyer_effacer on public.ajouts_attente;
create policy foyer_effacer on public.ajouts_attente for delete to authenticated using (foyer_id = private.mon_foyer() and private.foyer_actif());
revoke all on public.ajouts_attente from anon, authenticated;
grant select, delete on public.ajouts_attente to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.ajouts_attente;
exception when others then null; end $$;
