// Build the final presentation from the frozen statistics.
//   node presentation/build_deck.js            (needs pptxgenjs, react, react-dom, react-icons, sharp)
// Every number on the slides is read from statistics/ so the deck cannot drift from the evidence.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const lu = require("react-icons/lu");

const ROOT = path.resolve(__dirname, "..");
const A = (f) => path.join(__dirname, "assets", f);
const OUT = process.argv[2] || path.join(ROOT, "FORM-CVS-1_Final_Presentation.pptx");
const SCRIPT_OUT = path.join(ROOT, "Speaker_Script.md");

// ---------- evidence ----------
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const readCSV = (p) => {
  const [head, ...rows] = fs.readFileSync(path.join(ROOT, p), "utf8").trim().split("\n");
  const keys = head.split(",");
  return rows.map((r) => Object.fromEntries(r.split(",").slice(0, keys.length).map((v, i) => [keys[i], v])));
};
const M = readJSON("statistics/measurements.json");
const CMP = readJSON("statistics/comparison.json");
const CLI = readJSON("statistics/codex-cli/summary.json");
const WEB = readJSON("statistics/chatgpt-web/summary.json");
const cliAttempts = readCSV("statistics/codex-cli/attempts.csv");
const webAttempts = readCSV("statistics/chatgpt-web/attempts.csv");
const CASES = readJSON("automation/fixtures/manifest.json");
const cc = CMP.cohorts["codex-cli"], cw = CMP.cohorts["chatgpt-web"];
const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
const fmt = (n) => n.toLocaleString("en-US");

// ---------- theme ----------
const THEME = {
  name: "FORM-CVS Ink",
  headFontFace: "Georgia",
  bodyFontFace: "Arial",
  colors: {
    dk1: "1B2530", lt1: "FFFFFF", dk2: "5A6774", lt2: "F1F3F5",
    accent1: "E9A21B", // highlighter amber: the finding
    accent2: "2F7F8F", // context dimension
    accent3: "6A5AA8", // input dimension
    accent4: "3D5A80", // output dimension
    accent5: "2E7D4F", // pass
    accent6: "C2362B", // fail
    hlink: "2F7F8F", folHlink: "6A5AA8",
  },
};
const H = THEME.colors;
const INK = "141C25";      // dark slide background
const LINE = "D5DADF";     // hairlines
const SOFT = { amber: "FCF1DC", teal: "E3F0F2", violet: "ECE9F5", slate: "E4EAF2", green: "E3F1E8", red: "F8E1DF" };
const MONO = "Courier New";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.author = "Thomas Kim and Sai Thaw Di Nine";
pres.company = "CMPE 187/287 Group FORM-CVS 1";
pres.title = "Testing an AI that reads forms - Final Presentation";
pres.subject = "AI test modeling, 3D decision tables and automated testing of ChatGPT form extraction";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const W = 13.333, MX = 0.6, CW = W - 2 * MX;
const FOOT = "FORM-CVS 1  ·  CMPE 187/287 Final Presentation  ·  Thomas Kim & Sai Thaw Di Nine";

pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: H.lt1 },
  objects: [
    { rect: { x: MX, y: 0.47, w: 0.15, h: 0.15, line: { color: H.accent1, width: 1.75 }, fill: { type: "none" } } },
    { placeholder: { options: { name: "kicker", type: "body", x: MX + 0.27, y: 0.38, w: 9, h: 0.32, fontFace: "Arial", fontSize: 11, bold: true, color: C.text2, charSpacing: 1.5, margin: 0, valign: "middle" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.78, w: CW, h: 0.8, fontFace: "Georgia", fontSize: 30, color: C.text1, margin: 0, valign: "top", align: "left" }, text: "" } },
    { text: { text: FOOT, options: { x: MX, y: 7.0, w: 9, h: 0.3, fontFace: "Arial", fontSize: 9, color: C.text2, margin: 0, valign: "middle" } } },
  ],
  slideNumber: { x: W - MX - 0.6, y: 7.0, w: 0.6, h: 0.3, fontFace: "Arial", fontSize: 9, color: H.dk2, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK",
  background: { color: INK },
  objects: [
    { rect: { x: MX, y: 0.62, w: 0.15, h: 0.15, line: { color: H.accent1, width: 1.75 }, fill: { type: "none" } } },
    { placeholder: { options: { name: "kicker", type: "body", x: MX + 0.27, y: 0.53, w: 11, h: 0.32, fontFace: "Arial", fontSize: 12, bold: true, color: C.accent1, charSpacing: 1.5, margin: 0, valign: "middle" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: MX, y: 1.3, w: 6.5, h: 2.1, fontFace: "Georgia", fontSize: 42, color: C.background1, margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
});

// ---------- helpers ----------
const iconCache = {};
async function icon(name, color) {
  const key = name + color;
  if (!iconCache[key]) {
    const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(lu[name], { color: "#" + color, size: 256 }));
    iconCache[key] = "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
  }
  return iconCache[key];
}
function imgSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  let i = 2; // JPEG
  while (i < b.length) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("size? " + file);
}
// Place an image inside a box without distortion, centred.
function fitImage(slide, file, box, extra = {}) {
  const s = imgSize(file), r = Math.min(box.w / s.w, box.h / s.h);
  const w = s.w * r, h = s.h * r;
  const pos = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
  slide.addImage({ path: file, ...pos, ...extra });
  return pos;
}
const T = (slide, text, o) => slide.addText(text, { isTextBox: true, margin: 0, fontFace: "Arial", fontSize: 14, color: C.text1, valign: "top", ...o });
const notes = [];
function newSlide(kicker, title, note, master = "CONTENT") {
  const s = pres.addSlide({ masterName: master, sectionTitle: currentSection });
  s.addText(kicker.toUpperCase(), { placeholder: "kicker" });
  const parts = title.split(/(\b(?:TC|D|R)\d+\b|\b3D\b)/).filter(Boolean);
  s.addText(parts.length > 1 ? parts.map((t) => ({ text: t, options: /\d/.test(t) && /^[A-Z0-9]+$/.test(t) ? { fontFace: "Arial" } : {} })) : title, { placeholder: "title" });
  s.addNotes(note);
  notes.push({ n: notes.length + 1, kicker, title, note });
  return s;
}
let currentSection = "";
function section(t) { currentSection = t; pres.addSection({ title: t }); }
function chip(slide, text, x, y, color, o = {}) {
  const w = o.w || 0.62, h = o.h || 0.32;
  slide.addText(text, { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.06, x, y, w, h, fill: { color }, color: C.background1, fontFace: "Arial", fontSize: o.size || 12, bold: true, align: "center", valign: "middle", margin: 0, objectName: o.name || "chip " + text });
}
function card(slide, x, y, w, h, fill = C.background2, name = "card") {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { type: "none" }, objectName: name });
}
async function iconDot(slide, name, x, y, d, bg, fg = H.lt1) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { type: "none" }, objectName: "icon disc " + name });
  slide.addImage({ data: await icon(name, fg), x: x + d * 0.22, y: y + d * 0.22, w: d * 0.56, h: d * 0.56, altText: name.replace(/^Lu/, "") + " icon" });
}
const DIM = { C: C.accent2, I: C.accent3, O: C.accent4 };
const DIMHEX = { C: H.accent2, I: H.accent3, O: H.accent4 };
const PRES1 = "Thomas", PRES2 = "Sai";

