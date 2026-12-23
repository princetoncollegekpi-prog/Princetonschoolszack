import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const campusDivisionEnum = pgEnum("campus_division", ["nursery", "primary", "college"]);
export const systemRoleEnum = pgEnum("system_role", ["super_admin", "user"]);
export const campusRoleEnum = pgEnum("campus_role", ["head_of_campus", "campus_admin", "teacher", "parent", "student", "staff"]);
export const admissionStatusEnum = pgEnum("admission_status", ["new", "reviewing", "interview_scheduled", "shortlisted", "approved", "rejected"]);
export const deliveryStatusEnum = pgEnum("delivery_status", ["pending", "sending", "sent", "failed"]);
export const approvalStatusEnum = pgEnum("approval_status", ["draft", "submitted", "approved", "published", "rejected"]);
export const attendanceStatusEnum = pgEnum("attendance_status", ["present", "absent", "late", "excused"]);
export const studentStatusEnum = pgEnum("student_status", ["active", "graduated", "withdrawn", "transferred"]);
export const invoiceStatusEnum = pgEnum("invoice_status", ["unpaid", "partial", "paid", "void"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "successful", "failed", "reversed"]);
export const cbtQuestionTypeEnum = pgEnum("cbt_question_type", ["multiple_choice", "true_false", "theory"]);
export const cbtAttemptStatusEnum = pgEnum("cbt_attempt_status", ["in_progress", "submitted", "synced", "reviewed"]);

export const campuses = pgTable(
  "campuses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 140 }).notNull(),
    division: campusDivisionEnum("division").notNull(),
    description: text("description").notNull().default(""),
    address: text("address").notNull().default(""),
    admissionsEmail: varchar("admissions_email", { length: 254 }),
    contactPhone: varchar("contact_phone", { length: 40 }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("campuses_slug_unique").on(table.slug), index("campuses_active_idx").on(table.active)],
);

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authUserId: uuid("auth_user_id").notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    fullName: varchar("full_name", { length: 180 }).notNull(),
    systemRole: systemRoleEnum("system_role").notNull().default("user"),
    active: boolean("active").notNull().default(true),
    forcePasswordChange: boolean("force_password_change").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("profiles_auth_user_unique").on(table.authUserId),
    uniqueIndex("profiles_email_unique").on(table.email),
    uniqueIndex("profiles_single_super_admin_unique").on(table.systemRole).where(sql`${table.systemRole} = 'super_admin'`),
    index("profiles_system_role_idx").on(table.systemRole),
  ],
);

export const campusMemberships = pgTable(
  "campus_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => profiles.id),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    role: campusRoleEnum("role").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("campus_memberships_profile_campus_role_unique").on(table.profileId, table.campusId, table.role),
    uniqueIndex("campus_memberships_one_active_head_unique").on(table.campusId).where(sql`${table.role} = 'head_of_campus' and ${table.active} = true`),
    index("campus_memberships_campus_role_idx").on(table.campusId, table.role, table.active),
    index("campus_memberships_profile_idx").on(table.profileId, table.active),
  ],
);

export const schoolSessions = pgTable(
  "school_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tokenHash: text("token_hash").notNull(),
    studentId: uuid("student_id").references(() => students.id),
    profileId: uuid("profile_id").references(() => profiles.id),
    campusId: uuid("campus_id").references(() => campuses.id),
    role: campusRoleEnum("role"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("school_sessions_token_unique").on(table.tokenHash), index("school_sessions_student_idx").on(table.studentId, table.expiresAt)],
);

export const academicSessions = pgTable(
  "academic_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    name: varchar("name", { length: 30 }).notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    active: boolean("active").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("academic_sessions_campus_name_unique").on(table.campusId, table.name)],
);

export const academicTerms = pgTable(
  "academic_terms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sessionId: uuid("session_id").notNull().references(() => academicSessions.id),
    name: varchar("name", { length: 40 }).notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    active: boolean("active").notNull().default(false),
  },
  (table) => [uniqueIndex("academic_terms_session_name_unique").on(table.sessionId, table.name)],
);

export const schoolClasses = pgTable(
  "school_classes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    name: varchar("name", { length: 80 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
  },
  (table) => [uniqueIndex("school_classes_campus_name_unique").on(table.campusId, table.name)],
);

