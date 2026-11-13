-- 002_placement_survey.down.sql — reverse of 002_placement_survey.up.sql
--
-- Leaves 001's tables exactly as they were, including any agent, session and fix rows
-- a survey ingest created. Those are 001's rows: an agent placed by survey is still an
-- agent once its provenance table is gone, and deleting it here would make this down
-- reach across a migration boundary it does not own.

begin;

drop view if exists placement_survey_drift;
drop index if exists placement_survey_agent_idx;
drop table if exists placement_survey;

commit;
