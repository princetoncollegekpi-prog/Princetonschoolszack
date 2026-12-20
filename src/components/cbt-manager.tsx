"use client";

import { useEffect, useMemo, useState } from "react";

type Arm = { id: string; className: string; armName: string };
type Subject = { id: string; code: string; name: string };
type Bank = { id: string; name: string; topic: string | null; classArmId: string | null; subjectId: string; className: string | null; armName: string | null; subjectName: string; questionCount?: number };
type Exam = { id: string; title: string; examCode: string | null; classArmId: string; className: string; armName: string; durationMinutes: number; opensAt: string | null; closesAt: string | null; published: boolean; showScoreImmediately: boolean; bankId: string };
type CbtData = { arms: Arm[]; subjects: Subject[]; banks: Bank[]; exams: Exam[] };

function parseCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const character = source[i];
    if (quoted) {
      if (character === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"' && cell.length === 0) quoted = true;
    else if (character === ",") { row.push(cell.trim()); cell = ""; }
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((value) => value.length)) rows.push(row);
      row = []; cell = "";
    } else cell += character;
  }
  row.push(cell.trim()); if (row.some((value) => value.length)) rows.push(row);
  if (quoted) throw new Error("The CSV contains an unclosed quote.");
  if (rows.length < 2) throw new Error("The CSV needs a header row and at least one question row.");
  const headers = rows[0].map((header) => header.toLowerCase().replace(/\s+/g, ""));
  return rows.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function questionsFromCsv(rows: Record<string, string>[]) {
  const optionIds = ["A", "B", "C", "D", "E", "F"];
  return rows.map((row, index) => {
    const type = (row.type || "multiple_choice").toLowerCase().replace(/[-\s]/g, "_");
    const options = type === "true_false" ? [] : optionIds.map((id, option) => ({ id, text: row[`option${id.toLowerCase()}`] || row[`option${option + 1}`] || "" })).filter((option) => option.text.trim());
    return {
      id: row.id || `csv-${index + 1}`,
      type,
      prompt: row.prompt || row.question || "",
      options,
      answerKey: row.correctanswer || row.answerkey || "",
      marks: Number(row.marks || 1),
      explanation: row.explanation || "",
      topic: row.topic || "",
      imageUrl: row.imageurl || "",
    };
  });
}

