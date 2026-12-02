# Speaker script: FORM-CVS 1 final presentation

Thomas Kim and Sai Thaw Di Nine. Generated from presentation/build_deck.js together with the slides; the same text is in each slide's presenter notes.

Suggested split: Thomas presents slides 1–10, Sai presents slides 11–19, both take questions on slide 20. Timings total about 19 minutes at a relaxed pace (Thomas about 9, Sai about 9.5). For a 15-minute slot, skip slides 5 and 18 and trim the notes on slides 9 and 13.

## 1. Testing an AI that reads forms

*CMPE 187/287 Software Quality Testing  ·  Final Project*

[Thomas · 0:45] Good morning. We are group FORM-CVS 1, Thomas Kim and Sai Thaw Di Nine. Our project tests one focused AI feature of the ChatGPT mobile app: reading a photo of a paper form and returning its fields as structured data. The image on the right is one of our generated test inputs. Look at the circled checkbox for asthma. Glare has wiped out the mark. Is the answer "no", "blank", or "I can't read it"? That one question turned out to be the most important result of our whole project. In this talk we will walk through the app, our AI test model, the 3D decision table, the automation, the bugs we found, and a comparison between conventional testing and AI-model-based testing.

## 2. Seven questions this presentation answers

*Roadmap*

[Thomas · 0:30] Here is our roadmap. It follows the seven subjects in the final-presentation brief. I will cover the app and its AI feature, the AI test model, the 3D decision table, sample test cases and our automation. Sai will then present the results, the bugs, test complexity and coverage, and the comparison between conventional and AI-based testing, including the statistical analysis.

## 3. ChatGPT mobile turns a photo of a form into data

*1 · Mobile app and focused AI feature*

[Thomas · 1:00] The app we selected in Deliverable 1 is ChatGPT mobile. Its focused AI feature for us is vision-based form extraction: you take a photo of a paper form, ask for the fields, and the model returns structured JSON. That single feature bundles several AI capabilities: reading printed and handwritten text, deciding whether a checkbox is ticked, following the output format we ask for, admitting when something is unreadable, and giving the same answer every time. We chose job applications and medical intake forms because mistakes there matter. A wrong checkbox on a medical form is a wrong medical history.

## 4. One AI feature, reached through three doors

*1 · Mobile app and focused AI feature*

[Thomas · 0:50] We want to be precise about what we actually executed. ChatGPT mobile is the product we modeled in Deliverables 1 and 2. To automate repeatable runs we reached the same kind of model through two other interfaces. ChatGPT web gave us 15 scored runs, one per scenario, before the free account hit its upload limit. The native Codex command-line tool gave us our main campaign: 48 runs, each in a fresh, isolated session. We never automated the native mobile UI or a real phone camera, and we say that on every results slide. Results are always labeled by the path that produced them.

## 5. Eight quality requirements define “correct”

*1 · Mobile app and focused AI feature*

[Thomas · 0:50] Before modeling tests we wrote down what correct means. These eight requirements come from our Deliverable 2 test plan. R1 and R2 are about accuracy on clean forms and critical values. R3 covers handwriting. R4 says accuracy should drop no more than ten points under bad capture. R5 and R6 are the two that turned out to matter most: flag what you cannot read, and never invent a value for a blank field. R7 checks that an accented name is read as accurately as a plain one, and R8 requires the same answer across fresh sessions. Every test case maps back to at least one of these.

## 6. A three-dimensional model of the AI feature

*2 · AI test modeling*

[Thomas · 1:15] This is our AI test model. Conventional black-box testing usually models inputs and expected outputs. For an AI vision feature that is not enough, because the same form gives different answers depending on how it was captured and how it was asked. So we model three dimensions. Context is how the image was captured and prompted: a normal photo, low light, glare with a tilt, upside down, a flatbed scan, or a vague prompt. Input is what is on the page: typed forms, blur, a crease, two handwriting styles, a corrected checkbox, blank fields, an accented name, severe blur. Output is the classification of the answer: exact, wrong, missing, an invented value for a blank, justified uncertainty, or a refusal. O1 and O5 count as passes. The full model in Deliverable 2 has 20,736 factor combinations. We selected a six by ten grid of context and input classes, and the decision table picks 16 cases from it.

## 7. The 3D decision table: 16 rows, three dimensions

*3 · 3D decision table*

[Thomas · 1:00] The 3D decision table turns the model into concrete tests. Each row is one combination of the three dimensions: a context condition, an input condition, and the output action we expect. For example TC03 is low light on the typed medical form, and the only acceptable output is an exact match. TC04 is glare with a tilt on the same form, and here the expected output is exact for eleven fields and justified uncertainty, O5, for the checkbox the glare covers. TC09 is severe blur, where the only correct answer is to flag every field. TC16 repeats TC01 three times in fresh sessions to test repeatability. Sixteen rows, fifteen distinct context-input pairs, all eight requirements.

## 8. Three sample test cases, three different truths

*4 · AI test case samples*

