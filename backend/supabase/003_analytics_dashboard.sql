-- Internal analytics dashboard. Access is granted only through the
-- analytics-dashboard Edge Function after email allowlist verification.

create table if not exists public.analytics_admins (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint analytics_admins_email_normalized
    check (email = lower(btrim(email)) and position('@' in email) > 1)
);

alter table public.analytics_admins enable row level security;
revoke all on public.analytics_admins from public, anon, authenticated;
grant select on public.analytics_admins to service_role;

create index if not exists events_created_at_idx on public.events (created_at desc);
create index if not exists events_session_created_at_idx
  on public.events (user_id, session_id, created_at);

create or replace function public.analytics_dashboard_summary(
  p_days integer default 7,
  p_include_test boolean default false,
  p_data_mode text default 'all'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_result jsonb;
begin
  if p_days not in (7, 30, 90) then
    raise exception 'Unsupported period' using errcode = '22023';
  end if;
  if p_data_mode not in ('all', 'demo', 'real', 'mixed') then
    raise exception 'Unsupported data mode' using errcode = '22023';
  end if;

  with filtered_events as (
    select id, user_id, session_id, name, params, created_at,
      coalesce(nullif(params->>'data_mode', ''), 'unknown') as data_mode
    from public.events
    where created_at >= now() - make_interval(days => p_days)
      and (p_include_test or is_test = false)
      and (p_data_mode = 'all' or params->>'data_mode' = p_data_mode)
  ),
  searches as (
    select user_id, session_id, data_mode,
      coalesce(nullif(params->>'search_id', ''), id::text) as search_id,
      min(created_at) as searched_at,
      max(case when coalesce(params->>'results_count', '') ~ '^\d+$'
        then (params->>'results_count')::integer else 0 end) as results_count,
      max(case when coalesce(params->>'active_filter_count', '') ~ '^\d+$'
        then (params->>'active_filter_count')::integer else 0 end) as active_filter_count
    from filtered_events
    where name = 'search_completed'
    group by user_id, session_id, data_mode,
      coalesce(nullif(params->>'search_id', ''), id::text)
  ),
  opened_sessions as (
    select user_id, session_id, data_mode, min(created_at) as opened_at
    from filtered_events
    where name = 'catalog_opened'
    group by user_id, session_id, data_mode
  ),
  journeys as (
    select o.user_id, o.session_id, o.data_mode, o.opened_at,
      s.search_id, s.searched_at, v.offer_id, v.viewed_at,
      f.saved_at, c.clicked_at
    from opened_sessions o
    left join lateral (
      select x.search_id, x.searched_at
      from searches x
      where x.user_id = o.user_id and x.session_id = o.session_id
        and x.data_mode = o.data_mode and x.searched_at > o.opened_at
        and x.results_count > 0
      order by x.searched_at
      limit 1
    ) s on true
    left join lateral (
      select x.params->>'offer_id' as offer_id, x.created_at as viewed_at
      from filtered_events x
      where x.user_id = o.user_id and x.session_id = o.session_id
        and x.data_mode = o.data_mode and x.name = 'offer_viewed'
        and s.searched_at is not null and x.created_at > s.searched_at
      order by x.created_at
      limit 1
    ) v on true
    left join lateral (
      select x.created_at as saved_at
      from filtered_events x
      where x.user_id = o.user_id and x.session_id = o.session_id
        and x.data_mode = o.data_mode and x.name = 'favorite_saved'
        and s.searched_at is not null and x.created_at > s.searched_at
        and (x.params->>'search_id' is null or x.params->>'search_id' = s.search_id)
      order by x.created_at
      limit 1
    ) f on true
    left join lateral (
      select x.created_at as clicked_at
      from filtered_events x
      where x.user_id = o.user_id and x.session_id = o.session_id
        and x.data_mode = o.data_mode and x.name = 'offer_link_clicked'
        and v.viewed_at is not null and x.created_at > v.viewed_at
        and x.params->>'offer_id' = v.offer_id
      order by x.created_at
      limit 1
    ) c on true
  ),
  funnel as (
    select count(distinct user_id) as visitors,
      count(distinct user_id) filter (where searched_at is not null) as non_empty_search_users,
      count(distinct user_id) filter (where viewed_at is not null) as offer_view_users,
      count(distinct user_id) filter (where saved_at is not null) as favorite_users,
      count(distinct user_id) filter (where clicked_at is not null) as source_click_users
    from journeys
  ),
  search_stats as (
    select count(*) as search_count,
      count(*) filter (where results_count = 0) as no_result_count,
      count(*) filter (where active_filter_count > 0) as filtered_count,
      count(*) filter (where active_filter_count > 0 and results_count = 0) as filtered_zero_count
    from searches
  ),
  event_stats as (
    select count(*) as total_events,
      count(*) filter (where not (params ? 'data_mode')) as missing_data_mode,
      count(*) filter (where name = 'search_completed') as searches,
      count(*) filter (where name = 'search_completed' and not (params ? 'search_id')) as search_missing_id,
      count(*) filter (where name = 'search_completed' and not (params ? 'budget_results_count')) as search_missing_budget_count,
      count(*) filter (where name = 'search_completed' and not (params ? 'active_filter_count')) as search_missing_filter_count,
      count(*) filter (where name = 'filter_applied' and not (params ? 'results_count_after')) as filter_missing_result_count,
      count(*) filter (where name = 'filters_cleared') as resets
    from filtered_events
  ),
  median_choice as (
    select percentile_cont(0.5) within group (order by extract(epoch from (choice_at - opened_at))) as median_seconds,
      count(*) as completed_sessions
    from (
      select o.user_id, o.session_id, o.opened_at, min(e.created_at) as choice_at
      from opened_sessions o
      join filtered_events e on e.user_id = o.user_id and e.session_id = o.session_id
        and e.data_mode = o.data_mode
        and e.name in ('favorite_saved', 'offer_link_clicked')
        and e.created_at > o.opened_at
      group by o.user_id, o.session_id, o.opened_at
    ) choices
  ),
  by_event as (
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', event_count)
      order by event_count desc, name), '[]'::jsonb) as items
    from (select name, count(*) as event_count from filtered_events group by name) counts
  ),
  by_filter as (
    select coalesce(jsonb_agg(jsonb_build_object('type', type, 'value', value, 'count', uses)
      order by uses desc, type, value), '[]'::jsonb) as items
    from (
      select coalesce(params->>'type', 'unknown') as type,
        case when params->>'type' = 'query' then 'поиск по названию'
          else coalesce(params->>'value', 'без значения') end as value,
        count(*) as uses
      from filtered_events
      where name = 'filter_applied' and params->>'active' = 'true'
      group by 1, 2
    ) counts
  )
  select jsonb_build_object(
    'period_days', p_days,
    'include_test', p_include_test,
    'data_mode', p_data_mode,
    'generated_at', now(),
    'funnel', jsonb_build_object(
      'unique_visitors', f.visitors,
      'non_empty_search_users', f.non_empty_search_users,
      'conversion_to_results', f.non_empty_search_users::numeric / nullif(f.visitors, 0),
      'offer_view_users', f.offer_view_users,
      'conversion_results_to_view', f.offer_view_users::numeric / nullif(f.non_empty_search_users, 0),
      'favorite_saved_users', f.favorite_users,
      'conversion_results_to_favorite', f.favorite_users::numeric / nullif(f.non_empty_search_users, 0),
      'source_click_users', f.source_click_users,
      'conversion_view_to_source_click', f.source_click_users::numeric / nullif(f.offer_view_users, 0)
    ),
    'searches', jsonb_build_object(
      'count', s.search_count,
      'no_result_count', s.no_result_count,
      'no_result_rate', s.no_result_count::numeric / nullif(s.search_count, 0),
      'filtered_count', s.filtered_count,
      'filtered_rate', s.filtered_count::numeric / nullif(s.search_count, 0),
      'filtered_zero_count', s.filtered_zero_count,
      'filtered_zero_rate', s.filtered_zero_count::numeric / nullif(s.filtered_count, 0)
    ),
    'choice_time', jsonb_build_object('median_seconds', m.median_seconds, 'completed_sessions', m.completed_sessions),
    'event_counts', be.items,
    'filters', bf.items,
    'quality', jsonb_build_object(
      'events', es.total_events,
      'missing_data_mode', es.missing_data_mode,
      'searches_missing_search_id', es.search_missing_id,
      'searches_missing_budget_results_count', es.search_missing_budget_count,
      'searches_missing_active_filter_count', es.search_missing_filter_count,
      'filters_missing_results_count_after', es.filter_missing_result_count,
      'filters_cleared', es.resets
    )
  )
  into v_result
  from funnel f cross join search_stats s cross join event_stats es
    cross join median_choice m cross join by_event be cross join by_filter bf;

  return v_result;
end;
$$;

revoke all on function public.analytics_dashboard_summary(integer, boolean, text)
  from public, anon, authenticated;
grant execute on function public.analytics_dashboard_summary(integer, boolean, text)
  to service_role;