export function CbtManager({ campus, initialData = null }: { campus: string; initialData?: CbtData | null }) {
  const [data, setData] = useState<CbtData>(initialData ?? { arms: [], subjects: [], banks: [], exams: [] });
  const [loading, setLoading] = useState(!initialData);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeBank, setActiveBank] = useState("");

  async function refresh() {
    const response = await fetch(`/api/portal/cbt?campus=${encodeURIComponent(campus)}`, { cache: "no-store" });
    const result = await response.json() as CbtData & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "CBT data could not be loaded.");
    setData(result);
    setActiveBank((current) => current || result.banks[0]?.id || "");
  }

  useEffect(() => {
    let mounted = true;
    fetch(`/api/portal/cbt?campus=${encodeURIComponent(campus)}`, { cache: "no-store" })
      .then(async (response) => { const result = await response.json() as CbtData & { error?: string }; if (!response.ok) throw new Error(result.error ?? "CBT data could not be loaded."); return result; })
      .then((result) => { if (mounted) { setData(result); setActiveBank(result.banks[0]?.id ?? ""); } })
      .catch((loadError: unknown) => { if (mounted) setError(loadError instanceof Error ? loadError.message : "CBT data could not be loaded."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [campus]);

  const selectedBank = useMemo(() => data.banks.find((bank) => bank.id === activeBank) ?? null, [data.banks, activeBank]);

  async function send(payload: Record<string, unknown>) {
    const response = await fetch(`/api/portal/cbt?campus=${encodeURIComponent(campus)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const result = await response.json() as { error?: string; bank?: { id: string }; imported?: number; skipped?: number; exam?: { examCode: string; title: string }; examCode?: string; published?: boolean };
    if (!response.ok) throw new Error(result.error ?? "CBT update failed.");
    return result;
  }

  async function createBank(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
    setBusy("bank"); setError(""); setNotice("");
    try {
      const result = await send({ action: "create_bank", name: values.get("name"), topic: values.get("topic"), classArmId: values.get("classArmId"), subjectId: values.get("subjectId") });
      await refresh(); if (result.bank?.id) setActiveBank(result.bank.id);
      form.reset(); setNotice("Question bank created. Import a batch below.");
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Question bank could not be created."); }
    finally { setBusy(""); }
  }

  async function importQuestions(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const file = new FormData(form).get("questionFile");
    if (!(file instanceof File) || !file.size) return setError("Choose a CSV or JSON question file.");
    if (!activeBank) return setError("Create or choose a question bank first.");
    if (file.size > 5_000_000) return setError("Question file must be smaller than 5 MB.");
    setBusy("import"); setError(""); setNotice("");
    try {
      const content = await file.text();
      let questions: unknown[];
      if (file.name.toLowerCase().endsWith(".csv")) questions = questionsFromCsv(parseCsv(content));
      else { const parsed = JSON.parse(content) as unknown; questions = Array.isArray(parsed) ? parsed : (parsed as { questions?: unknown[] }).questions ?? []; }
      if (!questions.length || questions.length > 500) throw new Error("Import between 1 and 500 questions at a time.");
      const result = await send({ action: "bulk_questions", bankId: activeBank, questions });
      await refresh(); form.reset(); setNotice(`${result.imported ?? 0} question(s) imported; ${result.skipped ?? 0} duplicate prompt(s) skipped.`);
    } catch (importError) { setError(importError instanceof Error ? importError.message : "Question import failed."); }
    finally { setBusy(""); }
  }

  async function createExam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
    const bank = data.banks.find((item) => item.id === String(values.get("bankId")));
    if (!bank?.classArmId) return setError("This question bank is not linked to a class arm.");
    setBusy("exam"); setError(""); setNotice("");
    const dateToIso = (value: FormDataEntryValue | null) => typeof value === "string" && value ? new Date(value).toISOString() : null;
    try {
      const result = await send({
        action: "create_exam", bankId: values.get("bankId"), classArmId: bank.classArmId, title: values.get("title"), examCode: values.get("examCode"),
        durationMinutes: Number(values.get("durationMinutes")), instructions: values.get("instructions"), opensAt: dateToIso(values.get("opensAt")), closesAt: dateToIso(values.get("closesAt")), revealAnswersAt: dateToIso(values.get("revealAnswersAt")),
        allowResume: values.get("allowResume") === "on", showScoreImmediately: values.get("showScoreImmediately") === "on", randomizeQuestions: values.get("randomizeQuestions") === "on", randomizeOptions: values.get("randomizeOptions") === "on",
      });
      await refresh(); form.reset(); setNotice(`Exam created with code ${result.exam?.examCode}. Review the schedule, then publish it to the selected class.`);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Exam could not be created."); }
    finally { setBusy(""); }
  }

  async function setPublished(exam: Exam) {
    setBusy(exam.id); setError(""); setNotice("");
    try { const result = await send({ action: "publish_exam", examinationId: exam.id, published: !exam.published }); await refresh(); setNotice(result.published ? `${exam.title} is published. Share exam code ${result.examCode ?? exam.examCode} with students.` : `${exam.title} is now unpublished.`); }
    catch (publishError) { setError(publishError instanceof Error ? publishError.message : "Exam status could not be changed."); }
    finally { setBusy(""); }
  }

  const armLabel = (arm: Arm) => `${arm.className} · ${arm.armName}`;
  return (
    <div className="cbt-manager">
      {notice && <p className="workspace-toast" role="status">✓ {notice}</p>}{error && <p className="form-error" role="alert">{error}</p>}
      {loading ? <div className="workspace-empty"><span>◌</span><h3>Loading CBT workspace…</h3></div> : <>
        <div className="cbt-steps"><div><span>01</span><strong>Build a bank</strong><small>Import up to 500 questions per batch</small></div><div><span>02</span><strong>Assign an exam</strong><small>Choose a bank, class, schedule and code</small></div><div><span>03</span><strong>Sync to LAN</strong><small>Download a signed local-network package</small></div></div>
        <section className="cbt-workspace-grid">
          <article className="workspace-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Question bank</p><h2>Create a reusable bank.</h2></div><span className="workspace-panel__symbol">▤</span></div><form className="cbt-form" onSubmit={createBank}><label className="field"><span>Question bank name</span><input name="name" maxLength={160} placeholder="e.g. Grade 9 Mathematics — Term 2" required /></label><label className="field"><span>Topic (optional)</span><input name="topic" maxLength={120} placeholder="Algebra, fractions…" /></label><label className="field"><span>Class arm</span><select name="classArmId" required defaultValue=""><option value="" disabled>Choose class and arm</option>{data.arms.map((arm) => <option key={arm.id} value={arm.id}>{armLabel(arm)}</option>)}</select></label><label className="field"><span>Subject</span><select name="subjectId" required defaultValue=""><option value="" disabled>Choose subject</option>{data.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name} · {subject.code}</option>)}</select></label><button className="button button--burgundy" disabled={busy === "bank"}>{busy === "bank" ? "Creating…" : "Create question bank"}</button></form></article>
          <article className="workspace-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Batch question import</p><h2>Load questions in bulk.</h2></div><span className="workspace-panel__symbol">↥</span></div><p>Import CSV or JSON. One request can register up to 500 questions, so a 60, 100 or 200 question batch does not require individual entry.</p><label className="field"><span>Target question bank</span><select value={activeBank} onChange={(event) => setActiveBank(event.target.value)}><option value="">Choose a bank</option>{data.banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name} · {bank.questionCount ?? 0} questions</option>)}</select></label><form className="cbt-form" onSubmit={importQuestions}><label className="field"><span>CSV or JSON file</span><input name="questionFile" type="file" accept=".csv,.json,text/csv,application/json" required /></label><div className="cbt-batch-actions"><button className="button button--burgundy" disabled={busy === "import"}>{busy === "import" ? "Importing batch…" : "Import question batch"}</button><a href="/templates/cbt-questions-template.csv" download className="cbt-template-link">Download CSV template ↓</a></div></form><p className="cbt-note">CSV columns: type, prompt, optionA–optionF, correctAnswer, marks, explanation, topic, imageUrl. Correct answers are stored separately from student question text.</p></article>
        </section>
        <section className="workspace-panel cbt-exam-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Exam assignment</p><h2>Assign a bank and issue a unique code.</h2></div><span className="workspace-panel__symbol">⌑</span></div><form className="cbt-exam-form" onSubmit={createExam}><label className="field"><span>Question bank</span><select name="bankId" required defaultValue=""><option value="" disabled>Choose bank</option>{data.banks.map((bank) => <option key={bank.id} value={bank.id}>{bank.name} · {bank.className} {bank.armName} · {bank.subjectName} ({bank.questionCount ?? 0})</option>)}</select></label><label className="field"><span>Exam title</span><input name="title" maxLength={180} placeholder="e.g. Mathematics — Third Term CBT" required /></label><label className="field"><span>Unique exam code <small>Leave blank to generate a unique code</small></span><input name="examCode" maxLength={32} pattern="[A-Za-z0-9-]{4,32}" placeholder="e.g. MATH9-T3-042" /></label><label className="field"><span>Duration (minutes)</span><input name="durationMinutes" type="number" min={1} max={300} defaultValue={45} required /></label><label className="field cbt-field-wide"><span>Instructions</span><textarea name="instructions" rows={2} maxLength={4000} placeholder="Instructions shown before students begin." /></label><label className="field"><span>Open time</span><input name="opensAt" type="datetime-local" /></label><label className="field"><span>Close time</span><input name="closesAt" type="datetime-local" /></label><label className="field"><span>Reveal answers from</span><input name="revealAnswersAt" type="datetime-local" /><small>Correct answers remain hidden until this date/time.</small></label><div className="cbt-checkboxes"><label><input type="checkbox" name="allowResume" defaultChecked />Allow interrupted attempts to resume</label><label><input type="checkbox" name="showScoreImmediately" defaultChecked />Show objective score immediately</label><label><input type="checkbox" name="randomizeQuestions" />Randomize questions</label><label><input type="checkbox" name="randomizeOptions" />Randomize answer options</label></div><div className="cbt-field-wide"><button className="button button--burgundy" disabled={busy === "exam"}>{busy === "exam" ? "Creating exam…" : "Create exam draft"}</button></div></form></section>
        <section className="workspace-panel cbt-exam-panel"><div className="workspace-panel__heading"><div><p className="eyebrow eyebrow--burgundy"><span className="eyebrow__line" />Existing exams</p><h2>Review codes and publication.</h2></div><span className="workspace-panel__symbol">◷</span></div>{data.exams.length ? <div className="cbt-exam-list">{data.exams.map((exam) => <article className="cbt-exam-row" key={exam.id}><div><strong>{exam.title}</strong><span>{exam.className} {exam.armName} · {exam.durationMinutes} min</span><code>{exam.examCode || "No code"}</code></div><span className={exam.published ? "status-pill status-pill--approved" : "status-pill status-pill--new"}>{exam.published ? "Published" : "Draft"}</span><button type="button" className={exam.published ? "button button--outline-academic" : "button button--burgundy"} disabled={busy === exam.id} onClick={() => void setPublished(exam)}>{busy === exam.id ? "Saving…" : exam.published ? "Unpublish" : "Publish"}</button></article>)}</div> : <div className="workspace-empty"><span>◷</span><h3>No exams created yet.</h3><p>Create a bank, import questions in bulk, then assign the bank to a class arm.</p></div>}</section>
      </>}
    </div>
  );
}
