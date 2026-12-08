-- Site web d'une organisation du CRM (demande de Francois, 8 décembre 2026)
alter table public.crm_organisations add column site text check (char_length(site) <= 300);
