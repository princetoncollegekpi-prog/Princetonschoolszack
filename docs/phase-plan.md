# Delivery phases

1. **Foundation (current slice):** campus structure, Supabase Auth integration points, central bootstrap, campus-scoped access checks, public website, admissions enquiry persistence and campus routing, retryable email delivery, maintenance endpoint and RLS migration.
2. **Identity and administration:** secure campus-user provisioning, password recovery, role/permission management, campus editing and audit/monitoring views.
3. **Student, guardian and staff records:** registration, import, parent-child links, student IDs and history-preserving class/campus transfers.
4. **Academic operations:** sessions, terms, class arms, subject allocation, teacher allocation and attendance.
5. **Results and reporting:** score entry/submission/approval, grading configuration, immutable report-card snapshots and print/download layouts.
6. **Finance:** invoices, discounts, receipts, reconciliation and Paystack/Flutterwave verification/webhooks.
7. **Admissions:** interview scheduling, status workflow, authorized conversion, uploadable campus images and CMS administration.
8. **CBT authoring and online exams:** question-bank import/templates, role-safe answer-key release, scheduling and grading.
9. **Offline CBT:** installable exam shell, encrypted/synchronized roster and question packages, IndexedDB autosave, durable attempt IDs, safe resume/submission, and verified offline-to-online conflict handling.
10. **Communications and analytics:** class/parent notices, announcements, notifications and reports.
11. **Operations hardening:** provider-secret setup, rate limits, backups/restore drills, security testing and monitoring alerts.
12. **Production readiness:** real Supabase/Vercel/Resend/payment-provider configuration, end-to-end testing, data-retention review and handover.

Do not treat a schema/table or a screen as proof a feature is complete. For production, validate each module against real campus role assignments and test the corresponding server-side authorization and recovery paths.
