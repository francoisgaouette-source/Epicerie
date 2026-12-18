-- Base d'essai du bêta (ziexohcbdaisjosfqxwi) : la liste du samedi de Catherine, comme dans la vraie base.
-- Samedi 12 h et 13 h UTC; la fonction liste-catherine n'agit qu'à 8 h à Montréal.
-- La clé « cron » est tirée au hasard ici et reste dans la table push_cles (jamais dans le dépôt).
-- Pas de clés VAPID dans la base d'essai : la liste se prépare, mais aucune notification ne part (règle du bêta).
create extension if not exists pg_cron;
create extension if not exists pg_net;
insert into public.push_cles (nom, valeur) values ('cron', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (nom) do nothing;
select cron.schedule('liste-catherine', '0 12,13 * * 6', $$
  select net.http_post(
    url := 'https://ziexohcbdaisjosfqxwi.supabase.co/functions/v1/liste-catherine',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select valeur from public.push_cles where nom = 'cron')),
    body := '{"action":"preparer"}'::jsonb);
$$);
