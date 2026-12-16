-- Profil du testeur bêta déplacé dans le CRM (Francois, 16 décembre 2026 : « selon moi il faut déplacer ça dans le CRM »).
-- Qui est la personne (profil, aisance avec le numérique, cohorte, campagne) vit sur sa fiche CRM;
-- l'onglet Bêta d'une app ne garde que les résultats et lit ces champs ici, par le code testeur de la fiche
-- (ou, à défaut, par le même cellulaire ou le même courriel que la personne qui a utilisé le code).
-- Les anciennes colonnes de la table testeurs (HoldingAI Compte) restent là, inutilisées.
alter table public.crm_contacts
  add column if not exists code_testeur text,
  add column if not exists profil text check (profil in ('organisateur-gang', 'joueur-invite', 'joueur-ligue', 'pro-club')),
  add column if not exists aisance text check (aisance in ('a-l-aise', 'moyenne', 'peu-a-l-aise')),
  add column if not exists cohorte text check (char_length(cohorte) <= 40),
  add column if not exists campagne text check (campagne ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(campagne) <= 40);
create unique index if not exists crm_contacts_code_testeur on public.crm_contacts (upper(code_testeur)) where code_testeur is not null;
