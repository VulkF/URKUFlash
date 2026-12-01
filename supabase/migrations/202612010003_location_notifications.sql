-- V1.3 additive migration. Apply only after 001/002 and explicit deployment approval.
-- V1 RPC signatures and data remain intact. No remote execution is performed here.
begin;

alter table public.restaurant_profiles
  add column latitude double precision,
  add column longitude double precision,
  add column location_accuracy_m double precision,
  add column location_updated_at timestamptz,
  add constraint restaurant_location_pair check ((latitude is null) = (longitude is null)
    and (latitude is null or (latitude between -90 and 90 and longitude between -180 and 180))),
  add constraint restaurant_location_accuracy check (location_accuracy_m is null or (latitude is not null and location_accuracy_m between 0 and 10000));
alter table public.delivery_requests
  add column pickup_latitude double precision,
  add column pickup_longitude double precision,
  add column pickup_accuracy_m double precision,
  add column pickup_location_updated_at timestamptz,
  add column pickup_captured_at timestamptz,
  add constraint pickup_location_accuracy check (pickup_accuracy_m is null or (pickup_latitude is not null and pickup_accuracy_m between 0 and 10000)),
  add constraint pickup_location_pair check ((pickup_latitude is null) = (pickup_longitude is null)
    and (pickup_latitude is null or (pickup_latitude between -90 and 90 and pickup_longitude between -180 and 180)));
alter table public.delivery_private_details
  add column delivery_latitude double precision,
  add column delivery_longitude double precision,
  add column delivery_accuracy_m double precision,
  add column delivery_location_updated_at timestamptz,
  add column delivery_captured_at timestamptz,
  add constraint delivery_location_accuracy check (delivery_accuracy_m is null or (delivery_latitude is not null and delivery_accuracy_m between 0 and 10000)),
  add constraint delivery_location_pair check ((delivery_latitude is null) = (delivery_longitude is null)
    and (delivery_latitude is null or (delivery_latitude between -90 and 90 and delivery_longitude between -180 and 180)));

create table public.courier_location_preferences (
  courier_id uuid primary key references public.courier_profiles(user_id) on delete restrict,
  share_for_applications boolean not null default false,
  share_during_delivery boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.courier_locations (
  courier_id uuid primary key references public.courier_profiles(user_id) on delete restrict,
  request_id uuid references public.delivery_requests(id) on delete restrict,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy_m double precision check (accuracy_m between 0 and 10000),
  captured_at timestamptz not null,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index courier_locations_expiry on public.courier_locations(expires_at);
create index courier_locations_request on public.courier_locations(request_id) where request_id is not null;

create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  in_app_enabled boolean not null default true,
  push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  type text not null check (type in ('NEW_DELIVERY_REQUEST','NEW_APPLICATION','COURIER_SELECTED','APPLICATION_REJECTED',
    'ORDER_PICKED_UP','ORDER_IN_TRANSIT','ORDER_DELIVERED','ORDER_CANCELLED')),
  title text not null,
  body text not null,
  request_id uuid not null references public.delivery_requests(id) on delete restrict,
  application_id uuid references public.delivery_applications(id) on delete restrict,
  event_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(user_id,event_key)
);
create index notifications_user_date on public.notifications(user_id,created_at desc);
create index notifications_unread on public.notifications(user_id,created_at desc) where read_at is null;
create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  installation_id uuid not null unique,
  expo_push_token text unique check (expo_push_token is null or expo_push_token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,255}\]$'),
  platform text not null default 'android' check (platform = 'android'),
  enabled boolean not null default true,
  session_id uuid,
  binding_id uuid not null default gen_random_uuid(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  check (not enabled or (expo_push_token is not null and session_id is not null))
);
create index push_devices_user on public.push_devices(user_id) where enabled;
create table private.push_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications(id) on delete restrict,
  device_id uuid not null references public.push_devices(id) on delete restrict,
  status text not null default 'PENDING' check (status in ('PENDING','PROCESSING','RETRY','TICKETED','DELIVERED','FAILED','CANCELLED')),
  available_at timestamptz not null default now(),
  attempts integer not null default 0,
  send_attempts integer not null default 0,
  receipt_attempts integer not null default 0,
  ticket_id text,
  lease_owner uuid,
  lease_until timestamptz,
  target_binding_id uuid,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(notification_id,device_id)
);
create index push_outbox_pending on private.push_outbox(available_at,created_at)
  where status in ('PENDING','PROCESSING','RETRY','TICKETED');
