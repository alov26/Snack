-- Opt-in experiment for the personal Supabase project.
-- Refresh the projection after updating offers.
begin;

create schema if not exists snack_catalog_preview;
revoke all on schema snack_catalog_preview from public;
grant usage on schema snack_catalog_preview to anon, authenticated;

-- Source aliases for the same verified ROSTIC’S coupon at different restaurants.
-- Disable them by clearing this table and refreshing offer_links.
create table if not exists snack_catalog_preview.rostics_coupon_products (
  product_url text primary key,
  code text not null,
  canonical_url text not null
);
alter table snack_catalog_preview.rostics_coupon_products enable row level security;
revoke all on snack_catalog_preview.rostics_coupon_products from public, anon, authenticated;

insert into snack_catalog_preview.rostics_coupon_products (product_url, code, canonical_url)
select 'https://rostics.ru/product/' || product, code, 'https://rostics.ru/product/' || main
from (values
  ('5567','130722','1272025'),
  ('6536','133480','1269321'),
  ('7136','234332','1269359'),
  ('8594','1095963','1096115')
) as coupons(code, main, alternate)
cross join lateral unnest(array[main, alternate]) as products(product)
on conflict (product_url) do update
set code = excluded.code, canonical_url = excluded.canonical_url;

-- Keep the original projection while switching the RPC to the refreshed version.
do $$
begin
  if to_regclass('snack_catalog_preview.offer_links') is not null
    and to_regclass('snack_catalog_preview.offer_links_dedup_id_idx') is null then
    alter materialized view snack_catalog_preview.offer_links rename to offer_links_before_dedup;
    revoke all on snack_catalog_preview.offer_links_before_dedup from anon, authenticated;
  end if;
end;
$$;

