-- V1.3 beta.2: optional self-declared vehicle/equipment. Local preparation only.
-- Additive after 001/002/003. No Auth metadata, signup changes or legacy RPC edits.
begin;

create type public.courier_equipment_type as enum (
  'THERMAL_BACKPACK','RIGID_THERMAL_BOX','STANDARD_BACKPACK','DELIVERY_BOX','CAR_TRUNK','NONE'
);
create table public.courier_vehicle_details (
  courier_id uuid primary key references public.courier_profiles(user_id) on delete restrict,
  transport_snapshot public.transport_type not null check (transport_snapshot in ('BICYCLE','MOTORCYCLE','CAR')),
  brand text check (brand is null or length(btrim(brand)) between 1 and 80),
  model text check (model is null or length(btrim(model)) between 1 and 80),
  color text not null check (length(btrim(color)) between 1 and 40),
  plate text check (plate is null or (length(plate) between 3 and 20 and plate ~ '^[A-Z0-9][A-Z0-9 -]*[A-Z0-9]$')),
  reference_notes text check (length(reference_notes)<=500),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint vehicle_fields_match_transport check (
    (transport_snapshot='BICYCLE' and plate is null)
    or (transport_snapshot in ('MOTORCYCLE','CAR') and brand is not null and model is not null and plate is not null)
  )
);
create table public.courier_equipment (
  courier_id uuid not null references public.courier_profiles(user_id) on delete restrict,
  type public.courier_equipment_type not null,
  capacity_liters numeric(10,2) check (capacity_liters>0 and capacity_liters<=10000),
  notes text check (length(notes)<=500),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(courier_id,type),
  constraint no_capacity_for_none check (type<>'NONE' or capacity_liters is null)
);

alter table public.courier_vehicle_details enable row level security;
alter table public.courier_equipment enable row level security;
create policy courier_vehicle_details_self on public.courier_vehicle_details for select to authenticated
  using (courier_id=(select auth.uid()));
create policy courier_equipment_self on public.courier_equipment for select to authenticated
  using (courier_id=(select auth.uid()));
revoke all on public.courier_vehicle_details,public.courier_equipment from public,anon,authenticated;
grant select on public.courier_vehicle_details,public.courier_equipment to authenticated;

create function private.vehicle_equipment_text(p_object jsonb,p_key text,p_required boolean,p_max_length integer) returns text
language plpgsql immutable set search_path='' as $$
declare v_value text;
begin
  if p_object->p_key is null or p_object->p_key='null'::jsonb then
    if p_required then raise exception 'Completa los campos obligatorios del vehículo.' using errcode='23514'; end if;
    return null;
  end if;
  if jsonb_typeof(p_object->p_key)<>'string' then raise exception 'Revisa el formato de los datos del vehículo o equipamiento.' using errcode='23514'; end if;
  v_value:=nullif(btrim(p_object->>p_key),'');
  if (p_required and v_value is null) or length(v_value)>p_max_length then
    raise exception 'Revisa los campos y sus longitudes máximas.' using errcode='23514';
  end if;
  return v_value;
end $$;

-- These guards also enforce coherence for trusted SQL maintenance. API clients
-- have no direct DML grants. Legacy transport changes invalidate, never fail.
create function private.guard_courier_vehicle_transport() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_transport public.transport_type;
begin
  if not new.is_active then return new; end if;
  select transport into v_transport from public.courier_profiles where user_id=new.courier_id for update;
  if not found or new.transport_snapshot is distinct from v_transport or v_transport='WALK' then
    raise exception 'Guarda primero tu transporte actual antes de completar el vehículo.' using errcode='23514';
  end if;
  return new;
end $$;
create trigger courier_vehicle_transport_guard before insert or update on public.courier_vehicle_details
  for each row execute function private.guard_courier_vehicle_transport();
