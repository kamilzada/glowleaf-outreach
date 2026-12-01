"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Icon, Status, LABEL, ORDER, SORTS, LANES, applyView, clock, dateKey, day, deadlineKey, hasReply, inr, laneOf, lastAt, lastNote,
  nextAction, num, rel, type Batch, type Out, type Row, type State,
} from "./shared";

const PAGES = [
  { id: "dashboard", name: "Dashboard", icon: "grid" },
  { id: "board", name: "Deal board", icon: "board" },
  { id: "invitations", name: "Invitations", icon: "list" },
  { id: "emails", name: "Emails", icon: "mail" },
  { id: "creators", name: "Creators", icon: "users" },
  { id: "calendar", name: "Calendar", icon: "calendar" },
  { id: "budget", name: "Budget", icon: "wallet" },
  { id: "activity", name: "Activity", icon: "pulse" },
  { id: "settings", name: "Settings", icon: "gear" },
];
const NAME: Record<string, string> = Object.fromEntries(PAGES.map((p) => [p.id, p.name]));

/* ---------- small pieces ---------- */

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && (
        <div className="modal__in">
          <div className="modal__h">
            <h2>{title}</h2>
            <button type="button" className="btn btn--ghost" onClick={onClose}>Close</button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

function Empty({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <button type="button" className="btn btn--cobalt" onClick={onAction}>{action}</button>}
    </div>
  );
}

function Skeleton() {
  return (<div className="skel" aria-busy="true" aria-label="Loading"><span /><span /><span /><span /></div>);
}

