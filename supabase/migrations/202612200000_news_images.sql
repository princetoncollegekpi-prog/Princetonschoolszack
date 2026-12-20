-- Optional picture for announcements and events (managed from Super Admin > Website content).
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "image_url" text;
ALTER TABLE "school_events" ADD COLUMN IF NOT EXISTS "image_url" text;
