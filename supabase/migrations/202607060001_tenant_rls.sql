-- Run 202607060000_initial_schema.sql first.
-- This migration enables row-level security for direct Supabase API access.
-- The application server must still apply the same campus filters to Drizzle queries.

do $$
begin
  if to_regclass('public.profiles') is null then
    raise exception 'Application tables are missing. Run supabase/migrations/202607060000_initial_schema.sql before this RLS migration.';
  end if;
end $$;

create or replace function public.is_school_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.auth_user_id = (select auth.uid())
      and p.system_role = 'super_admin'::public.system_role
      and p.active = true
  );
$$;

create or replace function public.has_campus_role(target_campus uuid, allowed_roles public.campus_role[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_school_super_admin() or exists (
    select 1
    from public.campus_memberships m
    join public.profiles p on p.id = m.profile_id
    where m.campus_id = target_campus
      and m.active = true
      and p.active = true
      and p.auth_user_id = (select auth.uid())
      and (allowed_roles is null or m.role = any(allowed_roles))
  );
$$;

create or replace function public.is_student_profile(target_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.students s
    join public.profiles p on p.id = s.profile_id
    where s.id = target_student and p.auth_user_id = (select auth.uid()) and p.active = true
  );
$$;

create or replace function public.is_guardian_of_student(target_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.student_guardians sg
    join public.guardians g on g.id = sg.guardian_id
    join public.profiles p on p.id = g.profile_id
    where sg.student_id = target_student and p.auth_user_id = (select auth.uid()) and p.active = true
  );
$$;

create or replace function public.is_assigned_teacher(target_class_arm uuid, target_subject uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teacher_assignments ta
    join public.staff st on st.id = ta.staff_id
    join public.profiles p on p.id = st.profile_id
    where ta.class_arm_id = target_class_arm
      and ta.active = true and st.active = true and p.active = true
      and p.auth_user_id = (select auth.uid())
      and (target_subject is null or ta.subject_id = target_subject)
  );
$$;

create or replace function public.can_read_student(target_campus uuid, target_student uuid, target_class_arm uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_campus_role(target_campus, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])
    or public.is_assigned_teacher(target_class_arm)
    or public.is_student_profile(target_student)
    or public.is_guardian_of_student(target_student);
$$;

-- No client-side policy grants public access to admission records or notification payloads.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'campuses','profiles','campus_memberships','academic_sessions','academic_terms','school_classes','class_arms',
    'subjects','class_subjects','students','guardians','student_guardians','staff','teacher_assignments',
    'attendance_records','staff_attendance_records','assessment_scores','report_cards','fee_invoices',
    'fee_invoice_items','fee_transactions','admission_enquiries','email_outbox','cbt_question_banks',
    'cbt_questions','cbt_question_keys','cbt_examinations','cbt_exam_questions','cbt_attempts','cbt_answers',
    'cbt_sync_records','announcements','notifications','school_events','website_content','website_slides',
    'audit_logs','scheduled_job_runs','school_sessions'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end $$;

-- Idempotent policy replacement allows this file to be re-applied safely.
drop policy if exists campuses_public_active on public.campuses;
create policy campuses_public_active on public.campuses for select to anon, authenticated using (active = true or public.is_school_super_admin());
drop policy if exists campuses_super_admin_insert on public.campuses;
create policy campuses_super_admin_insert on public.campuses for insert to authenticated with check (public.is_school_super_admin());
drop policy if exists campuses_super_admin_update on public.campuses;
create policy campuses_super_admin_update on public.campuses for update to authenticated using (public.is_school_super_admin()) with check (public.is_school_super_admin());

drop policy if exists profiles_self_or_super_select on public.profiles;
create policy profiles_self_or_super_select on public.profiles for select to authenticated using (auth_user_id = (select auth.uid()) or public.is_school_super_admin());
drop policy if exists profiles_super_admin_manage on public.profiles;
create policy profiles_super_admin_manage on public.profiles for all to authenticated using (public.is_school_super_admin()) with check (public.is_school_super_admin());

drop policy if exists campus_memberships_self_or_super_select on public.campus_memberships;
create policy campus_memberships_self_or_super_select on public.campus_memberships for select to authenticated using (
  public.is_school_super_admin() or exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid()))
);
drop policy if exists campus_memberships_super_admin_manage on public.campus_memberships;
create policy campus_memberships_super_admin_manage on public.campus_memberships for all to authenticated using (public.is_school_super_admin()) with check (public.is_school_super_admin());

