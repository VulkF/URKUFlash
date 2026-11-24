-- URKUFlash MVP. Apply once with Supabase SQL Editor or `supabase db push`.
-- No service key is required by the mobile application.
begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.account_role as enum ('RESTAURANT', 'COURIER');
create type public.approval_status as enum ('PENDING', 'APPROVED', 'REJECTED');
create type public.transport_type as enum ('BICYCLE', 'MOTORCYCLE', 'CAR', 'WALK');
create type public.availability_status as enum ('AVAILABLE', 'UNAVAILABLE');
create type public.delivery_status as enum ('OPEN', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED');
create type public.application_status as enum ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  role public.account_role not null,
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  phone text not null check (length(btrim(phone)) between 7 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurant_profiles (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  business_name text not null check (length(btrim(business_name)) between 2 and 120),
  address text not null check (length(btrim(address)) between 5 and 500),
  ruc text check (ruc is null or ruc ~ '^[0-9]{13}$'),
  description text check (length(description) <= 1000),
  approval_status public.approval_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.courier_profiles (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  transport public.transport_type not null,
  sector text not null check (length(btrim(sector)) between 2 and 120),
  availability public.availability_status not null default 'UNAVAILABLE',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurant_profiles(user_id) on delete restrict,
  title text not null check (length(btrim(title)) between 2 and 160),
  pickup_address text not null check (length(btrim(pickup_address)) between 5 and 500),
  destination_sector text not null check (length(btrim(destination_sector)) between 2 and 120),
  description text check (length(description) <= 1000),
  fee_cents integer not null check (fee_cents between 1 and 10000000),
  pickup_at timestamptz,
  status public.delivery_status not null default 'OPEN',
  assigned_courier_id uuid references public.courier_profiles(user_id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_assignment_consistency check (
    (status = 'OPEN' and assigned_courier_id is null)
    or status = 'CANCELLED'
    or (status in ('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED') and assigned_courier_id is not null)
  )
);

create table public.delivery_private_details (
  request_id uuid primary key references public.delivery_requests(id) on delete restrict,
  delivery_address text not null check (length(btrim(delivery_address)) between 5 and 500),
  reference_notes text check (length(reference_notes) <= 1000),
  created_at timestamptz not null default now()
);

create table public.delivery_applications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.delivery_requests(id) on delete restrict,
  courier_id uuid not null references public.courier_profiles(user_id) on delete restrict,
  status public.application_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint one_application_per_courier unique (request_id, courier_id)
);

create table public.delivery_status_history (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.delivery_requests(id) on delete restrict,
  from_status public.delivery_status,
  to_status public.delivery_status not null,
  actor_id uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- Database-level protection in addition to transactional checks.
create unique index one_active_delivery_per_courier on public.delivery_requests(assigned_courier_id)
  where status in ('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT');
create unique index one_accepted_application_per_delivery on public.delivery_applications(request_id)
  where status = 'ACCEPTED';
create index delivery_requests_restaurant_date on public.delivery_requests(restaurant_id, created_at desc);
create index delivery_requests_open_date on public.delivery_requests(created_at desc) where status = 'OPEN';
create index delivery_requests_courier_date on public.delivery_requests(assigned_courier_id, created_at desc);
create index delivery_applications_courier_date on public.delivery_applications(courier_id, created_at desc);
create index delivery_applications_request on public.delivery_applications(request_id, status);
create index delivery_status_history_request_date on public.delivery_status_history(request_id, created_at);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger restaurant_profiles_updated_at before update on public.restaurant_profiles
  for each row execute function private.touch_updated_at();
create trigger courier_profiles_updated_at before update on public.courier_profiles
  for each row execute function private.touch_updated_at();
create trigger delivery_requests_updated_at before update on public.delivery_requests
  for each row execute function private.touch_updated_at();
create trigger delivery_applications_updated_at before update on public.delivery_applications
  for each row execute function private.touch_updated_at();

create function private.reapprove_commercial_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.business_name is distinct from old.business_name
    or new.address is distinct from old.address
    or new.ruc is distinct from old.ruc then
    new.approval_status := 'PENDING';
  end if;
  return new;
end;
$$;
create trigger restaurant_identity_changed before update on public.restaurant_profiles
  for each row execute function private.reapprove_commercial_identity();

create function private.guard_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role then
    raise exception 'El tipo de cuenta no se puede modificar.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger profile_role_immutable before update on public.profiles
  for each row execute function private.guard_profile_role();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role public.account_role;
  v_metadata jsonb := new.raw_user_meta_data;
begin
  -- Metadata is untrusted. Only the two operational roles are accepted.
  if v_metadata->>'role' not in ('RESTAURANT', 'COURIER') or v_metadata->>'role' is null then
    raise exception 'Selecciona un tipo de cuenta válido.' using errcode = '23514';
  end if;
  v_role := (v_metadata->>'role')::public.account_role;
  insert into public.profiles(id, role, full_name, phone)
  values(new.id, v_role, btrim(v_metadata->>'full_name'), btrim(v_metadata->>'phone'));
  if v_role = 'RESTAURANT' then
    insert into public.restaurant_profiles(user_id, business_name, address, ruc, description, approval_status)
    values(new.id, btrim(v_metadata->>'business_name'), btrim(v_metadata->>'address'),
      nullif(btrim(v_metadata->>'ruc'), ''), nullif(btrim(v_metadata->>'description'), ''), 'PENDING');
  else
    insert into public.courier_profiles(user_id, transport, sector, availability)
    values(new.id, (v_metadata->>'transport')::public.transport_type,
      btrim(v_metadata->>'sector'), 'UNAVAILABLE');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.confirmed_user_id() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null or not exists (
    select 1 from auth.users u where u.id = v_user and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
  ) then
    raise exception 'Inicia sesión y confirma tu correo electrónico.' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

-- Boolean helpers avoid policy recursion while checking real database identity.
create function private.can_read_request(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.delivery_requests d
    join auth.users u on u.id = auth.uid() and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
    where d.id = p_request_id and (
      d.restaurant_id = auth.uid() or d.assigned_courier_id = auth.uid()
      or exists (select 1 from public.delivery_applications a where a.request_id = d.id and a.courier_id = auth.uid())
      or (d.status = 'OPEN' and exists(select 1 from public.courier_profiles c where c.user_id = auth.uid()))
    )
  );
$$;

create function private.owns_request(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.delivery_requests d where d.id = p_request_id and d.restaurant_id = auth.uid());
$$;

create function private.can_read_private_details(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.delivery_requests d
  join auth.users u on u.id = auth.uid() and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until <= now())
  where d.id = p_request_id and (
    d.restaurant_id = auth.uid()
    or (d.assigned_courier_id = auth.uid() and d.status in ('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'))
  ));
$$;

create function private.is_delivery_participant(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.delivery_requests d where d.id = p_request_id
    and (d.restaurant_id = auth.uid() or d.assigned_courier_id = auth.uid()));
$$;

alter table public.profiles enable row level security;
alter table public.restaurant_profiles enable row level security;
alter table public.courier_profiles enable row level security;
alter table public.delivery_requests enable row level security;
alter table public.delivery_private_details enable row level security;
alter table public.delivery_applications enable row level security;
alter table public.delivery_status_history enable row level security;

create policy profiles_read_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy restaurant_profiles_read_self on public.restaurant_profiles for select to authenticated using (user_id = (select auth.uid()));
create policy courier_profiles_read_self on public.courier_profiles for select to authenticated using (user_id = (select auth.uid()));
create policy delivery_requests_read on public.delivery_requests for select to authenticated using (private.can_read_request(id));
create policy delivery_private_details_read on public.delivery_private_details for select to authenticated
  using (private.can_read_private_details(request_id));
create policy delivery_applications_read on public.delivery_applications for select to authenticated
  using (courier_id = (select auth.uid()) or private.owns_request(request_id));
create policy delivery_status_history_read on public.delivery_status_history for select to authenticated
  using (private.is_delivery_participant(request_id));

-- No client INSERT/UPDATE/DELETE policies or privileges: mutations use checked RPCs.
revoke all on public.profiles, public.restaurant_profiles, public.courier_profiles,
  public.delivery_requests, public.delivery_private_details, public.delivery_applications,
  public.delivery_status_history from anon, authenticated;
grant select on public.profiles, public.restaurant_profiles, public.courier_profiles,
  public.delivery_requests, public.delivery_private_details, public.delivery_applications,
  public.delivery_status_history to authenticated;

create function public.create_delivery_request(
  p_title text, p_pickup_address text, p_destination_sector text, p_delivery_address text,
  p_reference_notes text, p_description text, p_fee_cents integer, p_pickup_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_id uuid;
begin
  -- Lock approval while publishing, so concurrent identity edits cannot bypass reapproval.
  perform 1 from public.restaurant_profiles r where r.user_id = v_user and r.approval_status = 'APPROVED' for update;
  if not found then
    raise exception 'Tu establecimiento necesita aprobación administrativa para publicar.' using errcode = '42501';
  end if;
  insert into public.delivery_requests(restaurant_id, title, pickup_address, destination_sector, description, fee_cents, pickup_at)
  values(v_user, btrim(p_title), btrim(p_pickup_address), btrim(p_destination_sector), nullif(btrim(p_description), ''), p_fee_cents, p_pickup_at)
  returning id into v_id;
  insert into public.delivery_private_details(request_id, delivery_address, reference_notes)
  values(v_id, btrim(p_delivery_address), nullif(btrim(p_reference_notes), ''));
  insert into public.delivery_status_history(request_id, from_status, to_status, actor_id)
  values(v_id, null, 'OPEN', v_user);
  return v_id;
end;
$$;

create function public.apply_to_delivery(p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request public.delivery_requests; v_id uuid;
begin
  select * into v_request from public.delivery_requests where id = p_request_id for update;
  if not found or v_request.status <> 'OPEN' then
    raise exception 'La solicitud ya no está disponible.' using errcode = '23514';
  end if;
  perform 1 from public.courier_profiles where user_id = v_user and availability = 'AVAILABLE' for update;
  if not found then
    raise exception 'Activa tu disponibilidad para postularte.' using errcode = '42501';
  end if;
  if exists(select 1 from public.delivery_requests where assigned_courier_id = v_user and status in ('ASSIGNED','PICKED_UP','IN_TRANSIT')) then
    raise exception 'Completa tu entrega activa antes de postularte.' using errcode = '23514';
  end if;
  if exists(select 1 from public.delivery_applications where request_id = p_request_id and courier_id = v_user) then
    raise exception 'Ya registraste una postulación para esta solicitud.' using errcode = '23505';
  end if;
  insert into public.delivery_applications(request_id, courier_id) values(p_request_id, v_user) returning id into v_id;
  return v_id;
end;
$$;

create function public.withdraw_application(p_application_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request_id uuid; v_request public.delivery_requests;
begin
  select request_id into v_request_id from public.delivery_applications where id = p_application_id and courier_id = v_user;
  if not found then raise exception 'No puedes retirar esta postulación.' using errcode = '42501'; end if;
  select * into v_request from public.delivery_requests where id = v_request_id for update;
  if v_request.status <> 'OPEN' then raise exception 'La solicitud ya no admite retiros.' using errcode = '23514'; end if;
  update public.delivery_applications set status = 'WITHDRAWN'
    where id = p_application_id and courier_id = v_user and status = 'PENDING';
  if not found then raise exception 'Solo puedes retirar una postulación pendiente.' using errcode = '23514'; end if;
  return p_application_id;
end;
$$;

create function public.select_courier(p_application_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.confirmed_user_id();
  v_application public.delivery_applications;
  v_request public.delivery_requests;
begin
  select * into v_application from public.delivery_applications where id = p_application_id;
  if not found then raise exception 'La postulación no existe.' using errcode = '23514'; end if;
  -- Global lock order: request first, courier second. All competing selectors serialize.
  select * into v_request from public.delivery_requests where id = v_application.request_id for update;
  if v_request.restaurant_id <> v_user then raise exception 'Solo el restaurante propietario puede seleccionar.' using errcode = '42501'; end if;
  if v_request.status <> 'OPEN' then raise exception 'Esta solicitud ya fue asignada o cancelada.' using errcode = '23514'; end if;
  select * into v_application from public.delivery_applications where id = p_application_id;
  if v_application.status <> 'PENDING' then raise exception 'La postulación ya no está pendiente.' using errcode = '23514'; end if;
  perform 1 from public.courier_profiles c join auth.users u on u.id = c.user_id
    where c.user_id = v_application.courier_id and c.availability = 'AVAILABLE'
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until <= now()) for update of c;
  if not found then raise exception 'El repartidor ya no está disponible.' using errcode = '23514'; end if;
  if exists(select 1 from public.delivery_requests d where d.assigned_courier_id = v_application.courier_id
    and d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT')) then
    raise exception 'El repartidor ya tiene una entrega activa.' using errcode = '23514';
  end if;
  update public.delivery_requests set status = 'ASSIGNED', assigned_courier_id = v_application.courier_id where id = v_request.id;
  update public.delivery_applications set status = case when id = p_application_id then 'ACCEPTED'::public.application_status else 'REJECTED'::public.application_status end
    where request_id = v_request.id and status = 'PENDING';
  insert into public.delivery_status_history(request_id, from_status, to_status, actor_id)
    values(v_request.id, 'OPEN', 'ASSIGNED', v_user);
  return v_request.id;
end;
$$;

create function public.cancel_delivery(p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request public.delivery_requests;
begin
  select * into v_request from public.delivery_requests where id = p_request_id for update;
  if not found or v_request.restaurant_id <> v_user then raise exception 'No puedes cancelar esta solicitud.' using errcode = '42501'; end if;
  if v_request.status not in ('OPEN','ASSIGNED') then
    raise exception 'Solo puedes cancelar antes de la recogida.' using errcode = '23514';
  end if;
  update public.delivery_requests set status = 'CANCELLED' where id = p_request_id;
  update public.delivery_applications set status = 'CANCELLED' where request_id = p_request_id and status in ('PENDING','ACCEPTED');
  insert into public.delivery_status_history(request_id, from_status, to_status, actor_id)
    values(p_request_id, v_request.status, 'CANCELLED', v_user);
  return p_request_id;
end;
$$;

create function public.advance_delivery(p_request_id uuid, p_next_status public.delivery_status) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request public.delivery_requests;
begin
  select * into v_request from public.delivery_requests where id = p_request_id for update;
  if not found or v_request.assigned_courier_id is distinct from v_user then
    raise exception 'Solo el repartidor seleccionado puede avanzar la entrega.' using errcode = '42501';
  end if;
  if p_next_status is null or not (
    (v_request.status = 'ASSIGNED' and p_next_status = 'PICKED_UP') or
    (v_request.status = 'PICKED_UP' and p_next_status = 'IN_TRANSIT') or
    (v_request.status = 'IN_TRANSIT' and p_next_status = 'DELIVERED')
  ) then raise exception 'La transición de estado no está permitida.' using errcode = '23514'; end if;
  update public.delivery_requests set status = p_next_status where id = p_request_id;
  insert into public.delivery_status_history(request_id, from_status, to_status, actor_id)
    values(p_request_id, v_request.status, p_next_status, v_user);
  return p_request_id;
end;
$$;

create function public.set_availability(p_available boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_available is null then raise exception 'Selecciona una disponibilidad válida.' using errcode = '23514'; end if;
  update public.courier_profiles set availability = case when p_available then 'AVAILABLE'::public.availability_status else 'UNAVAILABLE'::public.availability_status end
    where user_id = v_user;
  if not found then raise exception 'Esta función es exclusiva para repartidores.' using errcode = '42501'; end if;
end;
$$;

create function public.update_my_profile(
  p_full_name text, p_phone text, p_business_name text default null, p_address text default null,
  p_ruc text default null, p_description text default null, p_transport public.transport_type default null,
  p_sector text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_role public.account_role;
begin
  update public.profiles set full_name = btrim(p_full_name), phone = btrim(p_phone)
    where id = v_user returning role into v_role;
  if not found then raise exception 'No se encontró tu perfil.' using errcode = '42501'; end if;
  if v_role = 'RESTAURANT' then
    update public.restaurant_profiles set business_name = btrim(p_business_name), address = btrim(p_address),
      ruc = nullif(btrim(p_ruc), ''), description = nullif(btrim(p_description), '') where user_id = v_user;
  else
    update public.courier_profiles set transport = p_transport, sector = btrim(p_sector) where user_id = v_user;
  end if;
end;
$$;

-- Deliberate projection: profiles and phone numbers are not globally readable.
create function public.get_operational_profile(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_result jsonb; v_contact boolean;
begin
  if p_user_id <> v_user and not exists (
    select 1 from public.delivery_requests d where
      (d.restaurant_id = p_user_id and (
        (d.status = 'OPEN' and exists(select 1 from public.courier_profiles where user_id = v_user))
        or d.assigned_courier_id = v_user
        or exists(select 1 from public.delivery_applications a where a.request_id = d.id and a.courier_id = v_user)
      ))
      or (d.restaurant_id = v_user and (
        d.assigned_courier_id = p_user_id
        or exists(select 1 from public.delivery_applications a where a.request_id = d.id and a.courier_id = p_user_id)
      ))
  ) then raise exception 'No tienes acceso a este perfil operativo.' using errcode = '42501'; end if;
  v_contact := p_user_id = v_user or exists(
    select 1 from public.delivery_requests d where d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') and (
      (d.restaurant_id = v_user and d.assigned_courier_id = p_user_id)
      or (d.restaurant_id = p_user_id and d.assigned_courier_id = v_user)
    )
  );
  select jsonb_build_object('user_id', p.id, 'role', p.role,
    'full_name', case when p.role = 'COURIER' or p.id = v_user then p.full_name else null end,
    'business_name', r.business_name, 'transport', c.transport, 'sector', c.sector,
    'phone', case when v_contact then p.phone else null end)
    into v_result from public.profiles p
    left join public.restaurant_profiles r on r.user_id = p.id
    left join public.courier_profiles c on c.user_id = p.id where p.id = p_user_id;
  return v_result;
end;
$$;

-- PostgreSQL grants EXECUTE to PUBLIC by default. Revoke it for every app function.
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_read_request(uuid), private.owns_request(uuid),
  private.can_read_private_details(uuid), private.is_delivery_participant(uuid) to authenticated;
revoke all on function public.create_delivery_request(text,text,text,text,text,text,integer,timestamptz),
  public.apply_to_delivery(uuid), public.withdraw_application(uuid), public.select_courier(uuid),
  public.cancel_delivery(uuid), public.advance_delivery(uuid,public.delivery_status), public.set_availability(boolean),
  public.update_my_profile(text,text,text,text,text,text,public.transport_type,text), public.get_operational_profile(uuid)
  from public, anon, authenticated;
grant execute on function public.create_delivery_request(text,text,text,text,text,text,integer,timestamptz),
  public.apply_to_delivery(uuid), public.withdraw_application(uuid), public.select_courier(uuid),
  public.cancel_delivery(uuid), public.advance_delivery(uuid,public.delivery_status), public.set_availability(boolean),
  public.update_my_profile(text,text,text,text,text,text,public.transport_type,text), public.get_operational_profile(uuid)
  to authenticated;

-- Only public workflow tables participate in Realtime; never recipient details or contacts.
do $$ begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.delivery_requests;
    alter publication supabase_realtime add table public.delivery_applications;
    alter publication supabase_realtime add table public.delivery_status_history;
  end if;
end $$;

comment on column public.delivery_requests.fee_cents is 'USD cents; informative external payment, not an app balance.';
comment on table public.delivery_private_details is 'Recipient address: owner and assigned courier during active delivery only.';
comment on function public.select_courier(uuid) is 'Owner-confirmed selection, transactionally locks request then courier; never automatic.';

commit;
