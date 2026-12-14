begin;

create table public.telegram_sends (
  request_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  search_id uuid,
  offer_id text not null,
  brand_id text not null,
  address text,
  message text not null,
  data_mode text not null check (data_mode in ('demo', 'real', 'mixed')),
  is_demo boolean not null,
  is_test boolean not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'already_sent', 'error', 'uncertain')),
  chat_id bigint,
  send_day date,
  telegram_message_id bigint,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes')
);

create unique index telegram_sends_daily_delivery_idx
  on public.telegram_sends (chat_id, offer_id, coalesce(address, ''), send_day)
  where status in ('sending', 'sent', 'uncertain')
    and send_day is not null;

alter table public.telegram_sends enable row level security;
revoke all on public.telegram_sends from public, anon, authenticated;
grant select, insert, update on public.telegram_sends to service_role;
grant select (id, title, price, city, conditions, is_demo, source_url, valid_from, valid_to, brand_id)
  on public.offers to service_role;
grant select (id, name) on public.brands to service_role;
grant insert (user_id, session_id, name, params, is_test) on public.events to service_role;


-- The journal and outcome event commit together, including when a webhook is retried.
create function public.telegram_finish_send(
  p_request_id uuid,
  p_status text,
  p_message_id bigint default null,
  p_error_code text default null
) returns void
language plpgsql set search_path = ''
as $$
declare
  delivery public.telegram_sends;
begin
  if p_status not in ('sent', 'already_sent', 'error', 'uncertain') then
    raise exception 'invalid delivery outcome';
  end if;

  update public.telegram_sends
    set status = p_status, updated_at = now(), telegram_message_id = p_message_id,
        error_code = p_error_code
    where request_id = p_request_id and status = 'sending'
    returning * into delivery;
  if not found then return; end if;

  insert into public.events (user_id, session_id, name, params, is_test)
    values (
      delivery.user_id,
      delivery.session_id,
      case p_status
        when 'sent' then 'telegram_send_sent'
        when 'already_sent' then 'telegram_send_already_sent'
        else 'telegram_send_failed'
      end,
      jsonb_strip_nulls(jsonb_build_object(
        'request_id', delivery.request_id,
        'offer_id', delivery.offer_id,
        'brand_id', delivery.brand_id,
        'has_address', delivery.address is not null,
        'search_id', delivery.search_id,
        'data_mode', delivery.data_mode,
        'event_data_mode', case when delivery.is_demo then 'demo' else 'real' end,
        'error_code', delivery.error_code
      )),
      delivery.is_test
    );
end;
$$;

create function public.telegram_claim_send(p_request_id uuid, p_chat_id bigint)
returns text
language plpgsql set search_path = ''
as $$
declare
  delivery public.telegram_sends;
  previous public.telegram_sends;
  delivery_day date := (now() at time zone 'UTC')::date;
begin
  select * into delivery from public.telegram_sends
    where request_id = p_request_id for update;
  if not found or delivery.status <> 'pending' or delivery.expires_at <= now() then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    jsonb_build_array(p_chat_id, delivery.offer_id, delivery.address, delivery_day)::text, 0
  ));
  select * into previous from public.telegram_sends
    where chat_id = p_chat_id and offer_id = delivery.offer_id
      and coalesce(address, '') = coalesce(delivery.address, '') and send_day = delivery_day
      and status in ('sending', 'sent', 'uncertain');

  if previous.status = 'sending' then
    if previous.updated_at > now() - interval '90 seconds' then
      raise exception using errcode = '40001', message = 'telegram delivery in progress';
    end if;
    perform public.telegram_finish_send(previous.request_id, 'uncertain', null, 'delivery_unknown');
    previous.status := 'uncertain';
  end if;

  if previous.status in ('sent', 'uncertain') then
    update public.telegram_sends set chat_id = p_chat_id, status = 'sending'
      where request_id = p_request_id;
  else
    update public.telegram_sends
      set chat_id = p_chat_id, send_day = delivery_day, status = 'sending', updated_at = now()
      where request_id = p_request_id;
    return delivery.message;
  end if;

  if previous.status = 'sent' then
    perform public.telegram_finish_send(p_request_id, 'already_sent');
  else
    perform public.telegram_finish_send(p_request_id, 'uncertain', null, 'previous_delivery_unknown');
  end if;
  return null;
end;
$$;

revoke all on function public.telegram_claim_send(uuid, bigint) from public, anon, authenticated;
revoke all on function public.telegram_finish_send(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.telegram_claim_send(uuid, bigint) to service_role;
grant execute on function public.telegram_finish_send(uuid, text, bigint, text) to service_role;

commit;
