"use client";

import { useCallback, useEffect, useState } from "react";

type Parent = { id: string; name: string; email: string; phone: string; hasLogin: boolean; unlinked: number; children: string[] };

export function ParentManager({ campus }: { campus: string }) {
  const [parents, setParents] = useState<Parent[] | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(100);
  const [openId, setOpenId] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/portal/parents?campus=${encodeURIComponent(campus)}`;
  const load = useCallback(() => fetch(url, { cache: "no-store" }).then(async (r) => {
    const result = await r.json();
    if (r.ok) setParents(result.parents); else setMessage(result.error);
  }).catch(() => setMessage("Parents could not be loaded.")), [url]);
  useEffect(() => { void load(); }, [load]);

  async function send(body: object) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      setMessage(response.ok ? result.message : result.error ?? "Not saved.");
      if (response.ok) setPassword("");
      await load();
    } catch { setMessage("Not saved. Check your connection."); }
    finally { setBusy(false); }
  }

  const shown = (parents ?? []).filter((p) => `${p.name} ${p.email} ${p.phone} ${p.children.join(" ")}`.toLowerCase().includes(query.toLowerCase().trim()));
  return (
    <section className="workspace-panel">
      <label className="field"><span>Search parent or pupil</span><input value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      {message && <p role="status">{message}</p>}
      {!parents ? <p>Loading…</p> : !shown.length ? <p>No parents found. They are added when a pupil is registered.</p> : (
        <div className="student-table-wrap"><table className="student-table"><thead><tr><th>Parent / guardian</th><th>Children</th><th>Login</th></tr></thead><tbody>
          {shown.slice(0, limit).map((p) => <tr key={p.id}>
            <td><strong>{p.name}</strong><small>{p.email}</small><small>{p.phone}</small></td>
            <td>{p.children.map((child) => <small key={child}>{child}</small>)}</td>
            <td>
              <p>{p.hasLogin ? "Has a login" : "No login"}{p.unlinked > 0 && " · a new child is not linked yet"}</p>
              <button type="button" className="student-print-button" onClick={() => { setOpenId(openId === p.id ? "" : p.id); setPassword(""); setMessage(""); }}>{openId === p.id ? "Close" : "Manage"}</button>
              {openId === p.id && <>
                <form onSubmit={(e) => { e.preventDefault(); void send({ action: "update", id: p.id, ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
                  <label className="field"><span>Name</span><input name="name" defaultValue={p.name} required /></label>
                  <label className="field"><span>Email</span><input name="email" type="email" defaultValue={p.email} required /></label>
                  <label className="field"><span>Phone</span><input name="phone" defaultValue={p.phone} required /></label>
                  <button className="button button--outline-academic" disabled={busy}>Save details</button>
                </form>
                <label className="field"><span>Temporary password (12+ characters)</span><input value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" /></label>
                {(!p.hasLogin || p.unlinked > 0) && <button type="button" className="button button--burgundy" disabled={busy} onClick={() => { if (window.confirm(`This login will show the records of:\n${p.children.join("\n")}\n\nContinue?`)) void send({ action: "set_login", id: p.id, password }); }}>{p.hasLogin ? "Link new child" : "Create login"}</button>}
                {p.hasLogin && <><button type="button" className="button button--outline-academic" disabled={busy} onClick={() => void send({ action: "reset_password", id: p.id, password })}>Reset password</button><button type="button" className="button" disabled={busy} onClick={() => { if (window.confirm(`Remove portal access for ${p.name}?`)) void send({ action: "remove_login", id: p.id }); }}>Remove access</button></>}
              </>}
            </td>
          </tr>)}
        </tbody></table></div>
      )}
      {shown.length > limit && <button type="button" className="button button--burgundy" onClick={() => setLimit(limit + 100)}>Show more ({shown.length - limit} left)</button>}
    </section>
  );
}
