-- Console V2, tranche 3 : l'écran Automatisations lit les tâches planifiées de la base du Commis (pg_cron).
-- Lecture seulement, réservée aux comptes de la console. Retour arrière : 20261205_console_v2_automatisations_retour.sql
create function public.console_automatisations()
returns jsonb language plpgsql stable security definer set search_path = public, private, cron as $$
begin
  if private.role_console() is null then raise exception 'acces_refuse' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'nom', j.jobname, 'horaire', j.schedule, 'active', j.active,
      'dernier', r.start_time, 'fin', r.end_time, 'etat', r.status,
      'erreur', case when r.status = 'failed' then left(r.return_message, 300) end,
      'echecs_7j', (select count(*) from cron.job_run_details f where f.jobid = j.jobid and f.status = 'failed' and f.start_time > now() - interval '7 days'),
      'passages_7j', (select count(*) from cron.job_run_details f where f.jobid = j.jobid and f.start_time > now() - interval '7 days')
    ) order by j.jobname)
    from cron.job j
    left join lateral (select * from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) r on true), '[]');
end $$;
revoke all on function public.console_automatisations() from public, anon;
grant execute on function public.console_automatisations() to authenticated;
