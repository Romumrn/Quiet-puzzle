-- Signalements des joueurs (bug, idée, remarque), lisibles dans le panneau admin.
--
-- Jusqu'ici le formulaire du jeu n'envoyait rien : il préparait un texte
-- que le joueur devait copier ou partager lui-même (feedback.js), et le
-- `mailto:` n'avait pas de destinataire. Aucun signalement n'arrivait jamais.
--
-- Écriture : uniquement par `submit_feedback` (security definer), qui borne la
-- taille, le nombre de captures et le nombre de signalements par jour — un
-- compte anonyme compte comme un joueur, donc il faut un garde-fou contre le
-- remplissage de la table. Aucune policy d'insertion : le client ne peut pas
-- écrire dans la table directement.
--
-- Lecture, changement de statut, suppression : réservés à `is_admin()`.
-- (Le rôle se donne une fois, depuis l'éditeur SQL — voir src/data/admin.js.)
--
-- Les captures sont des images réduites côté client (JPEG, 1280 px au plus),
-- stockées en data URI dans `screenshots`. `screenshot_count` permet de lister
-- les signalements sans transporter les images.

create table if not exists public.feedback_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  category text not null check (category in ('bug', 'idea', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  context jsonb not null default '{}'::jsonb,
  screenshots jsonb not null default '[]'::jsonb check (jsonb_typeof(screenshots) = 'array'),
  screenshot_count integer generated always as (jsonb_array_length(screenshots)) stored,
  -- Qui écrit, figé au moment de l'envoi : auth.users n'est pas lisible par l'API.
  reporter_email text,
  reporter_anonymous boolean not null default true,
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists feedback_reports_created_idx on public.feedback_reports (created_at desc);
create index if not exists feedback_reports_user_idx on public.feedback_reports (user_id, created_at desc);

alter table public.feedback_reports enable row level security;

create policy feedback_reports_admin_select on public.feedback_reports
  for select to authenticated using (public.is_admin());
create policy feedback_reports_admin_update on public.feedback_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy feedback_reports_admin_delete on public.feedback_reports
  for delete to authenticated using (public.is_admin());

revoke all on public.feedback_reports from anon;

create or replace function public.submit_feedback(
  p_category text,
  p_message text,
  p_context jsonb default '{}'::jsonb,
  p_screenshots jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $fn$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_email text;
  v_anonymous boolean;
begin
  if v_user_id is null then
    raise exception 'not signed in';
  end if;

  if p_category not in ('bug', 'idea', 'other') then
    p_category := 'other';
  end if;
  p_message := btrim(coalesce(p_message, ''));
  if p_message = '' then
    raise exception 'empty message';
  end if;
  p_message := left(p_message, 4000);

  if jsonb_typeof(coalesce(p_context, '{}'::jsonb)) <> 'object' then
    p_context := '{}'::jsonb;
  end if;
  if pg_column_size(p_context) > 8000 then
    raise exception 'context too large';
  end if;

  p_screenshots := coalesce(p_screenshots, '[]'::jsonb);
  if jsonb_typeof(p_screenshots) <> 'array' or jsonb_array_length(p_screenshots) > 3 then
    raise exception 'at most 3 screenshots';
  end if;
  -- ~1.5 Mo de texte pour les trois : une capture réduite en fait 100 à 300 Ko.
  if pg_column_size(p_screenshots) > 1500000 then
    raise exception 'screenshots too large';
  end if;

  if (select count(*) from public.feedback_reports
        where user_id = v_user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many reports today';
  end if;

  select email, coalesce(is_anonymous, false) into v_email, v_anonymous
    from auth.users where id = v_user_id;

  insert into public.feedback_reports
    (user_id, category, message, context, screenshots, reporter_email, reporter_anonymous)
  values
    (v_user_id, p_category, p_message, coalesce(p_context, '{}'::jsonb), p_screenshots, v_email, coalesce(v_anonymous, true))
  returning id into v_id;

  return v_id;
end;
$fn$;

-- Ce projet accorde EXECUTE à anon/authenticated par défaut sur toute nouvelle
-- fonction (voir 20260908141408_harden_function_privileges_v2.sql) : révoquer
-- explicitement de anon, pas seulement de public.
revoke all on function public.submit_feedback(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.submit_feedback(text, text, jsonb, jsonb) to authenticated;
