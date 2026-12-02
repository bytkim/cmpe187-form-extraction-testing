"""Compare a conventional test oracle with the AI test model on the same saved outputs.

Conventional testing here means what a typical functional suite would do without the
3D AI test model: run only the clear baseline forms and accept any well-formed answer
(a nonempty JSON object, or a nonempty summary for the prose case). The AI test model
uses all 16 decision-table rows and checks every field against its oracle, including
null, false and [illegible] as distinct values.

Reads the attempt CSVs written by score.py, so it needs no model call or network.
Python standard library only.
"""
import argparse
import csv
import json
from math import comb, sqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASELINE = ("TC01", "TC02")  # the two clear-capture forms a conventional suite would run
GRID = 6 * 10  # selected contexts x selected input classes


def wilson(k, n, z=1.959964):
    """95% Wilson score interval for k successes in n trials."""
    if n == 0:
        return None
    p = k / n
    centre = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [round(max(0.0, centre - half), 4), round(min(1.0, centre + half), 4)]


def mcnemar_exact(b, c):
    """Two-sided exact McNemar p-value for b and c discordant pairs."""
    n = b + c
    if n == 0:
        return 1.0
    tail = sum(comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n
    return min(1.0, 2 * tail)


def fisher_exact(a, b, c, d):
    """Two-sided Fisher exact p-value for the 2x2 table [[a, b], [c, d]]."""
    row1, col1, n = a + b, a + c, a + b + c + d

    def prob(x):
        return comb(row1, x) * comb(n - row1, col1 - x) / comb(n, col1)

    observed = prob(a)
    low, high = max(0, col1 - (n - row1)), min(row1, col1)
    return min(1.0, sum(prob(x) for x in range(low, high + 1) if prob(x) <= observed * (1 + 1e-9)))


def rate(k, n):
    return dict(k=k, n=n, rate=round(k / n, 4) if n else None, ci95=wilson(k, n))


def cohort(stats_dir):
    rows = list(csv.DictReader((stats_dir / "attempts.csv").open()))
    done = [r for r in rows if r["status"] != "BLOCKED"]
    conv = [r["conventional_pass"] == "True" for r in done]
    ai = [r["status"] == "PASS" for r in done]
    base = [r for r in done if r["id"] in BASELINE]
    fails = {}
    for r in done:
        fails.setdefault(r["id"], [0, 0])[r["status"] == "PASS"] += 1
    worst = max(fails, key=lambda k: fails[k][0])
    rest = [sum(v[i] for k, v in fails.items() if k != worst) for i in (0, 1)]
    return dict(
        attempts=len(done),
        blocked=len(rows) - len(done),
        conventional_pass=rate(sum(conv), len(done)),
        ai_model_pass=rate(sum(ai), len(done)),
        ai_field_correct=rate(sum(int(r["correct"]) for r in done), sum(int(r["total"]) for r in done)),
        failures_detected=dict(conventional=sum(not x for x in conv), ai_model=sum(not x for x in ai)),
        baseline_only_failures=sum(r["status"] != "PASS" for r in base),
        failure_concentration=dict(case=worst, case_fail=fails[worst][0], case_pass=fails[worst][1],
                                   other_fail=rest[0], other_pass=rest[1],
                                   fisher_p=round(fisher_exact(fails[worst][0], fails[worst][1], *rest), 6)),
        mcnemar=dict(conv_pass_ai_fail=sum(c and not a for c, a in zip(conv, ai)),
                     conv_fail_ai_pass=sum(a and not c for c, a in zip(conv, ai))),
    )


def coverage(cases, ids=None):
    chosen = [c for c in cases if ids is None or c["id"] in ids]
    pairs = {(c["context"], c["input"]) for c in chosen}
    return dict(scenarios=len(chosen), contexts=len({c["context"] for c in chosen}), inputs=len({c["input"] for c in chosen}),
                pairs=len(pairs), grid_share=round(len(pairs) / GRID, 4),
                requirements=len({r for c in chosen for r in c["requirements"]}),
                expected_fields=sum(len(c["oracle"]) for c in chosen))


def compare(stats, fixtures):
    cases = json.loads((fixtures / "manifest.json").read_text())
    cohorts = {name: cohort(stats / name) for name in ("codex-cli", "chatgpt-web")}
    for c in cohorts.values():
        m = c["mcnemar"]
        m["p_two_sided"] = round(mcnemar_exact(m["conv_pass_ai_fail"], m["conv_fail_ai_pass"]), 4)
    pooled_b = sum(c["mcnemar"]["conv_pass_ai_fail"] for c in cohorts.values())
    pooled_c = sum(c["mcnemar"]["conv_fail_ai_pass"] for c in cohorts.values())
    cli, web = cohorts["codex-cli"]["ai_model_pass"], cohorts["chatgpt-web"]["ai_model_pass"]
    return dict(
        definitions=dict(
            conventional="baseline forms TC01-TC02 only; pass = nonempty JSON object (or nonempty summary)",
            ai_model="16-row 3D decision table; pass = every field matches its oracle (null, false, [illegible] distinct)"),
        coverage=dict(conventional=coverage(cases, BASELINE), ai_model=coverage(cases), selected_grid=GRID),
        cohorts=cohorts,
        pooled_mcnemar=dict(conv_pass_ai_fail=pooled_b, conv_fail_ai_pass=pooled_c,
                            p_two_sided=round(mcnemar_exact(pooled_b, pooled_c), 4)),
        cli_vs_web_fisher_p=round(fisher_exact(cli["k"], cli["n"] - cli["k"], web["k"], web["n"] - web["k"]), 4),
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--stats", type=Path, default=ROOT.parent / "statistics")
    p.add_argument("--fixtures", type=Path, default=ROOT / "fixtures")
    p.add_argument("--out", type=Path, help="optional JSON output path")
    a = p.parse_args()
    text = json.dumps(compare(a.stats, a.fixtures), indent=2) + "\n"
    if a.out:
        a.out.write_text(text)
    print(text, end="")