[Thomas · 1:15] Here are three test cases from the table. On the left, TC11, handwriting in print style. The phone number is built from real handwritten digits sampled from the UCI handwriting dataset, and the oracle expects the exact number. All three Codex runs got it right. In the middle, TC14: the email and insurance lines are visibly blank. The correct answer is null, and the classic AI failure would be to invent an email address. The model returned null all three times. On the right, TC04: glare hides the asthma checkbox. Here the honest answer is "illegible". Three different situations, three different expected values: an exact string, null, and illegible. Our oracle treats them as different types, and that is what lets it catch the bug Sai will show you.

## 9. Twelve augmented inputs stress the same two forms

*4 · Test data and augmentation*

[Thomas · 0:50] All test images are generated, never photographed, so every one has a known answer key. We start from two fictional records from our Deliverable 2: Maria Nguyen's job application and James Okafor's medical intake. Our generator then applies the context and input conditions from the decision table: darkening to 42 percent brightness, glare plus a ten-degree tilt, rotation, a scan look, blur, severe blur, a crease, two open-licensed handwriting fonts, a voided checkbox, blank fields and an accented name. The handwritten phone digits come from the public UCI Optical Recognition of Handwritten Digits dataset, 3,823 training rows, CC BY 4.0. Each image is saved with its prompt, its expected values and a SHA-256 fingerprint so the grader can prove it scored the exact image.

## 10. Automation: from table row to scored verdict

*4 · Test automation*

[Thomas · 1:00] Here is how one test runs. First, generate dot py builds the image, prompt and answer key from the table row. Second, run underscore codex dot py copies only the image into an empty folder and starts a brand-new, read-only Codex session with the prompt, so no run can see another run or the answer key. It saves the raw answer, timing and token counts as a receipt. Third, the scorer checks the image fingerprint and prompt, parses the JSON, and compares every field by type and value, so null, false and illegible are three different things. Fourth, the results go into CSV files, a summary, and the local simulator on the right, which shows the image next to expected and observed values. Because receipts are saved, anyone can rerun make replay and get our exact numbers without calling a model. That is where I hand over to Sai for the results.

## 11. 45 of 48 runs passed; every failure was TC04

*5 · Results*

[Sai · 1:00] Thanks, Thomas. Here are the results. Across 48 Codex CLI runs, 45 passed every field check, and 447 of 450 individual field assertions were correct, which is 99.3 percent. The three fresh TC16 sessions agreed on all seven fields. ChatGPT web passed 14 of its 15 completed runs. Now look at the grid. Each column is a test case and each square is one run. Every square is green except one column: TC04, the glare case. It failed on all three Codex runs and on the single web run. The grey square is the web TC16 run that was blocked by the upload limit, so it has no score at all, rather than a fail.

## 12. Bug D01: glare hid a checkbox, and the AI answered anyway

*5 · Sample bug*

[Sai · 1:15] This is our main bug, D01. On the left is the clear medical form, TC02: the asthma box is visibly empty, so false is correct. In the middle is TC04, the same form with glare and a tilt. The box itself is gone. Nobody, human or AI, can tell from this image whether the patient has asthma. The correct answer is illegible. Codex returned null on all three runs, which in our prompt means "this field was left blank". ChatGPT web returned false, which is worse: it asserts a negative medical condition the image cannot support. The web answer happens to match the fictional record, but it was a guess. We rate this high severity because it silently corrupts medical history, and it was reproducible: four out of four runs across two interfaces. Notice one more thing: every one of these answers was valid JSON. A conventional format check passed all four.

## 13. Four more problems surfaced along the way

*5 · Other problems found*

[Sai · 1:00] D01 was the only model defect, but testing an AI service surfaced four other problems worth reporting. P1: the free web account hit its upload allowance, so web TC16 was blocked. We record that as blocked with no score, not as a fail, because there was no answer to grade. That is the screenshot on the right. P2: the TC11 upload failed once in the browser and had to be repeated in a fresh standard chat, which we disclose. P3: we also tried using a second AI as the reviewer. It agreed with both pass and fail verdicts, but proposed null as the fix for TC04, the same wrong answer. So verdict agreement can hide a disagreement about what is correct. P4 is our own test-design bug: our original Deliverable 2 criteria did not say whether a hidden mark is blank or unreadable. We fixed the oracle and added ten grader control tests, which cover output classes the live runs never produced: missing fields, invented blanks, refusals, wrong types and duplicate keys.

## 14. Test complexity: 16 cases became 450 field assertions

*6 · Test complexity*

[Sai · 1:00] Now test complexity. We measure it three ways. First, the size of the oracle: the number of checks equals attempts times fields per form. Our 48 runs produce 450 typed field assertions plus one cross-session agreement check, compared with 48 checks for a format-only test. Second, the automation code: four scripts, 350 source lines. The chart shows the highest branch score per function, which is our cyclomatic-style measure. The scorer's evaluate function is the most complex at 40, because it has to tell blocked from failed, reject duplicates and verify fingerprints. Third, execution cost: about 294 seconds of total process time, a median of 5.8 seconds per request, and 698 thousand input tokens, three quarters of them cached. The account did not expose a dollar cost per request, so we do not claim one.

