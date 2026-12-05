#!/usr/bin/env python3
"""
Convert a plant's monthly "daily operation" workbook (one sheet per month: raw
materials fed per substrate, CHP operating hours / MWh, CH4 %, comments) into
the JSON the demo build can load instead of its synthetic data.

    python3 -I tools/import_daily_report.py REPORT.xlsx OUT.json [--name "Plant name"] [--digesters 3000,3000,2000]
                                            [--eta-el 0.40] [--substrates PROPS.xlsx [--substrates-sheet NAME]]
                                            [--shift-sheet "SHEET=+1" …]

--digesters: active volume (m³) of each digester. The report's feed is for the whole plant,
so OLR / HRT are computed on the total volume; the split per digester is not guessed.
--eta-el: electrical efficiency of the CHP (fraction, e.g. 0.42); otherwise the indicative 0.40.
--substrates: a sheet with the plant's own substrate data (columns «substrate», «DM %», «VS/DM %»,
«m3 CH4/tVS», optional «% CH4» and «euro/m3ch4»). Rows are matched to the report's substrates by
PROPS_ALIAS; unmatched rows are listed, never guessed. --substrates-sheet picks the sheet (default: the first).
--shift-sheet: a sheet whose dates were copied from another month and never updated (check the cumulative
hours / MWh counters against the neighbouring sheets first): its dates are moved by that many months.

* Columns are matched by header name (the layout changes over the years); the
  header row is the one containing "pig". Unknown columns are reported, not guessed.
* A date found in several sheets keeps the row from the sheet whose month it
  belongs to, then the most complete one.
* Physical limits (hours 0–24, CH4 0–100 %, MWh ≥ 0) are enforced; offending
  values are dropped and listed in the report — never silently corrected.

The output contains the plant's operating data: keep it out of public places.
"""
import collections, datetime, json, re, sys

import openpyxl

# header (normalised) → canonical substrate key
SUBSTRATE = {
    "pig manure": "pig", "pig manure (tn)": "pig",
    "cow manure": "cow", "cow manure (tn)": "cow",
    "cow solid": "cow_solid", "cow solid (tn)": "cow_solid", "cow solid in buffer (tn /day)": "cow_solid",
    "whey (fage)": "whey", "whey (tn)": "whey", "whey (φαγε)": "whey",
    "corn silage": "corn_silage", "corn silage (tn)": "corn_silage",
    "dry corn": "dry_corn", "dry corn (tn)": "dry_corn",
    "slaughter waste": "slaughter",
    "milk residues": "milk", "milk residues (trikki divanis pedi)": "milk", "milk sludge": "milk", "milk mud": "milk",
    "orange": "orange", "orange sludge": "orange",
    "olive": "olive", "olive waste": "olive",
    "katsigaros": "katsigaros",
    "winery": "winery", "winery sludge": "winery", "wine residues": "winery", "wine residus": "winery",
    "chicken man.": "chicken", "chicken": "chicken", "chicken solid": "chicken",
    "sheep solid (tn)": "sheep", "sheep/ chicken (tn)": "sheep",
    "beer": "beer", "beer sludge": "beer",
    "biological waste": "biowaste",
    "bakery": "bakery", "bakers waste": "bakery", "pastry waste": "bakery",
    "glykerin": "glycerin", "glykerine": "glycerin",
    "fat+yoghurt": "dairy_fat", "refresment+yoghurt": "dairy_fat",
    "tomatoe": "tomato", "tomatoe waste": "tomato", "tomatoes": "tomato",
    "potatoes": "potato", "starch(potato)": "potato",
    "onions": "onion",
    "soapstoak": "soapstock", "soapstoke": "soapstock",
    "sugar": "sugar",
    "sunflour": "sunflower", "sunfkour": "sunflower",
    "tritikale": "triticale",
    "wheat bran": "wheat_bran",
    "other": "other", "other (tn)": "other",
}
FIELD = {
    "total material": "tot", "total": "tot", "total (tn)": "tot",
    "trace elements (kg)": "te", "trace elements": "te",
    "total operating hours": "hours_counter",
    "total operating mwh": "mwh_counter",
    "operating hours": "h", "daily operating hours": "h",
    "operating mwh": "mwh",
    "ch4 %": "ch4",
    "corn silage reserve": "silage_stock", "corn silage balance (end day t )": "silage_stock", "corn silage balance": "silage_stock",
    "failures report / comments": "note",
}
# substrate-properties sheet: row name (normalised) → report substrate key
PROPS_ALIAS = {
    "cow manure": "cow", "cattle manure": "cow_solid", "chicken dung": "chicken", "whey": "whey",
    "cheese sludge production": "milk", "pig manure": "pig", "maize silage": "corn_silage",
    "fruit pulp": "orange", "corn flour": "dry_corn", "olive paste": "olive", "katsigaros": "katsigaros",
    "rendering flesh wast": "slaughter", "rendering flesh waste": "slaughter",
    "slaughterhouse water treatment": "slaughter", "beer sludge": "beer", "glycerin": "glycerin",
    "soappaste": "soapstock", "corn powder": "dry_corn",
}
IGNORED = {"output / hour", "plant efficiency", "glykerine balance", "soapstoak balance", "soapstoke balance"}
SKIP_SHEETS = {"Historic DATA", "GRAPHICS"}

