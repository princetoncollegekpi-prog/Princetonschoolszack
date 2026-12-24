-- Additive only: one new table, no existing data is touched.
CREATE TABLE IF NOT EXISTS public.grading_scales (
  campus_id uuid PRIMARY KEY REFERENCES public.campuses(id),
  bands jsonb NOT NULL
);
ALTER TABLE public.grading_scales ENABLE ROW LEVEL SECURITY;
