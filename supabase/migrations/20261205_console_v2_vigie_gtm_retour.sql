-- Retour arrière de la tranche 2 de la Console V2 (Vigie et GTM). Efface aussi les brouillons et découvertes.
drop trigger if exists console_admins_acces_etabli on public.console_admins;
drop function if exists private.acces_etabli();
drop function if exists public.gtm_brouillon_depuis_decouverte(uuid);
drop function if exists public.gtm_lire(text);
drop function if exists public.vigie_decouverte_statut(uuid, text);
drop function if exists public.vigie_lire(text);
drop function if exists public.console_espaces();
drop function if exists private.espace_permis(text, boolean);
drop table if exists public.gtm_brouillons;
drop table if exists public.gtm_produits;
drop table if exists public.vigie_decouvertes;
drop table if exists public.vigie_missions;
drop table if exists public.console_espace_acces;
drop table if exists public.console_espaces;
