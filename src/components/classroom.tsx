"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ClassroomPost, type Post } from "@/components/classroom-post";

type Item = Post & { canEdit: boolean };
type Data = { pairs: { classArmId: string; subjectId: string; className: string; armName: string; subjectName: string }[]; posts: Item[] };

export function Classroom({ campus }: { campus: string }) {
  const [data, setData] = useState<Data>({ pairs: [], posts: [] });
  const [pick, setPick] = useState({ classArmId: "", subjectId: "" });
  const [editing, setEditing] = useState<Item | null>(null);
  const [round, setRound] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const base = `/api/portal/classroom?campus=${encodeURIComponent(campus)}`;
  const load = useCallback(async () => {
    const request = ++latest.current;
    const response = await fetch(`${base}&classArmId=${pick.classArmId}&subjectId=${pick.subjectId}`, { cache: "no-store" });
    const result = await response.json().catch(() => ({ error: "Could not load. Refresh the page." }));
    if (request !== latest.current) return;
    if (response.ok) setData(result); else setMessage(result.error);
  }, [base, pick.classArmId, pick.subjectId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function send(url: string, init: RequestInit) {
    setBusy(true); setMessage("Saving…");
    try {
      const response = await fetch(url, init);
      const result = await response.json();
      setMessage(response.ok ? "Saved." : result.error);
      if (response.ok) { setEditing(null); setRound((n) => n + 1); await load(); }
    } catch { setMessage("Not saved. Check your connection and try again."); }
    finally { setBusy(false); }
  }
  const choose = (change: Partial<typeof pick>) => { setPick({ ...pick, ...change }); setEditing(null); setMessage(""); setData({ ...data, posts: [] }); };
  const classes = [...new Map(data.pairs.map((p) => [p.classArmId, `${p.className} ${p.armName}`]))];

  return (
    <div className="score-entry report-manager">
      <div className="form-grid">
        <label className="field"><span>School class</span><select value={pick.classArmId} onChange={(e) => choose({ classArmId: e.target.value, subjectId: "" })}><option value="">- select -</option>{classes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="field"><span>School subject</span><select value={pick.subjectId} onChange={(e) => choose({ subjectId: e.target.value })}><option value="">- select -</option>{data.pairs.filter((p) => p.classArmId === pick.classArmId).map((p) => <option key={p.subjectId} value={p.subjectId}>{p.subjectName}</option>)}</select></label>
      </div>
      {pick.subjectId && <form key={`${editing?.id ?? "new"}${round}${pick.subjectId}`} onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); form.set("classArmId", pick.classArmId); form.set("subjectId", pick.subjectId); if (editing) form.set("id", editing.id); void send(base, { method: "POST", body: form }); }}>
        <h3>{editing ? "Edit post" : "New post"}</h3>
        <p><select name="kind" aria-label="Type" defaultValue={editing?.kind ?? "note"}><option value="note">Note</option><option value="assignment">Assignment</option></select> <label>Due date (assignments) <input type="date" name="dueOn" defaultValue={editing?.dueOn ?? ""} /></label></p>
        <label className="field"><span>Message</span><textarea name="body" rows={4} maxLength={5000} defaultValue={editing?.body} required /></label>
        <p><input name="linkUrl" type="url" placeholder="Video or web link (https://)" aria-label="Link" defaultValue={editing?.linkUrl} /> <input name="file" type="file" aria-label="Attach file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.mp3" />{editing?.fileName && <small> Current file: {editing.fileName}</small>}</p>
        <p><button disabled={busy}>{editing ? "Save changes" : "Post"}</button> {editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}</p>
      </form>}
      {message && <p role="status" className="score-status">{message}</p>}
      {data.posts.map((post) => <ClassroomPost key={post.id} post={post} fileHref={`/api/portal/classroom/file?campus=${encodeURIComponent(campus)}&id=${post.id}`}>
        {post.canEdit && <p><button type="button" onClick={() => setEditing(post)}>Edit</button> <button type="button" disabled={busy} onClick={() => { if (confirm("Delete this post?")) void send(`${base}&id=${post.id}`, { method: "DELETE" }); }}>Delete</button></p>}
      </ClassroomPost>)}
      {pick.subjectId && !data.posts.length && <p>No posts yet.</p>}
    </div>
  );
}