create function private.guard_courier_equipment_compatibility() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_transport public.transport_type;
begin
  if not new.is_active then return new; end if;
  select transport into v_transport from public.courier_profiles where user_id=new.courier_id for update;
  if not found or (new.type='CAR_TRUNK' and v_transport<>'CAR') then
    raise exception 'El maletero solo corresponde a transporte en automóvil.' using errcode='23514';
  end if;
  if exists(select 1 from public.courier_equipment e where e.courier_id=new.courier_id and e.is_active
    and e.type<>new.type and (e.type='NONE' or new.type='NONE')) then
    raise exception 'Sin equipamiento especializado no se combina con otros tipos.' using errcode='23514';
  end if;
  return new;
end $$;
create trigger courier_equipment_compatibility_guard before insert or update on public.courier_equipment
  for each row execute function private.guard_courier_equipment_compatibility();
create function private.invalidate_equipment_after_transport_change() returns trigger
language plpgsql security definer set search_path='' as $$ begin
  if new.transport is distinct from old.transport then
    update public.courier_vehicle_details set is_active=false,updated_at=now() where courier_id=new.user_id and is_active;
    if new.transport<>'CAR' then
      update public.courier_equipment set is_active=false,updated_at=now() where courier_id=new.user_id and type='CAR_TRUNK' and is_active;
    end if;
  end if;
  return new;
end $$;
create trigger courier_equipment_transport_changed after update of transport on public.courier_profiles
  for each row when (old.transport is distinct from new.transport) execute function private.invalidate_equipment_after_transport_change();

