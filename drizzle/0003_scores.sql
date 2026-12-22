CREATE TABLE IF NOT EXISTS "assessments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campus_id" uuid NOT NULL REFERENCES "campuses"("id"),
  "term_id" uuid NOT NULL REFERENCES "academic_terms"("id"),
  "name" text NOT NULL,
  "max_score" numeric(6,2) NOT NULL CHECK ("max_score" > 0),
  "class_arm_ids" jsonb NOT NULL,
  "subject_ids" jsonb NOT NULL,
  "active" boolean NOT NULL DEFAULT true,
  UNIQUE ("campus_id", "term_id", "name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "component_scores" (
  "assessment_id" uuid NOT NULL REFERENCES "assessments"("id"),
  "student_id" uuid NOT NULL REFERENCES "students"("id"),
  "subject_id" uuid NOT NULL REFERENCES "subjects"("id"),
  "class_arm_id" uuid NOT NULL REFERENCES "class_arms"("id"),
  "score" numeric(6,2) NOT NULL CHECK ("score" >= 0),
  "entered_by" uuid NOT NULL REFERENCES "profiles"("id"),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("assessment_id", "student_id", "subject_id")
);
--> statement-breakpoint
ALTER TABLE "assessments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "component_scores" ENABLE ROW LEVEL SECURITY;
