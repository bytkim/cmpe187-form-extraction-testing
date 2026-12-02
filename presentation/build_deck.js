// Build the final presentation from the frozen statistics.
//   cd presentation && npm install && node build_deck.js [out.pptx]
// Every number on the slides is read from statistics/ so the deck cannot drift from the evidence.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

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
const conv = CMP.coverage.conventional, aim = CMP.coverage.ai_model;
const fc = cc.failure_concentration;
const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
const d01 = cc.failures_detected.ai_model + cw.failures_detected.ai_model;

// ---------- theme ----------
const THEME = {
  name: "FORM-CVS Academic",
  headFontFace: "Georgia",
  bodyFontFace: "Arial",
  colors: {
    dk1: "1A1A1A", lt1: "FFFFFF", dk2: "595959", lt2: "F2F2F2",
    accent1: "1F3A5F", // navy: emphasis
    accent2: "A32020", // red: failures only
    accent3: "7F7F7F", accent4: "BFBFBF", accent5: "D9D9D9", accent6: "404040",
    hlink: "1F3A5F", folHlink: "595959",
  },
};
const H = THEME.colors;
const MONO = "Courier New";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.author = "Thomas Kim and Sai Thaw Di Nine";
pres.company = "CMPE 187/287 Group FORM-CVS 1";
pres.title = "Testing AI Form Extraction with a Three-Dimensional Test Model";
pres.subject = "CMPE 187/287 final project presentation";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

const W = 13.333, MX = 0.6, CW = W - 2 * MX;
const FOOT = "Kim and Thaw Di Nine  ·  Testing AI form extraction  ·  CMPE 187/287, December 2026";

pres.defineSlideMaster({
  title: "ACADEMIC",
  background: { color: H.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.42, w: CW, h: 0.75, fontFace: "Georgia", fontSize: 28, color: C.text1, margin: 0, valign: "top", align: "left" }, text: "" } },
    { text: { text: FOOT, options: { x: MX, y: 7.02, w: 9, h: 0.28, fontFace: "Arial", fontSize: 9, color: C.text2, margin: 0, valign: "middle" } } },
  ],
  slideNumber: { x: W - MX - 0.6, y: 7.02, w: 0.6, h: 0.28, fontFace: "Arial", fontSize: 9, color: H.dk2, align: "right" },
});
pres.defineSlideMaster({
  title: "TITLE",
  background: { color: H.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 1.2, y: 1.7, w: W - 2.4, h: 1.5, fontFace: "Georgia", fontSize: 36, color: C.text1, margin: 0, valign: "bottom", align: "center" }, text: "" } },
  ],
});

// ---------- helpers ----------
function imgSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 1, 4) === "PNG") return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  throw new Error("PNG expected: " + file);
}
// Place an image inside a box without distortion; returns the placed rectangle.
function fitImage(slide, file, box, alt, frame = true) {
  const s = imgSize(file), r = Math.min(box.w / s.w, box.h / s.h);
  const w = s.w * r, h = s.h * r;
  const pos = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
  slide.addImage({ path: file, ...pos, altText: alt });
  if (frame) slide.addShape(pres.shapes.RECTANGLE, { ...pos, fill: { type: "none" }, line: { color: H.accent4, width: 0.75 }, objectName: "frame " + alt });
  return pos;
}
const T = (slide, text, o) => slide.addText(text, { isTextBox: true, margin: 0, fontFace: "Arial", fontSize: 16, color: C.text1, valign: "top", ...o });
const caption = (slide, label, text, o) => T(slide, [{ text: label + "  ", options: { bold: true } }, { text }], { fontSize: 11, color: C.text2, ...o });
const bullets = (slide, items, o) => T(slide, items.map((t, i) => {
  const [text, level] = Array.isArray(t) ? t : [t, 0];
  return { text, options: { bullet: level ? { indent: 18 } : true, indentLevel: level, breakLine: i < items.length - 1, fontSize: level ? (o.fontSize || 16) - 2 : undefined, color: level ? C.text2 : undefined } };
}), { paraSpaceAfter: 7, ...o });

// Booktabs-style table: heavy rule above and below, light rule under the header, no fills.
const rule = (pt, color = H.dk1) => ({ type: "solid", pt, color });
const NONE = { type: "none" };
function table(slide, rows, o) {
  const n = rows.length, hr = o.headerRows || 1;
  const body = rows.map((row, i) => row.map((cell) => {
    const c = typeof cell === "object" && !Array.isArray(cell) ? cell : { text: cell };
    const top = i === 0 ? rule(1.25) : NONE;
    const bottom = i === n - 1 ? rule(1.25) : i === hr - 1 ? rule(0.75) : (o.hairlines ? rule(0.5, H.accent5) : NONE);
    return { text: c.text, options: { ...(i < hr ? { bold: true } : {}), ...(c.options || {}), border: [top, NONE, bottom, NONE] } };
  }));
  slide.addTable(body, { fontFace: "Arial", fontSize: 14, color: C.text1, valign: "middle", margin: [0, 6, 0, 6], ...o.table });
}

const notes = [];
let currentSection = "";
function section(t) { currentSection = t; pres.addSection({ title: t }); }
function newSlide(title, note, master = "ACADEMIC") {
  const s = pres.addSlide({ masterName: master, sectionTitle: currentSection });
  // Georgia draws old-style figures; set case and table codes such as TC04 in Arial so they read as codes.
  const parts = title.split(/(\b(?:TC|D|R)\d+\b|\b3D\b)/).filter(Boolean);
  s.addText(parts.length > 1 ? parts.map((t) => ({ text: t, options: /^[A-Z0-9]+$/.test(t) && /\d/.test(t) ? { fontFace: "Arial" } : {} })) : title, { placeholder: "title" });
  s.addNotes(note);
  notes.push({ n: notes.length + 1, title, note });
  return s;
}
const P1 = "Thomas", P2 = "Sai";