export const classArms = pgTable(
  "class_arms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classId: uuid("class_id").notNull().references(() => schoolClasses.id),
    name: varchar("name", { length: 50 }).notNull(),
    active: boolean("active").notNull().default(true),
  },
  (table) => [uniqueIndex("class_arms_class_name_unique").on(table.classId, table.name)],
);

export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").references(() => campuses.id),
    code: varchar("code", { length: 30 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    active: boolean("active").notNull().default(true),
  },
  (table) => [uniqueIndex("subjects_campus_code_unique").on(table.campusId, table.code)],
);

export const classSubjects = pgTable(
  "class_subjects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
    subjectId: uuid("subject_id").notNull().references(() => subjects.id),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("class_subjects_arm_subject_unique").on(table.classArmId, table.subjectId)],
);

export const students = pgTable(
  "students",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    profileId: uuid("profile_id").references(() => profiles.id),
    admissionNumber: varchar("admission_number", { length: 60 }).notNull(),
    username: varchar("username", { length: 60 }),
    passwordSalt: text("password_salt"),
    passwordHash: text("password_hash"),
    portalEnabled: boolean("portal_enabled").notNull().default(true),
    credentialsUpdatedAt: timestamp("credentials_updated_at", { withTimezone: true }),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    middleName: varchar("middle_name", { length: 80 }),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    dateOfBirth: date("date_of_birth"),
    gender: varchar("gender", { length: 30 }),
    address: text("address"),
    photographUrl: text("photograph_url"),
    emergencyInformation: text("emergency_information"),
    classArmId: uuid("class_arm_id").references(() => classArms.id),
    admissionDate: date("admission_date"),
    previousSchool: varchar("previous_school", { length: 180 }),
    status: studentStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("students_campus_admission_number_unique").on(table.campusId, table.admissionNumber),
    uniqueIndex("students_username_unique").on(table.username),
    index("students_campus_class_status_idx").on(table.campusId, table.classArmId, table.status),
    index("students_profile_idx").on(table.profileId),
  ],
);

export const guardians = pgTable(
  "guardians",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").references(() => profiles.id),
    fullName: varchar("full_name", { length: 180 }).notNull(),
    email: varchar("email", { length: 254 }),
    phone: varchar("phone", { length: 40 }),
    address: text("address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("guardians_profile_idx").on(table.profileId)],
);

export const studentGuardians = pgTable(
  "student_guardians",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id").notNull().references(() => students.id),
    guardianId: uuid("guardian_id").notNull().references(() => guardians.id),
    relationship: varchar("relationship", { length: 60 }).notNull(),
    primaryContact: boolean("primary_contact").notNull().default(false),
    receivesNotifications: boolean("receives_notifications").notNull().default(true),
  },
  (table) => [uniqueIndex("student_guardians_pair_unique").on(table.studentId, table.guardianId)],
);

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").references(() => profiles.id),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    staffNumber: varchar("staff_number", { length: 60 }).notNull(),
    fullName: varchar("full_name", { length: 180 }).notNull().default(""),
    contactEmail: varchar("contact_email", { length: 254 }),
    contactPhone: varchar("contact_phone", { length: 40 }),
    department: varchar("department", { length: 100 }),
    designation: varchar("designation", { length: 100 }),
    photographUrl: text("photograph_url"),
    employmentDate: date("employment_date"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("staff_campus_number_unique").on(table.campusId, table.staffNumber), uniqueIndex("staff_profile_unique").on(table.profileId), index("staff_campus_active_idx").on(table.campusId, table.active), index("staff_campus_email_idx").on(table.campusId, table.contactEmail)],
);

export const teacherAssignments = pgTable(
  "teacher_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id").notNull().references(() => staff.id),
    classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
    subjectId: uuid("subject_id").notNull().references(() => subjects.id),
    active: boolean("active").notNull().default(true),
  },
  (table) => [uniqueIndex("teacher_assignments_unique").on(table.staffId, table.classArmId, table.subjectId)],
);

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
    recordedBy: uuid("recorded_by").notNull().references(() => profiles.id),
    attendanceDate: date("attendance_date").notNull(),
    status: attendanceStatusEnum("status").notNull(),
    note: varchar("note", { length: 240 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("attendance_student_date_unique").on(table.studentId, table.attendanceDate), index("attendance_campus_date_idx").on(table.campusId, table.attendanceDate)],
);

