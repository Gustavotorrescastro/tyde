-- Execute once in the Supabase SQL Editor. Safe to rerun for this schema version.
-- Product analytics are independent of sensor telemetry and browser-local records.
begin;
create table if not exists public.analytics_events (
  event_id uuid primary key,
  event_name text not null check (event_name in (
    'app_opened','screen_entered','screen_exited','visibility_changed','overlay_changed',
    'indicator_changed','territory_level_changed','territory_selected',
    'investigation_year_changed','investigation_category_changed','communication_view_changed',
    'local_record_cleared','preference_changed','action_started','local_record_saved',
    'local_record_save_failed','csv_import_result','source_refresh_result',
    'tutorial_step_changed','exposure_checkpoint'
  )),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  schema_version integer not null check (schema_version = 1),
  app_version text not null check (app_version ~ '^[a-zA-Z0-9._-]{1,64}$'),
  environment text not null check (environment in ('development','preview','production','test','demo','synthetic')),
  screen_id text not null check (screen_id = 'territorial_workspace'),
  tab_id uuid not null,
  properties jsonb not null check (jsonb_typeof(properties) = 'object' and octet_length(properties::text) <= 4096)
);
create index if not exists analytics_events_window_idx on public.analytics_events (environment, occurred_at, event_id);
create index if not exists analytics_events_tab_idx on public.analytics_events (environment, app_version, tab_id, occurred_at);
create index if not exists analytics_events_action_idx on public.analytics_events ((properties ->> 'action_id')) where properties ? 'action_id';
create index if not exists analytics_events_received_idx on public.analytics_events (received_at);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public, anon, authenticated, service_role;
grant select, insert on public.analytics_events to service_role;
comment on table public.analytics_events is 'Tyde product analytics v1. No approved person/account identity. Browser-local results do not prove institutional outcomes. Session IDs are recomputed in the report processor.';
commit;

-- Verify: RLS=true; anon/authenticated privileges=false; service_role insert/select=true.
select c.relrowsecurity as rls_enabled,
  has_table_privilege('anon', 'public.analytics_events', 'select') as anon_can_read,
  has_table_privilege('anon', 'public.analytics_events', 'insert') as anon_can_insert,
  has_table_privilege('authenticated', 'public.analytics_events', 'select') as authenticated_can_read,
  has_table_privilege('authenticated', 'public.analytics_events', 'insert') as authenticated_can_insert,
  has_table_privilege('service_role', 'public.analytics_events', 'insert') as server_can_insert,
  has_table_privilege('service_role', 'public.analytics_events', 'select') as server_can_read
from pg_class c where c.oid = 'public.analytics_events'::regclass;
