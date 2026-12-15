#!/usr/bin/env python3
"""Validate Chitra Rx contract v2.0.0: schema, fixtures, API_CONTRACT.md and SRS.md agree.

Usage (from the repository root):
    pip install jsonschema
    python docs/contract/validate_contract.py [--write-report]

Exit status 0 only if every check passes. Nothing is reported as passed unless it ran.
"""
import copy, json, re, sys
from pathlib import Path
from jsonschema import Draft202012Validator as V

ROOT = Path(__file__).resolve().parents[2]
CON, FIX = ROOT / "docs" / "contract", ROOT / "fixtures"
RESULTS = []  # (id, title, ok, detail)


def check(cid, title):
    def deco(fn):
        try:
            detail = fn()
            RESULTS.append((cid, title, True, detail or ""))
        except AssertionError as e:
            RESULTS.append((cid, title, False, str(e)))
        except Exception as e:  # a crash is a failure, never a pass
            RESULTS.append((cid, title, False, f"{type(e).__name__}: {e}"))
        return fn
    return deco


SCHEMA = json.loads((ROOT / "schema.json").read_text(encoding="utf-8")) if (ROOT / "schema.json").exists() else {}
DEFS = SCHEMA.get("$defs", {})
API = (CON / "API_CONTRACT.md").read_text(encoding="utf-8")
SRS = (CON / "SRS.md").read_text(encoding="utf-8")
load = lambda n: json.loads((FIX / n).read_text(encoding="utf-8"))
FIXTURES = {"prescription.json": "ExtractionResponse", "prescription_patient.json": "ExtractionResponse",
            "readback.json": "ReadbackResponse", "plan_request.json": "PlanRequest", "plan.json": "PlanResponse"}


def errors(defname, inst):
    wrapper = {"$schema": SCHEMA["$schema"], "$defs": DEFS, "$ref": f"#/$defs/{defname}"}
    return [e.message[:100] for e in V(wrapper).iter_errors(inst)]


@check("C01", "schema.json parses as JSON")
def _():
    assert SCHEMA, "schema.json missing or empty"
    return f"{len(DEFS)} definitions"


@check("C02", "schema.json is a valid JSON Schema (draft 2020-12)")
def _():
    V.check_schema(SCHEMA)


@check("C03", "every fixture validates against its schema type")
def _():
    bad = {f: errors(d, load(f)) for f, d in FIXTURES.items() if errors(d, load(f))}
    assert not bad, str(bad)
    return ", ".join(f"{f} as {d}" for f, d in FIXTURES.items())


@check("C04", "every fixture matches exactly one top-level message type (confirmed and unverified cannot be confused)")
def _():
    root = V(SCHEMA)
    for f in FIXTURES:
        n = sum(1 for sub in SCHEMA["oneOf"] if not errors(sub["$ref"].split("/")[-1], load(f)))
        assert n == 1, f"{f} matches {n} types"
    assert errors("PlanResponse", load("prescription_patient.json")), "patient extraction accepted as a plan"
    assert errors("ExtractionResponse", load("plan.json")), "plan accepted as an extraction"
    assert root.is_valid(load("plan.json"))


