-- Run once after the site is live (Database > Extensions: enable pg_cron and pg_net). Replace both CHANGE-ME values.
-- The address is the live site; the secret is CRON_SECRET from the site's environment. Keep this file's edited copy private.
select cron.schedule('hourly-job', '0 * * * *', $$
  select net.http_post(url := 'https://CHANGE-ME.example/api/cron', headers := jsonb_build_object('Authorization', 'Bearer CHANGE-ME'))
$$);
