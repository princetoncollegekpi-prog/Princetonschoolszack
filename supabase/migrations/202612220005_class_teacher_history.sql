CREATE TABLE IF NOT EXISTS "class_teacher_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "class_arm_id" uuid NOT NULL REFERENCES "class_arms"("id"),
  "staff_id" uuid NOT NULL REFERENCES "staff"("id"),
  "from_at" timestamptz NOT NULL DEFAULT now(),
  "to_at" timestamptz
);
--> statement-breakpoint
ALTER TABLE "class_teacher_history" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
INSERT INTO "class_teacher_history" ("class_arm_id", "staff_id", "from_at")
SELECT "class_arm_id", "staff_id", '-infinity' FROM "class_teachers"
WHERE NOT EXISTS (SELECT 1 FROM "class_teacher_history");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION record_class_teacher() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.staff_id = OLD.staff_id THEN RETURN NULL; END IF;
  IF TG_OP <> 'INSERT' THEN
    UPDATE class_teacher_history SET to_at = now() WHERE class_arm_id = OLD.class_arm_id AND to_at IS NULL;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    INSERT INTO class_teacher_history (class_arm_id, staff_id) VALUES (NEW.class_arm_id, NEW.staff_id);
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS class_teachers_history ON "class_teachers";
--> statement-breakpoint
CREATE TRIGGER class_teachers_history AFTER INSERT OR UPDATE OR DELETE ON "class_teachers" FOR EACH ROW EXECUTE FUNCTION record_class_teacher();
