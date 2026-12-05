-- «Перекус», блок 4. Только SELECT-запросы для Supabase SQL Editor.
-- Окно по умолчанию: последние 7 дней. Замените интервал под выбранный период.
-- Не показывайте сырые user_id в публичном интерфейсе.

-- 1) Аудит состава событий за последние 7 дней.
select name, is_test, coalesce(params->>'data_mode', 'unknown') as data_mode, count(*) as event_rows,
       count(distinct user_id) as users,
       count(distinct session_id) as sessions,
       min(created_at) as first_seen, max(created_at) as last_seen
from public.events
where created_at >= now() - interval '7 days'
group by name, is_test, coalesce(params->>'data_mode', 'unknown')
order by name, is_test, data_mode;

-- 2) Проверка обязательных параметров после обновления фронтенда.
select
  coalesce(params->>'data_mode', 'unknown') as data_mode,
  count(*) filter (where name = 'search_completed') as searches,
  count(*) filter (where name = 'search_completed' and params ? 'search_id') as with_search_id,
  count(*) filter (where name = 'search_completed' and params ? 'budget_results_count') as with_budget_results_count,
  count(*) filter (where name = 'search_completed' and params ? 'active_filter_count') as with_active_filter_count,
  count(*) filter (where name = 'filter_applied' and params ? 'results_count_after') as filter_events_with_result_count,
  count(*) filter (where name = 'filters_cleared') as reset_events
from public.events
where created_at >= now() - interval '7 days'
  and is_test = false
group by coalesce(params->>'data_mode', 'unknown')
order by data_mode;

-- 3) Уникальные пользователи и воронка по последовательным событиям одной сессии.
-- После доработки фронтенда results_count должен означать число ПОСЛЕ фильтров.
with e as (
  select user_id, session_id, coalesce(params->>'data_mode', 'unknown') as data_mode, name, params, created_at
  from public.events
  where created_at >= now() - interval '7 days' and is_test = false
),
opens as (
  select user_id, session_id, data_mode, min(created_at) as opened_at
  from e where name = 'catalog_opened'
  group by user_id, session_id, data_mode
),
journeys as (
  select o.user_id, o.session_id, o.data_mode, o.opened_at, s.search_at, v.view_at,
    f.favorite_at, fv.favorite_after_view_at, c.click_at
  from opens o
  left join lateral (
    select min(x.created_at) as search_at
    from e x
    where x.user_id = o.user_id and x.session_id = o.session_id and x.data_mode = o.data_mode
      and x.name = 'search_completed' and x.created_at > o.opened_at
      and coalesce(nullif(x.params->>'results_count', '')::integer, 0) > 0
  ) s on true
  left join lateral (
    select min(x.created_at) as view_at
    from e x
    where x.user_id = o.user_id and x.session_id = o.session_id and x.data_mode = o.data_mode
      and x.name = 'offer_viewed' and s.search_at is not null and x.created_at > s.search_at
  ) v on true
  left join lateral (
    select min(x.created_at) as favorite_at
    from e x
    where x.user_id = o.user_id and x.session_id = o.session_id and x.data_mode = o.data_mode
      and x.name = 'favorite_saved' and s.search_at is not null and x.created_at > s.search_at
  ) f on true
  left join lateral (
    select min(saved.created_at) as favorite_after_view_at
    from e saved
    where saved.user_id = o.user_id and saved.session_id = o.session_id and saved.data_mode = o.data_mode
      and saved.name = 'favorite_saved' and v.view_at is not null and saved.created_at > v.view_at
      and exists (
        select 1 from e viewed
        where viewed.user_id = saved.user_id and viewed.session_id = saved.session_id
          and viewed.data_mode = saved.data_mode and viewed.name = 'offer_viewed'
          and viewed.params->>'offer_id' = saved.params->>'offer_id'
          and viewed.created_at > s.search_at and viewed.created_at < saved.created_at
      )
  ) fv on true
  left join lateral (
    select min(x.created_at) as click_at
    from e x
    where x.user_id = o.user_id and x.session_id = o.session_id and x.data_mode = o.data_mode
      and x.name = 'offer_link_clicked' and v.view_at is not null and x.created_at > v.view_at
      and exists (
        select 1 from e viewed
        where viewed.user_id = x.user_id and viewed.session_id = x.session_id and viewed.data_mode = o.data_mode
          and viewed.name = 'offer_viewed'
          and viewed.params->>'offer_id' = x.params->>'offer_id'
          and viewed.created_at > s.search_at
          and viewed.created_at < x.created_at
      )
  ) c on true
),
counts as (
  -- Each row in journeys is one user/session/mode after ordered stages.
  -- Aggregate users only after establishing the complete sequence per session.
  select data_mode,
    count(distinct user_id) as visitors,
    count(distinct user_id) filter (where search_at is not null) as reached_results,
    count(distinct user_id) filter (where view_at is not null) as viewed_offer,
    count(distinct user_id) filter (where favorite_at is not null) as saved_offer,
    count(distinct user_id) filter (where favorite_after_view_at is not null) as saved_after_view,
    count(distinct user_id) filter (where click_at is not null) as clicked_source
  from journeys
  group by data_mode
)
select data_mode, 'unique_visitors' as metric, visitors::numeric as value from counts
union all select data_mode, 'non_empty_search_users', reached_results::numeric from counts
union all select data_mode, 'conversion_to_non_empty_results', reached_results::numeric / nullif(visitors, 0) from counts
union all select data_mode, 'offer_view_users', viewed_offer::numeric from counts
union all select data_mode, 'conversion_results_to_view', viewed_offer::numeric / nullif(reached_results, 0) from counts
union all select data_mode, 'favorite_saved_after_results_users', saved_offer::numeric from counts
union all select data_mode, 'conversion_results_to_favorite_diagnostic', saved_offer::numeric / nullif(reached_results, 0) from counts
union all select data_mode, 'favorite_saved_after_view_users', saved_after_view::numeric from counts
union all select data_mode, 'conversion_view_to_favorite', saved_after_view::numeric / nullif(viewed_offer, 0) from counts
union all select data_mode, 'source_click_users', clicked_source::numeric from counts
union all select data_mode, 'conversion_source_click', clicked_source::numeric / nullif(visitors, 0) from counts
union all select data_mode, 'conversion_view_to_source_click_diagnostic', clicked_source::numeric / nullif(viewed_offer, 0) from counts
order by data_mode, metric;

