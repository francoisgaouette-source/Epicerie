-- La Vigie › Trouvaille : « → En cours » (Francois, 17 décembre 2026). La trouvaille devient une tâche d'« En cours »;
-- « Fait » la passe à « Réalisée ».
alter table public.console_trouvailles drop constraint console_trouvailles_destination_check;
alter table public.console_trouvailles add constraint console_trouvailles_destination_check
  check (destination = any (array['animation', 'texte', 'amelioration', 'encours']));