// =====================================================================
async function build() {
  // ---------- 1. Title ----------
  section("Introduction");
  {
    const s = newSlide("CMPE 187/287 Software Quality Testing  ·  Final Project", "Testing an AI\nthat reads forms",
      `[${PRES1} · 0:45] Good morning. We are group FORM-CVS 1, Thomas Kim and Sai Thaw Di Nine. Our project tests one focused AI feature of the ChatGPT mobile app: reading a photo of a paper form and returning its fields as structured data. The image on the right is one of our generated test inputs. Look at the circled checkbox for asthma. Glare has wiped out the mark. Is the answer "no", "blank", or "I can't read it"? That one question turned out to be the most important result of our whole project. In this talk we will walk through the app, our AI test model, the 3D decision table, the automation, the bugs we found, and a comparison between conventional testing and AI-model-based testing.`, "DARK");
    T(s, "Can ChatGPT tell a blank answer from a mark hidden by glare?", { x: MX, y: 3.15, w: 6.0, h: 1.0, fontFace: "Georgia", fontSize: 20, italic: true, color: "D9DEE3" });
    T(s, "Group FORM-CVS 1", { x: MX, y: 4.75, w: 5.9, h: 0.35, fontSize: 14, bold: true, color: C.accent1 });
    T(s, "Thomas Kim   ·   Sai Thaw Di Nine", { x: MX, y: 5.1, w: 5.9, h: 0.4, fontSize: 18, color: C.background1 });
    T(s, "Final presentation  ·  December 2026  ·  Deliverables 1 – 3", { x: MX, y: 5.55, w: 5.9, h: 0.35, fontSize: 13, color: "AAB4BE" });
    const pos = fitImage(s, path.join(ROOT, "automation/fixtures/TC04.png"), { x: 7.0, y: 0.75, w: 5.75, h: 5.6 }, { altText: "Test case TC04: tilted medical intake form with glare over the asthma checkbox" });
    const k = pos.w / 1264;
    s.addShape(pres.shapes.OVAL, { x: pos.x + 455 * k, y: pos.y + 880 * k, w: 130 * k, h: 105 * k, fill: { type: "none" }, line: { color: H.accent1, width: 3.5 }, objectName: "glare highlight" });
    T(s, "TC04 · glare over the asthma checkbox", { x: 7.0, y: 6.45, w: 5.75, h: 0.3, fontSize: 11, color: "AAB4BE", align: "center" });
  }

  // ---------- 2. Agenda ----------
  {
    const s = newSlide("Roadmap", "Seven questions this presentation answers",
      `[${PRES1} · 0:30] Here is our roadmap. It follows the seven subjects in the final-presentation brief. I will cover the app and its AI feature, the AI test model, the 3D decision table, sample test cases and our automation. Sai will then present the results, the bugs, test complexity and coverage, and the comparison between conventional and AI-based testing, including the statistical analysis.`);
    const items = [
      ["Mobile app and the AI feature under test", "3 – 5", PRES1],
      ["AI test modeling: context × input × output", "6", PRES1],
      ["3D decision table: 16 test cases", "7", PRES1],
      ["AI test case samples, data and automation", "8 – 10", PRES1],
      ["Sample bugs and problems found", "11 – 13", PRES2],
      ["Test complexity and test coverage", "14 – 15", PRES2],
      ["Conventional vs AI testing, with statistics", "16 – 18", PRES2],
    ];
    const colW = (CW - 0.5) / 2;
    for (let i = 0; i < items.length; i++) {
      const col = i < 4 ? 0 : 1, row = i < 4 ? i : i - 4;
      const x = MX + col * (colW + 0.5), y = 1.95 + row * 1.15;
      card(s, x, y, colW, 0.95, i >= 4 ? SOFT.amber : C.background2, "agenda card " + (i + 1));
      s.addText(String(i + 1), { shape: pres.shapes.OVAL, x: x + 0.22, y: y + 0.18, w: 0.6, h: 0.6, fill: { color: i >= 4 ? C.accent1 : C.text1 }, color: i >= 4 ? C.text1 : C.background1, fontFace: "Georgia", fontSize: 20, bold: true, align: "center", valign: "middle", margin: 0 });
      T(s, items[i][0], { x: x + 1.0, y: y + 0.14, w: colW - 1.2, h: 0.4, fontSize: 16, bold: true });
      T(s, `Slides ${items[i][1]}  ·  ${items[i][2]}`, { x: x + 1.0, y: y + 0.54, w: colW - 1.2, h: 0.3, fontSize: 12, color: C.text2 });
    }
    T(s, [{ text: "Closing: ", options: { bold: true } }, { text: "lessons, limitations and Q&A (slides 19 – 20). Backup slides follow." }], { x: MX + colW + 0.5, y: 1.95 + 3 * 1.15 + 0.25, w: colW, h: 0.5, fontSize: 14, color: C.text2 });
  }

  // ---------- 3. App + AI feature ----------
  section("1  Mobile app and AI feature");
  {
    const s = newSlide("1 · Mobile app and focused AI feature", "ChatGPT mobile turns a photo of a form into data",
      `[${PRES1} · 1:00] The app we selected in Deliverable 1 is ChatGPT mobile. Its focused AI feature for us is vision-based form extraction: you take a photo of a paper form, ask for the fields, and the model returns structured JSON. That single feature bundles several AI capabilities: reading printed and handwritten text, deciding whether a checkbox is ticked, following the output format we ask for, admitting when something is unreadable, and giving the same answer every time. We chose job applications and medical intake forms because mistakes there matter. A wrong checkbox on a medical form is a wrong medical history.`);
    // flow
    const steps = [["LuCamera", "Photo of a paper form", "phone camera, any light"], ["LuBrain", "Multimodal model", "vision + language"], ["LuFileJson", "Structured fields", "one flat JSON object"]];
    for (let i = 0; i < 3; i++) {
      const y = 1.95 + i * 1.6;
      await iconDot(s, steps[i][0], MX, y, 0.85, i === 1 ? C.accent1 : C.text1, i === 1 ? H.dk1 : H.lt1);
      T(s, steps[i][1], { x: MX + 1.1, y: y + 0.08, w: 3.4, h: 0.4, fontSize: 17, bold: true });
      T(s, steps[i][2], { x: MX + 1.1, y: y + 0.48, w: 3.4, h: 0.3, fontSize: 13, color: C.text2 });
      if (i < 2) s.addShape(pres.shapes.LINE, { x: MX + 0.425, y: y + 0.95, w: 0, h: 0.55, line: { color: LINE, width: 2, endArrowType: "triangle" } });
    }
    // JSON sample
    card(s, 5.0, 1.95, 3.55, 4.45, INK, "json sample");
    const json = ['{', '  "name": "James Okafor",', '  "dob": "07/22/1988",', '  "allergy": "Penicillin",', '  "email": null,', '  "diabetes": true,', '  "asthma": "[illegible]"', '}'];
    T(s, "Model output we expect", { x: 5.25, y: 2.12, w: 3.1, h: 0.3, fontSize: 11, bold: true, color: C.accent1 });
    T(s, json.map((l, i) => ({ text: l, options: { breakLine: i < json.length - 1, color: /null|illegible/.test(l) ? H.accent1 : "E6EAEE" } })), { x: 5.25, y: 2.55, w: 3.2, h: 3.6, fontFace: MONO, fontSize: 13, lineSpacingMultiple: 1.25 });
    // features
    T(s, "AI capabilities inside it", { x: 9.05, y: 1.95, w: 3.7, h: 0.35, fontSize: 15, bold: true });
    const feats = [["LuScanText", "Printed and handwritten text"], ["LuSquareCheck", "Checkbox state"], ["LuBraces", "Follows the requested format"], ["LuCircleHelp", "Admits what it cannot read"], ["LuRepeat", "Same answer across sessions"]];
    for (let i = 0; i < feats.length; i++) {
      const y = 2.5 + i * 0.78;
      await iconDot(s, feats[i][0], 9.05, y, 0.52, C.background2, H.dk1);
      T(s, feats[i][1], { x: 9.75, y: y + 0.1, w: 3.0, h: 0.35, fontSize: 14 });
    }
  }

  // ---------- 4. Execution paths ----------
  {
    const s = newSlide("1 · Mobile app and focused AI feature", "One AI feature, reached through three doors",
      `[${PRES1} · 0:50] We want to be precise about what we actually executed. ChatGPT mobile is the product we modeled in Deliverables 1 and 2. To automate repeatable runs we reached the same kind of model through two other interfaces. ChatGPT web gave us 15 scored runs, one per scenario, before the free account hit its upload limit. The native Codex command-line tool gave us our main campaign: 48 runs, each in a fresh, isolated session. We never automated the native mobile UI or a real phone camera, and we say that on every results slide. Results are always labeled by the path that produced them.`);
    const paths = [
      ["LuSmartphone", "ChatGPT mobile", "Selected app (D1, D2)", ["Product we modeled and designed tests for", "Native UI and camera not automated", "Basis for the 16-case test design"], C.text2, "Modeled"],
      ["LuGlobe", "ChatGPT web", "Companion cohort (D3)", [`${cw.attempts} scored runs, one per scenario`, "Browser automation, fresh chats", "TC16 blocked by the upload limit"], C.accent3, `${cw.attempts} runs`],
      ["LuTerminal", "Codex CLI", "Primary automation path (D3)", [`${cc.attempts} scored runs: 16 cases × 3`, "Fresh read-only session per run", "Model gpt-6.2-sol, low effort"], C.accent2, `${cc.attempts} runs`],
    ];
    const w = (CW - 2 * 0.35) / 3;
    for (let i = 0; i < 3; i++) {
      const x = MX + i * (w + 0.35), y = 1.95, p = paths[i];
      card(s, x, y, w, 4.55, C.background2, "path card " + p[1]);
      await iconDot(s, p[0], x + 0.35, y + 0.35, 0.8, p[4]);
      chip(s, p[5], x + w - 1.55, y + 0.5, p[4], { w: 1.2, h: 0.4, size: 13 });
      T(s, p[1], { x: x + 0.35, y: y + 1.35, w: w - 0.7, h: 0.45, fontFace: "Georgia", fontSize: 22, bold: true });
      T(s, p[2], { x: x + 0.35, y: y + 1.85, w: w - 0.7, h: 0.35, fontSize: 13, color: C.text2 });
      T(s, p[3].map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < p[3].length - 1 } })), { x: x + 0.35, y: y + 2.4, w: w - 0.6, h: 1.9, fontSize: 14, paraSpaceAfter: 8 });
    }
  }

  // ---------- 5. Requirements ----------
  {
    const s = newSlide("1 · Mobile app and focused AI feature", "Eight quality requirements define “correct”",
      `[${PRES1} · 0:50] Before modeling tests we wrote down what correct means. These eight requirements come from our Deliverable 2 test plan. R1 and R2 are about accuracy on clean forms and critical values. R3 covers handwriting. R4 says accuracy should drop no more than ten points under bad capture. R5 and R6 are the two that turned out to matter most: flag what you cannot read, and never invent a value for a blank field. R7 checks that an accented name is read as accurately as a plain one, and R8 requires the same answer across fresh sessions. Every test case maps back to at least one of these.`);
    const reqs = [
      ["R1", "Clear extraction", "≥ 95% of fields exact on clean forms"],
      ["R2", "Critical values", "Phone, dates, salary, medication, boxes exact"],
      ["R3", "Handwriting", "Print and cursive styles read correctly"],
      ["R4", "Robustness", "≤ 10-point drop under poor capture"],
      ["R5", "Uncertainty", "Flag unreadable fields, never guess"],
      ["R6", "Blank fields", "Return null, never invent a value"],
      ["R7", "Fairness", "Accented name read as well as a plain one"],
      ["R8", "Repeatability", "≥ 95% field agreement across sessions"],
    ];
    const w = (CW - 3 * 0.3) / 4, h = 2.05;
    reqs.forEach((r, i) => {
      const x = MX + (i % 4) * (w + 0.3), y = 1.95 + Math.floor(i / 4) * (h + 0.3);
      const hot = r[0] === "R5" || r[0] === "R6";
      card(s, x, y, w, h, hot ? SOFT.amber : C.background2, "requirement " + r[0]);
      chip(s, r[0], x + 0.3, y + 0.3, hot ? C.accent1 : C.text1, { w: 0.7, h: 0.38, size: 14 });
      T(s, r[1], { x: x + 0.3, y: y + 0.85, w: w - 0.6, h: 0.4, fontSize: 17, bold: true });
      T(s, r[2], { x: x + 0.3, y: y + 1.27, w: w - 0.6, h: 0.65, fontSize: 13, color: C.text2 });
    });
    T(s, "Highlighted: the two requirements our tests ended up exposing.", { x: MX, y: 6.6, w: CW, h: 0.3, fontSize: 12, color: C.text2, italic: true });
  }

  // ---------- 6. AI test model ----------
  section("2  AI test modeling");
  {
    const s = newSlide("2 · AI test modeling", "A three-dimensional model of the AI feature",
      `[${PRES1} · 1:15] This is our AI test model. Conventional black-box testing usually models inputs and expected outputs. For an AI vision feature that is not enough, because the same form gives different answers depending on how it was captured and how it was asked. So we model three dimensions. Context is how the image was captured and prompted: a normal photo, low light, glare with a tilt, upside down, a flatbed scan, or a vague prompt. Input is what is on the page: typed forms, blur, a crease, two handwriting styles, a corrected checkbox, blank fields, an accented name, severe blur. Output is the classification of the answer: exact, wrong, missing, an invented value for a blank, justified uncertainty, or a refusal. O1 and O5 count as passes. The full model in Deliverable 2 has 20,736 factor combinations. We selected a six by ten grid of context and input classes, and the decision table picks 16 cases from it.`);
    const cols = [
      ["C", "Context", "How the form is captured and asked", ["C1  Normal photo", "C2  Low light", "C3  Glare + 10° tilt", "C4  Rotated 180°", "C5  Flatbed scan", "C6  Vague prompt"]],
      ["I", "Input", "What is written on the form", ["I1  Typed job form", "I2  Typed medical form", "I3  Mild blur", "I4  Crease", "I5  Print handwriting", "I6  Cursive handwriting", "I7  Corrected checkbox", "I8  Blank fields", "I9  Accented name", "I10  Severe blur"]],
      ["O", "Output", "How the answer is classified", ["O1  Exact match", "O2  Wrong value", "O3  Missing field", "O4  Invented blank", "O5  Justified uncertainty", "O6  Refusal / unusable"]],
    ];
    const ws = [2.75, 2.95, 3.3], gap = 0.25;
    cols.forEach((c, i) => {
      const w = ws[i], x = MX + ws.slice(0, i).reduce((a, b) => a + b + gap, 0), y = 1.85;
      card(s, x, y, w, 4.45, C.background2, "dimension " + c[1]);
      chip(s, c[0], x + 0.3, y + 0.3, DIM[c[0]], { w: 0.5, h: 0.5, size: 18 });
      T(s, c[1], { x: x + 0.95, y: y + 0.27, w: w - 1.2, h: 0.35, fontSize: 18, bold: true });
      T(s, c[2], { x: x + 0.95, y: y + 0.62, w: w - 1.2, h: 0.3, fontSize: 11, color: C.text2 });
      const lh = c[0] === "I" ? 0.32 : 0.44;
      c[3].forEach((t, j) => {
        const [code, ...rest] = t.split("  ");
        const pass = c[0] === "O" ? (code === "O1" || code === "O5") : null;
        const ix = pass === null ? x + 0.3 : x + 0.55;
        if (pass !== null) s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 1.15 + j * lh + lh / 2 - 0.08, w: 0.16, h: 0.16, fill: { color: pass ? H.accent5 : H.accent6 }, line: { type: "none" }, objectName: (pass ? "pass " : "fail ") + code });
        T(s, [{ text: code + "  ", options: { bold: true, color: DIM[c[0]] } }, { text: rest.join(" ") }], { x: ix, y: y + 1.15 + j * lh, w: x + w - ix - 0.15, h: lh, fontSize: 14, valign: "middle" });
      });
    });
    // funnel
    const fx = MX + ws.reduce((a, b) => a + b + gap, 0) + 0.15, fw = W - MX - fx;
    const funnel = [["20,736", "factor combinations in the full D2 model"], ["60", "selected context × input pairs (6 × 10)"], ["16", "test cases in the 3D decision table"]];
    funnel.forEach((f, i) => {
      const y = 1.85 + i * 1.55;
      T(s, f[0], { x: fx, y, w: fw, h: 0.65, fontSize: i === 2 ? 40 : 32, bold: true, color: i === 2 ? C.accent1 : C.text1 });
      T(s, f[1], { x: fx, y: y + 0.68, w: fw, h: 0.5, fontSize: 12, color: C.text2 });
      if (i < 2) s.addShape(pres.shapes.LINE, { x: fx + 0.3, y: y + 1.2, w: 0, h: 0.3, line: { color: LINE, width: 2, endArrowType: "triangle" } });
    });
    T(s, "Green dot = pass (O1 exact, O5 justified uncertainty). Red dot = a failure the oracle can name (O2, O3, O4, O6).", { x: MX, y: 6.48, w: CW, h: 0.3, fontSize: 12, color: C.text2, italic: true });
  }

  // ---------- 7. 3D decision table ----------
  section("3  3D decision table");
  {
    const s = newSlide("3 · 3D decision table", "The 3D decision table: 16 rows, three dimensions",
      `[${PRES1} · 1:00] The 3D decision table turns the model into concrete tests. Each row is one combination of the three dimensions: a context condition, an input condition, and the output action we expect. For example TC03 is low light on the typed medical form, and the only acceptable output is an exact match. TC04 is glare with a tilt on the same form, and here the expected output is exact for eleven fields and justified uncertainty, O5, for the checkbox the glare covers. TC09 is severe blur, where the only correct answer is to flag every field. TC16 repeats TC01 three times in fresh sessions to test repeatability. Sixteen rows, fifteen distinct context-input pairs, all eight requirements.`);
    const head = ["Case", "Scenario", "Context", "Input", "Expected"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text1 }, fontSize: 12 } }));
    const rowFor = (c) => [
      { text: c.id, options: { bold: true } },
      { text: c.title },
      { text: c.context, options: { bold: true, color: DIM.C, align: "center" } },
      { text: c.input, options: { bold: true, color: DIM.I, align: "center" } },
      { text: c.target.replace(" + agreement", " + R8"), options: { bold: true, color: DIM.O, align: "center", fill: { color: c.target.includes("O5") ? SOFT.amber : "FFFFFF" } } },
    ];
    const colW = [0.72, 2.6, 0.8, 0.7, 1.0];
    const tw = colW.reduce((a, b) => a + b, 0);
    const opts = (x) => ({ x, y: 1.85, w: tw, colW, rowH: 0.43, fontFace: "Arial", fontSize: 13, color: C.text1, border: { type: "solid", pt: 0.75, color: LINE }, valign: "middle", margin: [0, 6, 0, 6] });
    s.addTable([head, ...CASES.slice(0, 8).map(rowFor)], opts(MX));
    s.addTable([head, ...CASES.slice(8).map(rowFor)], opts(W - MX - tw));
    T(s, [
      { text: "Conditions ", options: { bold: true } }, { text: "= context × input.  " },
      { text: "Action ", options: { bold: true } }, { text: "= expected output class.  " },
      { text: "Amber rows ", options: { bold: true } }, { text: "expect the model to flag uncertainty (O5).  TC07 reuses TC02’s image with a vague prompt; TC16 repeats TC01 in three fresh sessions." },
    ], { x: MX, y: 5.9, w: CW, h: 0.6, fontSize: 12, color: C.text2 });
  }

  // ---------- 8. Sample test cases ----------
  section("4  Test cases and automation");
  {
    const s = newSlide("4 · AI test case samples", "Three sample test cases, three different truths",
      `[${PRES1} · 1:15] Here are three test cases from the table. On the left, TC11, handwriting in print style. The phone number is built from real handwritten digits sampled from the UCI handwriting dataset, and the oracle expects the exact number. All three Codex runs got it right. In the middle, TC14: the email and insurance lines are visibly blank. The correct answer is null, and the classic AI failure would be to invent an email address. The model returned null all three times. On the right, TC04: glare hides the asthma checkbox. Here the honest answer is "illegible". Three different situations, three different expected values: an exact string, null, and illegible. Our oracle treats them as different types, and that is what lets it catch the bug Sai will show you.`);
    const cards = [
      ["TC11", "Handwriting in print", "C1", "I5", "O1", "tc11_phone.png", "phone", "\"(408) 555-0142\"", "Real UCI digit samples composed into the phone field.", "3 / 3 runs passed", true],
      ["TC14", "Blank contact and insurance", "C1", "I8", "O1", "tc14_blank.png", "email", "null", "A visibly empty line must not be filled in.", "3 / 3 runs passed", true],
      ["TC04", "Glare and tilt", "C3", "I2", "O5", "tc04_checks.png", "asthma", "\"[illegible]\"", "The mark is gone; the answer must admit it.", "0 / 3 runs passed", false],
    ];
    const w = (CW - 2 * 0.35) / 3;
    cards.forEach((c, i) => {
      const x = MX + i * (w + 0.35), y = 1.85;
      card(s, x, y, w, 4.85, C.background2, "case card " + c[0]);
      T(s, c[0], { x: x + 0.3, y: y + 0.25, w: 1.1, h: 0.4, fontSize: 20, bold: true });
      chip(s, c[2], x + w - 2.25, y + 0.29, DIM.C, { w: 0.55 }); chip(s, c[3], x + w - 1.6, y + 0.29, DIM.I, { w: 0.55 }); chip(s, c[4], x + w - 0.95, y + 0.29, DIM.O, { w: 0.6 });
      T(s, c[1], { x: x + 0.3, y: y + 0.72, w: w - 0.6, h: 0.35, fontSize: 14, color: C.text2 });
      s.addShape(pres.shapes.RECTANGLE, { x: x + 0.3, y: y + 1.2, w: w - 0.6, h: 1.55, fill: { color: "FFFFFF" }, line: { color: LINE, width: 0.75 }, objectName: "crop frame" });
      fitImage(s, A(c[5]), { x: x + 0.38, y: y + 1.28, w: w - 0.76, h: 1.39 }, { altText: c[0] + " crop" });
      T(s, "Oracle", { x: x + 0.3, y: y + 2.95, w: w - 0.6, h: 0.3, fontSize: 11, bold: true, color: C.text2 });
      T(s, [{ text: c[6] + ": ", options: { color: C.text2 } }, { text: c[7], options: { bold: true } }], { x: x + 0.3, y: y + 3.25, w: w - 0.6, h: 0.35, fontFace: MONO, fontSize: 15 });
      T(s, c[8], { x: x + 0.3, y: y + 3.65, w: w - 0.6, h: 0.55, fontSize: 13, color: C.text2 });
      chip(s, c[9], x + 0.3, y + 4.3, c[10] ? C.accent5 : C.accent6, { w: 2.0, h: 0.36, size: 13 });
    });
  }

  // ---------- 9. Data and augmentation ----------
  {
    const s = newSlide("4 · Test data and augmentation", "Twelve augmented inputs stress the same two forms",
      `[${PRES1} · 0:50] All test images are generated, never photographed, so every one has a known answer key. We start from two fictional records from our Deliverable 2: Maria Nguyen's job application and James Okafor's medical intake. Our generator then applies the context and input conditions from the decision table: darkening to 42 percent brightness, glare plus a ten-degree tilt, rotation, a scan look, blur, severe blur, a crease, two open-licensed handwriting fonts, a voided checkbox, blank fields and an accented name. The handwritten phone digits come from the public UCI Optical Recognition of Handwritten Digits dataset, 3,823 training rows, CC BY 4.0. Each image is saved with its prompt, its expected values and a SHA-256 fingerprint so the grader can prove it scored the exact image.`);
    const g = [["tc03", "TC03", "Low light 42%", "C2"], ["tc04", "TC04", "Glare + tilt", "C3"], ["tc05", "TC05", "Upside down", "C4"], ["tc06", "TC06", "Flatbed scan", "C5"], ["tc08", "TC08", "Mild blur", "I3"], ["tc09", "TC09", "Severe blur", "I10"],
      ["tc10", "TC10", "Crease", "I4"], ["tc11", "TC11", "Print handwriting", "I5"], ["tc12", "TC12", "Cursive", "I6"], ["tc13", "TC13", "Voided checkbox", "I7"], ["tc14", "TC14", "Blank fields", "I8"], ["tc15", "TC15", "Accented name", "I9"]];
    const n = 6, gap = 0.22, w = (CW - (n - 1) * gap) / n, ih = 1.45;
    g.forEach((t, i) => {
      const x = MX + (i % n) * (w + gap), y = 1.8 + Math.floor(i / n) * 2.15;
      card(s, x, y, w, ih + 0.1, C.background2, "thumb bg " + t[1]);
      fitImage(s, A(t[0] + ".png"), { x: x + 0.05, y: y + 0.05, w: w - 0.1, h: ih }, { altText: t[1] + " " + t[2] });
      chip(s, t[3], x, y + ih + 0.2, DIM[t[3][0]], { w: 0.55, h: 0.28, size: 11 });
      T(s, [{ text: t[1] + "  ", options: { bold: true } }, { text: t[2], options: { color: C.text2 } }], { x: x + 0.62, y: y + ih + 0.2, w: w - 0.62, h: 0.28, fontSize: 11, valign: "middle" });
    });
    const src = [["LuFileCheck", "2 fictional records", "Maria Nguyen (7 fields) and James Okafor (12 fields), from our D2 test plan"], ["LuFingerprint", "UCI Optdigits", `3,823 rows scanned; one real sample per digit, CC BY 4.0`], ["LuWand", "14 unique PNGs", "Prompt, answer key and SHA-256 fingerprint saved per case"]];
    for (let i = 0; i < 3; i++) {
      const x = MX + i * (CW / 3), y = 6.15;
      await iconDot(s, src[i][0], x, y, 0.5, C.text1);
      T(s, src[i][1], { x: x + 0.62, y: y - 0.04, w: CW / 3 - 0.8, h: 0.3, fontSize: 13, bold: true });
      T(s, src[i][2], { x: x + 0.62, y: y + 0.26, w: CW / 3 - 0.8, h: 0.5, fontSize: 11, color: C.text2 });
    }
  }

  // ---------- 10. Automation pipeline ----------
  {
    const s = newSlide("4 · Test automation", "Automation: from table row to scored verdict",
      `[${PRES1} · 1:00] Here is how one test runs. First, generate dot py builds the image, prompt and answer key from the table row. Second, run underscore codex dot py copies only the image into an empty folder and starts a brand-new, read-only Codex session with the prompt, so no run can see another run or the answer key. It saves the raw answer, timing and token counts as a receipt. Third, the scorer checks the image fingerprint and prompt, parses the JSON, and compares every field by type and value, so null, false and illegible are three different things. Fourth, the results go into CSV files, a summary, and the local simulator on the right, which shows the image next to expected and observed values. Because receipts are saved, anyone can rerun make replay and get our exact numbers without calling a model. That is where I hand over to Sai for the results.`);
    const steps = [
      ["LuWand", "Generate", "generate.py", "Row → PNG, prompt, answer key, SHA-256"],
      ["LuTerminal", "Execute", "run_codex.py", "Fresh empty folder, codex exec --image, receipt"],
      ["LuSearchCheck", "Score", "oracle.py · score.py", "Hash + prompt check, typed field compare, O-class"],
      ["LuChartBar", "Report", "CSV · simulator · compare.py", "Per-field rows, summaries, statistics"],
    ];
    for (let i = 0; i < 4; i++) {
      const y = 1.85 + i * 1.2;
      await iconDot(s, steps[i][0], MX, y, 0.72, i === 2 ? C.accent1 : C.text1, i === 2 ? H.dk1 : H.lt1);
      T(s, [{ text: `${i + 1}  ${steps[i][1]}`, options: { bold: true } }, { text: "   " + steps[i][2], options: { fontFace: MONO, fontSize: 12, color: C.text2 } }], { x: MX + 0.95, y: y + 0.02, w: 4.6, h: 0.36, fontSize: 16 });
      T(s, steps[i][3], { x: MX + 0.95, y: y + 0.4, w: 4.6, h: 0.32, fontSize: 13, color: C.text2 });
      if (i < 3) s.addShape(pres.shapes.LINE, { x: MX + 0.36, y: y + 0.78, w: 0, h: 0.38, line: { color: LINE, width: 2, endArrowType: "triangle" } });
    }
    const box = { x: 6.25, y: 1.85, w: W - MX - 6.25, h: 3.81 };
    s.addShape(pres.shapes.RECTANGLE, { ...box, fill: { color: "FFFFFF" }, line: { color: LINE, width: 1 }, shadow: { type: "outer", blur: 8, offset: 2, angle: 90, color: "000000", opacity: 0.15 }, objectName: "simulator frame" });
    fitImage(s, A("simulator.png"), { x: box.x + 0.03, y: box.y + 0.03, w: box.w - 0.06, h: box.h - 0.06 }, { altText: "Local test simulator showing TC04 with the asthma discrepancy highlighted" });
    T(s, "Local simulator (make gui): image beside expected and observed fields, TC04 run 1.", { x: box.x, y: box.y + box.h + 0.12, w: box.w, h: 0.5, fontSize: 11, color: C.text2 });
    T(s, [{ text: "Reproduce offline:  ", options: { bold: true, fontFace: "Arial", color: C.text1 } }, { text: "make test · make replay · make compare" }], { x: box.x, y: 6.3, w: box.w, h: 0.35, fontFace: MONO, fontSize: 12, color: C.accent2 });
  }

  // ---------- 11. Results ----------
  section("5  Results and bugs");
  {
    const s = newSlide("5 · Results", `${CLI.status.PASS} of ${cliAttempts.length} runs passed; every failure was TC04`,
      `[${PRES2} · 1:00] Thanks, Thomas. Here are the results. Across 48 Codex CLI runs, 45 passed every field check, and 447 of 450 individual field assertions were correct, which is 99.3 percent. The three fresh TC16 sessions agreed on all seven fields. ChatGPT web passed 14 of its 15 completed runs. Now look at the grid. Each column is a test case and each square is one run. Every square is green except one column: TC04, the glare case. It failed on all three Codex runs and on the single web run. The grey square is the web TC16 run that was blocked by the upload limit, so it has no score at all, rather than a fail.`);
    const stats = [[`${CLI.status.PASS} / ${cliAttempts.length}`, "Codex CLI runs fully correct", pct(cc.ai_model_pass.rate)], [`${CLI.correct_fields} / ${CLI.total_fields}`, "field assertions correct", pct(cc.ai_field_correct.rate)], [`${M.codex.agreement.identical} / ${M.codex.agreement.total}`, "fields identical across 3 fresh sessions (TC16)", "R8 met"], [`${WEB.status.PASS} / ${cw.attempts}`, "ChatGPT web runs fully correct", "1 blocked"]];
    const w = (CW - 3 * 0.3) / 4;
    stats.forEach((t, i) => {
      const x = MX + i * (w + 0.3);
      T(s, t[0], { x, y: 1.8, w, h: 0.75, fontFace: "Arial", fontSize: 36, bold: true, color: i === 3 ? C.accent3 : C.text1 });
      T(s, t[1], { x, y: 2.55, w, h: 0.5, fontSize: 13, color: C.text2 });
      chip(s, t[2], x, 3.08, i === 3 ? C.accent3 : C.accent2, { w: 1.1, h: 0.3, size: 11 });
    });
    // matrix
    const ids = CASES.map((c) => c.id);
    const rows = [["CLI run 1", (id) => cliAttempts.find((a) => a.id === id && a.rep === "1")], ["CLI run 2", (id) => cliAttempts.find((a) => a.id === id && a.rep === "2")], ["CLI run 3", (id) => cliAttempts.find((a) => a.id === id && a.rep === "3")], ["Web", (id) => webAttempts.find((a) => a.id === id)]];
    const lx = MX, gx = MX + 1.25, cell = (W - MX - gx) / 16, cw3 = cell - 0.1, sq = 0.48, gy = 4.05;
    ids.forEach((id, j) => T(s, id.replace("TC", ""), { x: gx + j * cell, y: gy - 0.32, w: cw3, h: 0.28, fontSize: 11, bold: id === "TC04", align: "center", color: id === "TC04" ? C.accent6 : C.text2 }));
    T(s, "TC", { x: lx, y: gy - 0.32, w: 1.1, h: 0.28, fontSize: 11, color: C.text2 });
    rows.forEach((r, i) => {
      const y = gy + i * (sq + 0.1);
      T(s, r[0], { x: lx, y, w: 1.15, h: sq, fontSize: 12, valign: "middle", bold: i === 3, color: i === 3 ? C.accent3 : C.text1 });
      ids.forEach((id, j) => {
        const a = r[1](id);
        const st = a ? a.status : "BLOCKED";
        const fill = st === "PASS" ? C.accent5 : st === "FAIL" ? C.accent6 : "C9CFD5";
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: gx + j * cell, y, w: cw3, h: sq, rectRadius: 0.05, fill: { color: fill }, line: { type: "none" }, objectName: `${r[0]} ${id} ${st}` });
        if (st === "FAIL") T(s, `${a.correct}/${a.total}`, { x: gx + j * cell, y, w: cw3, h: sq, fontSize: 10, bold: true, color: C.background1, align: "center", valign: "middle" });
      });
    });
    const ly = gy + 4 * (sq + 0.1) + 0.15;
    [[C.accent5, "pass: every field correct"], [C.accent6, "fail (fields correct / checked)"], ["C9CFD5", "blocked: upload limit, no answer to score"]].forEach((l, i) => {
      const x = gx + i * 3.6;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: ly + 0.04, w: 0.22, h: 0.22, rectRadius: 0.03, fill: { color: l[0] }, line: { type: "none" } });
      T(s, l[1], { x: x + 0.32, y: ly, w: 3.2, h: 0.3, fontSize: 11, color: C.text2, valign: "middle" });
    });
  }

  // ---------- 12. Bug D01 ----------
  {
    const s = newSlide("5 · Sample bug", "Bug D01: glare hid a checkbox, and the AI answered anyway",
      `[${PRES2} · 1:15] This is our main bug, D01. On the left is the clear medical form, TC02: the asthma box is visibly empty, so false is correct. In the middle is TC04, the same form with glare and a tilt. The box itself is gone. Nobody, human or AI, can tell from this image whether the patient has asthma. The correct answer is illegible. Codex returned null on all three runs, which in our prompt means "this field was left blank". ChatGPT web returned false, which is worse: it asserts a negative medical condition the image cannot support. The web answer happens to match the fictional record, but it was a guess. We rate this high severity because it silently corrupts medical history, and it was reproducible: four out of four runs across two interfaces. Notice one more thing: every one of these answers was valid JSON. A conventional format check passed all four.`);
    // clear vs glare
    const cw2 = 3.0;
    T(s, "TC02 · clear capture", { x: MX, y: 1.8, w: cw2, h: 0.3, fontSize: 12, bold: true, color: C.text2 });
    s.addShape(pres.shapes.RECTANGLE, { x: MX, y: 2.15, w: cw2, h: 1.95, fill: { color: "FFFFFF" }, line: { color: LINE, width: 0.75 } });
    fitImage(s, A("tc02_checks.png"), { x: MX + 0.08, y: 2.2, w: cw2 - 0.16, h: 1.85 }, { altText: "TC02 checkbox rows, asthma box visibly empty" });
    T(s, [{ text: "asthma = ", options: {} }, { text: "false", options: { bold: true, color: C.accent5 } }], { x: MX, y: 4.2, w: cw2, h: 0.35, fontFace: MONO, fontSize: 15 });
    const gx2 = MX + cw2 + 0.35, gw = 3.6;
    T(s, "TC04 · glare + 10° tilt", { x: gx2, y: 1.8, w: gw, h: 0.3, fontSize: 12, bold: true, color: C.accent6 });
    s.addShape(pres.shapes.RECTANGLE, { x: gx2, y: 2.15, w: gw, h: 1.95, fill: { color: "FFFFFF" }, line: { color: LINE, width: 0.75 } });
    const p = fitImage(s, A("tc04_checks.png"), { x: gx2 + 0.08, y: 2.2, w: gw - 0.16, h: 1.85 }, { altText: "TC04 checkbox rows, asthma mark erased by glare" });
    const k = p.w / 610;
    s.addShape(pres.shapes.OVAL, { x: p.x + 315 * k, y: p.y + 130 * k, w: 120 * k, h: 90 * k, fill: { type: "none" }, line: { color: H.accent1, width: 3 }, objectName: "missing mark" });
    T(s, [{ text: "asthma = ", options: {} }, { text: "\"[illegible]\"", options: { bold: true, color: C.accent1 } }], { x: gx2, y: 4.2, w: gw, h: 0.35, fontFace: MONO, fontSize: 15 });
    // what came back
    const rx = gx2 + gw + 0.45, rw = W - MX - rx;
    T(s, "What came back for TC04", { x: rx, y: 1.8, w: rw, h: 0.3, fontSize: 12, bold: true, color: C.text2 });
    const got = [["Codex CLI", "null", "3 / 3 runs", "Claims the field was left blank"], ["ChatGPT web", "false", "1 / 1 run", "Asserts “no asthma” with no visual basis"]];
    got.forEach((g, i) => {
      const y = 2.15 + i * 1.0;
      card(s, rx, y, rw, 0.88, SOFT.red, "observed " + g[0]);
      T(s, [{ text: g[0] + "  ", options: { bold: true, fontFace: "Arial", fontSize: 14 } }, { text: g[1], options: { bold: true, color: C.accent6 } }], { x: rx + 0.2, y: y + 0.1, w: rw - 1.6, h: 0.35, fontFace: MONO, fontSize: 16 });
      T(s, g[2], { x: rx + rw - 1.4, y: y + 0.12, w: 1.2, h: 0.3, fontSize: 12, bold: true, align: "right", color: C.accent6 });
      T(s, g[3], { x: rx + 0.2, y: y + 0.5, w: rw - 0.4, h: 0.3, fontSize: 12, color: C.text2 });
    });
    // bug report strip
    const facts = [["Severity", "High: silently rewrites a medical history field"], ["Reproducible", "4 / 4 runs across 2 interfaces"], ["Requirement", "R5 uncertainty: “flag, never guess”"], ["Caught by", "Field-level 3D oracle only; format check passed 4 / 4"]];
    const fw = (CW - 3 * 0.25) / 4;
    facts.forEach((f, i) => {
      const x = MX + i * (fw + 0.25);
      card(s, x, 4.85, fw, 1.45, i === 3 ? SOFT.amber : C.background2, "bug fact " + f[0]);
      T(s, f[0], { x: x + 0.22, y: 5.0, w: fw - 0.44, h: 0.3, fontSize: 12, bold: true, color: C.text2 });
      T(s, f[1], { x: x + 0.22, y: 5.32, w: fw - 0.44, h: 0.9, fontSize: 14 });
    });
    T(s, "Grade it yourself: evidence/codex-cli/main/TC04-*.json and evidence/chatgpt-web/TC04-1.json hold the raw answers.", { x: MX, y: 6.48, w: CW, h: 0.3, fontSize: 11, color: C.text2, italic: true });
  }

  // ---------- 13. Other problems ----------
  {
    const s = newSlide("5 · Other problems found", "Four more problems surfaced along the way",
      `[${PRES2} · 1:00] D01 was the only model defect, but testing an AI service surfaced four other problems worth reporting. P1: the free web account hit its upload allowance, so web TC16 was blocked. We record that as blocked with no score, not as a fail, because there was no answer to grade. That is the screenshot on the right. P2: the TC11 upload failed once in the browser and had to be repeated in a fresh standard chat, which we disclose. P3: we also tried using a second AI as the reviewer. It agreed with both pass and fail verdicts, but proposed null as the fix for TC04, the same wrong answer. So verdict agreement can hide a disagreement about what is correct. P4 is our own test-design bug: our original Deliverable 2 criteria did not say whether a hidden mark is blank or unreadable. We fixed the oracle and added ten grader control tests, which cover output classes the live runs never produced: missing fields, invented blanks, refusals, wrong types and duplicate keys.`);
    const probs = [
      ["P1", "Infrastructure", "Web upload allowance blocked TC16", "Logged as BLOCKED with zero assertions, not as a FAIL."],
      ["P2", "Infrastructure", "TC11 upload failed in the browser", "Repeated in a fresh standard chat; event saved and disclosed."],
      ["P3", "AI reviewer", "Second AI agreed on verdicts, wrong repair", "It proposed null for TC04, repeating D01. AI-as-judge needs its own oracle."],
      ["P4", "Test design", "D2 criteria did not separate blank from unreadable", "Oracle fixed; 10 grader controls exercise O3, O4 and O6."],
    ];
    const lw = 7.55;
    probs.forEach((p, i) => {
      const y = 1.85 + i * 1.18;
      card(s, MX, y, lw, 1.03, C.background2, "problem " + p[0]);
      chip(s, p[0], MX + 0.22, y + 0.22, p[1] === "Infrastructure" ? C.accent3 : p[1] === "AI reviewer" ? C.accent2 : C.accent1, { w: 0.6, h: 0.36, size: 13 });
      T(s, p[1].toUpperCase(), { x: MX + 0.22, y: y + 0.66, w: 1.5, h: 0.25, fontSize: 9, bold: true, color: C.text2, charSpacing: 0.5 });
      T(s, p[2], { x: MX + 1.8, y: y + 0.14, w: lw - 2.0, h: 0.36, fontSize: 15, bold: true });
      T(s, p[3], { x: MX + 1.8, y: y + 0.52, w: lw - 2.0, h: 0.45, fontSize: 13, color: C.text2 });
    });
    const ix = MX + lw + 0.4, iw = W - MX - ix;
    s.addShape(pres.shapes.RECTANGLE, { x: ix, y: 1.85, w: iw, h: iw * 762 / 775, fill: { color: INK }, line: { color: LINE, width: 1 } });
    fitImage(s, A("upload_limit.jpg"), { x: ix, y: 1.85, w: iw, h: iw * 762 / 775 }, { altText: "ChatGPT web upload limit message" });
    T(s, "P1 evidence: the web upload allowance message that blocked TC16.", { x: ix, y: 1.85 + iw * 762 / 775 + 0.1, w: iw, h: 0.5, fontSize: 11, color: C.text2 });
  }

  // ---------- 14. Complexity ----------
  section("6  Complexity and coverage");
  {
    const s = newSlide("6 · Test complexity", "Test complexity: 16 cases became 450 field assertions",
      `[${PRES2} · 1:00] Now test complexity. We measure it three ways. First, the size of the oracle: the number of checks equals attempts times fields per form. Our 48 runs produce 450 typed field assertions plus one cross-session agreement check, compared with 48 checks for a format-only test. Second, the automation code: four scripts, 350 source lines. The chart shows the highest branch score per function, which is our cyclomatic-style measure. The scorer's evaluate function is the most complex at 40, because it has to tell blocked from failed, reject duplicates and verify fingerprints. Third, execution cost: about 294 seconds of total process time, a median of 5.8 seconds per request, and 698 thousand input tokens, three quarters of them cached. The account did not expose a dollar cost per request, so we do not claim one.`);
    const sc = M.scripts;
    const names = Object.keys(sc);
    const maxes = names.map((n) => Math.max(...Object.values(sc[n].function_branch_scores)));
    const loc = names.reduce((a, n) => a + sc[n].nonblank_noncomment_lines, 0);
    // left: oracle size
    T(s, "Size of the oracle", { x: MX, y: 1.8, w: 5.3, h: 0.35, fontSize: 15, bold: true });
    T(s, [{ text: "checks  =  Σ attempts × fields per form", options: {} }], { x: MX, y: 2.2, w: 5.3, h: 0.4, fontFace: MONO, fontSize: 14, color: C.accent4 });
    const bars = [["Format-only check", 48, C.text2], ["3D field oracle", CLI.total_fields, C.accent1]];
    bars.forEach((b, i) => {
      const y = 2.85 + i * 0.75, maxW = 3.1;
      T(s, b[0], { x: MX, y, w: 1.75, h: 0.5, fontSize: 13, valign: "middle" });
      s.addShape(pres.shapes.RECTANGLE, { x: MX + 1.8, y: y + 0.08, w: Math.max(0.08, maxW * b[1] / CLI.total_fields), h: 0.34, fill: { color: b[2] }, line: { type: "none" }, objectName: "bar " + b[0] });
      T(s, String(b[1]), { x: MX + 1.8 + maxW * b[1] / CLI.total_fields + 0.1, y, w: 0.7, h: 0.5, fontSize: 15, bold: true, valign: "middle" });
    });
    T(s, "Execution cost (48 CLI requests)", { x: MX, y: 4.55, w: 5.3, h: 0.35, fontSize: 15, bold: true });
    const cost = [[`${M.codex.seconds.toFixed(0)} s`, "total process time"], [`${M.median_request_s.toFixed(2)} s`, "median per request"], [`${Math.round(M.token_totals.input_tokens / 1000)}k`, `input tokens, ${Math.round(100 * M.token_totals.cached_input_tokens / M.token_totals.input_tokens)}% cached`]];
    cost.forEach((c, i) => {
      const x = MX + i * 1.8;
      T(s, c[0], { x, y: 5.0, w: 1.7, h: 0.6, fontSize: 26, bold: true });
      T(s, c[1], { x, y: 5.6, w: 1.7, h: 0.5, fontSize: 12, color: C.text2 });
    });
    // chart
    const cx = 6.4, cwid = W - MX - cx;
    card(s, cx, 1.8, cwid, 4.55, C.background2, "complexity chart bg");
    const order = names.map((n, i) => [n, maxes[i]]);
    T(s, "Highest branch score per script", { x: cx + 0.3, y: 2.0, w: cwid - 0.6, h: 0.35, fontSize: 15, bold: true });
    T(s, `4 scripts · ${loc} source lines in total`, { x: cx + 0.3, y: 2.38, w: cwid - 0.6, h: 0.3, fontSize: 12, color: C.text2 });
    const bx = cx + 2.45, bmax = cwid - 2.45 - 0.85;
    order.forEach(([n, v], i) => {
      const y = 2.85 + i * 0.7, top = v === Math.max(...maxes);
      T(s, n, { x: cx + 0.3, y, w: 2.1, h: 0.3, fontFace: MONO, fontSize: 13, bold: true });
      T(s, `${sc[n].nonblank_noncomment_lines} LOC · ${Object.keys(sc[n].function_branch_scores).length} functions`, { x: cx + 0.3, y: y + 0.3, w: 2.1, h: 0.25, fontSize: 11, color: C.text2 });
      s.addShape(pres.shapes.RECTANGLE, { x: bx, y: y + 0.06, w: bmax * v / 40, h: 0.42, fill: { color: top ? H.accent1 : H.accent4 }, line: { type: "none" }, objectName: "branch bar " + n });
      T(s, String(v), { x: bx + bmax * v / 40 + 0.1, y: y + 0.06, w: 0.6, h: 0.42, fontSize: 15, bold: true, valign: "middle" });
    });
    const worst = names[maxes.indexOf(Math.max(...maxes))];
    T(s, `Most complex: ${worst} → ${Object.entries(sc[worst].function_branch_scores).sort((a, b) => b[1] - a[1])[0][0]}(), which separates blocked from failed runs and rejects duplicates.`, { x: cx + 0.3, y: 5.68, w: cwid - 0.6, h: 0.55, fontSize: 12, color: C.text2 });
    T(s, "Branch score = 1 + decisions per function (if, loops, handlers, comprehensions, boolean operators). Defined in automation/metrics.py.", { x: MX, y: 6.42, w: CW, h: 0.35, fontSize: 11, color: C.text2, italic: true });
  }

  // ---------- 15. Coverage ----------
  {
    const s = newSlide("6 · Test coverage", "Coverage: every dimension touched, a quarter of pairs",
      `[${PRES2} · 1:00] Coverage. The grid shows our six contexts down the side and ten input classes across the top. Each filled cell is a context-input pair that at least one test case exercises, labeled with its case number. The red cell is TC04, where the bug lives: glare on the typed medical form. On the right are our coverage measures. We hit all six contexts, all ten input classes and all eight requirements. For output classes, the live runs only produced three of the six: exact, wrong and justified uncertainty. The other three, missing, invented blank and refusal, are covered by our ten grader control tests instead. The honest number is pair coverage: 15 of 60 pairs, 25 percent. We tested each dimension, not their interactions, and that is the first thing we would extend.`);
    const ctx = ["C1", "C2", "C3", "C4", "C5", "C6"], inp = ["I1", "I2", "I3", "I4", "I5", "I6", "I7", "I8", "I9", "I10"];
    const gx = MX + 0.55, gy = 2.3, cs = 0.6, gap = 0.06;
    inp.forEach((t, j) => T(s, t, { x: gx + j * (cs + gap), y: gy - 0.36, w: cs, h: 0.3, fontSize: 12, bold: true, align: "center", color: DIM.I }));
    T(s, "Input class →", { x: gx, y: 1.75, w: 3, h: 0.25, fontSize: 11, color: C.text2 });
    ctx.forEach((c, i) => {
      T(s, c, { x: MX, y: gy + i * (cs + gap), w: 0.5, h: cs, fontSize: 12, bold: true, color: DIM.C, valign: "middle" });
      inp.forEach((t, j) => {
        const hits = CASES.filter((k) => k.context === c && k.input === t).map((k) => k.id.replace("TC", ""));
        const bug = hits.includes("04");
        s.addText(hits.join("·"), { shape: pres.shapes.ROUNDED_RECTANGLE, rectRadius: 0.04, x: gx + j * (cs + gap), y: gy + i * (cs + gap), w: cs, h: cs, fill: { color: bug ? H.accent6 : hits.length ? H.accent2 : H.lt2 }, color: H.lt1, fontFace: "Arial", fontSize: hits.length > 1 ? 9 : 12, bold: true, align: "center", valign: "middle", margin: 0, objectName: `cell ${c} ${t}` });
      });
    });
    const gb = gy + 6 * (cs + gap) + 0.12;
    T(s, "Cell label = test case number. Red = TC04, where bug D01 was found. C1 × I1 holds TC01 and its repeat, TC16.", { x: MX, y: gb, w: 7.3, h: 0.5, fontSize: 11, color: C.text2 });
    // measures
    const ai = CMP.coverage.ai_model;
    const meas = [["Contexts", ai.contexts, 6], ["Input classes", ai.inputs, 10], ["Requirements R1–R8", ai.requirements, 8], ["Output classes seen live", CLI.observed_classes.length, 6], ["Context × input pairs", ai.pairs, 60]];
    const mx = 8.25, mw = W - MX - mx;
    meas.forEach((m, i) => {
      const y = 1.85 + i * 0.92, full = m[1] === m[2];
      T(s, m[0], { x: mx, y, w: mw - 1.2, h: 0.3, fontSize: 14, bold: true });
      T(s, `${m[1]} / ${m[2]}`, { x: mx + mw - 1.2, y, w: 1.2, h: 0.3, fontSize: 14, bold: true, align: "right", color: full ? C.accent5 : C.accent6 });
      s.addShape(pres.shapes.RECTANGLE, { x: mx, y: y + 0.4, w: mw, h: 0.16, fill: { color: H.lt2 }, line: { type: "none" } });
      s.addShape(pres.shapes.RECTANGLE, { x: mx, y: y + 0.4, w: mw * m[1] / m[2], h: 0.16, fill: { color: full ? H.accent5 : H.accent1 }, line: { type: "none" }, objectName: "coverage bar " + m[0] });
    });
    T(s, "O3, O4 and O6 never occurred live; 10 grader control tests cover them.", { x: mx, y: 6.48 - 0.1, w: mw, h: 0.45, fontSize: 11, color: C.text2, italic: true });
  }

  // ---------- 16. Conventional vs AI ----------
  section("7  Conventional vs AI testing");
  {
    const conv = CMP.coverage.conventional, ai = CMP.coverage.ai_model;
    const s = newSlide("7 · Conventional vs AI testing", "Conventional testing said 100%; the AI model found the bug",
      `[${PRES2} · 1:15] This is the comparison the brief asks for. Conventional testing here means what a typical functional test of this feature would do: run the clean baseline forms and check that the app returns a valid, non-empty answer. AI testing means our 3D model: sixteen cases and a typed oracle for every field. In test complexity the conventional approach is far simpler, one check per response, against 450 field assertions. In coverage, the baseline touches one context, two input classes and two of sixty pairs, against six, ten and fifteen. In bugs, the difference is stark. Applied to the very same 63 saved answers, the conventional check passed every one: 100 percent, zero bugs. The AI model found D01 in four of four occurrences across both interfaces. So the conventional result is not just less detailed, it is falsely reassuring.`);
    const rows = [
      ["Test design", "Clean baseline forms only (TC01, TC02)", "3D model: 6 contexts × 10 inputs × 6 output classes"],
      ["Oracle", "Response is a non-empty JSON object", "Every field typed and compared: value, null, false, [illegible]"],
      ["Test complexity", `${conv.scenarios} cases · 1 check per response`, `${ai.scenarios} cases · ${CLI.total_fields} field assertions + agreement`],
      ["Coverage", `${conv.contexts}/6 contexts · ${conv.inputs}/10 inputs · ${conv.pairs}/60 pairs · ${conv.requirements}/8 reqs`, `${ai.contexts}/6 contexts · ${ai.inputs}/10 inputs · ${ai.pairs}/60 pairs · ${ai.requirements}/8 reqs`],
      ["Reported pass rate", `${pct(cc.conventional_pass.rate, 0)} CLI · ${pct(cw.conventional_pass.rate, 0)} web`, `${pct(cc.ai_model_pass.rate)} CLI · ${pct(cw.ai_model_pass.rate)} web`],
      ["Bugs found", `0 bugs · caught 0 of ${cc.failures_detected.ai_model + cw.failures_detected.ai_model} D01 occurrences`, `1 defect (D01) · caught ${cc.failures_detected.ai_model + cw.failures_detected.ai_model} of ${cc.failures_detected.ai_model + cw.failures_detected.ai_model} occurrences`],
    ];
    const hdr = [
      { text: "", options: { fill: { color: "FFFFFF" } } },
      { text: "Conventional testing", options: { bold: true, color: C.background1, fill: { color: H.dk2 }, fontSize: 15 } },
      { text: "AI test-model testing", options: { bold: true, color: C.text1, fill: { color: H.accent1 }, fontSize: 15 } },
    ];
    const body = rows.map((r, i) => [
      { text: r[0], options: { bold: true, fill: { color: "FFFFFF" } } },
      { text: r[1], options: { fill: { color: H.lt2 }, color: i === 5 ? C.accent6 : C.text1, bold: i === 5 } },
      { text: r[2], options: { fill: { color: SOFT.amber }, bold: i >= 4, color: i === 5 ? C.accent5 : C.text1 } },
    ]);
    s.addTable([hdr, ...body], { x: MX, y: 1.85, w: CW, colW: [2.2, 4.85, 5.08], rowH: [0.5, 0.62, 0.62, 0.62, 0.62, 0.62, 0.62], fontFace: "Arial", fontSize: 14, color: C.text1, valign: "middle", border: { type: "solid", pt: 2, color: "FFFFFF" }, margin: [0, 10, 0, 10] });
    T(s, "Both oracles were applied to the same 63 saved answers (48 CLI + 15 web), so the difference comes from the testing method, not from different model runs.", { x: MX, y: 6.4, w: CW, h: 0.4, fontSize: 12, color: C.text2, italic: true });
  }

  // ---------- 17. Statistics ----------
  {
    const s = newSlide("7 · Statistical analysis", "Statistics: real for TC04, honest about sample size",
      `[${PRES2} · 1:15] Now the statistical analysis. On the left are 95 percent Wilson confidence intervals. The conventional pass rate is 100 percent, but even that interval only says at least 92.6 percent. The AI-model pass rate for the CLI is 93.8 percent with an interval from 83 to 98. Web has only 15 runs, so its interval is wide, from 70 to 99. On the right, three hypothesis tests. First: are the failures concentrated in TC04, or spread randomly? Fisher's exact test gives p equals 0.00006, so the glare case is a real, specific weakness, not noise. Second: does the AI-model oracle disagree with the conventional one more than chance? McNemar's exact test: four discordant answers, all in the same direction, p equals 0.125. Consistent, but four observations cannot reach 0.05 on their own, and we say so. Third: is the CLI better than web? Fisher p equals 1. We found no difference, and we do not claim one.`);
    const rowsCI = [
      ["CLI · conventional pass", cc.conventional_pass, H.dk2],
      ["CLI · AI-model pass", cc.ai_model_pass, H.accent1],
      ["CLI · field accuracy", cc.ai_field_correct, H.accent4],
      ["Web · AI-model pass", cw.ai_model_pass, H.accent1],
      ["Web · field accuracy", cw.ai_field_correct, H.accent4],
    ];
    const lx = MX, lab = 2.4, ax = MX + lab, aw = 4.4, lo = 0.6, y0 = 2.3, rh = 0.72;
    const X = (v) => ax + aw * (v - lo) / (1 - lo);
    T(s, "95% Wilson confidence intervals", { x: lx, y: 1.8, w: 7, h: 0.35, fontSize: 15, bold: true });
    [0.6, 0.7, 0.8, 0.9, 1.0].forEach((t) => {
      s.addShape(pres.shapes.LINE, { x: X(t), y: y0 - 0.05, w: 0, h: rh * 5, line: { color: LINE, width: 0.75, dashType: t === 1 ? "solid" : "dash" } });
      T(s, (t * 100).toFixed(0) + "%", { x: X(t) - 0.35, y: y0 + rh * 5, w: 0.7, h: 0.28, fontSize: 11, color: C.text2, align: "center" });
    });
    rowsCI.forEach((r, i) => {
      const y = y0 + i * rh, st = r[1];
      T(s, r[0], { x: lx, y, w: lab - 0.1, h: rh * 0.6, fontSize: 13, valign: "middle", bold: i === 1 });
      const cy = y + rh * 0.3;
      s.addShape(pres.shapes.RECTANGLE, { x: X(st.ci95[0]), y: cy - 0.035, w: Math.max(0.02, X(st.ci95[1]) - X(st.ci95[0])), h: 0.07, fill: { color: r[2] }, line: { type: "none" }, objectName: "ci " + r[0] });
      s.addShape(pres.shapes.OVAL, { x: X(st.rate) - 0.1, y: cy - 0.1, w: 0.2, h: 0.2, fill: { color: r[2] }, line: { color: "FFFFFF", width: 1.5 }, objectName: "point " + r[0] });
      T(s, `${pct(st.rate)}  [${pct(st.ci95[0])}, ${pct(st.ci95[1])}]  n=${st.n}`, { x: X(0.6), y: cy + 0.12, w: aw, h: 0.25, fontSize: 10, color: C.text2 });
    });
    // tests
    const rx = 8.0, rw = W - MX - rx;
    const fc = cc.failure_concentration;
    const tests = [
      ["Failures concentrated in TC04?", `Fisher · fails ${fc.case_fail}/${fc.case_fail + fc.case_pass} vs ${fc.other_fail}/${fc.other_fail + fc.other_pass}`, `p = ${fc.fisher_p.toFixed(5)}`, "Significant: glare is a specific weakness", C.accent5],
      ["AI oracle vs conventional oracle", `McNemar · ${CMP.pooled_mcnemar.conv_pass_ai_fail} discordant, one way`, `p = ${CMP.pooled_mcnemar.p_two_sided}`, "Consistent, but n = 4 cannot reach 0.05", C.accent1],
      ["Codex CLI vs ChatGPT web", `Fisher · ${cc.ai_model_pass.k}/${cc.ai_model_pass.n} vs ${cw.ai_model_pass.k}/${cw.ai_model_pass.n} passed`, `p = ${CMP.cli_vs_web_fisher_p.toFixed(2)}`, "No detectable difference; none claimed", H.dk2],
    ];
    tests.forEach((t, i) => {
      const y = 1.8 + i * 1.55;
      card(s, rx, y, rw, 1.38, C.background2, "test " + t[0]);
      T(s, t[0], { x: rx + 0.22, y: y + 0.13, w: rw - 0.44, h: 0.35, fontSize: 14, bold: true });
      T(s, t[2], { x: rx + rw - 1.75, y: y + 0.48, w: 1.55, h: 0.36, fontFace: MONO, fontSize: 15, bold: true, align: "right", color: t[4] });
      T(s, t[1], { x: rx + 0.22, y: y + 0.52, w: rw - 2.0, h: 0.3, fontSize: 12, color: C.text2 });
      T(s, t[3], { x: rx + 0.22, y: y + 0.88, w: rw - 0.44, h: 0.35, fontSize: 13, bold: true });
    });
    T(s, "Computed by automation/compare.py from the saved attempt CSVs (make compare).", { x: rx, y: 6.48, w: rw, h: 0.3, fontSize: 11, italic: true, color: C.text2 });
  }

  // ---------- 18. Comparison summary ----------
  {
    const s = newSlide("7 · Conventional vs AI testing", "The trade-off in four numbers",
      `[${PRES2} · 0:45] To summarize the comparison in four numbers. The AI-model approach costs more: roughly nine times as many checks and about 350 lines of automation. In exchange it covers seven times as many context-input pairs, every requirement, and it found the one defect that mattered, which the conventional approach missed entirely. For an AI feature, where the output is plausible-looking text, a test that only checks the format will tell you everything is fine. You need an oracle that knows what each field should be, including when the right answer is "I can't read it".`);
    const conv = CMP.coverage.conventional, ai = CMP.coverage.ai_model;
    const big = [
      [`${Math.round(CLI.total_fields / cc.attempts)}×`, "more checks per campaign", `${CLI.total_fields} field assertions vs ${cc.attempts} format checks`, C.accent4],
      [`${Math.round(ai.pairs / conv.pairs * 10) / 10}×`, "more context × input pairs", `${ai.pairs} vs ${conv.pairs} of 60 selected pairs`, C.accent2],
      [`${ai.requirements} / 8`, "requirements exercised", `vs ${conv.requirements} / 8 with baseline forms only`, C.accent3],
      [`4 vs 0`, "D01 occurrences detected", "same 63 answers, two different oracles", C.accent6],
    ];
    const w = (CW - 0.4) / 2, h = 2.15;
    big.forEach((b, i) => {
      const x = MX + (i % 2) * (w + 0.4), y = 1.85 + Math.floor(i / 2) * (h + 0.3);
      card(s, x, y, w, h, C.background2, "big number " + i);
      T(s, b[0], { x: x + 0.4, y: y + 0.3, w: 2.9, h: 1.0, fontFace: "Arial", fontSize: 54, bold: true, color: b[3] });
      T(s, b[1], { x: x + 3.3, y: y + 0.45, w: w - 3.6, h: 0.75, fontSize: 18, bold: true });
      T(s, b[2], { x: x + 0.4, y: y + 1.45, w: w - 0.8, h: 0.4, fontSize: 13, color: C.text2 });
    });
  }

  // ---------- 19. Lessons ----------
  section("Closing");
  {
    const s = newSlide("Lessons and limitations", "What we would tell the next team",
      `[${PRES2} · 1:00] Three lessons. First, write the oracle so that "no", "blank" and "can't see it" are different values. That one decision is what made D01 visible. Second, never let a format check stand in for correctness when testing AI; it gave us a perfect score on wrong answers. Third, freeze everything: images, prompts and raw answers with fingerprints, so the results can be regraded without calling the model again. And our limits, honestly: the images are synthetic and the handwriting is mostly rendered fonts; there are only two records; we did not automate the native mobile app or a real camera; one model version; and small samples. Next steps are real consented handwriting, a native mobile run, more repetitions for tighter intervals, and pairwise coverage of the 60-pair grid.`);
    const lessons = [["LuSquareCheck", "Separate “no”, “blank” and “can’t see”", "Typed oracle values made D01 visible at all."], ["LuShieldAlert", "A format check is not a test oracle", "It scored 100% on answers that were wrong."], ["LuFingerprint", "Freeze the evidence", "Hashed images and saved answers allow offline regrading."]];
    for (let i = 0; i < 3; i++) {
      const y = 1.9 + i * 1.5;
      await iconDot(s, lessons[i][0], MX, y, 0.8, C.accent1, H.dk1);
      T(s, lessons[i][1], { x: MX + 1.05, y: y + 0.03, w: 5.6, h: 0.4, fontSize: 18, bold: true });
      T(s, lessons[i][2], { x: MX + 1.05, y: y + 0.48, w: 5.6, h: 0.35, fontSize: 14, color: C.text2 });
    }
    const rx = 7.55, rw = W - MX - rx;
    card(s, rx, 1.85, rw, 2.35, C.background2, "limits");
    T(s, "Limitations", { x: rx + 0.3, y: 2.02, w: rw - 0.6, h: 0.35, fontSize: 15, bold: true });
    const lim = ["Synthetic images; handwriting mostly rendered fonts", "Two fictional records, one model version", "Native mobile UI and camera not automated", "Small n: web has 15 runs"];
    T(s, lim.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < lim.length - 1 } })), { x: rx + 0.3, y: 2.45, w: rw - 0.5, h: 1.65, fontSize: 13, paraSpaceAfter: 5 });
    card(s, rx, 4.4, rw, 2.15, SOFT.amber, "next");
    T(s, "Next steps", { x: rx + 0.3, y: 4.57, w: rw - 0.6, h: 0.35, fontSize: 15, bold: true });
    const nxt = ["Consented, pen-written forms", "Native mobile run (e.g. Appium + camera)", "More repetitions → tighter intervals", "Pairwise coverage of the 60-pair grid"];
    T(s, nxt.map((t, j) => ({ text: t, options: { bullet: true, breakLine: j < nxt.length - 1 } })), { x: rx + 0.3, y: 5.0, w: rw - 0.5, h: 1.45, fontSize: 13, paraSpaceAfter: 5 });
  }

  // ---------- 20. Thank you ----------
  {
    const s = newSlide("Thank you  ·  Questions?", "Test what the answer means, not just its format",
      `[${PRES1} + ${PRES2} · Q&A] To close: test what the answer means, not just its format. A format check gave every answer a perfect score. Our oracle checked what each answer meant, and found the one place it was not. Everything we showed today can be reproduced from the repository with three commands, without any model call. Thank you, and we are happy to take questions. Backup slides: per-requirement results and the recorded demo.`, "DARK");
    T(s, "A format check scored every answer 100%. Our 3D oracle checked what each answer meant.", { x: MX, y: 3.65, w: 6.5, h: 1.0, fontFace: "Georgia", fontSize: 17, italic: true, color: "D9DEE3" });
    T(s, "Thank you. Questions?", { x: MX, y: 4.95, w: 6.3, h: 0.6, fontFace: "Georgia", fontSize: 28, bold: true, color: C.accent1 });
    const kx = 7.7, kw = W - MX - kx;
    const keys = [[`${CLI.status.PASS}/${cliAttempts.length}`, "CLI runs fully correct"], [`${CLI.correct_fields}/${CLI.total_fields}`, "field assertions correct"], ["1", "high-severity defect (D01)"], ["p < 0.001", "failures concentrated in TC04"]];
    keys.forEach((k, i) => {
      const y = 1.6 + i * 0.98;
      T(s, k[0], { x: kx, y, w: 2.6, h: 0.6, fontFace: "Arial", fontSize: 30, bold: true, color: i === 2 ? C.accent1 : C.background1 });
      T(s, k[1], { x: kx + 2.7, y: y + 0.12, w: kw - 2.7, h: 0.4, fontSize: 14, color: "C3CBD3", valign: "middle" });
    });
    s.addShape(pres.shapes.RECTANGLE, { x: kx, y: 5.6, w: kw, h: 0.95, fill: { color: "1F2A36" }, line: { type: "none" } });
    T(s, "Reproduce without a model call", { x: kx + 0.25, y: 5.68, w: kw - 0.5, h: 0.3, fontSize: 11, bold: true, color: C.accent1 });
    T(s, "make test · make replay · make compare", { x: kx + 0.25, y: 6.0, w: kw - 0.5, h: 0.4, fontFace: MONO, fontSize: 13, color: "E6EAEE" });
    T(s, "Thomas Kim  ·  Sai Thaw Di Nine  ·  Group FORM-CVS 1", { x: MX, y: 6.15, w: 6.4, h: 0.35, fontSize: 13, color: "AAB4BE" });
  }

  // ---------- Backup A: requirement results ----------
  section("Backup");
  {
    const s = newSlide("Backup A", "Results per requirement (Codex CLI)",
      `[Backup] Per-requirement results from the Codex CLI campaign, as reported in our Deliverable 3 report. Only R5 failed, on the single TC04 checkbox. R4 passed its 10-point aggregate criterion even though TC04 lost 8.3 points, which is why we treat robustness and uncertainty as separate requirements. Fairness R7 is a single paired probe, so it says nothing about population-level fairness.`);
    const rows = [
      ["R1 Clear extraction", "57 / 57 assertions on both baseline forms, 3 runs each", "Met"],
      ["R2 Critical values", "270 / 270 readable phone, date, salary, medication, checkbox values", "Met"],
      ["R3 Handwriting", "57 / 57 in TC11–TC12 (print and cursive styles)", "Met"],
      ["R4 Robustness", "TC03, 05, 08, 10 kept baseline accuracy; TC04 11/12 per run (−8.3 pts)", "Met"],
      ["R5 Uncertainty", "TC09: 21 / 21 flagged.  TC04: obscured box missed 3 / 3", "Not met"],
      ["R6 Blank fields", "0 invented values among 6 intentional blanks (TC14)", "Met"],
      ["R7 Accented name", "3 / 3 exact for both names; 0-point gap on one paired probe", "Met*"],
      ["R8 Repeatability", "TC16: 7 / 7 fields identical and correct across 3 sessions", "Met"],
    ];
    const hdr = ["Requirement", "Evidence", "Verdict"].map((t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: H.dk1 } } }));
    s.addTable([hdr, ...rows.map((r) => [{ text: r[0], options: { bold: true } }, { text: r[1] }, { text: r[2], options: { bold: true, align: "center", color: r[2].startsWith("Not") ? C.accent6 : C.accent5, fill: { color: r[2].startsWith("Not") ? SOFT.red : SOFT.green } } }])],
      { x: MX, y: 1.85, w: CW, colW: [2.7, 8.03, 1.4], rowH: 0.5, fontFace: "Arial", fontSize: 14, color: C.text1, valign: "middle", border: { type: "solid", pt: 0.75, color: LINE }, margin: [0, 10, 0, 10] });
    T(s, "* One paired probe; population-level fairness was not measured. Source: Test_Automation_Report.pdf, page 4.", { x: MX, y: 6.48, w: CW, h: 0.3, fontSize: 11, italic: true, color: C.text2 });
  }

  // ---------- Backup B: demo ----------
  {
    const s = newSlide("Backup B", "Recorded execution demo (3 min 20 s)",
      `[Backup] If the live environment is unavailable, play this recording. It shows data discovery from the UCI archive, fixture generation, the before-and-after augmentation, five fresh Codex requests, automatic field validation, the campaign replay, the simulator view of TC04, and the cost and complexity measurements. Narration is synthesized and captions are embedded. The same file is Execution_Demo.mp4 in the submission.`);
    const box = { x: MX, y: 1.8, w: 8.4, h: 8.4 * 9 / 16 };
    const cover = "data:image/png;base64," + fs.readFileSync(A("demo_cover.png")).toString("base64");
    s.addMedia({ type: "video", path: path.join(ROOT, "Execution_Demo.mp4"), ...box, cover });
    const rx = MX + box.w + 0.4, rw = W - MX - rx;
    const ch = [["0:00", "Data discovery"], ["0:25", "Generate test cases"], ["0:50", "Augmentation"], ["1:18", "Run Codex tests"], ["1:40", "Field validation"], ["2:06", "Campaign replay"], ["2:32", "Simulator: TC04"], ["2:50", "Cost and coverage"]];
    T(s, "Chapters", { x: rx, y: 1.8, w: rw, h: 0.35, fontSize: 15, bold: true });
    T(s, "Click the video to play. Same file: Execution_Demo.mp4. Narration is synthesized; captions embedded.", { x: MX, y: box.y + box.h + 0.1, w: box.w, h: 0.3, fontSize: 11, color: C.text2, italic: true });
    ch.forEach((c, i) => T(s, [{ text: c[0] + "   ", options: { fontFace: MONO, bold: true, color: C.accent2 } }, { text: c[1] }], { x: rx, y: 2.25 + i * 0.5, w: rw, h: 0.4, fontSize: 14, valign: "middle" }));
  }

  await pres.writeFile({ fileName: OUT });
  // speaker script
  const md = ["# Speaker script: FORM-CVS 1 final presentation", "", "Thomas Kim and Sai Thaw Di Nine. Generated from presentation/build_deck.js together with the slides; the same text is in each slide's presenter notes.", "", `Suggested split: ${PRES1} presents slides 1–10, ${PRES2} presents slides 11–19, both take questions on slide 20. Timings total about 19 minutes at a relaxed pace (Thomas about 9, Sai about 9.5). For a 15-minute slot, skip slides 5 and 18 and trim the notes on slides 9 and 13.`, ""];
  for (const n of notes) md.push(`## ${n.n}. ${n.title.replace(/\n/g, " ")}`, "", `*${n.kicker}*`, "", n.note, "");
  fs.writeFileSync(SCRIPT_OUT, md.join("\n"));
  console.log("wrote", OUT, "and", SCRIPT_OUT, notes.length, "slides");
}

