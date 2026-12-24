"use client";

import { useState } from "react";

type CampusChoice = { slug: string; name: string };

const currentYear = new Date().getFullYear();
const sessions = [0, 1, 2].map((offset) => `${currentYear + offset}/${currentYear + offset + 1}`);

export function AdmissionsForm({ campuses }: { campuses: CampusChoice[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload: Record<string, string | boolean> = Object.fromEntries(
      [...formData.entries()].map(([key, value]) => [key, typeof value === "string" ? value : ""]),
    );
    payload.privacyConsent = formData.get("privacyConsent") === "on";

    try {
      const response = await fetch("/api/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: string; referenceNumber?: string };
      if (!response.ok || !result.referenceNumber) throw new Error(result.error ?? "Your enquiry could not be submitted.");
      setReference(result.referenceNumber);
      form.reset();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admissions-panel">
      {reference ? (
        <div className="form-success" role="status">
          <span className="form-success__icon" aria-hidden="true">✓</span>
          <p className="eyebrow eyebrow--dark">Enquiry received</p>
          <h3>Thank you for thinking of Princeton.</h3>
          <p>Thank you for contacting Princeton Schools. Your enquiry has been received successfully. Our team will get back to you shortly.</p><p>Please keep your reference number for follow-up.</p>
          <div className="reference-code"><span>Enquiry reference</span><strong>{reference}</strong></div>
          <button type="button" className="button button--burgundy" onClick={() => setReference("")}>Send another enquiry</button>
        </div>
      ) : (
        <form className="admissions-form" onSubmit={submit}>
          <div className="form-heading">
            <div><p className="eyebrow eyebrow--dark">We’d love to meet you</p><h3>Start a conversation.</h3></div>
            <span className="form-heading__required">* Required fields</span>
          </div>
          <fieldset>
            <legend><span>01</span> Parent / guardian</legend>
            <div className="form-grid">
              <label className="field"><span>Full name <b>*</b></span><input name="guardianName" autoComplete="name" maxLength={180} placeholder="Your full name" required /></label>
              <label className="field"><span>Relationship to student <b>*</b></span><select name="relationship" required defaultValue=""><option value="" disabled>Select relationship</option><option>Parent</option><option>Guardian</option><option>Other family member</option></select></label>
              <label className="field"><span>Phone number <b>*</b></span><input name="phone" type="tel" autoComplete="tel" maxLength={40} placeholder="+234 800 000 0000" required /></label>
              <label className="field"><span>WhatsApp number</span><input name="whatsApp" type="tel" maxLength={40} placeholder="If different from your phone" /></label>
              <label className="field"><span>Email address <b>*</b></span><input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required /></label>
              <label className="field field--wide"><span>Residential address <b>*</b></span><input name="residentialAddress" autoComplete="street-address" maxLength={900} placeholder="Street, area and city" required /></label>
            </div>
          </fieldset>
          <fieldset>
            <legend><span>02</span> Prospective student</legend>
            <div className="form-grid">
              <label className="field"><span>Student’s full name <b>*</b></span><input name="studentName" maxLength={180} placeholder="Student’s full name" required /></label>
              <label className="field"><span>Date of birth <b>*</b></span><input name="dateOfBirth" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
              <label className="field"><span>Gender <b>*</b></span><select name="gender" required defaultValue=""><option value="" disabled>Select</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select></label>
              <label className="field"><span>Campus of interest <b>*</b></span><select name="campus" required defaultValue={campuses.find((campus) => campus.slug === "college")?.slug ?? campuses[0]?.slug ?? ""}>{campuses.map((campus) => <option key={campus.slug} value={campus.slug}>{campus.name}</option>)}</select></label>
              <label className="field"><span>Current school</span><input name="currentSchool" maxLength={180} placeholder="If currently enrolled" /></label>
              <label className="field"><span>Current class</span><input name="currentClass" maxLength={100} placeholder="e.g. Primary 5" /></label>
              <label className="field"><span>Class applying for <b>*</b></span><input name="applyingFor" maxLength={100} placeholder="e.g. Nursery 2, Grade 7" required /></label>
              <label className="field"><span>Preferred academic session <b>*</b></span><select name="preferredSession" required defaultValue={sessions[0]}>{sessions.map((session) => <option key={session}>{session}</option>)}</select></label>
              <label className="field"><span>Preferred admission term <b>*</b></span><select name="preferredTerm" required defaultValue="First Term"><option>First Term</option><option>Second Term</option><option>Third Term</option></select></label>
              <label className="field"><span>Previous school</span><input name="previousSchool" maxLength={180} placeholder="If applicable" /></label>
            </div>
          </fieldset>
          <fieldset>
            <legend><span>03</span> A little more about your family</legend>
            <div className="form-grid">
              <label className="field field--wide"><span>What draws you to Princeton?</span><textarea name="reasonForChoosing" rows={3} maxLength={1200} placeholder="Tell us what matters most to your family." /></label>
              <label className="field field--wide"><span>Learning or support requirements</span><textarea name="supportRequirements" rows={3} maxLength={1200} placeholder="Share anything you would like our admissions team to know." /></label>
              <label className="field field--wide"><span>Additional message</span><textarea name="message" rows={3} maxLength={1800} placeholder="Questions, preferred contact time, or anything else." /></label>
            </div>
          </fieldset>
          <label className="privacy-consent"><input type="checkbox" name="privacyConsent" required /><span>I agree that Princeton Schools may use these details to respond to this enquiry. We will handle your information with care. <b>*</b></span></label>
          <div className="form-trap" aria-hidden="true"><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-footer">
            <p>Your enquiry goes directly to the admissions team for the campus you selected.</p>
            <button className="button button--burgundy" type="submit" disabled={busy}>{busy ? "Sending enquiry…" : "Send my enquiry"}<span aria-hidden="true">↗</span></button>
          </div>
        </form>
      )}
    </div>
  );
}
