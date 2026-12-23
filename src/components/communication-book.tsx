"use client";
import { useCallback, useEffect, useState } from "react";

type Message = { id: string; parentId: string | null; authorName: string; fromStaff: boolean; body: string; createdAt: string; canDelete: boolean };
type Data = { classes: { id: string; label: string }[]; classArmId?: string; messages: Message[] };

function Composer({ parentId, label, save }: { parentId?: string; label: string; save: (parentId: string | undefined, body: FormDataEntryValue | null) => Promise<boolean> }) {
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      if (await save(parentId, new FormData(form).get("body"))) form.reset();
    }}>
      <textarea name="body" aria-label={label} placeholder={label} required maxLength={2000} rows={parentId ? 1 : 3} style={{ width: "100%" }} />
      <button type="submit">{parentId ? "Reply" : "Post"}</button>
    </form>
  );
}
export function CommunicationBook({ campus = "" }: { campus?: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [arm, setArm] = useState("");
  const [error, setError] = useState("");
  const url = `/api/portal/communication?campus=${encodeURIComponent(campus)}`;
  const load = useCallback(async () => {
    const res = await fetch(`${url}&classArmId=${arm}`).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok) setData(json); else setError(json?.error ?? "Could not load messages.");
  }, [url, arm]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function send(path: string, init: RequestInit) {
    setError("");
    const res = await fetch(path, init).catch(() => null);
    if (!res?.ok) { setError((await res?.json().catch(() => null))?.error ?? "That did not save."); return false; }
    await load();
    return true;
  }
  const save = (parentId: string | undefined, body: FormDataEntryValue | null) => send(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classArmId: data?.classArmId, parentId, body }) });
  const card = (m: Message) => (
    <div>
      <strong>{m.authorName}</strong> <small>{m.fromStaff ? "Teacher · " : ""}{new Date(m.createdAt).toLocaleString("en-NG")}</small>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.body}</p>
      {m.canDelete && <button type="button" onClick={() => { if (window.confirm("Delete this message?")) void send(`${url}&id=${m.id}`, { method: "DELETE" }); }}>Delete</button>}
    </div>
  );

  if (!data) return <p>{error || "Loading…"}</p>;
  if (!data.classes.length) return <p>No class has been assigned to you yet.</p>;
  return (
    <div>
      {data.classes.length > 1 && <label>Class <select value={data.classArmId} onChange={(e) => setArm(e.target.value)}>{data.classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>}
      {error && <p role="alert">{error}</p>}
      <Composer save={save} label="Write to the class" />
      {!data.messages.length && <p>No messages yet.</p>}
      {data.messages.filter((m) => !m.parentId).map((m) => (
        <article key={m.id} className={m.fromStaff ? "cb cb--staff" : "cb"}>
          {card(m)}
          <div style={{ marginLeft: 24 }}>
            {data.messages.filter((r) => r.parentId === m.id).map((r) => <div key={r.id}>{card(r)}</div>)}
            <Composer save={save} parentId={m.id} label="Write a reply" />
          </div>
        </article>
      ))}
    </div>
  );
}
