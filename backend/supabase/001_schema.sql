create table public.brands (
  id text primary key,
  name text not null,
  logo_url text,
  official_url text not null,
  color text
);

create table public.offers (
  id text primary key,
  brand_id text not null references public.brands (id),
  title text not null,
  price integer not null check (price >= 0),
  old_price integer check (old_price >= 0),
  composition text[] not null check (array_position(composition, null) is null),
  conditions text not null,
  restrictions text,
  city text,
  channels text[] not null check (
    array_position(channels, null) is null
    and channels <@ array['in_restaurant', 'app', 'delivery', 'takeaway']::text[]
  ),
  valid_from date,
  valid_to date,
  source_url text not null,
  checked_at date not null,
  is_demo boolean not null default false,
  categories text[] not null default '{}' check (
    array_position(categories, null) is null
    and categories <@ array['burgers', 'rolls', 'pizza', 'chicken', 'drinks', 'combo']::text[]
  ),
  emoji text,
  check (valid_to >= valid_from)
);

create table public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  offer_id text not null references public.offers (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, offer_id)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  name text not null,
  params jsonb not null default '{}',
  created_at timestamptz not null default now(),
  is_test boolean not null default false
);

create index offers_brand_id_idx on public.offers (brand_id);
create index offers_price_id_idx on public.offers (price, id);
create index favorites_offer_id_idx on public.favorites (offer_id);
create index favorites_user_saved_at_idx on public.favorites (user_id, saved_at desc, offer_id);
create index events_user_id_idx on public.events (user_id);

alter table public.brands enable row level security;
alter table public.offers enable row level security;
alter table public.favorites enable row level security;
alter table public.events enable row level security;

revoke all on public.brands, public.offers, public.favorites, public.events
  from public, anon, authenticated;
grant select on public.brands, public.offers to anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (user_id, offer_id) on public.favorites to authenticated;
grant insert (user_id, session_id, name, params, is_test) on public.events to authenticated;

create policy "Anyone can read brands" on public.brands
  for select to anon, authenticated using (true);
create policy "Anyone can read offers" on public.offers
  for select to anon, authenticated using (true);

create policy "Users can read their favorites" on public.favorites
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can save their favorites" on public.favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can remove their favorites" on public.favorites
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Users can insert their events" on public.events
  for insert to authenticated with check ((select auth.uid()) = user_id);
