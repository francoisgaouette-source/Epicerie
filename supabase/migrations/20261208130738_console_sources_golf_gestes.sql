-- Sources de Samuel : la console lit la liste et l'ajoute, la modifie ou la retire (proprio et gestion), avec une note au journal.
create function public.console_sources_golf()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.console_admins a where a.user_id = auth.uid()) then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.nom, 'site', s.site, 'portee', s.portee, 'maj', s.maj) order by s.cree, s.nom)
    from public.console_sources_golf s), '[]'::jsonb);
end $$;
revoke all on function public.console_sources_golf() from public, anon;
grant execute on function public.console_sources_golf() to authenticated;

create function public.console_source_golf(p_action text, p_id uuid default null, p_nom text default null, p_site text default null, p_portee text default 'partout')
returns void language plpgsql security definer set search_path = '' as $$
declare s public.console_sources_golf; v_site text; v_nom text;
begin
  if not exists (select 1 from public.console_admins a where a.user_id = auth.uid() and a.role in ('proprio', 'gestion')) then
    raise exception 'acces_refuse' using errcode = '42501'; end if;
  if p_portee not in ('quebec', 'monde', 'partout') then raise exception 'portee_invalide'; end if;
  if p_action = 'ajouter' then
    v_nom := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'));
    v_site := regexp_replace(regexp_replace(regexp_replace(lower(btrim(coalesce(p_site, ''))), '^https?://', ''), '^www\.', ''), '/+$', '');
    if char_length(v_nom) not between 2 and 60 then raise exception 'nom_invalide'; end if;
    if v_site !~ '^[a-z0-9.-]+\.[a-z]{2,}(/[^\s<>"]*)?$' or char_length(v_site) > 120 then raise exception 'site_invalide'; end if;
    if (select count(*) from public.console_sources_golf) >= 30 then raise exception 'trop_de_sources'; end if;
    if exists (select 1 from public.console_sources_golf x where x.site = v_site) then raise exception 'site_deja_la'; end if;
    insert into public.console_sources_golf (nom, site, portee) values (v_nom, v_site, p_portee);
    insert into public.console_journal (admin, app, action, cible, detail)
      values (auth.uid(), 'fanion', 'fanion.source', v_site, jsonb_build_object('geste', 'ajoutee', 'nom', v_nom, 'portee', p_portee));
    return;
  end if;
  select * into s from public.console_sources_golf x where x.id = p_id;
  if not found then raise exception 'source_introuvable'; end if;
  if p_action = 'portee' then
    update public.console_sources_golf set portee = p_portee, maj = now() where id = p_id;
    insert into public.console_journal (admin, app, action, cible, detail)
      values (auth.uid(), 'fanion', 'fanion.source', s.site, jsonb_build_object('geste', 'portee', 'avant', s.portee, 'portee', p_portee));
  elsif p_action = 'retirer' then
    delete from public.console_sources_golf where id = p_id;
    insert into public.console_journal (admin, app, action, cible, detail)
      values (auth.uid(), 'fanion', 'fanion.source', s.site, jsonb_build_object('geste', 'retiree', 'nom', s.nom, 'portee', s.portee));
  else raise exception 'action_inconnue'; end if;
end $$;
revoke all on function public.console_source_golf(text, uuid, text, text, text) from public, anon;
grant execute on function public.console_source_golf(text, uuid, text, text, text) to authenticated;
