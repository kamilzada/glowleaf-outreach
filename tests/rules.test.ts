import test from "node:test";
import assert from "node:assert/strict";
import { decide } from "../src/lib/rules";
import { extractFee, fallbackClassify, detectExtraTerms } from "../src/lib/classify";
import { stripQuoted } from "../src/lib/quote";
import type { Classification } from "../src/lib/types";

const inv = (o: object = {}) => ({ standardFee: 10000, maxFee: 14000, offeredFee: 10000, countered: false, clarified: false, optOut: false, ...o });
const c = (intent: Classification["intent"], askedFee: number | null = null, extraTerms: string[] = []): Classification => ({ intent, askedFee, extraTerms, source: "fallback" });

test("accept standard fee", () => {
  const d = decide(inv(), c("ACCEPT"));
  assert.equal(d.state, "CONFIRMED");
  assert.equal(d.agreedFee, 10000);
});
test("ask within max is agreed at the asked fee", () => {
  const d = decide(inv(), c("COUNTER", 12000));
  assert.equal(d.state, "CONFIRMED");
  assert.equal(d.agreedFee, 12000);
});
test("ask exactly max is agreed", () => assert.equal(decide(inv(), c("COUNTER", 14000)).agreedFee, 14000));
test("ask above max: counter once at max, never above", () => {
  const d = decide(inv(), c("COUNTER", 20000));
  assert.equal(d.state, "AWAITING");
  assert.equal(d.offeredFee, 14000);
  assert.deepEqual(d.emails, ["counter"]);
});
test("after counter, a plain yes confirms at max", () => {
  const d = decide(inv({ countered: true, offeredFee: 14000 }), c("ACCEPT"));
  assert.equal(d.agreedFee, 14000);
});
test("after counter, still wants more: polite no", () => {
  const d = decide(inv({ countered: true, offeredFee: 14000 }), c("COUNTER", 18000));
  assert.equal(d.state, "DECLINED");
  assert.deepEqual(d.emails, ["polite_no"]);
});
test("exclusivity or ad reuse escalates, neither agreed nor refused", () => {
  const d = decide(inv(), c("ACCEPT", null, ["exclusivity"]));
  assert.equal(d.state, "ESCALATED");
  assert.equal(d.managerEscalation, true);
  assert.equal(d.agreedFee, null);
});
test("unclear: clarify once, then treat as no", () => {
  const d1 = decide(inv(), c("UNCLEAR"));
  assert.equal(d1.state, "AWAITING");
  assert.deepEqual(d1.emails, ["clarify"]);
  const d2 = decide(inv({ clarified: true }), c("UNCLEAR"));
  assert.equal(d2.state, "DECLINED");
});
test("opt-out is final and sends nothing", () => {
  const d = decide(inv(), c("OPT_OUT"));
  assert.equal(d.state, "DECLINED");
  assert.equal(d.optOut, true);
  assert.deepEqual(d.emails, []);
});
test("fee extraction", () => {
  assert.equal(extractFee("Could you do 12k?"), 12000);
  assert.equal(extractFee("my rate is ₹15,000"), 15000);
  assert.equal(extractFee("1.5 lakh"), 150000);
  assert.equal(extractFee("I have 50000 followers but ok, Rs 13000"), 13000);
  assert.equal(extractFee("sounds great"), null);
});
test("fallback classifier", () => {
  assert.equal(fallbackClassify("Yes, happy to do it!", 10000).intent, "ACCEPT");
  assert.equal(fallbackClassify("Please don't email me again", 10000).intent, "OPT_OUT");
  assert.equal(fallbackClassify("Not interested, thanks", 10000).intent, "DECLINE");
  assert.equal(fallbackClassify("I'd need 18000", 10000).intent, "COUNTER");
  assert.equal(fallbackClassify("hmm let me think", 10000).intent, "UNCLEAR");
  assert.equal(fallbackClassify("maybe, not sure", 10000).intent, "UNCLEAR");
  assert.equal(fallbackClassify("hmm", 10000).intent, "UNCLEAR");
});
test("extra term detection", () => {
  assert.deepEqual(detectExtraTerms("I want exclusivity for 6 months"), ["exclusivity"]);
  assert.deepEqual(detectExtraTerms("Can we reuse the reel in your ads?"), ["ad_reuse"]);
  assert.deepEqual(detectExtraTerms("Yes, 12000 works"), []);
});

test("quoted history is stripped, including wrapped Gmail attribution", () => {
  const raw = "Hi,\n\nCould you do 12k instead?\n\nBest,\nKamil\n\nOn Tue, Dec 1, 2026 at 7:20 PM Glowleaf Creator Partnerships <\nsomeone@example.com> wrote:\n\n> Hi Kamil,\n> Fee: INR 10,000\n";
  const out = stripQuoted(raw);
  assert.ok(out.includes("12k"));
  assert.ok(!out.includes("10,000"));
  assert.ok(!out.includes("wrote"));
  assert.equal(stripQuoted("Yes!\n\n> quoted"), "Yes!");
  assert.equal(stripQuoted("Sure\n\n-----Original Message-----\nFee 10000"), "Sure");
});
