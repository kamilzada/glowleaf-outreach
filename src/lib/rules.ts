import type { Classification, Decision, Invitation } from "./types";

/**
 * Deterministic decision engine. The AI never decides a fee or a status:
 * it only reads the reply (see classify.ts). Everything below is plain code.
 */
export function decide(
  inv: Pick<
    Invitation,
    "standardFee" | "maxFee" | "offeredFee" | "countered" | "clarified" | "optOut"
  >,
  cls: Classification,
): Decision {
  const base: Decision = {
    state: "AWAITING",
    offeredFee: inv.offeredFee,
    countered: inv.countered,
    clarified: inv.clarified,
    optOut: inv.optOut,
    agreedFee: null,
    escalationReason: null,
    emails: [],
    managerEscalation: false,
    note: "",
  };

  // 1. Asked not to be emailed again: final, and no further email of any kind.
  if (cls.intent === "OPT_OUT") {
    return { ...base, state: "DECLINED", optOut: true, note: "Creator asked not to be emailed again" };
  }

  // 2. Clear no.
  if (cls.intent === "DECLINE") {
    return { ...base, state: "DECLINED", note: "Creator declined" };
  }

  // 3. Anything the brief does not cover (exclusivity, ad reuse...) is the manager's call.
  if (cls.extraTerms.length > 0) {
    const reason = cls.extraTerms.join(", ");
    return {
      ...base,
      state: "ESCALATED",
      escalationReason: reason,
      emails: ["ack_escalation"],
      managerEscalation: true,
      note: `Escalated: creator raised ${reason}`,
    };
  }

  // 4. Work out which fee (if any) the creator is clearly pointing at.
  let fee: number | null = null;
  if (cls.intent === "ACCEPT") fee = cls.askedFee ?? inv.offeredFee;
  else if (cls.intent === "COUNTER") fee = cls.askedFee;

  if (fee === null || !Number.isFinite(fee) || fee <= 0) {
    // Unclear: ask once, then treat as a no.
    if (!inv.clarified) {
      return { ...base, clarified: true, emails: ["clarify"], note: "Unclear reply, asked to clarify" };
    }
    return { ...base, state: "DECLINED", note: "Still unclear after clarification, treated as no" };
  }

  // 5. Fee handling. Never above the approved maximum.
  if (fee <= inv.standardFee) {
    return confirm(base, inv.standardFee);
  }
  if (fee <= inv.maxFee) {
    return confirm(base, fee);
  }
  // Asks for more than the maximum.
  if (!inv.countered) {
    return {
      ...base,
      countered: true,
      offeredFee: inv.maxFee,
      emails: ["counter"],
      note: `Asked ${fee} (> max). Countered once at the maximum ${inv.maxFee}`,
    };
  }
  return {
    ...base,
    state: "DECLINED",
    emails: ["polite_no"],
    note: `Still asked ${fee} after the maximum was offered. Polite no`,
  };
}

function confirm(base: Decision, fee: number): Decision {
  return {
    ...base,
    state: "CONFIRMED",
    agreedFee: fee,
    offeredFee: fee,
    emails: ["confirm"],
    note: `Confirmed at ${fee}`,
  };
}
