-- 001_phase1.down.sql — reverse of 001_phase1.up.sql
--
-- Drop order is reverse dependency order. `postgis` is deliberately NOT dropped:
-- the extension is a database-level facility that other migrations and other
-- databases on the same instance may rely on, and dropping it on a down-migration
-- would take their geography columns with it.

begin;

drop index if exists earcon_event_session_idx;
drop table if exists earcon_event;

drop index if exists attach_event_session_at_idx;
drop table if exists attach_event;

drop index if exists fix_session_t_idx;
drop table if exists fix;

drop table if exists agent_bubble;

drop index if exists agent_location_gix;
drop table if exists agent;

drop table if exists session;

commit;