create materialized view if not exists snack_catalog_preview.offer_links as
with raw as materialized (
  select o.*, coalesce(o.restrictions,'') as notes,
    case when o.brand_id='brand-vkusno-i-tochka' and o.composition[1]<>''
      then substring(o.source_url from '^https://(?:www\.)?vkusnoitochka\.ru/menu/kombo-obed_2/([a-z0-9-]+)(?:_[0-9]+)?/?$') end as family,
    case when o.brand_id='brand-dodo-pizza'
      then substring(o.source_url from '^https://dodopizza\.ru/[a-z0-9-]+/[a-z0-9_-]+/product/([a-z0-9-]+)$') end as dodo,
    case when coalesce(o.city,'')<>'' then
      case when o.brand_id='brand-burger-king' then regexp_match(o.conditions, '^((?:Комбо|Купон) из адресного меню\. Получение в ресторане «Бургер Кинг»)\s+по адресу\s+([^\n]+)\.$','i')
        when o.brand_id='brand-dodo-pizza' then regexp_match(o.conditions, '^(Доставка через сайт «Додо Пиццы»)\.\s+Адрес меню:\s+([^\n]+)\.$','i')
        else regexp_match(o.conditions, '^((?:Комбо из (?:основного )?меню|Выберите купон)[^\n]*?)\s+по адресу\s+([^\n]+?)(\s+в приложении)?\.$','i')
      end end as loc
  from public.offers o
  where not o.is_demo
    and o.source_url not like 'https://dodopizza.ru/%/product/2-sousa'
    and (o.brand_id <> 'brand-vkusno-i-tochka' or (
      coalesce(o.restrictions, '') !~* '^(Завтрак до 10:00\.|Только в этот день с [0-9]{2}:[0-9]{2} до 10:00[,.])'
      and (coalesce(o.restrictions, '') !~* '(^|\s)Публикуется для меню [^.\n]+\.$'
        or coalesce(o.restrictions, '') ~* 'Публикуется для меню [^.\n]*основного меню[^.\n]*\.$')
    ))
),
clean as materialized (
  select r.*,
    replace(lower(trim(regexp_replace(translate(case when r.dodo is not null then trim(regexp_replace(r.title,'\s*·\s*от\s*[0-9\s]+₽\s*$','','i')) else r.title end, chr(160)||chr(8239), '  '), '\s+', ' ', 'g'))),'ё','е') as title_key,
    replace(lower(trim(regexp_replace(coalesce(r.composition[1],''), '\s+', ' ', 'g'))),'ё','е') as main_item,
    replace(lower(trim(regexp_replace(regexp_replace(trim(regexp_replace(r.loc[2],'^(?:[0-9]{6},\s*)?(?:г(?:\.\s*|\s+))?','','i')),'^([^,]+?)\s*,\s*','\1, '),'\s+',' ','g'))),'ё','е') as address_key,
    replace(lower(trim(regexp_replace(r.loc[1]||coalesce(r.loc[3],'')||'.','\s+',' ','g'))),'ё','е') as conditions_key,
    replace(lower(trim(regexp_replace(case when r.brand_id='brand-vkusno-i-tochka'
      then regexp_replace(case when r.family is not null
        then regexp_replace(regexp_replace(regexp_replace(r.notes,'(^|\s+)Публикуется для меню [^.\n]+\.$','','i'),'(^|\s+)Наличие набора уточняйте в этом ресторане\.$','','i'),'^Завтрак до 10:00\.','','i')
        else r.notes end,'(^|\s+)Публикуется для меню [^.\n]+\.$','','i')
      else r.notes end,'\s+',' ','g'))),'ё','е') as restrictions_key,
    array(select unnest(r.channels) order by 1) as channel_key,
    array(select unnest(r.categories) order by 1) as category_key
  from raw r
),
canonical as materialized (
  select c.*,
    case when c.address_key is not null and (c.brand_id='brand-burger-king'
        or starts_with(c.address_key,replace(lower(trim(c.city)),'ё','е')||',')) then c.address_key end as address,
    case when c.family is not null then regexp_replace(c.conditions_key,'^комбо из основного меню(?=[ .]|$)','комбо из меню')
         when starts_with(c.conditions_key,'выберите купон ') then regexp_replace(c.conditions_key,' для ресторана\.$','.')
         else c.conditions_key end as offer_conditions,
    case when c.family is not null and c.restrictions_key='тестовая сумма для указанного варианта; при изменении комплектации стоимость может отличаться.'
      then 'цена относится к указанному варианту. стоимость может меняться при изменении комплектации.'
      when starts_with(c.conditions_key,'выберите купон ') and c.restrictions_key in (
        'цена для указанного ресторана. сроки начала и окончания не опубликованы. доступность уточняйте перед заказом.',
        'цена проверена для указанного ресторана. срок в списке купонов не опубликован. доступность уточняйте перед заказом.',
        'даты действия не опубликованы. доступность и цену проверьте при заказе.')
      then 'даты действия не опубликованы' else c.restrictions_key end as offer_restrictions,
    (c.family='kombo-s-kruassanom' and c.title_key in ('комбо с круассаном · 474 г','комбо с классическим круассаном · 474 г','круассан и напиток кафе · 474 г')
      and c.main_item in ('круассан','круассан классический') and cardinality(c.composition)=2
      and lower(trim(c.composition[2]))='напиток кафе на выбор') as plain_croissant
  from clean c
),

