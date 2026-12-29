/* clinical-establishments-act-registration — the engine. Pure functions: no DOM, no storage,
 * no network. Loaded as window.Core in the browser and as a CommonJS module for node --test.
 */
(function (root) {
  "use strict";
  var R = typeof module === "object" && module.exports ? require("./rules.js") : root.Rules;

  var STATE_BY = {};
  R.STATES.forEach(function (s) { STATE_BY[s.code] = s; });
  var TYPE_BY = {};
  R.TYPES.forEach(function (t) { TYPE_BY[t.id] = t; });
  function stateBy(code) { return STATE_BY[code] || null; }
  function typeBy(id) { return TYPE_BY[id] || null; }
  function str(v) { return v == null ? "" : String(v); }
  function blank(v) { return str(v).trim() === ""; }

  /* "Room 1", "room1" and "ROOM-1" are one thing: compare letters and digits only, any script. */
  function norm(s) { return str(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); }

  /* ---- money: text -> integer paise, by string surgery ------------------------------------
     A comma is accepted only as a well-formed thousands separator, in Indian (1,00,000) or
     international (100,000) grouping. Anything else is refused with what was typed. */
  var INDIAN = /^\d{1,2}(,\d{2})*,\d{3}$/;
  var INTL = /^\d{1,3}(,\d{3})+$/;
  function parseRupees(text) {
    var raw = str(text).trim();
    var s = raw.replace(/^(₹|rs\.?|inr)\s*/i, ""); // a space inside is refused, not stripped: "500 600" is not ₹5,00,600
    if (s === "") return { paise: null, empty: true, error: null };
    var m = /^(\d[\d,]*)(?:\.(\d*))?$/.exec(s);
    if (!m) return { paise: null, empty: false, error: "“" + raw + "” is not an amount in rupees. Use digits, an optional decimal point and at most two decimals." };
    var whole = m[1], frac = m[2] == null ? "" : m[2];
    if (whole.indexOf(",") >= 0 && !INDIAN.test(whole) && !INTL.test(whole)) {
      return { paise: null, empty: false, error: "“" + raw + "”: the commas are not in a thousands pattern (1,00,000 or 100,000). A decimal is written with a point." };
    }
    if (m[2] != null && frac === "") return { paise: null, empty: false, error: "“" + raw + "” ends in a decimal point." };
    if (frac.length > 2) return { paise: null, empty: false, error: "“" + raw + "” has more than two decimals: paise go to two places." };
    var digits = (whole.replace(/,/g, "") + (frac + "00").slice(0, 2)).replace(/^0+(?=\d)/, "");
    if (digits.length > 15) return { paise: null, empty: false, error: "“" + raw + "” is too large for this tool to hold exactly." };
    return { paise: Number(digits), empty: false, error: null };
  }
  function groupIndian(intStr) {
    if (intStr.length <= 3) return intStr;
    var last3 = intStr.slice(-3), rest = intStr.slice(0, -3);
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3;
  }
  /* Plain form, the same text the parser reads back: 150000050 -> "15,00,000.50". */
  function formatPlain(paise) {
    if (paise == null) return "";
    var r = Math.floor(paise / 100), p = paise % 100;
    return groupIndian(String(r)) + (p ? "." + (p < 10 ? "0" : "") + p : "");
  }
  function formatINR(paise) { return paise == null ? "" : "₹" + formatPlain(paise); }

  /* ---- dates: ISO yyyy-mm-dd only, counted as whole UTC days so no time zone moves a day ---- */
  function isISODate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function dayNum(iso) { var p = iso.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function fromDayNum(n) { return new Date(n * 86400000).toISOString().slice(0, 10); }
  /* Calendar months; a day the target month lacks becomes its last day (31 Aug - 6 months = 28/29 Feb). */
  function addMonths(iso, months) {
    var p = iso.split("-"), y = +p[0], mo = +p[1] - 1 + months, d = +p[2];
    var ty = y + Math.floor(mo / 12), tm = ((mo % 12) + 12) % 12;
    var last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
    return fromDayNum(Date.UTC(ty, tm, Math.min(d, last)) / 86400000);
  }
  /* "Today" on this device, taken when asked: never cached across a night. */
  function todayISO(now) {
    var d = now || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function fmtDate(iso) {
    if (!isISODate(iso)) return "";
    var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], p = iso.split("-");
    return +p[2] + " " + M[+p[1] - 1] + " " + p[0];
  }

  /* ---- confirmation: a figure counts only with its source and the date it was checked ---- */
  function confirmErrors(fig, today, valueFields) {
    var e = [];
    (valueFields || []).forEach(function (f) { if (blank(fig[f.key])) e.push(f.label + " is empty"); });
    if (blank(fig.source)) e.push("no source recorded");
    if (!isISODate(fig.checked)) e.push("no date checked");
    else if (today && fig.checked > today) e.push("the date checked is in the future");
    return e;
  }
  /* Any change to a value or its source withdraws the confirmation. */
  function edit(fig, key, value) {
    var out = Object.assign({}, fig);
    if (key === "confirmed") { out.confirmed = !!value; return out; }
    if (str(out[key]) !== str(value)) { out[key] = value; out.confirmed = false; }
    return out;
  }
  var LAW_FIELDS = [{ key: "text", label: "the law" }, { key: "authority", label: "the registering authority" }];
  var FEE_FIELDS = [{ key: "label", label: "the fee's name" }, { key: "amount", label: "the amount" }];

  function newProfile() {
    return {
      law: { text: "", authority: "", source: "", checked: "", confirmed: false },
      renewal: { provisional: { opensMonthsBefore: "", dueDaysBefore: "" }, permanent: { opensMonthsBefore: "", dueDaysBefore: "" },
        source: "", checked: "", confirmed: false },
      fees: [],
      items: [],
      list: { source: "", checked: "", confirmed: false }
    };
  }

  function srcLine(id) { var s = R.SOURCES[id]; return s ? s.title + ", " + s.url + " (read " + s.read + ")" : ""; }

  /* Fill what this tool's sources say for a state, into empty fields only. Confirms nothing. */
  function fillFromSources(code, profile) {
    var st = stateBy(code); if (!st) throw new Error("unknown state " + code);
    var p = JSON.parse(JSON.stringify(profile || newProfile())), added = [];
    if (st.regime === "central") {
      if (blank(p.law.text)) p.law = edit(p.law, "text", R.CEA_LAW.law);
      if (blank(p.law.source)) p.law = edit(p.law, "source", R.CEA_LAW.source);
      var r = p.renewal;
      ["provisional", "permanent"].forEach(function (k) {
        if (blank(r[k].opensMonthsBefore) && blank(r[k].dueDaysBefore)) {
          r[k] = { opensMonthsBefore: str(R.CEA_RENEWAL[k].opensMonthsBefore), dueDaysBefore: str(R.CEA_RENEWAL[k].dueDaysBefore) };
          r.confirmed = false;
        }
      });
      if (blank(r.source)) { r.source = R.CEA_RENEWAL.source; r.confirmed = false; }
    } else if (st.regime === "own" && blank(p.law.text)) {
      p.law = edit(p.law, "text", st.law);
      if (blank(p.law.source)) p.law = edit(p.law, "source", srcLine("prs"));
    }
    R.SEED_ITEMS.forEach(function (s) {
      if (s.regime !== "all" && s.regime !== st.regime) return;
      if (p.items.some(function (i) { return i.seed === s.id; })) return;
      p.items.push({ id: s.id, seed: s.id, kind: s.kind, types: s.types.slice(), text: s.text, source: srcLine(s.src), answer: "" });
      added.push(s.id);
    });
    if (added.length) p.list.confirmed = false;
    return { profile: p, added: added };
  }

  function applies(item, typeId) { return !item.types || item.types.length === 0 || item.types.indexOf(typeId) >= 0; }

  /* ---- the readiness verdict ---------------------------------------------------------------
     status: none (nothing chosen) | blocked (law not settled) | draft (something unconfirmed)
     | checked (every figure confirmed by the user). Never "compliant" or "registered". */
  function readiness(o) {
    var st = stateBy(o.stateCode), ty = typeBy(o.typeId), today = o.today;
    if (!st) return { status: "none", headline: "Choose your state first", gaps: [], items: [], fees: [] };
    if (!ty) return { status: "none", headline: "Choose the type of establishment", gaps: [], items: [], fees: [], state: st };
    var p = o.profile || newProfile(), gaps = [], cautions = [];
    if (st.note) cautions.push(st.note);
    var items = p.items.filter(function (i) { return applies(i, ty.id); });
    var fees = p.fees.filter(function (f) { return applies(f, ty.id); }).map(function (f) {
      var parsed = parseRupees(f.amount);
      return { fee: f, paise: parsed.paise, error: parsed.error, empty: parsed.empty };
    });
    var count = { ready: 0, notReady: 0, na: 0, open: 0 };
    items.forEach(function (i) {
      if (i.answer === "ready") count.ready++; else if (i.answer === "not-ready") count.notReady++;
      else if (i.answer === "na") count.na++; else count.open++;
    });
    var base = { state: st, type: ty, items: items, fees: fees, count: count, cautions: cautions };

    var lawErr = confirmErrors(p.law, today, LAW_FIELDS);
    if (lawErr.length || !p.law.confirmed) {
      var why = st.regime === "central" ? "Confirm the law and the registering authority for " + st.name + " first."
        : st.name + ": " + R.REGIME_TEXT[st.regime] + " This tool will not guess: type the law that applies, with its source, and confirm it.";
      return Object.assign(base, { status: "blocked", headline: "Law not confirmed: no readiness verdict",
        gaps: [why].concat(lawErr.map(function (e) { return "Law: " + e + "."; })) });
    }
    if (st.regime === "own" && norm(p.law.text) === norm(R.CEA)) gaps.push(st.name + " uses its own law (" + st.law + "), but the law entered is the 2010 Act.");
    if (st.regime === "notcentral" && norm(p.law.text) === norm(R.CEA)) gaps.push("The national portal says the 2010 Act does not apply in " + st.name + ", but it is the law entered.");
    if (st.regime === "central" && norm(p.law.text) !== norm(R.CEA)) gaps.push("The national portal lists " + st.name + " under the 2010 Act, but a different law is entered.");

    if (items.length === 0) gaps.push("The checklist for this type is empty. An empty list does not mean nothing is required: add each item from your authority's current application form.");
    items.forEach(function (i) { if (blank(i.source)) gaps.push("No source for: “" + i.text.slice(0, 70) + "”."); });
    if (!p.list.confirmed || confirmErrors(p.list, today).length) gaps.push("The checklist has not been compared with your authority's current application form and minimum standards (record where and when, then tick).");
    if (fees.length === 0) gaps.push("No fee entered for a " + ty.label.toLowerCase() + ": check current rules. A blank fee is not zero.");
    fees.forEach(function (f) {
      if (f.empty) gaps.push("Fee “" + f.fee.label + "” has no amount.");
      else if (f.error) gaps.push("Fee “" + f.fee.label + "”: " + f.error);
      else if (!f.fee.confirmed || confirmErrors(f.fee, today, FEE_FIELDS).length) gaps.push("Fee “" + f.fee.label + "” is not confirmed against its source.");
    });
    // Confirmed sources are not a ready clinic: the green verdict waits until every item is Ready or Not applicable.
    if (count.notReady) gaps.push(count.notReady + " checklist item" + (count.notReady === 1 ? " is" : "s are") + " marked Not ready.");
    if (count.open) gaps.push(count.open + " checklist item" + (count.open === 1 ? " is" : "s are") + " not answered yet.");

    var n = items.length - count.na;
    var headline = items.length === 0 ? "No checklist items" :
      count.ready + " of " + n + " items ready" + (count.notReady ? ", " + count.notReady + " not ready" : "") + (count.open ? ", " + count.open + " not answered" : "");
    return Object.assign(base, { status: gaps.length ? "draft" : "checked", headline: headline, gaps: gaps });
  }

  /* ---- renewals ------------------------------------------------------------------------------ */
  var SOON_DAYS = 30;
  function intOrNull(v) { var s = str(v).trim(); return /^\d{1,4}$/.test(s) ? Number(s) : null; }
  function renewalRule(profile, kind) {
    if (!profile || (kind !== "provisional" && kind !== "permanent")) return null;
    var k = profile.renewal[kind], due = intOrNull(k.dueDaysBefore);
    if (due == null) return null;
    return { opensMonthsBefore: intOrNull(k.opensMonthsBefore), dueDaysBefore: due, confirmed: !!profile.renewal.confirmed };
  }
  function renewalStatus(cert, profile, today) {
    var out = { cert: cert, warnings: [], draft: false };
    if (!isISODate(cert.validUntil)) return Object.assign(out, { status: "error", rank: 0, text: "No valid-until date: copy it from the certificate." });
    if (isISODate(cert.issuedOn) && cert.issuedOn >= cert.validUntil) return Object.assign(out, { status: "error", rank: 0, text: "The issue date is on or after the valid-until date: check both against the certificate." });
    var t = dayNum(today), exp = dayNum(cert.validUntil);
    out.daysToExpiry = exp - t;
    var st = stateBy(cert.state);
    if (st && st.regime === "central" && profile && norm(profile.law.text) === norm(R.CEA) && isISODate(cert.issuedOn)) {
      if (cert.kind === "permanent" && Math.abs(dayNum(addMonths(cert.issuedOn, 60)) - exp) > 1)
        out.warnings.push("s.30(2) makes a permanent certificate valid five years from issue; " + fmtDate(cert.issuedOn) + " plus five years is " + fmtDate(addMonths(cert.issuedOn, 60)) + ". Check the dates you copied.");
      if (cert.kind === "provisional" && exp > dayNum(addMonths(cert.issuedOn, 13)))
        out.warnings.push("s.17 makes a provisional registration valid to the last day of the twelfth month from issue; this date is later than that. Check the dates you copied.");
    }
    if (t > exp) return Object.assign(out, { status: "expired", rank: 1, text: "Expired on " + fmtDate(cert.validUntil) + ", " + (t - exp) + " day" + (t - exp === 1 ? "" : "s") + " ago." });
    var rule = renewalRule(profile, cert.kind);
    if (!rule) return Object.assign(out, { status: "nowindow", rank: 4, draft: true,
      text: "Expires " + fmtDate(cert.validUntil) + " (in " + (exp - t) + " days). No renewal rule entered for this kind of certificate in " + (st ? st.name : "this state") + ": check current rules." });
    var due = exp - rule.dueDaysBefore, opens = rule.opensMonthsBefore == null ? null : dayNum(addMonths(cert.validUntil, -rule.opensMonthsBefore));
    Object.assign(out, { due: fromDayNum(due), opens: opens == null ? null : fromDayNum(opens), draft: !rule.confirmed });
    if (t > due) return Object.assign(out, { status: "late", rank: 2, text: "Renewal was due by " + fmtDate(out.due) + ". Expires " + fmtDate(cert.validUntil) + " (in " + (exp - t) + " days). A late renewal may cost more: check current rules." });
    if (opens != null && t >= opens) return Object.assign(out, { status: "open", rank: 3, text: "Renewal window is open: apply by " + fmtDate(out.due) + " (in " + (due - t) + " days)." });
    // shortcut: SOON_DAYS is this tool's own urgency setting, not a legal figure; make it a user setting if anyone asks
    if (due - t <= SOON_DAYS) return Object.assign(out, { status: "soon", rank: 3, text: "Due soon: apply by " + fmtDate(out.due) + " (in " + (due - t) + " day" + (due - t === 1 ? "" : "s") + ")." });
    if (opens != null) return Object.assign(out, { status: "upcoming", rank: 5, text: "Window opens " + fmtDate(out.opens) + "; apply by " + fmtDate(out.due) + " (in " + (due - t) + " days)." });
    return Object.assign(out, { status: "upcoming", rank: 5, text: "Apply by " + fmtDate(out.due) + " (in " + (due - t) + " days)." });
  }
  function sortedRenewals(certs, profiles, today) {
    return certs.map(function (c) { return renewalStatus(c, profiles[c.state], today); })
      .sort(function (a, b) { return a.rank - b.rank || str(a.due || a.cert.validUntil).localeCompare(str(b.due || b.cert.validUntil)); });
  }

  /* ---- calendar file (.ics): the reminder lives in the user's own calendar --------------------- */
  function icsText(s) { return str(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function fold(line) { // RFC 5545: at most 75 octets a line, continuation lines start with a space
    var out = [], cur = "", bytes = 0, limit = 75;
    for (var ch of line) {
      var b = new TextEncoder().encode(ch).length;
      if (bytes + b > limit) { out.push(cur); cur = " "; bytes = 1; limit = 75; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function buildIcs(certs, profiles, today, stamp) {
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Open MSME//clinical-establishments-act-registration//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    var dt = str(stamp).replace(/[-:]/g, "").replace(/\.\d+/, "");
    var made = 0;
    function ev(uid, date, summary, desc, alarms) {
      var d = date.replace(/-/g, ""), next = fromDayNum(dayNum(date) + 1).replace(/-/g, "");
      L.push("BEGIN:VEVENT", "UID:" + uid + "@clinical-establishments-act-registration", "DTSTAMP:" + dt,
        "DTSTART;VALUE=DATE:" + d, "DTEND;VALUE=DATE:" + next, "SUMMARY:" + icsText(summary), "DESCRIPTION:" + icsText(desc));
      alarms.forEach(function (a) { L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(summary), "TRIGGER:" + a, "END:VALARM"); });
      L.push("END:VEVENT"); made++;
    }
    sortedRenewals(certs, profiles, today).forEach(function (r) {
      if (r.status === "error" || r.status === "expired") return;
      var c = r.cert, who = (c.name || "Clinic") + (c.certNo ? " (" + c.certNo + ")" : ""), d = r.draft ? "DRAFT: renewal rule not confirmed. " : "";
      if (r.due) ev(c.id + "-due", r.due, d + "Apply to renew registration: " + who, d + "Last day to apply under the rule you entered. Valid until " + fmtDate(c.validUntil) + ".", ["-P14D", "-P1D", "PT9H"]);
      if (r.opens) ev(c.id + "-opens", r.opens, d + "Renewal window opens: " + who, d + "Apply by " + fmtDate(r.due) + ".", ["PT9H"]);
      ev(c.id + "-expiry", c.validUntil, "Registration expires today: " + who, "Valid until " + fmtDate(c.validUntil) + " as entered from the certificate.", ["-P30D", "PT9H"]);
    });
    L.push("END:VCALENDAR");
    return { text: L.map(fold).join("\r\n") + "\r\n", events: made };
  }

  /* ---- display boards ---------------------------------------------------------------------- */
  var KIND_LABEL = { provisional: "Provisional", permanent: "Permanent", other: "As printed on the certificate" };
  function registrationBoard(cert, profile, today) {
    var p = profile || newProfile(), stamps = [], ty = typeBy(cert.type);
    var v = { name: cert.name, address: cert.address, typeLabel: ty ? ty.label : "", law: p.law.text, certNo: cert.certNo,
      kindLabel: KIND_LABEL[cert.kind] || "", issuedOn: fmtDate(cert.issuedOn), validUntil: fmtDate(cert.validUntil), authority: p.law.authority };
    var missing = R.BOARDS.registration.required.filter(function (k) { return blank(v[k]); }).map(function (k) {
      return R.BOARDS.registration.rows.filter(function (r) { return r[0] === k; })[0][1];
    });
    if (missing.length) stamps.push("INCOMPLETE: " + missing.join(", ") + " not entered");
    if (isISODate(cert.validUntil) && cert.validUntil < today) stamps.push("EXPIRED ON " + fmtDate(cert.validUntil).toUpperCase() + ": do not display as current");
    if (!p.law.confirmed) stamps.push("DRAFT: law and registering authority not confirmed");
    return { rows: R.BOARDS.registration.rows.map(function (r) { return { label: r[1], value: str(v[r[0]]) }; }), stamps: stamps, missing: missing };
  }
  function rateBoard(board) {
    var rows = board.rates || [], lines = [], errors = [], missingLocal = 0, seen = {};
    rows.forEach(function (r, i) {
      var n = i + 1;
      if (blank(r.service) && blank(r.rate) && blank(r.local) && blank(r.unit)) return; // an untouched row
      if (blank(r.service)) { errors.push({ row: n, msg: "Row " + n + ": no service name." }); return; }
      var p = parseRupees(r.rate);
      if (p.empty) { errors.push({ row: n, msg: "Row " + n + " (" + r.service + "): no rate. A blank is not printed as free: type 0 if there is no charge." }); return; }
      if (p.error) { errors.push({ row: n, msg: "Row " + n + " (" + r.service + "): " + p.error }); return; }
      var key = norm(r.service) + "|" + norm(r.unit);
      if (seen[key]) errors.push({ row: n, msg: "Row " + n + " (" + r.service + ") looks like row " + seen[key].n + " (" + seen[key].service + "): the same service and unit typed twice. Merge them or tell them apart, so a patient does not see two prices." });
      else seen[key] = { n: n, service: r.service };
      if (blank(r.local)) missingLocal++;
      lines.push({ row: n, section: str(r.section).trim(), service: r.service.trim(), local: str(r.local).trim(), unit: str(r.unit).trim(), paise: p.paise,
        display: p.paise === 0 ? "No charge" : formatINR(p.paise) });
    });
    var stamps = [];
    if (errors.length) stamps.push("NOT READY TO PRINT: " + errors.length + " problem" + (errors.length === 1 ? "" : "s") + " in the list");
    if (lines.length === 0) stamps.push("EMPTY: no rates entered");
    if (blank(board.name)) stamps.push("INCOMPLETE: establishment name not entered");
    if (missingLocal) stamps.push("LOCAL LANGUAGE MISSING on " + missingLocal + " row" + (missingLocal === 1 ? "" : "s") + ": rule 9(i) of the 2012 central Rules asks for the local language and English");
    return { lines: lines, errors: errors, stamps: stamps, missingLocal: missingLocal, printable: errors.length === 0 && lines.length > 0 };
  }
  function grievanceBoard(board) {
    var g = board.grievance || {}, v = Object.assign({ name: board.name }, g), stamps = [];
    var LABEL = { name: "establishment name", officer: "grievance officer's name", officerPhone: "grievance officer's phone",
      authority: "registering authority", authorityContact: "registering authority's contact" };
    var missing = R.BOARDS.grievance.required.filter(function (k) { return blank(v[k]); }).map(function (k) { return LABEL[k]; });
    if (missing.length) stamps.push("INCOMPLETE: " + missing.join(", ") + " not entered");
    if (blank(g.local)) stamps.push("ENGLISH ONLY: the charter asks for the grievance officer's details in the local language too");
    var rights = R.RIGHTS.filter(function (r) { return (board.rights || []).indexOf(r[0]) >= 0; });
    return { values: v, rights: rights, stamps: stamps, missing: missing };
  }

  /* ---- saved data ---------------------------------------------------------------------------- */
  function emptyState() {
    return { v: R.DATA_VERSION, wizard: { state: "", type: "" }, profiles: {}, certs: [],
      board: { name: "", address: "", rateTitleLocal: "", rates: [], grievance: {}, rights: [] } };
  }
  function isObj(x) { return x != null && typeof x === "object" && !Array.isArray(x); }
  /* Refuse anything that is not a whole file from this tool: an empty, cut-off or foreign file
     must never open as an empty kit and then be saved over the user's data. */
  function validateImport(text) {
    if (blank(text)) return { ok: false, error: "The file is empty. Nothing was changed." };
    var o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: "The file is not readable JSON: it may be cut off or damaged. Nothing was changed." }; }
    if (!isObj(o) || o.v !== R.DATA_VERSION) return { ok: false, error: "This is not a file saved by this tool (expected version " + R.DATA_VERSION + "). Nothing was changed." };
    if (!isObj(o.profiles) || !Array.isArray(o.certs) || !isObj(o.board) || !isObj(o.wizard)) return { ok: false, error: "The file is missing parts (profiles, certificates or boards). Nothing was changed." };
    var bad = Object.keys(o.profiles).filter(function (k) { return !stateBy(k); });
    if (bad.length) return { ok: false, error: "The file names states this tool does not know: " + bad.join(", ") + ". Nothing was changed." };
    var s = emptyState();
    s.wizard = { state: stateBy(o.wizard.state) ? o.wizard.state : "", type: typeBy(o.wizard.type) ? o.wizard.type : "" };
    Object.keys(o.profiles).forEach(function (k) {
      var p = newProfile(), q = o.profiles[k];
      if (!isObj(q)) return;
      if (isObj(q.law)) Object.assign(p.law, q.law);
      if (isObj(q.renewal)) { ["provisional", "permanent"].forEach(function (x) { if (isObj(q.renewal[x])) Object.assign(p.renewal[x], q.renewal[x]); });
        ["source", "checked", "confirmed"].forEach(function (x) { if (x in q.renewal) p.renewal[x] = q.renewal[x]; }); }
      if (Array.isArray(q.fees)) p.fees = q.fees.filter(isObj);
      if (Array.isArray(q.items)) p.items = q.items.filter(function (i) { return isObj(i) && !blank(i.text); });
      if (isObj(q.list)) Object.assign(p.list, q.list);
      s.profiles[k] = p;
    });
    s.certs = o.certs.filter(isObj).map(function (c) {
      return { id: str(c.id) || String(Date.now()), name: str(c.name), address: str(c.address), state: stateBy(c.state) ? c.state : "",
        type: str(c.type), kind: KIND_LABEL[c.kind] ? c.kind : "other", certNo: str(c.certNo), issuedOn: str(c.issuedOn), validUntil: str(c.validUntil) };
    });
    Object.assign(s.board, o.board);
    if (!Array.isArray(s.board.rates)) s.board.rates = [];
    if (!isObj(s.board.grievance)) s.board.grievance = {};
    if (!Array.isArray(s.board.rights)) s.board.rights = [];
    return { ok: true, data: s };
  }

  var api = {
    norm: norm, parseRupees: parseRupees, formatPlain: formatPlain, formatINR: formatINR,
    isISODate: isISODate, addMonths: addMonths, todayISO: todayISO, fmtDate: fmtDate,
    confirmErrors: confirmErrors, edit: edit, LAW_FIELDS: LAW_FIELDS, FEE_FIELDS: FEE_FIELDS,
    newProfile: newProfile, fillFromSources: fillFromSources, applies: applies, readiness: readiness,
    renewalStatus: renewalStatus, SOON_DAYS: SOON_DAYS, sortedRenewals: sortedRenewals, buildIcs: buildIcs, intOrNull: intOrNull,
    registrationBoard: registrationBoard, rateBoard: rateBoard, grievanceBoard: grievanceBoard,
    emptyState: emptyState, validateImport: validateImport, stateBy: stateBy, typeBy: typeBy, srcLine: srcLine, KIND_LABEL: KIND_LABEL
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Core = api;
})(this);
