/* clinical-establishments-act-registration — the page. DOM and storage only; every decision is in core.js. */
(function () {
  "use strict";
  var R = window.Rules, C = window.Core, KEY = "omsme-cea-kit";
  var S = C.emptyState(), saveBlocked = false, damagedRaw = null, boardWhich = "registration", editingCert = null;
  var $ = function (id) { return document.getElementById(id); };
  function today() { return C.todayISO(); } // asked fresh every time: a page left open overnight moves on

  /* Elements by hand, text by textContent: nothing the user typed is ever parsed as HTML. */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "text") el.textContent = v;
      else if (k === "class") el.className = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    });
    [].concat(kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  var uid = 0;
  function nid(p) { uid++; return p + "-" + Date.now().toString(36) + "-" + uid; }

  /* ---- storage ---- */
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw == null) return;
    var r = C.validateImport(raw);
    if (r.ok) { S = r.data; return; }
    saveBlocked = true; damagedRaw = raw;
    $("load-error-text").textContent = r.error.replace(" Nothing was changed.", "").replace(/^The file|^This is not a file/, function (m) { return m === "The file" ? "The saved data" : "This is not data"; });
    $("load-error").hidden = false;
  }
  function save() {
    if (saveBlocked) return;
    try { localStorage.setItem(KEY, JSON.stringify(S)); $("save-error").hidden = true; }
    catch (e) { $("save-error").hidden = false; }
  }
  function download(name, type, text) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function profile(code) {
    if (!code) return null;
    if (!S.profiles[code]) S.profiles[code] = C.newProfile();
    return S.profiles[code];
  }

  /* ---- select options: every option carries an explicit value ---- */
  function fillStateSelect(sel, value) {
    clear(sel).appendChild(h("option", { value: "", text: "Choose…" }));
    [["state", "States"], ["ut", "Union territories"]].forEach(function (g) {
      var og = h("optgroup", { label: g[1] });
      R.STATES.filter(function (s) { return s.kind === g[0]; }).forEach(function (s) { og.appendChild(h("option", { value: s.code, text: s.name })); });
      sel.appendChild(og);
    });
    sel.value = value || "";
  }
  function fillTypeSelect(sel, value, anyLabel) {
    clear(sel).appendChild(h("option", { value: "", text: anyLabel || "Choose…" }));
    R.TYPES.forEach(function (t) { sel.appendChild(h("option", { value: t.id, text: t.label })); });
    sel.value = value || "";
  }

  /* ---- a confirmable figure: value fields, source, date checked, and a tick that refuses until all are there ---- */
  var confirmRefs = [];
  function confirmBlock(get, set, fields, extra) {
    var wrap = h("div", { class: "crit" });
    fields.forEach(function (f) {
      var id = nid("f");
      var input = f.multi ? h("textarea", { id: id, rows: 2 }) : h("input", { type: "text", id: id, autocomplete: "off", inputmode: f.inputmode || null, placeholder: f.placeholder || null });
      input.value = get()[f.key] == null ? "" : get()[f.key];
      input.addEventListener("input", function () { set(C.edit(get(), f.key, input.value)); changed(); });
      wrap.appendChild(h("div", { class: "field" }, [h("label", { for: id, text: f.label }), input]));
    });
    var sid = nid("s"), did = nid("d"), cid = nid("c");
    var src = h("input", { type: "text", id: sid, autocomplete: "off", placeholder: "notification, form or page you read, with its link" });
    var dt = h("input", { type: "date", id: did });
    src.value = get().source || ""; dt.value = get().checked || "";
    src.addEventListener("input", function () { set(C.edit(get(), "source", src.value)); changed(); });
    dt.addEventListener("input", function () { set(C.edit(get(), "checked", dt.value)); changed(); });
    wrap.appendChild(h("div", { class: "row2" }, [
      h("div", { class: "field" }, [h("label", { for: sid, text: "Source" }), src]),
      h("div", { class: "field" }, [h("label", { for: did, text: "Date you checked it" }), dt])
    ]));
    var box = h("input", { type: "checkbox", id: cid });
    var hint = h("p", { class: "fine confirm-hint" });
    box.addEventListener("change", function () {
      if (box.checked && C.confirmErrors(get(), today(), fields.filter(function (f) { return f.required !== false; })).length) { box.checked = false; return; }
      set(C.edit(get(), "confirmed", box.checked)); changed();
    });
    wrap.appendChild(h("label", { class: "tick", for: cid }, [box, h("span", { text: extra || "I have read the source and this matches it." })]));
    wrap.appendChild(hint);
    confirmRefs.push({ box: box, hint: hint, get: get, fields: fields.filter(function (f) { return f.required !== false; }), src: src });
    return wrap;
  }
  function refreshConfirms() {
    confirmRefs = confirmRefs.filter(function (r) { return document.body.contains(r.box); });
    confirmRefs.forEach(function (r) {
      var fig = r.get(); if (!fig) return;
      var errs = C.confirmErrors(fig, today(), r.fields);
      r.box.checked = !!fig.confirmed;
      r.box.disabled = !fig.confirmed && errs.length > 0;
      r.hint.textContent = fig.confirmed ? "Confirmed. Changing anything above withdraws it." : errs.length ? "Can't confirm yet: " + errs.join(", ") + "." : "Ready to confirm.";
      if (r.src.value !== (fig.source || "")) r.src.value = fig.source || "";
    });
  }

  /* ================= READINESS ================= */
  function renderReadyEditors() {
    var code = S.wizard.state, st = C.stateBy(code), box = clear($("law-box"));
    var reg = clear($("regime"));
    if (!st) { box.appendChild(h("p", { class: "fine", text: "Choose your state or union territory first. Nothing is assumed until you do." })); }
    else {
      var src = st.source ? R.SOURCES[st.source] : null;
      reg.appendChild(h("div", { class: "note" + (st.regime === "central" ? "" : " bad") }, [
        h("strong", { text: st.name + ". " }), R.REGIME_TEXT[st.regime] + (st.regime === "own" ? " Named by PRS: " + st.law + "." : ""),
        st.note ? h("span", { class: "block", text: st.note }) : null,
        src ? h("span", { class: "block" }, ["Source: ", h("a", { href: src.url, text: src.title }), ", read " + C.fmtDate(src.read) + "."]) : null
      ]));
      profile(code);
      box.appendChild(confirmBlock(function () { return S.profiles[code].law; }, function (v) { S.profiles[code].law = v; },
        [{ key: "text", label: "Law the establishment registers under" }, { key: "authority", label: "Registering authority for your district", placeholder: st.regime === "central" ? R.CEA_LAW.authorityHint : "name and district, as on your certificate or the authority's notice" }]));
      var can = st.regime === "central" || st.regime === "own";
      box.appendChild(h("div", { class: "btnrow tight" }, [h("button", { class: "btn ghost", type: "button", id: "fill", text: "Fill in from this tool's sources", disabled: !can,
        onclick: function () {
          var r = C.fillFromSources(code, S.profiles[code]); S.profiles[code] = r.profile;
          $("fill-msg").textContent = "Filled in what the sources say" + (r.added.length ? ", and added " + r.added.length + " checklist item" + (r.added.length === 1 ? "" : "s") : "") + ". Nothing is confirmed: type your district's registering authority, read each source, enter the date you checked it, then tick.";
          renderReadyEditors(); changed();
        } })]));
      box.appendChild(h("p", { class: "fine", id: "fill-msg", role: "status", text: can ? "" : "This tool has no source to fill in for " + st.name + ". Type the law and authority yourself, with where you found them." }));
    }
    renderItems(); renderFees();
  }

  /* "Title, https://… (read …)" shows as the title with a short link, not a wall of URL. */
  function sourceNodes(src) {
    if (!src) return ["No source recorded"];
    var m = /^(.*?)[,\s]*(https?:\/\/\S+?)(\s*\(read [^)]*\))?$/.exec(src);
    if (!m) return ["Source: " + src];
    return ["Source: " + m[1] + " ", h("a", { href: m[2], text: "open" }), m[3] || ""];
  }
  function renderItems() {
    var code = S.wizard.state, el = clear($("items")), lb = clear($("list-box"));
    fillTypeSelect($("ni-type"), $("ni-type").value, "Every type");
    if (!code) { el.appendChild(h("p", { class: "fine", text: "No state chosen." })); return; }
    var p = profile(code), ty = S.wizard.type;
    var groups = {};
    p.items.forEach(function (it, idx) { if (!ty || C.applies(it, ty)) (groups[it.kind] = groups[it.kind] || []).push({ it: it, idx: idx }); });
    var any = false;
    ["form", "standard", "display", "other"].forEach(function (k) {
      if (!groups[k]) return; any = true;
      el.appendChild(h("h3", { class: "chk-area", text: R.KIND_LABEL[k] }));
      var ul = h("ul", { class: "chklist" });
      groups[k].forEach(function (g) {
        var it = g.it, sid = nid("a");
        var sel = h("select", { id: sid, class: "ans" }, [
          h("option", { value: "", text: "Not answered" }), h("option", { value: "ready", text: "Ready" }),
          h("option", { value: "not-ready", text: "Not ready" }), h("option", { value: "na", text: "Not applicable" })]);
        sel.value = it.answer || "";
        sel.addEventListener("change", function () { p.items[g.idx].answer = sel.value; changed(); });
        var scope = it.types && it.types.length ? it.types.map(function (t) { return C.typeBy(t) ? C.typeBy(t).label : t; }).join(", ") : "every type";
        ul.appendChild(h("li", { class: "chk", "data-ans": it.answer || "" }, [
          h("div", {}, [h("label", { class: "sr", for: sid, text: "Answer for: " + it.text.slice(0, 60) }), sel]),
          h("div", { class: "chk-body" }, [
            h("div", { class: "chk-text", text: it.text }),
            h("div", { class: "chk-print" }, [h("span", { class: "pbox", text: ({ ready: "Ready", "not-ready": "NOT READY", na: "N/A" })[it.answer] || "____" }), h("span", { class: "ptext", text: it.text })]),
            h("div", { class: "chk-src" + (it.source ? "" : " bad-text") }, sourceNodes(it.source).concat([" · applies to " + scope])),
            h("button", { class: "btn ghost del", type: "button", text: "Remove", "aria-label": "Remove item: " + it.text.slice(0, 60),
              onclick: function () { p.items.splice(g.idx, 1); p.list.confirmed = false; renderItems(); changed(); } })
          ])
        ]));
      });
      el.appendChild(ul);
    });
    if (!any) el.appendChild(h("p", { class: "note bad", text: "No checklist items for this type yet. That does not mean nothing is required: use “Fill in from this tool's sources” above if your state has any, and add each item from your authority's current form." }));
    lb.appendChild(confirmBlock(function () { return S.profiles[code].list; }, function (v) { S.profiles[code].list = v; }, [],
      "I have compared this list with the current application form and the minimum standards for my category, and added what was missing."));
  }

  function renderFees() {
    var code = S.wizard.state, el = clear($("fees"));
    if (!code) { el.appendChild(h("p", { class: "fine", text: "No state chosen." })); return; }
    var p = profile(code);
    if (!p.fees.length) el.appendChild(h("p", { class: "fine", text: "No fees entered." }));
    p.fees.forEach(function (f, i) {
      var tid = nid("t"), sel = h("select", { id: tid });
      fillTypeSelect(sel, (f.types && f.types[0]) || "", "Every type");
      sel.addEventListener("change", function () { p.fees[i] = C.edit(p.fees[i], "types", sel.value ? [sel.value] : []); changed(); });
      var block = confirmBlock(function () { return S.profiles[code].fees[i]; }, function (v) { S.profiles[code].fees[i] = v; },
        [{ key: "label", label: "Fee (e.g. provisional registration, renewal)" }, { key: "amount", label: "Amount in rupees", inputmode: "decimal", placeholder: "e.g. 5,000" }]);
      var amt = h("p", { class: "fine", "data-fee": i });
      block.insertBefore(amt, block.children[2]);
      block.insertBefore(h("div", { class: "field" }, [h("label", { for: tid, text: "Applies to" }), sel]), block.children[3]);
      block.appendChild(h("button", { class: "btn ghost del", type: "button", text: "Remove fee", onclick: function () { p.fees.splice(i, 1); renderFees(); changed(); } }));
      el.appendChild(block);
    });
  }
  function refreshFeeEcho() {
    var p = S.profiles[S.wizard.state]; if (!p) return;
    [].forEach.call(document.querySelectorAll("[data-fee]"), function (el) {
      var f = p.fees[+el.getAttribute("data-fee")]; if (!f) return;
      var r = C.parseRupees(f.amount);
      el.className = "fine" + (r.error ? " bad-text" : "");
      el.textContent = r.empty ? "No amount yet." : r.error ? r.error : "Reads as " + C.formatINR(r.paise) + " (" + r.paise + " paise).";
    });
  }

  function renderVerdict() {
    var v = C.readiness({ stateCode: S.wizard.state, typeId: S.wizard.type, profile: S.profiles[S.wizard.state], today: today() });
    var LBL = { none: "No verdict", blocked: "Blocked", draft: "DRAFT: not yet checked", checked: "Checked against your confirmed sources" };
    $("verdict").setAttribute("data-status", v.status);
    $("v-status").textContent = LBL[v.status];
    $("v-head").textContent = v.headline;
    var lawText = S.profiles[S.wizard.state] ? S.profiles[S.wizard.state].law.text : "";
    $("v-ctx").textContent = v.state ? [v.state.name, v.type ? v.type.label : "", lawText || "law not entered", "as of " + C.fmtDate(today())].filter(Boolean).join(" · ") : "";
    var g = clear($("v-gaps"));
    if (v.gaps.length) {
      g.appendChild(h("p", { class: "fine", text: v.status === "blocked" ? "Why there is no verdict:" : "Still open before this stops being a draft:" }));
      g.appendChild(h("ul", { class: "gaps" }, v.gaps.map(function (x) { return h("li", { text: x }); })));
    }
    (v.cautions || []).forEach(function (c) { g.appendChild(h("p", { class: "fine warn", text: c })); });
    if (v.fees && v.fees.length) g.appendChild(h("ul", { class: "fees-out" }, v.fees.map(function (f) {
      return h("li", { text: (f.fee.label || "Fee") + ": " + (f.paise != null ? C.formatINR(f.paise) : "not a valid amount") + (f.fee.confirmed ? " (confirmed, " + f.fee.source + ")" : " (unverified: check current rules)") });
    })));
  }

  /* ================= RENEWALS ================= */
  function certForm(c) {
    editingCert = c ? c.id : null;
    $("cert-form-title").textContent = c ? "Edit certificate" : "Add a certificate";
    $("c-cancel").hidden = !c;
    $("c-name").value = c ? c.name : ""; $("c-no").value = c ? c.certNo : ""; $("c-addr").value = c ? c.address : "";
    fillStateSelect($("c-state"), c ? c.state : S.wizard.state);
    fillTypeSelect($("c-type"), c ? c.type : S.wizard.type);
    $("c-kind").value = c ? c.kind : "provisional";
    $("c-issued").value = c ? c.issuedOn : ""; $("c-valid").value = c ? c.validUntil : "";
    $("c-err").textContent = "";
  }
  function saveCert() {
    var c = { id: editingCert || nid("cert"), name: $("c-name").value.trim(), address: $("c-addr").value.trim(), state: $("c-state").value,
      type: $("c-type").value, kind: $("c-kind").value, certNo: $("c-no").value.trim(), issuedOn: $("c-issued").value, validUntil: $("c-valid").value };
    var errs = [];
    if (!c.name) errs.push("the establishment name");
    if (!C.stateBy(c.state)) errs.push("the state");
    if (!C.typeBy(c.type)) errs.push("the type");
    if (!C.KIND_LABEL[c.kind]) errs.push("the kind of registration");
    if (!C.isISODate(c.validUntil)) errs.push("the valid-until date, copied from the certificate");
    if (c.issuedOn && !C.isISODate(c.issuedOn)) errs.push("a real issue date, or none");
    if (errs.length) { $("c-err").textContent = "Not saved. Enter " + errs.join(", ") + "."; return; }
    if (c.issuedOn && c.issuedOn >= c.validUntil) { $("c-err").textContent = "Not saved: the issue date is on or after the valid-until date. Check both against the certificate."; return; }
    var i = S.certs.findIndex(function (x) { return x.id === c.id; });
    if (i >= 0) S.certs[i] = c; else S.certs.push(c);
    profile(c.state);
    certForm(null); renderRules(); changed();
  }
  var CHIP = { error: "Check the dates", expired: "Expired", late: "Past due date", open: "Renew now", soon: "Due soon", upcoming: "Upcoming", nowindow: "No rule entered" };
  function renderCerts() {
    var t = today(), el = clear($("cert-list"));
    $("today-line").textContent = "Today on this device: " + C.fmtDate(t) + ".";
    if (!S.certs.length) { el.appendChild(h("p", { class: "fine", text: "No certificates yet. Add each registration certificate you hold, one per establishment or branch." })); return; }
    C.sortedRenewals(S.certs, S.profiles, t).forEach(function (r) {
      var c = r.cert, st = C.stateBy(c.state);
      el.appendChild(h("article", { class: "cert", "data-status": r.status }, [
        h("div", { class: "cert-head" }, [h("strong", { text: c.name }), h("span", { class: "chip st-" + r.status, text: CHIP[r.status] }),
          r.draft && r.status !== "error" && r.status !== "expired" ? h("span", { class: "chip bad", text: "DRAFT rule" }) : null]),
        h("div", { class: "fine", text: [c.certNo ? "No. " + c.certNo : "No number entered", C.KIND_LABEL[c.kind], st ? st.name : "", c.issuedOn ? "issued " + C.fmtDate(c.issuedOn) : "", "valid until " + (C.fmtDate(c.validUntil) || "?")].filter(Boolean).join(" · ") }),
        h("p", { class: "cert-text", text: r.text }),
        r.warnings.length ? h("ul", { class: "gaps" }, r.warnings.map(function (w) { return h("li", { text: w }); })) : null,
        h("div", { class: "btnrow tight" }, [
          h("button", { class: "btn ghost del", type: "button", text: "Edit", "aria-label": "Edit " + c.name, onclick: function () { certForm(c); $("c-name").focus(); } }),
          h("button", { class: "btn ghost del", type: "button", text: "Delete", "aria-label": "Delete " + c.name, onclick: function () {
            if (!window.confirm("Delete the certificate for " + c.name + "?")) return;
            S.certs = S.certs.filter(function (x) { return x.id !== c.id; }); if (editingCert === c.id) certForm(null); renderRules(); changed(); } })
        ])
      ]));
    });
  }
  function renderRules() {
    var el = clear($("rules")), codes = [];
    S.certs.forEach(function (c) { if (c.state && codes.indexOf(c.state) < 0) codes.push(c.state); });
    if (!codes.length) { el.appendChild(h("p", { class: "fine", text: "Add a certificate and the rule for its state appears here." })); return; }
    codes.forEach(function (code) {
      var st = C.stateBy(code), p = profile(code);
      el.appendChild(h("h3", { class: "sub", text: st.name + " · " + (p.law.text || "law not entered") }));
      if (st.regime === "central") el.appendChild(h("ul", { class: "fine quotes" }, [h("li", { text: R.CEA_RENEWAL.provisional.quote }), h("li", { text: R.CEA_RENEWAL.permanent.quote })]));
      var get = function () { return S.profiles[code].renewal; };
      var flat = function () { var r = get(); return { pd: r.provisional.dueDaysBefore, po: r.provisional.opensMonthsBefore, md: r.permanent.dueDaysBefore, mo: r.permanent.opensMonthsBefore, source: r.source, checked: r.checked, confirmed: r.confirmed }; };
      var block = confirmBlock(flat, function (v) {
        S.profiles[code].renewal = { provisional: { dueDaysBefore: v.pd, opensMonthsBefore: v.po }, permanent: { dueDaysBefore: v.md, opensMonthsBefore: v.mo },
          source: v.source, checked: v.checked, confirmed: v.confirmed };
      }, [
        { key: "pd", label: "Provisional: apply this many days before expiry", inputmode: "numeric", placeholder: "days, e.g. 30", required: false },
        { key: "po", label: "Provisional: window opens this many months before expiry", inputmode: "numeric", placeholder: "leave blank if no opening date", required: false },
        { key: "md", label: "Permanent: apply this many days before expiry", inputmode: "numeric", placeholder: "days, 0 = by the expiry date", required: false },
        { key: "mo", label: "Permanent: window opens this many months before expiry", inputmode: "numeric", placeholder: "months, e.g. 6", required: false }
      ]);
      el.appendChild(block);
      if (st.regime === "central") el.appendChild(h("div", { class: "btnrow tight" }, [h("button", { class: "btn ghost", type: "button", text: "Fill in from the 2010 Act", onclick: function () {
        S.profiles[code] = C.fillFromSources(code, S.profiles[code]).profile; renderRules(); changed(); } })]));
    });
  }
  function ruleNumbersOk() {
    var bad = [];
    Object.keys(S.profiles).forEach(function (code) {
      var r = S.profiles[code].renewal;
      [["provisional", "Provisional"], ["permanent", "Permanent"]].forEach(function (k) {
        ["dueDaysBefore", "opensMonthsBefore"].forEach(function (f) {
          var v = String(r[k[0]][f] == null ? "" : r[k[0]][f]).trim();
          if (v !== "" && C.intOrNull(v) == null) bad.push(C.stateBy(code).name + ", " + k[1] + ": “" + v + "” is not a whole number");
        });
      });
    });
    return bad;
  }

  /* ================= BOARDS ================= */
  function renderBoardEditors() {
    $("b-name").value = S.board.name || ""; $("b-addr").value = S.board.address || "";
    [].forEach.call(document.querySelectorAll("[data-board]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-board") === boardWhich)); });
    ["registration", "rates", "grievance"].forEach(function (k) { $("be-" + k).hidden = k !== boardWhich; });
    renderCertSelect();
    $("b-rate-local").value = S.board.rateTitleLocal || "";
    renderRateRows();
    var g = S.board.grievance;
    [["g-officer", "officer"], ["g-phone", "officerPhone"], ["g-email", "officerEmail"], ["g-hours", "hours"], ["g-reply", "replyWithin"], ["g-auth", "authority"], ["g-authc", "authorityContact"], ["g-local", "local"]]
      .forEach(function (m) { $(m[0]).value = g[m[1]] || ""; });
    var rl = clear($("rights"));
    R.RIGHTS.forEach(function (r) {
      var id = "right-" + r[0], box = h("input", { type: "checkbox", id: id });
      box.checked = S.board.rights.indexOf(r[0]) >= 0;
      box.addEventListener("change", function () {
        S.board.rights = R.RIGHTS.map(function (x) { return x[0]; }).filter(function (k) { return k === r[0] ? box.checked : S.board.rights.indexOf(k) >= 0; });
        changed();
      });
      rl.appendChild(h("label", { class: "tick", for: id }, [box, h("span", { text: "(" + r[0] + ") " + r[1] })]));
    });
  }
  /* Rebuilt on every change: a certificate added or deleted under Renewals shows up here at once. */
  function renderCertSelect() {
    var sel = clear($("b-cert")), cur = S.board.cert || "";
    sel.appendChild(h("option", { value: "", text: S.certs.length ? "Choose a certificate…" : "No certificates yet: add one under Renewals" }));
    S.certs.forEach(function (c) { sel.appendChild(h("option", { value: c.id, text: c.name + (c.certNo ? " · " + c.certNo : "") })); });
    sel.value = S.certs.some(function (c) { return c.id === cur; }) ? cur : "";
  }
  function renderRateRows() {
    var el = clear($("rate-rows"));
    if (!S.board.rates.length) el.appendChild(h("p", { class: "fine", text: "No services yet. Add each service and facility you charge for, with its rate in rupees." }));
    S.board.rates.forEach(function (r, i) {
      var row = h("div", { class: "rate-row" });
      [["section", "Group", "e.g. OPD"], ["service", "Service", "e.g. consultation"], ["local", "Service in local language", ""], ["unit", "Per", "e.g. visit, day, test"], ["rate", "Rate in ₹", "e.g. 500"]].forEach(function (f) {
        var id = nid("r"), inp = h("input", { type: "text", id: id, autocomplete: "off", placeholder: f[2] || null, inputmode: f[0] === "rate" ? "decimal" : null });
        inp.value = r[f[0]] || "";
        inp.addEventListener("input", function () { S.board.rates[i][f[0]] = inp.value; changed(); });
        row.appendChild(h("div", { class: "field f-" + f[0] }, [h("label", { for: id, text: f[1] + " (row " + (i + 1) + ")" }), inp]));
      });
      row.appendChild(h("button", { class: "btn ghost del", type: "button", text: "Remove", "aria-label": "Remove row " + (i + 1), onclick: function () { S.board.rates.splice(i, 1); renderRateRows(); changed(); } }));
      el.appendChild(row);
    });
  }
  function stampsEl(stamps) { return stamps.map(function (s) { return h("div", { class: "board-stamp", text: s }); }); }
  function boardFoot(sources) {
    var st = C.stateBy(S.wizard.state);
    var lines = [R.BOARD_LAYOUT_NOTE];
    if (sources.length) lines.push("What it shows follows: " + sources.join("; ") + (st && st.regime !== "central" ? ". These are the 2010 Act's requirements: " + st.name + "'s own law may differ." : "."));
    lines.push("Prepared " + C.fmtDate(today()) + " with the Open MSME clinic registration kit.");
    return h("div", { class: "board-foot" }, lines.map(function (l) { return h("p", { text: l }); }));
  }
  function renderBoard() {
    var el = clear($("board-preview")), msg = $("print-msg"), btn = $("print-board");
    msg.textContent = ""; btn.disabled = false;
    if (boardWhich === "registration") {
      var c = S.certs.filter(function (x) { return x.id === S.board.cert; })[0];
      if (!c) { el.appendChild(h("p", { class: "blank", text: "Choose a certificate above." })); btn.disabled = true; msg.textContent = "Nothing to print yet."; return; }
      var b = C.registrationBoard(c, S.profiles[c.state], today());
      el.appendChild(h("h2", { text: "Registration" }));
      stampsEl(b.stamps).forEach(function (s) { el.appendChild(s); });
      el.appendChild(h("table", { class: "board-table" }, [h("tbody", {}, b.rows.map(function (r) {
        return h("tr", {}, [h("th", { scope: "row", text: r.label }), h("td", { class: r.value ? "" : "blank", text: r.value || "[not entered]" })]);
      }))]));
      el.appendChild(h("p", { class: "board-notes", text: "The certificate of registration itself must also be kept affixed in a conspicuous place (2010 Act, s.18). This board does not replace it." }));
      el.appendChild(boardFoot(["2010 Act s.18"]));
    } else if (boardWhich === "rates") {
      var rb = C.rateBoard(S.board);
      el.appendChild(h("h2", {}, ["Rate list", S.board.rateTitleLocal ? h("span", { class: "local", text: " / " + S.board.rateTitleLocal }) : null]));
      if (S.board.name) el.appendChild(h("p", { class: "board-est", text: S.board.name + (S.board.address ? ", " + S.board.address : "") }));
      stampsEl(rb.stamps).forEach(function (s) { el.appendChild(s); });
      var sections = [];
      rb.lines.forEach(function (l) { if (sections.indexOf(l.section) < 0) sections.push(l.section); });
      sections.forEach(function (sec) {
        if (sec) el.appendChild(h("h3", { class: "board-sec", text: sec }));
        el.appendChild(h("table", { class: "board-table rates" }, [
          h("thead", {}, [h("tr", {}, [h("th", { scope: "col", text: "Service" }), h("th", { scope: "col", text: "Per" }), h("th", { scope: "col", class: "num", text: "Rate" })])]),
          h("tbody", {}, rb.lines.filter(function (l) { return l.section === sec; }).map(function (l) {
            return h("tr", {}, [h("td", {}, [l.service, l.local ? h("span", { class: "local block", text: l.local }) : null]), h("td", { text: l.unit || "" }), h("td", { class: "num", text: l.display })]);
          }))
        ]));
      });
      el.appendChild(h("p", { class: "board-notes", text: "Rates in Indian rupees (₹), as entered by the establishment." }));
      el.appendChild(boardFoot(["Clinical Establishments (Central Government) Rules, 2012, rule 9(i): rates for each service and facility, in the local language and English"]));
      var errs = clear($("rate-errs"));
      if (rb.errors.length) errs.appendChild(h("ul", { class: "gaps bad-text" }, rb.errors.map(function (e) { return h("li", { text: e.msg }); })));
      if (!rb.printable) { btn.disabled = true; msg.textContent = rb.lines.length ? "Fix the problems listed above before printing: a wrong price on the wall is worse than none." : "Add at least one service with its rate."; }
    } else {
      var gb = C.grievanceBoard(S.board), v = gb.values;
      el.appendChild(h("h2", { text: "Grievances and patients' rights" }));
      if (S.board.name) el.appendChild(h("p", { class: "board-est", text: S.board.name + (S.board.address ? ", " + S.board.address : "") }));
      stampsEl(gb.stamps).forEach(function (s) { el.appendChild(s); });
      var rows = [["Grievance redressal officer", v.officer], ["Phone", v.officerPhone], ["Email", v.officerEmail], ["When to reach them", v.hours], ["We reply", v.replyWithin],
        ["If your grievance is not resolved, contact", v.authority], ["Their address and phone", v.authorityContact]];
      el.appendChild(h("table", { class: "board-table" }, [h("tbody", {}, rows.filter(function (r) { return r[1] || /officer|Phone|contact|address/.test(r[0]); }).map(function (r) {
        return h("tr", {}, [h("th", { scope: "row", text: r[0] }), h("td", { class: r[1] ? "" : "blank", text: r[1] || "[not entered]" })]);
      }))]));
      if (v.local) el.appendChild(h("p", { class: "local-block", text: v.local }));
      if (gb.rights.length) {
        el.appendChild(h("h3", { class: "board-sec", text: "Your rights as a patient" }));
        el.appendChild(h("ol", { class: "board-rights" }, gb.rights.map(function (r) { return h("li", { text: r[1] }); })));
        el.appendChild(h("p", { class: "board-notes", text: "Short wording of the " + R.SOURCES.charter.title + ". Full text: " + R.SOURCES.charter.url }));
      }
      el.appendChild(boardFoot(["Charter of Patients' Rights, right xix: grievance officer's name and contact in the local language and English, and the district registering authority's"]));
    }
  }

  /* ================= wiring ================= */
  function changed() { save(); renderDerived(); }
  function renderDerived() {
    refreshConfirms(); refreshFeeEcho(); renderVerdict(); renderCerts(); renderCertSelect(); renderBoard();
    var bad = ruleNumbersOk();
    var ruleErr = $("rule-err") || $("rules").parentNode.appendChild(h("p", { class: "bad-text", id: "rule-err", role: "alert" }));
    ruleErr.textContent = bad.length ? bad.join(". ") + ". Use whole numbers only." : "";
  }
  function renderAll() {
    fillStateSelect($("w-state"), S.wizard.state); fillTypeSelect($("w-type"), S.wizard.type);
    renderReadyEditors(); certForm(null); renderRules(); renderBoardEditors(); renderDerived();
  }

  function selectTab(btn) {
    [].forEach.call(document.querySelectorAll("[role=tab]"), function (t) {
      var on = t === btn; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    });
    renderDerived();
  }

  function init() {
    load();
    var tabs = [].slice.call(document.querySelectorAll("[role=tab]"));
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { selectTab(t); });
      t.addEventListener("keydown", function (e) {
        var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
        if (j == null) return; var n = tabs[(j + tabs.length) % tabs.length]; selectTab(n); n.focus();
      });
    });
    $("w-state").addEventListener("change", function () { S.wizard.state = $("w-state").value; if (S.wizard.state) profile(S.wizard.state); renderReadyEditors(); changed(); });
    $("w-type").addEventListener("change", function () { S.wizard.type = $("w-type").value; renderItems(); changed(); });
    $("ni-add").addEventListener("click", function () {
      var code = S.wizard.state, text = $("ni-text").value.trim();
      if (!code) { $("ni-err").textContent = "Choose a state first: each state keeps its own list."; return; }
      if (!text) { $("ni-err").textContent = "Type what is needed."; return; }
      var p = profile(code), t = $("ni-type").value;
      p.items.push({ id: nid("item"), seed: null, kind: $("ni-kind").value, types: C.typeBy(t) ? [t] : [], text: text, source: $("ni-src").value.trim(), answer: "" });
      p.list.confirmed = false;
      $("ni-text").value = ""; $("ni-src").value = ""; $("ni-err").textContent = "";
      renderItems(); changed();
    });
    $("fee-add").addEventListener("click", function () {
      var code = S.wizard.state; if (!code) return;
      profile(code).fees.push({ id: nid("fee"), label: "", amount: "", types: [], source: "", checked: "", confirmed: false });
      renderFees(); changed();
    });
    $("print-ready").addEventListener("click", function () { printPart("ready"); });
    $("c-save").addEventListener("click", saveCert);
    $("c-cancel").addEventListener("click", function () { certForm(null); });
    $("ics").addEventListener("click", function () {
      var bad = ruleNumbersOk();
      if (bad.length) { $("ics-msg").textContent = "Not made: fix the renewal rules first. " + bad.join(". ") + "."; return; }
      var r = C.buildIcs(S.certs, S.profiles, today(), new Date().toISOString());
      if (!r.events) { $("ics-msg").textContent = "Not made: no certificate with a future date to remind you of."; return; }
      download("clinic-registration-reminders.ics", "text/calendar", r.text);
      $("ics-msg").textContent = r.events + " calendar entries prepared. Open the file to add them to your calendar; nothing was sent anywhere.";
    });
    [].forEach.call(document.querySelectorAll("[data-board]"), function (b) {
      b.addEventListener("click", function () { boardWhich = b.getAttribute("data-board"); renderBoardEditors(); renderBoard(); });
    });
    $("b-name").addEventListener("input", function () { S.board.name = $("b-name").value; changed(); });
    $("b-addr").addEventListener("input", function () { S.board.address = $("b-addr").value; changed(); });
    $("b-cert").addEventListener("change", function () { S.board.cert = $("b-cert").value; changed(); });
    $("b-rate-local").addEventListener("input", function () { S.board.rateTitleLocal = $("b-rate-local").value; changed(); });
    $("rate-add").addEventListener("click", function () { S.board.rates.push({ section: "", service: "", local: "", unit: "", rate: "" }); renderRateRows(); changed(); });
    [["g-officer", "officer"], ["g-phone", "officerPhone"], ["g-email", "officerEmail"], ["g-hours", "hours"], ["g-reply", "replyWithin"], ["g-auth", "authority"], ["g-authc", "authorityContact"], ["g-local", "local"]]
      .forEach(function (m) { $(m[0]).addEventListener("input", function () { S.board.grievance[m[1]] = $(m[0]).value; changed(); }); });
    $("rights-all").addEventListener("click", function () { S.board.rights = R.RIGHTS.map(function (r) { return r[0]; }); renderBoardEditors(); changed(); });
    $("rights-none").addEventListener("click", function () { S.board.rights = []; renderBoardEditors(); changed(); });
    $("print-board").addEventListener("click", function () { if (!$("print-board").disabled) printPart("board"); });

    $("export").addEventListener("click", function () { download("clinic-registration-kit.json", "application/json", JSON.stringify(S, null, 2)); $("data-msg").textContent = "Exported. Keep the file somewhere only you can read."; });
    $("import").addEventListener("change", function () {
      var f = $("import").files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var r = C.validateImport(String(rd.result));
        $("import").value = "";
        if (!r.ok) { $("data-msg").textContent = "Import refused: " + r.error; return; }
        if (!window.confirm("Replace everything in this browser with the imported kit?")) { $("data-msg").textContent = "Import cancelled. Nothing was changed."; return; }
        S = r.data; saveBlocked = false; $("load-error").hidden = true; save(); renderAll();
        $("data-msg").textContent = "Imported " + S.certs.length + " certificate(s) and " + Object.keys(S.profiles).length + " state profile(s).";
      };
      rd.onerror = function () { $("data-msg").textContent = "Import refused: the file could not be read. Nothing was changed."; };
      rd.readAsText(f);
    });
    $("reset-all").addEventListener("click", function () {
      if (!window.confirm("Clear everything this kit has saved in this browser? Export first if you want a copy.")) return;
      S = C.emptyState(); try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ }
      renderAll(); $("data-msg").textContent = "Cleared.";
    });
    $("download-damaged").addEventListener("click", function () { download("clinic-registration-kit-damaged.txt", "text/plain", damagedRaw || ""); });
    $("discard-damaged").addEventListener("click", function () {
      if (!window.confirm("Discard the saved data that could not be opened?")) return;
      saveBlocked = false; damagedRaw = null; $("load-error").hidden = true; S = C.emptyState(); save(); renderAll();
    });
    window.addEventListener("storage", function (e) {
      if (e.key !== KEY || saveBlocked || e.newValue == null) return;
      var r = C.validateImport(e.newValue); if (r.ok) { S = r.data; renderAll(); }
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) renderDerived(); });
    window.addEventListener("afterprint", function () { document.body.removeAttribute("data-print"); });
    renderAll();
  }
  function printPart(what) { document.body.setAttribute("data-print", what); window.print(); }

  init();
})();
