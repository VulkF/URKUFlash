-- Limit recipient details to the operational lifetime for BOTH participants.
-- Incremental and idempotent: preserves existing records and the RLS policy.
begin;

create or replace function private.can_read_private_details(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.delivery_requests d
  join auth.users u on u.id = auth.uid() and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until <= now())
  where d.id = p_request_id and (
    (d.restaurant_id = auth.uid() and d.status in ('OPEN', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'))
    or (d.assigned_courier_id = auth.uid() and d.status in ('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'))
  ));
$$;

-- CREATE OR REPLACE preserves privileges; reaffirm the exact intended grants.
revoke all on function private.can_read_private_details(uuid) from public, anon, authenticated;
grant execute on function private.can_read_private_details(uuid) to authenticated;

comment on function private.can_read_private_details(uuid) is
  'Confirmed, non-banned owner while OPEN/ASSIGNED/PICKED_UP/IN_TRANSIT; selected courier only during ASSIGNED/PICKED_UP/IN_TRANSIT. No terminal recipient access.';
comment on table public.delivery_private_details is
  'Recipient details retained for integrity but unavailable via client SELECT to either participant after DELIVERED/CANCELLED.';

commit;