def mutants():
    ext, pat, plan, req, rb = (load(n) for n in ["prescription.json", "prescription_patient.json", "plan.json", "plan_request.json", "readback.json"])
    def m(base, fn):
        c = copy.deepcopy(base); fn(c); return c
    S = lambda **k: {"morning": 0, "noon": 0, "night": 0, **k}
    return [
        ("plan status unverified", "PlanResponse", m(plan, lambda c: c.update(status="unverified"))),
        ("plan source patient_upload", "PlanResponse", m(plan, lambda c: c.update(source="patient_upload"))),
        ("plan status verified_demo", "PlanResponse", m(plan, lambda c: c.update(status="verified_demo"))),
        ("plan without status", "PlanResponse", m(plan, lambda c: c.pop("status"))),
        ("plan markers swapped", "PlanResponse", m(plan, lambda c: c["drugs"].reverse())),
        ("plan duplicate marker", "PlanResponse", m(plan, lambda c: c["drugs"][1].update(marker_colour="blue", marker_shape="circle"))),
        ("plan external audio URL", "PlanResponse", m(plan, lambda c: c["drugs"][0]["audio"].update(morning="https://x.example/a.mp3"))),
        ("plan audio key missing", "PlanResponse", m(plan, lambda c: c["drugs"][0]["audio"].pop("noon"))),
        ("plan as-needed key missing", "PlanResponse", m(plan, lambda c: c["drugs"][0]["audio"].pop("as_needed"))),
        ("as-needed clip on scheduled drug", "PlanResponse", m(plan, lambda c: c["drugs"][0]["audio"].update(as_needed="/audio/as-needed.mp3"))),
        ("slot clip on as-needed drug", "PlanResponse", m(plan, lambda c: c["drugs"][2]["audio"].update(morning="/audio/as-needed.mp3"))),
        ("external as-needed audio URL", "PlanResponse", m(plan, lambda c: c["drugs"][2]["audio"].update(as_needed="https://x.example/a.mp3"))),
        ("plan with six drugs", "PlanResponse", m(plan, lambda c: c["drugs"].extend([copy.deepcopy(c["drugs"][0]) for _ in range(2)]))),
        ("plan drug name null", "PlanResponse", m(plan, lambda c: c["drugs"][0].update(name=None))),
        ("extraction status verified", "ExtractionResponse", m(ext, lambda c: c.update(status="verified"))),
        ("extraction source pharmacist_review", "ExtractionResponse", m(ext, lambda c: c.update(source="pharmacist_review"))),
        ("extraction without extraction_id", "ExtractionResponse", m(ext, lambda c: c.pop("extraction_id"))),
        ("extraction marker on a drug", "ExtractionResponse", m(ext, lambda c: c["drugs"][0].update(marker_colour="blue"))),
        ("QID with a three-slot schedule", "ExtractionResponse", m(ext, lambda c: c["drugs"][4].update(slots={"morning": 1, "noon": 1, "night": 1}))),
        ("as-needed with slots", "ExtractionResponse", m(ext, lambda c: c["drugs"][2].update(slots=S(morning=1)))),
        ("sos without as_needed", "ExtractionResponse", m(ext, lambda c: c["drugs"][2].update(as_needed=False))),
        ("stat with days", "ExtractionResponse", m(ext, lambda c: c["drugs"][4].update(flags=["stat"], days=3))),
        ("one slot null", "ExtractionResponse", m(ext, lambda c: c["drugs"][0].update(slots={"morning": 1, "noon": None, "night": 1}))),
        ("food 'AC'", "ExtractionResponse", m(ext, lambda c: c["drugs"][0].update(food="AC"))),
        ("form key missing", "ExtractionResponse", m(ext, lambda c: c["drugs"][0].pop("form"))),
        ("needs_review path on strength", "ExtractionResponse", m(ext, lambda c: c["needs_review"].append("drugs[0].strength"))),
        ("needs_review duplicate", "ExtractionResponse", m(ext, lambda c: c["needs_review"].append(c["needs_review"][0]))),
        ("confidence above 1", "ExtractionResponse", m(ext, lambda c: c["drugs"][0]["confidence"].update(name=1.5))),
        ("readback source pharmacist_upload", "ReadbackResponse", m(rb, lambda c: c.update(source="pharmacist_upload"))),
        ("readback audio empty string", "ReadbackResponse", m(rb, lambda c: c.update(audio=""))),
        ("plan request with status", "PlanRequest", m(req, lambda c: c.update(status="verified"))),
        ("plan request with source", "PlanRequest", m(req, lambda c: c.update(source="pharmacist_review"))),
        ("plan request with confirmed", "PlanRequest", m(req, lambda c: c.update(confirmed=True))),
        ("plan request with needs_review", "PlanRequest", m(req, lambda c: c.update(needs_review=[]))),
        ("plan request without extraction_id", "PlanRequest", m(req, lambda c: c.pop("extraction_id"))),
        ("plan request language fr", "PlanRequest", m(req, lambda c: c.update(language="fr"))),
        ("plan request, zero drugs", "PlanRequest", m(req, lambda c: c.update(drugs=[]))),
        ("plan request, six drugs", "PlanRequest", m(req, lambda c: c.update(drugs=[copy.deepcopy(req["drugs"][0]) for _ in range(6)]))),
        ("plan request, marker field", "PlanRequest", m(req, lambda c: c["drugs"][0].update(marker_colour="blue"))),
        ("plan request, qid flag", "PlanRequest", m(req, lambda c: c["drugs"][0].update(flags=["qid"]))),
        ("plan request, stat flag", "PlanRequest", m(req, lambda c: c["drugs"][0].update(flags=["stat"]))),
        ("plan request, name null", "PlanRequest", m(req, lambda c: c["drugs"][0].update(name=None))),
        ("plan request, form null", "PlanRequest", m(req, lambda c: c["drugs"][0].update(form=None))),
        ("plan request, food null", "PlanRequest", m(req, lambda c: c["drugs"][0].update(food=None))),
        ("plan request, scheduled drug with null slots", "PlanRequest", m(req, lambda c: c["drugs"][0].update(slots=None))),
        ("plan request, scheduled drug all zero", "PlanRequest", m(req, lambda c: c["drugs"][0].update(slots=S()))),
        ("plan request, scheduled drug days null", "PlanRequest", m(req, lambda c: c["drugs"][0].update(days=None))),
        ("plan request, as-needed with slots", "PlanRequest", m(req, lambda c: c["drugs"][2].update(slots=S(morning=1)))),
        ("plan request, slot 5", "PlanRequest", m(req, lambda c: c["drugs"][0]["slots"].update(morning=5))),
        ("plan request, slot 0.3", "PlanRequest", m(req, lambda c: c["drugs"][0]["slots"].update(morning=0.3))),
        ("plan request, days 0", "PlanRequest", m(req, lambda c: c["drugs"][0].update(days=0))),
        ("error with list detail", "ErrorResponse", {"detail": [{"msg": "x"}]}),
        ("error with extra key", "ErrorResponse", {"detail": "x", "code": 1}),
    ]


