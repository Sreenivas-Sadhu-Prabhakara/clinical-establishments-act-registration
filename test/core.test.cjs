"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../assets/core.js");
const R = require("../assets/rules.js");

const TODAY = "2026-12-29";

/* A profile confirmed the way a user would: filled from sources, then each part checked. */
function confirmedCentral(code) {
  let p = C.fillFromSources(code || "UP", C.newProfile()).profile;
  p.law = Object.assign(p.law, { authority: "District Registering Authority, Lucknow", checked: "2026-12-20", confirmed: true });
  p.renewal = Object.assign(p.renewal, { checked: "2026-12-20", confirmed: true });
  p.list = { source: "Application form, District Registering Authority", checked: "2026-12-20", confirmed: true };
  p.fees.push({ id: "f1", label: "Provisional registration", amount: "1,000", types: [], source: "state notification", checked: "2026-12-20", confirmed: true });
  return p;
}

/* 1. Wrong law for the state ---------------------------------------------------------------- */

test("no state chosen: no verdict, not a default to the 2010 Act", () => {
  const v = C.readiness({ stateCode: "", typeId: "clinic", profile: null, today: TODAY });
  assert.equal(v.status, "none");
});

test("states the sources disagree on, or do not cover, are blocked until the user enters a law", () => {
  for (const code of ["TG", "JK", "LA", "DL", "KL", "PB"]) {
    const filled = C.fillFromSources(code, C.newProfile()).profile;
    assert.equal(filled.law.text, "", code + " must not get a law filled in");
    const v = C.readiness({ stateCode: code, typeId: "clinic", profile: filled, today: TODAY });
    assert.equal(v.status, "blocked", code);
    assert.match(v.gaps[0], /will not guess/);
  }
});

test("own-law states get their own law from the source, never the 2010 Act", () => {
  const p = C.fillFromSources("KA", C.newProfile()).profile;
  assert.equal(p.law.text, "Karnataka Private Medical Establishments Act, 2007");
  assert.equal(p.renewal.provisional.dueDaysBefore, "", "2010-Act windows are not copied to an own-law state");
  assert.ok(!p.items.some((i) => i.seed === "f-est"), "national-form items are not offered for an own-law state");
});

test("the 2010 Act typed in for an own-law state, or another law for a 2010-Act state, keeps the verdict a draft", () => {
  const p = confirmedCentral("UP");
  const ka = JSON.parse(JSON.stringify(p));
  const v = C.readiness({ stateCode: "KA", typeId: "clinic", profile: ka, today: TODAY });
  assert.equal(v.status, "draft");
  assert.ok(v.gaps.some((g) => /uses its own law/.test(g)));
  const up = JSON.parse(JSON.stringify(p)); up.law.text = "Some other Act";
  assert.ok(C.readiness({ stateCode: "UP", typeId: "clinic", profile: up, today: TODAY }).gaps.some((g) => /different law/.test(g)));
});

test("the state table matches the sources: 11 states and 5 UTs under the 2010 Act, Delhi not", () => {
  const central = R.STATES.filter((s) => s.regime === "central");
  assert.equal(central.filter((s) => s.kind === "state").length, 11);
  assert.equal(central.filter((s) => s.kind === "ut").length, 5);
  assert.equal(R.STATES.length, 36);
  assert.equal(C.stateBy("DL").regime, "notcentral");
  assert.equal(C.stateBy("MH").regime, "own");
  assert.match(C.stateBy("MH").note, /not.*in force|passed or in force/);
});

/* 2. A falsely "ready" checklist ---------------------------------------------------------- */

test("filling from sources confirms nothing", () => {
  const p = C.fillFromSources("UP", C.newProfile()).profile;
  assert.equal(p.law.confirmed, false);
  assert.equal(p.law.authority, "", "the authority printed on the board must be the user's own district's");
  assert.equal(p.renewal.confirmed, false);
  assert.equal(p.list.confirmed, false);
  assert.equal(C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY }).status, "blocked");
});

