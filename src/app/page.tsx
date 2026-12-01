"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Log = { at: number; kind: string; text: string };
type Inv = {
  inviteId: string; creatorName: string; creatorEmail: string; campaign: string; state: string;
  standardFee: number; maxFee: number; offeredFee: number; agreedFee: number | null; log: Log[];
};
type Out = { id: string; to: string; subject: string; body: string; status: string; kind: string };
type Batch = { id: string; createdAt: number; complete: boolean; summaryLines: string[]; invitations: Inv[]; outbox: Out[] };
type State = { mailEnabled: boolean; geminiEnabled: boolean; reminderAfterMin: number; graceMin: number; batches: Batch[]; systemMail: Out[] };

const fmt = (t: number) => new Date(t).toLocaleTimeString();

export default function Page() {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<{ ok: boolean; errors?: string[]; msg?: string } | null>(null);
  const [replyId, setReplyId] = useState("INV-001");
  const [replyText, setReplyText] = useState("");
  const [replyOut, setReplyOut] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (r.ok) setState(await r.json());
    } catch {}
  }, []);

  useEffect(() => {
    load();
    const a = setInterval(load, 5000);
    // While the dashboard is open it also polls the inbox and runs reminders.
    const b = setInterval(() => fetch("/api/tick", { method: "POST" }).then(load).catch(() => {}), 60000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [load]);

  async function doUpload(e: React.FormEvent) {
    e.preventDefault();
    const f = fileRef.current?.files?.[0];
    setUpload(null);
    if (!f) { setUpload({ ok: false, errors: ["Choose an .xlsx file first."] }); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json();
      if (j.ok) setUpload({ ok: true, msg: `Uploaded. ${j.invitations.length} invitation(s) sent.` });
      else setUpload({ ok: false, errors: j.errors, msg: j.managerNotified ? "The manager has been emailed. Nothing was sent to creators." : "Nothing was sent to creators." });
    } catch {
      setUpload({ ok: false, errors: ["Upload failed. Check your connection and try again."] });
    }
    setBusy(false);
    load();
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite_id: replyId, text: replyText }) });
      setReplyOut(JSON.stringify(await r.json(), null, 2));
      setReplyText("");
    } catch { setReplyOut("Request failed"); }
    setBusy(false);
    load();
  }

  async function tick(advance = 0) {
    setBusy(true);
    try { await fetch(`/api/tick${advance ? `?advance=${advance}` : ""}`, { method: "POST" }); } catch {}
    setBusy(false);
    load();
  }

  async function reset() {
    if (!confirm("Clear all campaigns and emails?")) return;
    await fetch("/api/reset", { method: "POST" });
    load();
  }

  const batches = state ? [...state.batches].reverse() : [];

  return (
    <div className="wrap">
      <h1>Glowleaf Creator Outreach</h1>
      <p className="sub">Upload a roster. Every creator ends up confirmed or clearly accounted for, and the manager hears back once.</p>

      {state && (
        <div className="flags">
          <span className={`flag ${state.mailEnabled ? "on" : "off"}`}>Gmail: {state.mailEnabled ? "live" : "not configured (emails are logged only)"}</span>
          <span className={`flag ${state.geminiEnabled ? "on" : "off"}`}>Gemini: {state.geminiEnabled ? "live" : "not configured (fallback reader)"}</span>
          <span className="flag">Reminder after {state.reminderAfterMin} min, no response {state.graceMin} min later</span>
        </div>
      )}

      <div className="grid">
        <form className="card" onSubmit={doUpload}>
          <h2>1. Upload campaign roster</h2>
          <input ref={fileRef} type="file" accept=".xlsx" />
          <div className="row">
            <button className="btn" disabled={busy}>Upload and send invitations</button>
            <a className="muted" href="/Glowleaf_Input_Template.xlsx" download>Download template</a>
          </div>
          {upload?.ok && <div className="okmsg">{upload.msg}</div>}
          {upload && !upload.ok && (
            <div className="err" role="alert">
              <strong>This file can&apos;t be used.</strong> {upload.msg}
              <ul>{upload.errors?.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
        </form>

        <form className="card" onSubmit={sendReply}>
          <h2>2. Simulate a creator reply</h2>
          <p className="muted" style={{ margin: 0 }}>Real replies arrive by email. This does the same thing for demos and tests.</p>
          <label>Invite ID</label>
          <input type="text" value={replyId} onChange={(e) => setReplyId(e.target.value)} />
          <label>Reply text</label>
          <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="e.g. Could you do 12000?" />
          <div className="row"><button className="btn" disabled={busy || !replyText.trim()}>Send reply</button></div>
          {replyOut && <pre>{replyOut}</pre>}
        </form>
      </div>

      <div className="card">
        <div className="row" style={{ marginTop: 0, justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Campaigns</h2>
          <div className="row" style={{ marginTop: 0 }}>
            <button className="btn ghost" onClick={() => tick()} disabled={busy}>Check inbox now</button>
            <button className="btn ghost" onClick={() => tick(state ? state.reminderAfterMin : 45)} disabled={busy}>Skip ahead to reminder</button>
            <button className="btn ghost" onClick={() => tick(state ? state.reminderAfterMin + state.graceMin : 90)} disabled={busy}>Skip ahead to timeout</button>
            <button className="btn ghost" onClick={reset}>Reset</button>
          </div>
        </div>
        {batches.length === 0 && <p className="muted">No campaigns yet. Upload a roster to start.</p>}
        {batches.map((b) => (
          <div key={b.id} style={{ marginTop: 16 }}>
            <div className="muted">Uploaded {fmt(b.createdAt)} · {b.complete ? "all invitations resolved, summary sent to the manager" : "in progress"}</div>
            <table>
              <thead><tr><th>Invite</th><th>Creator</th><th>Campaign</th><th>Fee on file / max</th><th>Status</th><th>Agreed fee</th></tr></thead>
              <tbody>
                {b.invitations.map((i) => (
                  <tr key={i.inviteId}>
                    <td><code>{i.inviteId}</code></td>
                    <td>{i.creatorName}<div className="muted">{i.creatorEmail}</div></td>
                    <td>{i.campaign}</td>
                    <td>{i.standardFee.toLocaleString("en-IN")} / {i.maxFee.toLocaleString("en-IN")}</td>
                    <td>
                      <span className={`pill ${i.state}`}>{i.state}</span>
                      <details><summary>history</summary>{i.log.map((l, k) => <div key={k} className="muted">{fmt(l.at)} · {l.kind} · {l.text}</div>)}</details>
                    </td>
                    <td>{i.agreedFee ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {b.complete && (<><div className="muted" style={{ marginTop: 8 }}>Summary email body</div><pre>{b.summaryLines.join("\n")}</pre></>)}
            <details style={{ marginTop: 8 }}>
              <summary>All emails for this campaign ({b.outbox.length})</summary>
              {b.outbox.map((o) => (
                <div key={o.id} style={{ marginTop: 8 }}>
                  <div><strong>{o.subject}</strong> <span className="muted">to {o.to} · {o.status}</span></div>
                  <pre>{o.body}</pre>
                </div>
              ))}
            </details>
          </div>
        ))}
        {state && state.systemMail.length > 0 && (
          <details style={{ marginTop: 16 }}>
            <summary>Manager notices about rejected uploads ({state.systemMail.length})</summary>
            {state.systemMail.map((o) => (
              <div key={o.id} style={{ marginTop: 8 }}>
                <div><strong>{o.subject}</strong> <span className="muted">to {o.to} · {o.status}</span></div>
                <pre>{o.body}</pre>
              </div>
            ))}
          </details>
        )}
      </div>
    </div>
  );
}