portion_candidates as materialized (
  select c.*,
    case when c.address is not null and (
      (q.slug='stripsy' and c.title_key in (n.main || ' комбо · стандартный', n.main || ' комбо · стандартный, картофель на выбор'))
      or (q.slug='naggetsy' and c.title_key=n.main || ' комбо · стандартный')
    ) and c.main_item=n.main then q.qty end as quantity, q.slug,
    array(select item from (select replace(lower(trim(regexp_replace(x,'\s+',' ','g'))),'ё','е') as item from unnest(c.composition) x) items order by item collate "C") as composition_key
  from canonical c
  cross join lateral (select regexp_match(c.family,'^(stripsy-[357]|naggetsy-[69])-sht-kombo$') as hit) m
  cross join lateral (select split_part(m.hit[1],'-',1) as slug, split_part(m.hit[1],'-',2)::int as qty) q
  cross join lateral (select (case q.slug when 'stripsy' then 'стрипсы' when 'naggetsy' then 'наггетсы' end)||' ('||q.qty||' шт.)' as main) n

),
keyed as materialized (
  select c.*,
    case when c.address is null then jsonb_build_array(c.id)
      else jsonb_build_array(c.brand_id,c.city,
        case when c.plain_croissant then 'комбо с круассаном · 474 г' else c.title_key end,
        case when c.quantity is not null then c.price end,
        case when c.plain_croissant then to_jsonb(array['круассан','напиток кафе на выбор'])
          when c.family is not null then to_jsonb(c.main_item)
          when c.brand_id='brand-rostics' and c.source_url='https://rostics.ru/product/1729447'
            and c.title_key='мини чикен комбо' and c.composition_key in (array['малый картофель на выбор','напиток на выбор 0,3','чикен мини-бургер'],array['картофель фри малый','напиток 0,3','чикен мини-бургер'])
            then to_jsonb(array['малый картофель на выбор','напиток на выбор 0,3','чикен мини-бургер'])
          else to_jsonb(c.composition_key) end,
        c.channel_key,c.category_key,c.valid_from,c.valid_to,c.offer_conditions,c.offer_restrictions,coalesce(c.dodo,c.family,r.canonical_url,c.source_url))
    end::text as offer_key,
    case when c.quantity is not null
      then jsonb_build_array(c.slug,c.city,c.channel_key,c.category_key,c.valid_from,c.valid_to,c.offer_conditions,c.offer_restrictions)::text
    end as combo_key
  from portion_candidates c
  left join snack_catalog_preview.rostics_coupon_products r on c.brand_id='brand-rostics'
    and r.product_url=c.source_url
    and r.code=substring(c.conditions_key from '^выберите купон ([0-9]+) ')
)
select id, brand_id, price, old_price, valid_from, valid_to, categories, address, quantity, slug,
  md5(offer_key) as offer_key, md5(coalesce(combo_key, offer_key)) as card_key,
  case when brand_id = 'brand-rostics' and source_url = 'https://rostics.ru/product/1729447'
     and composition_key = array['малый картофель на выбор','напиток на выбор 0,3','чикен мини-бургер']
    then id end as mini_chicken_choice_id,
  replace(lower(title || ' ' || array_to_string(composition, ' ')), 'ё', 'е') as searchable
from keyed
with no data;

create unique index if not exists offer_links_dedup_id_idx on snack_catalog_preview.offer_links (id);
create index if not exists offer_links_dedup_price_idx on snack_catalog_preview.offer_links (price);
create index if not exists offer_links_dedup_brand_price_idx on snack_catalog_preview.offer_links (brand_id, price);
grant select on snack_catalog_preview.offer_links to anon, authenticated;