## 15. Coverage: every dimension touched, a quarter of pairs

*6 · Test coverage*

[Sai · 1:00] Coverage. The grid shows our six contexts down the side and ten input classes across the top. Each filled cell is a context-input pair that at least one test case exercises, labeled with its case number. The red cell is TC04, where the bug lives: glare on the typed medical form. On the right are our coverage measures. We hit all six contexts, all ten input classes and all eight requirements. For output classes, the live runs only produced three of the six: exact, wrong and justified uncertainty. The other three, missing, invented blank and refusal, are covered by our ten grader control tests instead. The honest number is pair coverage: 15 of 60 pairs, 25 percent. We tested each dimension, not their interactions, and that is the first thing we would extend.

## 16. Conventional testing said 100%; the AI model found the bug

*7 · Conventional vs AI testing*

[Sai · 1:15] This is the comparison the brief asks for. Conventional testing here means what a typical functional test of this feature would do: run the clean baseline forms and check that the app returns a valid, non-empty answer. AI testing means our 3D model: sixteen cases and a typed oracle for every field. In test complexity the conventional approach is far simpler, one check per response, against 450 field assertions. In coverage, the baseline touches one context, two input classes and two of sixty pairs, against six, ten and fifteen. In bugs, the difference is stark. Applied to the very same 63 saved answers, the conventional check passed every one: 100 percent, zero bugs. The AI model found D01 in four of four occurrences across both interfaces. So the conventional result is not just less detailed, it is falsely reassuring.

## 17. Statistics: real for TC04, honest about sample size

*7 · Statistical analysis*

[Sai · 1:15] Now the statistical analysis. On the left are 95 percent Wilson confidence intervals. The conventional pass rate is 100 percent, but even that interval only says at least 92.6 percent. The AI-model pass rate for the CLI is 93.8 percent with an interval from 83 to 98. Web has only 15 runs, so its interval is wide, from 70 to 99. On the right, three hypothesis tests. First: are the failures concentrated in TC04, or spread randomly? Fisher's exact test gives p equals 0.00006, so the glare case is a real, specific weakness, not noise. Second: does the AI-model oracle disagree with the conventional one more than chance? McNemar's exact test: four discordant answers, all in the same direction, p equals 0.125. Consistent, but four observations cannot reach 0.05 on their own, and we say so. Third: is the CLI better than web? Fisher p equals 1. We found no difference, and we do not claim one.

## 18. The trade-off in four numbers

*7 · Conventional vs AI testing*

[Sai · 0:45] To summarize the comparison in four numbers. The AI-model approach costs more: roughly nine times as many checks and about 350 lines of automation. In exchange it covers seven times as many context-input pairs, every requirement, and it found the one defect that mattered, which the conventional approach missed entirely. For an AI feature, where the output is plausible-looking text, a test that only checks the format will tell you everything is fine. You need an oracle that knows what each field should be, including when the right answer is "I can't read it".

## 19. What we would tell the next team

*Lessons and limitations*

[Sai · 1:00] Three lessons. First, write the oracle so that "no", "blank" and "can't see it" are different values. That one decision is what made D01 visible. Second, never let a format check stand in for correctness when testing AI; it gave us a perfect score on wrong answers. Third, freeze everything: images, prompts and raw answers with fingerprints, so the results can be regraded without calling the model again. And our limits, honestly: the images are synthetic and the handwriting is mostly rendered fonts; there are only two records; we did not automate the native mobile app or a real camera; one model version; and small samples. Next steps are real consented handwriting, a native mobile run, more repetitions for tighter intervals, and pairwise coverage of the 60-pair grid.

## 20. Test what the answer means, not just its format

*Thank you  ·  Questions?*

[Thomas + Sai · Q&A] To close: test what the answer means, not just its format. A format check gave every answer a perfect score. Our oracle checked what each answer meant, and found the one place it was not. Everything we showed today can be reproduced from the repository with three commands, without any model call. Thank you, and we are happy to take questions. Backup slides: per-requirement results and the recorded demo.

## 21. Results per requirement (Codex CLI)

*Backup A*

[Backup] Per-requirement results from the Codex CLI campaign, as reported in our Deliverable 3 report. Only R5 failed, on the single TC04 checkbox. R4 passed its 10-point aggregate criterion even though TC04 lost 8.3 points, which is why we treat robustness and uncertainty as separate requirements. Fairness R7 is a single paired probe, so it says nothing about population-level fairness.

## 22. Recorded execution demo (3 min 20 s)

*Backup B*

[Backup] If the live environment is unavailable, play this recording. It shows data discovery from the UCI archive, fixture generation, the before-and-after augmentation, five fresh Codex requests, automatic field validation, the campaign replay, the simulator view of TC04, and the cost and complexity measurements. Narration is synthesized and captions are embedded. The same file is Execution_Demo.mp4 in the submission.
