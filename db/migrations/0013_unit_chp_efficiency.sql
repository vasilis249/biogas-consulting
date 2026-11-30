-- ============================================================================
-- Migration 0013 — CHP electrical efficiency per plant (operator review §8:
-- «η_el 40% "ενδεικτικό" σταθερό σε όλους — να είναι ανά μηχανή»).
--
--   * units.eta_el : electrical efficiency of the plant's CHP as a fraction
--                    (0 < η < 1, e.g. 0.42 from the manufacturer's data sheet).
--                    Null = the platform's indicative 40 %. Used by the feeding
--                    planner (expected electricity, CHP coverage) and wherever
--                    biogas is back-calculated from metered electricity.
--
-- Idempotent: safe to run more than once. Mirrored verbatim into
-- db/schema.sql between the PHASE13 markers so a fresh install is identical.
-- ============================================================================

-- >>> BEGIN PHASE13 OBJECTS
alter table public.units add column if not exists eta_el numeric;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'units_eta_el_check' and conrelid = 'public.units'::regclass) then
    alter table public.units add constraint units_eta_el_check check (eta_el is null or (eta_el > 0 and eta_el < 1));
  end if;
end $$;
-- <<< END PHASE13 OBJECTS