function Ledger({ rows, compact }: { rows: Row[]; compact?: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Invite</th><th scope="col">Creator</th><th scope="col">Campaign</th>
            <th scope="col" className="num">Fee on file</th><th scope="col" className="num">Maximum</th>
            <th scope="col">Status</th><th scope="col" className="num">Agreed fee</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <Fragment key={`${i.batchId}-${i.inviteId}`}>
              <tr>
                <td data-label="Invite"><span className="code">{i.inviteId}</span></td>
                <td data-label="Creator">{i.creatorName}<span className="sub">{i.creatorEmail}</span></td>
                <td data-label="Campaign">{i.campaign}</td>
                <td data-label="Fee on file" className="num">{num(i.standardFee)}</td>
                <td data-label="Maximum" className="num">{num(i.maxFee)}</td>
                <td data-label="Status">
                  <Status s={i.state} />
                  {!compact && (
                    <div>
                      <button type="button" className="btn btn--link" aria-expanded={!!open[i.inviteId + i.batchId]}
                        onClick={() => setOpen((o) => ({ ...o, [i.inviteId + i.batchId]: !o[i.inviteId + i.batchId] }))}>
                        {open[i.inviteId + i.batchId] ? "Hide history" : "History"}
                      </button>
                    </div>
                  )}
                  {open[i.inviteId + i.batchId] && (
                    <ul className="log">
                      {i.log.map((l, k) => (
                        <li key={k} className={l.kind === "in" ? "in" : undefined}>
                          <time>{clock(l.at)}</time>{l.kind === "in" ? `Creator wrote: ${l.text}` : l.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td data-label="Agreed fee" className="num">{i.agreedFee !== null ? num(i.agreedFee) : "-"}</td>
              </tr>
            </Fragment>
          ))}
          {rows.length === 0 && (<tr><td colSpan={7}><span className="hint">No invitations match.</span></td></tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Board({ rows }: { rows: Row[] }) {
  return (
    <>
      <div className="summary">
        {LANES.map((l) => (
          <div key={l.id} className={`l-${l.id}`}>
            <span className="lbl">{l.name}</span><b>{String(rows.filter((i) => laneOf(i) === l.id).length).padStart(2, "0")}</b>
          </div>
        ))}
      </div>
      <div className="board" role="list" aria-label="Deal board">
        {LANES.map((l) => {
          const cards = rows.filter((i) => laneOf(i) === l.id);
          return (
            <section className={`lane l-${l.id}`} key={l.id} role="listitem" aria-labelledby={`lane-${l.id}`}>
              <header className="lane__head"><h3 id={`lane-${l.id}`}>{l.name}</h3><span className="lane__n">{cards.length}</span></header>
              <p className="hint">{l.note}</p>
              <ul className="cards">
                {cards.map((i) => (
                  <li className="deal" key={`${i.batchId}-${i.inviteId}`}>
                    <div className="deal__top"><span className="code">{i.inviteId}</span><Status s={i.state} /></div>
                    <strong>{i.creatorName}</strong>
                    <span className="sub">{i.campaign}</span>
                    <div className="deal__fee">{i.agreedFee !== null ? <>Agreed {inr(i.agreedFee)}</> : <>Offer {inr(i.offeredFee)} of {inr(i.maxFee)}</>}</div>
                    {lastNote(i) && <p className="deal__note">{lastNote(i)}</p>}
                  </li>
                ))}
                {cards.length === 0 && <li className="lane__empty">Nothing here yet</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

function Filters({ q, setQ, sort, setSort, count }: { q: string; setQ: (v: string) => void; sort: string; setSort: (v: string) => void; count: number }) {
  return (
    <div className="filters" role="search">
      <div className="field grow">
        <label htmlFor="q">Search</label>
        <input id="q" className="input" type="search" name="q" autoComplete="off" placeholder="Invite, creator or campaign" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="field sel">
        <label htmlFor="sort">Sort by</label>
        <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.entries(SORTS).map(([k, v]) => (<option key={k} value={k}>{v}</option>))}
        </select>
      </div>
      <span className="count">{count} invitation{count === 1 ? "" : "s"}</span>
    </div>
  );
}

function Kpi({ label, value, sub, icon, tone }: { label: string; value: string; sub: string; icon: string; tone?: "warn" | "ok" }) {
  return (
    <div className={`kpi${tone ? ` kpi--${tone}` : ""}`}>
      <div className="kpi__label">{label}</div>
      <div className="kpi__num">{value}</div>
      <div className="kpi__sub">{sub}</div>
      <span className="kpi__ico"><Icon name={icon} /></span>
    </div>
  );
}

function BarRow({ label, value, max, tone }: { label: string; value: number; max: number; tone?: "green" | "amber" }) {
  const w = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="bar">
      <span>{label}</span>
      <div className="bar__track"><div className={`bar__fill${tone ? ` bar__fill--${tone}` : ""}`} style={{ width: `${value ? w : 0}%` }} /></div>
      <b>{value}</b>
    </div>
  );
}

/* ---------- app ---------- */

export default function App() {
  const [data, setData] = useState<State | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [page, setPage] = useState("dashboard");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("invite");
  const [status, setStatus] = useState("ALL");
  const [menu, setMenu] = useState<"bell" | "cal" | "me" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [upload, setUpload] = useState<{ ok: boolean; errors?: string[]; msg?: string } | null>(null);
  const [replyId, setReplyId] = useState("INV-001");
  const [replyText, setReplyText] = useState("");
  const [replyOut, setReplyOut] = useState<{ ok: boolean; text: string } | null>(null);
  const [name, setName] = useState("Manager");
  const [mailTab, setMailTab] = useState("sent");
  const [month, setMonth] = useState<Date>(() => new Date(2026, 11, 1));
  const [picked, setPicked] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);

  /* url + profile */
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const pg = p.get("page");
    if (pg && NAME[pg]) setPage(pg);
    setQ(p.get("q") ?? "");
    const so = p.get("sort"); if (so && SORTS[so]) setSort(so);
    const st = p.get("status"); if (st && (st === "ALL" || ORDER.includes(st))) setStatus(st);
    try { const n = localStorage.getItem("glowleaf.name"); if (n) setName(n); } catch {}
    setNow(Date.now());
    setMonth(new Date());
  }, []);
  const setParam = (key: string, val: string, dflt: string) => {
    const u = new URL(window.location.href);
    if (!val || val === dflt) u.searchParams.delete(key); else u.searchParams.set(key, val);
    window.history.replaceState(null, "", u);
  };
  const go = (id: string) => { setPage(id); setMenu(null); setParam("page", id, "dashboard"); window.scrollTo({ top: 0 }); };
  const pickQ = (v: string) => { setQ(v); setParam("q", v, ""); };
  const pickSort = (v: string) => { setSort(v); setParam("sort", v, "invite"); };
  const pickStatus = (v: string) => { setStatus(v); setParam("status", v, "ALL"); };
  const saveName = (v: string) => { setName(v); try { localStorage.setItem("glowleaf.name", v); } catch {} };

  /* data */
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (!r.ok) throw new Error("bad status");
      setData(await r.json());
      setLoadError(false);
    } catch { setLoadError(true); }
  }, []);
  useEffect(() => {
    load();
    const a = setInterval(load, 5000);
    const b = setInterval(() => fetch("/api/tick", { method: "POST" }).then(load).catch(() => {}), 60000);
    const c = setInterval(() => setNow(Date.now()), 30000);
    return () => { clearInterval(a); clearInterval(b); clearInterval(c); };
  }, [load]);

  /* close menus */
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".menuwrap")) setMenu(null); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, []);

  /* derived */
  const batches: Batch[] = data ? data.batches : [];
  const rows: Row[] = useMemo(() => batches.flatMap((b) => b.invitations.map((i) => ({ ...i, batchId: b.id, batchAt: b.createdAt }))), [batches]);
  const stats = useMemo(() => {
    const confirmed = rows.filter((r) => r.state === "CONFIRMED");
    const approved = rows.reduce((n, r) => n + r.maxFee, 0);
    const spend = confirmed.reduce((n, r) => n + (r.agreedFee ?? 0), 0);
    const saved = confirmed.reduce((n, r) => n + (r.maxFee - (r.agreedFee ?? 0)), 0);
    const violations = confirmed.filter((r) => (r.agreedFee ?? 0) > r.maxFee).length;
    const today = dateKey(new Date(now || Date.now()));
    const due = confirmed.filter((r) => deadlineKey(r.postDeadline));
    const overdue = due.filter((r) => (deadlineKey(r.postDeadline) as string) < today).length;
    return {
      confirmed: confirmed.length, approved, spend, saved, violations, due: due.length, overdue,
      active: batches.filter((b) => !b.complete).length,
      creators: new Set(rows.map((r) => r.creatorEmail.toLowerCase())).size,
      awaiting: rows.filter((r) => r.state === "AWAITING").length,
      escalated: rows.filter((r) => r.state === "ESCALATED").length,
      replied: rows.filter(hasReply).length,
      negotiated: rows.filter((r) => r.countered || r.clarified).length,
      compliance: confirmed.length ? Math.round(((confirmed.length - violations) / confirmed.length) * 100) : 100,
    };
  }, [rows, batches, now]);

  const alerts = useMemo(() => {
    const out: { key: string; title: string; sub: string; at: number; soon: boolean }[] = [];
    rows.filter((r) => r.state === "ESCALATED").forEach((r) =>
      out.push({ key: `${r.batchId}${r.inviteId}e`, title: `${r.inviteId} needs your decision`, sub: `${r.creatorName} raised ${r.escalationReason ?? "a new term"}`, at: 0, soon: true }));
    if (data) rows.forEach((r) => {
      const n = nextAction(r, data.reminderAfterMin, data.graceMin);
      if (!n) return;
      const left = n.at - now;
      out.push({
        key: `${r.batchId}${r.inviteId}t`,
        title: n.kind === "reminder" ? `Reminder to ${r.creatorName}` : `${r.inviteId} will close as no response`,
        sub: `${r.inviteId}, ${now && left > 0 ? rel(left) : "runs on the next check"}`,
        at: n.at, soon: left <= 30 * 60000,
      });
    });
    return out.sort((a, b) => a.at - b.at);
  }, [rows, data, now]);
  const bellCount = alerts.filter((a) => a.soon).length;

  const view = applyView(rows, status, q, sort);
  const upcoming = useMemo(() => {
    const today = dateKey(new Date(now || Date.now()));
    return rows.filter((r) => r.state === "CONFIRMED" && deadlineKey(r.postDeadline) && (deadlineKey(r.postDeadline) as string) >= today)
      .sort((a, b) => (deadlineKey(a.postDeadline) as string).localeCompare(deadlineKey(b.postDeadline) as string)).slice(0, 5);
  }, [rows, now]);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "GL";
  const hour = now ? new Date(now).getHours() : 12;
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  /* actions */
  async function doUpload(e: React.FormEvent) {
    e.preventDefault();
    const f = fileRef.current?.files?.[0];
    setUpload(null);
    if (!f) { setUpload({ ok: false, errors: ["Choose an .xlsx roster first."] }); return; }
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json();
      if (j.ok) setUpload({ ok: true, msg: `${j.invitations.length} invitation${j.invitations.length === 1 ? "" : "s"} sent at each creator's standard fee.` });
      else setUpload({ ok: false, errors: j.errors, msg: j.managerNotified ? "The manager has been emailed the details. Nothing was sent to creators." : "Nothing was sent to creators." });
    } catch { setUpload({ ok: false, errors: ["The upload didn't reach the server. Check your connection and try again."] }); }
    setBusy(false); load();
  }
  async function sendReply(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setReplyOut(null);
    try {
      const r = await fetch("/api/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ invite_id: replyId, text: replyText }) });
      const j = await r.json();
      if (j.ok && j.state) setReplyOut({ ok: true, text: `${j.invite_id} is now ${LABEL[j.state]?.toLowerCase() ?? j.state}${j.agreed_fee ? ` at ${inr(j.agreed_fee)}` : ""}.` });
      else setReplyOut({ ok: !!j.ok, text: j.message || "Done." });
      if (j.ok) setReplyText("");
    } catch { setReplyOut({ ok: false, text: "The reply didn't reach the server." }); }
    setBusy(false); load();
  }
  async function tick(advance = 0) {
    setBusy(true);
    try { await fetch(`/api/tick${advance ? `?advance=${advance}` : ""}`, { method: "POST" }); } catch {}
    setBusy(false); load();
  }
  async function reset() {
    if (!confirm("Clear every campaign and email? This cannot be undone.")) return;
    await fetch("/api/reset", { method: "POST" }); load();
  }

  const openUpload = () => { setUpload(null); setUploadOpen(true); setMenu(null); };
  const openReply = () => { setReplyOut(null); setReplyOpen(true); setMenu(null); };

  /* pages */
  const needData = (children: ReactNode) => {
    if (!data && !loadError) return <div className="card"><Skeleton /></div>;
    if (!data && loadError)
      return (
        <div className="msg msg--error" role="alert">
          <strong>Can&apos;t reach the server.</strong> Your campaigns are safe; they just aren&apos;t loading.
          <div className="actions"><button type="button" className="btn btn--ghost" onClick={load}>Try again</button></div>
        </div>
      );
    if (rows.length === 0)
      return <Empty title="No campaigns yet" text="Upload a roster and each creator you invite appears here with where their reply stands." action="New campaign" onAction={openUpload} />;
    return children;
  };

  const allOutbox: (Out & { campaign: string })[] = useMemo(
    () => batches.flatMap((b) => b.outbox.map((o) => ({ ...o, campaign: b.invitations[0]?.campaign ?? "" }))).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
    [batches],
  );
  const feed = useMemo(
    () => rows.flatMap((r) => r.log.map((l) => ({ ...l, inviteId: r.inviteId, creator: r.creatorName, key: `${r.batchId}${r.inviteId}${l.at}${l.text}` }))).sort((a, b) => b.at - a.at).slice(0, 80),
    [rows],
  );

  const Dashboard = (
    <>
      <div className="titlebar">
        <div>
          <h1>{greet}, {name.split(" ")[0] || "Manager"}<i>.</i></h1>
          <p>Less back-and-forth. Every creator offered the approved fee, negotiated within limits, and accounted for.</p>
        </div>
        <div className="row">
          <button type="button" className="btn btn--ghost" onClick={reset}><Icon name="refresh" />Reset data</button>
          <button type="button" className="btn btn--cobalt" onClick={openUpload}><Icon name="upload" />New campaign</button>
        </div>
      </div>
      <section className="hero" aria-label="Get started">
        <div className="hero__body">
          <span className="pill">Connect, negotiate, confirm</span>
          <h2>Every creator, <i>accounted for.</i></h2>
          <p>Upload the roster once. Invitations go out at each creator&apos;s fee on file, replies are read as they arrive, and you hear back in one summary.</p>
          <div className="row">
            <button type="button" className="btn btn--cobalt" onClick={openUpload}><Icon name="upload" />1 · Upload campaign roster</button>
            <button type="button" className="btn btn--ghost" onClick={openReply}><Icon name="send" />2 · Simulate a creator reply</button>
          </div>
        </div>
        <div className="rings" aria-hidden="true"><span /><span /><span />
          <i className="dot" style={{ left: 40, top: 90 }}><Icon name="mail" /></i>
          <i className="dot" style={{ right: 90, top: 30 }}><Icon name="check" /></i>
          <i className="dot" style={{ right: 150, bottom: 40 }}><Icon name="send" /></i>
        </div>
      </section>
      <div className="kpis">
        <Kpi label="Active campaigns" value={String(stats.active).padStart(2, "0")} sub="Outreach in progress" icon="send" />
        <Kpi label="Total creators" value={String(stats.creators).padStart(2, "0")} sub="In your campaigns" icon="users" />
        <Kpi label="Total invitations" value={String(rows.length).padStart(2, "0")} sub="Across all uploads" icon="mail" />
        <Kpi label="Confirmed deals" value={String(stats.confirmed).padStart(2, "0")} sub="A clear yes to a specific fee" icon="check" tone="ok" />
        <Kpi label="Pending replies" value={String(stats.awaiting).padStart(2, "0")} sub="Still in the outreach window" icon="clock" />
        <Kpi label="Escalations" value={String(stats.escalated).padStart(2, "0")} sub="Terms that need your decision" icon="alert" tone="warn" />
        <Kpi label="Approved budget" value={inr(stats.approved)} sub="Sum of approved maximums" icon="wallet" />
        <Kpi label="Confirmed spend" value={inr(stats.spend)} sub={`Saved ${inr(stats.saved)} vs maximum`} icon="wallet" tone="ok" />
        <Kpi label="Budget compliance" value={`${stats.compliance}%`} sub={`${stats.violations} fee violation${stats.violations === 1 ? "" : "s"}`} icon="shield" tone="ok" />
        <Kpi label="Deliverables due" value={String(stats.due).padStart(2, "0")} sub={`${stats.overdue} overdue`} icon="calendar" tone={stats.overdue ? "warn" : undefined} />
      </div>
      <div className="two">
        <section className="card" aria-labelledby="f-h">
          <div className="card__h"><h2 id="f-h">Campaign funnel</h2><span className="hint">Invited to confirmed</span></div>
          {rows.length === 0 ? <p className="hint">Appears once you upload a roster.</p> : (
            <div className="bars">
              <BarRow label="Invited" value={rows.length} max={rows.length} />
              <BarRow label="Replied" value={stats.replied} max={rows.length} />
              <BarRow label="Negotiated" value={stats.negotiated} max={rows.length} tone="amber" />
              <BarRow label="Confirmed" value={stats.confirmed} max={rows.length} tone="green" />
            </div>
          )}
        </section>
        <section className="card" aria-labelledby="b-h">
          <div className="card__h"><h2 id="b-h">Budget utilisation</h2><span className="hint">Confirmed spend against approved maximums</span></div>
          <div className="big">{inr(stats.spend)} <span className="hint">of {inr(stats.approved)}</span></div>
          <div className="bar" style={{ gridTemplateColumns: "minmax(0,1fr) 44px", marginTop: 12 }}>
            <div className="bar__track"><div className="bar__fill" style={{ width: `${stats.approved ? Math.max(stats.spend ? 2 : 0, Math.round((stats.spend / stats.approved) * 100)) : 0}%` }} /></div>
            <b>{stats.approved ? Math.round((stats.spend / stats.approved) * 100) : 0}%</b>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>No fee ever goes above an approved maximum, so compliance stays at {stats.compliance}%.</p>
        </section>
      </div>
      <section aria-labelledby="s-h">
        <div className="card__h"><h2 id="s-h" style={{ fontSize: "1.1rem" }}>Invitation status</h2><button type="button" className="btn btn--link" onClick={() => go("invitations")}>View all invitations</button></div>
        {needData(<Ledger rows={applyView(rows, "ALL", "", "activity").slice(0, 6)} compact />)}
      </section>
    </>
  );

  const BoardPage = (
    <>
      <div className="titlebar"><div><h1>Where every deal stands<i>.</i></h1><p>Outreach, negotiating, needs a decision, deal locked: one card per invitation.</p></div></div>
      {needData(<><Filters q={q} setQ={pickQ} sort={sort} setSort={pickSort} count={view.length} /><Board rows={view} /></>)}
    </>
  );

  const InvitationsPage = (
    <>
      <div className="titlebar"><div><h1>Invitations<i>.</i></h1><p>Every invitation, its fee on file and its maximum, with the full history of what happened.</p></div></div>
      {needData(
        <>
          <Filters q={q} setQ={pickQ} sort={sort} setSort={pickSort} count={view.length} />
          <nav className="tabs" aria-label="Filter by status">
            {["ALL", ...ORDER].map((s) => (
              <button type="button" key={s} className="tab" aria-pressed={status === s} onClick={() => pickStatus(s)}>
                {s === "ALL" ? "All" : LABEL[s]}<b>{s === "ALL" ? rows.length : rows.filter((r) => r.state === s).length}</b>
              </button>
            ))}
          </nav>
          <Ledger rows={view} />
          {batches.filter((b) => b.complete).slice(-1).map((b) => (
            <details key={b.id} className="mail" style={{ marginTop: 16 }}>
              <summary>Latest summary email sent to the manager</summary>
              <pre className="sumlines">{b.summaryLines.join("\n")}</pre>
            </details>
          ))}
        </>,
      )}
    </>
  );

  const received = feed.filter((f) => f.kind === "in");
  const EmailsPage = (
    <>
      <div className="titlebar"><div><h1>Emails<i>.</i></h1><p>Everything the system sent, and every reply it received from creators.</p></div></div>
      <nav className="tabs" aria-label="Email folder">
        {[["sent", "Sent", allOutbox.length], ["received", "Replies received", received.length], ["notices", "Manager notices", data ? data.systemMail.length : 0]].map(([id, label, n]) => (
          <button type="button" key={id as string} className="tab" aria-pressed={mailTab === id} onClick={() => setMailTab(id as string)}>{label}<b>{n}</b></button>
        ))}
      </nav>
      {!data && !loadError && <div className="card"><Skeleton /></div>}
      {data && mailTab === "sent" && (allOutbox.length === 0 ? <Empty title="Nothing sent yet" text="Invitations, confirmations, reminders and manager emails appear here." action="New campaign" onAction={openUpload} /> :
        allOutbox.map((o) => (
          <details className="mail" key={o.id}>
            <summary><span>{o.subject}</span><span className="hint">to {o.to}, {o.status === "logged" ? "logged, not sent" : o.status}</span></summary>
            <pre>{o.body}</pre>
          </details>
        )))}
      {data && mailTab === "received" && (received.length === 0 ? <Empty title="No replies yet" text="Creator replies appear here as soon as they arrive in the Gmail inbox." /> :
        <ul className="list card">{received.map((f) => (<li key={f.key}><span><span className="code">{f.inviteId}</span> {f.creator}: {f.text}</span><time>{day(f.at)}</time></li>))}</ul>)}
      {data && mailTab === "notices" && (data.systemMail.length === 0 ? <Empty title="No notices" text="When a roster is rejected, the manager gets an email listing what to fix. It appears here." /> :
        data.systemMail.map((o) => (
          <details className="mail" key={o.id}><summary><span>{o.subject}</span><span className="hint">to {o.to}, {o.status === "logged" ? "logged, not sent" : o.status}</span></summary><pre>{o.body}</pre></details>
        )))}
    </>
  );

  const creators = useMemo(() => {
    const m = new Map<string, { row: Row; n: number; deals: number }>();
    [...rows].sort((a, b) => a.batchAt - b.batchAt).forEach((r) => {
      const k = r.creatorEmail.toLowerCase();
      const cur = m.get(k);
      m.set(k, { row: r, n: (cur?.n ?? 0) + 1, deals: (cur?.deals ?? 0) + (r.state === "CONFIRMED" ? 1 : 0) });
    });
    const needle = q.trim().toLowerCase();
    return [...m.values()].filter((c) => !needle || `${c.row.creatorName} ${c.row.creatorEmail}`.toLowerCase().includes(needle)).sort((a, b) => a.row.creatorName.localeCompare(b.row.creatorName));
  }, [rows, q]);
  const CreatorsPage = (
    <>
      <div className="titlebar"><div><h1>Creators<i>.</i></h1><p>Everyone you have invited, with the fee on file and the maximum approved for them.</p></div></div>
      {needData(
        <>
          <div className="filters" role="search"><div className="field grow"><label htmlFor="cq">Search</label><input id="cq" className="input" type="search" autoComplete="off" placeholder="Name or email" value={q} onChange={(e) => pickQ(e.target.value)} /></div><span className="count">{creators.length} creator{creators.length === 1 ? "" : "s"}</span></div>
          <div className="tablewrap">
            <table>
              <thead><tr><th scope="col">Creator</th><th scope="col" className="num">Fee on file</th><th scope="col" className="num">Maximum</th><th scope="col" className="num">Invitations</th><th scope="col" className="num">Deals</th><th scope="col">Latest status</th></tr></thead>
              <tbody>
                {creators.map((c) => (
                  <tr key={c.row.creatorEmail}>
                    <td data-label="Creator">{c.row.creatorName}<span className="sub">{c.row.creatorEmail}</span></td>
                    <td data-label="Fee on file" className="num">{num(c.row.standardFee)}</td>
                    <td data-label="Maximum" className="num">{num(c.row.maxFee)}</td>
                    <td data-label="Invitations" className="num">{c.n}</td>
                    <td data-label="Deals" className="num">{c.deals}</td>
                    <td data-label="Latest status"><Status s={c.row.state} /></td>
                  </tr>
                ))}
                {creators.length === 0 && <tr><td colSpan={6}><span className="hint">No creators match.</span></td></tr>}
              </tbody>
            </table>
          </div>
        </>,
      )}
    </>
  );

  /* calendar */
  const calCells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first); start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, k) => { const d = new Date(start); d.setDate(start.getDate() + k); return d; });
  }, [month]);
  const events = useMemo(() => {
    const m = new Map<string, { kind: "done" | "open" | "rem"; label: string }[]>();
    const add = (k: string | null, e: { kind: "done" | "open" | "rem"; label: string }) => { if (!k) return; m.set(k, [...(m.get(k) ?? []), e]); };
    rows.forEach((r) => {
      add(deadlineKey(r.postDeadline), { kind: r.state === "CONFIRMED" ? "done" : "open", label: `${r.inviteId} post deadline${r.state === "CONFIRMED" ? "" : ` (${LABEL[r.state].toLowerCase()})`}` });
      if (data) { const n = nextAction(r, data.reminderAfterMin, data.graceMin); if (n) add(dateKey(new Date(n.at)), { kind: "rem", label: `${r.inviteId} ${n.kind === "reminder" ? "reminder due" : "closes as no response"} at ${clock(n.at)}` }); }
    });
    return m;
  }, [rows, data]);
  const todayKey = dateKey(new Date(now || Date.now()));
  const CalendarPage = (
    <>
      <div className="titlebar"><div><h1>Calendar<i>.</i></h1><p>Posting deadlines for your invitations, and when the next reminders and closures are due.</p></div></div>
      <section className="card">
        <div className="calhead">
          <h2>{month.toLocaleString([], { month: "long", year: "numeric" })}</h2>
          <div className="calnav">
            <button type="button" className="iconbtn" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><Icon name="left" /></button>
            <button type="button" className="btn btn--ghost" onClick={() => { setMonth(new Date()); setPicked(todayKey); }}>Today</button>
            <button type="button" className="iconbtn" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><Icon name="right" /></button>
          </div>
        </div>
        <div className="cal" role="grid" aria-label="Month">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (<div className="cal__dow" key={d} role="columnheader">{d}</div>))}
          {calCells.map((d) => {
            const k = dateKey(d); const ev = events.get(k) ?? [];
            return (
              <button type="button" key={k} className={`cal__day${d.getMonth() !== month.getMonth() ? " cal__day--out" : ""}${k === todayKey ? " cal__day--today" : ""}`} aria-pressed={picked === k} onClick={() => setPicked(k)} aria-label={`${d.toDateString()}, ${ev.length} event${ev.length === 1 ? "" : "s"}`}>
                <span className="cal__d">{d.getDate()}</span>
                {ev.slice(0, 2).map((e, i) => (<span key={i} className={`cal__ev${e.kind === "rem" ? " cal__ev--rem" : e.kind === "open" ? " cal__ev--open" : ""}`}>{e.label}</span>))}
                {ev.length > 2 && <span className="hint">+{ev.length - 2} more</span>}
              </button>
            );
          })}
        </div>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <div className="card__h"><h2>{picked ? new Date(`${picked}T12:00:00`).toDateString() : "Select a day"}</h2></div>
        {!picked ? <p className="hint">Pick a day to see what is due.</p> : (events.get(picked) ?? []).length === 0 ? <p className="hint">Nothing due on this day.</p> :
          <ul className="list">{(events.get(picked) ?? []).map((e, i) => (<li key={i}><span>{e.label}</span></li>))}</ul>}
      </section>
    </>
  );

  /* budget */
  const byCampaign = useMemo(() => batches.map((b) => {
    const conf = b.invitations.filter((i) => i.state === "CONFIRMED");
    const approved = b.invitations.reduce((n, i) => n + i.maxFee, 0);
    const spend = conf.reduce((n, i) => n + (i.agreedFee ?? 0), 0);
    return { id: b.id, at: b.createdAt, campaign: b.invitations[0]?.campaign ?? "", n: b.invitations.length, conf: conf.length, approved, spend, saved: conf.reduce((n, i) => n + (i.maxFee - (i.agreedFee ?? 0)), 0) };
  }).reverse(), [batches]);
  const BudgetPage = (
    <>
      <div className="titlebar"><div><h1>Budget<i>.</i></h1><p>Confirmed spend against the maximum approved for each creator. No deal ever goes above it.</p></div></div>
      {needData(
        <>
          <div className="kpis">
            <Kpi label="Approved budget" value={inr(stats.approved)} sub="Sum of approved maximums" icon="wallet" />
            <Kpi label="Confirmed spend" value={inr(stats.spend)} sub={`${stats.confirmed} confirmed deal${stats.confirmed === 1 ? "" : "s"}`} icon="wallet" tone="ok" />
            <Kpi label="Saved vs maximum" value={inr(stats.saved)} sub="Maximum minus agreed fees" icon="check" tone="ok" />
            <Kpi label="Budget compliance" value={`${stats.compliance}%`} sub={`${stats.violations} fee violation${stats.violations === 1 ? "" : "s"}`} icon="shield" tone="ok" />
          </div>
          <div className="tablewrap">
            <table>
              <thead><tr><th scope="col">Campaign</th><th scope="col">Uploaded</th><th scope="col" className="num">Invitations</th><th scope="col" className="num">Deals</th><th scope="col" className="num">Approved</th><th scope="col" className="num">Spend</th><th scope="col" className="num">Saved</th></tr></thead>
              <tbody>
                {byCampaign.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Campaign">{c.campaign}</td><td data-label="Uploaded">{day(c.at)}</td>
                    <td data-label="Invitations" className="num">{c.n}</td><td data-label="Deals" className="num">{c.conf}</td>
                    <td data-label="Approved" className="num">{num(c.approved)}</td><td data-label="Spend" className="num">{num(c.spend)}</td><td data-label="Saved" className="num">{num(c.saved)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>,
      )}
    </>
  );

  const ActivityPage = (
    <>
      <div className="titlebar"><div><h1>Activity<i>.</i></h1><p>A running log of every email sent, reply read and decision made.</p></div></div>
      {needData(<ul className="list card">{feed.map((f) => (<li key={f.key}><span><span className="code">{f.inviteId}</span> {f.creator}: {f.kind === "in" ? `replied, "${f.text.slice(0, 120)}"` : f.text}</span><time>{day(f.at)}</time></li>))}</ul>)}
    </>
  );

  const SettingsPage = (
    <>
      <div className="titlebar"><div><h1>Settings<i>.</i></h1><p>Your profile, how the system is connected, and tools for demos and tests.</p></div></div>
      <div className="two">
        <section className="card">
          <h2>Profile</h2>
          <div className="field"><label htmlFor="pn">Your name</label><input id="pn" className="input" type="text" value={name} onChange={(e) => saveName(e.target.value)} autoComplete="name" /></div>
          <p className="hint" style={{ marginTop: 8 }}>Shown in the greeting and your profile menu. Saved on this device only.</p>
        </section>
        <section className="card">
          <h2>Connections</h2>
          <ul className="list">
            <li><span>Email</span><b className={data?.mailEnabled ? "ok-t" : "warn-t"}>{data ? (data.mailEnabled ? "Gmail sending live" : "Dry run, nothing leaves") : "Checking"}</b></li>
            <li><span>Reply reader</span><b className={data?.geminiEnabled ? "ok-t" : "warn-t"}>{data ? (data.geminiEnabled ? "Gemini" : "Fallback reader") : "Checking"}</b></li>
            <li><span>Reminder</span><b>{data ? `${data.reminderAfterMin} min after the invitation` : "-"}</b></li>
            <li><span>Close as no response</span><b>{data ? `${data.reminderAfterMin + data.graceMin} min after the invitation` : "-"}</b></li>
          </ul>
        </section>
      </div>
      <section className="card">
        <h2>Test tools</h2>
        <p className="hint">Real replies arrive by email. These do the same things on demand for demos and tests.</p>
        <div className="actions">
          <button type="button" className="btn btn--cobalt" onClick={openReply}><Icon name="send" />Simulate a creator reply</button>
          <button type="button" className="btn btn--ghost" onClick={() => tick()} disabled={busy}>Check inbox now</button>
          <button type="button" className="btn btn--ghost" onClick={() => tick(data ? data.reminderAfterMin : 45)} disabled={busy}>Skip to reminder</button>
          <button type="button" className="btn btn--ghost" onClick={() => tick(data ? data.reminderAfterMin + data.graceMin : 90)} disabled={busy}>Skip to close</button>
          <button type="button" className="btn btn--ghost" onClick={reset}>Clear all data</button>
        </div>
      </section>
    </>
  );

  const content: Record<string, ReactNode> = {
    dashboard: Dashboard, board: BoardPage, invitations: InvitationsPage, emails: EmailsPage, creators: CreatorsPage,
    calendar: CalendarPage, budget: BudgetPage, activity: ActivityPage, settings: SettingsPage,
  };

  return (
    <div>
      <aside className="rail" aria-label="Main">
        <div className="rail__logo" aria-hidden="true"><Icon name="leaf" /></div>
        <nav className="rail__nav" aria-label="Pages">
          {PAGES.filter((p) => p.id !== "settings").map((p) => (
            <button type="button" key={p.id} className="rail__btn" data-tip={p.name} aria-label={p.name} aria-current={page === p.id ? "page" : undefined} onClick={() => go(p.id)}>
              <Icon name={p.icon} />
              {p.id === "board" && stats.escalated > 0 && <span className="rail__n">{stats.escalated}</span>}
            </button>
          ))}
        </nav>
        <button type="button" className="rail__btn" data-tip="Settings" aria-label="Settings" aria-current={page === "settings" ? "page" : undefined} onClick={() => go("settings")}><Icon name="gear" /></button>
        <button type="button" className="rail__me" aria-label="Your profile" onClick={() => go("settings")}>{initials}</button>
      </aside>

      <div className="col">
        <header className="top">
          <div className="top__in">
            <div className="crumbs"><span>Workspace</span><span aria-hidden="true">/</span><b>{NAME[page]}</b></div>
            <div className="top__right">
              {data && <span className={`live${data.mailEnabled ? "" : " live--dry"}`}>{data.mailEnabled ? "LIVE" : "DRY RUN"}</span>}

              <div className="menuwrap">
                <button type="button" className="iconbtn" aria-label={`Reminders${bellCount ? `, ${bellCount} need attention` : ""}`} aria-expanded={menu === "bell"} aria-haspopup="true" onClick={() => setMenu(menu === "bell" ? null : "bell")}>
                  <Icon name="bell" />{bellCount > 0 && <span className="rail__n">{bellCount}</span>}
                </button>
                {menu === "bell" && (
                  <div className="menu" role="region" aria-label="Reminders">
                    <h3>Reminders and decisions</h3>
                    {alerts.length === 0 ? <p className="hint" style={{ padding: "4px 8px 8px" }}>Nothing is waiting on you. Reminders to creators and escalations show up here.</p> : (
                      <ul>{alerts.slice(0, 8).map((a) => (<li key={a.key}>{a.title}<small>{a.sub}</small></li>))}</ul>
                    )}
                  </div>
                )}
              </div>

              <div className="menuwrap">
                <button type="button" className="iconbtn" aria-label="Upcoming deadlines" aria-expanded={menu === "cal"} aria-haspopup="true" onClick={() => setMenu(menu === "cal" ? null : "cal")}><Icon name="calendar" /></button>
                {menu === "cal" && (
                  <div className="menu" role="region" aria-label="Upcoming deadlines">
                    <h3>Upcoming posting deadlines</h3>
                    {upcoming.length === 0 ? <p className="hint" style={{ padding: "4px 8px 8px" }}>No confirmed deals with an upcoming deadline yet.</p> : (
                      <ul>{upcoming.map((r) => (<li key={r.batchId + r.inviteId}>{r.creatorName}<small>{r.inviteId}, post by {deadlineKey(r.postDeadline)}</small></li>))}</ul>
                    )}
                    <button type="button" className="item" style={{ marginTop: 8 }} onClick={() => go("calendar")}><Icon name="calendar" />Open the calendar</button>
                  </div>
                )}
              </div>

              <div className="menuwrap">
                <button type="button" className="avatar" aria-label="Profile menu" aria-expanded={menu === "me"} aria-haspopup="true" onClick={() => setMenu(menu === "me" ? null : "me")}>{initials}</button>
                {menu === "me" && (
                  <div className="menu" role="region" aria-label="Profile">
                    <div className="who"><span className="avatar" aria-hidden="true">{initials}</span><div><strong>{name}</strong><div className="hint">Brand manager, Glowleaf</div></div></div>
                    <button type="button" className="item" onClick={() => go("settings")}><Icon name="gear" />Profile and settings</button>
                    <button type="button" className="item" onClick={openUpload}><Icon name="upload" />New campaign</button>
                    <button type="button" className="item" onClick={() => go("emails")}><Icon name="inbox" />Emails and replies</button>
                    <div className="hint" style={{ padding: "8px 10px 2px" }}>
                      Email {data ? (data.mailEnabled ? <span className="ok-t">live</span> : <span className="warn-t">dry run</span>) : "checking"}, replies read by {data ? (data.geminiEnabled ? "Gemini" : "fallback reader") : "checking"}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="page">{content[page]}</main>
      </div>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="New campaign">
        <form onSubmit={doUpload}>
          <p className="hint" style={{ marginTop: 8 }}>An Excel file with a Creators sheet and an Invitations sheet. Invitations go out at each creator&apos;s standard fee.</p>
          <div className="field"><label htmlFor="roster">Roster file (.xlsx)</label><input id="roster" name="file" ref={fileRef} className="input" type="file" accept=".xlsx" /></div>
          <div className="actions">
            <button className="btn btn--cobalt" type="submit" disabled={busy}><Icon name="upload" />Upload and send invitations</button>
            <a className="btn btn--link" href="/Glowleaf_Input_Template.xlsx" download>Download the template</a>
          </div>
          {upload?.ok && <div className="msg msg--ok" role="status"><strong>Sent.</strong> {upload.msg}</div>}
          {upload && !upload.ok && (
            <div className="msg msg--error" role="alert"><strong>This roster can&apos;t be used.</strong> {upload.msg}<ul>{upload.errors?.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          )}
        </form>
      </Modal>

      <Modal open={replyOpen} onClose={() => setReplyOpen(false)} title="Simulate a creator reply">
        <form onSubmit={sendReply}>
          <p className="hint" style={{ marginTop: 8 }}>Real replies arrive by email. This does the same thing for demos and tests.</p>
          <div className="field"><label htmlFor="inv">Invite ID</label><input id="inv" className="input" type="text" name="invite_id" autoComplete="off" value={replyId} onChange={(e) => setReplyId(e.target.value)} /></div>
          <div className="field"><label htmlFor="txt">Reply</label><textarea id="txt" className="input" name="text" placeholder="Could you do 12000?" value={replyText} onChange={(e) => setReplyText(e.target.value)} /></div>
          <div className="actions"><button className="btn btn--cobalt" type="submit" disabled={busy || !replyText.trim()}><Icon name="send" />Send reply</button></div>
          {replyOut && <div className={`msg ${replyOut.ok ? "msg--ok" : "msg--error"}`} role="status">{replyOut.text}</div>}
        </form>
      </Modal>
    </div>
  );
}