export const staffAttendanceRecords = pgTable(
  "staff_attendance_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id").notNull().references(() => staff.id),
    attendanceDate: date("attendance_date").notNull(),
    status: attendanceStatusEnum("status").notNull(),
    recordedBy: uuid("recorded_by").notNull().references(() => profiles.id),
    note: varchar("note", { length: 240 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("staff_attendance_staff_date_unique").on(table.staffId, table.attendanceDate)],
);

export const assessmentScores = pgTable(
  "assessment_scores",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    subjectId: uuid("subject_id").notNull().references(() => subjects.id),
    termId: uuid("term_id").notNull().references(() => academicTerms.id),
    ca1: numeric("ca1", { precision: 6, scale: 2 }).notNull().default("0"),
    ca2: numeric("ca2", { precision: 6, scale: 2 }).notNull().default("0"),
    examination: numeric("examination", { precision: 6, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 6, scale: 2 }).notNull().default("0"),
    grade: varchar("grade", { length: 8 }),
    subjectRemark: varchar("subject_remark", { length: 180 }),
    teacherComment: text("teacher_comment"),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    enteredBy: uuid("entered_by").notNull().references(() => profiles.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex("assessment_student_subject_term_unique").on(table.studentId, table.subjectId, table.termId), index("assessment_campus_term_idx").on(table.campusId, table.termId, table.approvalStatus)],
);

export const reportCards = pgTable(
  "report_cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    termId: uuid("term_id").notNull().references(() => academicTerms.id),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull().default({}),
    approvalStatus: approvalStatusEnum("approval_status").notNull().default("draft"),
    reportTypeId: uuid("report_type_id").notNull().references(() => reportTypes.id),
    classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
    ratings: jsonb("ratings").$type<Record<string, number>>().notNull().default({}),
    teacherComment: text("teacher_comment").notNull().default(""),
    headComment: text("head_comment"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    generatedBy: uuid("generated_by").notNull().references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("report_cards_student_type_unique").on(table.studentId, table.reportTypeId), index("report_cards_campus_term_idx").on(table.campusId, table.termId)],
);

