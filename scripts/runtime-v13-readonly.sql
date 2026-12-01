-- Administrative connection only, after verified 003+004. Preparation does NOT
-- authorize execution. No fixtures, DDL, write RPCs or notification callbacks.
-- Local SQL roles/claims exercise SQL permissions/RLS; this is NOT Auth login,
-- signed-JWT validation or a physical-device test. No row values are returned.
begin transaction isolation level repeatable read read only;
set local timezone='UTC';

do $runtime$
declare
  v_initial_role text:=current_user;
  v_cases jsonb:='[]'::jsonb;
  v_results jsonb:='[]'::jsonb;
  v_case jsonb;
  v_actor record;
  v_table record;
  v_pair record;
  v_other uuid;
  v_missing_user uuid;
  v_missing_request uuid;
  v_actor_count integer:=0;
  v_restaurant_seen boolean:=false;
  v_courier_seen boolean:=false;
  v_count bigint;
  v_own_count bigint;
  v_foreign_count bigint;
  v_result boolean;
  v_state text;
  v_status text;
  v_reason text;
  v_expected_state text;
  v_signature text;
  v_role text;
  v_actor_id uuid;
  v_pass integer;
  v_skip integer;
  v_fail integer;
begin
  begin
    if current_setting('transaction_read_only')<>'on' or current_user<>session_user then
      raise exception 'Use a standalone administrative session without preexisting SET ROLE.' using errcode='25006';
    end if;
    v_results:=v_results||jsonb_build_array(jsonb_build_object('name','read_only_transaction','status','PASS'));
    select count(*) into v_count from (values
      ('public.get_app_capabilities()'),('public.get_my_vehicle_equipment(uuid)'),
      ('public.get_delivery_tracking(uuid)'),('public.get_applicant_distances(uuid)'),
      ('public.get_delivery_courier_equipment(uuid,uuid,uuid)')
    ) x(signature) where to_regprocedure(x.signature) is not null;
    v_results:=v_results||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'name','required_read_rpcs_present','status',case when v_count=5 then 'PASS' else 'FAIL' end,
      'reason',case when v_count<>5 then 'required_read_rpc_missing' else null end)));

    -- Verified absent identifiers are negative inputs, never invented Auth
    -- accounts: no row is created and neither identifier is printed.
    loop
      v_missing_user:=gen_random_uuid();
      exit when not exists(select 1 from auth.users where id=v_missing_user)
        and not exists(select 1 from public.profiles where id=v_missing_user);
    end loop;
    loop
      v_missing_request:=gen_random_uuid();
      exit when not exists(select 1 from public.delivery_requests where id=v_missing_request);
    end loop;
    v_cases:=v_cases||jsonb_build_array(
      jsonb_build_object('name','anon_capabilities_denied','role','anon','rpc','public.get_app_capabilities()',
        'sql','select public.get_app_capabilities() is not null','expected_state','42501'),
      jsonb_build_object('name','anon_equipment_denied','role','anon','rpc','public.get_my_vehicle_equipment(uuid)',
        'subject',v_missing_user,'sql','select public.get_my_vehicle_equipment($2) is not null','expected_state','42501'),
      jsonb_build_object('name','anon_preferences_denied','role','anon',
        'sql','select count(*)=0 from public.notification_preferences','expected_state','42501'),
      jsonb_build_object('name','anon_private_details_denied','role','anon',
        'sql','select count(*)=0 from public.delivery_private_details','expected_state','42501'),
      jsonb_build_object('name','authenticated_without_subject_denied','role','authenticated','rpc','public.get_app_capabilities()',
        'sql','select public.get_app_capabilities() is not null','expected_state','42501')
    );

    -- Select at most one confirmed, unbanned existing actor per immutable role.
    for v_actor in
      select distinct on (p.role) p.id,p.role,c.transport
      from public.profiles p join auth.users u on u.id=p.id
      left join public.courier_profiles c on c.user_id=p.id
      where u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      order by p.role,case when exists(select 1 from public.courier_vehicle_details v
        where v.courier_id=p.id and v.is_active and v.transport_snapshot=c.transport and v.plate is not null) then 0 else 1 end,p.id
    loop
      v_actor_count:=v_actor_count+1;
      if v_actor.role='RESTAURANT' then v_restaurant_seen:=true; else v_courier_seen:=true; end if;
      v_cases:=v_cases||jsonb_build_array(jsonb_build_object(
        'name',lower(v_actor.role::text)||'_capabilities','role','authenticated','actor',v_actor.id,
        'rpc','public.get_app_capabilities()',
        'sql',$q$select public.get_app_capabilities() @> '{"schema_version":4,"location":true,"notifications":true,"equipment":true,"push":false}'::jsonb$q$));

      -- Raw table checks return booleans/counts only. Foreign tests require
      -- actual foreign rows; no-data results cannot masquerade as coverage.
      for v_table in select * from (values
        ('profiles','id',true,false),('notification_preferences','user_id',true,false),
        ('notifications','user_id',false,false),('push_devices','user_id',false,false),
        ('courier_location_preferences','courier_id',true,true),('courier_locations','courier_id',false,true),
        ('courier_vehicle_details','courier_id',false,true),('courier_equipment','courier_id',false,true)
      ) as x(table_name,owner_column,mandatory,courier_only)
      where not x.courier_only or v_actor.role='COURIER'
      loop
        execute format('select count(*) from public.%I where %I=$1%s',v_table.table_name,v_table.owner_column,
          case when v_table.table_name='courier_locations' then ' and expires_at>now()' else '' end)
          into v_own_count using v_actor.id;
        execute format('select count(*) from public.%I where %I<>$1%s',v_table.table_name,v_table.owner_column,
          case when v_table.table_name='courier_locations' then ' and expires_at>now()' else '' end)
          into v_foreign_count using v_actor.id;
        v_cases:=v_cases||jsonb_build_array(
          jsonb_build_object('name',lower(v_actor.role::text)||'_own_'||v_table.table_name,'role','authenticated','actor',v_actor.id,
            'ready',v_table.mandatory or v_own_count>0,'skip_reason','own_rows_absent',
            'expected_count',case when v_table.mandatory then 1 else v_own_count end,
            'sql',format('select count(*)=$4 from public.%I where %I=$1',v_table.table_name,v_table.owner_column)),
          jsonb_build_object('name',lower(v_actor.role::text)||'_foreign_'||v_table.table_name||'_hidden','role','authenticated','actor',v_actor.id,
            'ready',v_foreign_count>0,'skip_reason','foreign_rows_absent',
            'sql',format('select count(*)=0 from public.%I where %I<>$1',v_table.table_name,v_table.owner_column))
        );
      end loop;
      if v_actor.role='RESTAURANT' then
        -- Even an assigned restaurant must use the contextual read RPC; it
        -- cannot enumerate courier vehicle/equipment/position tables directly.
        for v_table in select * from (values
          ('courier_vehicle_details'),('courier_equipment'),('courier_locations')
        ) x(table_name)
        loop
          execute format('select count(*) from public.%I where courier_id<>$1%s',v_table.table_name,
            case when v_table.table_name='courier_locations' then ' and expires_at>now()' else '' end)
            into v_foreign_count using v_actor.id;
          v_cases:=v_cases||jsonb_build_array(jsonb_build_object(
            'name','restaurant_foreign_'||v_table.table_name||'_hidden','role','authenticated','actor',v_actor.id,
            'ready',v_foreign_count>0,'skip_reason','foreign_rows_absent',
            'sql',format('select count(*)=0 from public.%I where courier_id<>$1',v_table.table_name)));
        end loop;
      end if;
      if v_actor.role='COURIER' then
        v_cases:=v_cases||jsonb_build_array(
          jsonb_build_object('name','courier_own_equipment_dto','role','authenticated','actor',v_actor.id,
            'rpc','public.get_my_vehicle_equipment(uuid)',
            'sql',$q$select x->>'courier_id'=$1::text and x->>'declared_only'='true'
              and x->>'transport'=(select transport::text from public.courier_profiles where user_id=$1)
              and jsonb_typeof(x->'equipment')='array' from (select public.get_my_vehicle_equipment($1) x) q$q$),
          jsonb_build_object('name','courier_expected_identity_mismatch_denied','role','authenticated','actor',v_actor.id,'subject',v_missing_user,
            'rpc','public.get_my_vehicle_equipment(uuid)','sql','select public.get_my_vehicle_equipment($2) is not null','expected_state','42501'),
          jsonb_build_object('name','courier_nonexistent_request_equipment_denied','role','authenticated','actor',v_actor.id,'request',v_missing_request,
            'rpc','public.get_delivery_courier_equipment(uuid,uuid,uuid)',
            'sql','select public.get_delivery_courier_equipment($1,$3,$1) is not null','expected_state','42501'),
          jsonb_build_object('name','courier_nonexistent_tracking_denied','role','authenticated','actor',v_actor.id,'request',v_missing_request,
            'rpc','public.get_delivery_tracking(uuid)','sql','select public.get_delivery_tracking($3) is not null','expected_state','42501')
        );
        select count(*) into v_count from public.courier_vehicle_details v
          where v.courier_id=v_actor.id and v.is_active and v.transport_snapshot=v_actor.transport and v.plate is not null;
        v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name','courier_own_plate_readable','role','authenticated','actor',v_actor.id,
          'ready',v_count>0,'skip_reason','current_plate_absent','rpc','public.get_my_vehicle_equipment(uuid)',
          'sql',$q$select length(public.get_my_vehicle_equipment($1)#>>'{vehicle,plate}')>0$q$));
      else
        v_cases:=v_cases||jsonb_build_array(
          jsonb_build_object('name','restaurant_courier_only_dto_denied','role','authenticated','actor',v_actor.id,
            'rpc','public.get_my_vehicle_equipment(uuid)','sql','select public.get_my_vehicle_equipment($1) is not null','expected_state','42501'),
          jsonb_build_object('name','restaurant_nonexistent_tracking_denied','role','authenticated','actor',v_actor.id,'request',v_missing_request,
            'rpc','public.get_delivery_tracking(uuid)','sql','select public.get_delivery_tracking($3) is not null','expected_state','42501'),
          jsonb_build_object('name','restaurant_nonexistent_distances_denied','role','authenticated','actor',v_actor.id,'request',v_missing_request,
            'rpc','public.get_applicant_distances(uuid)','sql','select count(*)=0 from public.get_applicant_distances($3)','expected_state','42501')
        );
      end if;
    end loop;
    if not v_restaurant_seen then v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name','restaurant_actor_reads','ready',false,'skip_reason','confirmed_restaurant_absent')); end if;
    if not v_courier_seen then v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name','courier_actor_reads','ready',false,'skip_reason','confirmed_courier_absent')); end if;

    -- A foreign request denial uses a real request, a related courier and an
    -- unrelated confirmed actor; otherwise report the missing prerequisite.
    select d.id as request_id,d.restaurant_id,a.courier_id into v_pair
    from public.delivery_requests d join lateral (
      select d.assigned_courier_id as courier_id where d.assigned_courier_id is not null
      union select x.courier_id from public.delivery_applications x where x.request_id=d.id
    ) a on true order by d.id,a.courier_id limit 1;
    if found then
      select p.id into v_other from public.profiles p join auth.users u on u.id=p.id
      where p.id<>v_pair.restaurant_id and p.id<>v_pair.courier_id and u.email_confirmed_at is not null
        and (u.banned_until is null or u.banned_until<=now()) order by p.id limit 1;
      v_cases:=v_cases||jsonb_build_array(
        jsonb_build_object('name','foreign_request_equipment_denied','role','authenticated','actor',v_other,'subject',v_pair.courier_id,'request',v_pair.request_id,
          'ready',v_other is not null,'skip_reason','unrelated_confirmed_actor_absent','rpc','public.get_delivery_courier_equipment(uuid,uuid,uuid)',
          'sql','select public.get_delivery_courier_equipment($1,$3,$2) is not null','expected_state','42501'),
        jsonb_build_object('name','foreign_request_tracking_denied','role','authenticated','actor',v_other,'request',v_pair.request_id,
          'ready',v_other is not null,'skip_reason','unrelated_confirmed_actor_absent','rpc','public.get_delivery_tracking(uuid)',
          'sql','select public.get_delivery_tracking($3) is not null','expected_state','42501'),
        jsonb_build_object('name','foreign_request_distances_denied','role','authenticated','actor',v_other,'request',v_pair.request_id,
          'ready',v_other is not null,'skip_reason','unrelated_confirmed_actor_absent','rpc','public.get_applicant_distances(uuid)',
          'sql','select count(*)=0 from public.get_applicant_distances($3)','expected_state','42501')
      );
    else
      v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name','foreign_request_runtime','ready',false,'skip_reason','related_request_absent'));
    end if;

    -- Plate checks require an actual current declaration; a null vehicle cannot
    -- prove concealment. No plate/reference/note is embedded in a query or log.
    for v_table in select * from (values ('OPEN'),('ACTIVE'),('TERMINAL')) x(lifecycle)
    loop
      select d.id,d.restaurant_id,a.courier_id into v_pair
      from public.delivery_requests d join lateral (
        select d.assigned_courier_id as courier_id where d.assigned_courier_id is not null
        union select x.courier_id from public.delivery_applications x where x.request_id=d.id
      ) a on true
      join public.courier_profiles c on c.user_id=a.courier_id
      join public.courier_vehicle_details v on v.courier_id=c.user_id and v.is_active and v.transport_snapshot=c.transport and v.plate is not null
      join auth.users u on u.id=d.restaurant_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      where (v_table.lifecycle='OPEN' and d.status='OPEN')
        or (v_table.lifecycle='ACTIVE' and d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') and d.assigned_courier_id=a.courier_id)
        or (v_table.lifecycle='TERMINAL' and d.status in ('DELIVERED','CANCELLED'))
      order by d.id,a.courier_id limit 1;
      v_cases:=v_cases||jsonb_build_array(jsonb_build_object(
        'name','owner_plate_'||lower(v_table.lifecycle),'role','authenticated','actor',v_pair.restaurant_id,'subject',v_pair.courier_id,'request',v_pair.id,
        'ready',found,'skip_reason','related_request_with_current_plate_absent','rpc','public.get_delivery_courier_equipment(uuid,uuid,uuid)',
        'sql',case when v_table.lifecycle='ACTIVE' then
          $q$select length(public.get_delivery_courier_equipment($1,$3,$2)#>>'{vehicle,plate}')>0$q$
          else $q$select x#>>'{vehicle,plate}' is null and x#>>'{vehicle,reference_notes}' is null
            and not exists(select 1 from jsonb_array_elements(x->'equipment') e where e->>'notes' is not null)
            from (select public.get_delivery_courier_equipment($1,$3,$2) x) q$q$ end));
    end loop;

    -- Existing recipient records only; select counts, never addresses.
    for v_table in select * from (values ('OWNER_ACTIVE'),('OWNER_TERMINAL'),('COURIER_ACTIVE'),('COURIER_TERMINAL')) x(context)
    loop
      select d.id,case when v_table.context like 'OWNER_%' then d.restaurant_id else d.assigned_courier_id end as actor_id into v_pair
      from public.delivery_requests d join public.delivery_private_details x on x.request_id=d.id
      join auth.users u on u.id=case when v_table.context like 'OWNER_%' then d.restaurant_id else d.assigned_courier_id end
        and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      where (v_table.context='OWNER_ACTIVE' and d.status in ('OPEN','ASSIGNED','PICKED_UP','IN_TRANSIT'))
        or (v_table.context='COURIER_ACTIVE' and d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT'))
        or (v_table.context in ('OWNER_TERMINAL','COURIER_TERMINAL') and d.status in ('DELIVERED','CANCELLED'))
      order by d.id limit 1;
      v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name',lower(v_table.context)||'_private_details','role','authenticated',
        'actor',v_pair.actor_id,'request',v_pair.id,'ready',found,'skip_reason','recipient_record_context_absent',
        'expected_count',case when v_table.context like '%_TERMINAL' then 0 else 1 end,
        'sql','select count(*)=$4 from public.delivery_private_details where request_id=$3'));
    end loop;
    select d.id,d.restaurant_id into v_pair from public.delivery_requests d
    join public.courier_locations l on l.request_id=d.id and l.courier_id=d.assigned_courier_id and l.expires_at>now()
    join public.courier_location_preferences p on p.courier_id=l.courier_id and p.share_during_delivery
    join auth.users u on u.id=d.restaurant_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
    join auth.users cu on cu.id=l.courier_id and cu.email_confirmed_at is not null and (cu.banned_until is null or cu.banned_until<=now())
    where d.status in ('ASSIGNED','PICKED_UP','IN_TRANSIT') order by d.id limit 1;
    v_cases:=v_cases||jsonb_build_array(jsonb_build_object('name','owner_current_consented_tracking_readable','role','authenticated',
      'actor',v_pair.restaurant_id,'request',v_pair.id,'ready',found,'skip_reason','active_consented_fresh_tracking_absent',
      'rpc','public.get_delivery_tracking(uuid)',
      'sql',$q$select jsonb_typeof(x)='object' and x->>'request_id'=$3::text and x ? 'latitude' and x ? 'longitude'
        from (select public.get_delivery_tracking($3) x) q$q$));

    -- The executor accepts SELECT only. No write RPC, even inside a rollback.
    for v_case in select value from jsonb_array_elements(v_cases)
    loop
      v_status:='SKIP'; v_reason:=null; v_state:=null;
      v_signature:=v_case->>'rpc';
      if coalesce((v_case->>'ready')::boolean,true)=false then
        v_reason:=coalesce(v_case->>'skip_reason','required_data_absent');
      elsif v_signature is not null and to_regprocedure(v_signature) is null then
        v_reason:='read_rpc_absent';
      else
        v_role:=coalesce(v_case->>'role','authenticated');
        v_actor_id:=(v_case->>'actor')::uuid;
        if v_role not in ('anon','authenticated') or v_case->>'sql' !~* '^select[[:space:]]' then
          raise exception 'Non-read operation rejected.' using errcode='25006';
        end if;
        execute format('set local role %I',v_role);
        perform set_config('request.jwt.claim.sub',coalesce(v_actor_id::text,''),true);
        perform set_config('request.jwt.claim.role',v_role,true);
        perform set_config('request.jwt.claims',jsonb_strip_nulls(jsonb_build_object('sub',v_actor_id,'role',v_role))::text,true);
        v_expected_state:=v_case->>'expected_state'; v_result:=null;
        begin
          execute v_case->>'sql' into v_result
            using v_actor_id,(v_case->>'subject')::uuid,(v_case->>'request')::uuid,coalesce((v_case->>'expected_count')::bigint,0);
          if v_expected_state is null and v_result is true then v_status:='PASS';
          else v_status:='FAIL'; v_reason:=case when v_expected_state is not null then 'expected_denial_not_raised' else 'read_assertion_false' end; end if;
        exception when others then
          v_state:=sqlstate;
          if v_expected_state is not null and v_state=v_expected_state then v_status:='PASS';
          else v_status:='FAIL'; v_reason:='unexpected_sqlstate'; end if;
        end;
        execute 'reset role';
      end if;
      v_results:=v_results||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'name',v_case->>'name','status',v_status,'reason',v_reason,'sqlstate',case when v_status='FAIL' then v_state else null end)));
    end loop;
  exception when others then
    -- No SQLERRM or error context: they can contain parameters/private values.
    v_results:=v_results||jsonb_build_array(jsonb_build_object('name','runtime_harness','status','FAIL','reason','harness_sqlstate','sqlstate',sqlstate));
  end;
  execute 'reset role';
  select count(*) filter(where value->>'status'='PASS'),count(*) filter(where value->>'status'='SKIP'),count(*) filter(where value->>'status'='FAIL')
    into v_pass,v_skip,v_fail from jsonb_array_elements(v_results);
  perform set_config('urkuflash.runtime_v13_report',jsonb_build_object(
    'read_only',current_setting('transaction_read_only'),'ok',v_fail=0,'pass',v_pass,'skip',v_skip,'fail',v_fail,
    'checks',v_results,'existing_role_actors_selected',v_actor_count,
    'restaurant_actor_selected',v_restaurant_seen,'courier_actor_selected',v_courier_seen,
    'initial_role_restored',current_user=v_initial_role,'auth_login_tested',false,'signed_jwt_tested',false,
    'physical_device_tested',false,'write_rpcs_called',false)::text,true);
end
$runtime$;

reset role;
select current_setting('urkuflash.runtime_v13_report')::jsonb as runtime_v13_readonly;
commit;
