-- Console administrateur : chiffres, activité par jour, liste des joueurs.
--
-- L'API ne peut pas lire `auth.users` (adresses e-mail, comptes anonymes) et
-- compter des milliers de lignes depuis le téléphone serait lent : trois
-- fonctions `security definer` font le travail côté serveur et ne répondent
-- qu'à un administrateur (`is_admin()`), sans quoi elles lèvent une erreur.
--
-- « Actif » = un joueur qui a joué (au moins une ligne dans `level_attempts`)
-- sur la période. `profiles.last_seen_at` n'est jamais mis à jour après la
-- création du profil : il ne dit rien.
--
-- Ce que ces chiffres ne contiennent pas : les publicités. Seule la vidéo de
-- récompense de la boutique laisse une trace (`coin_transactions`, motif
-- 'ad_reward') ; les autres pubs ne sont comptées que par AdMob.

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $fn$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'accounts_total',     (select count(*) from public.profiles where deleted_at is null),
    'accounts_anonymous', (select count(*) from public.profiles p join auth.users u on u.id = p.id
                             where p.deleted_at is null and coalesce(u.is_anonymous, false)),
    'new_24h',            (select count(*) from public.profiles where created_at > now() - interval '1 day'),
    'new_7d',             (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_24h',         (select count(distinct user_id) from public.level_attempts where created_at > now() - interval '1 day'),
    'active_7d',          (select count(distinct user_id) from public.level_attempts where created_at > now() - interval '7 days'),
    'active_30d',         (select count(distinct user_id) from public.level_attempts where created_at > now() - interval '30 days'),
    'completed_24h',      (select count(*) from public.level_attempts where completed and created_at > now() - interval '1 day'),
    'completed_7d',       (select count(*) from public.level_attempts where completed and created_at > now() - interval '7 days'),
    'completed_total',    (select count(*) from public.level_attempts where completed),
    'attempts_7d',        (select count(*) from public.level_attempts where created_at > now() - interval '7 days'),
    'stars_total',        (select coalesce(sum(total_stars), 0) from public.profiles where deleted_at is null),
    'shop_ads_7d',        (select count(*) from public.coin_transactions where reason = 'ad_reward' and created_at > now() - interval '7 days'),
    'reports_new',        (select count(*) from public.feedback_reports where status = 'new'),
    'community_total',    (select count(*) from public.community_levels where status <> 'draft'),
    'community_pending',  (select count(*) from public.community_levels where status = 'submitted'),
    'flagged',            (select count(*) from public.level_attempts where is_flagged)
  ) into v;
  return v;
end;
$fn$;

-- Une ligne par jour (UTC), les `p_days` derniers jours, aujourd'hui compris.
create or replace function public.admin_daily(p_days integer default 14)
returns table (day date, new_accounts bigint, active_players bigint, levels_completed bigint, attempts bigint, shop_ads bigint)
language plpgsql
stable
security definer
set search_path = public, auth
as $fn$
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  p_days := greatest(1, least(coalesce(p_days, 14), 90));

  return query
  with days as (
    select d::date as day
    from generate_series((now() at time zone 'utc')::date - (p_days - 1), (now() at time zone 'utc')::date, interval '1 day') d
  ),
  acc as (
    select (created_at at time zone 'utc')::date as day, count(*) as n
    from public.profiles where created_at > now() - make_interval(days => p_days + 1) group by 1
  ),
  att as (
    select (created_at at time zone 'utc')::date as day,
           count(distinct user_id) as players,
           count(*) filter (where completed) as done,
           count(*) as tries
    from public.level_attempts where created_at > now() - make_interval(days => p_days + 1) group by 1
  ),
  ads as (
    select (created_at at time zone 'utc')::date as day, count(*) as n
    from public.coin_transactions
    where reason = 'ad_reward' and created_at > now() - make_interval(days => p_days + 1) group by 1
  )
  select days.day,
         coalesce(acc.n, 0), coalesce(att.players, 0), coalesce(att.done, 0), coalesce(att.tries, 0), coalesce(ads.n, 0)
  from days
  left join acc on acc.day = days.day
  left join att on att.day = days.day
  left join ads on ads.day = days.day
  order by days.day;
end;
$fn$;

-- Les joueurs, avec leur adresse e-mail (vide pour un compte anonyme), 25 par page.
-- `p_search` cherche dans le pseudonyme et l'adresse.
create or replace function public.admin_players(p_search text default '', p_limit integer default 25, p_offset integer default 0)
returns table (
  id uuid, username text, email text, anonymous boolean,
  total_stars integer, reached_level integer, completed_7d bigint,
  last_play timestamptz, created_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, auth
as $fn$
declare
  q text := '%' || lower(btrim(coalesce(p_search, ''))) || '%';
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;
  p_limit := greatest(1, least(coalesce(p_limit, 25), 1000));
  p_offset := greatest(0, coalesce(p_offset, 0));

  return query
  with plays as (
    select a.user_id,
           max(a.created_at) as last_play,
           count(*) filter (where a.completed and a.created_at > now() - interval '7 days') as done_7d
    from public.level_attempts a group by a.user_id
  ),
  reached as (
    select m.user_id, max(m.highest_unlocked_number) as lvl from public.user_mode_progress m group by m.user_id
  ),
  base as (
    select p.id, p.username, u.email::text as email, coalesce(u.is_anonymous, false) as anonymous,
           p.total_stars, coalesce(r.lvl, 1) as reached_level, coalesce(l.done_7d, 0) as completed_7d,
           l.last_play, p.created_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    left join plays l on l.user_id = p.id
    left join reached r on r.user_id = p.id
    where p.deleted_at is null
      and (q = '%%' or lower(p.username) like q or lower(coalesce(u.email, '')) like q)
  )
  select b.id, b.username, b.email, b.anonymous, b.total_stars, b.reached_level, b.completed_7d,
         b.last_play, b.created_at, count(*) over () as total_count
  from base b
  order by coalesce(b.last_play, b.created_at) desc
  limit p_limit offset p_offset;
end;
$fn$;

-- Ce projet accorde EXECUTE à anon/authenticated par défaut sur toute nouvelle
-- fonction (voir 20260908141408_harden_function_privileges_v2.sql) : révoquer
-- explicitement de anon. Un non-admin connecté peut appeler : la fonction le refuse.
revoke all on function public.admin_overview() from public, anon;
revoke all on function public.admin_daily(integer) from public, anon;
revoke all on function public.admin_players(text, integer, integer) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_daily(integer) to authenticated;
grant execute on function public.admin_players(text, integer, integer) to authenticated;