create table private.push_configuration (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into private.push_configuration(singleton,enabled) values(true,false);
alter table private.push_configuration enable row level security;
revoke all on private.push_configuration from public,anon,authenticated;
alter table private.push_outbox enable row level security;
revoke all on private.push_outbox from public,anon,authenticated;

alter table public.courier_location_preferences enable row level security;
alter table public.courier_locations enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
alter table public.push_devices enable row level security;
create policy courier_location_preferences_self on public.courier_location_preferences for select to authenticated using (courier_id = (select auth.uid()));
create policy courier_locations_self on public.courier_locations for select to authenticated
  using (courier_id = (select auth.uid()) and expires_at > now());
create policy notification_preferences_self on public.notification_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_self on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy push_devices_self on public.push_devices for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.courier_location_preferences,public.courier_locations,public.notification_preferences,public.notifications,public.push_devices from public,anon,authenticated;
grant select on public.courier_location_preferences,public.courier_locations,public.notification_preferences,public.notifications,public.push_devices to authenticated;

insert into public.notification_preferences(user_id) select id from public.profiles;
insert into public.courier_location_preferences(courier_id) select user_id from public.courier_profiles;
create function private.initialize_notification_preferences() returns trigger
language plpgsql security definer set search_path = '' as $$ begin
  insert into public.notification_preferences(user_id) values(new.id) on conflict do nothing;
  return new;
end $$;
create trigger urkuflash_notification_preferences after insert on public.profiles
  for each row execute function private.initialize_notification_preferences();
create function private.initialize_location_preferences() returns trigger
language plpgsql security definer set search_path = '' as $$ begin
  insert into public.courier_location_preferences(courier_id) values(new.user_id) on conflict do nothing;
  return new;
end $$;
create trigger urkuflash_location_preferences after insert on public.courier_profiles
  for each row execute function private.initialize_location_preferences();

create function private.validate_location(p_latitude double precision,p_longitude double precision,p_accuracy_m double precision default null) returns void
language plpgsql immutable set search_path = '' as $$ begin
  if (p_latitude is null) <> (p_longitude is null)
    or (p_latitude is not null and not (p_latitude between -90 and 90 and p_longitude between -180 and 180))
    or (p_accuracy_m is not null and (p_latitude is null or not (p_accuracy_m between 0 and 10000))) then
    raise exception 'Ingresa coordenadas y precisión válidas.' using errcode = '23514';
  end if;
end $$;
create function private.haversine_m(p_lat1 double precision,p_lon1 double precision,p_lat2 double precision,p_lon2 double precision) returns double precision
language sql immutable strict set search_path = '' as $$
  select 6371000.0 * 2 * asin(sqrt(least(1.0,greatest(0.0,
    power(sin(radians(p_lat2-p_lat1)/2),2) + cos(radians(p_lat1))*cos(radians(p_lat2))*power(sin(radians(p_lon2-p_lon1)/2),2)))));
$$;
create function private.clear_location_after_address_change() returns trigger
language plpgsql set search_path = '' as $$ begin
  if new.address is distinct from old.address then
    new.latitude := null; new.longitude := null; new.location_accuracy_m := null; new.location_updated_at := null;
  end if;
  return new;
end $$;
create trigger restaurant_location_address_changed before update on public.restaurant_profiles
  for each row execute function private.clear_location_after_address_change();

create function public.set_restaurant_location(p_expected_user_id uuid,p_latitude double precision,p_longitude double precision,p_accuracy_m double precision default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  perform private.validate_location(p_latitude,p_longitude,p_accuracy_m);
  update public.restaurant_profiles set latitude=p_latitude,longitude=p_longitude,location_accuracy_m=p_accuracy_m,
    location_updated_at=case when p_latitude is null then null else now() end where user_id=v_user;
  if not found then raise exception 'Esta función es exclusiva para restaurantes.' using errcode='42501'; end if;
end $$;
create function public.create_delivery_request_v13(
  p_expected_user_id uuid,p_title text,p_pickup_address text,p_destination_sector text,p_delivery_address text,
  p_reference_notes text,p_description text,p_fee_cents integer,p_pickup_at timestamptz default null,
  p_pickup_latitude double precision default null,p_pickup_longitude double precision default null,
  p_delivery_latitude double precision default null,p_delivery_longitude double precision default null,
  p_pickup_accuracy_m double precision default null,p_delivery_accuracy_m double precision default null,
  p_pickup_captured_at timestamptz default null,p_delivery_captured_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  perform private.validate_location(p_pickup_latitude,p_pickup_longitude,p_pickup_accuracy_m);
  perform private.validate_location(p_delivery_latitude,p_delivery_longitude,p_delivery_accuracy_m);
  if (p_pickup_captured_at is not null and (not isfinite(p_pickup_captured_at) or p_pickup_latitude is null or p_pickup_captured_at>clock_timestamp()+interval '30 seconds'))
    or (p_delivery_captured_at is not null and (not isfinite(p_delivery_captured_at) or p_delivery_latitude is null or p_delivery_captured_at>clock_timestamp()+interval '30 seconds')) then
    raise exception 'La fecha de captura de la ubicación no es válida.' using errcode='23514';
  end if;
  v_id := public.create_delivery_request(p_title,p_pickup_address,p_destination_sector,p_delivery_address,
    p_reference_notes,p_description,p_fee_cents,p_pickup_at);
  update public.delivery_requests set pickup_latitude=p_pickup_latitude,pickup_longitude=p_pickup_longitude,pickup_accuracy_m=p_pickup_accuracy_m,
    pickup_location_updated_at=case when p_pickup_latitude is not null then now() end,
    pickup_captured_at=case when p_pickup_latitude is not null then coalesce(p_pickup_captured_at,now()) end where id=v_id;
  update public.delivery_private_details set delivery_latitude=p_delivery_latitude,delivery_longitude=p_delivery_longitude,delivery_accuracy_m=p_delivery_accuracy_m,
    delivery_location_updated_at=case when p_delivery_latitude is not null then now() end,
    delivery_captured_at=case when p_delivery_latitude is not null then coalesce(p_delivery_captured_at,now()) end where request_id=v_id;
  return v_id;
end $$;
create function public.set_courier_location_preferences(p_expected_user_id uuid,p_share_for_applications boolean,p_share_during_delivery boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  if p_share_for_applications is null or p_share_during_delivery is null then raise exception 'Selecciona preferencias válidas.' using errcode='23514'; end if;
  perform 1 from public.courier_profiles where user_id=v_user for update;
  if not found then raise exception 'Esta función es exclusiva para repartidores.' using errcode='42501'; end if;
  insert into public.courier_location_preferences(courier_id,share_for_applications,share_during_delivery)
    values(v_user,p_share_for_applications,p_share_during_delivery)
    on conflict(courier_id) do update set share_for_applications=excluded.share_for_applications,share_during_delivery=excluded.share_during_delivery,updated_at=now();
  delete from public.courier_locations where courier_id=v_user
    and ((request_id is null and not p_share_for_applications) or (request_id is not null and not p_share_during_delivery));
end $$;
create function public.publish_courier_location(p_expected_user_id uuid,p_latitude double precision,p_longitude double precision,
  p_accuracy_m double precision default null,p_captured_at timestamptz default null,p_request_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_captured timestamptz := coalesce(p_captured_at,clock_timestamp()); v_courier public.courier_profiles; v_preferences public.courier_location_preferences;
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió. Vuelve a obtener tu ubicación.' using errcode='42501'; end if;
  perform private.validate_location(p_latitude,p_longitude,p_accuracy_m);
  if p_latitude is null or v_captured < clock_timestamp()-interval '120 seconds' or v_captured > clock_timestamp()+interval '30 seconds' then
    raise exception 'La ubicación es antigua o no está disponible.' using errcode='23514';
  end if;
  if p_request_id is not null then
    perform 1 from public.delivery_requests where id=p_request_id and assigned_courier_id=v_user and status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') for update;
    if not found then raise exception 'Solo puedes compartir una entrega activa asignada a tu cuenta.' using errcode='42501'; end if;
  end if;
  select * into v_courier from public.courier_profiles where user_id=v_user for update;
  if not found then raise exception 'Esta función es exclusiva para repartidores.' using errcode='42501'; end if;
  select * into v_preferences from public.courier_location_preferences where courier_id=v_user;
  if p_request_id is null then
    if not coalesce(v_preferences.share_for_applications,false) or v_courier.availability <> 'AVAILABLE'
      or exists(select 1 from public.delivery_requests where assigned_courier_id=v_user and status in ('ASSIGNED','PICKED_UP','IN_TRANSIT')) then
      raise exception 'Activa tu consentimiento para compartir distancia y tu disponibilidad.' using errcode='42501';
    end if;
  elsif not coalesce(v_preferences.share_during_delivery,false) then
    raise exception 'Activa el consentimiento para compartir esta entrega.' using errcode='42501';
  end if;
  insert into public.courier_locations(courier_id,request_id,latitude,longitude,accuracy_m,captured_at,updated_at,expires_at)
    values(v_user,p_request_id,p_latitude,p_longitude,p_accuracy_m,v_captured,clock_timestamp(),least(v_captured,clock_timestamp())+interval '120 seconds')
    on conflict(courier_id) do update set request_id=excluded.request_id,latitude=excluded.latitude,longitude=excluded.longitude,
      accuracy_m=excluded.accuracy_m,captured_at=excluded.captured_at,updated_at=excluded.updated_at,expires_at=excluded.expires_at
    where public.courier_locations.captured_at <= excluded.captured_at;
end $$;
create function public.clear_my_courier_location(p_expected_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  delete from public.courier_locations where courier_id=v_user;
end $$;
create function private.revoke_terminal_location() returns trigger
language plpgsql security definer set search_path = '' as $$ begin
  if new.status in ('DELIVERED','CANCELLED') then delete from public.courier_locations where request_id=new.id; end if;
  return new;
end $$;
create trigger delivery_location_terminal after update of status on public.delivery_requests
  for each row when (old.status is distinct from new.status) execute function private.revoke_terminal_location();
create function private.revoke_unavailable_location() returns trigger
language plpgsql security definer set search_path = '' as $$ begin
  if new.availability='UNAVAILABLE' then delete from public.courier_locations where courier_id=new.user_id and request_id is null; end if;
  return new;
end $$;
create trigger courier_location_unavailable after update of availability on public.courier_profiles
  for each row execute function private.revoke_unavailable_location();
create function public.get_delivery_tracking(p_request_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request public.delivery_requests; v_result jsonb;
begin
  select * into v_request from public.delivery_requests where id=p_request_id;
  if not found or (v_request.restaurant_id <> v_user and v_request.assigned_courier_id is distinct from v_user) then
    raise exception 'No tienes acceso al seguimiento de esta solicitud.' using errcode='42501';
  end if;
  if v_request.status not in ('ASSIGNED','PICKED_UP','IN_TRANSIT') then return null; end if;
  select jsonb_build_object('request_id',l.request_id,'courier_id',l.courier_id,'latitude',l.latitude,'longitude',l.longitude,
    'accuracy_m',l.accuracy_m,'captured_at',l.captured_at,'updated_at',l.updated_at,'expires_at',l.expires_at,
    'age_seconds',greatest(0,floor(extract(epoch from (now()-l.captured_at)))::integer)) into v_result
    from public.courier_locations l join public.courier_location_preferences p on p.courier_id=l.courier_id
    join auth.users u on u.id=l.courier_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
    where l.request_id=p_request_id and l.courier_id=v_request.assigned_courier_id and l.expires_at>now() and p.share_during_delivery;
  return v_result;
end $$;
create function public.get_applicant_distances(p_request_id uuid)
returns table(application_id uuid,courier_id uuid,distance_m integer,location_age_seconds integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_request public.delivery_requests;
begin
  select * into v_request from public.delivery_requests where id=p_request_id;
  if not found or v_request.restaurant_id <> v_user then raise exception 'Solo el propietario puede consultar las distancias.' using errcode='42501'; end if;
  if v_request.status <> 'OPEN' then return; end if;
  return query select a.id,a.courier_id,
    (round(private.haversine_m(v_request.pickup_latitude,v_request.pickup_longitude,l.latitude,l.longitude)/100)*100)::integer,
    (floor(greatest(0,extract(epoch from (now()-l.captured_at)))/10)*10)::integer
  from public.delivery_applications a
  left join public.courier_location_preferences p on p.courier_id=a.courier_id and p.share_for_applications
  left join public.courier_profiles c on c.user_id=a.courier_id and c.availability='AVAILABLE'
  left join auth.users u on u.id=a.courier_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
  left join public.courier_locations l on l.courier_id=a.courier_id and l.request_id is null and l.expires_at>now()
    and p.share_for_applications and c.user_id is not null and u.id is not null and not exists(select 1 from public.delivery_requests d where d.assigned_courier_id=a.courier_id and d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT'))
  where a.request_id=p_request_id and a.status='PENDING';
end $$;

-- Generic copy is defined server-side. Private addresses/coordinates/phones never
-- enter a notification or provider payload. Canonical records are always kept;
-- preferences control presentation and push, not deletion of existing history.
create function private.emit_notification(p_user_id uuid,p_type text,p_request_id uuid,p_event_key text,p_application_id uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_title text; v_body text;
begin
  if not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null and (banned_until is null or banned_until<=now())) then return; end if;
  case p_type
    when 'NEW_DELIVERY_REQUEST' then v_title:='Nueva solicitud disponible'; v_body:='Hay una nueva entrega para revisar en URKUFlash.';
    when 'NEW_APPLICATION' then v_title:='Nueva postulación'; v_body:='Un repartidor se ha postulado a una de tus solicitudes.';
    when 'COURIER_SELECTED' then v_title:='Tienes una entrega asignada'; v_body:='Un establecimiento te seleccionó. Abre la solicitud para continuar.';
    when 'APPLICATION_REJECTED' then v_title:='Postulación actualizada'; v_body:='El establecimiento seleccionó a otro repartidor.';
    when 'ORDER_PICKED_UP' then v_title:='Pedido recogido'; v_body:='El repartidor confirmó la recogida del pedido.';
    when 'ORDER_IN_TRANSIT' then v_title:='Entrega en camino'; v_body:='El repartidor inició el recorrido.';
    when 'ORDER_DELIVERED' then v_title:='Entrega completada'; v_body:='El repartidor confirmó la entrega.';
    when 'ORDER_CANCELLED' then v_title:='Solicitud cancelada'; v_body:='La solicitud en la que participabas fue cancelada.';
    else raise exception 'Evento no permitido.' using errcode='23514';
  end case;
  insert into public.notifications(user_id,type,title,body,request_id,application_id,event_key)
    values(p_user_id,p_type,v_title,v_body,p_request_id,p_application_id,p_event_key)
    on conflict(user_id,event_key) do nothing returning id into v_id;
  if v_id is null then return; end if;
  insert into private.push_outbox(notification_id,device_id)
    select v_id,d.id from public.push_devices d join public.notification_preferences p on p.user_id=d.user_id and p.push_enabled
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id and (s.not_after is null or s.not_after>now())
    where d.user_id=p_user_id and d.enabled and d.expires_at>now()
      and exists(select 1 from private.push_configuration where enabled)
    on conflict(notification_id,device_id) do nothing;
end $$;
create function private.notify_application_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_request public.delivery_requests;
begin
  select * into v_request from public.delivery_requests where id=new.request_id;
  if tg_op='INSERT' then
    if new.status='PENDING' and v_request.status='OPEN' then
      perform private.emit_notification(v_request.restaurant_id,'NEW_APPLICATION',new.request_id,'application:'||new.id||':PENDING',new.id);
    end if;
  elsif old.status='PENDING' and new.status='ACCEPTED' and v_request.status='ASSIGNED' and v_request.assigned_courier_id=new.courier_id then
    perform private.emit_notification(new.courier_id,'COURIER_SELECTED',new.request_id,'application:'||new.id||':ACCEPTED',new.id);
  elsif old.status='PENDING' and new.status='REJECTED' and v_request.status='ASSIGNED' and v_request.assigned_courier_id<>new.courier_id then
    perform private.emit_notification(new.courier_id,'APPLICATION_REJECTED',new.request_id,'application:'||new.id||':REJECTED',new.id);
  end if;
  return new;
end $$;
create trigger application_notifications after insert or update of status on public.delivery_applications
  for each row execute function private.notify_application_event();
create function private.notify_delivery_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_request public.delivery_requests; v_recipient uuid; v_type text;
begin
  select * into v_request from public.delivery_requests where id=new.request_id;
  if v_request.status<>new.to_status then return new; end if;
  if new.from_status is null and new.to_status='OPEN' and new.actor_id=v_request.restaurant_id then
    for v_recipient in select c.user_id from public.courier_profiles c where c.availability='AVAILABLE'
      and not exists(select 1 from public.delivery_requests d where d.assigned_courier_id=c.user_id and d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT')) loop
      perform private.emit_notification(v_recipient,'NEW_DELIVERY_REQUEST',new.request_id,'delivery:'||new.request_id||':OPEN');
    end loop;
  elsif new.to_status='CANCELLED' and new.from_status in ('OPEN','ASSIGNED') and new.actor_id=v_request.restaurant_id then
    for v_recipient in select distinct a.courier_id from public.delivery_applications a where a.request_id=new.request_id and a.status='CANCELLED' loop
      perform private.emit_notification(v_recipient,'ORDER_CANCELLED',new.request_id,'delivery:'||new.request_id||':CANCELLED');
    end loop;
  elsif new.actor_id=v_request.assigned_courier_id then
    if new.from_status='ASSIGNED' and new.to_status='PICKED_UP' then v_type:='ORDER_PICKED_UP';
    elsif new.from_status='PICKED_UP' and new.to_status='IN_TRANSIT' then v_type:='ORDER_IN_TRANSIT';
    elsif new.from_status='IN_TRANSIT' and new.to_status='DELIVERED' then v_type:='ORDER_DELIVERED'; end if;
    if v_type is not null then perform private.emit_notification(v_request.restaurant_id,v_type,new.request_id,'delivery:'||new.request_id||':'||new.to_status); end if;
  end if;
  return new;
end $$;
create trigger delivery_notifications after insert on public.delivery_status_history
  for each row execute function private.notify_delivery_event();

create function public.mark_notifications_read(p_expected_user_id uuid,p_ids uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  if cardinality(p_ids)>500 then raise exception 'Actualiza hasta 500 notificaciones por vez.' using errcode='23514'; end if;
  update public.notifications set read_at=now() where user_id=v_user and read_at is null and (p_ids is null or id=any(p_ids));
end $$;
create function public.update_notification_preferences(p_expected_user_id uuid,p_in_app_enabled boolean,p_push_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  if p_in_app_enabled is null or p_push_enabled is null then raise exception 'Selecciona preferencias válidas.' using errcode='23514'; end if;
  insert into public.notification_preferences(user_id,in_app_enabled,push_enabled) values(v_user,p_in_app_enabled,p_push_enabled)
    on conflict(user_id) do update set in_app_enabled=excluded.in_app_enabled,push_enabled=excluded.push_enabled,updated_at=now();
  if not p_push_enabled then update public.push_devices set enabled=false,expo_push_token=null,session_id=null,binding_id=gen_random_uuid(),expires_at=now() where user_id=v_user; end if;
end $$;
create function public.register_push_device(p_expected_user_id uuid,p_installation_id uuid,p_expo_push_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id(); v_session uuid := nullif(auth.jwt()->>'session_id','')::uuid; v_id uuid;
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  if p_installation_id is null or p_expo_push_token is null or p_expo_push_token !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,255}\]$' then
    raise exception 'El registro del dispositivo no es válido.' using errcode='23514'; end if;
  if v_session is null or not exists(select 1 from auth.sessions where id=v_session and user_id=v_user and (not_after is null or not_after>now())) then
    raise exception 'El dispositivo necesita una sesión vigente.' using errcode='42501'; end if;
  if not exists(select 1 from public.notification_preferences where user_id=v_user and push_enabled) then
    raise exception 'Activa las notificaciones push para registrar este dispositivo.' using errcode='42501'; end if;
  if not exists(select 1 from private.push_configuration where enabled) then
    raise exception 'Las notificaciones push todavía no están habilitadas.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_expo_push_token,1));
  perform pg_advisory_xact_lock(hashtextextended(p_installation_id::text,0));
  update public.push_devices set enabled=false,expo_push_token=null,session_id=null,binding_id=gen_random_uuid(),expires_at=now()
    where expo_push_token=p_expo_push_token and installation_id<>p_installation_id;
  insert into public.push_devices(user_id,installation_id,expo_push_token,session_id,expires_at)
    values(v_user,p_installation_id,p_expo_push_token,v_session,now()+interval '15 minutes')
    on conflict(installation_id) do update set user_id=excluded.user_id,expo_push_token=excluded.expo_push_token,session_id=excluded.session_id,
      binding_id=case when public.push_devices.user_id is distinct from excluded.user_id or public.push_devices.expo_push_token is distinct from excluded.expo_push_token
        or public.push_devices.session_id is distinct from excluded.session_id then gen_random_uuid() else public.push_devices.binding_id end,
      enabled=true,expires_at=excluded.expires_at,last_seen_at=now() returning id into v_id;
  return v_id;
end $$;
create function public.unregister_push_device(p_expected_user_id uuid,p_installation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.confirmed_user_id();
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  update public.push_devices set enabled=false,expo_push_token=null,session_id=null,binding_id=gen_random_uuid(),expires_at=now() where user_id=v_user and installation_id=p_installation_id;
end $$;

create function private.notification_is_current(p_notification_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.notifications n join public.delivery_requests d on d.id=n.request_id
 where n.id=p_notification_id and case n.type
   when 'NEW_DELIVERY_REQUEST' then d.status='OPEN' and exists(select 1 from public.courier_profiles c where c.user_id=n.user_id and c.availability='AVAILABLE')
     and not exists(select 1 from public.delivery_requests x where x.assigned_courier_id=n.user_id and x.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT'))
   when 'NEW_APPLICATION' then d.status='OPEN' and d.restaurant_id=n.user_id and exists(select 1 from public.delivery_applications a where a.id=n.application_id and a.request_id=d.id and a.status='PENDING')
   when 'COURIER_SELECTED' then d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') and d.assigned_courier_id=n.user_id
   when 'APPLICATION_REJECTED' then d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') and exists(select 1 from public.delivery_applications a where a.id=n.application_id and a.courier_id=n.user_id and a.status='REJECTED')
   when 'ORDER_PICKED_UP' then d.status='PICKED_UP' and d.restaurant_id=n.user_id
   when 'ORDER_IN_TRANSIT' then d.status='IN_TRANSIT' and d.restaurant_id=n.user_id
   when 'ORDER_DELIVERED' then d.status='DELIVERED' and d.restaurant_id=n.user_id
   when 'ORDER_CANCELLED' then d.status='CANCELLED' and exists(select 1 from public.delivery_applications a where a.request_id=d.id and a.courier_id=n.user_id and a.status='CANCELLED')
   else false end);
$$;
create function private.push_target_is_valid(p_outbox_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.push_outbox o join public.notifications n on n.id=o.notification_id
    join public.push_devices d on d.id=o.device_id and d.user_id=n.user_id and d.enabled and d.expires_at>now()
    join public.notification_preferences p on p.user_id=n.user_id and p.push_enabled
    join auth.users u on u.id=n.user_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
    join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id and (s.not_after is null or s.not_after>now())
    where o.id=p_outbox_id and d.expo_push_token is not null
      and exists(select 1 from private.push_configuration where enabled)
      and (o.target_binding_id is null or d.binding_id=o.target_binding_id)
      and private.notification_is_current(n.id));
$$;
create function private.require_push_worker() returns void
language plpgsql stable set search_path = '' as $$ begin
  if auth.jwt()->>'role' is distinct from 'service_role' then raise exception 'Acceso reservado al servicio de notificaciones.' using errcode='42501'; end if;
end $$;
create function public.claim_push_batch(p_worker_id uuid,p_limit integer default 25,p_lease_seconds integer default 120)
returns table(outbox_id uuid,notification_id uuid,user_id uuid,request_id uuid,expo_push_token text,title text,body text,attempts integer,ticket_id text,stage text)
language plpgsql security definer set search_path = '' as $$
declare v_row private.push_outbox;
begin
  perform private.require_push_worker();
  if p_worker_id is null or p_limit is null or p_limit not between 1 and 100 or p_lease_seconds is null or p_lease_seconds not between 30 and 300 then raise exception 'Lote no válido.' using errcode='23514'; end if;
  for v_row in select o.* from private.push_outbox o where o.status in ('PENDING','PROCESSING','RETRY','TICKETED') and o.available_at<=now()
    and (o.ticket_id is not null or exists(select 1 from private.push_configuration where enabled))
    and (o.lease_until is null or o.lease_until<=now()) order by o.available_at,o.created_at,o.id for update skip locked limit p_limit loop
    if v_row.ticket_id is null and v_row.lease_owner is not null then
      -- A previous SEND worker vanished without a definitive result. It may
      -- already have reached Expo. Never automatically resend an ambiguous POST.
      update private.push_outbox set status='FAILED',error_code='ambiguous_delivery',lease_owner=null,lease_until=null,updated_at=now() where id=v_row.id;
    elsif v_row.ticket_id is null and not private.push_target_is_valid(v_row.id) then
      update private.push_outbox set status='CANCELLED',lease_owner=null,lease_until=null,updated_at=now() where id=v_row.id;
    elsif (v_row.ticket_id is null and v_row.send_attempts>=5) or (v_row.ticket_id is not null and v_row.receipt_attempts>=8) then
      update private.push_outbox set status='FAILED',error_code='MAX_ATTEMPTS',lease_owner=null,lease_until=null,updated_at=now() where id=v_row.id;
    else
      update private.push_outbox set status='PROCESSING',lease_owner=p_worker_id,lease_until=now()+make_interval(secs=>p_lease_seconds),attempts=private.push_outbox.attempts+1,
        target_binding_id=case when private.push_outbox.ticket_id is null then (select d.binding_id from public.push_devices d where d.id=v_row.device_id) else target_binding_id end,
        send_attempts=send_attempts+case when private.push_outbox.ticket_id is null then 1 else 0 end,
        receipt_attempts=receipt_attempts+case when private.push_outbox.ticket_id is not null then 1 else 0 end,updated_at=now() where id=v_row.id;
      return query select o.id,n.id,n.user_id,n.request_id,case when o.ticket_id is null then d.expo_push_token else null end,n.title,n.body,o.attempts,o.ticket_id,
        case when o.ticket_id is null then 'SEND' else 'RECEIPT' end
        from private.push_outbox o join public.notifications n on n.id=o.notification_id join public.push_devices d on d.id=o.device_id where o.id=v_row.id;
    end if;
  end loop;
end $$;
create function public.revalidate_push_target(p_outbox_id uuid,p_worker_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_row private.push_outbox;
begin
  perform private.require_push_worker();
  select * into v_row from private.push_outbox where id=p_outbox_id for update;
  if not found or v_row.lease_owner is distinct from p_worker_id or v_row.lease_until<=now() or v_row.lease_until is null then return false; end if;
  -- Receipt polling does not deliver a message to a device and remains safe
  -- after logout/lease expiry of its registration. It never returns a new token.
  if v_row.ticket_id is null and not private.push_target_is_valid(p_outbox_id) then
    update private.push_outbox set status='CANCELLED',lease_owner=null,lease_until=null,updated_at=now() where id=p_outbox_id;
    return false;
  end if;
  return true;
end $$;
create function public.complete_push_attempt(p_outbox_id uuid,p_worker_id uuid,p_status text,p_ticket_id text default null,p_error_code text default null,p_retry_at timestamptz default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row private.push_outbox; v_error text := case when p_error_code ~ '^[A-Za-z0-9_.-]{1,80}$' then p_error_code else null end;
begin
  perform private.require_push_worker();
  select * into v_row from private.push_outbox where id=p_outbox_id for update;
  if not found or v_row.lease_owner is distinct from p_worker_id or v_row.lease_until is null or v_row.lease_until<=now() then raise exception 'El lease del envío venció.' using errcode='42501'; end if;
  if p_status is null or p_status not in ('RETRY','TICKETED','DELIVERED','FAILED') or (p_status='TICKETED' and (p_ticket_id is null or length(p_ticket_id)>200 or (v_row.ticket_id is not null and v_row.ticket_id is distinct from p_ticket_id)))
    or (p_status='DELIVERED' and v_row.ticket_id is null) then raise exception 'Resultado de envío no válido.' using errcode='23514'; end if;
  if v_error='DeviceNotRegistered' then
    update public.push_devices set enabled=false,expo_push_token=null,session_id=null,binding_id=gen_random_uuid(),expires_at=now()
      where id=v_row.device_id and binding_id=v_row.target_binding_id;
    p_status:='FAILED';
  end if;
  update private.push_outbox set status=p_status,ticket_id=case when p_status='TICKETED' then p_ticket_id else ticket_id end,error_code=v_error,
    available_at=case when p_status='TICKETED' then now()+interval '15 minutes'
      when p_status='RETRY' then greatest(now()+interval '5 seconds',least(coalesce(p_retry_at,now()+make_interval(secs=>least(3600,power(2,least(v_row.attempts,10))::integer*10))),now()+interval '1 hour')) else available_at end,
    lease_owner=null,lease_until=null,updated_at=now() where id=p_outbox_id;
end $$;

create function public.get_app_capabilities() returns jsonb
language plpgsql stable security definer set search_path = '' as $$ begin
  perform private.confirmed_user_id();
  return jsonb_build_object('schema_version',3,'location',true,'notifications',true,
    'push',coalesce((select enabled from private.push_configuration where singleton),false));
end $$;

revoke all on function private.initialize_notification_preferences(),private.initialize_location_preferences(),
  private.validate_location(double precision,double precision,double precision),private.haversine_m(double precision,double precision,double precision,double precision),
  private.clear_location_after_address_change(),private.revoke_terminal_location(),private.revoke_unavailable_location(),
  private.emit_notification(uuid,text,uuid,text,uuid),private.notify_application_event(),private.notify_delivery_event(),
  private.notification_is_current(uuid),private.push_target_is_valid(uuid),private.require_push_worker()
  from public,anon,authenticated;
revoke all on function public.set_restaurant_location(uuid,double precision,double precision,double precision),
  public.create_delivery_request_v13(uuid,text,text,text,text,text,text,integer,timestamptz,double precision,double precision,double precision,double precision,double precision,double precision,timestamptz,timestamptz),
  public.set_courier_location_preferences(uuid,boolean,boolean),public.publish_courier_location(uuid,double precision,double precision,double precision,timestamptz,uuid),
  public.clear_my_courier_location(uuid),public.get_delivery_tracking(uuid),public.get_applicant_distances(uuid),
  public.mark_notifications_read(uuid,uuid[]),public.update_notification_preferences(uuid,boolean,boolean),public.register_push_device(uuid,uuid,text),public.unregister_push_device(uuid,uuid),public.get_app_capabilities()
  from public,anon,authenticated;
grant execute on function public.set_restaurant_location(uuid,double precision,double precision,double precision),
  public.create_delivery_request_v13(uuid,text,text,text,text,text,text,integer,timestamptz,double precision,double precision,double precision,double precision,double precision,double precision,timestamptz,timestamptz),
  public.set_courier_location_preferences(uuid,boolean,boolean),public.publish_courier_location(uuid,double precision,double precision,double precision,timestamptz,uuid),
  public.clear_my_courier_location(uuid),public.get_delivery_tracking(uuid),public.get_applicant_distances(uuid),
  public.mark_notifications_read(uuid,uuid[]),public.update_notification_preferences(uuid,boolean,boolean),public.register_push_device(uuid,uuid,text),public.unregister_push_device(uuid,uuid),public.get_app_capabilities()
  to authenticated;
revoke all on function public.claim_push_batch(uuid,integer,integer),public.revalidate_push_target(uuid,uuid),public.complete_push_attempt(uuid,uuid,text,text,text,timestamptz)
  from public,anon,authenticated;
grant execute on function public.claim_push_batch(uuid,integer,integer),public.revalidate_push_target(uuid,uuid),public.complete_push_attempt(uuid,uuid,text,text,text,timestamptz) to service_role;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
comment on table public.courier_locations is 'One short-lived consented fix per courier; no location history. Never published in Realtime.';
comment on table private.push_outbox is 'Server-only transport. Ambiguous SEND is never automatically retried. DELIVERED means provider receipt accepted, not observed delivery to a phone.';
commit;
