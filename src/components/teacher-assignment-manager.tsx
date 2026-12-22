"use client";
import { SelectAll } from "@/components/select-all";

import { useEffect, useState } from "react";

type Option = { id: string; [key: string]: string | null | undefined };
type Assignment = { id: string; staffName: string; staffNumber: string; className: string; armName: string; subjectName: string };

export function TeacherAssignmentManager({ campus }: { campus: string }) {
  const [staff, setStaff] = useState<Option[]>([]);
  const [arms, setArms] = useState<Option[]>([]);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [staffResponse, cbtResponse, assignmentResponse] = await Promise.all([
          fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
          fetch(`/api/portal/cbt?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
          fetch(`/api/portal/staff/assignments?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
        ]);
        const staffData = await staffResponse.json() as { staff?: Option[] };
        const cbtData = await cbtResponse.json() as { arms?: Option[]; subjects?: Option[] };
        const assignmentData = await assignmentResponse.json() as { assignments?: Assignment[] };
        if (!active) return;
        if (staffResponse.ok) setStaff(staffData.staff ?? []);
        if (cbtResponse.ok) { setArms(cbtData.arms ?? []); setSubjects(cbtData.subjects ?? []); }
        if (assignmentResponse.ok) setAssignments(assignmentData.assignments ?? []);
      } catch {
        if (active) setError("Teacher assignment data could not be loaded.");
      }
    })();
    return () => { active = false; };
  }, [campus]);

  async function load() {
    const [staffResponse, cbtResponse, assignmentResponse] = await Promise.all([
      fetch(`/api/portal/staff?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
      fetch(`/api/portal/cbt?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
      fetch(`/api/portal/staff/assignments?campus=${encodeURIComponent(campus)}`, { cache: "no-store" }),
    ]);
    const staffData = await staffResponse.json() as { staff?: Option[] };
    const cbtData = await cbtResponse.json() as { arms?: Option[]; subjects?: Option[] };
    const assignmentData = await assignmentResponse.json() as { assignments?: Assignment[] };
    if (staffResponse.ok) setStaff(staffData.staff ?? []);
    if (cbtResponse.ok) { setArms(cbtData.arms ?? []); setSubjects(cbtData.subjects ?? []); }
    if (assignmentResponse.ok) setAssignments(assignmentData.assignments ?? []);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/portal/staff/assignments?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ staffId: values.get("staffId"), classArmIds: values.getAll("classArmIds"), subjectIds: values.getAll("subjectIds") }) });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Assignment could not be saved.");
      setNotice(result.message ?? "Assignment saved."); form.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Assignment could not be saved."); }
    finally { setBusy(false); }
  }

  return (
    <section className="workspace-panel" style={{ marginTop: 14 }}>
      <div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Class access</p><h2>Assign subject teachers.</h2></div><span className="workspace-panel__symbol">▦</span></div>
      <p>Link a staff member to a class arm and taught subject. Teachers then see the class register, prepare login slips and manage CBT for that assignment.</p>
      <form className="assignment-form" onSubmit={submit}>
        <label className="field"><span>Teacher / staff member</span><select name="staffId" required defaultValue=""><option value="" disabled>Choose staff</option>{staff.map((item) => <option key={item.id} value={item.id}>{item.fullName} · {item.staffNumber}</option>)}</select></label>
        <label className="field"><span>Class arms</span><select name="classArmIds" multiple size={6} required>{arms.map((item) => <option key={item.id} value={item.id}>{item.className} · {item.armName}</option>)}</select><SelectAll /></label>
        <label className="field"><span>Subjects</span><select name="subjectIds" multiple size={6} required>{subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><SelectAll /></label>
        <button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Assign teacher"}</button>
      </form>
      {notice && <p className="workspace-toast" role="status">✓ {notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}
      {assignments.length > 0 && <div className="student-table-wrap" style={{ marginTop: 14 }}><table className="student-table"><thead><tr><th>Teacher</th><th>Class arm</th><th>Subject</th><th></th></tr></thead><tbody>{assignments.map((assignment) => <tr key={assignment.id}><td><strong>{assignment.staffName}</strong><small>{assignment.staffNumber}</small></td><td>{assignment.className} {assignment.armName}</td><td>{assignment.subjectName}</td><td><button type="button" onClick={async () => { const r = await fetch(`/api/portal/staff/access?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "remove_assignment", assignmentId: assignment.id }) }); if (r.ok) await load(); else setError("Assignment could not be removed."); }}>Remove</button></td></tr>)}</tbody></table></div>}
    </section>
  );
}