export const feeInvoices = pgTable(
  "fee_invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    termId: uuid("term_id").references(() => academicTerms.id),
    invoiceNumber: varchar("invoice_number", { length: 80 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("NGN"),
    amountDue: numeric("amount_due", { precision: 12, scale: 2 }).notNull(),
    amountPaid: numeric("amount_paid", { precision: 12, scale: 2 }).notNull().default("0"),
    status: invoiceStatusEnum("status").notNull().default("unpaid"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("fee_invoices_number_unique").on(table.invoiceNumber), index("fee_invoices_student_status_idx").on(table.studentId, table.status), index("fee_invoices_campus_idx").on(table.campusId, table.status)],
);

export const feeInvoiceItems = pgTable(
  "fee_invoice_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id").notNull().references(() => feeInvoices.id),
    description: varchar("description", { length: 180 }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  },
);

export const feeTransactions = pgTable(
  "fee_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id").notNull().references(() => feeInvoices.id),
    provider: varchar("provider", { length: 30 }).notNull(),
    providerReference: varchar("provider_reference", { length: 120 }).notNull(),
    providerEventId: varchar("provider_event_id", { length: 140 }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("NGN"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    receiptNumber: varchar("receipt_number", { length: 80 }),
    providerResponse: jsonb("provider_response").$type<Record<string, unknown>>().notNull().default({}),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("fee_transactions_provider_reference_unique").on(table.providerReference), index("fee_transactions_invoice_status_idx").on(table.invoiceId, table.status)],
);

export const admissionEnquiries = pgTable(
  "admission_enquiries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    referenceNumber: varchar("reference_number", { length: 32 }).notNull(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    guardianName: varchar("guardian_name", { length: 180 }).notNull(),
    relationship: varchar("relationship", { length: 60 }).notNull(),
    phone: varchar("phone", { length: 40 }).notNull(),
    whatsApp: varchar("whatsapp", { length: 40 }),
    email: varchar("email", { length: 254 }).notNull(),
    residentialAddress: text("residential_address").notNull(),
    studentName: varchar("student_name", { length: 180 }).notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: varchar("gender", { length: 30 }).notNull(),
    currentSchool: varchar("current_school", { length: 180 }),
    currentClass: varchar("current_class", { length: 100 }),
    applyingFor: varchar("applying_for", { length: 100 }).notNull(),
    preferredSession: varchar("preferred_session", { length: 30 }).notNull(),
    preferredTerm: varchar("preferred_term", { length: 40 }).notNull(),
    previousSchool: varchar("previous_school", { length: 180 }),
    reasonForChoosing: text("reason_for_choosing"),
    supportRequirements: text("support_requirements"),
    message: text("message"),
    privacyConsent: boolean("privacy_consent").notNull(),
    status: admissionStatusEnum("status").notNull().default("new"),
    internalNotes: text("internal_notes"),
    interviewAt: timestamp("interview_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("admission_enquiries_reference_unique").on(table.referenceNumber),
    index("admission_enquiries_campus_status_idx").on(table.campusId, table.status, table.createdAt),
    index("admission_enquiries_campus_created_idx").on(table.campusId, table.createdAt),
  ],
);

export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").references(() => campuses.id),
    admissionEnquiryId: uuid("admission_enquiry_id").references(() => admissionEnquiries.id),
    category: varchar("category", { length: 50 }).notNull(),
    recipient: varchar("recipient", { length: 254 }).notNull(),
    subject: varchar("subject", { length: 240 }).notNull(),
    textBody: text("text_body").notNull(),
    htmlBody: text("html_body"),
    status: deliveryStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    lastError: varchar("last_error", { length: 500 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [index("email_outbox_pending_idx").on(table.status, table.nextAttemptAt), index("email_outbox_campus_idx").on(table.campusId, table.createdAt)],
);

export const cbtQuestionBanks = pgTable(
  "cbt_question_banks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    classArmId: uuid("class_arm_id").references(() => classArms.id),
    subjectId: uuid("subject_id").notNull().references(() => subjects.id),
    topic: varchar("topic", { length: 120 }),
    name: varchar("name", { length: 160 }).notNull(),
    createdBy: uuid("created_by").notNull().references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("cbt_question_banks_campus_subject_idx").on(table.campusId, table.subjectId)],
);

export const cbtQuestions = pgTable(
  "cbt_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bankId: uuid("bank_id").notNull().references(() => cbtQuestionBanks.id),
    type: cbtQuestionTypeEnum("type").notNull(),
    prompt: text("prompt").notNull(),
    topic: varchar("topic", { length: 120 }),
    imageUrl: text("image_url"),
    options: jsonb("options").$type<Array<{ id: string; text: string; imageUrl?: string }>>().notNull().default([]),
    marks: numeric("marks", { precision: 6, scale: 2 }).notNull().default("1"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("cbt_questions_bank_idx").on(table.bankId, table.active)],
);

export const cbtQuestionKeys = pgTable("cbt_question_keys", {
  questionId: uuid("question_id").primaryKey().references(() => cbtQuestions.id),
  answerKey: text("answer_key").notNull(),
  explanation: text("explanation"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const cbtExaminations = pgTable(
  "cbt_examinations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").notNull().references(() => campuses.id),
    bankId: uuid("bank_id").notNull().references(() => cbtQuestionBanks.id),
    classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
    title: varchar("title", { length: 180 }).notNull(),
    examCode: varchar("exam_code", { length: 32 }),
    instructions: text("instructions").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull(),
    opensAt: timestamp("opens_at", { withTimezone: true }),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    revealAnswersAt: timestamp("reveal_answers_at", { withTimezone: true }),
    allowResume: boolean("allow_resume").notNull().default(false),
    showScoreImmediately: boolean("show_score_immediately").notNull().default(true),
    randomizeQuestions: boolean("randomize_questions").notNull().default(false),
    randomizeOptions: boolean("randomize_options").notNull().default(false),
    createdBy: uuid("created_by").notNull().references(() => profiles.id),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("cbt_examinations_exam_code_unique").on(table.examCode), index("cbt_examinations_campus_class_idx").on(table.campusId, table.classArmId, table.published)],
);

export const cbtExamQuestions = pgTable(
  "cbt_exam_questions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    examinationId: uuid("examination_id").notNull().references(() => cbtExaminations.id),
    questionId: uuid("question_id").notNull().references(() => cbtQuestions.id),
    position: integer("position").notNull(),
    marks: numeric("marks", { precision: 6, scale: 2 }).notNull().default("1"),
  },
  (table) => [uniqueIndex("cbt_exam_question_unique").on(table.examinationId, table.questionId), uniqueIndex("cbt_exam_position_unique").on(table.examinationId, table.position)],
);

export const cbtAttempts = pgTable(
  "cbt_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    attemptUid: uuid("attempt_uid").notNull().defaultRandom(),
    examinationId: uuid("examination_id").notNull().references(() => cbtExaminations.id),
    studentId: uuid("student_id").notNull().references(() => students.id),
    status: cbtAttemptStatusEnum("status").notNull().default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    score: numeric("score", { precision: 8, scale: 2 }),
    serverRevision: integer("server_revision").notNull().default(0),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("cbt_attempt_uid_unique").on(table.attemptUid), uniqueIndex("cbt_attempt_student_exam_unique").on(table.examinationId, table.studentId), index("cbt_attempts_exam_status_idx").on(table.examinationId, table.status)],
);

