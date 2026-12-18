-- Console › ChatGPT (Francois, 18 décembre 2026) : ChatGPT lit la console par une connexion MCP, niveau 1, lecture seulement.
-- La connexion se fait par OAuth : Francois approuve dans la console; on ne garde que l'empreinte des codes et des jetons.
-- Lues et écrites seulement par les fonctions « console-mcp » et « console » (clé secrète); aucun accès anon / authenticated.
create table public.console_mcp_clients (
  client_id text primary key check (char_length(client_id) between 20 and 80),
  nom text not null default 'ChatGPT' check (char_length(nom) between 1 and 120),
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 5),
  cree timestamptz not null default now()
);
create table public.console_mcp_codes (
  empreinte text primary key,
  client_id text not null references public.console_mcp_clients (client_id) on delete cascade,
  admin uuid not null,
  redirect_uri text not null,
  defi text not null,
  ressource text,
  cree timestamptz not null default now(),
  utilise timestamptz
);
create table public.console_mcp_jetons (
  id uuid primary key default gen_random_uuid(),
  admin uuid not null,
  client_id text not null references public.console_mcp_clients (client_id) on delete cascade,
  empreinte_acces text not null unique,
  empreinte_renouv text not null unique,
  fin_acces timestamptz not null,
  fin_renouv timestamptz not null,
  cree timestamptz not null default now(),
  dernier_appel timestamptz,
  retire timestamptz
);
create table public.console_mcp_appels (
  id bigint generated always as identity primary key,
  jeton uuid references public.console_mcp_jetons (id) on delete set null,
  admin uuid not null,
  outil text not null check (char_length(outil) between 1 and 80),
  cree timestamptz not null default now()
);
create index console_mcp_appels_admin_cree on public.console_mcp_appels (admin, cree desc);
create index console_mcp_jetons_admin on public.console_mcp_jetons (admin);
create index console_mcp_jetons_client on public.console_mcp_jetons (client_id);
create index console_mcp_codes_client on public.console_mcp_codes (client_id);
create index console_mcp_appels_jeton on public.console_mcp_appels (jeton);
alter table public.console_mcp_clients enable row level security;
alter table public.console_mcp_codes enable row level security;
alter table public.console_mcp_jetons enable row level security;
alter table public.console_mcp_appels enable row level security;
revoke all on public.console_mcp_clients, public.console_mcp_codes, public.console_mcp_jetons, public.console_mcp_appels from anon, authenticated;