@check("C05", "unsafe or malformed variants are rejected (fail closed)")
def _():
    cases = mutants()
    accepted = [n for n, d, inst in cases if not errors(d, inst)]
    assert not accepted, "accepted: " + "; ".join(accepted)
    return f"{len(cases)} invalid variants, all rejected"


@check("C06", "every JSON example in API_CONTRACT.md validates")
def _():
    blocks = re.findall(r"<!-- validate: (\w+) -->\s*```json\n(.*?)```", API, re.S)
    assert blocks, "no marked examples found"
    for d, body in blocks:
        e = errors(d, json.loads(body))
        assert not e, f"{d} example: {e}"
    return f"{len(blocks)} examples"


def props(d):
    return set(DEFS[d]["properties"]), set(DEFS[d]["required"])


def table_fields(heading):
    sec = API.split(heading, 1)[1].split("\n### ", 1)[0].split("\n## ", 1)[0]
    rows = [r for r in sec.split("\n") if r.startswith("| `")]
    return [(re.match(r"\| `(\w+)`", r).group(1), [c.strip() for c in r.split("|")[1:-1]]) for r in rows]


@check("C07", "API_CONTRACT field tables match the schema (names and required keys)")
def _():
    p, r = props("ExtractedDrug")
    t = [n for n, _ in table_fields("### 3.1 Extracted medicine")]
    assert set(t) == p == r, f"3.1 table {sorted(set(t) ^ p)}"
    p, r = props("ConfirmedDrug")
    rows = table_fields("### 3.2 Confirmed medicine")
    assert {n for n, _ in rows} == p, f"3.2 names differ {sorted({n for n, _ in rows} ^ p)}"
    assert {n for n, c in rows if c[2].lower() == "yes"} == r, "3.2 required column differs from schema"
    extra = {n for n, _ in table_fields("### 3.3 Planned medicine")}
    assert extra == {"marker_colour", "marker_shape", "audio"}
    assert props("PlanDrug")[0] == p | extra
    for name, defn in [("ExtractionResponse", "5.1 `POST /extract`"), ("PlanRequest", "5.3 `POST /plan`")]:
        sec = API.split("### " + defn, 1)[1].split("\n### ", 1)[0]
        listed = set(re.findall(r"\| `(\w+)` \|", sec))
        assert set(DEFS[name]["properties"]) <= listed, f"{name} fields not described: {set(DEFS[name]['properties']) - listed}"
    return "3.1, 3.2, 3.3 and the extract/plan response and request fields"