export const cbtAnswers = pgTable(
  "cbt_answers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    attemptId: uuid("attempt_id").notNull().references(() => cbtAttempts.id),
    questionId: uuid("question_id").notNull().references(() => cbtQuestions.id),
    answerPayload: jsonb("answer_payload").$type<unknown>(),
    flagged: boolean("flagged").notNull().default(false),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true }),
    serverUpdatedAt: timestamp("server_updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("cbt_answers_attempt_question_unique").on(table.attemptId, table.questionId)],
);

export const cbtSyncRecords = pgTable(
  "cbt_sync_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    attemptId: uuid("attempt_id").notNull().references(() => cbtAttempts.id),
    clientSubmissionId: uuid("client_submission_id").notNull(),
    status: varchar("status", { length: 30 }).notNull().default("received"),
    conflictDetails: jsonb("conflict_details").$type<Record<string, unknown>>().notNull().default({}),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("cbt_sync_client_submission_unique").on(table.clientSubmissionId), index("cbt_sync_attempt_idx").on(table.attemptId, table.receivedAt)],
);

export const announcements = pgTable(
  "announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").references(() => campuses.id),
    classArmId: uuid("class_arm_id").references(() => classArms.id),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    imageUrl: text("image_url"),
    audience: varchar("audience", { length: 30 }).notNull().default("all"),
    published: boolean("published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: uuid("created_by").notNull().references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("announcements_campus_published_idx").on(table.campusId, table.published, table.publishedAt)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    profileId: uuid("profile_id").notNull().references(() => profiles.id),
    campusId: uuid("campus_id").references(() => campuses.id),
    category: varchar("category", { length: 50 }).notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_profile_read_idx").on(table.profileId, table.readAt, table.createdAt)],
);

export const schoolEvents = pgTable(
  "school_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").references(() => campuses.id),
    title: varchar("title", { length: 180 }).notNull(),
    summary: text("summary").notNull().default(""),
    imageUrl: text("image_url"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    location: varchar("location", { length: 180 }),
    published: boolean("published").notNull().default(false),
    createdBy: uuid("created_by").references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("school_events_published_date_idx").on(table.published, table.startsAt)],
);

