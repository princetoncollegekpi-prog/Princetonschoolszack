"use client";

import { useState } from "react";

type Campus = { id: string; slug: string; name: string; division: "nursery" | "primary" | "college"; description: string; address: string; admissionsEmail: string | null; contactPhone: string | null; active: boolean };

export function CampusManager({ initialCampuses }: { initialCampuses: Campus[] }) {
  const [campuses, setCampuses] = useState(initialCampuses);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function send(method: "POST" | "PATCH", payload: Record<string, unknown>) {
    const response = await fetch("/api/admin/campuses", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { error?: string; campus?: Campus };
    if (!response.ok || !result.campus) throw new Error(result.error ?? "Campus settings could not be saved.");
    return result.campus;
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const values = Object.fromEntries(new FormData(formElement).entries());
    setBusy("new"); setError(""); setMessage("");
    try {
      const campus = await send("POST", values);
      setCampuses((items) => [...items, campus].sort((left, right) => left.name.localeCompare(right.name)));
      setMessage(`${campus.name} has been added.`);
      formElement.reset();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "The campus could not be created."); }
    finally { setBusy(""); }
  }

  async function save(event: React.FormEvent<HTMLFormElement>, campusId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const values = Object.fromEntries(new FormData(formElement).entries());
    setBusy(campusId); setError(""); setMessage("");
    try {
      const campus = await send("PATCH", { id: campusId, ...values, active: formElement.querySelector<HTMLInputElement>("[name=active]")?.checked ?? false });
      setCampuses((items) => items.map((item) => item.id === campusId ? campus : item));
      setMessage(`${campus.name} settings saved.`);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Campus settings could not be saved."); }
    finally { setBusy(""); }
  }

  return (
    <div className="campus-manager">
      {message && <p className="workspace-toast" role="status">✓ {message}</p>}{error && <p className="form-error" role="alert">{error}</p>}
      <section className="campus-settings-list"><div className="campus-settings-list__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Campus directory</p><h2>School divisions & locations</h2></div><span>{campuses.length} campus{campuses.length === 1 ? "" : "es"}</span></div>
        {campuses.map((campus) => <form className="campus-settings-card" key={campus.id} onSubmit={(event) => void save(event, campus.id)}>
          <div className="campus-settings-card__top"><div><span className={`campus-settings-card__mark campus-settings-card__mark--${campus.division}`}>{campus.division === "nursery" ? "✿" : campus.division === "primary" ? "✳" : "⌑"}</span><span><strong>{campus.name}</strong><small>/{campus.slug} · {campus.division}</small></span></div><label className="campus-active-toggle"><input name="active" type="checkbox" defaultChecked={campus.active} /><span>{campus.active ? "Active" : "Inactive"}</span></label></div>
          <div className="form-grid"><label className="field"><span>Campus name</span><input name="name" maxLength={140} defaultValue={campus.name} required /></label><label className="field"><span>Division</span><select name="division" defaultValue={campus.division}><option value="nursery">Nursery</option><option value="primary">Primary</option><option value="college">College</option></select></label><label className="field field--wide"><span>Campus admissions email <b>*</b></span><input name="admissionsEmail" type="email" maxLength={254} defaultValue={campus.admissionsEmail ?? ""} placeholder="The Head of Campus admissions address" /></label><label className="field"><span>Contact phone</span><input name="contactPhone" type="tel" maxLength={40} defaultValue={campus.contactPhone ?? ""} /></label><label className="field"><span>School address</span><input name="address" maxLength={900} defaultValue={campus.address} /></label><label className="field field--wide"><span>Public description</span><textarea name="description" maxLength={1200} rows={2} defaultValue={campus.description} /></label></div>
          <div className="campus-settings-card__footer"><span>Admission enquiries selected for this campus are routed to this email only.</span><button className="button button--burgundy" disabled={busy === campus.id}>{busy === campus.id ? "Saving…" : "Save campus settings"}</button></div>
        </form>)}
      </section>
      <form className="academic-form campus-create-form" onSubmit={create}><div><p className="eyebrow eyebrow--dark">Add a future campus</p><h3>Grow the Princeton network.</h3></div><div className="form-grid"><label className="field"><span>Campus name <b>*</b></span><input name="name" maxLength={140} placeholder="e.g. Princeton East Campus" required /></label><label className="field"><span>URL slug <b>*</b></span><input name="slug" maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="e.g. college-east" required /></label><label className="field"><span>Division <b>*</b></span><select name="division" defaultValue="college"><option value="nursery">Nursery</option><option value="primary">Primary</option><option value="college">College</option></select></label><label className="field"><span>Admissions email</span><input name="admissionsEmail" type="email" maxLength={254} placeholder="campus@example.com" /></label><label className="field field--wide"><span>Address</span><input name="address" maxLength={900} /></label><label className="field field--wide"><span>Public description</span><textarea name="description" rows={2} maxLength={1200} /></label></div><button className="button button--burgundy" disabled={busy === "new"}>{busy === "new" ? "Adding campus…" : "Create campus"}<span aria-hidden="true">→</span></button></form>
    </div>
  );
}
