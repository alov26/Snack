-- Keep the core assignment metrics consistent with the shared project plan.
-- The original summary remains the source for the other dashboard aggregates.
-- This wrapper adds save-after-view, visitor-based source-click conversion,
-- and unique-session filter usage without exposing event-level data.

create or replace function public.analytics_dashboard_summary_aligned(
  p_days integer default 7,
  p_include_test boolean default false,
  p_data_mode text default 'all'
)
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with base as (
    select public.analytics_dashboard_summary(p_days, p_include_test, p_data_mode) as summary
  ),
  e as (
    select id, user_id, session_id, name, params, created_at,
      coalesce(nullif(params->>'data_mode', ''), 'unknown') as data_mode
    from public.events
    where created_at >= now() - make_interval(days => p_days)
      and (p_include_test or is_test = false)
      and (p_data_mode = 'all' or params->>'data_mode' = p_data_mode)
  ),
  favorite_after_view as (
    select count(distinct saved.user_id) as users
    from e saved
    where saved.name = 'favorite_saved'
      and exists (
        select 1
        from e viewed
        where viewed.user_id = saved.user_id
          and viewed.session_id = saved.session_id
          and viewed.data_mode = saved.data_mode
          and viewed.name = 'offer_viewed'
          and viewed.params->>'offer_id' = saved.params->>'offer_id'
          and viewed.created_at < saved.created_at
          and exists (
            select 1
            from e searched
            where searched.user_id = viewed.user_id
              and searched.session_id = viewed.session_id
              and searched.data_mode = viewed.data_mode
              and searched.name = 'search_completed'
              and coalesce(nullif(searched.params->>'results_count', '')::integer, 0) > 0
              and searched.created_at < viewed.created_at
              and exists (
                select 1
                from e opened
                where opened.user_id = searched.user_id
                  and opened.session_id = searched.session_id
                  and opened.data_mode = searched.data_mode
                  and opened.name = 'catalog_opened'
                  and opened.created_at < searched.created_at
              )
          )
      )
  ),
  filter_usage as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'type', type,
      'value', value,
      'count', activations,
      'session_count', sessions
    ) order by sessions desc, activations desc, type, value), '[]'::jsonb) as items
    from (
      select coalesce(params->>'type', 'unknown') as type,
        case when params->>'type' = 'query' then 'поиск по названию'
          else coalesce(params->>'value', 'без значения') end as value,
        count(*) as activations,
        count(distinct (user_id, session_id)) as sessions
      from e
      where name = 'filter_applied' and params->>'active' = 'true'
      group by 1, 2
    ) counts
  ),
  counts as (
    select
      coalesce((summary #>> '{funnel,unique_visitors}')::numeric, 0) as visitors,
      coalesce((summary #>> '{funnel,offer_view_users}')::numeric, 0) as viewers,
      coalesce((summary #>> '{funnel,source_click_users}')::numeric, 0) as clickers,
      favorite_after_view.users as saved_after_view
    from base cross join favorite_after_view
  )
  select jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(
          base.summary,
          '{funnel,favorite_saved_after_view_users}',
          to_jsonb(counts.saved_after_view), true
        ),
        '{funnel,conversion_view_to_favorite}',
        coalesce(to_jsonb(counts.saved_after_view / nullif(counts.viewers, 0)), 'null'::jsonb), true
      ),
      '{funnel,conversion_source_click}',
      coalesce(to_jsonb(counts.clickers / nullif(counts.visitors, 0)), 'null'::jsonb), true
    ),
    '{filters}', filter_usage.items, true
  )
  from base cross join counts cross join filter_usage;
$$;

revoke all on function public.analytics_dashboard_summary_aligned(integer, boolean, text)
  from public, anon, authenticated;
grant execute on function public.analytics_dashboard_summary_aligned(integer, boolean, text)
  to service_role;