export const websiteContent = pgTable("website_content", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull().default({}),
  updatedBy: uuid("updated_by").references(() => profiles.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const websiteSlides = pgTable(
  "website_slides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    imageUrl: text("image_url").notNull(),
    altText: varchar("alt_text", { length: 180 }).notNull(),
    eyebrow: varchar("eyebrow", { length: 80 }),
    headline: varchar("headline", { length: 200 }).notNull(),
    caption: text("caption"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    updatedBy: uuid("updated_by").references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("website_slides_active_order_idx").on(table.active, table.sortOrder)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorProfileId: uuid("actor_profile_id").references(() => profiles.id),
    campusId: uuid("campus_id").references(() => campuses.id),
    action: varchar("action", { length: 100 }).notNull(),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 100 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_logs_campus_created_idx").on(table.campusId, table.createdAt), index("audit_logs_actor_created_idx").on(table.actorProfileId, table.createdAt)],
);

export const scheduledJobRuns = pgTable(
  "scheduled_job_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobName: varchar("job_name", { length: 100 }).notNull(),
    runKey: varchar("run_key", { length: 160 }).notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("scheduled_job_runs_key_unique").on(table.jobName, table.runKey), index("scheduled_job_runs_status_idx").on(table.status, table.startedAt)],
);

export const classTeachers = pgTable("class_teachers", {
  classArmId: uuid("class_arm_id").primaryKey().references(() => classArms.id),
  staffId: uuid("staff_id").notNull().references(() => staff.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Filled by a database trigger on class_teachers; the application only reads it.
export const classTeacherHistory = pgTable("class_teacher_history", {
  id: uuid("id").defaultRandom().primaryKey(),
  classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
  staffId: uuid("staff_id").notNull().references(() => staff.id),
  fromAt: timestamp("from_at", { withTimezone: true }).notNull().defaultNow(),
  toAt: timestamp("to_at", { withTimezone: true }),
});

export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(1),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

export const assessments = pgTable("assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  campusId: uuid("campus_id").notNull().references(() => campuses.id),
  termId: uuid("term_id").notNull().references(() => academicTerms.id),
  name: text("name").notNull(),
  maxScore: numeric("max_score", { precision: 6, scale: 2 }).notNull(),
  classArmIds: jsonb("class_arm_ids").$type<string[]>().notNull(),
  subjectIds: jsonb("subject_ids").$type<string[]>().notNull(),
  active: boolean("active").notNull().default(true),
}, (t) => [uniqueIndex("assessments_campus_id_term_id_name_key").on(t.campusId, t.termId, t.name)]);

export const componentScores = pgTable("component_scores", {
  assessmentId: uuid("assessment_id").notNull().references(() => assessments.id),
  studentId: uuid("student_id").notNull().references(() => students.id),
  subjectId: uuid("subject_id").notNull().references(() => subjects.id),
  classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
  score: numeric("score", { precision: 6, scale: 2 }).notNull(),
  enteredBy: uuid("entered_by").notNull().references(() => profiles.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.assessmentId, t.studentId, t.subjectId] })]);

export const reportTypes = pgTable("report_types", {
  id: uuid("id").defaultRandom().primaryKey(),
  campusId: uuid("campus_id").notNull().references(() => campuses.id),
  termId: uuid("term_id").notNull().references(() => academicTerms.id),
  name: text("name").notNull(),
  heading: text("heading").notNull().default(""),
  columns: jsonb("columns").$type<{ label: string; max: number; assessmentIds: string[] }[]>().notNull(),
  resumesOn: date("resumes_on"),
}, (t) => [uniqueIndex("report_types_campus_id_term_id_name_key").on(t.campusId, t.termId, t.name)]);

export const reportSettings = pgTable("report_settings", {
  campusId: uuid("campus_id").primaryKey().references(() => campuses.id),
  motto: text("motto").notNull(),
  headHigh: text("head_high").notNull(),
  headMid: text("head_mid").notNull(),
  headLow: text("head_low").notNull(),
});

export const classroomPosts = pgTable("classroom_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  campusId: uuid("campus_id").notNull().references(() => campuses.id),
  classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
  subjectId: uuid("subject_id").notNull().references(() => subjects.id),
  kind: text("kind").$type<"note" | "assignment">().notNull(),
  body: text("body").notNull(),
  linkUrl: text("link_url").notNull().default(""),
  filePath: text("file_path"),
  fileName: text("file_name"),
  dueOn: date("due_on"),
  authorId: uuid("author_id").notNull().references(() => profiles.id),
  authorName: text("author_name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A pupil takes every subject of their arm except those listed here. */
export const studentSubjectExclusions = pgTable("student_subject_exclusions", {
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id").notNull().references(() => subjects.id, { onDelete: "cascade" }),
}, (table) => [uniqueIndex("student_subject_exclusions_unique").on(table.studentId, table.subjectId)]);

export const communicationMessages = pgTable("communication_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  campusId: uuid("campus_id").notNull().references(() => campuses.id),
  classArmId: uuid("class_arm_id").notNull().references(() => classArms.id),
  parentId: uuid("parent_id"),
  authorId: uuid("author_id").notNull(),
  authorName: text("author_name").notNull(),
  fromStaff: boolean("from_staff").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