-- Academic structure is visible only to a signed-in member of its campus.
drop policy if exists academic_sessions_campus_read on public.academic_sessions;
create policy academic_sessions_campus_read on public.academic_sessions for select to authenticated using (public.has_campus_role(campus_id));
drop policy if exists academic_sessions_super_admin_manage on public.academic_sessions;
create policy academic_sessions_super_admin_manage on public.academic_sessions for all to authenticated using (public.is_school_super_admin()) with check (public.is_school_super_admin());
drop policy if exists academic_terms_campus_read on public.academic_terms;
create policy academic_terms_campus_read on public.academic_terms for select to authenticated using (
  exists (select 1 from public.academic_sessions s where s.id = session_id and public.has_campus_role(s.campus_id))
);
drop policy if exists school_classes_campus_access on public.school_classes;
create policy school_classes_campus_access on public.school_classes for select to authenticated using (public.has_campus_role(campus_id));
drop policy if exists school_classes_admin_manage on public.school_classes;
create policy school_classes_admin_manage on public.school_classes for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists class_arms_campus_read on public.class_arms;
create policy class_arms_campus_read on public.class_arms for select to authenticated using (
  exists (select 1 from public.school_classes c where c.id = class_id and public.has_campus_role(c.campus_id))
);
drop policy if exists subjects_campus_read on public.subjects;
create policy subjects_campus_read on public.subjects for select to authenticated using (campus_id is null or public.has_campus_role(campus_id));
drop policy if exists class_subjects_campus_read on public.class_subjects;
create policy class_subjects_campus_read on public.class_subjects for select to authenticated using (
  exists (select 1 from public.class_arms a join public.school_classes c on c.id = a.class_id where a.id = class_arm_id and public.has_campus_role(c.campus_id))
);
drop policy if exists class_arms_campus_admin_manage on public.class_arms;
create policy class_arms_campus_admin_manage on public.class_arms for all to authenticated using (
  exists (select 1 from public.school_classes c where c.id = class_id and public.has_campus_role(c.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
) with check (
  exists (select 1 from public.school_classes c where c.id = class_id and public.has_campus_role(c.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);
drop policy if exists subjects_campus_admin_manage on public.subjects;
create policy subjects_campus_admin_manage on public.subjects for all to authenticated using (
  (campus_id is null and public.is_school_super_admin())
  or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
) with check (
  (campus_id is null and public.is_school_super_admin())
  or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);
drop policy if exists class_subjects_campus_admin_manage on public.class_subjects;
create policy class_subjects_campus_admin_manage on public.class_subjects for all to authenticated using (
  exists (select 1 from public.class_arms a join public.school_classes c on c.id = a.class_id where a.id = class_arm_id and public.has_campus_role(c.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
) with check (
  exists (select 1 from public.class_arms a join public.school_classes c on c.id = a.class_id where a.id = class_arm_id and public.has_campus_role(c.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);

-- Students: staff only see their own campus/assigned class; parents and students see linked records only.
drop policy if exists students_scoped_read on public.students;
create policy students_scoped_read on public.students for select to authenticated using (public.can_read_student(campus_id, id, class_arm_id));
drop policy if exists students_campus_admin_insert on public.students;
create policy students_campus_admin_insert on public.students for insert to authenticated with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists students_campus_admin_update on public.students;
create policy students_campus_admin_update on public.students for update to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists guardians_self_or_staff_read on public.guardians;
create policy guardians_self_or_staff_read on public.guardians for select to authenticated using (
  (profile_id is not null and exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid())))
  or public.is_school_super_admin()
  or exists (select 1 from public.student_guardians sg join public.students s on s.id = sg.student_id where sg.guardian_id = guardians.id and public.has_campus_role(s.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);
drop policy if exists student_guardians_linked_read on public.student_guardians;
create policy student_guardians_linked_read on public.student_guardians for select to authenticated using (
  public.is_student_profile(student_id) or public.is_guardian_of_student(student_id)
  or exists (select 1 from public.students s where s.id = student_id and public.has_campus_role(s.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);

drop policy if exists staff_campus_read on public.staff;
create policy staff_campus_read on public.staff for select to authenticated using (
  public.is_school_super_admin() or exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid()))
  or public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])
);
drop policy if exists staff_admin_manage on public.staff;
create policy staff_admin_manage on public.staff for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists teacher_assignments_self_read on public.teacher_assignments;
create policy teacher_assignments_self_read on public.teacher_assignments for select to authenticated using (
  public.is_school_super_admin() or public.is_assigned_teacher(class_arm_id, subject_id)
  or exists (select 1 from public.staff s where s.id = staff_id and public.has_campus_role(s.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);

-- Attendance and results remain tied to student/campus assignments.
drop policy if exists student_attendance_scoped_read on public.attendance_records;
create policy student_attendance_scoped_read on public.attendance_records for select to authenticated using (public.can_read_student(campus_id, student_id, class_arm_id));
drop policy if exists student_attendance_assigned_write on public.attendance_records;
create policy student_attendance_assigned_write on public.attendance_records for insert to authenticated with check (
  public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]) or public.is_assigned_teacher(class_arm_id)
);
drop policy if exists assessment_scores_scoped_read on public.assessment_scores;
create policy assessment_scores_scoped_read on public.assessment_scores for select to authenticated using (
  public.can_read_student(campus_id, student_id, (select s.class_arm_id from public.students s where s.id = student_id))
);
drop policy if exists assessment_scores_assigned_write on public.assessment_scores;
create policy assessment_scores_assigned_write on public.assessment_scores for insert to authenticated with check (
  public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])
  or public.is_assigned_teacher((select s.class_arm_id from public.students s where s.id = student_id), subject_id)
);
drop policy if exists report_cards_scoped_read on public.report_cards;
create policy report_cards_scoped_read on public.report_cards for select to authenticated using (public.can_read_student(campus_id, student_id, (select s.class_arm_id from public.students s where s.id = student_id)));
drop policy if exists report_cards_admin_manage on public.report_cards;
create policy report_cards_admin_manage on public.report_cards for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));

-- Financial records are restricted to administrators and linked families.
drop policy if exists fee_invoices_owner_read on public.fee_invoices;
create policy fee_invoices_owner_read on public.fee_invoices for select to authenticated using (
  public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]) or public.is_guardian_of_student(student_id)
);
drop policy if exists fee_invoices_admin_manage on public.fee_invoices;
create policy fee_invoices_admin_manage on public.fee_invoices for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists fee_invoice_items_linked_read on public.fee_invoice_items;
create policy fee_invoice_items_linked_read on public.fee_invoice_items for select to authenticated using (
  exists (select 1 from public.fee_invoices i where i.id = invoice_id and (public.has_campus_role(i.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]) or public.is_guardian_of_student(i.student_id)))
);
drop policy if exists fee_transactions_linked_read on public.fee_transactions;
create policy fee_transactions_linked_read on public.fee_transactions for select to authenticated using (
  exists (select 1 from public.fee_invoices i where i.id = invoice_id and (public.has_campus_role(i.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]) or public.is_guardian_of_student(i.student_id)))
);