test("a confirmation needs the value, a source and a past check date", () => {
  const law = { text: "X Act", authority: "Y", source: "", checked: "", confirmed: false };
  assert.deepEqual(C.confirmErrors(law, TODAY, C.LAW_FIELDS), ["no source recorded", "no date checked"]);
  assert.ok(C.confirmErrors(Object.assign({}, law, { source: "s", checked: "2027-01-05" }), TODAY, C.LAW_FIELDS).includes("the date checked is in the future"));
  assert.deepEqual(C.confirmErrors(Object.assign({}, law, { source: "s", checked: "2026-12-01" }), TODAY, C.LAW_FIELDS), []);
  assert.ok(C.confirmErrors(Object.assign({}, law, { text: " ", source: "s", checked: "2026-12-01" }), TODAY, C.LAW_FIELDS).includes("the law is empty"));
});

test("editing a confirmed value withdraws the confirmation; re-typing the same value does not", () => {
  const fee = { label: "Fee", amount: "1,000", source: "s", checked: "2026-12-01", confirmed: true };
  assert.equal(C.edit(fee, "amount", "1,000").confirmed, true);
  assert.equal(C.edit(fee, "amount", "2,000").confirmed, false);
  assert.equal(C.edit(fee, "source", "other").confirmed, false);
});

test("everything confirmed and answered reads 'checked' with counts, never 'compliant' or 'registered'", () => {
  const p = confirmedCentral();
  p.items.forEach((i, n) => { i.answer = n === 0 ? "na" : "ready"; });
  const v = C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY });
  assert.equal(v.status, "checked", v.gaps.join(" | "));
  assert.match(v.headline, /^\d+ of \d+ items ready$/);
  assert.doesNotMatch(JSON.stringify(v), /compliant|registered under|eligible/i);
});

test("an empty checklist is a gap, not 'nothing required'", () => {
  const p = confirmedCentral(); p.items = [];
  const v = C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY });
  assert.equal(v.status, "draft");
  assert.ok(v.gaps.some((g) => /empty\. An empty list does not mean nothing is required/.test(g)));
});

test("items follow the type: beds and Form III only for a hospital", () => {
  const p = confirmedCentral();
  const clinic = C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY }).items.map((i) => i.seed);
  const hosp = C.readiness({ stateCode: "UP", typeId: "hospital", profile: p, today: TODAY }).items.map((i) => i.seed);
  assert.ok(!clinic.includes("f-beds") && !clinic.includes("o-form3"));
  assert.ok(hosp.includes("f-beds") && hosp.includes("o-form3"));
  const ka = C.fillFromSources("KA", C.newProfile()).profile;
  assert.deepEqual(ka.items.map((i) => i.seed), ["o-form3"], "Form III is central law and applies in every state");
});

test("adding seed items after the list was confirmed withdraws the list confirmation", () => {
  const p = confirmedCentral(); p.items = p.items.filter((i) => i.seed !== "d-rates");
  const again = C.fillFromSources("UP", p);
  assert.deepEqual(again.added, ["d-rates"]);
  assert.equal(again.profile.list.confirmed, false);
});

/* 3. Money ------------------------------------------------------------------------------------ */

test("rupee amounts parse exactly into paise, both groupings", () => {
  assert.equal(C.parseRupees("1,00,000").paise, 10000000);
  assert.equal(C.parseRupees("100,000").paise, 10000000);
  assert.equal(C.parseRupees("₹ 12,50,000.07").paise, 125000007);
  assert.equal(C.parseRupees("Rs. 500").paise, 50000);
  assert.equal(C.parseRupees("0.1").paise, 10);
  assert.equal(C.parseRupees("0").paise, 0);
  assert.equal(C.parseRupees("").empty, true);
});

test("a decimal comma, a misplaced group or a stray sign is refused, saying what was typed", () => {
  for (const bad of ["1,5", "1,00,00", "80,50", "10,0000", "-50", "1.234", "12.", "abc", "1 000,50"]) {
    const r = C.parseRupees(bad);
    assert.equal(r.paise, null, bad);
    assert.ok(r.error && r.error.includes(bad.trim()), bad + " -> " + r.error);
  }
});

test("every amount the tool writes reads back through the same parser", () => {
  for (const p of [0, 5, 50, 100, 99999, 10000000, 125000007, 999999999999]) {
    assert.equal(C.parseRupees(C.formatPlain(p)).paise, p, C.formatPlain(p));
    assert.equal(C.parseRupees(C.formatINR(p)).paise, p);
  }
  assert.equal(C.formatINR(125000007), "₹12,50,000.07");
});