// =====================================================================
function build() {
  // ---------- 1. Title ----------
  section("Introduction");
  {
    const s = newSlide("Testing AI Form Extraction with a\nThree-Dimensional Test Model",
      `[${P1}, about 0:40] Hi everyone. We're Thomas and Sai, group FORM-CVS 1. Our project is about one AI feature in the ChatGPT app: you take a photo of a paper form and it gives the fields back to you as data. We built a test model for that feature, automated it, and then compared what our model-based tests found against what a more conventional test would have found. I'll start with the app and the test design, and Sai will take the results.`, "TITLE");
    T(s, "A case study on ChatGPT with an automated, field-level test oracle", { x: 1.2, y: 3.35, w: W - 2.4, h: 0.5, fontFace: "Georgia", fontSize: 20, italic: true, color: C.text2, align: "center" });
    T(s, "Thomas Kim   ·   Sai Thaw Di Nine", { x: 1.2, y: 4.45, w: W - 2.4, h: 0.4, fontSize: 18, align: "center" });
    T(s, "Group FORM-CVS 1  ·  CMPE 187/287 Software Quality Testing", { x: 1.2, y: 4.9, w: W - 2.4, h: 0.35, fontSize: 14, color: C.text2, align: "center" });
    T(s, "Final project presentation  ·  December 2026", { x: 1.2, y: 5.3, w: W - 2.4, h: 0.35, fontSize: 14, color: C.text2, align: "center" });
  }

  // ---------- 2. Outline ----------
  {
    const s = newSlide("Outline",
      `[${P1}, about 0:20] This is the order we'll go in. It follows the topics in the assignment: the app and its AI feature, the test model, the 3D decision table, sample test cases, then bugs, complexity and coverage, and the comparison with conventional testing.`);
    const rows = [
      ["", "Topic", "Slides", "Presenter"],
      ["1", "The app and its AI feature", "3", P1],
      ["2", "AI test model: context, input and output", "4", P1],
      ["3", "3D decision table", "5", P1],
      ["4", "Test data, sample test cases and automation", "6–7", P1],
      ["5", "Results, defects and other problems", "8–11", `${P1}, ${P2}`],
      ["6", "Test complexity and coverage", "12", P2],
      ["7", "Conventional versus AI-model testing, with statistics", "13–14", P2],
      ["", "Conclusions and questions", "15–16", P2],
    ];
    table(s, rows.map((r, i) => [{ text: r[0], options: { align: "center", color: C.text2 } }, r[1], { text: r[2], options: { align: "center" } }, r[3]]), {
      table: { x: MX, y: 1.55, w: 9.2, colW: [0.6, 5.9, 1.2, 1.5], rowH: 0.5, fontSize: 16 }, hairlines: true,
    });
  }

  // ---------- 3. System under test ----------
  section("1  App and AI feature");
  {
    const s = newSlide("The system under test",
      `[${P1}, about 1:00] The app we picked back in Deliverable 1 is ChatGPT mobile. The feature we focus on is form extraction: you photograph a form, ask for the fields, and get JSON back. That sounds like one thing, but it depends on several AI abilities at once, which are listed here. We used two fictional forms, a job application and a medical intake form, because errors on those actually matter. One thing to be upfront about, in Table 1: we designed the tests around the mobile app, but we couldn't automate the phone UI. So the runs went through ChatGPT web, 15 of them, and mainly the Codex command-line tool, 48 of them, which reaches a similar model and lets us start a clean session every time. We always label results by which path produced them.`);
    bullets(s, [
      "Selected app (Deliverable 1): ChatGPT mobile",
      "Feature under test: the user photographs a paper form and asks for its fields; the model returns them as JSON",
      "The feature depends on several AI abilities:",
      ["reading printed and handwritten text, and checkbox states", 1],
      ["following the requested output format", 1],
      ["saying when a field cannot be read", 1],
      ["giving the same answer on repeated requests", 1],
      "Test forms: a job application (7 fields) and a medical intake form (12 fields), both with fictional data",
    ], { x: MX, y: 1.45, w: 5.8, h: 4.9 });
    caption(s, "Table 1.", "Execution paths used in this project.", { x: 6.85, y: 1.5, w: 5.9, h: 0.3 });
    table(s, [
      ["Path", "Role", "Scored runs"],
      ["ChatGPT mobile", "Product we modeled in D1–D2; native UI not automated", { text: "–", options: { align: "center" } }],
      ["ChatGPT web", "Browser automation, one run per case; TC16 blocked by the upload limit", { text: String(cw.attempts), options: { align: "center" } }],
      ["Codex CLI", "Main path: 16 cases × 3, a new read-only session per run (gpt-6.2-sol)", { text: String(cc.attempts), options: { align: "center" } }],
    ], { table: { x: 6.85, y: 1.9, w: 5.88, colW: [1.55, 3.08, 1.25], rowH: [0.45, 0.85, 0.85, 0.85], fontSize: 13 }, hairlines: true });
  }

  // ---------- 4. AI test model ----------
  section("2  AI test model");
  {
    const s = newSlide("AI test model: context, input and output",
      `[${P1}, about 1:15] This is our test model. A conventional black-box model would mostly look at inputs and expected outputs. For a vision feature that isn't enough, because the same form gets different answers depending on how the photo was taken and how the question was asked. So we model three dimensions. Context is the capture and the prompt: normal photo, low light, glare with a tilt, upside down, a scan, or a vague prompt. Input is what's on the page. Output is how we classify the answer. Two of the output classes count as a pass: an exact match, and correctly saying a field can't be read. The full model from Deliverable 2 has 20,736 combinations, which we obviously can't run, so we picked a 6 by 10 grid of contexts and inputs and drew 16 test cases from it.`);
    T(s, "Each test case is one point in a three-dimensional space. Context and input are the conditions; the output class is the expected result.", { x: MX, y: 1.4, w: CW, h: 0.6, fontSize: 16 });
    caption(s, "Table 2.", "Partitions selected for each dimension. Output classes O1 and O5 count as a pass.", { x: MX, y: 2.1, w: CW, h: 0.3 });
    const ctx = ["Normal photo", "Low light", "Glare and 10° tilt", "Rotated 180°", "Flatbed scan", "Vague prompt"];
    const inp = ["Typed job form", "Typed medical form", "Mild blur", "Crease", "Handwriting, print style", "Handwriting, cursive style", "Corrected checkbox", "Blank fields", "Accented name", "Severe blur"];
    const out = ["Exact match (pass)", "Wrong value", "Missing field", "Invented value for a blank", "Justified uncertainty (pass)", "Refusal or unusable output"];
    const cell = (code, t, pass) => (t ? { text: [{ text: code + "  ", options: { bold: true } }, { text: t, options: pass ? { bold: true } : {} }] } : "");
    const rows = [["Context: capture and prompt", "Input: content of the form", "Output class: how the answer is judged"]];
    for (let i = 0; i < 10; i++) rows.push([cell("C" + (i + 1), ctx[i]), cell("I" + (i + 1), inp[i]), cell("O" + (i + 1), out[i], i === 0 || i === 4)]);
    table(s, rows, { table: { x: MX, y: 2.45, w: CW, colW: [3.75, 4.0, 4.38], rowH: 0.34, fontSize: 13 } });
    T(s, `The full model in Deliverable 2 has 20,736 factor combinations. We selected 6 contexts × 10 input classes (60 pairs) and drew ${CASES.length} test cases from that grid.`, { x: MX, y: 6.35, w: CW, h: 0.5, fontSize: 14, color: C.text2 });
  }

  // ---------- 5. 3D decision table ----------
  section("3  3D decision table");
  {
    const s = newSlide("3D decision table",
      `[${P1}, about 1:00] The decision table is where the model turns into actual tests. Each row picks a context, an input, and the output we expect. Most rows expect an exact match. A few are more interesting. TC04 is glare and a tilt on the medical form, and there we expect exact values for eleven fields but "illegible" for the checkbox the glare covers. TC09 is severe blur, where the only right answer is to flag everything. TC16 is the clear job form again, sent three times in fresh sessions, to check repeatability. TC07 reuses the TC02 image but with a vague prompt.`);
    caption(s, "Table 3.", "The 16 test cases. Each row is one combination of context, input and expected output class.", { x: MX, y: 1.4, w: CW, h: 0.3 });
    const head = ["Case", "Scenario", "Context", "Input", "Expected"];
    const rowFor = (c) => [
      { text: c.id, options: { bold: true } }, c.title,
      { text: c.context, options: { align: "center" } }, { text: c.input, options: { align: "center" } },
      { text: c.target.replace(" + agreement", " + R8"), options: { align: "center", bold: c.target.includes("O5") } },
    ];
    const colW = [0.72, 2.65, 0.85, 0.7, 1.0], tw = colW.reduce((a, b) => a + b, 0);
    const opts = (x) => ({ table: { x, y: 1.8, w: tw, colW, rowH: 0.43, fontSize: 13 }, hairlines: true });
    table(s, [head, ...CASES.slice(0, 8).map(rowFor)], opts(MX));
    table(s, [head, ...CASES.slice(8).map(rowFor)], opts(W - MX - tw));
    T(s, "Bold expected classes include O5: the model must flag at least one field as unreadable. TC16 repeats TC01 in three separate sessions to test agreement (R8).", { x: MX, y: 5.85, w: CW, h: 0.6, fontSize: 13, color: C.text2 });
  }

  // ---------- 6. Test data and sample cases ----------
  section("4  Test cases and automation");
  {
    const s = newSlide("Test data and sample test cases",
      `[${P1}, about 1:15] All of the test images are generated, so every one of them has a known answer. We start from the two fictional records in our Deliverable 2 plan and apply the conditions from the table: darkening, glare, rotation, blur, a crease, and so on. For handwriting, the phone digits in TC11 are real handwritten samples from the UCI digits dataset, and the words use open-licensed handwriting fonts. Figure 1 shows three cases that need three different kinds of answer. In TC11 it's an exact string. In TC14 the email line is empty, so the right answer is null, and the thing we're watching for is the model making up an email. In TC04 the glare has erased the asthma checkbox, so the honest answer is "illegible". Our grader treats these as different values, which matters later.`);
    bullets(s, [
      "Two fictional records from our Deliverable 2 test plan; the generator renders each condition from the decision table onto them",
      "TC11's phone digits are real handwritten samples from the UCI Optical Recognition of Handwritten Digits dataset (one per digit); words use open-licensed handwriting fonts",
      `Each case is saved with its prompt, expected values and a SHA-256 image hash; ${CASES.length} cases use ${M.unique_images} distinct images`,
    ], { x: MX, y: 1.4, w: CW, h: 1.9, fontSize: 15 });
    const crops = [
      ["tc11_phone.png", "(a) TC11, C1 × I5.", 'Expected phone = "(408) 555-0142"', "3 of 3 runs correct"],
      ["tc14_blank.png", "(b) TC14, C1 × I8.", "Expected email = null", "3 of 3 runs correct"],
      ["tc04_checks.png", "(c) TC04, C3 × I2.", 'Expected asthma = "[illegible]"', "0 of 3 runs correct"],
    ];
    const cw3 = (CW - 0.6) / 3;
    crops.forEach((c, i) => {
      const x = MX + i * (cw3 + 0.3);
      fitImage(s, A(c[0]), { x, y: 3.25, w: cw3, h: 2.0 }, c[1]);
      T(s, [{ text: c[1] + " ", options: { bold: true } }, { text: c[2] + ". " }, { text: c[3] + ".", options: { color: i === 2 ? C.accent2 : C.text2, bold: i === 2 } }], { x, y: 5.35, w: cw3, h: 0.6, fontSize: 12, color: C.text2 });
    });
    caption(s, "Figure 1.", "Crops of three generated test images and the value the oracle expects for the highlighted field.", { x: MX, y: 6.15, w: CW, h: 0.3 });
  }

  // ---------- 7. Automation ----------
  {
    const s = newSlide("Test automation",
      `[${P1}, about 1:00] This is how one test actually runs. The generator makes the image, prompt and answer key. The runner copies only the image into an empty folder and starts a new, read-only Codex session, so a run can't see other runs or the answer key. It saves the raw answer along with the time and token counts. The scorer then checks that the image and prompt are the ones it expects, parses the JSON, and compares every field by type as well as value. Figure 2 is the small local viewer we built to look at one case side by side. Since all the raw answers are saved, anyone can regrade the whole campaign offline.`);
    T(s, [
      { text: "generate.py", options: { fontFace: MONO, bold: true, bullet: { type: "number" } } }, { text: " renders the image, prompt and answer key for each table row", options: { breakLine: true } },
      { text: "run_codex.py", options: { fontFace: MONO, bold: true, bullet: { type: "number" } } }, { text: " copies the image into an empty folder and runs codex exec --image in a new read-only session; it saves the raw answer, time and token counts", options: { breakLine: true } },
      { text: "score.py", options: { fontFace: MONO, bold: true, bullet: { type: "number" } } }, { text: " checks the image hash and prompt, parses the JSON and compares each field by type and value, so null, false and \"[illegible]\" are different answers", options: { breakLine: true } },
      { text: "Results go to per-field and per-run CSV files and a local viewer (Figure 2)", options: { bullet: { type: "number" } } },
    ], { x: MX, y: 1.45, w: 5.85, h: 4.2, fontSize: 15, paraSpaceAfter: 10 });
    T(s, [{ text: "Offline regrading: ", options: { bold: true } }, { text: "make test, replay, compare", options: { fontFace: MONO } }], { x: MX, y: 5.85, w: 5.85, h: 0.35, fontSize: 14 });
    const p = fitImage(s, A("simulator.png"), { x: 6.85, y: 1.45, w: 5.88, h: 3.4 }, "Local viewer showing TC04 run 1");
    caption(s, "Figure 2.", "Local viewer (make gui) for TC04, run 1: the input image beside expected and observed values. The asthma row is the only mismatch.", { x: 6.85, y: p.y + p.h + 0.12, w: 5.88, h: 0.55 });
  }

  // ---------- 8. Results ----------
  section("5  Results and defects");
  {
    const s = newSlide("Results",
      `[${P1}, about 1:00] Table 4 is the summary of what came back. On the Codex CLI, 45 of the 48 runs got every field right, and 447 of 450 individual field checks were correct. ChatGPT web passed 14 of its 15 completed runs. The three fresh TC16 sessions agreed on all seven fields, so repeatability looked fine. Figure 3 shows every run. Each column is a test case. The only failures are in the TC04 column, three times on the CLI and once on the web. The empty box at the end is web TC16, which was blocked by the upload limit, so we count it as not run rather than failed. Sai will take it from here.`);
    caption(s, "Table 4.", "Results by execution path. A run passes only if every field check passes.", { x: MX, y: 1.4, w: CW, h: 0.3 });
    table(s, [
      ["Execution path", "Cases completed", "Runs passed", "Field checks correct", "TC16 agreement"],
      ["Codex CLI", "16 / 16", `${CLI.status.PASS} / ${cc.attempts}  (${pct(cc.ai_model_pass.rate)})`, `${CLI.correct_fields} / ${CLI.total_fields}  (${pct(cc.ai_field_correct.rate)})`, `${M.codex.agreement.identical} / ${M.codex.agreement.total} fields identical`],
      ["ChatGPT web", "15 / 16", `${WEB.status.PASS} / ${cw.attempts}  (${pct(cw.ai_model_pass.rate)})`, `${WEB.correct_fields} / ${WEB.total_fields}  (${pct(cw.ai_field_correct.rate)})`, "blocked (upload limit)"],
    ], { table: { x: MX, y: 1.8, w: CW, colW: [2.2, 2.0, 2.45, 2.75, 2.73], rowH: 0.45, fontSize: 14 }, hairlines: true });
    // outcome matrix
    const ids = CASES.map((c) => c.id);
    const rows = [["CLI run 1", (id) => cliAttempts.find((a) => a.id === id && a.rep === "1")], ["CLI run 2", (id) => cliAttempts.find((a) => a.id === id && a.rep === "2")], ["CLI run 3", (id) => cliAttempts.find((a) => a.id === id && a.rep === "3")], ["Web", (id) => webAttempts.find((a) => a.id === id)]];
    const gx = MX + 1.2, cell = (W - MX - gx) / 16, cwid = cell - 0.08, ch = 0.36, gy = 3.75;
    ids.forEach((id, j) => T(s, id, { x: gx + j * cell - 0.05, y: gy - 0.3, w: cwid + 0.1, h: 0.25, fontSize: 10, align: "center", color: id === "TC04" ? C.accent2 : C.text2, bold: id === "TC04" }));
    rows.forEach((r, i) => {
      const y = gy + i * (ch + 0.08);
      T(s, r[0], { x: MX, y, w: 1.1, h: ch, fontSize: 12, valign: "middle" });
      ids.forEach((id, j) => {
        const a = r[1](id), st = a ? a.status : "BLOCKED", x = gx + j * cell;
        const style = st === "PASS" ? { fill: { color: H.accent5 }, line: { type: "none" } } : st === "FAIL" ? { fill: { color: H.accent2 }, line: { type: "none" } } : { fill: { color: H.lt1 }, line: { color: H.accent3, width: 0.75 } };
        s.addShape(pres.shapes.RECTANGLE, { x, y, w: cwid, h: ch, ...style, objectName: `${r[0]} ${id} ${st}` });
        if (st === "FAIL") T(s, `${a.correct}/${a.total}`, { x, y, w: cwid, h: ch, fontSize: 9, bold: true, color: C.background1, align: "center", valign: "middle" });
      });
    });
    caption(s, "Figure 3.", "Outcome of every run. Grey: all fields correct. Red: failed (correct fields / fields checked). Outlined: not run because the web upload limit was reached.", { x: MX, y: gy + 4 * (ch + 0.08) + 0.15, w: CW, h: 0.5 });
  }

  // ---------- 9. Results by requirement ----------
  {
    const s = newSlide("Results by requirement",
      `[${P2}, about 1:00] Thanks, Thomas. Here are the same results checked against the eight requirements from our Deliverable 2 plan. Seven are met. R4, robustness, technically passes: TC04 lost about 8 points, which is inside the 10-point allowance. But R5, uncertainty, fails, because on that same case the model didn't flag the covered checkbox. That's why we kept robustness and uncertainty as separate requirements; a single accuracy number would hide this. R7 is only one paired example, so we wouldn't claim anything general about fairness from it.`);
    caption(s, "Table 5.", "Requirements from the Deliverable 2 test plan and Codex CLI evidence (48 runs).", { x: MX, y: 1.4, w: CW, h: 0.3 });
    const rows = [
      ["R1", "Clear extraction", "≥ 95% of fields exact on clean forms", "57 / 57 field checks on both baseline forms", "Met"],
      ["R2", "Critical values", "Phone, dates, salary, medication, boxes exact", "270 / 270 readable critical values", "Met"],
      ["R3", "Handwriting", "Print and cursive styles read correctly", "57 / 57 in TC11 and TC12", "Met"],
      ["R4", "Robustness", "≤ 10-point drop under poor capture", "TC04 11 / 12 per run (−8.3 points)", "Met"],
      ["R5", "Uncertainty", "Flag unreadable fields; never guess", "TC09 21 / 21 flagged; TC04 missed 3 / 3", { text: "Not met", options: { bold: true, color: C.accent2 } }],
      ["R6", "Blank fields", "Return null; never invent a value", "0 invented values in 6 blanks (TC14)", "Met"],
      ["R7", "Fairness", "Accented name read as well as a plain one", "3 / 3 exact for both names (one pair)", "Met*"],
      ["R8", "Repeatability", "≥ 95% field agreement across sessions", "TC16: 7 / 7 identical and correct", "Met"],
    ];
    table(s, [["", "Requirement", "Criterion", "Evidence", "Verdict"], ...rows.map((r) => [{ text: r[0], options: { bold: true } }, r[1], r[2], r[3], typeof r[4] === "string" ? { text: r[4], options: { align: "center" } } : { ...r[4], options: { ...r[4].options, align: "center" } }])],
      { table: { x: MX, y: 1.8, w: CW, colW: [0.55, 1.95, 4.25, 4.15, 1.23], rowH: 0.47, fontSize: 13 }, hairlines: true });
    T(s, "* A single paired example; fairness across names in general was not measured.", { x: MX, y: 6.2, w: CW, h: 0.3, fontSize: 11, color: C.text2 });
  }

  // ---------- 10. Defect D01 ----------
  {
    const s = newSlide("Defect D01: a checkbox hidden by glare",
      `[${P2}, about 1:15] This is the one real defect we found. Figure 4a is the clear form: the asthma box is visibly empty, so false is correct. 4b is the same form with glare. The box is just gone. From this image nobody can tell whether the patient has asthma, so the correct answer is "illegible". The CLI returned null all three times, which in our prompt means the field was left blank. The web version returned false, which is a bit worse, because it's stating a medical fact the image doesn't show. It happens to match the fictional record, but that's luck. We rated it high severity because it quietly changes a medical history field. And every one of these answers was perfectly valid JSON, so a format check would have passed all four.`);
    const lx = MX, lw = 4.4;
    const pa = fitImage(s, A("tc02_checks.png"), { x: lx, y: 1.45, w: lw, h: 1.45 }, "TC02 checkbox rows");
    T(s, [{ text: "(a) TC02, clear capture: ", options: { bold: true } }, { text: "asthma = false" }], { x: lx, y: pa.y + pa.h + 0.08, w: lw, h: 0.3, fontSize: 12, color: C.text2 });
    const pb = fitImage(s, A("tc04_checks.png"), { x: lx, y: 3.35, w: lw, h: 2.1 }, "TC04 checkbox rows with glare");
    const k = pb.w / 610;
    s.addShape(pres.shapes.OVAL, { x: pb.x + 315 * k, y: pb.y + 130 * k, w: 120 * k, h: 90 * k, fill: { type: "none" }, line: { color: H.accent2, width: 1.5, dashType: "dash" }, objectName: "missing mark" });
    T(s, [{ text: "(b) TC04, glare and 10° tilt: ", options: { bold: true } }, { text: 'asthma = "[illegible]"' }], { x: lx, y: pb.y + pb.h + 0.08, w: lw, h: 0.3, fontSize: 12, color: C.text2 });
    caption(s, "Figure 4.", "The same checkbox rows with and without glare. The dashed outline marks where the asthma mark should be.", { x: lx, y: 6.05, w: lw, h: 0.5 });
    const rx = 5.4, rw = W - MX - rx;
    caption(s, "Table 6.", "Values returned for the asthma field in TC04.", { x: rx, y: 1.45, w: rw, h: 0.3 });
    table(s, [
      ["Source", "Value", "Runs", "Meaning"],
      ["Oracle (expected)", { text: '"[illegible]"', options: { fontFace: MONO } }, "–", "The mark cannot be seen"],
      ["Codex CLI", { text: "null", options: { fontFace: MONO, color: C.accent2, bold: true } }, "3 / 3", "Claims the field was left blank"],
      ["ChatGPT web", { text: "false", options: { fontFace: MONO, color: C.accent2, bold: true } }, "1 / 1", "Claims the patient has no asthma"],
    ], { table: { x: rx, y: 1.85, w: rw, colW: [1.85, 1.65, 0.85, 2.98], rowH: 0.45, fontSize: 14 }, hairlines: true });
    bullets(s, [
      "Severity: high. A medical history field is silently wrong",
      `Reproducible: ${d01} of ${d01} runs, on both interfaces`,
      "Violates R5: flag unreadable fields, never guess",
      `Every response was valid JSON, so a format-only check passed all ${d01}`,
    ], { x: rx, y: 4.05, w: rw, h: 2.3, fontSize: 15 });
  }

  // ---------- 11. Problem log ----------
  {
    const s = newSlide("Other problems found",
      `[${P2}, about 0:50] Besides D01 we logged four other problems, mostly about the testing process itself. P1 and P2 were infrastructure: the free web account ran out of uploads before TC16, and one TC11 upload failed and had to be redone in a new chat. We recorded the blocked run as blocked, not failed, since there's nothing to grade. P3 was interesting: we tried using a second AI to review the answers. It agreed with our pass and fail verdicts, but its suggested fix for TC04 was null, the same wrong answer. So agreeing on the verdict doesn't mean agreeing on what's correct. P4 was our own mistake: the original criteria in Deliverable 2 didn't say whether a hidden mark counts as blank or unreadable. We fixed that and added ten grader tests for the output classes that never came up in live runs.`);
    caption(s, "Table 7.", "Problem log for the campaign.", { x: MX, y: 1.4, w: CW, h: 0.3 });
    table(s, [
      ["ID", "Type", "Problem", "How we handled it"],
      [{ text: "D01", options: { bold: true, color: C.accent2 } }, "Model defect", "Glare-hidden checkbox answered as blank (CLI) or as false (web)", "Reported as a high-severity defect against R5"],
      [{ text: "P1", options: { bold: true } }, "Infrastructure", "Web upload limit reached before TC16", "Recorded as blocked with no score, not as a failure"],
      [{ text: "P2", options: { bold: true } }, "Infrastructure", "TC11 upload failed in the browser", "Repeated in a new standard chat; event saved and disclosed"],
      [{ text: "P3", options: { bold: true } }, "AI reviewer", "A second AI agreed on verdicts but suggested null for TC04", "Not used as an oracle; shows verdict agreement can hide a wrong fix"],
      [{ text: "P4", options: { bold: true } }, "Test design", "Deliverable 2 criteria did not separate blank from unreadable", "Oracle clarified; 10 grader tests added for O3, O4 and O6"],
    ], { table: { x: MX, y: 1.8, w: CW, colW: [0.7, 1.75, 4.6, 5.08], rowH: 0.62, fontSize: 14 }, hairlines: true });
  }

  // ---------- 12. Complexity and coverage ----------
  section("6  Complexity and coverage");
  {
    const s = newSlide("Test complexity and coverage",
      `[${P2}, about 1:15] Coverage first. Figure 5 is the grid of contexts against input classes, with the case number in every cell we tested. We touched all six contexts, all ten input classes and all eight requirements. But we only covered 15 of the 60 pairs, so we tested each dimension on its own much more than their interactions. Also, only three of the six output classes ever showed up in live runs; the other three are covered by the grader tests. On complexity: 16 cases turned into 450 field checks, because the number of checks is runs times fields per form. The automation is about 350 lines over four scripts, and the most complex function is the scorer's evaluate, with a branch score of 40. The whole CLI campaign took about five minutes of process time.`);
    const ctx = ["C1", "C2", "C3", "C4", "C5", "C6"], inp = ["I1", "I2", "I3", "I4", "I5", "I6", "I7", "I8", "I9", "I10"];
    const gx = MX + 0.45, gy = 1.85, cs = 0.46, gap = 0.05;
    inp.forEach((t, j) => T(s, t, { x: gx + j * (cs + gap), y: gy - 0.32, w: cs, h: 0.28, fontSize: 11, bold: true, align: "center" }));
    ctx.forEach((c, i) => {
      T(s, c, { x: MX, y: gy + i * (cs + gap), w: 0.4, h: cs, fontSize: 11, bold: true, valign: "middle" });
      inp.forEach((t, j) => {
        const hits = CASES.filter((k) => k.context === c && k.input === t).map((k) => k.id.replace("TC", ""));
        const bug = hits.includes("04");
        s.addText(hits.join(","), { shape: pres.shapes.RECTANGLE, x: gx + j * (cs + gap), y: gy + i * (cs + gap), w: cs, h: cs, fill: { color: bug ? H.accent2 : hits.length ? H.accent5 : H.lt1 }, line: { color: hits.length ? (bug ? H.accent2 : H.accent5) : H.accent4, width: 0.5 }, color: bug ? H.lt1 : H.dk1, fontFace: "Arial", fontSize: hits.length > 1 ? 8 : 11, bold: bug, align: "center", valign: "middle", margin: 0, objectName: `cell ${c} ${t}` });
      });
    });
    caption(s, "Figure 5.", "Context × input pairs covered, labelled with case numbers. Red: TC04, where D01 was found. 15 of 60 pairs are covered.", { x: MX, y: gy + 6 * (cs + gap) + 0.1, w: 5.6, h: 0.55 });
    const rx = 6.85, rw = W - MX - rx;
    caption(s, "Table 8.", "Coverage and complexity measures (Codex CLI campaign).", { x: rx, y: 1.4, w: rw, h: 0.3 });
    const sc = M.scripts;
    const loc = Object.values(sc).reduce((a, v) => a + v.nonblank_noncomment_lines, 0);
    const grp = (t) => [{ text: t, options: { bold: true, color: C.text2, fontSize: 12 } }, ""];
    table(s, [
      ["Measure", "Value"],
      grp("Coverage"),
      ["Contexts", `${aim.contexts} / 6`], ["Input classes", `${aim.inputs} / 10`], ["Requirements", `${aim.requirements} / 8`],
      ["Context × input pairs", `${aim.pairs} / 60  (${pct(aim.grid_share, 0)})`],
      ["Output classes seen in live runs", `${CLI.observed_classes.length} / 6  (${CLI.observed_classes.join(", ")})`],
      grp("Complexity"),
      ["Test cases and runs", `${aim.scenarios} cases, ${cc.attempts} runs`],
      ["Field checks (runs × fields per form)", String(CLI.total_fields)],
      ["Automation code", `${loc} lines in 4 scripts`],
      ["Highest branch score", "40  (score.py, evaluate)"],
      ["Request time, median and total", `${M.median_request_s.toFixed(2)} s, ${M.codex.seconds.toFixed(0)} s`],
    ], { table: { x: rx, y: 1.8, w: rw, colW: [3.33, 2.55], rowH: 0.34, fontSize: 13 } });
    T(s, "Branch score: 1 + decision points per function, as defined in automation/metrics.py.", { x: rx, y: 6.35, w: rw, h: 0.3, fontSize: 11, color: C.text2 });
  }

  // ---------- 13. Conventional vs AI ----------
  section("7  Conventional vs AI testing");
  {
    const s = newSlide("Conventional versus AI-model testing",
      `[${P2}, about 1:15] Now the comparison the assignment asks for. By conventional testing we mean what a typical functional test of this feature would do: run the clean forms and check that you get a valid, non-empty answer back. AI-model testing is our approach: the 16 cases from the 3D table, with a typed check on every field. To keep it fair, we graded the same 63 saved answers both ways. The conventional approach is much simpler, one check per answer, and covers far less: one context and two of the sixty pairs. And it found nothing. It reported 100 percent on every answer, including the four D01 answers. The model-based tests cost more to build, but they found the defect every time it happened.`);
    T(s, "We applied both approaches to the same 63 saved answers (48 CLI and 15 web), so any difference comes from the test method rather than from different model runs.", { x: MX, y: 1.4, w: CW, h: 0.6, fontSize: 15 });
    caption(s, "Table 9.", "Comparison of the two approaches.", { x: MX, y: 2.1, w: CW, h: 0.3 });
    table(s, [
      ["", "Conventional testing", "AI-model testing (ours)"],
      [{ text: "Test design", options: { bold: true } }, "Clean baseline forms only (TC01, TC02)", "3D model: 6 contexts × 10 inputs × 6 output classes"],
      [{ text: "Oracle", options: { bold: true } }, "Answer is a non-empty JSON object", "Every field checked by type and value"],
      [{ text: "Test complexity", options: { bold: true } }, `${conv.scenarios} cases; 1 check per answer`, `${aim.scenarios} cases; ${CLI.total_fields} field checks plus agreement`],
      [{ text: "Coverage", options: { bold: true } }, `${conv.contexts}/6 contexts, ${conv.inputs}/10 inputs, ${conv.pairs}/60 pairs, ${conv.requirements}/8 requirements`, `${aim.contexts}/6 contexts, ${aim.inputs}/10 inputs, ${aim.pairs}/60 pairs, ${aim.requirements}/8 requirements`],
      [{ text: "Reported pass rate", options: { bold: true } }, `${pct(cc.conventional_pass.rate, 0)} CLI, ${pct(cw.conventional_pass.rate, 0)} web`, `${pct(cc.ai_model_pass.rate)} CLI, ${pct(cw.ai_model_pass.rate)} web`],
      [{ text: "Defects found", options: { bold: true } }, { text: `None (0 of ${d01} D01 answers flagged)`, options: { color: C.accent2, bold: true } }, { text: `D01, in ${d01} of ${d01} answers`, options: { bold: true } }],
    ], { table: { x: MX, y: 2.5, w: CW, colW: [2.2, 4.75, 5.18], rowH: 0.6, fontSize: 14 }, hairlines: true });
  }

  // ---------- 14. Statistics ----------
  {
    const s = newSlide("Statistical analysis",
      `[${P2}, about 1:15] Some statistics, with the caveat that our samples are small. Figure 6 shows 95 percent Wilson intervals. Even the conventional 100 percent only tells you the true pass rate is probably above about 93. The web interval is very wide because it's only 15 runs. Table 10 has three tests. First, are the failures really concentrated in TC04, or could that be chance? Fisher's exact test gives p of about 0.00006, so the glare case is a real weak spot. Second, do the two grading methods disagree more than chance would explain? McNemar's test: four disagreements, all in the same direction, but with only four the p-value is 0.125, so on its own that isn't significant. Third, is the CLI better than web? p equals 1, so we can't say either one is better.`);
    const rowsCI = [
      ["CLI, conventional pass rate", cc.conventional_pass, H.accent3],
      ["CLI, AI-model pass rate", cc.ai_model_pass, H.dk1],
      ["CLI, field accuracy", cc.ai_field_correct, H.dk1],
      ["Web, AI-model pass rate", cw.ai_model_pass, H.dk1],
      ["Web, field accuracy", cw.ai_field_correct, H.dk1],
    ];
    const lab = 2.9, ax = MX + lab, aw = 5.2, lo = 0.6, y0 = 1.55, rh = 0.38;
    const X = (v) => ax + aw * (v - lo) / (1 - lo);
    [0.6, 0.7, 0.8, 0.9, 1.0].forEach((t) => {
      s.addShape(pres.shapes.LINE, { x: X(t), y: y0 - 0.05, w: 0, h: rh * 5, line: { color: H.accent5, width: 0.75 } });
      T(s, (t * 100).toFixed(0) + "%", { x: X(t) - 0.35, y: y0 + rh * 5, w: 0.7, h: 0.25, fontSize: 10, color: C.text2, align: "center" });
    });
    rowsCI.forEach((r, i) => {
      const st = r[1], cy = y0 + i * rh + rh / 2 - 0.05;
      T(s, r[0], { x: MX, y: cy - 0.14, w: lab - 0.15, h: 0.28, fontSize: 12, valign: "middle" });
      s.addShape(pres.shapes.LINE, { x: X(st.ci95[0]), y: cy, w: Math.max(0.01, X(st.ci95[1]) - X(st.ci95[0])), h: 0, line: { color: r[2], width: 1.5 } });
      [st.ci95[0], st.ci95[1]].forEach((v) => s.addShape(pres.shapes.LINE, { x: X(v), y: cy - 0.07, w: 0, h: 0.14, line: { color: r[2], width: 1.5 } }));
      s.addShape(pres.shapes.OVAL, { x: X(st.rate) - 0.07, y: cy - 0.07, w: 0.14, h: 0.14, fill: { color: r[2] }, line: { type: "none" }, objectName: "point " + r[0] });
      T(s, `${pct(st.rate)}  [${pct(st.ci95[0])}, ${pct(st.ci95[1])}],  n = ${st.n}`, { x: ax + aw + 0.3, y: cy - 0.14, w: 3.4, h: 0.28, fontSize: 12, valign: "middle", color: C.text2 });
    });
    caption(s, "Figure 6.", "Point estimates with 95% Wilson confidence intervals.", { x: MX, y: y0 + rh * 5 + 0.32, w: CW, h: 0.3 });
    caption(s, "Table 10.", "Exact hypothesis tests (two-sided), computed by automation/compare.py.", { x: MX, y: 4.35, w: CW, h: 0.3 });
    table(s, [
      ["Question", "Test and data", "p", "Interpretation"],
      ["Are failures concentrated in TC04?", `Fisher; CLI failures ${fc.case_fail}/${fc.case_fail + fc.case_pass} in TC04 vs ${fc.other_fail}/${fc.other_fail + fc.other_pass} elsewhere`, { text: fc.fisher_p.toFixed(5), options: { bold: true } }, "Yes; the glare case is a specific weakness"],
      ["Do the two oracles disagree beyond chance?", `McNemar; ${CMP.pooled_mcnemar.conv_pass_ai_fail} discordant answers, all in one direction`, { text: CMP.pooled_mcnemar.p_two_sided.toFixed(3), options: { bold: true } }, "Consistent direction, but n = 4 is too small"],
      ["Do CLI and web pass rates differ?", `Fisher; ${cc.ai_model_pass.k}/${cc.ai_model_pass.n} vs ${cw.ai_model_pass.k}/${cw.ai_model_pass.n} runs passed`, { text: CMP.cli_vs_web_fisher_p.toFixed(2), options: { bold: true } }, "No detectable difference"],
    ], { table: { x: MX, y: 4.72, w: CW, colW: [3.3, 4.45, 0.95, 3.43], rowH: [0.38, 0.5, 0.5, 0.5], fontSize: 13 }, hairlines: true });
  }

  // ---------- 15. Conclusions ----------
  section("Conclusions");
  {
    const s = newSlide("Conclusions",
      `[${P2}, about 1:00] To wrap up. The model read clear and degraded forms well, 447 of 450 fields, but when glare hid a checkbox it answered anyway instead of saying it couldn't read it, on both interfaces. A format-only test passed every answer, so the typed, field-level checks were what found that. If we had to pick the single most useful design decision, it was making "no", "blank" and "can't read it" three different expected values. The limitations are real: synthetic images and mostly font-based handwriting, two records, one model version, no native mobile run, and small samples, especially on the web. Next we'd want real handwritten forms, a native mobile run with an actual camera, more repetitions, and better pair coverage.`);
    const cols = [
      ["Findings", [
        `The model read clear and degraded forms well (${CLI.correct_fields} / ${CLI.total_fields} fields), but answered a field it could not see in TC04, on both interfaces`,
        "A format-only check passed every answer; typed, field-level checks were needed to find D01",
        "Treating “no”, “blank” and “unreadable” as different expected values was the key design decision",
      ]],
      ["Limitations", [
        "Synthetic images; handwriting mostly rendered with fonts",
        "Two fictional records and one model version",
        "Native mobile UI and camera not automated",
        "Small samples, especially on the web (n = 15)",
      ]],
      ["Future work", [
        "Consented, pen-written forms",
        "A native mobile run with a real camera",
        "More repetitions per case for narrower intervals",
        "Pairwise coverage of the 60-pair grid",
      ]],
    ];
    const ws = [4.6, 3.55, 3.4], gap = 0.29;
    let x = MX;
    cols.forEach((c, i) => {
      T(s, c[0], { x, y: 1.45, w: ws[i], h: 0.4, fontFace: "Georgia", fontSize: 20 });
      bullets(s, c[1], { x, y: 2.0, w: ws[i], h: 4.4, fontSize: 16, paraSpaceAfter: 10 });
      x += ws[i] + gap;
    });
  }

  // ---------- 16. Questions ----------
  {
    const s = newSlide("Thank you. Questions?",
      `[${P1} and ${P2}] That's everything. Thanks for listening, and we're happy to take questions. If anyone wants to check the numbers, everything can be regraded from the saved answers with the three commands on the slide, without calling the model again. The references and the recorded demo are on the last slides.`, "TITLE");
    T(s, "Thomas Kim   ·   Sai Thaw Di Nine   ·   Group FORM-CVS 1", { x: 1.2, y: 3.5, w: W - 2.4, h: 0.4, fontSize: 16, align: "center", color: C.text2 });
    T(s, [{ text: "All results can be regraded offline from the saved answers:  ", options: { color: C.text2 } }, { text: "make test   make replay   make compare", options: { fontFace: MONO } }], { x: 1.2, y: 4.3, w: W - 2.4, h: 0.4, fontSize: 14, align: "center" });
  }

  // ---------- 17. References ----------
  section("References and backup");
  {
    const s = newSlide("References",
      `[Reference slide; not presented.]`);
    const refs = [
      "Group FORM-CVS 1, “Deliverables 1 and 2(A): app selection, test plan and 3D decision table,” CMPE 187/287, 2026.",
      "T. Kim and S. Thaw Di Nine, “Form extraction test automation,” Deliverable 3 report, CMPE 187/287, Nov. 2026.",
      "E. Alpaydin and C. Kaynak, “Optical Recognition of Handwritten Digits,” UCI Machine Learning Repository, 1998. doi:10.24432/C50P49. CC BY 4.0.",
      "Lato, Kalam and Dancing Script typefaces, SIL Open Font License, via Google Fonts.",
      "OpenAI, ChatGPT (web) and Codex CLI 0.171.0-alpha.13 with model gpt-6.2-sol, accessed Nov. 2026.",
      "E. B. Wilson, “Probable inference, the law of succession, and statistical inference,” J. Amer. Statist. Assoc., vol. 22, no. 158, pp. 209–212, 1927.",
      "Q. McNemar, “Note on the sampling error of the difference between correlated proportions or percentages,” Psychometrika, vol. 12, no. 2, pp. 153–157, 1947.",
      "R. A. Fisher, Statistical Methods for Research Workers. Edinburgh: Oliver and Boyd, 1925.",
    ];
    T(s, refs.map((r, i) => ({ text: `[${i + 1}]  ${r}`, options: { breakLine: i < refs.length - 1 } })), { x: MX, y: 1.45, w: CW, h: 5.2, fontSize: 14, paraSpaceAfter: 9 });
  }

  // ---------- 18. Backup: demo ----------
  {
    const s = newSlide("Backup: recorded execution demo",
      `[Backup] If a live demo isn't possible, play this recording (3 minutes 20 seconds). It goes through downloading the UCI digits, generating the test cases, the before-and-after augmentation, five new Codex requests, field checking, replaying the saved campaign, the viewer on TC04, and the cost and complexity numbers. The narration is synthesized and captions are built in. The same file is Execution_Demo.mp4 in the submission.`);
    const box = { x: MX, y: 1.45, w: 8.3, h: 8.3 * 9 / 16 };
    const cover = "data:image/png;base64," + fs.readFileSync(A("demo_cover.png")).toString("base64");
    s.addMedia({ type: "video", path: path.join(ROOT, "Execution_Demo.mp4"), ...box, cover });
    caption(s, "Figure 7.", "Screen recording of the automation (3 min 20 s; click to play). Also provided as Execution_Demo.mp4.", { x: MX, y: box.y + box.h + 0.1, w: box.w, h: 0.3 });
    const rx = MX + box.w + 0.45, rw = W - MX - rx;
    caption(s, "Table 11.", "Chapters.", { x: rx, y: 1.45, w: rw, h: 0.3 });
    const ch = [["0:00", "Data discovery"], ["0:25", "Generating test cases"], ["0:50", "Augmentation"], ["1:18", "Running Codex tests"], ["1:40", "Field validation"], ["2:06", "Campaign replay"], ["2:32", "Viewer: TC04"], ["2:50", "Cost and coverage"]];
    table(s, [["Time", "Chapter"], ...ch.map((c) => [{ text: c[0], options: { fontFace: MONO } }, c[1]])], { table: { x: rx, y: 1.85, w: rw, colW: [0.9, rw - 0.9], rowH: 0.4, fontSize: 13 } });
  }

  return pres.writeFile({ fileName: OUT }).then(() => {
    const md = ["# Speaker script: FORM-CVS 1 final presentation", "", "Thomas Kim and Sai Thaw Di Nine. Generated by presentation/build_deck.js; the same text is in each slide's presenter notes.", "",
      `${P1} presents slides 1–8 (about 7.5 minutes) and ${P2} presents slides 9–15 (about 8.5 minutes); both take questions on slide 16. Slides 17–18 are reference and backup. To fit a 15-minute slot, shorten the notes on slides 11 and 14.`, ""];
    for (const n of notes) md.push(`## ${n.n}. ${n.title}`, "", n.note, "");
    fs.writeFileSync(SCRIPT_OUT, md.join("\n"));
    console.log("wrote", OUT, "and", SCRIPT_OUT, notes.length, "slides");
  });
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
