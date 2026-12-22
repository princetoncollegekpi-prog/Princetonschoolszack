"use client";

import { useMemo, useState } from "react";
import { SelectAllCheckbox } from "@/components/select-all";

type ClassArm = { id: string; classId: string; className: string; armName: string };
type Subject = { id: string; code: string; name: string };
type Allocation = { classArmId: string; subjectId: string; active: boolean };

export function AcademicManager({ initialArms, initialSubjects, initialAllocations, campus }: { initialArms: ClassArm[]; initialSubjects: Subject[]; initialAllocations: Allocation[]; campus: string }) {
  const [arms, setArms] = useState(initialArms);
  const [subjects, setSubjects] = useState(initialSubjects);
  const [allocations, setAllocations] = useState(initialAllocations);
  const [classOpen, setClassOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const classGroups = useMemo(() => {
    const groups = new Map<string, { classId: string; className: string; arms: ClassArm[] }>();
    for (const arm of arms) {
      const group = groups.get(arm.classId) ?? { classId: arm.classId, className: arm.className, arms: [] };
      group.arms.push(arm);
      groups.set(arm.classId, group);
    }
    return [...groups.values()];
  }, [arms]);

  async function send(payload: Record<string, unknown>) {
    const response = await fetch(`/api/portal/academics?campus=${encodeURIComponent(campus)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const result = await response.json() as { error?: string; created?: { schoolClass: { id: string; name: string }; arms: { id: string; name: string }[] }; subject?: Subject };
    if (!response.ok) throw new Error(result.error ?? "The academic change could not be saved.");
    return result;
  }

  async function createClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const armsValue = String(form.get("arms") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    try {
      const result = await send({ action: "create_class", name: form.get("name"), arms: armsValue });
      if (!result.created) throw new Error("The class was not returned by the server.");
      setArms((current) => [...current, ...result.created!.arms.map((arm) => ({ id: arm.id, classId: result.created!.schoolClass.id, className: result.created!.schoolClass.name, armName: arm.name }))]);
      setMessage(`${result.created.schoolClass.name} and ${result.created.arms.length} class arm${result.created.arms.length === 1 ? "" : "s"} saved.`);
      formElement.reset(); setClassOpen(false);
    } catch (createError) { setError(createError instanceof Error ? createError.message : "The class could not be saved."); }
    finally { setBusy(false); }
  }

  async function createSubject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const result = await send({ action: "create_subject", code: form.get("code"), name: form.get("name") });
      if (!result.subject) throw new Error("The subject was not returned by the server.");
      setSubjects((current) => [...current, result.subject!].sort((left, right) => left.name.localeCompare(right.name)));
      setMessage(`${result.subject.name} was added to this campus subject list.`);
      formElement.reset(); setSubjectOpen(false);
    } catch (createError) { setError(createError instanceof Error ? createError.message : "The subject could not be saved."); }
    finally { setBusy(false); }
  }

  async function toggle(classArmId: string, subjectId: string, active: boolean) {
    setError(""); setMessage("");
    const previous = allocations.find((item) => item.classArmId === classArmId && item.subjectId === subjectId);
    setAllocations((current) => {
      const next = current.filter((item) => item.classArmId !== classArmId || item.subjectId !== subjectId);
      return [...next, { classArmId, subjectId, active }];
    });
    try {
      await send({ action: "toggle_subject", classArmId, subjectId, active });
      setMessage("Class-subject allocation saved. Historical results and student records were not changed.");
    } catch (allocationError) {
      setAllocations((current) => {
        const next = current.filter((item) => item.classArmId !== classArmId || item.subjectId !== subjectId);
        return previous ? [...next, previous] : next;
      });
      setError(allocationError instanceof Error ? allocationError.message : "Allocation could not be saved.");
    }
  }

  async function setMany(classArmIds: string[], active: boolean, scope: string) {
    const subjectIds = subjects.map((subject) => subject.id);
    const changes = classArmIds.flatMap((classArmId) => subjectIds.map((subjectId) => ({ classArmId, subjectId, active })))
      .filter((change) => isAllocated(change.classArmId, change.subjectId) !== active);
    if (!changes.length || !window.confirm(`${active ? "Allocate" : "Remove"} ${changes.length} subject allocation(s) ${active ? "to" : "from"} ${scope}? This saves immediately.`)) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await send({ action: "set_subjects", classArmIds, subjectIds, active });
      const changed = new Set(changes.map((c) => `${c.classArmId}:${c.subjectId}`));
      setAllocations((current) => [...current.filter((item) => !changed.has(`${item.classArmId}:${item.subjectId}`)), ...changes]);
      setMessage(`${changes.length} allocation(s) saved for ${scope}.`);
    } catch (bulkError) { setError(bulkError instanceof Error ? bulkError.message : "Allocations could not be saved."); }
    finally { setBusy(false); }
  }

  function isAllocated(classArmId: string, subjectId: string) {
    return allocations.some((item) => item.classArmId === classArmId && item.subjectId === subjectId && item.active);
  }

  function master(label: string, armIds: string[], scope: string) {
    const selected = armIds.reduce((sum, armId) => sum + subjects.filter((subject) => isAllocated(armId, subject.id)).length, 0);
    return <SelectAllCheckbox label={label} selected={selected} total={armIds.length * subjects.length} disabled={busy} onChange={(active) => void setMany(armIds, active, scope)} />;
  }

  return (
    <div className="academic-manager">
      <div className="academic-actions"><div><button className="button button--burgundy" type="button" onClick={() => { setClassOpen((open) => !open); setSubjectOpen(false); }}>+ Create class & arms</button><button className="button button--outline-academic" type="button" onClick={() => { setSubjectOpen((open) => !open); setClassOpen(false); }}>+ Add a subject</button></div><span>Changes save to this campus immediately.</span></div>
      {message && <p className="workspace-toast" role="status">✓ {message}</p>}{error && <p className="form-error" role="alert">{error}</p>}
      {classOpen && <form className="academic-form" onSubmit={createClass}><div><p className="eyebrow eyebrow--dark">New class</p><h3>Set up a class and its arms.</h3></div><div className="form-grid"><label className="field"><span>Class name <b>*</b></span><input name="name" maxLength={80} placeholder="e.g. Primary 4" required /></label><label className="field"><span>Arms (comma-separated) <b>*</b></span><input name="arms" maxLength={350} placeholder="e.g. A, B, C" required /></label></div><button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Create class"}</button></form>}
      {subjectOpen && <form className="academic-form" onSubmit={createSubject}><div><p className="eyebrow eyebrow--dark">Subject list</p><h3>Add a campus subject.</h3></div><div className="form-grid"><label className="field"><span>Subject code <b>*</b></span><input name="code" maxLength={30} placeholder="e.g. ENG" required /></label><label className="field"><span>Subject name <b>*</b></span><input name="name" maxLength={120} placeholder="e.g. English Language" required /></label></div><button className="button button--burgundy" disabled={busy}>{busy ? "Saving…" : "Add subject"}</button></form>}
      <section className="allocation-panel"><div className="allocation-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Academic structure</p><h2>Classes, arms & subjects</h2></div><span>{classGroups.length} classes · {subjects.length} subjects</span></div>
        <div className="allocation-note"><span>◈</span><p>Tick a subject to allocate it to one class arm. Allocation changes affect only this list; student records, staff assignments and saved assessment history are retained.</p></div>
        {classGroups.length === 0 ? <div className="workspace-empty"><span>▦</span><h3>No classes configured.</h3><p>Create a campus class and its arms first, then allocate subjects from the list.</p></div> : subjects.length === 0 ? <div className="workspace-empty"><span>✳</span><h3>No subjects configured.</h3><p>Add the subjects offered at this campus to start building class allocations.</p></div> : <div className="class-allocation-list">{master("Select all subjects in every class", arms.map((arm) => arm.id), "all classes")}{classGroups.map((group) => <section className="class-allocation-group" key={group.classId}><div className="class-allocation-group__title"><span className="class-allocation-group__icon">▦</span><div><h3>{group.className}</h3><p>{group.arms.length} class arm{group.arms.length === 1 ? "" : "s"}</p></div></div>{master(`Select all subjects in ${group.className}`, group.arms.map((arm) => arm.id), group.className)}{group.arms.map((arm) => <div className="class-arm-allocation" key={arm.id}><div className="class-arm-allocation__label"><strong>{group.className} · {arm.armName}</strong><span>Subjects offered</span></div>{master("Select all subjects in this arm", [arm.id], `${group.className} · ${arm.armName}`)}<div className="subject-check-grid">{subjects.map((subject) => { const allocated = isAllocated(arm.id, subject.id); return <label className={allocated ? "subject-check subject-check--active" : "subject-check"} key={`${arm.id}-${subject.id}`}><input type="checkbox" disabled={busy} checked={allocated} onChange={(event) => void toggle(arm.id, subject.id, event.target.checked)} /><span>{subject.name}<small>{subject.code}</small></span></label>; })}</div></div>)}</section>)}</div>}
      </section>
    </div>
  );
}
