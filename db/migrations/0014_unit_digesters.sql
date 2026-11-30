-- ============================================================================
-- Migration 0014 — the digesters of a plant (for the plant view and OLR/HRT).
--
--   * units.digesters : JSON array of the plant's digesters, e.g.
--                       [{"name":"Χ1","volume_m3":2500}, {"name":"Χ2","volume_m3":2000}].
--                       When present, digester_m3 is kept equal to their total
--                       (trigger), so OLR / HRT and every existing rule keep
--                       working on the total active volume. Empty = one digester
--                       of digester_m3 (the previous model).
--
-- Idempotent: safe to run more than once. Mirrored verbatim into
-- db/schema.sql between the PHASE14 markers so a fresh install is identical.
-- ============================================================================

-- >>> BEGIN PHASE14 OBJECTS
alter table public.units add column if not exists digesters jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'units_digesters_check' and conrelid = 'public.units'::regclass) then
    alter table public.units add constraint units_digesters_check check (jsonb_typeof(digesters) = 'array');
  end if;
end $$;

-- Validate each digester and keep digester_m3 = Σ volume_m3 when a list is given.
create or replace function public.trg_units_digesters()
returns trigger language plpgsql set search_path = public as $$
declare d jsonb; v_total numeric := 0;
begin
  if jsonb_typeof(new.digesters) <> 'array' or jsonb_array_length(new.digesters) = 0 then return new; end if;  -- CHECK rejects non-arrays
  if jsonb_array_length(new.digesters) > 20 then
    raise exception 'too many digesters (max 20)' using errcode = '23514';
  end if;
  for d in select * from jsonb_array_elements(new.digesters) loop
    if jsonb_typeof(d) <> 'object' or btrim(coalesce(d->>'name', '')) = ''
       or jsonb_typeof(d->'volume_m3') <> 'number' or (d->>'volume_m3')::numeric <= 0 then
      raise exception 'each digester needs a name and a positive volume_m3' using errcode = '23514';
    end if;
    v_total := v_total + (d->>'volume_m3')::numeric;
  end loop;
  new.digester_m3 := v_total;
  return new;
end;
$$;
drop trigger if exists units_digesters on public.units;
create trigger units_digesters before insert or update of digesters, digester_m3 on public.units
  for each row execute function public.trg_units_digesters();
-- <<< END PHASE14 OBJECTS
