"""Print a read-only audit or the team preview installation SQL to stdout."""

import argparse
from pathlib import Path


HERE = Path(__file__).resolve().parent
PATCH_JSON = "$patch$" + (HERE / "catalog-dedup-text.sql").read_text().split("$patch$")[1] + "$patch$"

audit = f"""
with patch as (
  select * from jsonb_to_recordset({PATCH_JSON}::jsonb)
    as p(id text, original jsonb, corrected jsonb)
), checked as (
  select case
    when o.id is null then 'missing'
    when o.is_demo then 'demo'
    when to_jsonb(o) @> p.corrected then 'already_correct'
    when to_jsonb(o) @> p.original then 'matches_original'
    else 'differs'
  end as status
  from patch p left join public.offers o using(id)
)
select
  (select count(*) from public.offers) as offers,
  (select md5(string_agg(md5(to_jsonb(o)::text), '' order by id)) from public.offers o) as offer_hash,
  (select count(*) from public.favorites) as favorites,
  (select md5(coalesce(string_agg(md5(to_jsonb(f)::text), '' order by user_id, offer_id), ''))
    from public.favorites f) as favorite_hash,
  (select jsonb_object_agg(status, n) from (select status, count(*) as n from checked group by status) s) as patch_status,
  to_regclass('public.snack_catalog_preview_offers')::text as preview,
  to_regclass('snack_catalog_preview.offer_links')::text as links;
"""

overlay = f"""
create schema if not exists snack_catalog_preview;
revoke all on schema snack_catalog_preview from public;
grant usage on schema snack_catalog_preview to anon, authenticated;

create table snack_catalog_preview.offer_text_overrides (
  id text primary key,
  original jsonb not null,
  corrected jsonb not null
);
alter table snack_catalog_preview.offer_text_overrides enable row level security;
revoke all on snack_catalog_preview.offer_text_overrides from public, anon, authenticated;
grant select on snack_catalog_preview.offer_text_overrides to anon, authenticated;
create policy "Preview catalog text is readable"
  on snack_catalog_preview.offer_text_overrides for select to anon, authenticated using (true);

insert into snack_catalog_preview.offer_text_overrides (id, original, corrected)
select p.id, p.original, p.corrected
from jsonb_to_recordset({PATCH_JSON}::jsonb)
  as p(id text, original jsonb, corrected jsonb)
join public.offers o on o.id = p.id
where not o.is_demo and to_jsonb(o) @> p.original and not to_jsonb(o) @> p.corrected;

create view public.snack_catalog_preview_offers
with (security_invoker = true) as
select o.id, o.brand_id, v.title, o.price, o.old_price, v.composition,
  v.conditions, v.restrictions, o.city, o.channels, o.valid_from,
  o.valid_to, o.source_url, o.checked_at, o.is_demo, o.categories, v.emoji
from public.offers o
left join snack_catalog_preview.offer_text_overrides p
  on p.id = o.id and to_jsonb(o) @> p.original
cross join lateral jsonb_populate_record(o, coalesce(p.corrected, '{{}}'::jsonb)) v;

revoke all on public.snack_catalog_preview_offers from public, anon, authenticated;
grant select on public.snack_catalog_preview_offers to anon, authenticated;
"""


def install_sql():
    sql = (HERE / "prepared-catalog.sql").read_text()
    replacements = {
        "from public.offers o": "from public.snack_catalog_preview_offers o",
        "join public.offers o": "join public.snack_catalog_preview_offers o",
        "join public.offers choice": "join public.snack_catalog_preview_offers choice",
    }
    for source, target in replacements.items():
        if sql.count(source) != 1:
            raise ValueError(f"Unexpected prepared-catalog source: {source}")
        sql = sql.replace(source, target)
    return sql.replace("begin;", f"begin;\n{overlay}", 1).replace(
        "-- Opt-in experiment for the personal Supabase project.",
        "-- Opt-in preview for the team Supabase project.",
        1,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=("audit", "install"))
    print(audit if parser.parse_args().step == "audit" else install_sql())
