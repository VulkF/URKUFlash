-- OPTIONAL FUTURE OPERATIONS TEMPLATE. NOT A MIGRATION. NOT EXECUTED.
-- Requires explicit integration authorization AFTER V1.0 manual tests, deployed
-- migration003 + dispatch-push, verified FCM/Expo and enabled push_configuration.
-- Enable pg_cron/pg_net in Dashboard first. In Vault, privately create exactly:
-- urkuflash_push_function_url = https://YOUR_PROJECT.supabase.co/functions/v1/dispatch-push
-- urkuflash_push_dispatch_secret = same private value as PUSH_DISPATCH_SECRET
-- Never paste the secret into this file, Git, chat, APK or a public SQL example.
-- Administrators with DB/Vault access remain trusted: pg_net queues headers.
begin;
do $setup$
begin
  if to_regclass('cron.job') is null or to_regclass('net.http_request_queue') is null
    or to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Enable Cron/pg_net and configure Vault before this optional setup.';
  end if;
  if not exists(select 1 from private.push_configuration where singleton and enabled) then
    raise exception 'Push has not been administratively enabled after external verification.';
  end if;
  if (select count(*) from vault.decrypted_secrets where name='urkuflash_push_function_url'
      and decrypted_secret ~ '^https://[a-z0-9-]+\.supabase\.co/functions/v1/dispatch-push$') <> 1
    or (select count(*) from vault.decrypted_secrets where name='urkuflash_push_dispatch_secret'
      and length(decrypted_secret) between 32 and 1024) <> 1 then
    raise exception 'Configure the two named Vault entries privately; do not share their values.';
  end if;
  if exists(select 1 from cron.job where jobname='urkuflash-dispatch-push-v13') then
    raise exception 'Scheduler already exists; review it instead of adding a duplicate.';
  end if;
  -- No key is embedded in cron.job: it is resolved from Vault during execution.
  perform cron.schedule('urkuflash-dispatch-push-v13', '* * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name='urkuflash_push_function_url'),
      headers := jsonb_build_object('Content-Type','application/json',
        'x-urkuflash-dispatch-secret',(select decrypted_secret from vault.decrypted_secrets where name='urkuflash_push_dispatch_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    );
  $job$);
end;
$setup$;
-- Decrypted HTTP headers must not be readable by client API roles.
revoke all on net.http_request_queue, net._http_response from public, anon, authenticated;
commit;