create function private.project_courier_equipment(p_courier_id uuid,p_allow_private boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_courier public.courier_profiles; v_vehicle jsonb; v_equipment jsonb; v_updated timestamptz;
begin
  select * into v_courier from public.courier_profiles where user_id=p_courier_id;
  if not found then return null; end if;
  select jsonb_build_object('brand',v.brand,'model',v.model,'color',v.color,
    'plate',case when p_allow_private then v.plate else null end,
    'reference_notes',case when p_allow_private then v.reference_notes else null end)
    into v_vehicle from public.courier_vehicle_details v
    where v.courier_id=p_courier_id and v.is_active and v.transport_snapshot=v_courier.transport and v_courier.transport<>'WALK';
  select coalesce(jsonb_agg(jsonb_build_object('type',e.type,'capacity_liters',e.capacity_liters,
    'notes',case when p_allow_private then e.notes else null end) order by e.type),'[]'::jsonb)
    into v_equipment from public.courier_equipment e where e.courier_id=p_courier_id and e.is_active
    and (e.type<>'CAR_TRUNK' or v_courier.transport='CAR');
  select greatest((select max(updated_at) from public.courier_vehicle_details where courier_id=p_courier_id),
    (select max(updated_at) from public.courier_equipment where courier_id=p_courier_id)) into v_updated;
  return jsonb_build_object('courier_id',p_courier_id,'transport',v_courier.transport,'availability',v_courier.availability,
    'vehicle',v_vehicle,'equipment',v_equipment,'updated_at',v_updated,'declared_only',true);
end $$;
create function public.get_my_vehicle_equipment(p_expected_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_user uuid:=private.confirmed_user_id(); v_result jsonb;
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  v_result:=private.project_courier_equipment(v_user,true);
  if v_result is null then raise exception 'Esta sección corresponde a repartidores.' using errcode='42501'; end if;
  return v_result;
end $$;
create function public.save_my_vehicle_equipment(p_expected_user_id uuid,p_expected_transport public.transport_type,
  p_vehicle jsonb default null,p_equipment jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=private.confirmed_user_id(); v_transport public.transport_type;
  v_brand text; v_model text; v_color text; v_plate text; v_reference text;
  v_has_vehicle boolean:=p_vehicle is not null and p_vehicle<>'null'::jsonb;
  v_items jsonb:=coalesce(p_equipment,'[]'::jsonb); v_normalized jsonb:='[]'::jsonb; v_item jsonb;
  v_types text[]:='{}'::text[]; v_type text; v_capacity numeric; v_notes text;
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  select transport into v_transport from public.courier_profiles where user_id=v_user for update;
  if not found then raise exception 'Esta sección corresponde a repartidores.' using errcode='42501'; end if;
  if p_expected_transport is distinct from v_transport then raise exception 'Tu transporte cambió. Actualiza el perfil antes de guardar esta sección.' using errcode='23514'; end if;
  if v_has_vehicle then
    if jsonb_typeof(p_vehicle)<>'object' or v_transport='WALK' then raise exception 'Este transporte no admite datos de vehículo.' using errcode='23514'; end if;
    if exists(select 1 from jsonb_object_keys(p_vehicle) k where k not in ('brand','model','color','plate','reference_notes')) then
      raise exception 'Los datos del vehículo contienen campos no admitidos.' using errcode='23514'; end if;
    v_brand:=private.vehicle_equipment_text(p_vehicle,'brand',v_transport in ('MOTORCYCLE','CAR'),80);
    v_model:=private.vehicle_equipment_text(p_vehicle,'model',v_transport in ('MOTORCYCLE','CAR'),80);
    v_color:=private.vehicle_equipment_text(p_vehicle,'color',true,40);
    v_plate:=upper(private.vehicle_equipment_text(p_vehicle,'plate',v_transport in ('MOTORCYCLE','CAR'),20));
    v_reference:=private.vehicle_equipment_text(p_vehicle,'reference_notes',false,500);
    if (v_transport='BICYCLE' and v_plate is not null) or (v_plate is not null and (length(v_plate)<3 or v_plate !~ '^[A-Z0-9][A-Z0-9 -]*[A-Z0-9]$')) then
      raise exception 'Revisa la placa y su compatibilidad con el transporte.' using errcode='23514'; end if;
  end if;
  if jsonb_typeof(v_items)<>'array' or jsonb_array_length(v_items)>6 then raise exception 'Selecciona una lista válida de equipamiento.' using errcode='23514'; end if;
  for v_item in select value from jsonb_array_elements(v_items) loop
    if jsonb_typeof(v_item)<>'object' then raise exception 'Revisa los datos del equipamiento.' using errcode='23514'; end if;
    if exists(select 1 from jsonb_object_keys(v_item) k where k not in ('type','capacity_liters','notes')) then raise exception 'El equipamiento contiene campos no admitidos.' using errcode='23514'; end if;
    v_type:=private.vehicle_equipment_text(v_item,'type',true,40);
    if v_type not in ('THERMAL_BACKPACK','RIGID_THERMAL_BOX','STANDARD_BACKPACK','DELIVERY_BOX','CAR_TRUNK','NONE') or v_type=any(v_types) then
      raise exception 'Selecciona tipos de equipamiento válidos y sin duplicados.' using errcode='23514'; end if;
    v_types:=array_append(v_types,v_type);
    if v_type='CAR_TRUNK' and v_transport<>'CAR' then raise exception 'El maletero solo corresponde a transporte en automóvil.' using errcode='23514'; end if;
    v_capacity:=null;
    if v_item->'capacity_liters' is not null and v_item->'capacity_liters'<>'null'::jsonb then
      if jsonb_typeof(v_item->'capacity_liters')<>'number' then raise exception 'Ingresa una capacidad válida en litros.' using errcode='23514'; end if;
      v_capacity:=(v_item->>'capacity_liters')::numeric;
      if v_type='NONE' or not(v_capacity>0 and v_capacity<=10000) or v_capacity<>trunc(v_capacity,2) then
        raise exception 'La capacidad debe ser positiva, hasta 10000 litros y con máximo dos decimales.' using errcode='23514'; end if;
    end if;
    v_notes:=private.vehicle_equipment_text(v_item,'notes',false,500);
    v_normalized:=v_normalized||jsonb_build_array(jsonb_build_object('type',v_type,'capacity_liters',v_capacity,'notes',v_notes));
  end loop;
  if 'NONE'=any(v_types) and cardinality(v_types)<>1 then raise exception 'Sin equipamiento especializado no se combina con otros tipos.' using errcode='23514'; end if;

  -- All input is validated before touching existing declarations. No rows are
  -- deleted: omitted/incompatible details become inactive and stay self-private.
  if v_has_vehicle then
    insert into public.courier_vehicle_details(courier_id,transport_snapshot,brand,model,color,plate,reference_notes)
      values(v_user,v_transport,v_brand,v_model,v_color,v_plate,v_reference)
      on conflict(courier_id) do update set transport_snapshot=excluded.transport_snapshot,brand=excluded.brand,model=excluded.model,
        color=excluded.color,plate=excluded.plate,reference_notes=excluded.reference_notes,is_active=true,updated_at=now();
  else
    update public.courier_vehicle_details set is_active=false,updated_at=now() where courier_id=v_user and is_active;
  end if;
  update public.courier_equipment set is_active=false,updated_at=now() where courier_id=v_user and is_active;
  for v_item in select value from jsonb_array_elements(v_normalized) loop
    insert into public.courier_equipment(courier_id,type,capacity_liters,notes)
      values(v_user,(v_item->>'type')::public.courier_equipment_type,(v_item->>'capacity_liters')::numeric,v_item->>'notes')
      on conflict(courier_id,type) do update set capacity_liters=excluded.capacity_liters,notes=excluded.notes,is_active=true,updated_at=now();
  end loop;
  return private.project_courier_equipment(v_user,true);
end $$;
create function public.get_delivery_courier_equipment(p_expected_user_id uuid,p_request_id uuid,p_courier_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_user uuid:=private.confirmed_user_id(); v_request public.delivery_requests; v_self boolean; v_allow_private boolean;
begin
  if p_expected_user_id is distinct from v_user then raise exception 'La sesión cambió.' using errcode='42501'; end if;
  select * into v_request from public.delivery_requests where id=p_request_id;
  if not found or p_courier_id is null then raise exception 'No tienes acceso a esta información operativa.' using errcode='42501'; end if;
  v_self:=p_courier_id=v_user;
  if not ((v_request.restaurant_id=v_user or v_self) and (
    v_request.assigned_courier_id=p_courier_id
    or exists(select 1 from public.delivery_applications a where a.request_id=p_request_id and a.courier_id=p_courier_id)
  )) then raise exception 'No tienes acceso a esta información operativa.' using errcode='42501'; end if;
  v_allow_private:=v_self or (v_request.restaurant_id=v_user and v_request.assigned_courier_id=p_courier_id
    and v_request.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT'));
  return private.project_courier_equipment(p_courier_id,v_allow_private);
end $$;

-- A separate capability lets the same APK degrade safely on V1 and schema003.
create or replace function public.get_app_capabilities() returns jsonb
language plpgsql stable security definer set search_path='' as $$ begin
  perform private.confirmed_user_id();
  return jsonb_build_object('schema_version',4,'location',true,'notifications',true,'equipment',true,
    'push',coalesce((select enabled from private.push_configuration where singleton),false));
end $$;

revoke all on function private.vehicle_equipment_text(jsonb,text,boolean,integer),private.guard_courier_vehicle_transport(),
  private.guard_courier_equipment_compatibility(),private.invalidate_equipment_after_transport_change(),private.project_courier_equipment(uuid,boolean)
  from public,anon,authenticated;
revoke all on function public.get_my_vehicle_equipment(uuid),public.save_my_vehicle_equipment(uuid,public.transport_type,jsonb,jsonb),
  public.get_delivery_courier_equipment(uuid,uuid,uuid),public.get_app_capabilities() from public,anon,authenticated;
grant execute on function public.get_my_vehicle_equipment(uuid),public.save_my_vehicle_equipment(uuid,public.transport_type,jsonb,jsonb),
  public.get_delivery_courier_equipment(uuid,uuid,uuid),public.get_app_capabilities() to authenticated;
comment on table public.courier_vehicle_details is 'Optional self-declared vehicle. Full plate only self or exact-request assigned active owner projection; inactive declarations remain private.';
comment on table public.courier_equipment is 'Optional per-type capacity declarations. Transport changes deactivate incompatible data without deleting history or profiles.';
commit;
