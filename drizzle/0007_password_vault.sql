create table if not exists password_vault (subject_id uuid primary key, secret text not null, updated_at timestamptz not null default now());
alter table password_vault enable row level security;
