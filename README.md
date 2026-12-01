# Glowleaf Creator Outreach

Upload a campaign roster (Excel). The system emails every invited creator, negotiates the fee within the approved limits, and reports back to the brand manager once: every creator is either confirmed or clearly accounted for.

College assignment: Mesa AI Term 2 mid-term build.

**Live app:** https://glowleaf-outreach-three.vercel.app (no login)  
**Repo:** https://github.com/kamilzada/glowleaf-outreach

## How it works

1. **Upload** `.xlsx` (sheets `Creators` and `Invitations`, see `public/Glowleaf_Input_Template.xlsx`). The file is validated first. If anything is wrong (missing sheet, creator not on the list, creator without email, invitation without manager email, bad fees...) the manager is emailed what is wrong and **nothing is sent to creators**.
2. **Invitations** go out from Gmail at each creator's standard fee. Every subject starts with `[INV-xxx]`.
3. **Replies** are read from the Gmail inbox (IMAP). **Gemini only reads** each reply (intent, fee asked, extra terms). **Plain code decides** every fee and status (`src/lib/rules.ts`), so the AI can never set a fee or go above the approved maximum.
4. **Timers**: one reminder, then `NO_RESPONSE`. Unclear replies get one clarification, then count as a no. Opt-outs are never emailed again.
5. **Escalation**: exclusivity / content reuse in ads is neither agreed nor refused. The manager gets `ESCALATION [INV-004]`.
6. **Summary**: when every invitation is final, one email `Creator outreach summary` with lines like `INV-001 | CONFIRMED | 12000`.

### Fee rules
| Creator asks | Result |
|---|---|
| Yes / standard fee | CONFIRMED at standard fee |
| More than standard, up to max | CONFIRMED at the asked fee |
| More than max | Counter once at the max. If they still want more: polite no, DECLINED |
| Exclusivity / ad reuse | ESCALATED to the manager |
| Unclear | Ask once, then DECLINED |
| No reply | One reminder, then NO_RESPONSE |
| "Don't email me" | DECLINED, never emailed again |

## API (open, no login)

| Endpoint | Purpose |
|---|---|
| `POST /api/upload` | multipart field `file` (.xlsx), or JSON `{creators:[...], invitations:[...]}`, or raw .xlsx body. `200 {ok:true,...}` or `400 {ok:false, errors:[...]}` |
| `POST /api/reply` | `{"invite_id":"INV-001","text":"Could you do 12000?"}` simulates a creator reply |
| `POST /api/tick` | polls the inbox + runs reminder/no-response timers. `?advance=60` pretends 60 minutes passed (demo) |
| `GET /api/state` | everything: invitations, statuses, outbox |
| `POST /api/reset` | clears data (local dev only; in production needs `RESET_KEY`) |

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in keys (optional locally)
npm run dev                  # http://localhost:3000
npm test                     # rule engine unit tests
```
With no Gmail keys the app runs in **dry-run**: emails are logged and shown in the dashboard instead of sent. With no Gemini key a built-in fallback reader is used.

## Deploy (Vercel + Supabase + Gmail + Gemini)

1. **Supabase**: create a project, run `supabase/schema.sql` in the SQL editor.
2. **Gmail**: create a dedicated Gmail account, turn on 2-step verification, create an *App password*. IMAP is enabled by default.
3. **Gemini**: free key from https://aistudio.google.com
4. **Vercel**: import the GitHub repo and add the env vars from `.env.example`:
   `GEMINI_API_KEY, GMAIL_USER, GMAIL_APP_PASSWORD, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY`.
5. **Inbox polling**: Vercel Hobby cron runs at most daily, so `.github/workflows/tick.yml` calls `POST /api/tick` every 5 minutes (edit the URL in that file to your own domain). The open dashboard also polls once a minute. For 1-minute polling you can add a free pinger such as cron-job.org.

## Layout
- `src/lib/rules.ts` deterministic decisions · `classify.ts` Gemini reader + safe fallback
- `src/lib/parse.ts` Excel parsing and validation · `engine.ts` orchestration · `mail.ts` Gmail SMTP/IMAP
- `src/lib/store.ts` Supabase (prod) / JSON file (dev) · `templates.ts` all email text
