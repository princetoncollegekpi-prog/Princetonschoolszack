"use client";

type Arm = { id: string; className: string; armName: string };
type Subject = { id: string; code: string; name: string };

export function AcademicEditor({ arms, subjects, campus }: { arms: Arm[]; subjects: Subject[]; campus: string }) {
  async function send(payload: Record<string, string>) {
    try {
      const response = await fetch(`/api/portal/academics?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json() as { error?: string };
      if (!response.ok) return window.alert(result.error ?? "The change could not be saved.");
      window.location.reload();
    } catch { window.alert("The change could not be saved. Check your connection."); }
  }

  function row(key: string, first: string, second: string, labels: [string, string], save: (a: string, b: string) => void, remove: () => void) {
    return (
      <form key={`${key}:${first}:${second}`} style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }} onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); save(String(data.get("a")), String(data.get("b"))); }}>
        <input name="a" defaultValue={first} aria-label={labels[0]} required />
        <input name="b" defaultValue={second} aria-label={labels[1]} required />
        <button type="submit" className="button button--burgundy">Save</button>
        <button type="button" className="button" onClick={() => { if (window.confirm(`Remove ${first} ${second}?`)) remove(); }}>Remove</button>
      </form>
    );
  }

  return (
    <details>
      <summary>Edit or remove classes and subjects</summary>
      <h3>Classes</h3>
      <p>Renaming a class renames it for all its arms.</p>
      {arms.map((arm) => row(arm.id, arm.className, arm.armName, ["Class name", "Arm name"], (code, name) => send({ action: "update_arm", classArmId: arm.id, code, name }), () => send({ action: "remove_arm", classArmId: arm.id })))}
      <h3>Subjects</h3>
      {subjects.map((subject) => row(subject.id, subject.code, subject.name, ["Subject code", "Subject name"], (code, name) => send({ action: "update_subject", subjectId: subject.id, code, name }), () => send({ action: "remove_subject", subjectId: subject.id })))}
    </details>
  );
}