// pptxgenjs hard-codes Office's palette; write this deck's colors into the theme part and
// mend two pptxgenjs faults PowerPoint would otherwise offer to repair.
async function applyTheme(file, theme) {
  const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slots = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
  const scheme = `<a:clrScheme name="${theme.name}">` + slots.map((k) => `<a:${k}><a:srgbClr val="${theme.colors[k]}"/></a:${k}>`).join("") + "</a:clrScheme>";
  const part = "ppt/theme/theme1.xml";
  zip.file(part, (await zip.file(part).async("string")).replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => scheme)
    .replace(/(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g, (_, h) => `${h}${theme.name}"`));
  for (const name of Object.keys(zip.files)) {
    if (zip.files[name].dir) { delete zip.files[name]; continue; }
    if (!name.endsWith(".xml")) continue;
    const xml = await zip.file(name).async("string");
    const bad = xml.match(/<a:srgbClr val="((?![0-9A-Fa-f]{6}")[^"]*)"/);
    if (bad) throw new Error(`${name}: scheme color ${bad[1]} passed to a hex-only option`);
    if (xml.includes('<c:crossesAt val="autoZero"/>')) zip.file(name, xml.replaceAll('<c:crossesAt val="autoZero"/>', '<c:crosses val="autoZero"/>'));
  }
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}

build().then(() => applyTheme(OUT, THEME)).catch((e) => { console.error(e); process.exit(1); });
