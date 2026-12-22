# Handoff (22 Dec 2026). Give the next AI this file, the owner's master prompt and reference-screenshots/.

## Owner's confirmed answers
- Only the Super Admin record is real. Keep the landing page as it is.
- Nursery and primary report cards use the same layout as college.
- Grades: 0-49 F FAIL, 50-59 D PASS (these two remarks were chosen for the owner), 60-69 C CREDIT, 70-79 B GOOD, 80-89 A VERY GOOD, 90-100 A* EXCELLENT. No rounding up (89.5 is A).
- Mid-term: 1st CA (60) + Month 1 (8 classwork/homework scores out of 80, halved to 40). Confirmed.
- Everything must be easy to add, edit and remove.
- Score entry and report card must look familiar, like the screenshots.

## Done (Batch 1)
Session auto-renew (src/proxy.ts); login attempt limit; only class teachers or admins prepare slips; staff logins, roles and removal; class teachers; removing subject assignments.
Migration to run: supabase/migrations/202612220000_class_teachers.sql (BEFORE deploying).
Checks: typecheck, 91 existing tests, build, and the SQL on in-memory Postgres. NOT tested against real Supabase or in a browser; no new tests for the new routes.
Still open from Batch 1: encrypt the LAN exam file; private student photo storage; class teacher history per session.

## Done since: score entry
/portal/<campus>/dashboard/scores (add/edit, view records, sessions, term dates, assessments).
Fixed: mouse wheel changed scores; slow loads could show the previous class; unstyled buttons.

## Done: report card (task 2)
/portal/<campus>/dashboard/reports, api/portal/reports, lib/report.ts (+ tests), tables report_types + report_settings, report_cards extended.
Report types hold the column weighting (marks add up to 100). Draft > Submitted > Approved > Published, Returned. Figures freeze at submit. Broad sheet, ledger, print all.
Fixed: the student ID print rule blanked every other printed page (login slips included).

Migrations, in order, BEFORE deploying: 202612220000_class_teachers, 202612220001_scores, 202612220002_reports, 202612220003_classroom.
Tested on local PostgreSQL 16 with a fake auth server in Chromium (desktop and 390px). NOT tested on real Supabase, a real phone or a real printer. Photo display on the sheet not tested.

## Choices to confirm with the owner
Blank score in a taken subject counts as 0 (warned). Subject with no score for a pupil = not taken. Head of campus and campus admin can approve/publish. Average shown to 1 decimal, cut not rounded. Logo is public/school-icon.svg (the old printed sheet has a different one). Default head comments and pass thresholds are editable/as listed.
Still open from Batch 1: encrypt the LAN exam file; private student photo storage; class teacher history per session.

## Done: task 3
Uploaded website logo now used on report sheet, login slips, student ID card, browser tab and app icon. Login slips: full campus name, address, motto, real term (set term dates in Score entry).
E-classroom (notes/assignments, edit/delete, private files via signed links, 4 MB, video as a link); student portal (published report cards, e-classroom).
Needs SUPABASE_SERVICE_ROLE_KEY for files (bucket class-files is created automatically). Tested with fake storage only.
Not built: pupils submitting assignments, communication book/inbox. cbt-offline.html and the LAN tool keep their own icons. Deleted or replaced attachments stay in storage.

## Task 4 (complete, 22 Dec 2026)
- Staff: edit details, mark as left or returned (leaving removes sign-in, class teacher and subject duties).
- Students page: edit, plus promote or graduate a whole class (untick repeaters; asks before joining an occupied class).
- Classes/subjects: rename and remove; removed names can be added again; a new arm can be added to an existing class.
- Attendance: /portal/<campus>/dashboard/attendance. Class teachers mark their own class, admins any class. Term totals.
- Parents: admins create, reset and remove logins and edit parent details. Siblings sharing an email are grouped.
  Parents see attendance and PUBLISHED report cards for their own children only.

Migrations, in order, BEFORE deploying: 202612220000_class_teachers, 202612220001_scores, 202612220002_reports,
202612220003_classroom, 202612220004_parent_access (new: tightens direct database reads for parents and pupils).

Tested: typecheck, 100 unit tests, lint, production build; API, database-rule and browser checks on local
PostgreSQL 16 with a fake login server (desktop and 390px). The test scripts are not part of the project.
NOT tested: real Supabase, real email, a real phone or printer, e-classroom file storage.

## Open
- Done: class teacher history (run 202612220005_class_teacher_history; report cards use the teacher at term end; history starts from this migration).
- Done: editing a parent's email also changes their sign-in email (refused for staff accounts).
- Done: LAN exam package is encrypted (update the LAN server copy at the same time). Student/staff photos use the private bucket person-photos;
  photos uploaded before this stay public until re-uploaded and the old students/ and staffs/ folders in school-media are deleted.
- Fixed: no 500-pupil cap (students list, CSV import in batches of 500, login slips; offline exam results up to 5000, file limit still 12 MB). Not tested with a large real roll.
- Not built: attendance alerts to parents, pupils submitting assignments, communication book/inbox.
- One campus per parent login page: a parent with children in two divisions is set up and signs in in each.

## Logins and ID cards
- Students sign in with admission number + password (7 digits: admission year + 3 random), generated at registration and CSV import. Changing it is optional (student portal). Usernames are no longer used.
- Staff sign in with email + generated temporary password, changed at first sign-in.
- ID cards: single and bulk printing share one path, 85.6 x 54 mm.
- No new migration. Update the LAN exam server copy (it now signs students in by admission number).