@check("C08", "every endpoint in API_CONTRACT.md is in the SRS, and every endpoint the SRS names is in the contract or listed as deferred")
def _():
    heads = re.findall(r"^### 5\.\d `(GET|POST) (/[^`]*)`", API, re.M)
    contract = {f"{m} {p}" for m, p in heads}
    assert contract == {"POST /extract", "POST /readback", "POST /plan", "GET /plan/{plan_id}"} | {c for c in contract if c.startswith("GET /audio")}, contract
    for e in contract:
        if "/audio" in e:
            continue
        assert e.split(" ")[1] in SRS, f"{e} not mentioned in SRS.md"
    named = set(re.findall(r"(?:GET|POST) (/[a-z][a-z0-9/_{}-]*)", SRS))
    sec6 = API.split("## 6. Not in Contract v2", 1)[1].split("\n## ", 1)[0]
    for path in named:
        ok = any(c.split(" ")[1] == path for c in contract) or path in sec6
        assert ok, f"SRS names {path}: not in contract and not in section 6"
    return f"{len(contract)} endpoints; SRS names {sorted(named)}"


@check("C09", "every SRS Appendix A field exists in the schema")
def _():
    app = SRS.split("## Appendix A", 1)[1].split("## Appendix B", 1)[0]
    names = set()
    for row in app.split("\n"):
        if row.startswith("|"):
            first = row.split("|")[1]
            for tok in re.findall(r"`([^`]+)`", first):
                names.add(re.sub(r"^drugs\[\]\.?", "", tok))
    names -= {""}
    known = {k for d in DEFS.values() for k in d.get("properties", {})}
    missing = sorted(n for n in names if n not in known)
    assert not missing, f"missing from schema: {missing}"
    assert "mode" in API and "Mode" in DEFS
    return f"{len(names)} Appendix A fields"


@check("C10", "enum values agree across schema, API_CONTRACT.md and SRS.md; no retired values")
def _():
    enums = {"Language": DEFS["Language"]["enum"], "Mode": DEFS["Mode"]["enum"], "Form": DEFS["Form"]["enum"], "Food": DEFS["Food"]["enum"],
             "Flag": DEFS["Flag"]["enum"], "MarkerColour": DEFS["MarkerColour"]["enum"], "MarkerShape": DEFS["MarkerShape"]["enum"],
             "status": ["unverified", "verified"], "source": ["pharmacist_upload", "patient_upload", "pharmacist_review"]}
    for n, vals in enums.items():
        for v in vals:
            assert f"`{v}`" in API, f"{n}.{v} missing from API_CONTRACT.md"
            assert v in SRS, f"{n}.{v} missing from SRS.md"
    app = SRS.split("## Appendix A", 1)[1].split("## Appendix B", 1)[0]
    for line, key in [("tablet, capsule, syrup, injection, drops, other", "Form"), ("blue, orange, black, yellow, pink", "MarkerColour"),
                      ("circle, square, triangle, star, diamond", "MarkerShape"), ("before, after, any", "Food")]:
        assert line in app and line.replace(" ", "").split(",") == DEFS[key]["enum"], f"SRS Appendix A {key} list differs"
    blob = json.dumps(SCHEMA)
    assert "verified_demo" not in blob and "preview" not in blob.lower(), "retired or deferred value in schema"
    return "forms, food, flags, languages, markers, status, source, mode"


