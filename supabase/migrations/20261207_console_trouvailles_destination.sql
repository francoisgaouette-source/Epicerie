-- Trouvailles : « Déplacer » vers Contenu > Animations, Contenu > Textes ou Idées d'amélioration
alter table public.console_trouvailles
  add column if not exists destination text
    check (destination in ('animation', 'texte', 'amelioration'));
comment on column public.console_trouvailles.destination is
  'Où la trouvaille a été déplacée dans la console : animation (Contenu > Animations, Banque d''idées), texte (Contenu > Textes) ou amelioration (Soutien > Idées). Vide = reste dans Vos trouvailles.';
