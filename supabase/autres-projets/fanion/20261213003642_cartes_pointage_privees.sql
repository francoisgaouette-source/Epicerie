-- Projet Le Fanion (iuoaiambosdpsvsymupz). Copie gardée ici parce que le dossier le-fanion est en lecture seule pour la session de la console :
-- à recopier dans le-fanion/supabase/migrations/ par la session Le Fanion.
-- Cartes de pointage déposées par l'équipe dans la console (Le Fanion › Terrains), accord de Francois le 12 décembre 2026.
-- Espace privé : aucune règle d'accès sur storage.objects pour ce dépôt, donc seuls les fonctions serveur (clé secrète,
-- console-pont qui vérifie le compte de console) y lisent et y écrivent. Photos et PDF, 10 Mo au plus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cartes-pointage', 'cartes-pointage', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