@check("C11", "fixtures obey the contract's cross-field rules and needs_review derivation")
def _():
    for fname in ["prescription.json", "prescription_patient.json"]:
        ex = load(fname)
        want = set()
        for i, d in enumerate(ex["drugs"]):
            for f, c in d["confidence"].items():
                if c < 0.8:
                    want.add(f"drugs[{i}].{f}")
            for f in ["name", "form", "food"]:
                if d[f] is None:
                    want.add(f"drugs[{i}].{f}")
            if d["slots"] is None and not d["as_needed"]:
                want.add(f"drugs[{i}].slots")
            if d["days"] is None and not d["as_needed"]:
                want.add(f"drugs[{i}].days")
            if set(d["flags"]) & {"qid", "sos", "stat"}:
                want.add(f"drugs[{i}].slots")
            if d["slots"] and any(v % 1 for v in d["slots"].values()):
                want.add(f"drugs[{i}].slots")
            if d["sig_text"] and re.search(r"\b(OD|QD)\b", d["sig_text"], re.I):
                want.add(f"drugs[{i}].slots")
        got = set(ex["needs_review"])
        assert got == want, f"{fname}: needs_review differs; missing {sorted(want - got)}, extra {sorted(got - want)}"
        n = len(ex["drugs"])
        assert all(int(re.search(r"\[(\d+)\]", p).group(1)) < n for p in got), "index out of range"
    return "needs_review equals the derived set in both extraction fixtures"


@check("C12", "unreadable values stay null; no fixture turns them into 0 or any")
def _():
    ex, pt = load("prescription.json"), load("prescription_patient.json")
    assert ex["drugs"][3]["food"] is None and ex["drugs"][3]["days"] is None and ex["drugs"][3]["strength"] is None
    p = pt["drugs"][2]
    assert p["sig_text"] is None and p["slots"] is None and p["food"] is None and p["days"] is None
    assert ex["drugs"][2]["slots"] is None and ex["drugs"][4]["slots"] is None
    assert any(v == 0.5 for d in ex["drugs"] if d["slots"] for v in d["slots"].values()), "no half dose example"
    return "null food, days, strength, sig_text and slots examples present; half dose, as-needed and QID examples present"


@check("C13", "the same synthetic prescription is consistent across prescription, plan_request and plan")
def _():
    ex, req, plan, pt = load("prescription.json"), load("plan_request.json"), load("plan.json"), load("prescription_patient.json")
    assert req["extraction_id"] == ex["extraction_id"] and req["language"] == plan["language"]
    keys = ["name", "strength", "form", "sig_text", "slots", "food", "days", "as_needed", "flags", "notes"]
    edits = []
    for c, p in zip(req["drugs"], plan["drugs"]):
        assert {k: p[k] for k in keys} == {k: c[k] for k in keys}, f"plan differs from request for {c['name']}"
        src = [d for d in ex["drugs"] if d["sig_text"] == c["sig_text"] and d["name"] == c["name"]]
        assert len(src) == 1, f"{c['name']} not found once in extraction"
        diff = sorted(k for k in keys if src[0][k] != c[k])
        if diff:
            edits.append((c["name"], diff))
    assert edits == [("Amoxicillin", ["days", "food"])], f"unexpected edits {edits}"
    dropped = [d["name"] for d in ex["drugs"] if d["name"] not in [c["name"] for c in req["drugs"]]]
    assert dropped == ["Cefalexin"] and "qid" in ex["drugs"][4]["flags"]
    assert ex["drugs"][0] == pt["drugs"][0], "Metformin differs between extraction fixtures"
    assert len(plan["drugs"]) == len(req["drugs"])
    return f"edits {edits}; removed {dropped}"


@check("C14", "plan fixture: markers in fixed order and audio matches scheduled/as-needed medicines")
def _():
    plan = load("plan.json")
    order = list(zip(DEFS["MarkerColour"]["enum"], DEFS["MarkerShape"]["enum"]))
    assert [(d["marker_colour"], d["marker_shape"]) for d in plan["drugs"]] == order[:len(plan["drugs"])]
    paths = []
    for d in plan["drugs"]:
        for slot in ("morning", "noon", "night"):
            path = d["audio"][slot]
            dose = (d["slots"] or {}).get(slot, 0)
            assert (path is not None) == (dose > 0), f"{d['name']} {slot}: dose {dose} audio {path}"
            if path:
                paths.append(path)
        if d["as_needed"]:
            assert all(d["audio"][slot] is None for slot in ("morning", "noon", "night")), (
                f"{d['name']} has a slot clip despite being as-needed"
            )
        else:
            assert d["audio"]["as_needed"] is None, f"{d['name']} has an inapplicable as-needed clip"
        if d["audio"]["as_needed"]:
            paths.append(d["audio"]["as_needed"])
    assert len(paths) == len(set(paths)), "duplicate audio paths"
    assert (plan["status"], plan["source"]) == ("verified", "pharmacist_review")
    return f"{len(paths)} placeholder clips"


