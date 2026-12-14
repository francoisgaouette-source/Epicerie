-- Retour arrière du lot 1 GTM (équipe IA de commercialisation). Efface aussi événements, propositions, décisions et tâches.
-- Les autres écrans de la console (Vigie, GTM › Brouillons, CRM, Journal) ne sont pas touchés.
drop function if exists public.gtm_reglages_modifier(text, boolean, int);
drop function if exists public.gtm_reprendre(text);
drop function if exists public.gtm_arreter(text, text);
drop function if exists public.gtm_decider(uuid, int, text, text, jsonb, jsonb, date);
drop function if exists public.gtm_aujourdhui(text);
drop function if exists public.gtm_dispatch(uuid);
drop function if exists public.gtm_proposer(text, text, text, text, jsonb, jsonb, int, timestamptz);
drop function if exists public.gtm_evenement_recevoir(text, text, text, text, text, text, timestamptz, boolean);
drop table if exists public.gtm_executions;
drop table if exists public.gtm_decisions;
drop table if exists public.gtm_propositions;
drop table if exists public.gtm_evenements;
drop table if exists public.gtm_agents;
drop table if exists public.gtm_reglages;
drop function if exists private.gtm_empreinte(jsonb, jsonb, int);
drop function if exists private.gtm_proprio();
drop function if exists private.gtm_decision_immuable();
