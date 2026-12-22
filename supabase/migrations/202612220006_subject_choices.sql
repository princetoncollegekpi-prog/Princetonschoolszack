create table if not exists student_subject_exclusions (
  student_id uuid not null references students(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  primary key (student_id, subject_id)
);
alter table student_subject_exclusions enable row level security;
