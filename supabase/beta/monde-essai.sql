-- Le monde d'essai du bêta (base « Le Commis bêta » SEULEMENT, jamais dans la vraie base).
-- beta_accueillir(p_prenom) : à la première visite d'un testeur, crée son foyer fictif « Foyer de <prénom> » : deux lieux (Maison, Chalet),
--   des produits avec leurs prix par épicerie, un inventaire, des soirées notées (Catherine peut prévoir), les spéciaux de la semaine
--   (dont un « spécial du siècle »), une liste avec un ajout de Catherine, et des économies sur deux mois (le bilan du mois).
--   Renvoie {nouveau:true} (beta.js recharge la page) ou {nouveau:false} si le testeur a déjà son foyer.
-- beta_recommencer() : efface le foyer du testeur ; à la visite suivante, beta_accueillir le recrée à neuf.

create or replace function public.beta_accueillir(p_prenom text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'private'
as $f$
declare
  prenom text := coalesce(nullif(split_part(btrim(coalesce(p_prenom, '')), ' ', 1), ''), 'Testeur');
  mail text := nullif(auth.jwt() ->> 'email', ''); tel text := nullif(auth.jwt() ->> 'phone', '');
  s text := substr(md5(coalesce(auth.uid()::text, '') || clock_timestamp()::text), 1, 6);
  auj date := (now() at time zone 'America/Toronto')::date;
  jeudi date; fin date; f uuid; maison uuid; chalet uuid; lm uuid; lc uuid; frigo uuid; gm uuid; conge uuid; frigo2 uuid;
  p record; pid uuid; i int;
begin
  if auth.uid() is null then raise exception 'connexion_requise' using errcode = 'P0001'; end if;
  if private.mon_foyer() is not null then return jsonb_build_object('nouveau', false); end if;
  if mail is null and tel is null then raise exception 'contact_requis' using errcode = 'P0001'; end if;
  jeudi := auj - ((extract(isodow from auj)::int + 3) % 7); -- le dernier jeudi (aujourd'hui compris)
  fin := jeudi + 6;

  insert into foyers (nom, proprio, paye_jusqua, circulaires) values ('Foyer de ' || prenom, auth.uid(), '2100-01-01', true) returning id into f;
  insert into membres (foyer_id, nom, email, telephone, invite_par, role)
    values (f, prenom, mail, case when tel is null then null else '+' || regexp_replace(tel, '\D', '', 'g') end, 'creation', 'proprio');
  insert into membres (foyer_id, nom, email, invite_par, role) values (f, 'Julie', 'julie-' || s || '@exemple.ca', 'creation', 'membre');
  insert into config (foyer_id, magasins, derniere_verif, semaine, resume)
    values (f, array['Metro','IGA','Maxi'], jeudi + time '08:40', to_char(jeudi, 'YYYY-MM-DD'),
            '2 articles surveillés en spécial; prix mis à jour pour 9 produits. Pour la liste en cours, Maxi est le moins cher.');

  insert into lieux (foyer_id, nom, ordre, magasins) values (f, 'Maison', 1, array['Metro','IGA','Maxi']) returning id into maison;
  insert into lieux (foyer_id, nom, ordre, magasins) values (f, 'Chalet', 2, array['IGA']) returning id into chalet;
  insert into espaces (foyer_id, lieu_id, nom, ordre) values (f, maison, 'Réfrigérateur', 1) returning id into frigo;
  insert into espaces (foyer_id, lieu_id, nom, ordre) values (f, maison, 'Garde-manger', 2) returning id into gm;
  insert into espaces (foyer_id, lieu_id, nom, ordre) values (f, maison, 'Congélateur', 3) returning id into conge;
  insert into espaces (foyer_id, lieu_id, nom, ordre) values (f, chalet, 'Frigo', 1) returning id into frigo2;
  insert into listes (foyer_id, nom, ordre, lieu_id) values (f, 'Épicerie', 1, maison) returning id into lm;
  insert into listes (foyer_id, nom, ordre, lieu_id) values (f, 'Chalet', 2, chalet) returning id into lc;

  -- nom, marque, format, catégorie, rangement (f=frigo, g=garde-manger, c=congélateur), stock, minimum, prix Metro, IGA, Maxi,
  -- surveillé, prix cible, soirées notées (quantité par soirée, 0 = aucune), spécial (magasin, prix), chalet
  for p in select * from (values
    ('Lait 2 %',          'Natrel',      '2 L',    'Produits laitiers et œufs', 'f', 1, 1, 5.79, 5.99, 5.49, false, null::numeric, 0.5, null::text, null::numeric, true),
    ('Œufs',              'Burnbrae',    '12',     'Produits laitiers et œufs', 'f', 4, 6, 4.99, 5.29, 4.79, false, null, 2, null, null, false),
    ('Beurre',            'Lactantia',   '454 g',  'Produits laitiers et œufs', 'f', 1, 1, 6.99, 7.49, 6.79, true, 5.50, 0, 'IGA', 4.99, false),
    ('Fromage cheddar',   'Black Diamond','400 g', 'Produits laitiers et œufs', 'f', 1, null, 7.99, 8.49, 7.49, false, null, 0, 'Metro', 5.49, false),
    ('Yogourt grec',      'Oikos',       '650 g',  'Produits laitiers et œufs', 'f', 2, null, 6.49, 6.99, 5.99, false, null, 0, null, null, false),
    ('Pain tranché',      'POM',         '675 g',  'Boulangerie',       'g', 1, null, 3.99, 4.29, 3.49, false, null, 0.25, null, null, true),
    ('Café moulu',        'Van Houtte',  '340 g',  'Épicerie sèche',    'g', 1, null, 11.99, 12.49, 10.99, true, 8.99, 0.1, 'Metro', 6.99, false),
    ('Pâtes spaghetti',   'Catelli',     '900 g',  'Épicerie sèche',    'g', 3, 2, 2.99, 3.29, 2.49, false, null, 0, null, null, false),
    ('Sauce tomate',      'Primo',       '680 ml', 'Épicerie sèche',    'g', 2, null, 2.49, 2.79, 1.99, false, null, 0, 'Maxi', 1.49, false),
    ('Riz basmati',       'Dainty',      '2 kg',   'Épicerie sèche',    'g', 1, 1, 8.99, 9.49, 7.99, false, null, 0, null, null, false),
    ('Bananes',           '',            '1 kg',   'Fruits et légumes', 'g', 1, null, 1.74, 1.69, 1.52, false, null, 0.3, null, null, false),
    ('Pommes Cortland',   '',            '3 lb',   'Fruits et légumes', 'f', 2, null, 5.99, 4.99, 4.49, false, null, 0, 'IGA', 3.49, false),
    ('Poitrines de poulet','',           '1 kg',   'Viandes et poissons',           'c', 2, 1, 16.99, 17.49, 15.99, true, 12.00, 0, 'Maxi', 11.49, false),
    ('Papier hygiénique', 'Cashmere',    '12 rouleaux', 'Hygiène et beauté', 'g', 4, 4, 9.99, 10.49, 8.99, false, null, 0, null, null, false)
  ) v(nom, marque, fmt, cat, rang, stock, mini, pm, pi, px, surv, cible, parsoir, spmag, spprix, auchalet) loop
    insert into produits (foyer_id, nom, marque, format, categorie, surveiller, prix_cible, lieux, prix)
    values (f, p.nom, p.marque, p.fmt, p.cat, p.surv, p.cible, case when p.auchalet then array[maison, chalet] else array[maison] end,
      jsonb_build_object(
        'Metro', jsonb_build_object('reg', p.pm, 'maj', auj - 9, 'par', 'facture')
                 || case when p.spmag = 'Metro' then jsonb_build_object('special', p.spprix, 'finSpecial', fin, 'par', 'agent') else '{}'::jsonb end
                 -- Le café a monté chez Metro il y a 12 jours : « a monté » dans la Liste
                 || case when p.nom = 'Café moulu' then jsonb_build_object('regAvant', 10.49, 'regChange', auj - 12) else '{}'::jsonb end,
        'IGA',   jsonb_build_object('reg', p.pi, 'maj', auj - 16, 'par', 'agent')
                 || case when p.spmag = 'IGA' then jsonb_build_object('special', p.spprix, 'finSpecial', fin) else '{}'::jsonb end,
        'Maxi',  jsonb_build_object('reg', p.px, 'maj', auj - 5, 'par', 'facture')
                 || case when p.spmag = 'Maxi' then jsonb_build_object('special', p.spprix, 'finSpecial', fin) else '{}'::jsonb end))
    returning id into pid;
    insert into inventaire (foyer_id, produit_id, lieu_id, espace_id, stock, minimum, peremption)
    values (f, pid, maison, case p.rang when 'f' then frigo when 'c' then conge else gm end, p.stock, p.mini,
            case when p.cat = 'Produits laitiers et œufs' then auj + 6 else null end);
    if p.auchalet then insert into inventaire (foyer_id, produit_id, lieu_id, espace_id, stock) values (f, pid, chalet, frigo2, 2); end if;
    -- Trois semaines de soirées « Qu'avez-vous mangé? » : Catherine peut prévoir ce qui va manquer
    if p.parsoir > 0 then
      for i in 1..18 loop
        if i % 3 <> 0 then insert into mouvements (foyer_id, produit_id, lieu_id, type, quantite, source, jour) values (f, pid, maison, 'conso', p.parsoir, 'bilan', auj - i); end if;
      end loop;
    end if;
    -- Les spéciaux de la semaine (trouvés par Catherine jeudi)
    if p.spmag is not null then
      insert into speciaux (foyer_id, item, magasin, prix, prix_reg, detail, debut, fin, semaine, trouve)
      values (f, p.nom, p.spmag, p.spprix, case p.spmag when 'Metro' then p.pm when 'IGA' then p.pi else p.px end,
              p.marque || ' ' || p.fmt, jeudi, fin, to_char(jeudi, 'YYYY-MM-DD'), jeudi + time '08:40');
    end if;
    -- Des économies sur deux mois : le bilan du mois compare le mois passé au mois d'avant
    if p.nom in ('Beurre', 'Café moulu', 'Poitrines de poulet', 'Pâtes spaghetti', 'Pommes Cortland') then
      insert into economies (foyer_id, produit_id, nom, magasin, date_achat, prix_paye, prix_ref, montant, source)
      values (f, pid, p.nom, 'Maxi', (date_trunc('month', auj) - interval '1 month')::date + 9, round(p.px * 0.75, 2), p.pm, round(p.pm - p.px * 0.75, 2), 'special');
    end if;
    if p.nom in ('Fromage cheddar', 'Sauce tomate') then
      insert into economies (foyer_id, produit_id, nom, magasin, date_achat, prix_paye, prix_ref, montant, source)
      values (f, pid, p.nom, 'Metro', (date_trunc('month', auj) - interval '2 month')::date + 14, round(p.pm * 0.8, 2), p.pm, round(p.pm * 0.2, 2), 'special');
    end if;
    if p.nom in ('Yogourt grec', 'Bananes') then
      insert into economies (foyer_id, produit_id, nom, magasin, date_achat, prix_paye, prix_ref, montant, source)
      values (f, pid, p.nom, 'Maxi', auj - 2, p.px, p.pi, round(p.pi - p.px, 2), 'habituel');
    end if;
  end loop;

  -- Une offre exceptionnelle hors des habitudes (le « spécial du siècle », 45 % de rabais)
  insert into speciaux (foyer_id, item, magasin, prix, prix_reg, detail, debut, fin, semaine, trouve)
  values (f, 'Huile d''olive extra vierge', 'Metro', 7.99, 14.49, 'Bertolli 1 L', jeudi, fin, to_char(jeudi, 'YYYY-MM-DD'), jeudi + time '08:40');

  -- La liste : deux articles de Julie et du testeur, un ajout de Catherine (✨)
  insert into epicerie (foyer_id, liste_id, nom, qte, par) values
    (f, lm, 'Pommes Cortland', '1 sac', 'julie-' || s || '@exemple.ca'),
    (f, lm, 'Sauce tomate', '2', coalesce(mail, tel)),
    (f, lm, 'Œufs', '', 'catherine'),
    (f, lc, 'Bûches d''allumage', '', 'julie-' || s || '@exemple.ca');
  return jsonb_build_object('nouveau', true, 'foyer', f);
end $f$;

create or replace function public.beta_recommencer()
returns jsonb language plpgsql security definer set search_path to 'public', 'private'
as $f$
declare f uuid := private.mon_foyer();
begin
  if auth.uid() is null then raise exception 'connexion_requise' using errcode = 'P0001'; end if;
  if f is null then return jsonb_build_object('ok', true); end if;
  -- La règle « pas de foyer sans membre » bloquerait l'effacement : on la suspend le temps d'effacer ce foyer d'essai
  alter table public.membres disable trigger membres_verif_del;
  delete from public.foyers where id = f;
  alter table public.membres enable trigger membres_verif_del;
  return jsonb_build_object('ok', true);
end $f$;

revoke all on function public.beta_accueillir(text) from public, anon;
revoke all on function public.beta_recommencer() from public, anon;
grant execute on function public.beta_accueillir(text) to authenticated;
grant execute on function public.beta_recommencer() to authenticated;