-- Public submission is server-only. Campus staff can review only their own applications.
drop policy if exists admission_enquiries_campus_review on public.admission_enquiries;
create policy admission_enquiries_campus_review on public.admission_enquiries for select to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));
drop policy if exists admission_enquiries_campus_update on public.admission_enquiries;
create policy admission_enquiries_campus_update on public.admission_enquiries for update to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]));

-- CBT question banks/questions are campus-scoped; answer keys are staff-only.
drop policy if exists cbt_question_banks_campus_read on public.cbt_question_banks;
create policy cbt_question_banks_campus_read on public.cbt_question_banks for select to authenticated using (public.has_campus_role(campus_id));
drop policy if exists cbt_question_banks_staff_manage on public.cbt_question_banks;
create policy cbt_question_banks_staff_manage on public.cbt_question_banks for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]));
drop policy if exists cbt_questions_campus_read on public.cbt_questions;
create policy cbt_questions_campus_read on public.cbt_questions for select to authenticated using (
  exists (select 1 from public.cbt_question_banks b where b.id = bank_id and public.has_campus_role(b.campus_id))
);
drop policy if exists cbt_questions_staff_manage on public.cbt_questions;
create policy cbt_questions_staff_manage on public.cbt_questions for all to authenticated using (
  exists (select 1 from public.cbt_question_banks b where b.id = bank_id and public.has_campus_role(b.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]))
) with check (
  exists (select 1 from public.cbt_question_banks b where b.id = bank_id and public.has_campus_role(b.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]))
);
drop policy if exists cbt_question_keys_staff_only on public.cbt_question_keys;
create policy cbt_question_keys_staff_only on public.cbt_question_keys for all to authenticated using (
  exists (select 1 from public.cbt_questions q join public.cbt_question_banks b on b.id = q.bank_id where q.id = question_id and public.has_campus_role(b.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]))
) with check (
  exists (select 1 from public.cbt_questions q join public.cbt_question_banks b on b.id = q.bank_id where q.id = question_id and public.has_campus_role(b.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]))
);
drop policy if exists cbt_examinations_campus_access on public.cbt_examinations;
create policy cbt_examinations_campus_access on public.cbt_examinations for select to authenticated using (public.has_campus_role(campus_id));
drop policy if exists cbt_examinations_staff_manage on public.cbt_examinations;
create policy cbt_examinations_staff_manage on public.cbt_examinations for all to authenticated using (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role])) with check (public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]));