@check("C15", "no real patient data (heuristic scan of fixtures and contract docs)")
def _():
    pat = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+|\b\d{10}\b|\b\d{4}[ -]\d{4}[ -]\d{4}\b|\+\d{2}[ -]?\d{5}")
    hits = []
    for f in [*FIX.glob("*.json"), FIX / "README.md", CON / "API_CONTRACT.md", CON / "CONTRACT_VERSION.md"]:
        hits += [(f.name, m) for m in pat.findall(f.read_text(encoding="utf-8"))]
    assert not hits, hits
    return "no emails, phone numbers or ID numbers found. This is a pattern scan, not proof"


@check("C16", "relative links in the contract documents and fixtures README resolve")
def _():
    n = 0
    for f in [*CON.glob("*.md"), FIX / "README.md"]:
        text = f.read_text(encoding="utf-8")
        if f.name == "SRS.md":  # the verbatim body has links relative to docs/, so only the freeze notice is checked
            text = text.split("## 1. Introduction", 1)[0]
        for target in re.findall(r"\]\(([^)#]+)(?:#[^)]*)?\)", text):
            if target.startswith("http"):
                continue
            n += 1
            assert (f.parent / target).resolve().exists(), f"{f.name}: broken link {target}"
    return f"{n} links"


def report():
    ok = all(r[2] for r in RESULTS)
    out = ["# Contract validation", "",
           "Contract v2.0.0, approved 15 Dec 2026. Produced by `python docs/contract/validate_contract.py --write-report`. Any check that failed would appear as FAIL; nothing below is marked passed unless it ran.", "",
           f"**Result: {'all ' + str(len(RESULTS)) + ' automated checks passed' if ok else 'FAILURES PRESENT'}.**", "",
           "## Automated checks", "", "| ID | Check | Result | Detail |", "|---|---|---|---|"]
    out += [f"| {i} | {t} | {'PASS' if o else 'FAIL'} | {d.replace('|', '/')} |" for i, t, o, d in RESULTS]
    out += ["", "## Checks run by hand for v2", "",
            "| Check | Result |", "|---|---|",
            "| `SRS.md` equals the SRS v0.3 working-tree file `docs/04_SRS_Chitra_Rx.md` (SHA-256 `5e271ea7...13b282`, 37,883 bytes) once the contract notice block is removed | PASS (byte-identical). Not repeatable from this repository, because that source was an uncommitted file |",
            "| No contradiction between SRS amendments A1 to A8 and `API_CONTRACT.md` | Read through by hand; no automated test exists for prose |", "",
            "## Not checked, and limits", "",
            "- This validator checks contract artifacts, not backend or frontend execution. Run the respective implementation test suites separately.",
            "- JSON Schema cannot express some rules, so they are **not machine-checked**: the A7 `sig_text` match against the stored extraction, `needs_review` derivation from the table or model disagreement (C11 checks only the fixtures), that `sig_text` excludes the name and strength, that an extraction id is unknown after a restart, and 403 versus 422 ordering.",
            "- C11 and C13 test the two extraction fixtures and one plan, not every possible prescription.",
            "- The verbatim SRS body contains a link (`plans/00_start_here.md`) written relative to `docs/`; it does not resolve from `docs/contract/`. Only the freeze notice at the top of `SRS.md` is link-checked.",
            "- Audio paths in the fixtures are placeholders; no deployable MP3 files are checked in.",
            "- Reviewed Tamil and Hindi wording (SRS Appendix D item 13) is outside this contract.",
            "- A1 to A7 record the earlier project-lead approvals; A8 and C10 record the approved v2 audio contract. C1 to C8 remain unapproved interpretations.", ""]
    (CON / "CONTRACT_VALIDATION.md").write_text("\n".join(out), encoding="utf-8")


if __name__ == "__main__":
    for i, t, o, d in RESULTS:
        print(f"{'PASS' if o else 'FAIL'} {i} {t}" + (f"\n     {d}" if d else ""))
    if "--write-report" in sys.argv:
        report()
    sys.exit(0 if all(r[2] for r in RESULTS) else 1)
