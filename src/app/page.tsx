"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";

type Log = { at: number; kind: string; text: string };
type Inv = {
  inviteId: string; creatorName: string; creatorEmail: string; campaign: string; state: string;
  standardFee: number; maxFee: number; offeredFee: number; agreedFee: number | null; log: Log[];
};
type Out = { id: string; to: string; subject: string; body: string; status: string; kind: string };
type Batch = { id: string; createdAt: number; complete: boolean; summaryLines: string[]; invitations: Inv[]; outbox: Out[] };
type State = {
  mailEnabled: boolean; geminiEnabled: boolean; reminderAfterMin: number; graceMin: number;
  batches: Batch[]; systemMail: Out[];
};

const LABEL: Record<string, string> = {
  AWAITING: "Awaiting reply", CONFIRMED: "Confirmed", DECLINED: "Declined", NO_RESPONSE: "No response", ESCALATED: "Escalated",
};
const ORDER = ["CONFIRMED", "AWAITING", "ESCALATED", "DECLINED", "NO_RESPONSE"];
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (t: number) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Status({ s }: { s: string }) {
  return <span className={`st st--${s.toLowerCase()}`}>{LABEL[s] ?? s}</span>;
}

function Ledger({ batch, filter }: { batch: Batch; filter: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const rows = batch.invitations.filter((i) => filter === "ALL" || i.state === filter);
  return (
    <>
      <table>
        <thead>
          <tr>
            <th scope="col">Invite</th>
            <th scope="col">Creator</th>
            <th scope="col">Campaign</th>
            <th scope="col" className="num">Fee on file</th>
            <th scope="col" className="num">Maximum</th>
            <th scope="col">Status</th>
            <th scope="col" className="num">Agreed fee</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <Fragment key={i.inviteId}>
              <tr>
                <td data-label="Invite"><span className="code">{i.inviteId}</span></td>
                <td data-label="Creator">{i.creatorName}<span className="sub">{i.creatorEmail}</span></td>
                <td data-label="Campaign">{i.campaign}</td>
                <td data-label="Fee on file" className="num">{i.standardFee.toLocaleString("en-IN")}</td>
                <td data-label="Maximum" className="num">{i.maxFee.toLocaleString("en-IN")}</td>
                <td data-label="Status">
                  <Status s={i.state} />
                  <div className="hist">
                    <button type="button" className="btn btn--link" aria-expanded={!!open[i.inviteId]}
                      onClick={() => setOpen((o) => ({ ...o, [i.inviteId]: !o[i.inviteId] }))}>
                      {open[i.inviteId] ? "Hide history" : "History"}
                    </button>
                  </div>
                  {open[i.inviteId] && (
                    <ul className="log">
                      {i.log.map((l, k) => (
                        <li key={k} className={l.kind === "in" ? "in" : undefined}>
                          <time>{clock(l.at)}</time>{l.kind === "in" ? `Creator wrote: ${l.text}` : l.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td data-label="Agreed fee" className="num">{i.agreedFee !== null ? i.agreedFee.toLocaleString("en-IN") : "-"}</td>
              </tr>
            </Fragment>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={7}><span className="hint">No invitations with this status.</span></td></tr>
          )}
        </tbody>
      </table>
      {batch.complete && (
        <details className="more">
          <summary>Summary email sent to the manager</summary>
          <pre className="mail" style={{ whiteSpace: "pre-wrap", font: "inherit" }}>{batch.summaryLines.join("\n")}</pre>
        </details>
      )}
      <details className="more">
        <summary>Emails for this campaign ({batch.outbox.length})</summary>
        {batch.outbox.map((o) => (
          <div className="mail" key={o.id}>
            <details>
              <summary>
                <span>{o.subject}</span>
                <span className="hint">to {o.to}, {o.status === "logged" ? "logged, not sent" : o.status}</span>
              </summary>
              <pre>{o.body}</pre>
            </details>
          </div>
        ))}
      </details>
    </>
  );
}

function Skeleton() {
  return (
    <table aria-busy="true" aria-label="Loading invitations">
      <tbody>
        {[0, 1, 2, 3].map((k) => (
          <tr className="skel" key={k}>
            {[0, 1, 2, 3, 4].map((c) => (<td key={c}><span /></td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Page() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<{ ok: boolean; errors?: string[]; msg?: string } | null>(null);
  const [replyId, setReplyId] = useState("INV-001");
  const [replyText, setReplyText] = useState("");
  const [replyOut, setReplyOut] = useState<{ ok: boolean; text: string } | null>(null);
  const [filter, setFilter] = useState("ALL");
  const fileRef = useRef<HTMLInputElement>(null);

  // filter lives in the URL
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("status");
    if (f && (f === "ALL" || ORDER.includes(f))) setFilter(f);
  }, []);
  const pick = (f: string) => {
    setFilter(f);
    const u = new URL(window.location.href);
    if (f === "ALL") u.searchParams.delete("status"); else u.searchParams.set("status", f);
    window.history.replaceState(null, "", u);
  };

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (!r.ok) throw new Error("bad status");
      setState(await r.json());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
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
    if (!f) { setUpload({ ok: false, errors: ["Choose an .xlsx roster first."] }); return; }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json();
      if (j.ok) setUpload({ ok: true, msg: `${j.invitations.length} invitation${j.invitations.length === 1 ? "" : "s"} sent at each creator's standard fee.` });
      else setUpload({ ok: false, errors: j.errors, msg: j.managerNotified ? "The manager has been emailed the details. Nothing was sent to creators." : "Nothing was sent to creators." });
    } catch {
      setUpload({ ok: false, errors: ["The upload didn't reach the server. Check your connection and try again."] });
    }
    setBusy(false);
    load();
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setReplyOut(null);
    try {
      const r = await fetch("/api/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite_id: replyId, text: replyText }) });
      const j = await r.json();
      if (j.ok && j.state) setReplyOut({ ok: true, text: `${j.invite_id} is now ${LABEL[j.state]?.toLowerCase() ?? j.state}${j.agreed_fee ? ` at ${inr(j.agreed_fee)}` : ""}.` });
      else setReplyOut({ ok: j.ok, text: j.message || "Done." });
      if (j.ok) setReplyText("");
    } catch { setReplyOut({ ok: false, text: "The reply didn't reach the server." }); }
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
    if (!confirm("Clear every campaign and email on this page? This cannot be undone.")) return;
    await fetch("/api/reset", { method: "POST" });
    load();
  }

  const batches = state ? [...state.batches].reverse() : [];
  const latest = batches[0];
  const count = (s: string) => (latest ? latest.invitations.filter((i) => i.state === s).length : 0);
  const total = latest ? latest.invitations.reduce((n, i) => n + (i.agreedFee ?? 0), 0) : 0;

  return (
    <div className="shell">
      <header className="bar">
        <div className="wrap bar__in">
          <div className="brand">
            <span className="brand__name">Glowleaf</span>
            <span className="brand__sub">Creator outreach</span>
          </div>
          {state && (
            <ul className="sys" aria-label="System status">
              <li className={state.mailEnabled ? undefined : "warn"}>Email <b>{state.mailEnabled ? "sending live" : "dry run, nothing leaves"}</b></li>
              <li className={state.geminiEnabled ? undefined : "warn"}>Replies read by <b>{state.geminiEnabled ? "Gemini" : "fallback reader"}</b></li>
              <li>Reminder after <b>{state.reminderAfterMin} min</b>, close after <b>{state.reminderAfterMin + state.graceMin} min</b></li>
            </ul>
          )}
        </div>
      </header>

      <main className="wrap">
        <div className="intro">
          <h1>Lock a campaign in a day, not nine</h1>
          <p>Upload the roster. Every creator ends up confirmed or clearly accounted for, and you hear back once.</p>
        </div>

        <div className="top">
          <form className="sheet" onSubmit={doUpload} aria-labelledby="up-h">
            <h2 id="up-h">Upload a roster</h2>
            <p className="hint">An Excel file with a Creators sheet and an Invitations sheet. Invitations go out at each creator&apos;s standard fee.</p>
            <div className="field">
              <label htmlFor="roster">Roster file (.xlsx)</label>
              <input id="roster" name="file" ref={fileRef} className="input" type="file" accept=".xlsx" />
            </div>
            <div className="actions">
              <button className="btn btn--ink" type="submit" disabled={busy}>Upload and send invitations</button>
              <a className="btn btn--link" href="/Glowleaf_Input_Template.xlsx" download>Download the template</a>
            </div>
            {upload?.ok && <div className="msg msg--ok" role="status"><strong>Sent.</strong> {upload.msg}</div>}
            {upload && !upload.ok && (
              <div className="msg msg--error" role="alert">
                <strong>This roster can&apos;t be used.</strong> {upload.msg}
                <ul>{upload.errors?.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            )}
          </form>

          <section className="sheet tally" aria-labelledby="t-h">
            <h2 id="t-h">Latest campaign</h2>
            {latest ? (
              <dl>
                {ORDER.map((s) => (<Fragment key={s}><dt>{LABEL[s]}</dt><dd>{count(s)}</dd></Fragment>))}
                <div style={{ display: "contents" }} className="total"><dt>Agreed fees</dt><dd>{inr(total)}</dd></div>
              </dl>
            ) : (
              <p className="hint">Counts appear here once you upload a roster.</p>
            )}
          </section>
        </div>

        <section className="ledger" aria-labelledby="l-h">
          <div className="ledger__head">
            <h2 id="l-h">Invitations</h2>
            {latest && (
              <nav className="tabs" aria-label="Filter by status">
                {["ALL", ...ORDER].map((s) => (
                  <button type="button" key={s} className="tab" aria-pressed={filter === s} onClick={() => pick(s)}>
                    {s === "ALL" ? "All" : LABEL[s]}
                    <span className="num">{s === "ALL" ? latest.invitations.length : count(s)}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>

          {loadError && !state && (
            <div className="msg msg--error" role="alert">
              <strong>Can&apos;t reach the server.</strong> Your campaigns are safe; they just aren&apos;t loading.
              <div className="actions"><button className="btn btn--card" type="button" onClick={load}>Try again</button></div>
            </div>
          )}
          {!state && !loadError && <Skeleton />}
          {state && batches.length === 0 && (
            <div className="empty">
              <h3>No campaigns yet</h3>
              <p>Each creator you invite appears here with where their reply stands, from awaiting to confirmed.</p>
              <button className="btn btn--ink" type="button" onClick={() => fileRef.current?.focus()}>Choose a roster file</button>
            </div>
          )}
          {latest && (
            <>
              <p className="when">Uploaded {day(latest.createdAt)}. {latest.complete ? "Every invitation is resolved and the summary has been sent." : "Replies still coming in."}</p>
              <Ledger batch={latest} filter={filter} />
            </>
          )}
          {batches.slice(1).length > 0 && (
            <details className="more">
              <summary>Earlier uploads ({batches.length - 1})</summary>
              {batches.slice(1).map((b) => (
                <div key={b.id} style={{ marginTop: "var(--space-md)" }}>
                  <p className="when">Uploaded {day(b.createdAt)}</p>
                  <Ledger batch={b} filter="ALL" />
                </div>
              ))}
            </details>
          )}
          {state && state.systemMail.length > 0 && (
            <details className="more">
              <summary>Notices sent to the manager about rejected rosters ({state.systemMail.length})</summary>
              {state.systemMail.map((o) => (
                <div className="mail" key={o.id}>
                  <details>
                    <summary><span>{o.subject}</span><span className="hint">to {o.to}, {o.status === "logged" ? "logged, not sent" : o.status}</span></summary>
                    <pre>{o.body}</pre>
                  </details>
                </div>
              ))}
            </details>
          )}
        </section>

        <details className="more" style={{ marginTop: "var(--space-2xl)" }}>
          <summary>Test tools</summary>
          <div className="tools">
            <form onSubmit={sendReply} aria-labelledby="r-h">
              <h3 id="r-h">Simulate a creator reply</h3>
              <p className="hint">Real replies arrive by email. This does the same thing for demos and tests.</p>
              <div className="field">
                <label htmlFor="inv">Invite ID</label>
                <input id="inv" className="input" type="text" name="invite_id" autoComplete="off" value={replyId} onChange={(e) => setReplyId(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="txt">Reply</label>
                <textarea id="txt" className="input" name="text" placeholder="Could you do 12000?" value={replyText} onChange={(e) => setReplyText(e.target.value)} />
              </div>
              <div className="actions">
                <button className="btn btn--card" type="submit" disabled={busy || !replyText.trim()}>Send reply</button>
              </div>
              {replyOut && <div className={`msg ${replyOut.ok ? "msg--ok" : "msg--error"}`} role="status">{replyOut.text}</div>}
            </form>
            <div>
              <h3>Move time</h3>
              <p className="hint">Skip the waiting to show reminders and the no-response close.</p>
              <div className="actions">
                <button className="btn btn--card" type="button" onClick={() => tick()} disabled={busy}>Check inbox now</button>
                <button className="btn btn--card" type="button" onClick={() => tick(state ? state.reminderAfterMin : 45)} disabled={busy}>Skip to reminder</button>
                <button className="btn btn--card" type="button" onClick={() => tick(state ? state.reminderAfterMin + state.graceMin : 90)} disabled={busy}>Skip to close</button>
                <button className="btn btn--card" type="button" onClick={reset}>Clear all data</button>
              </div>
            </div>
          </div>
        </details>
      </main>
      <footer className="foot"><div className="wrap">Gemini reads each reply. Fixed rules decide every fee and status, and no fee ever goes above the approved maximum.</div></footer>
    </div>
  );
}
