-- Trouvailles : ce que Francois envoie à trouvailles@letabli.ai (une animation vue sur Instagram, un lien, une capture, une note)
-- arrive ici, rangé sous une app. Écrit par la fonction « courriel-recu », lu et modifié par la fonction « console ».
-- Aucune règle d'accès : seules les fonctions serveur (clé service_role) y touchent, comme console_courriels.
create table public.console_trouvailles (
  id uuid primary key default gen_random_uuid(),
  cree timestamptz not null default now(),
  -- Clé courte de l'app (fanion, commis, coupdemain…) ou « aclasser »
  app text not null default 'aclasser' check (app ~ '^[a-z]{2,20}$'),
  -- Comment l'app a été choisie : objet du courriel, Claude, personne (À classer) ou à la main dans la console
  aiguillage text not null default 'aucun' check (aiguillage in ('objet', 'claude', 'aucun', 'manuel')),
  raison text,
  titre text not null default '',
  texte text not null default '',
  liens jsonb not null default '[]'::jsonb,   -- [{ url }]
  pieces jsonb not null default '[]'::jsonb,  -- [{ nom, type, taille, chemin }] ; chemin dans le stockage privé « trouvailles »
  statut text not null default 'nouvelle' check (statut in ('nouvelle', 'utilisee', 'ecartee')),
  de text not null,
  message_id text unique,
  maj timestamptz not null default now()
);
create index console_trouvailles_cree on public.console_trouvailles (cree desc);
alter table public.console_trouvailles enable row level security;
revoke all on public.console_trouvailles from anon, authenticated;

-- Stockage privé des images jointes (lues dans la console par des liens signés d'une heure)
insert into storage.buckets (id, name, public, file_size_limit)
values ('trouvailles', 'trouvailles', false, 15728640)
on conflict (id) do nothing;