create or replace function public.snack_prepared_catalog_page(
  p_budget integer,
  p_date date,
  p_desc boolean,
  p_offset integer,
  p_limit integer,
  p_brands text[],
  p_hidden text[],
  p_categories text[],
  p_query text,
  p_soon_days integer
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
set enable_nestloop = off
set jit = off
as $$
  with within_budget as materialized (
    select id, brand_id, price, old_price, categories, address, quantity, slug,
      offer_key, card_key,
      valid_to, mini_chicken_choice_id, searchable
    from snack_catalog_preview.offer_links
    where price <= p_budget
      and (valid_from is null or valid_from <= p_date)
      and (valid_to is null or valid_to >= p_date)
  ),
  matching as materialized (
    select *
    from within_budget
    where (cardinality(p_brands) = 0 or brand_id = any(p_brands))
      and not (brand_id = any(p_hidden))
      and (cardinality(p_categories) = 0 or categories && p_categories)
      and (p_soon_days is null or valid_to <= p_date + p_soon_days)
      and strpos(searchable, replace(lower(btrim(p_query)), 'ё', 'е')) > 0
  ),
  ranked as materialized (
    select card_key,
      min(case when p_desc then -price else price end) as position,
      (array_agg(id order by case when p_desc then -price else price end, id collate "C"))[1] as first_id
    from matching
    group by card_key
  ),
  page as materialized (
    select card_key, position, first_id
    from ranked
    order by position, first_id collate "C"
    offset greatest(p_offset, 0)
    limit least(greatest(p_limit, 1), 48)
  ),
  page_rows as materialized (
    select m.*
    from matching m join page p using (card_key)
  ),
  card_counts as (
    select card_key, count(distinct address) as address_count
    from page_rows
    group by card_key
  ),
  options as materialized (
    select card_key, quantity, slug,
      (array_agg(id order by case when p_desc then -price else price end, id collate "C"))[1] as id,
      min(price) as min_price, max(price) as max_price,
      case when count(old_price) = count(*) and min(old_price) = max(old_price)
             and min(price) = max(price) then min(old_price) end as old_price,
      min(mini_chicken_choice_id) as mini_chicken_choice_id,
      count(distinct address) as address_count,
      array_agg(id) as member_ids
    from page_rows
    group by card_key, offer_key, quantity, slug
  ),
  option_payload as materialized (
    select a.card_key, a.quantity, a.slug, a.id, o.price,
      (to_jsonb(o) - 'brand_id') || jsonb_build_object(
        'brand', to_jsonb(b),
        'title', case when b.id = 'brand-dodo-pizza' and a.min_price <> a.max_price
          then btrim(regexp_replace(o.title, '\s*·\s*от\s*[0-9\s]+₽\s*$', '', 'i'))
          else o.title end,
        'composition', coalesce(choice.composition, o.composition),
        'old_price', a.old_price,
        'addressCount', a.address_count,
        'relatedOfferIds', a.member_ids
      ) || case when a.min_price = a.max_price then '{}'::jsonb
             else jsonb_build_object('priceRange', jsonb_build_object('min', a.min_price, 'max', a.max_price)) end
      as offer
    from options a
    join public.offers o on o.id = a.id and not o.is_demo
    join public.brands b on b.id = o.brand_id
    left join public.offers choice on choice.id = a.mini_chicken_choice_id
  ),
  portions as (
    select card_key, quantity, slug, count(*) as option_count,
      jsonb_agg(offer order by price, id collate "C") as offers
    from option_payload
    where quantity is not null
    group by card_key, quantity, slug
  ),
  combos as (
    select card_key,
      jsonb_build_object('family', slug, 'portions',
        jsonb_agg(jsonb_build_object('quantity', quantity, 'offers', offers) order by quantity)) as combo
    from portions
    group by card_key, slug
    having sum(option_count) > 1
  ),
  payload as (
    select p.position, p.first_id,
      jsonb_build_object('offer', o.offer, 'addressCount', a.address_count) ||
        case when c.combo is not null then jsonb_build_object('combo', c.combo) else '{}'::jsonb end as card
    from page p
    join option_payload o on o.id = p.first_id
    join card_counts a on a.card_key = p.card_key
    left join combos c on c.card_key = p.card_key
  )
  select jsonb_build_object(
    'cards', coalesce((select jsonb_agg(card order by position, first_id collate "C") from payload), '[]'::jsonb),
    'budgetCount', (select count(distinct card_key) from within_budget),
    'resultsCount', (select count(*) from ranked)
  );
$$;

revoke all on function public.snack_prepared_catalog_page(
  integer, date, boolean, integer, integer, text[], text[], text[], text, integer
) from public;
grant execute on function public.snack_prepared_catalog_page(
  integer, date, boolean, integer, integer, text[], text[], text[], text, integer
) to anon, authenticated;

refresh materialized view snack_catalog_preview.offer_links;
analyze snack_catalog_preview.offer_links;
notify pgrst, 'reload schema';

commit;
