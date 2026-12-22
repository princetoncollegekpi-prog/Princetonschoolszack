"use client";

type Pupil = { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string; classArmId: string | null; status: string };
type Arm = { id: string; className: string; armName: string };

export function StudentEditor({ pupils, arms, campus }: { pupils: Pupil[]; arms: Arm[]; campus: string }) {
  async function save(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(`/api/portal/students?campus=${encodeURIComponent(campus)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, id }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) return window.alert(result.error ?? "The record could not be saved.");
      window.location.reload();
    } catch { window.alert("The record could not be saved. Check your connection."); }
  }

  return (
    <details>
      <summary>Edit pupils, move class or mark as left</summary>
      {pupils.map((pupil) => (
        <form key={pupil.id} onSubmit={(event) => save(event, pupil.id)} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          <strong>{pupil.admissionNumber}</strong>
          <input name="firstName" aria-label="First name" defaultValue={pupil.firstName} required />
          <input name="middleName" aria-label="Middle name" defaultValue={pupil.middleName ?? ""} />
          <input name="lastName" aria-label="Last name" defaultValue={pupil.lastName} required />
          <select name="classArmId" aria-label="Class" defaultValue={pupil.classArmId ?? ""}>
            <option value="">No class</option>
            {arms.map((arm) => <option key={arm.id} value={arm.id}>{arm.className} {arm.armName}</option>)}
          </select>
          <select name="status" aria-label="Status" defaultValue={pupil.status}>
            {["active", "graduated", "withdrawn", "transferred"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <button type="submit" className="button button--burgundy">Save</button>
        </form>
      ))}
    </details>
  );
}
