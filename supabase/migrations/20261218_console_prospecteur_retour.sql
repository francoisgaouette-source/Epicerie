-- Retour arrière de La Vigie › Le Prospecteur (20261218_console_prospecteur.sql et ses données).
-- Efface les fiches et leurs décisions. Les idées déjà envoyées dans Communication › Idée › Nouvelle app restent.
drop function if exists public.prospecteur_vers_nouvelle(uuid, text);
drop function if exists public.prospecteur_destination(uuid, text);
drop function if exists public.prospecteur_decider(uuid, text, text);
drop function if exists public.prospecteur_lire(text);
drop table if exists public.prospecteur_decisions;
drop table if exists public.prospecteur_fiches;
