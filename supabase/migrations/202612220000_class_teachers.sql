CREATE TABLE IF NOT EXISTS "class_teachers" (
  "class_arm_id" uuid PRIMARY KEY REFERENCES "class_arms"("id"),
  "staff_id" uuid NOT NULL REFERENCES "staff"("id"),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "login_attempts" (
  "key" text PRIMARY KEY,
  "count" integer NOT NULL DEFAULT 1,
  "window_start" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "class_teachers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
