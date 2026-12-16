-- Use the event names specified for DZ №3, part 4.
-- Historical telegram_send_sent/already_sent/failed rows stay intact; the dashboard
-- normalizes those names to telegram_send_ok/already/error for one consistent report.
create or replace function public.telegram_finish_send(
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
        when 'sent' then 'telegram_send_ok'
        when 'already_sent' then 'telegram_send_already'
        else 'telegram_send_error'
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

revoke all on function public.telegram_finish_send(uuid, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.telegram_finish_send(uuid, text, bigint, text)
  to service_role;
