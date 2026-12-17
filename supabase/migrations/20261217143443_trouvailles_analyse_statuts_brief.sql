-- Trouvailles (Francois, 17 décembre 2026) : statuts Nouvelle / Analysée / Retenue / Réalisée (« utilisee »), analyse automatique et brief.
-- La table reste lisible seulement par la clé de service (aucune politique pour anon ni authenticated).
alter table public.console_trouvailles drop constraint console_trouvailles_statut_check;
alter table public.console_trouvailles add constraint console_trouvailles_statut_check
  check (statut = any (array['nouvelle', 'analysee', 'retenue', 'utilisee', 'ecartee']));
-- analyse_ia : { etat: 'faite' | 'inaccessible' | 'plafond' | 'erreur', le, concepts[], entreprises[], apps[], propositions[], resume, raison }
alter table public.console_trouvailles add column if not exists analyse_ia jsonb;
-- brief : { texte, le, modele, cout_usd } : document interne, montré au propriétaire de la console seulement
alter table public.console_trouvailles add column if not exists brief jsonb;
