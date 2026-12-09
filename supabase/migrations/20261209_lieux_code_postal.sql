-- Le Commis : le code postal de chaque lieu, demandé à la création, sert à proposer les épiceries proches (9 décembre 2026).
-- Base d'essai d'abord, puis la vraie base au moment de « publie ».
alter table public.lieux add column if not exists code_postal text;
comment on column public.lieux.code_postal is 'Code postal du lieu (ex. H2X 1Y4) : sert à proposer les épiceries proches. Demandé à la création du lieu (9 déc. 2026).';
