CREATE TABLE IF NOT EXISTS "report_types" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campus_id" uuid NOT NULL REFERENCES "campuses"("id"),
  "term_id" uuid NOT NULL REFERENCES "academic_terms"("id"),
  "name" text NOT NULL,
  "heading" text NOT NULL DEFAULT '',
  "columns" jsonb NOT NULL,
  "resumes_on" date,
  UNIQUE ("campus_id", "term_id", "name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "report_settings" (
  "campus_id" uuid PRIMARY KEY REFERENCES "campuses"("id"),
  "motto" text NOT NULL,
  "head_high" text NOT NULL,
  "head_mid" text NOT NULL,
  "head_low" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_cards"
  ADD COLUMN IF NOT EXISTS "report_type_id" uuid NOT NULL REFERENCES "report_types"("id"),
  ADD COLUMN IF NOT EXISTS "class_arm_id" uuid NOT NULL REFERENCES "class_arms"("id"),
  ADD COLUMN IF NOT EXISTS "ratings" jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS "teacher_comment" text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "head_comment" text;
--> statement-breakpoint
DROP INDEX IF EXISTS "report_cards_student_term_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "report_cards_student_type_unique" ON "report_cards" ("student_id", "report_type_id");
--> statement-breakpoint
ALTER TABLE "report_types" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "report_settings" ENABLE ROW LEVEL SECURITY;
