CREATE TABLE IF NOT EXISTS communication_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES campuses(id),
  class_arm_id uuid NOT NULL REFERENCES class_arms(id),
  parent_id uuid REFERENCES communication_messages(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  author_name text NOT NULL,
  from_staff boolean NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS communication_messages_class_idx ON communication_messages (class_arm_id, created_at);
ALTER TABLE communication_messages ENABLE ROW LEVEL SECURITY;