norm = lambda s: re.sub(r"\s+", " ", str(s).strip().lower())
num = lambda v: float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def counter_col(rows, dcol):
    """Column of the cumulative operating-hours counter: large, non-decreasing, ≤ 24 h a day."""
    width = max(len(r) for r in rows)
    for j in range(dcol + 1, width):
        vals = [r[j] for r in rows if j < len(r) and isinstance(r[j], (int, float)) and not isinstance(r[j], bool)]
        if len(vals) < 0.7 * len(rows) or not all(v > 1000 for v in vals):
            continue
        diffs = sorted(b - a for a, b in zip(vals, vals[1:]))
        if diffs and 0 <= diffs[len(diffs) // 2] <= 24.5:
            return j
    return None


def shift_months(d, k):
    """d moved by k months; a month-end stays a month-end (the «last day of the previous month» row)."""
    y, m = divmod(d.month - 1 + k, 12)
    y, m = d.year + y, m + 1
    last = (datetime.date(y + (m == 12), m % 12 + 1, 1) - datetime.timedelta(days=1)).day
    month_end = (d + datetime.timedelta(days=1)).month != d.month
    return d.replace(year=y, month=m, day=last if month_end else min(d.day, last))


def read(path, shifts=None):
    shifts = shifts or {}
    wb = openpyxl.load_workbook(path, data_only=True)
    cands = collections.defaultdict(list)   # date → [(score, rec, sheet)]
    unknown, warn = collections.Counter(), []
    for si, ws in enumerate(wb.worksheets):
        if ws.title in SKIP_SHEETS:
            continue
        hdr = None
        for i, r in enumerate(ws.iter_rows(min_row=1, max_row=15, values_only=True), 1):
            if any(isinstance(v, str) and "pig" in v.lower() for v in r):
                hdr = (i, r)
                break
        if not hdr:
            continue
        pig = next(j for j, v in enumerate(hdr[1]) if isinstance(v, str) and "pig" in v.lower())
        dcol = pig - 1                                      # the date sits just left of the first substrate
        rows = [r for r in ws.iter_rows(min_row=hdr[0] + 1, values_only=True)
                if dcol < len(r) and isinstance(r[dcol], datetime.datetime)]
        if not rows:
            continue
        if ws.title in shifts:                              # a sheet whose dates were never updated (--shift-sheet)
            k = shifts[ws.title]
            a, b = rows[0][dcol].date(), rows[-1][dcol].date()
            rows = [tuple(datetime.datetime.combine(shift_months(v.date(), k), datetime.time()) if j == dcol else v
                          for j, v in enumerate(r)) for r in rows]
            warn.append(f"[{ws.title}] ημερομηνίες {a} … {b} μετατοπίστηκαν {k:+d} μήνα → {rows[0][dcol].date()} … {rows[-1][dcol].date()} (--shift-sheet)")
        # header → field; repeated «operating hours / mwh» = cumulative counter first, then the day
        cols, seen = {}, collections.Counter()
        for j, v in enumerate(hdr[1]):
            if j <= dcol or not isinstance(v, str) or not v.strip():
                continue
            k = norm(v)
            if k in ("operating hours", "operating mwh"):
                seen[k] += 1
                if seen[k] == 1 and list(map(norm, filter(None, hdr[1]))).count(k) == 2:
                    k = "total " + k
            if k in SUBSTRATE:
                cols[j] = ("f", SUBSTRATE[k])
            elif k in FIELD:
                if FIELD[k] not in [c[1] for c in cols.values() if c[0] == "x"]:
                    cols[j] = ("x", FIELD[k])
            elif k not in IGNORED:
                unknown[k] += 1
        # the electrical block is located from the data itself (a header can carry an extra empty column)
        det = counter_col(rows, dcol)
        hcj = next((j for j, c in cols.items() if c == ("x", "hours_counter")), None)
        if det is not None and hcj is not None and det != hcj:
            off = det - hcj
            # shift every header from the first column whose data is missing, chosen so that
            # «total material» matches the sum of the substrates on most rows
            subs = sorted(j for j, c in cols.items() if c[0] == "f")
            tot = next((j for j, c in cols.items() if c == ("x", "tot")), None)
            def shifted(pivot):   # unshifted labels win a collision with a shifted one
                m = {j: c for j, c in cols.items() if j < pivot}
                for j, c in cols.items():
                    if j >= pivot:
                        m.setdefault(j + off, c)
                return m
            def fit(pivot):
                m = shifted(pivot)
                tj = next((j for j, c in m.items() if c == ("x", "tot")), None)
                if tj is None:
                    return 0
                ok = 0
                for r in rows:
                    t = num(r[tj]) if tj < len(r) else None
                    sm = sum(num(r[j]) or 0 for j, c in m.items() if c[0] == "f" and j < len(r))
                    ok += t is not None and abs(t - sm) <= max(1, 0.02 * t)
                return ok
            # the sum test cannot tell labels apart, so among equally good pivots take the right-most:
            # the fewest columns relabelled (the phantom header is the one with no data under it)
            cand = subs + ([tot] if tot else [])
            best = max(fit(p) for p in cand)
            pivot = max(p for p in cand if fit(p) == best)
            cols = shifted(pivot)
            warn.append(f"[{ws.title}] η κεφαλίδα έχει μετατοπισμένες στήλες από τη στήλη {pivot + 1} — διορθώθηκε ({off:+d})")
        if det is not None:
            for k, j in (("hours_counter", det), ("mwh_counter", det + 1), ("h", det + 2), ("mwh", det + 3)):
                cols = {jj: c for jj, c in cols.items() if c != ("x", k)}
                cols[j] = ("x", k)
        month = collections.Counter((r[dcol].year, r[dcol].month) for r in rows).most_common(1)[0][0]
        for r in rows:
            d = r[dcol].date()
            if (d.year, d.month) != month and d.month == month[1]:
                warn.append(f"[{ws.title}] ημερομηνία {d} διορθώθηκε σε {d.replace(year=month[0])} (λάθος έτος)")
                d = d.replace(year=month[0])
            prev_last = datetime.date(month[0], month[1], 1) - datetime.timedelta(days=1)
            if (d.year, d.month) != month and d != prev_last:
                warn.append(f"[{ws.title}] ημερομηνία {d} εκτός μήνα φύλλου — αγνοήθηκε")
                continue
            rec = {"d": d.isoformat(), "f": {}}
            for j, (kind, key) in cols.items():
                if j >= len(r):
                    continue
                v = r[j]
                if kind == "f":
                    x = num(v)
                    if x is not None and x > 0:
                        rec["f"][key] = round(rec["f"].get(key, 0) + x, 3)
                elif key == "note":
                    if isinstance(v, str) and v.strip():
                        rec["note"] = re.sub(r"\s+", " ", v.strip())
                else:
                    x = num(v)
                    if x is not None:
                        rec[key] = x
            filled = len(rec["f"]) + sum(1 for k in ("h", "mwh", "ch4") if k in rec)
            if filled == 0 and "note" not in rec:
                continue
            score = ((d.year, d.month) == month, filled, si)
            cands[d].append((score, rec, ws.title))
    days = []
    for d in sorted(cands):
        score, rec, title = max(cands[d], key=lambda c: c[0])
        if "ch4" in rec and 0 < rec["ch4"] <= 1:      # stored as a fraction in a few sheets
            rec["ch4"] = round(rec["ch4"] * 100, 2)
        # physical limits — drop, never "fix"
        for k, lo, hi in (("h", 0, 24), ("ch4", 0, 100), ("mwh", 0, None)):
            if k in rec and (rec[k] < lo or (hi is not None and rec[k] > hi)):
                warn.append(f"{rec['d']} [{title}] {k}={rec[k]} εκτός ορίων — αγνοήθηκε")
                del rec[k]
        days.append(rec)
    return days, unknown, warn


def read_props(path, sheet=None):
    """The plant's own substrate data (TS, VS, BMP, CH4 %, cost) → {key: {...}}, plus unmatched names."""
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb[sheet] if sheet else wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    hi = next(i for i, r in enumerate(rows) if r and r[0] and norm(r[0]) == "substrate")
    hdr = [norm(v) if v else "" for v in rows[hi]]
    col = lambda *names: next((hdr.index(n) for n in names if n in hdr), None)
    c_dm, c_vs, c_bmp, c_ch4, c_eur = col("dm %"), col("vs/dm %"), col("m3 ch4/tvs"), col("% ch4"), col("euro/m3ch4")
    props, unmatched = {}, []
    for r in rows[hi + 1:]:
        if not r or not isinstance(r[0], str) or norm(r[0]) in ("total", ""):
            continue
        dm, vs, bmp = num(r[c_dm]), num(r[c_vs]), num(r[c_bmp])
        if dm is None or vs is None or bmp is None:
            continue
        key = PROPS_ALIAS.get(norm(r[0]))
        if key in props:                                             # first row wins (sheets repeat names further down)
            continue
        if not key:
            unmatched.append(r[0].strip())
            continue
        pct = lambda x: round(x * 100, 2) if x <= 1 else x          # 0.25 → 25 %
        props[key] = {"src": r[0].strip(), "ts": pct(dm), "vs": pct(vs), "bmp": bmp,
                      "ch4_pct": pct(num(r[c_ch4])) if c_ch4 is not None and num(r[c_ch4]) else None,
                      "eur_m3ch4": num(r[c_eur]) if c_eur is not None and c_eur < len(r) else None}
    return props, unmatched


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    src, out = sys.argv[1], sys.argv[2]
    name = sys.argv[sys.argv.index("--name") + 1] if "--name" in sys.argv else "Μονάδα"
    digesters = [float(x) for x in sys.argv[sys.argv.index("--digesters") + 1].split(",")] if "--digesters" in sys.argv else []
    if any(v <= 0 for v in digesters):
        sys.exit("--digesters: θετικοί όγκοι σε m³, χωρισμένοι με κόμμα")
    eta = float(sys.argv[sys.argv.index("--eta-el") + 1]) if "--eta-el" in sys.argv else None
    if eta is not None and not 0 < eta < 1:
        sys.exit("--eta-el: κλάσμα, π.χ. 0.42")
    sheet = sys.argv[sys.argv.index("--substrates-sheet") + 1] if "--substrates-sheet" in sys.argv else None
    props, unmatched = read_props(sys.argv[sys.argv.index("--substrates") + 1], sheet) if "--substrates" in sys.argv else ({}, [])
    shifts = {}
    for i, a in enumerate(sys.argv):                         # --shift-sheet "JUN25=+1" (repeatable)
        if a == "--shift-sheet":
            nm, _, k = sys.argv[i + 1].rpartition("=")
            if not nm or not re.fullmatch(r"[+-]?\d+", k):
                sys.exit('--shift-sheet: ΦΥΛΛΟ=+1 (μήνες), π.χ. --shift-sheet "JUN25=+1"')
            shifts[nm] = int(k)
    days, unknown, warn = read(src, shifts)
    mwh = sorted(r["mwh"] for r in days if r.get("mwh"))
    h = [r for r in days if r.get("mwh") and r.get("h")]
    # electrical output per running hour: the 99th percentile is a conservative nameplate estimate
    rate = sorted(r["mwh"] / r["h"] for r in h if r["h"] >= 12)
    cap_kw = round(rate[int(len(rate) * 0.99)] * 1000 / 50) * 50 if rate else None
    subs = collections.Counter(k for r in days for k in r["f"])
    data = {"source": src.split("/")[-1], "props_source": (sys.argv[sys.argv.index("--substrates") + 1].split("/")[-1] + (f" · {sheet}" if sheet else "")) if props else None, "plant": {"name": name, "capacity_kw_estimate": cap_kw, "digesters_m3": digesters, "eta_el": eta},
            "substrate_props": props,
            "first": days[0]["d"], "last": days[-1]["d"], "substrates": dict(subs), "days": days}
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(days)} ημέρες {days[0]['d']} → {days[-1]['d']}; υποστρώματα: {dict(subs.most_common())}")
    print(f"ημερήσια MWh: min {mwh[0]} · median {mwh[len(mwh)//2]} · max {mwh[-1]}; εκτίμηση ισχύος ΣΗΘ ≈ {cap_kw} kW")
    if props:
        print("ιδιότητες υποστρωμάτων της μονάδας:", {k: f"{v['src']} TS {v['ts']} VS {v['vs']} BMP {v['bmp']}" for k, v in props.items()})
    if unmatched:
        print("ΓΡΑΜΜΕΣ ΙΔΙΟΤΗΤΩΝ ΧΩΡΙΣ ΑΝΤΙΣΤΟΙΧΙΣΗ (δεν χρησιμοποιήθηκαν):", unmatched)
    if unknown:
        print("ΑΓΝΩΣΤΕΣ ΣΤΗΛΕΣ (δεν εισήχθησαν):", dict(unknown))
    for w in warn:
        print("ΠΡΟΣΟΧΗ:", w)


if __name__ == "__main__":
    main()
