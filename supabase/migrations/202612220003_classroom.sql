CREATE TABLE IF NOT EXISTS "classroom_posts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "campus_id" uuid NOT NULL REFERENCES "campuses"("id"),
  "class_arm_id" uuid NOT NULL REFERENCES "class_arms"("id"),
  "subject_id" uuid NOT NULL REFERENCES "subjects"("id"),
  "kind" text NOT NULL CHECK ("kind" IN ('note', 'assignment')),
  "body" text NOT NULL,
  "link_url" text NOT NULL DEFAULT '',
  "file_path" text,
  "file_name" text,
  "due_on" date,
  "author_id" uuid NOT NULL REFERENCES "profiles"("id"),
  "author_name" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "classroom_posts_class_idx" ON "classroom_posts" ("class_arm_id", "created_at");
--> statement-breakpoint
ALTER TABLE "classroom_posts" ENABLE ROW LEVEL SECURITY;
