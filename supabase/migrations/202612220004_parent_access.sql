-- Parents now have real accounts, so tighten what a signed-in account can read directly from the database.
-- "Any campus member" now means staff only; parents and students are no longer included.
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
      and case when allowed_roles is null then m.role not in ('parent', 'student') else m.role = any(allowed_roles) end
  );
$$;
--> statement-breakpoint
-- Parents and pupils may only read PUBLISHED report cards.
drop policy if exists report_cards_scoped_read on public.report_cards;
--> statement-breakpoint
create policy report_cards_scoped_read on public.report_cards for select to authenticated using (
  public.has_campus_role(campus_id, array['head_of_campus'::public.campus_role, 'campus_admin'::public.campus_role])
  or public.is_assigned_teacher(class_arm_id)
  or (approval_status = 'published' and (public.is_student_profile(student_id) or public.is_guardian_of_student(student_id)))
);
