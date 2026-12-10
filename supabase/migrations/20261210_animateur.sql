-- L'animateur du Fanion (10 décembre 2026, demande de Francois) : ce qu'il a appris. Projet « L'Établi – Console et Commis ».
-- À appliquer AVANT de redéployer « console-idee-avis ». Lu et écrit seulement par cette fonction (clé de service).
create table if not exists public.animateur_standards (
  id bigint generated always as identity primary key,
  texte text not null check (length(texte) between 5 and 400),
  -- proposé (par l'animateur : ne s'applique pas encore), actif (accepté par Francois) ou écarté
  statut text not null default 'propose' check (statut in ('propose', 'actif', 'ecarte')),
  origine text not null default 'animateur' check (origine in ('francois', 'animateur')),
  raison text,
  decide_par uuid,
  cree timestamptz not null default now(),
  maj timestamptz not null default now()
);
create table if not exists public.animateur_reactions (
  id bigint generated always as identity primary key,
  idee_id text,
  titre text not null,
  sorte text not null check (sorte in ('changement', 'modification', 'refus', 'acceptation')),
  note text,   -- les mots de Francois; vide pour un refus = raison inconnue
  avant text,
  apres text,
  par uuid,
  cree timestamptz not null default now()
);
alter table public.animateur_standards enable row level security;
alter table public.animateur_reactions enable row level security;
revoke all on public.animateur_standards, public.animateur_reactions from anon, authenticated;
grant select, insert, update, delete on public.animateur_standards, public.animateur_reactions to service_role;

-- Point de départ : les décisions déjà prises par Francois sont actives; les suggestions de Claude attendent son accord
insert into public.animateur_standards (texte, statut, origine)
select v.texte, v.statut, v.origine from (values
  ('Samuel porte l’animation : elle est bâtie à partir de ses images.', 'actif', 'francois'),
  ('Le décor suit le style illustré du 8 décembre 2026 : gazon, bandes de tonte, drapeau, balle avec ombre.', 'actif', 'francois'),
  ('De 3 à 5 étapes : la situation, le geste ou la règle, puis une phrase à retenir.', 'propose', 'animateur'),
  ('Samuel tutoie : une phrase ou deux par étape, 140 caractères au plus.', 'propose', 'animateur'),
  ('Pas plus de 4 mots à la fois sur le dessin.', 'propose', 'animateur'),
  ('Une règle est vérifiée dans le texte officiel, avec son numéro; un chiffre garde sa source.', 'propose', 'animateur')
) as v(texte, statut, origine) where not exists (select 1 from public.animateur_standards);
-- Les deux refus du 10 décembre 2026, sans raison connue
insert into public.animateur_reactions (titre, sorte)
select v.titre, 'refus' from (values ('Le roulé de 40 pieds'), ('Le grain du vert')) as v(titre) where not exists (select 1 from public.animateur_reactions);
