-- Classement : les joueurs anonymes y figurent aussi (demande du 2026-11-30 :
-- beaucoup de joueurs ne se connectent jamais avec Google).
--
-- Un anonyme apparaît sous « Player » + les 5 premiers caractères de son id,
-- les mêmes que dans son pseudo (« Joueur00ea8a36 » → « Player00ea8 ») : un nom
-- stable, le même dans toutes les langues. Le reste est inchangé
-- depuis 20261110140000 (prénom Google seul, sinon le pseudo ; tri par étoiles
-- ou par niveau).
--
-- Côté client, rien à changer pour la liste ; seule la note « connecte-toi pour
-- apparaître » (`board.signin`, montrée aux anonymes) devient fausse.

create or replace function public.leaderboard(p_limit integer default 50, p_by text default 'stars')
returns table (rank bigint, username text, total_stars integer, highest_level integer, is_me boolean)
language sql
stable
security definer
set search_path = public
as $fn$
  with players as (
    select
      p.id,
      case when coalesce(u.is_anonymous, false)
        then 'Player' || substr(replace(p.id::text, '-', ''), 1, 5)
        else coalesce(
          nullif(btrim(u.raw_user_meta_data ->> 'given_name'), ''),
          nullif(split_part(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), ' ', 1), ''),
          p.username
        )
      end as username,
      p.total_stars,
      greatest(coalesce(m.highest_unlocked_number, 1) - 1, 0) as highest_level
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_mode_progress m on m.user_id = p.id and m.mode_id = 1
    where p.deleted_at is null
  ),
  ranked as (
    select *,
      case when p_by = 'level'
        then rank() over (order by highest_level desc, total_stars desc)
        else rank() over (order by total_stars desc, highest_level desc)
      end as rank
    from players
  )
  select r.rank, r.username, r.total_stars, r.highest_level, r.id = (select auth.uid())
  from ranked r
  where r.rank <= least(greatest(p_limit, 1), 100) or r.id = (select auth.uid())
  order by r.rank, r.username;
$fn$;

revoke all on function public.leaderboard(integer, text) from public;
grant execute on function public.leaderboard(integer, text) to anon, authenticated;
