"use client";

import { useMemo, useState } from "react";

type EnquiryStatus = "new" | "reviewing" | "interview_scheduled" | "shortlisted" | "approved" | "rejected";
type Enquiry = {
  id: string;
  referenceNumber: string;
  guardianName: string;
  relationship: string;
  phone: string;
  whatsApp: string | null;
  email: string;
  residentialAddress: string;
  studentName: string;
  dateOfBirth: string;
  gender: string;
  currentSchool: string | null;
  currentClass: string | null;
  applyingFor: string;
  preferredSession: string;
  preferredTerm: string;
  previousSchool: string | null;
  reasonForChoosing: string | null;
  supportRequirements: string | null;
  message: string | null;
  status: EnquiryStatus;
  internalNotes: string | null;
  interviewAt: string | null;
  createdAt: string;
};

const statusLabels: Record<EnquiryStatus, string> = {
  new: "New",
  reviewing: "In review",
  interview_scheduled: "Interview scheduled",
  shortlisted: "Shortlisted",
  approved: "Approved",
  rejected: "Not proceeding",
};
const statuses = Object.keys(statusLabels) as EnquiryStatus[];

export function AdmissionInbox({ initialEnquiries, campus }: { initialEnquiries: Enquiry[]; campus: string }) {
  const [enquiries, setEnquiries] = useState(initialEnquiries);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const visible = useMemo(() => enquiries.filter((enquiry) => {
    const query = search.toLowerCase().trim();
    const matchesQuery = !query || [enquiry.studentName, enquiry.guardianName, enquiry.referenceNumber, enquiry.email, enquiry.phone].some((value) => value.toLowerCase().includes(query));
    return matchesQuery && (filter === "all" || enquiry.status === filter);
  }), [enquiries, search, filter]);

  async function update(id: string, changes: Partial<Pick<Enquiry, "status" | "internalNotes" | "interviewAt">>) {
    const original = enquiries.find((enquiry) => enquiry.id === id);
    if (!original) return;
    setBusyId(id);
    setNotice("");
    setError("");
    setEnquiries((items) => items.map((item) => item.id === id ? { ...item, ...changes } : item));
    try {
      const response = await fetch(`/api/portal/admissions/${id}?campus=${encodeURIComponent(campus)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The enquiry could not be updated.");
      setNotice("Enquiry updated and saved.");
    } catch (updateError) {
      setEnquiries((items) => items.map((item) => item.id === id ? original : item));
      setError(updateError instanceof Error ? updateError.message : "Unable to update this enquiry.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="inbox-wrap">
      <div className="inbox-toolbar">
        <label className="inbox-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search student, parent or reference" aria-label="Search admission enquiries" /></label>
        <label className="inbox-filter"><span>Show</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
      </div>
      {notice && <p className="workspace-toast" role="status">✓ {notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {visible.length === 0 ? <div className="workspace-empty"><span>✳</span><h3>{enquiries.length ? "No enquiries match this view." : "No admission enquiries yet."}</h3><p>{enquiries.length ? "Try another search or status filter." : "New enquiries for this campus will appear here as soon as a parent submits the public form."}</p></div> : (
        <div className="inbox-list">
          {visible.map((enquiry) => (
            <article className="inbox-card" key={enquiry.id}>
              <div className="inbox-card__top"><div><span className="inbox-card__reference">{enquiry.referenceNumber}</span><time dateTime={enquiry.createdAt}>{new Date(enquiry.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</time></div><span className={`status-pill status-pill--${enquiry.status}`}>{statusLabels[enquiry.status]}</span></div>
              <div className="inbox-card__main">
                <div className="inbox-card__student"><span className="inbox-card__avatar">{enquiry.studentName.split(/\s+/).map((name) => name[0]).slice(0, 2).join("").toUpperCase()}</span><div><p className="inbox-card__label">Prospective student</p><h3>{enquiry.studentName}</h3><p>{enquiry.applyingFor} · {enquiry.preferredSession}, {enquiry.preferredTerm}</p></div></div>
                <div className="inbox-card__guardian"><p className="inbox-card__label">Parent / guardian</p><strong>{enquiry.guardianName}</strong><p>{enquiry.relationship} · <a href={`tel:${enquiry.phone}`}>{enquiry.phone}</a></p><a href={`mailto:${enquiry.email}`}>{enquiry.email}</a></div>
              </div>
              <details className="inbox-card__details"><summary>Applicant details & notes <span aria-hidden="true">＋</span></summary>
                <div className="enquiry-details-grid">
                  <div><span>Date of birth</span><strong>{enquiry.dateOfBirth}</strong></div><div><span>Gender</span><strong>{enquiry.gender}</strong></div>
                  <div><span>Current school / class</span><strong>{[enquiry.currentSchool, enquiry.currentClass].filter(Boolean).join(" · ") || "Not provided"}</strong></div>
                  <div><span>Previous school</span><strong>{enquiry.previousSchool || "Not provided"}</strong></div>
                  <div><span>Home address</span><strong>{enquiry.residentialAddress}</strong></div>
                  <div><span>WhatsApp</span><strong>{enquiry.whatsApp || "Same as phone / not provided"}</strong></div>
                  <div className="enquiry-details-grid__wide"><span>Reason for choosing Princeton</span><strong>{enquiry.reasonForChoosing || "Not provided"}</strong></div>
                  <div className="enquiry-details-grid__wide"><span>Support requirements</span><strong>{enquiry.supportRequirements || "Not provided"}</strong></div>
                  <div className="enquiry-details-grid__wide"><span>Additional message</span><strong>{enquiry.message || "Not provided"}</strong></div>
                </div>
                <div className="inbox-card__actions">
                  <label className="field"><span>Application status</span><select value={enquiry.status} disabled={busyId === enquiry.id} onChange={(event) => void update(enquiry.id, { status: event.target.value as EnquiryStatus })}>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
                  <label className="field"><span>Interview date & time (optional)</span><input type="datetime-local" value={enquiry.interviewAt ? new Date(enquiry.interviewAt).toISOString().slice(0, 16) : ""} disabled={busyId === enquiry.id} onChange={(event) => void update(enquiry.id, { interviewAt: event.target.value ? new Date(event.target.value).toISOString() : "" })} /></label>
                </div>
                <label className="field inbox-notes"><span>Private campus notes <small>Visible only to authorised campus staff</small></span><textarea defaultValue={enquiry.internalNotes ?? ""} maxLength={5000} rows={3} disabled={busyId === enquiry.id} id={`notes-${enquiry.id}`} /></label>
                <button type="button" className="button button--burgundy inbox-save" disabled={busyId === enquiry.id} onClick={() => { const notes = document.getElementById(`notes-${enquiry.id}`) as HTMLTextAreaElement | null; void update(enquiry.id, { internalNotes: notes?.value ?? "" }); }}>{busyId === enquiry.id ? "Saving…" : "Save internal notes"}</button>
              </details>
            </article>
          ))}
        </div>
      )}
      <p className="inbox-result-count">Showing {visible.length} of {enquiries.length} enquiries</p>
    </div>
  );
}