drop policy if exists cbt_attempts_student_read on public.cbt_attempts;
create policy cbt_attempts_student_read on public.cbt_attempts for select to authenticated using (
  public.is_student_profile(student_id) or public.is_guardian_of_student(student_id)
  or exists (select 1 from public.cbt_examinations e join public.students s on s.id = student_id where e.id = examination_id and public.has_campus_role(e.campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role, 'teacher'::public.campus_role]))
);
drop policy if exists cbt_answers_student_read on public.cbt_answers;
create policy cbt_answers_student_read on public.cbt_answers for select to authenticated using (
  exists (select 1 from public.cbt_attempts a where a.id = attempt_id and (public.is_student_profile(a.student_id) or public.is_guardian_of_student(a.student_id)))
);
drop policy if exists cbt_answers_student_save on public.cbt_answers;
create policy cbt_answers_student_save on public.cbt_answers for insert to authenticated with check (
  exists (select 1 from public.cbt_attempts a where a.id = attempt_id and a.status = 'in_progress'::public.cbt_attempt_status and public.is_student_profile(a.student_id))
);
drop policy if exists cbt_answers_student_update on public.cbt_answers;
create policy cbt_answers_student_update on public.cbt_answers for update to authenticated using (
  exists (select 1 from public.cbt_attempts a where a.id = attempt_id and a.status = 'in_progress'::public.cbt_attempt_status and public.is_student_profile(a.student_id))
) with check (
  exists (select 1 from public.cbt_attempts a where a.id = attempt_id and a.status = 'in_progress'::public.cbt_attempt_status and public.is_student_profile(a.student_id))
);

-- Public website content may be read only after publication/activation.
drop policy if exists announcements_public_published on public.announcements;
create policy announcements_public_published on public.announcements for select to anon, authenticated using (published = true);
drop policy if exists announcements_staff_manage on public.announcements;
create policy announcements_staff_manage on public.announcements for all to authenticated using (
  public.is_school_super_admin() or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
) with check (
  public.is_school_super_admin() or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);
drop policy if exists school_events_public_published on public.school_events;
create policy school_events_public_published on public.school_events for select to anon, authenticated using (published = true);
drop policy if exists school_events_staff_manage on public.school_events;
create policy school_events_staff_manage on public.school_events for all to authenticated using (
  public.is_school_super_admin() or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
) with check (
  public.is_school_super_admin() or (campus_id is not null and public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role]))
);
drop policy if exists website_slides_public_active on public.website_slides;
create policy website_slides_public_active on public.website_slides for select to anon, authenticated using (active = true);
drop policy if exists website_slides_super_admin_manage on public.website_slides;
create policy website_slides_super_admin_manage on public.website_slides for all to authenticated using (public.is_school_super_admin()) with check (public.is_school_super_admin());
drop policy if exists notifications_owner_read on public.notifications;
create policy notifications_owner_read on public.notifications for select to authenticated using (
  public.is_school_super_admin() or exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid()))
);
drop policy if exists notifications_owner_update on public.notifications;
create policy notifications_owner_update on public.notifications for update to authenticated using (
  exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.profiles p where p.id = profile_id and p.auth_user_id = (select auth.uid()))
);
drop policy if exists audit_logs_super_admin_read on public.audit_logs;
create policy audit_logs_super_admin_read on public.audit_logs for select to authenticated using (public.is_school_super_admin());
drop policy if exists scheduled_job_runs_super_admin_read on public.scheduled_job_runs;
create policy scheduled_job_runs_super_admin_read on public.scheduled_job_runs for select to authenticated using (public.is_school_super_admin());

-- Use column grants as a second boundary for fields that must not be exposed through PostgREST.
-- Server-side Drizzle services may read these fields only after checking the user's role.
revoke select on table public.campuses from anon, authenticated;
grant select (id, slug, name, division, description, address, active, created_at, updated_at) on table public.campuses to anon, authenticated;
revoke select on table public.students from anon, authenticated;
grant select (id, campus_id, profile_id, admission_number, username, first_name, middle_name, last_name, date_of_birth, gender, address, photograph_url, class_arm_id, admission_date, previous_school, status, portal_enabled, credentials_updated_at, created_at, updated_at) on table public.students to authenticated;
revoke select on table public.fee_transactions from anon, authenticated;
grant select (id, invoice_id, provider, provider_reference, provider_event_id, amount, currency, status, receipt_number, verified_at, created_at) on table public.fee_transactions to authenticated;

-- Intentionally no client-facing policies are created for email_outbox or website_content.
-- Route handlers use server-side credentials, validate inputs and enforce campus membership.