test("a fee that is missing, unparseable or unconfirmed keeps the verdict a draft", () => {
  const p = confirmedCentral();
  p.fees[0].amount = "";
  assert.ok(C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY }).gaps.some((g) => /has no amount/.test(g)));
  p.fees[0].amount = "1,5";
  assert.ok(C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY }).gaps.some((g) => /thousands pattern/.test(g)));
  p.fees = [];
  assert.ok(C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY }).gaps.some((g) => /A blank fee is not zero/.test(g)));
});

/* 4. Renewal dates ---------------------------------------------------------------------------- */

const cert = (o) => Object.assign({ id: "c1", name: "Asha Clinic", address: "", state: "UP", type: "clinic", kind: "provisional", certNo: "UP/1", issuedOn: "", validUntil: "2027-03-31" }, o);

test("provisional (s.22): due thirty days before expiry; boundary days", () => {
  const p = confirmedCentral();
  assert.equal(C.renewalStatus(cert(), p, "2027-01-29").status, "upcoming", "31 days before the last day to apply");
  assert.equal(C.renewalStatus(cert(), p, "2027-01-30").status, "soon", "30 days before: no longer shown as calm");
  assert.equal(C.renewalStatus(cert(), p, "2027-02-28").status, "soon");
  const onDue = C.renewalStatus(cert(), p, "2027-03-01");
  assert.equal(onDue.due, "2027-03-01");
  assert.equal(onDue.status, "soon");
  assert.match(onDue.text, /in 0 days/);
  assert.equal(C.renewalStatus(cert(), p, "2027-03-02").status, "late");
  assert.equal(C.renewalStatus(cert(), p, "2027-03-31").status, "late", "the last valid day is late, not expired");
  const exp = C.renewalStatus(cert(), p, "2027-04-01");
  assert.equal(exp.status, "expired");
  assert.match(exp.text, /1 day ago/);
});

test("permanent (s.30(4)): window opens six months before expiry, month-end clamped", () => {
  const p = confirmedCentral();
  const c = cert({ kind: "permanent", validUntil: "2028-08-31" });
  const r = C.renewalStatus(c, p, "2028-02-28");
  assert.equal(r.opens, "2028-02-29", "leap year: 31 Aug minus six months is 29 Feb");
  assert.equal(r.status, "upcoming");
  assert.equal(C.renewalStatus(c, p, "2028-02-29").status, "open");
  assert.equal(C.renewalStatus(c, p, "2028-08-31").status, "open");
  assert.equal(C.renewalStatus(c, p, "2028-09-01").status, "expired");
  assert.equal(C.addMonths("2027-08-31", -6), "2027-02-28");
  assert.equal(C.addMonths("2027-01-15", -6), "2026-07-15");
});

test("a missing date, an impossible date, or an issue date after expiry is an error, not 'fine'", () => {
  const p = confirmedCentral();
  assert.equal(C.renewalStatus(cert({ validUntil: "" }), p, TODAY).status, "error");
  assert.equal(C.renewalStatus(cert({ validUntil: "2027-02-30" }), p, TODAY).status, "error");
  assert.equal(C.renewalStatus(cert({ issuedOn: "2027-04-01" }), p, TODAY).status, "error");
});

test("no rule, or an unconfirmed rule, is shown as such", () => {
  const none = C.renewalStatus(cert({ state: "KA" }), C.fillFromSources("KA", C.newProfile()).profile, TODAY);
  assert.equal(none.status, "nowindow");
  assert.match(none.text, /check current rules/);
  const p = confirmedCentral(); p.renewal.confirmed = false;
  assert.equal(C.renewalStatus(cert(), p, TODAY).draft, true);
  assert.equal(C.renewalStatus(cert({ kind: "other" }), confirmedCentral(), TODAY).status, "nowindow");
});