-- 4) Медианное время от открытия каталога до первого выбора в той же сессии.
with e as (
  select user_id, session_id, coalesce(params->>'data_mode', 'unknown') as data_mode, name, created_at
  from public.events
  where created_at >= now() - interval '7 days' and is_test = false
),
opens as (
  select user_id, session_id, data_mode, min(created_at) as opened_at
  from e where name = 'catalog_opened' group by user_id, session_id, data_mode
),
choices as (
  select o.user_id, o.session_id, o.data_mode, o.opened_at, min(x.created_at) as choice_at
  from opens o join e x on x.user_id = o.user_id and x.session_id = o.session_id and x.data_mode = o.data_mode
  where x.name in ('favorite_saved', 'offer_link_clicked') and x.created_at > o.opened_at
  group by o.user_id, o.session_id, o.data_mode, o.opened_at
)
select data_mode,
       percentile_cont(0.5) within group (order by extract(epoch from (choice_at - opened_at))) as median_seconds,
       count(*) as completed_sessions
from choices group by data_mode;

-- 5) Пустые поиски и доля поисков с фильтрами.
-- Запускать после обновления фронтенда: results_count после фильтров,
-- active_filter_count зафиксирован в каждом search_completed.
with searches as (
  select distinct on (coalesce(params->>'search_id', id::text))
    coalesce(params->>'search_id', id::text) as search_id,
    coalesce(params->>'data_mode', 'unknown') as data_mode,
    coalesce(nullif(params->>'results_count', '')::integer, 0) as visible_results_count,
    coalesce(nullif(params->>'active_filter_count', '')::integer, 0) as active_filter_count
  from public.events
  where name = 'search_completed'
    and created_at >= now() - interval '7 days' and is_test = false
  order by coalesce(params->>'search_id', id::text), created_at desc
)
select data_mode, count(*) as completed_searches,
  count(*) filter (where visible_results_count = 0) as zero_result_searches,
  count(*) filter (where active_filter_count > 0) as filtered_searches,
  count(*) filter (where active_filter_count > 0 and visible_results_count = 0) as filtered_zero_result_searches,
  (count(*) filter (where visible_results_count = 0))::numeric / nullif(count(*), 0) as zero_result_share,
  (count(*) filter (where active_filter_count > 0))::numeric / nullif(count(*), 0) as filtered_search_share,
  (count(*) filter (where active_filter_count > 0 and visible_results_count = 0))::numeric
    / nullif(count(*) filter (where active_filter_count > 0), 0) as filtered_zero_result_share
from searches group by data_mode order by data_mode;

-- 6) Самые используемые фильтры: включения и снятия отдельно.
select coalesce(params->>'data_mode', 'unknown') as data_mode,
  coalesce(params->>'type', 'unknown') as filter_type,
  coalesce(params->>'value', 'unknown') as filter_value,
  count(*) filter (where coalesce((params->>'active')::boolean, false)) as activation_events,
  count(distinct (user_id, session_id)) filter (where coalesce((params->>'active')::boolean, false)) as sessions_activated,
  count(*) filter (where coalesce((params->>'active')::boolean, false) = false) as deactivation_events
from public.events
where name = 'filter_applied'
  and created_at >= now() - interval '7 days' and is_test = false
group by 1, 2, 3
order by sessions_activated desc, activation_events desc;

-- 7) Полнота обязательных параметров по всем данным, включая учебный трафик.
-- Так не скрываются старые тестовые события без data_mode.
select is_test,
  count(*) as total_events,
  count(*) filter (where not (params ? 'data_mode')) as missing_data_mode,
  count(*) filter (where name = 'search_completed') as searches,
  count(*) filter (where name = 'search_completed' and not (params ? 'search_id')) as search_missing_search_id,
  count(*) filter (where name = 'search_completed' and not (params ? 'budget_results_count')) as search_missing_budget_results_count,
  count(*) filter (where name = 'search_completed' and not (params ? 'active_filter_count')) as search_missing_active_filter_count,
  count(*) filter (where name = 'filter_applied' and not (params ? 'results_count_after')) as filter_missing_results_count_after,
  count(*) filter (where name = 'favorite_saved' and not (params ? 'offer_id')) as favorite_missing_offer_id,
  count(*) - count(distinct id) as duplicate_event_ids
from public.events
where created_at >= now() - interval '7 days'
group by is_test
order by is_test;
