/* clinical-establishments-act-registration — THE data file.
 *
 * Every law name, figure, checklist item and board heading this tool prints comes from here,
 * each with its source and the date it was read. Nothing here is a default answer: the user
 * fills a state's profile with a button, then confirms each part against the current rules
 * before the tool stops calling its output a DRAFT (see core.js).
 *
 * Loaded as a browser global (window.Rules) and as a CommonJS module for node --test.
 */
(function (root) {
  "use strict";

  var DATA_VERSION = "cea-kit-v1";

  var SOURCES = {
    act: {
      title: "Clinical Establishments (Registration and Regulation) Act, 2010 (No. 23 of 2010), text as enacted",
      url: "https://prsindia.org/files/bills_acts/acts_parliament/2010/the-clinical-establishments-(registration-and-regulation)-act,-2010.pdf",
      read: "2026-12-29"
    },
    portal: {
      title: "National Council for Clinical Establishments portal, About us (page updated 24 Dec 2026)",
      url: "https://clinicalestablishments.mohfw.gov.in/en/about-us",
      read: "2026-12-29"
    },
    prs: {
      title: "PRS Legislative Research, Maharashtra Clinical Establishments (Registration and Regulation) Bill, 2026",
      url: "https://prsindia.org/bills/states/the-maharashtra-clinical-establishments-registration-and-regulation-bill-2026",
      read: "2026-12-29"
    },
    rule9: {
      title: "Clinical Establishments (Central Government) Rules, 2012, rule 9(i), as quoted in the Lok Sabha reply reported on 11 Dec 2025",
      url: "https://medicaldialogues.in/amp/news/health/hospital-diagnostics/mandatory-display-of-charges-by-private-hospitals-under-clinical-establishments-act-mos-health-160239",
      read: "2026-12-29"
    },
    charter: {
      title: "Charter of Patients' Rights and Responsibilities, approved by the National Council for Clinical Establishments, updated 23 Aug 2021",
      url: "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2023-06/3181.pdf",
      read: "2026-12-29"
    },
    formPerm: {
      title: "National portal: Application Form for Registration of Clinical Establishments (Permanent Registration download)",
      url: "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2022-06/120.pdf",
      read: "2026-12-29"
    },
    formProv: {
      title: "National portal: Application for Provisional Registration (s.14), V.3 revised 07 Aug 2012",
      url: "https://clinicalestablishments.mohfw.gov.in/sites/default/files/2022-06/293.pdf",
      read: "2026-12-29"
    },
    minStd: {
      title: "National portal: Minimum Standards, listed by category (not reproduced by this tool)",
      url: "https://clinicalestablishments.mohfw.gov.in/en/node/1299",
      read: "2026-12-29"
    },
    immigration: {
      title: "Immigration and Foreigners Rules, 2025, rules 17 and 18 and Form III (from 1 Sep 2025)",
      url: "https://www.thc.nic.in/Central%20Governmental%20Rules/Immigration%20and%20Foreigners%20Rules,%202025..pdf",
      read: "2026-12-22"
    },
    janVishwas: {
      title: "Jan Vishwas (Amendment of Provisions) Bill, 2026, Bill No. 104 of 2026 as introduced, Schedule entry 67",
      url: "https://prsindia.org/files/bills_acts/bills_parliament/2026/Jan_Vishwas_Bill_2026_Text.pdf",
      read: "2026-12-29"
    }
  };

  var CEA = "Clinical Establishments (Registration and Regulation) Act, 2010";

  /* Which law each state and union territory uses. "central" = the 2010 Act applies there
     (portal: in force in four states and all UTs except Delhi since 1 Mar 2012; adopted by
     seven more states). "own" = its own law, named by PRS. "unsettled" = sources differ.
     "unknown" = this tool's sources do not say: the user types the law in. */
  var STATES = [
    ["AP", "Andhra Pradesh", "state", "unknown"],
    ["AR", "Arunachal Pradesh", "state", "central"],
    ["AS", "Assam", "state", "central"],
    ["BR", "Bihar", "state", "central"],
    ["CG", "Chhattisgarh", "state", "unknown"],
    ["GA", "Goa", "state", "unknown"],
    ["GJ", "Gujarat", "state", "own", "Gujarat Clinical Establishments (Registration and Regulation) Act, 2021"],
    ["HR", "Haryana", "state", "central"],
    ["HP", "Himachal Pradesh", "state", "central"],
    ["JH", "Jharkhand", "state", "central"],
    ["KA", "Karnataka", "state", "own", "Karnataka Private Medical Establishments Act, 2007"],
    ["KL", "Kerala", "state", "unknown"],
    ["MP", "Madhya Pradesh", "state", "unknown"],
    ["MH", "Maharashtra", "state", "own", "Maharashtra Nursing Homes Registration Act, 1949",
      "A Bill to repeal it, the Maharashtra Clinical Establishments (Registration and Regulation) Bill, 2026, was introduced on 3 July 2026. This tool's sources do not show it passed or in force. Check before you rely on either."],
    ["MN", "Manipur", "state", "unknown"],
    ["ML", "Meghalaya", "state", "unknown"],
    ["MZ", "Mizoram", "state", "central"],
    ["NL", "Nagaland", "state", "unknown"],
    ["OD", "Odisha", "state", "unknown"],
    ["PB", "Punjab", "state", "unknown"],
    ["RJ", "Rajasthan", "state", "central"],
    ["SK", "Sikkim", "state", "central"],
    ["TN", "Tamil Nadu", "state", "own", "Tamil Nadu Private Clinical Establishments (Regulation) Act, 1997"],
    ["TG", "Telangana", "state", "unsettled", "",
      "One 2026 count puts Telangana under the 2010 Act; the national portal's list of adopting states does not name it. Sources differ."],
    ["TR", "Tripura", "state", "unknown"],
    ["UP", "Uttar Pradesh", "state", "central"],
    ["UK", "Uttarakhand", "state", "central"],
    ["WB", "West Bengal", "state", "own", "West Bengal Clinical Establishments (Registration, Regulation and Transparency) Act, 2017"],
    ["AN", "Andaman and Nicobar Islands", "ut", "central"],
    ["CH", "Chandigarh", "ut", "central"],
    ["DD", "Dadra and Nagar Haveli and Daman and Diu", "ut", "central"],
    ["DL", "Delhi", "ut", "notcentral", "",
      "The national portal says the 2010 Act applies in all union territories except the NCT of Delhi. This tool's sources do not name Delhi's own law."],
    ["JK", "Jammu and Kashmir", "ut", "unsettled", "",
      "It became a union territory in 2019, after the 2012 notification for union territories. Sources differ on whether the 2010 Act applies."],
    ["LA", "Ladakh", "ut", "unsettled", "",
      "It became a union territory in 2019, after the 2012 notification for union territories. Sources differ on whether the 2010 Act applies."],
    ["LD", "Lakshadweep", "ut", "central"],
    ["PY", "Puducherry", "ut", "central"]
  ].map(function (r) {
    return { code: r[0], name: r[1], kind: r[2], regime: r[3], law: r[3] === "central" ? CEA : (r[4] || ""), note: r[5] || "",
      source: r[3] === "central" || r[3] === "notcentral" ? "portal" : (r[3] === "own" ? "prs" : "") };
  });

  var REGIME_TEXT = {
    central: "The 2010 Act applies here, according to the national portal.",
    own: "This state uses its own law, not the 2010 Act.",
    unsettled: "Not settled: this tool's sources disagree about which law applies here.",
    notcentral: "The 2010 Act does not apply here.",
    unknown: "This tool's sources do not say which law applies here."
  };

  /* Establishment types, named as on the national application form (formPerm, item 9). */
  var TYPES = [
    { id: "clinic", label: "Clinic, single practitioner (outpatient)" },
    { id: "polyclinic", label: "Polyclinic (outpatient)" },
    { id: "hospital", label: "Hospital or nursing home (with inpatient beds)" }
  ];

  /* The 2010 Act's own figures, filled in for a state under that Act only on request. No
     "checked on" date is filled: that is the date YOU compared it with the source.
     The Jan Vishwas Bill 2026 as introduced amends only ss. 40, 41(3), 43 and 44 (penalties). */
  /* The authority is not filled in: the board prints it, so it must be the user's own district's.
     s.10: a District Registering Authority for each district (for provisional registration the
     District Health Officer or Chief Medical Officer acts, s.10(2)). */
  var CEA_LAW = {
    law: CEA,
    authorityHint: "e.g. District Registering Authority, Lucknow (2010 Act s.10; for provisional registration the District Health Officer or Chief Medical Officer acts, s.10(2))",
    source: "Act No. 23 of 2010, s.10 and s.11, " + SOURCES.act.url
  };
  var CEA_RENEWAL = {
    provisional: { opensMonthsBefore: null, dueDaysBefore: 30,
      quote: "s.22: renewal of a provisional registration is applied for thirty days before it expires; after expiry only on enhanced fees." },
    permanent: { opensMonthsBefore: 6, dueDaysBefore: 0,
      quote: "s.30(4): renewal of a permanent registration is applied for within six months before it expires; later only on enhanced fees and penalties. s.30(2): valid five years from issue." },
    source: "Act No. 23 of 2010, s.17, s.22 and s.30, " + SOURCES.act.url
  };

  /* Checklist items this tool can attribute. kind: form | standard | display | other.
     types: [] means every type. regime: "central" items are offered only for 2010-Act states;
     "all" items apply under any state law (central law outside health regulation). */
  var SEED_ITEMS = [
    { id: "f-est", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Name, full address, phone, mobile and email of the establishment, and the month and year it started (form items 1 to 3)." },
    { id: "f-owner", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Owner's name, address and contact details, and the kind of ownership: proprietorship, partnership, company, society or trust (items 5 and 6)." },
    { id: "f-incharge", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Person in charge: name, designation, qualifications, registration number and the Central or State Council they are registered with (item 7)." },
    { id: "f-system", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "System of medicine, type of establishment and, for a hospital, its level (1a, 1b, 2, 3 or 4), and the services offered (items 8, 9 and II)." },
    { id: "f-area", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Total area and constructed area in square feet, and the number of OPD clinics by specialty (items 10 and 11)." },
    { id: "f-beds", kind: "form", regime: "central", types: ["hospital"], src: "formPerm",
      text: "Total inpatient beds and beds by specialty (item 12)." },
    { id: "f-bmw", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "How bio-medical waste is treated or disposed of (common facility or on site), and whether the Pollution Control Board or Committee authorisation is obtained, applied for or not applicable (item 13)." },
    { id: "f-staff", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Staff list: doctors, nurses, paramedical staff, pharmacists and others, each with qualification, registration number and whether permanent or temporary (item 14)." },
    { id: "f-fee", kind: "form", regime: "central", types: [], src: "formPerm",
      text: "Registration fee paid online, by demand draft or bank challan, with amount and receipt number (item 15). The amount is your state's: enter it under Fees." },
    { id: "s-min", kind: "standard", regime: "central", types: [], src: "minStd",
      text: "Evidence that you meet the minimum standards for your category, needed for permanent registration (s.25 and s.28). This tool does not list the standards: add each requirement from the standard published for your category as its own item." },
    { id: "d-cert", kind: "display", regime: "central", types: [], src: "act",
      text: "Certificate of registration affixed in a conspicuous place, visible to everyone who visits (s.18). The board this tool prints does not replace it." },
    { id: "d-rates", kind: "display", regime: "central", types: [], src: "rule9",
      text: "Rates charged for each type of service and facility displayed at a conspicuous place, in the local language and in English (rule 9(i); charter right ii)." },
    { id: "d-griev", kind: "display", regime: "central", types: [], src: "charter",
      text: "Grievance redressal officer's name and contact displayed in the local language and English, with the name and contact of the district registering authority (charter right xix, worded 'Every Hospital'; approved for the minimum standards: check yours includes it)." },
    { id: "d-amb", kind: "display", regime: "central", types: ["hospital"], src: "charter",
      text: "If you run an ambulance: its charges displayed (charter right xx(c))." },
    { id: "o-form3", kind: "other", regime: "all", types: ["hospital"], src: "immigration",
      text: "If you admit a foreign national, including an OCI cardholder: Form III online within 24 hours of admission and departure details within 24 hours of departure; keep the record at least one year (Immigration and Foreigners Rules, 2025, rule 18). This replaces Form C." }
  ];

  var KIND_LABEL = { form: "Particulars the application form asks for", standard: "Minimum standards",
    display: "What must be displayed", other: "Other duties", fee: "Fees" };

  /* Patients' rights from the NCCE charter, in this tool's short wording. The board prints the
     charter's name, date and link beside them, so a reader can check the full text. */
  var RIGHTS = [
    ["i", "Information about your illness, the proposed investigations and care, expected results, possible complications and expected costs."],
    ["ii", "Information on the rates charged for each service and facility."],
    ["iii", "A copy of your case papers, records, investigation reports and an itemised bill."],
    ["iv", "Informed consent before specific tests or treatment."],
    ["v", "A second opinion from a clinician of your choice, with your records provided."],
    ["vi", "Confidentiality, dignity and privacy during treatment."],
    ["vii", "A female person present when a male practitioner examines a female patient."],
    ["viii", "No discrimination on the basis of HIV status."],
    ["ix", "Choice of alternative treatment where options exist."],
    ["x", "The body of a deceased patient is not withheld for any reason."],
    ["xii", "No discrimination by illness, religion, ethnicity, gender, age, sexual orientation, language or origin."],
    ["xiii", "Your consent before your medical records are digitised."],
    ["xiv", "Care at prescribed rates wherever relevant."],
    ["xv", "Free choice of where to buy medicines and have tests done."],
    ["xviii", "Patient education."],
    ["xix", "To be heard and seek redress through a time-bound grievance process."],
    ["xx", "Proper referral and transfer, free of commercial influence."]
  ];

  /* The display boards' layout. THIS TOOL'S OWN WORKING LAYOUT, not a prescribed format: the
     sources require what is displayed, not how it looks. Kept in this one place. */
  var BOARD_LAYOUT_NOTE = "Layout: this tool's own working layout, not a prescribed format. Check it against your registering authority's current requirements before display.";
  var BOARDS = {
    registration: { title: "Registration", rows: [
      ["name", "Clinical establishment"], ["address", "Address"], ["typeLabel", "Type"],
      ["law", "Registered under"], ["certNo", "Registration number"], ["kindLabel", "Registration"],
      ["issuedOn", "Issued on"], ["validUntil", "Valid until"], ["authority", "Registering authority"]
    ], required: ["name", "address", "law", "certNo", "kindLabel", "validUntil", "authority"] },
    rates: { title: "Rate list", required: ["name"] },
    grievance: { title: "Grievances and patients' rights",
      required: ["name", "officer", "officerPhone", "authority", "authorityContact"] }
  };

  var api = {
    DATA_VERSION: DATA_VERSION, SOURCES: SOURCES, STATES: STATES, REGIME_TEXT: REGIME_TEXT, TYPES: TYPES,
    CEA: CEA, CEA_LAW: CEA_LAW, CEA_RENEWAL: CEA_RENEWAL, SEED_ITEMS: SEED_ITEMS, KIND_LABEL: KIND_LABEL,
    RIGHTS: RIGHTS, BOARDS: BOARDS, BOARD_LAYOUT_NOTE: BOARD_LAYOUT_NOTE
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Rules = api;
})(this);
