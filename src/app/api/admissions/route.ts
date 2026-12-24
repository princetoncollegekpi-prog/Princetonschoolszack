import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { admissionEnquiries, emailOutbox } from "@/db/schema";
import { ensureDefaultCampuses, getCampusBySlug } from "@/lib/default-campuses";
import { processEmailOutbox } from "@/lib/email-outbox";
import { tooManyAttempts } from "@/lib/login-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function field(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

function validEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > 24_000) return NextResponse.json({ error: "The enquiry is too large." }, { status: 413 });
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid form");
  } catch {
    return NextResponse.json({ error: "Please check the form and try again." }, { status: 400 });
  }

  // A hidden field catches basic automated submissions without collecting visitor data.
  if (field(body.website, 200)) return NextResponse.json({ ok: true, referenceNumber: "" }, { status: 202 });

  const campusSlug = field(body.campus, 80).toLowerCase();
  const guardianName = field(body.guardianName, 180);
  const relationship = field(body.relationship, 60);
  const phone = field(body.phone, 40);
  const whatsApp = field(body.whatsApp, 40);
  const email = field(body.email, 254).toLowerCase();
  const residentialAddress = field(body.residentialAddress, 900);
  const studentName = field(body.studentName, 180);
  const dateOfBirth = field(body.dateOfBirth, 10);
  const gender = field(body.gender, 30);
  const currentSchool = field(body.currentSchool, 180);
  const currentClass = field(body.currentClass, 100);
  const applyingFor = field(body.applyingFor, 100);
  const preferredSession = field(body.preferredSession, 30);
  const preferredTerm = field(body.preferredTerm, 40);
  const previousSchool = field(body.previousSchool, 180);
  const reasonForChoosing = field(body.reasonForChoosing, 1200);
  const supportRequirements = field(body.supportRequirements, 1200);
  const message = field(body.message, 1800);
  const privacyConsent = body.privacyConsent === true;
  const dobValid = /^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) && !Number.isNaN(Date.parse(`${dateOfBirth}T00:00:00.000Z`));
  const dobInFuture = dobValid && new Date(`${dateOfBirth}T00:00:00.000Z`).getTime() > Date.now();

  if (
    !/^(nursery|primary|college)$/.test(campusSlug) ||
    guardianName.length < 2 || relationship.length < 2 || phone.length < 7 || !validEmail(email) ||
    residentialAddress.length < 6 || studentName.length < 2 || !dobValid || dobInFuture ||
    !["Female", "Male", "Prefer not to say"].includes(gender) || applyingFor.length < 2 ||
    !/^[0-9]{4}\/[0-9]{4}$/.test(preferredSession) || !["First Term", "Second Term", "Third Term"].includes(preferredTerm) || !privacyConsent
  ) {
    return NextResponse.json({ error: "Complete the required fields, verify the date and consent, then submit again." }, { status: 422 });
  }

  // Only a hash of the address is stored. More than 10 in 15 minutes is blocked.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await tooManyAttempts(`enquiry:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`)) {
    return NextResponse.json({ error: "Too many enquiries from this connection. Please wait 15 minutes and try again." }, { status: 429 });
  }

  try {
    await ensureDefaultCampuses();
    const campus = await getCampusBySlug(campusSlug);
    if (!campus?.active) return NextResponse.json({ error: "The selected campus is not accepting enquiries right now." }, { status: 404 });

    const referenceNumber = `PS-${new Date().getFullYear()}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const escapedName = escapeHtml(guardianName);
    const escapedStudent = escapeHtml(studentName);
    const escapedCampus = escapeHtml(campus.name);
    const submittedAt = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date());
    const campusInbox = campus.admissionsEmail?.trim() || process.env[`${campusSlug.toUpperCase()}_ADMISSIONS_EMAIL`]?.trim();
    const central = process.env.SUPER_ADMIN_EMAIL?.trim();
    const applicantText = `Dear ${guardianName},\n\nThank you for contacting Princeton Schools about ${studentName}. Your enquiry reference is ${referenceNumber}. The ${campus.name} admissions team will follow up using the contact details you provided.\n\nPrinceton Schools Admissions`;
    const applicantHtml = `<p>Dear ${escapedName},</p><p>Thank you for contacting Princeton Schools about <strong>${escapedStudent}</strong>. Your enquiry reference is <strong>${referenceNumber}</strong>.</p><p>The ${escapedCampus} admissions team will follow up using the contact details you provided.</p><p>Princeton Schools Admissions</p>`;
    const staffText = [
      `New ${campus.name} admission enquiry ${referenceNumber}`,
      `Submitted: ${submittedAt} (Lagos time)`,
      `Guardian: ${guardianName} (${relationship})`,
      `Phone: ${phone}${whatsApp ? ` | WhatsApp: ${whatsApp}` : ""}`,
      `Email: ${email}`,
      `Address: ${residentialAddress}`,
      `Prospective student: ${studentName} | DOB: ${dateOfBirth} | Gender: ${gender}`,
      `Current school/class: ${currentSchool || "Not provided"} / ${currentClass || "Not provided"}`,
      `Applying for: ${applyingFor} | ${preferredSession}, ${preferredTerm}`,
      `Previous school: ${previousSchool || "Not provided"}`,
      `Reason: ${reasonForChoosing || "Not provided"}`,
      `Learning support: ${supportRequirements || "Not provided"}`,
      `Additional message: ${message || "Not provided"}`,
    ].join("\n");
    const staffHtml = `<h2>New ${escapedCampus} admission enquiry</h2><p><strong>Reference:</strong> ${referenceNumber}<br><strong>Submitted:</strong> ${submittedAt} (Lagos time)</p><p><strong>Guardian:</strong> ${escapeHtml(guardianName)} (${escapeHtml(relationship)})<br><strong>Phone:</strong> ${escapeHtml(phone)}<br><strong>Email:</strong> ${escapeHtml(email)}<br><strong>WhatsApp:</strong> ${escapeHtml(whatsApp || "Not provided")}<br><strong>Address:</strong> ${escapeHtml(residentialAddress)}</p><p><strong>Prospective student:</strong> ${escapedStudent}<br><strong>Date of birth:</strong> ${dateOfBirth}<br><strong>Gender:</strong> ${escapeHtml(gender)}<br><strong>Applying for:</strong> ${escapeHtml(applyingFor)}<br><strong>Preferred intake:</strong> ${escapeHtml(preferredSession)} · ${escapeHtml(preferredTerm)}</p><p><strong>Current school/class:</strong> ${escapeHtml(currentSchool || "Not provided")} / ${escapeHtml(currentClass || "Not provided")}<br><strong>Previous school:</strong> ${escapeHtml(previousSchool || "Not provided")}</p><p><strong>Reason:</strong> ${escapeHtml(reasonForChoosing || "Not provided")}<br><strong>Support requirements:</strong> ${escapeHtml(supportRequirements || "Not provided")}<br><strong>Additional message:</strong> ${escapeHtml(message || "Not provided")}</p>`;

    const jobRecipients = [
      ...(campusInbox ? [{ recipient: campusInbox, category: "campus_admission", subject: `New ${campus.name} enquiry · ${referenceNumber}`, textBody: staffText, htmlBody: staffHtml }] : []),
      { recipient: email, category: "applicant_acknowledgement", subject: `We received your Princeton Schools enquiry · ${referenceNumber}`, textBody: applicantText, htmlBody: applicantHtml },
      ...(central && central.toLowerCase() !== campusInbox?.toLowerCase() ? [{ recipient: central, category: "central_admission_notice", subject: `New ${campus.name} enquiry · ${referenceNumber}`, textBody: staffText, htmlBody: staffHtml }] : []),
    ];

    const [created] = await db.transaction(async (tx) => {
      const [enquiry] = await tx
        .insert(admissionEnquiries)
        .values({
          referenceNumber,
          campusId: campus.id,
          guardianName,
          relationship,
          phone,
          whatsApp: whatsApp || null,
          email,
          residentialAddress,
          studentName,
          dateOfBirth,
          gender,
          currentSchool: currentSchool || null,
          currentClass: currentClass || null,
          applyingFor,
          preferredSession,
          preferredTerm,
          previousSchool: previousSchool || null,
          reasonForChoosing: reasonForChoosing || null,
          supportRequirements: supportRequirements || null,
          message: message || null,
          privacyConsent,
        })
        .returning({ id: admissionEnquiries.id, referenceNumber: admissionEnquiries.referenceNumber });

      if (jobRecipients.length) {
        await tx.insert(emailOutbox).values(jobRecipients.map((job) => ({ ...job, campusId: campus.id, admissionEnquiryId: enquiry.id })));
      }
      return [enquiry];
    });

    if (process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL) {
      try {
        await processEmailOutbox(Math.min(jobRecipients.length, 4));
      } catch (error) {
        console.error("Admission email dispatch failed; enquiry remains saved in the outbox", error);
      }
    }

    return NextResponse.json({ ok: true, referenceNumber: created.referenceNumber, campus: campus.name }, { status: 201 });
  } catch (error) {
    console.error("Admission enquiry could not be saved", error);
    return NextResponse.json({ error: "We could not save your enquiry right now. Please try again shortly." }, { status: 503 });
  }
}
