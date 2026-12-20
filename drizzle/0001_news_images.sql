ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "image_url" text; --> statement-breakpoint
ALTER TABLE "school_events" ADD COLUMN IF NOT EXISTS "image_url" text;