test("dates copied wrongly are questioned against the Act's validity", () => {
  const p = confirmedCentral();
  const perm = C.renewalStatus(cert({ kind: "permanent", issuedOn: "2024-03-15", validUntil: "2030-03-14" }), p, TODAY);
  assert.ok(perm.warnings.some((w) => /five years/.test(w)));
  assert.equal(C.renewalStatus(cert({ kind: "permanent", issuedOn: "2024-03-15", validUntil: "2029-03-14" }), p, TODAY).warnings.length, 0);
  assert.equal(C.renewalStatus(cert({ issuedOn: "2025-01-10", validUntil: "2026-01-31" }), p, "2025-06-01").warnings.length, 0);
  assert.equal(C.renewalStatus(cert({ issuedOn: "2025-01-10", validUntil: "2026-06-30" }), p, "2025-06-01").warnings.length, 1);
});

test("the list puts problems first", () => {
  const p = confirmedCentral();
  const list = C.sortedRenewals([cert({ id: "a", validUntil: "2028-01-01" }), cert({ id: "b", validUntil: "2026-01-01" }), cert({ id: "c", validUntil: "" })], { UP: p }, TODAY);
  assert.deepEqual(list.map((r) => r.cert.id), ["c", "b", "a"]);
});

test("the calendar file is valid: CRLF, folded lines, escaped text, no expired certificates", () => {
  const p = confirmedCentral();
  const ics = C.buildIcs([cert({ name: "Asha Clinic, Unit 2; Lucknow — ಕ್ಲಿನಿಕ್ ".repeat(3) }), cert({ id: "old", validUntil: "2026-01-01" })], { UP: p }, TODAY, "2026-12-29T10:00:00.000Z");
  assert.equal(ics.events, 2, "due date and expiry for the live certificate only");
  assert.ok(ics.text.startsWith("BEGIN:VCALENDAR\r\n") && ics.text.endsWith("END:VCALENDAR\r\n"));
  for (const line of ics.text.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
  assert.match(ics.text, /DTSTART;VALUE=DATE:20270301/);
  assert.match(ics.text.replace(/\r\n /g, ""), /Asha Clinic\\, Unit 2\\; Lucknow/);
  assert.doesNotMatch(ics.text, /old-due/);
});

/* 5. Display boards -------------------------------------------------------------------------- */

test("registration board stamps what is missing, an expired certificate and an unconfirmed law", () => {
  const p = confirmedCentral();
  const ok = C.registrationBoard(cert({ address: "12 MG Road" }), p, TODAY);
  assert.deepEqual(ok.stamps, []);
  const bad = C.registrationBoard(cert({ certNo: "", validUntil: "2026-01-01" }), C.fillFromSources("UP", C.newProfile()).profile, TODAY);
  assert.ok(bad.stamps.some((s) => /INCOMPLETE: Address, Registration number/.test(s)));
  assert.ok(bad.stamps.some((s) => /EXPIRED ON 1 JAN 2026/.test(s)));
  assert.ok(bad.stamps.some((s) => /DRAFT/.test(s)));
});

test("rate list: blank is not free, look-alikes are caught, local language is required", () => {
  const b = { name: "Asha Clinic", rates: [
    { service: "Consultation", local: "परामर्श", unit: "per visit", rate: "300" },
    { service: "X-ray chest", local: "", unit: "per test", rate: "" },
    { service: "Dressing", local: "पट्टी", unit: "", rate: "0" },
    { service: "consultation ", local: "", unit: "Per Visit", rate: "350" },
    { service: "", local: "", unit: "", rate: "" }
  ] };
  const r = C.rateBoard(b);
  assert.equal(r.printable, false);
  assert.ok(r.errors.some((e) => /no rate\. A blank is not printed as free/.test(e.msg)));
  assert.ok(r.errors.some((e) => /looks like row 1/.test(e.msg)));
  assert.equal(r.lines.find((l) => l.service === "Dressing").display, "No charge");
  assert.ok(r.stamps.some((s) => /LOCAL LANGUAGE MISSING on 1 row/.test(s)));
  b.rates.splice(1, 1); b.rates[2].unit = "per review";
  const fixed = C.rateBoard(b);
  assert.equal(fixed.printable, true, JSON.stringify(fixed.errors));
  assert.equal(fixed.lines[0].display, "₹300");
});

test("an empty rate list cannot be printed", () => {
  const r = C.rateBoard({ name: "X", rates: [] });
  assert.equal(r.printable, false);
  assert.ok(r.stamps.some((s) => /EMPTY/.test(s)));
});

test("grievance board names what is missing and flags English only", () => {
  const g = C.grievanceBoard({ name: "Asha Clinic", grievance: { officer: "Dr A Rao" }, rights: ["ii", "xix"] });
  assert.ok(g.stamps.some((s) => /grievance officer's phone, registering authority, registering authority's contact/.test(s)));
  assert.ok(g.stamps.some((s) => /ENGLISH ONLY/.test(s)));
  assert.deepEqual(g.rights.map((r) => r[0]), ["ii", "xix"]);
});

test("the board layout says it is this tool's own, in the one place that defines it", () => {
  assert.match(R.BOARD_LAYOUT_NOTE, /this tool's own working layout, not a prescribed format/);
});

/* 6. Saved and imported data ------------------------------------------------------------------ */

test("an empty, cut-off or foreign file is refused and nothing changes", () => {
  assert.match(C.validateImport("").error, /empty/);
  const good = JSON.stringify(C.emptyState());
  assert.match(C.validateImport(good.slice(0, good.length - 3)).error, /cut off or damaged/);
  assert.match(C.validateImport('{"v":"other"}').error, /not a file saved by this tool/);
  assert.match(C.validateImport(JSON.stringify(Object.assign(C.emptyState(), { certs: null }))).error, /missing parts/);
  assert.match(C.validateImport(JSON.stringify(Object.assign(C.emptyState(), { profiles: { XX: {} } }))).error, /XX/);
});

test("a saved kit round-trips", () => {
  const s = C.emptyState();
  s.profiles.UP = confirmedCentral();
  s.certs.push(cert());
  s.board.rates.push({ service: "Consultation", local: "परामर्श", unit: "per visit", rate: "1,00,000.50" });
  const back = C.validateImport(JSON.stringify(s));
  assert.equal(back.ok, true);
  assert.deepEqual(back.data, s);
});

/* Guards on the shipped data ------------------------------------------------------------------ */

test("every seeded item and figure names a source this tool read", () => {
  for (const s of R.SEED_ITEMS) assert.ok(R.SOURCES[s.src], s.id);
  for (const st of R.STATES) if (st.regime !== "unknown" && st.regime !== "unsettled") assert.ok(R.SOURCES[st.source], st.code);
  assert.equal(R.CEA_RENEWAL.provisional.dueDaysBefore, 30);
  assert.equal(R.CEA_RENEWAL.permanent.opensMonthsBefore, 6);
  const form3 = R.SEED_ITEMS.find((s) => s.id === "o-form3").text;
  assert.match(form3, /Form III/);
  assert.match(form3, /OCI/);
  assert.equal(JSON.stringify(R).split("Form C").length - 1, 1, "Form C is named only as what Form III replaced");
});

test("today is the device's local date at the moment of asking", () => {
  assert.equal(C.todayISO(new Date(2026, 11, 31, 23, 59)), "2026-12-31");
  assert.equal(C.todayISO(new Date(2027, 0, 1, 0, 1)), "2027-01-01");
});

/* Found in review ----------------------------------------------------------------------------- */

test("confirmed sources with items not ready or not answered stay a draft, never the green verdict", () => {
  const p = confirmedCentral();
  const items = p.items.filter((i) => C.applies(i, "clinic"));
  items.forEach((i, n) => { i.answer = n < 3 ? "ready" : n < 5 ? "not-ready" : ""; });
  const v = C.readiness({ stateCode: "UP", typeId: "clinic", profile: p, today: TODAY });
  assert.equal(v.status, "draft", "3 ready, 2 not ready, the rest unanswered read as checked");
  assert.ok(v.gaps.includes("2 checklist items are marked Not ready."), v.gaps.join(" | "));
  assert.ok(v.gaps.includes((items.length - 5) + " checklist items are not answered yet."), v.gaps.join(" | "));
});

test("a space inside an amount is refused, not stripped", () => {
  for (const bad of ["1 5", "500 600", "1 500"]) {
    const r = C.parseRupees(bad);
    assert.equal(r.paise, null, bad + " read as " + r.paise + " paise");
    assert.ok(r.error.includes(bad), r.error);
  }
  assert.equal(C.parseRupees("  ₹ 1,500  ").paise, 150000);
});
