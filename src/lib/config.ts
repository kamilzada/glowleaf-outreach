const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : d;
};

export const cfg = {
  get reminderMin() {
    return num(process.env.REMINDER_AFTER_MIN, 45);
  },
  get graceMin() {
    return num(process.env.NO_RESPONSE_GRACE_MIN, 45);
  },
  get geminiKey() {
    return process.env.GEMINI_API_KEY || "";
  },
  get geminiModel() {
    return process.env.GEMINI_MODEL || "gemini-2.5-flash";
  },
  get gmailUser() {
    return process.env.GMAIL_USER || "";
  },
  get gmailPass() {
    return (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  },
  get fromName() {
    return process.env.MAIL_FROM_NAME || "Glowleaf Creator Partnerships";
  },
  get mailEnabled() {
    return !!(this.gmailUser && this.gmailPass);
  },
};
