#!/usr/bin/env python3
"""OrthoScript statistical engine.

All numbers returned to the interface are computed from the supplied dataset.
The engine never edits the original uploaded file; it writes a normalized copy.
"""
from __future__ import annotations

import json
import math
import os
import sys
import warnings
from typing import Any

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")

SCORE_RANGES = {
    "ikdc": (0, 100), "koos": (0, 100), "koos12": (0, 100), "koos_12": (0, 100),
    "lysholm": (0, 100), "acl_rsi": (0, 100), "acl-rsi": (0, 100), "kujala": (0, 100),
    "womac": (0, 100), "oxford": (0, 48), "ases": (0, 100), "constant": (0, 100),
    "ucla": (0, 35), "spadi": (0, 100), "wosi": (0, 2100), "dash": (0, 100),
    "quickdash": (0, 100), "hoos": (0, 100), "ihot": (0, 100), "harris": (0, 100),
    "aofas": (0, 100), "faos": (0, 100), "faam": (0, 100), "omer": (0, 100),
    "vas": (0, 100), "nrs": (0, 10), "eq5d": (-0.6, 1.0), "sf12": (0, 100),
    "sf36": (0, 100), "age": (0, 120), "bmi": (10, 80),
}

PALETTES = {
    "navy_teal": ["#17324d", "#1f7a73", "#8a6a3d", "#5b6b7c", "#7a3b4a", "#2f6f9f"],
    "colorblind": ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#E69F00", "#56B4E9"],
    "monochrome": ["#1b2a3a", "#4a5a6a", "#7a8896", "#a9b3bd", "#d0d6dc", "#e8ebee"],
    "burgundy": ["#5b1f2a", "#1f4e5f", "#a36a2c", "#6c7a89", "#3d6b4f", "#8f5a7a"],
}

JOURNAL_REF = {"baseline": 1}


# ---------------------------------------------------------------------------
# Generic helpers
# ---------------------------------------------------------------------------
def json_safe(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        f = float(value)
        return None if math.isnan(f) or math.isinf(f) else f
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, (pd.Timestamp,)):
        return value.isoformat()
    if pd.isna(value):
        return None
    return value


def fmt_p(p: float | None, table: bool = False) -> str:
    if p is None or (isinstance(p, float) and math.isnan(p)):
        return "—"
    if p < 0.001:
        return "<0.001" if table else "p<0.001"
    if p > 0.999:
        return ">0.999" if table else "p>0.999"
    return f"{p:.3f}" if table else f"p={p:.3f}"


def p_phrase(p: float | None) -> str:
    if p is None or (isinstance(p, float) and math.isnan(p)):
        return "p not estimable"
    return fmt_p(p)


def fmt_num(x: float | None, decimals: int = 1) -> str:
    if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))):
        return "—"
    return f"{x:.{decimals}f}"


def mean_sd(s: pd.Series, decimals: int = 1) -> str:
    s = pd.to_numeric(s, errors="coerce").dropna()
    if len(s) == 0:
        return "—"
    return f"{s.mean():.{decimals}f} ({s.std(ddof=1):.{decimals}f})" if len(s) > 1 else f"{s.mean():.{decimals}f} (—)"


def median_iqr(s: pd.Series, decimals: int = 1) -> str:
    s = pd.to_numeric(s, errors="coerce").dropna()
    if len(s) == 0:
        return "—"
    return f"{s.median():.{decimals}f} ({s.quantile(.25):.{decimals}f}–{s.quantile(.75):.{decimals}f})"


def to_numeric(series: pd.Series) -> pd.Series:
    if pd.api.types.is_numeric_dtype(series):
        return pd.to_numeric(series, errors="coerce")
    s = series.astype(str).str.strip().str.lower()
    mapping = {
        "yes": 1, "y": 1, "true": 1, "male": 1, "m": 1, "present": 1,
        "no": 0, "n": 0, "false": 0, "female": 0, "f": 0, "absent": 0,
    }
    mapped = s.map(mapping)
    if mapped.notna().sum() >= s.notna().sum() * 0.8:
        return pd.to_numeric(mapped, errors="coerce")
    return pd.to_numeric(series, errors="coerce")


def is_numeric_like(series: pd.Series) -> bool:
    return to_numeric(series).notna().sum() >= max(1, int(series.notna().sum() * 0.8))


def fmt_ci(est: float | None, lo: float | None, hi: float | None, decimals: int = 2) -> str:
    if est is None or lo is None or hi is None or any(isinstance(v, float) and math.isnan(v) for v in (est, lo, hi)):
        return "—"
    return f"{est:.{decimals}f} ({lo:.{decimals}f} to {hi:.{decimals}f})"


def ci_mean(s: pd.Series, conf: float = 0.95) -> tuple[float, float, float]:
    s = pd.to_numeric(s, errors="coerce").dropna()
    n = len(s)
    if n < 2:
        return (float(s.mean()) if n == 1 else float("nan"), float("nan"), float("nan"))
    from scipy import stats
    m = float(s.mean())
    se = float(s.std(ddof=1) / math.sqrt(n))
    t = stats.t.ppf(0.5 + conf / 2, n - 1)
    return m, m - t * se, m + t * se


def ci_fisher_z(r: float, n: int) -> tuple[float, float]:
    if n <= 3 or abs(r) >= 0.999999:
        return (float("nan"), float("nan"))
    z = math.atanh(r)
    se = 1 / math.sqrt(n - 3)
    return (math.tanh(z - 1.96 * se), math.tanh(z + 1.96 * se))


# ---------------------------------------------------------------------------
# Dataset loading and inspection
# ---------------------------------------------------------------------------
def load_dataset(path: str) -> pd.DataFrame:
    ext = os.path.splitext(path)[1].lower()
    if ext in (".xlsx", ".xls"):
        df = pd.read_excel(path)
    elif ext == ".sav":
        df = pd.read_spss(path)
    elif ext == ".tsv":
        df = pd.read_csv(path, sep="\t")
    else:
        try:
            df = pd.read_csv(path, sep=None, engine="python")
        except Exception:
            df = pd.read_csv(path)
    df.columns = [str(c).strip() for c in df.columns]
    unnamed = [c for c in df.columns if c.lower().startswith("unnamed:") and df[c].isna().all()]
    if unnamed:
        df = df.drop(columns=unnamed)
    return df


def classify_column(name: str, s: pd.Series) -> str:
    low = name.lower().strip()
    if low in ("patient_id", "patientid", "id", "record_id", "subject_id") or low.endswith("_id") or low.startswith("id_"):
        if s.nunique(dropna=True) >= max(2, int(s.notna().sum() * 0.9)):
            return "identifier"
    if pd.api.types.is_datetime64_any_dtype(s):
        return "date"
    nonnull = s.dropna()
    if len(nonnull) == 0:
        return "empty"
    vals = nonnull.astype(str).str.strip().str.lower()
    if set(vals.unique()).issubset({"yes", "no", "y", "n", "true", "false", "present", "absent", "male", "female", "m", "f"}) and vals.nunique() <= 2:
        return "binary"
    if pd.api.types.is_numeric_dtype(s):
        u = s.nunique(dropna=True)
        if u <= 2:
            return "binary"
        if u <= 10 and not any(k in low for k in ("score", "ikdc", "koos", "lysholm", "age", "bmi", "vas", "nrs")):
            return "ordinal"
        return "continuous"
    num = to_numeric(s)
    if num.notna().sum() >= 0.8 * len(nonnull):
        return classify_column(name, num)
    try:
        parsed = pd.to_datetime(nonnull, errors="coerce")
        if parsed.notna().sum() >= 0.8 * len(nonnull):
            return "date"
    except Exception:
        pass
    return "nominal"


def score_range(name: str) -> tuple[float, float] | None:
    low = name.lower()
    for key, rng in SCORE_RANGES.items():
        if low == key or low.startswith(key) or f"_{key}" in low or f"{key}_" in low:
            return rng
    return None


def inspect_dataframe(df: pd.DataFrame) -> dict:
    columns = []
    issues = []
    n = len(df)
    for c in df.columns:
        s = df[c]
        ctype = classify_column(c, s)
        missing = int(s.isna().sum())
        columns.append({
            "name": c, "type": ctype, "missing": missing,
            "missingPct": round(100 * missing / n, 1) if n else 0,
            "unique": int(s.nunique(dropna=True)), "label": "", "unit": "",
        })
        if missing > 0:
            issues.append({"severity": "warning" if missing / max(n, 1) > 0.2 else "info", "variable": c,
                           "message": f"{missing} missing value(s) ({100 * missing / n:.1f}%)."})
        if ctype == "empty":
            issues.append({"severity": "warning", "variable": c, "message": "Variable is entirely empty."})
        if ctype == "continuous" and s.nunique(dropna=True) <= 1 and missing < n:
            issues.append({"severity": "warning", "variable": c, "message": "Variable has zero variance."})

        if ctype == "continuous":
            num = to_numeric(s).dropna()
            if len(num) >= 8:
                q1, q3 = num.quantile(.25), num.quantile(.75)
                iqr = q3 - q1
                if iqr > 0:
                    out = int(((num < q1 - 3 * iqr) | (num > q3 + 3 * iqr)).sum())
                    if out:
                        issues.append({"severity": "info", "variable": c,
                                       "message": f"{out} extreme value(s) beyond 3 × IQR; review before analysis."})
            rng = score_range(c)
            if rng:
                bad = int(((num < rng[0]) | (num > rng[1])).sum())
                if bad:
                    issues.append({"severity": "warning", "variable": c,
                                   "message": f"{bad} value(s) outside the expected range ({rng[0]:g}–{rng[1]:g})."})

        low = c.lower()
        if ctype == "binary" and any(k in low for k in ("complication", "failure", "reoperation", "revision", "retear")):
            raw = set(s.dropna().astype(str).str.strip().str.lower().unique())
            if not raw.issubset({"0", "1", "0.0", "1.0", "yes", "no", "true", "false"}):
                issues.append({"severity": "warning", "variable": c,
                               "message": "Event coding is not a clean 0/1 or yes/no scheme; review."})

        if any(k in low for k in ("patient_name", "fullname", "full_name", "mrn", "medical_record", "email", "e-mail",
                                  "phone", "telephone", "address", "date_of_birth", "dob", "ssn", "national_id")):
            issues.append({"severity": "critical", "variable": c,
                           "message": "Header suggests a direct patient identifier. Remove or anonymize this field before analysis."})
        if ctype in ("nominal", "identifier") and s.notna().any():
            txt = s.dropna().astype(str)
            email_hits = int(txt.str.contains(r"[\w.+-]+@[\w-]+\.[\w.]+", regex=True).sum())
            phone_hits = int(txt.str.contains(r"\+?\d[\d\s-]{7,}\d", regex=True).sum())
            if email_hits:
                issues.append({"severity": "critical", "variable": c,
                               "message": f"{email_hits} value(s) look like email addresses (possible identifier)."})
            if phone_hits and "phone" not in low:
                issues.append({"severity": "warning", "variable": c,
                               "message": f"{phone_hits} value(s) look like phone or record numbers; verify anonymization."})

    id_cols = [c["name"] for c in columns if c["type"] == "identifier"]
    for idc in id_cols:
        dup = int(df[idc].dropna().duplicated().sum())
        if dup:
            issues.append({"severity": "warning", "variable": idc, "message": f"{dup} duplicate identifier(s) found."})
    if not id_cols:
        issues.append({"severity": "info", "variable": None, "message": "No patient identifier column was detected. Confirm that each row is one independent patient."})
    if n == 0:
        issues.append({"severity": "critical", "variable": None, "message": "The dataset has no rows."})

    preview_rows = []
    for _, row in df.head(100).iterrows():
        preview_rows.append({c: (None if pd.isna(row[c]) else (row[c].isoformat() if isinstance(row[c], pd.Timestamp) else row[c])) for c in df.columns})

    return {
        "nRows": int(n), "nCols": int(len(df.columns)), "columns": columns, "issues": issues,
        "previewRows": json_safe(preview_rows),
        "normalizedPath": None,
        "missingCells": int(df.isna().sum().sum()),
    }


def action_inspect(payload: dict) -> dict:
    in_path = payload["inputPath"]
    out_path = payload.get("outputPath")
    df = load_dataset(in_path)
    result = inspect_dataframe(df)
    if out_path:
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        df.to_csv(out_path, index=False)
        result["normalizedPath"] = out_path
    result["fileName"] = payload.get("fileName") or os.path.basename(in_path)
    return result


# ---------------------------------------------------------------------------
# Statistical helpers
# ---------------------------------------------------------------------------
def welch_ttest(a: pd.Series, b: pd.Series) -> float | None:
    from scipy import stats
    a = pd.to_numeric(a, errors="coerce").dropna()
    b = pd.to_numeric(b, errors="coerce").dropna()
    if len(a) < 2 or len(b) < 2:
        return None
    return float(stats.ttest_ind(a, b, equal_var=False).pvalue)


def anova_or_kw(groups: list[pd.Series]) -> tuple[float | None, float | None, str]:
    from scipy import stats
    cleaned = [pd.to_numeric(g, errors="coerce").dropna() for g in groups]
    if any(len(g) < 2 for g in cleaned) or len(cleaned) < 2:
        return None, None, "Not estimable"
    if len(cleaned) == 2:
        p = welch_ttest(cleaned[0], cleaned[1])
        return p, None, "Welch t test"
    try:
        pa = float(stats.f_oneway(*cleaned).pvalue)
    except Exception:
        pa = None
    try:
        pk = float(stats.kruskal(*cleaned).pvalue)
    except Exception:
        pk = None
    return pa, pk, "One-way ANOVA; Kruskal-Wallis"


def chi_or_fisher(table: np.ndarray) -> tuple[float | None, str]:
    from scipy import stats
    table = np.asarray(table, dtype=float)
    table = table[table.sum(axis=1) > 0][:, table.sum(axis=0) > 0] if table.ndim == 2 else table
    if table.ndim != 2 or table.shape[0] < 2 or table.shape[1] < 2:
        return None, "Not estimable"
    if table.shape == (2, 2):
        try:
            chi2, p, dof, exp = stats.chi2_contingency(table, correction=False)
            if (exp < 5).any():
                return float(stats.fisher_exact(table).pvalue), "Fisher exact test"
            return float(p), "Chi-square test"
        except Exception:
            try:
                return float(stats.fisher_exact(table).pvalue), "Fisher exact test"
            except Exception:
                return None, "Not estimable"
    try:
        _, p, _, exp = stats.chi2_contingency(table)
        return float(p), "Chi-square test"
    except Exception:
        return None, "Not estimable"


def group_summary(df: pd.DataFrame, group_col: str) -> tuple[list[str], dict[str, pd.DataFrame]]:
    tmp = df[df[group_col].notna()].copy()
    tmp["__group"] = tmp[group_col].astype(str)
    groups = list(dict.fromkeys(tmp["__group"].tolist()))
    return groups, {g: tmp[tmp["__group"] == g].copy() for g in groups}


def make_table(tid: str, title: str, columns: list[tuple[str, str]], rows: list[dict], footnotes: list[str] | None = None) -> dict:
    return {
        "id": tid, "title": title,
        "columns": [{"key": k, "label": l, "align": "left" if i == 0 else "center"} for i, (k, l) in enumerate(columns)],
        "rows": rows, "footnotes": footnotes or [],
    }


def add_section_row(rows: list[dict], label: str) -> None:
    rows.append({"cells": [label] + [""] * 20, "isHeader": True})


def row_for(columns_count: int, cells: list[str]) -> dict:
    cells = (cells + [""] * 30)[:columns_count]
    return {"cells": cells, "isHeader": False}


# ---------------------------------------------------------------------------
# Full analysis
# ---------------------------------------------------------------------------
def baseline_table(df: pd.DataFrame, group_col: str, groups: list[str], gdfs: dict[str, pd.DataFrame], cfg: dict) -> dict:
    pre = [o["pre"] for o in cfg.get("outcomes", []) if o.get("pre") in df.columns]
    auto = [c for c in ("age", "sex", "gender", "bmi", "asa", "smoking", "diabetes", "followup_months") if c in df.columns and c != group_col]
    vars_ = cfg.get("baselineVars") or list(dict.fromkeys(auto + pre))
    vars_ = [v for v in vars_ if v in df.columns and v not in (group_col,)]
    cols = [("characteristic", "Characteristic"), ("overall", f"Overall (n={len(df[df[group_col].notna()])})")]
    cols += [(f"g{i}", f"{g} (n={len(gdfs[g])})") for i, g in enumerate(groups)]
    cols += [("p", "p value"), ("test", "Test")]
    rows: list[dict] = []
    ncol = len(cols)
    for v in vars_:
        s_all = df[v].dropna()
        s_all_num = to_numeric(s_all) if is_numeric_like(s_all) else None
        dtype = classify_column(v, df[v])
        label = v.replace("_", " ").strip()
        if label and label[0].islower():
            label = label[0].upper() + label[1:]
        if dtype == "continuous" or (dtype in ("binary", "ordinal") and s_all_num is not None and s_all_num.nunique() > 2):
            overall = mean_sd(s_all_num)
            vals = [mean_sd(to_numeric(gdfs[g][v])) for g in groups]
            series = [to_numeric(gdfs[g][v]) for g in groups]
            if len(groups) == 2:
                p = welch_ttest(series[0], series[1]); test = "Welch t test"
            else:
                pa, _, test = anova_or_kw(series); p = pa
            rows.append(row_for(ncol, [label, overall] + vals + [fmt_p(p, True), test]))
        else:
            cats = list(dict.fromkeys(s_all.astype(str).tolist()))
            if len(cats) > 8:
                cats = cats[:8]
            for cat in cats:
                sel = s_all.astype(str) == cat
                overall = f"{int(sel.sum())} ({100 * sel.mean():.1f}%)"
                vals = []
                for g in groups:
                    sg = gdfs[g][v].astype(str) == cat
                    vals.append(f"{int(sg.sum())} ({100 * sg.mean():.1f}%)" if len(gdfs[g]) else "—")
                rows.append(row_for(ncol, [f"{label}: {cat}", overall] + vals + ["", ""]))
            # group comparison row
            table = []
            for g in groups:
                vc = gdfs[g][v].astype(str).value_counts()
                table.append([int(vc.get(c, 0)) for c in cats])
            p, test = chi_or_fisher(np.array(table))
            rows.append(row_for(ncol, ["  p value", ""] + [""] * len(groups) + [fmt_p(p, True), test]))
    if not vars_:
        rows.append(row_for(ncol, ["No baseline variables were selected.", ""] + [""] * (ncol - 2)))
    return make_table("baseline", "Table 1. Baseline demographic and clinical characteristics", cols, rows, [
        "Continuous variables are presented as mean (SD) and compared with the Welch t test (two groups) or one-way ANOVA (more than two groups).",
        "Categorical variables are presented as n (%) and compared with the chi-square test or Fisher exact test when expected counts are small.",
        "p values are two-sided and were not adjusted for multiple comparisons.",
    ])


def paired_table(df: pd.DataFrame, group_col: str, groups: list[str], gdfs: dict[str, pd.DataFrame], cfg: dict) -> tuple[dict | None, list[dict]]:
    from scipy import stats
    outcomes = cfg.get("outcomes", [])
    if not outcomes:
        return None, []
    has_mcid = any(o.get("mcid") not in (None, "") for o in outcomes)
    cols = [("outcome", "Outcome / group"), ("n", "n pairs"), ("pre", "Preoperative"), ("post", "Postoperative"),
            ("change", "Change (95% CI)"), ("p_ttest", "p value (paired t)"), ("p_wilcox", "p value (Wilcoxon)"), ("es", "Effect size (dz)")]
    if has_mcid:
        cols.append(("mcid", "MCID achieved, n (%)"))
    rows: list[dict] = []
    results: list[dict] = []
    ncol = len(cols)
    for o in outcomes:
        pre, post = o.get("pre"), o.get("post")
        if pre not in df.columns or post not in df.columns:
            continue
        label = o.get("label") or f"{pre} to {post}"
        add_section_row(rows, label)
        for gname in ["All patients"] + groups:
            sub = df if gname == "All patients" else gdfs.get(gname, df.iloc[0:0])
            if gname == "All patients":
                # only patients with a valid group for consistency
                sub = df[df[group_col].notna()]
            x = to_numeric(sub[pre]); y = to_numeric(sub[post])
            ok = x.notna() & y.notna()
            x, y = x[ok], y[ok]
            if len(x) < 2:
                rows.append(row_for(ncol, [gname, str(len(x)), "—", "—", "—", "—", "—", "—"] + (["—"] if has_mcid else [])))
                continue
            d = y - x
            cm, lo, hi = ci_mean(d)
            pt = float(stats.ttest_rel(y, x).pvalue)
            try:
                pw = float(stats.wilcoxon(d).pvalue) if (d != 0).any() else 1.0
            except Exception:
                pw = None
            dz = float(d.mean() / d.std(ddof=1)) if d.std(ddof=1) > 0 else None
            cells = [gname, str(len(x)), mean_sd(x), mean_sd(y), f"{cm:.1f} ({lo:.1f} to {hi:.1f})", fmt_p(pt, True), fmt_p(pw, True), f"{dz:.2f}" if dz is not None else "—"]
            mcid_hit = None
            if has_mcid:
                if o.get("mcid") not in (None, ""):
                    thr = float(o["mcid"])
                    mcid_hit = int((d >= thr).sum())
                    cells.append(f"{mcid_hit} ({100 * mcid_hit / len(d):.1f}%)")
                else:
                    cells.append("—")
            rows.append(row_for(ncol, cells))
            results.append({"outcome": label, "pre": pre, "post": post, "group": gname, "n": int(len(x)),
                            "preMean": float(x.mean()), "preSd": float(x.std(ddof=1)), "postMean": float(y.mean()), "postSd": float(y.std(ddof=1)),
                            "change": cm, "ciLow": lo, "ciHigh": hi, "pPaired": pt, "pWilcoxon": pw, "dz": dz,
                            "mcid": o.get("mcid"), "mcidAchieved": mcid_hit})
    footnotes = [
        "Values are mean (SD) unless stated otherwise. Change = postoperative minus preoperative; the 95% CI is based on the paired t distribution.",
        "The paired t test and Wilcoxon signed-rank test are both shown. Effect size dz = mean paired change / SD of the paired change.",
    ]
    if has_mcid:
        footnotes.append("MCID achievement counts patients whose change was at least the threshold entered in the analysis plan. Thresholds require verification for the population and procedure studied.")
    return make_table("paired", "Table 2. Preoperative and postoperative clinical outcomes", cols, rows, footnotes), results


def between_table(df: pd.DataFrame, group_col: str, groups: list[str], gdfs: dict[str, pd.DataFrame], cfg: dict) -> tuple[dict | None, list[dict]]:
    import statsmodels.formula.api as smf
    outcomes = cfg.get("outcomes", [])
    if not outcomes or len(groups) < 2:
        return None, []
    results: list[dict] = []
    rows: list[dict] = []
    if len(groups) == 2:
        cols = [("outcome", "Outcome"), ("ga", f"{groups[0]} change"), ("gb", f"{groups[1]} change"),
                ("diff", "Difference in change, B − A (95% CI)"), ("p", "p value (Welch)"),
                ("adj", "Adjusted difference, B − A (95% CI)"), ("padj", "p value (ANCOVA)")]
        ncol = len(cols)
        for o in outcomes:
            pre, post = o.get("pre"), o.get("post")
            if pre not in df.columns or post not in df.columns:
                continue
            label = o.get("label") or f"{pre} to {post}"
            da = to_numeric(gdfs[groups[0]][post]) - to_numeric(gdfs[groups[0]][pre])
            db = to_numeric(gdfs[groups[1]][post]) - to_numeric(gdfs[groups[1]][pre])
            da, db_ = da.dropna(), db.dropna()
            if len(da) < 2 or len(db_) < 2:
                rows.append(row_for(ncol, [label, "—", "—", "—", "—", "—", "—"]))
                continue
            diff = db_.mean() - da.mean()
            se = math.sqrt(da.var(ddof=1) / len(da) + db_.var(ddof=1) / len(db_))
            from scipy import stats as st
            dfw = (da.var(ddof=1) / len(da) + db_.var(ddof=1) / len(db_)) ** 2 / (
                (da.var(ddof=1) / len(da)) ** 2 / (len(da) - 1) + (db_.var(ddof=1) / len(db_)) ** 2 / (len(db_) - 1))
            tcrit = st.t.ppf(0.975, dfw)
            p = welch_ttest(da, db_)
            adj_txt, padj = "—", None
            adj_est = adj_lo = adj_hi = None
            try:
                tmp = pd.DataFrame({"__y": to_numeric(df[post]), "__pre": to_numeric(df[pre]), "__grp": df[group_col].astype(str)})
                tmp = tmp[tmp["__grp"].isin(groups[:2])].dropna()
                tmp["__grp"] = pd.Categorical(tmp["__grp"], categories=groups[:2])
                if len(tmp) > 6 and tmp["__grp"].nunique() == 2:
                    fit = smf.ols("__y ~ C(__grp) + __pre", data=tmp).fit()
                    name = [nm for nm in fit.params.index if nm.startswith("C(__grp)")][0]
                    adj_est = float(fit.params[name]); lo, hi = fit.conf_int().loc[name]
                    adj_lo, adj_hi = float(lo), float(hi); padj = float(fit.pvalues[name])
                    adj_txt = f"{adj_est:.1f} ({adj_lo:.1f} to {adj_hi:.1f})"
            except Exception:
                pass
            rows.append(row_for(ncol, [label, f"{da.mean():.1f} ({da.std(ddof=1):.1f})", f"{db_.mean():.1f} ({db_.std(ddof=1):.1f})",
                                       f"{diff:.1f} ({diff - tcrit * se:.1f} to {diff + tcrit * se:.1f})", fmt_p(p, True), adj_txt, fmt_p(padj, True)]))
            results.append({"outcome": label, "nA": int(len(da)), "nB": int(len(db_)), "changeA": float(da.mean()), "changeB": float(db_.mean()),
                            "diff": float(diff), "diffLow": float(diff - tcrit * se), "diffHigh": float(diff + tcrit * se), "p": p,
                            "adjDiff": adj_est, "adjLow": adj_lo, "adjHigh": adj_hi, "pAdj": padj})
        footnotes = [
            f"Values are mean (SD) change from preoperative to postoperative. A = {groups[0]}; B = {groups[1]}. Difference = B − A.",
            "Unadjusted p values are from Welch t tests on change scores. Adjusted differences are from ANCOVA with the postoperative score as outcome and the preoperative score and group as covariates.",
            "The ANCOVA estimate assumes a common preoperative–postoperative slope across groups and no unmeasured confounding.",
        ]
        return make_table("between", "Table 3. Comparison of clinical outcomes between groups", cols, rows, footnotes), results

    # More than two groups: overall tests
    cols = [("outcome", "Outcome")] + [(f"g{i}", f"{g} change") for i, g in enumerate(groups)] + [("p_anova", "p value (ANOVA)"), ("p_kw", "p value (Kruskal-Wallis)")]
    ncol = len(cols)
    for o in outcomes:
        pre, post = o.get("pre"), o.get("post")
        if pre not in df.columns or post not in df.columns:
            continue
        label = o.get("label") or f"{pre} to {post}"
        changes = [(to_numeric(gdfs[g][post]) - to_numeric(gdfs[g][pre])).dropna() for g in groups]
        pa, pk, _ = anova_or_kw(changes)
        rows.append(row_for(ncol, [label] + [mean_sd(c) for c in changes] + [fmt_p(pa, True), fmt_p(pk, True)]))
        results.append({"outcome": label, "changes": [float(c.mean()) for c in changes if len(c)], "pAnova": pa, "pKruskal": pk})
    return make_table("between", "Table 3. Comparison of clinical outcomes between groups", cols, rows, [
        "Values are mean (SD) change scores. Overall tests compare all groups; pairwise post-hoc comparisons were not part of this analysis plan.",
    ]), results


def complications_table(df: pd.DataFrame, group_col: str, groups: list[str], cfg: dict) -> tuple[dict | None, list[dict]]:
    from scipy import stats
    from statsmodels.stats.contingency_tables import Table2x2
    if len(groups) < 2:
        return None, []
    candidates = []
    if cfg.get("complicationVars"):
        candidates = [c for c in cfg["complicationVars"] if c in df.columns]
    else:
        for c in df.columns:
            if c == group_col:
                continue
            if any(k in c.lower() for k in ("complication", "reoperation", "revision", "failure", "retear", "reintervention")):
                if classify_column(c, df[c]) in ("binary", "ordinal", "empty") or df[c].dropna().nunique() <= 2:
                    candidates.append(c)
        candidates = list(dict.fromkeys(candidates))
    if not candidates:
        return None, []
    cols = [("outcome", "Outcome"), ("ga", f"{groups[0]} (n={len(df[df[group_col].astype(str) == groups[0]])})"),
            ("gb", f"{groups[1]} (n={len(df[df[group_col].astype(str) == groups[1]])})"),
            ("rd", "Risk difference, B − A (95% CI)"), ("or", "Odds ratio (95% CI)"), ("p", "p value"), ("test", "Test")]
    rows: list[dict] = []
    results: list[dict] = []
    ncol = len(cols)
    for v in candidates:
        sub = df[df[group_col].astype(str).isin(groups[:2])].copy()
        sub["__g"] = sub[group_col].astype(str)
        sub["__e"] = to_numeric(sub[v])
        sub = sub[sub["__e"].notna() & sub["__g"].isin(groups[:2])]
        a = sub[sub["__g"] == groups[0]]["__e"]; b = sub[sub["__g"] == groups[1]]["__e"]
        a = (a > 0).astype(int); b = (b > 0).astype(int)
        if len(a) == 0 or len(b) == 0:
            continue
        ea, eb = int(a.sum()), int(b.sum())
        table = np.array([[ea, len(a) - ea], [eb, len(b) - eb]])
        if (table.sum(axis=0) == 0).any() or (table.sum(axis=1) == 0).any():
            p, test = None, "Not estimable"
            rd = rdlo = rdhi = orv = orlo = orhi = None
        else:
            p = float(stats.fisher_exact(table).pvalue); test = "Fisher exact test"
            rd = eb / len(b) - ea / len(a)
            se_rd = math.sqrt((ea / len(a)) * (1 - ea / len(a)) / len(a) + (eb / len(b)) * (1 - eb / len(b)) / len(b))
            rdlo, rdhi = rd - 1.96 * se_rd, rd + 1.96 * se_rd
            try:
                t2 = Table2x2(table, shift_zeros=True)
                orv = float(t2.oddsratio); orlo, orhi = [float(x) for x in t2.oddsratio_confint()]
            except Exception:
                orv = orlo = orhi = None
        cells = [v.replace("_", " "), f"{ea}/{len(a)} ({100 * ea / len(a):.1f}%)", f"{eb}/{len(b)} ({100 * eb / len(b):.1f}%)",
                 f"{100 * rd:.1f}% ({100 * rdlo:.1f} to {100 * rdhi:.1f})" if rd is not None else "—",
                 fmt_ci(orv, orlo, orhi) if orv is not None else "—", fmt_p(p, True), test]
        rows.append(row_for(ncol, cells))
        results.append({"variable": v, "nA": int(len(a)), "eventsA": ea, "nB": int(len(b)), "eventsB": eb,
                        "riskA": float(ea / len(a)), "riskB": float(eb / len(b)), "rd": rd, "rdLow": rdlo, "rdHigh": rdhi,
                        "or": orv, "orLow": orlo, "orHigh": orhi, "p": p})
    if not rows:
        return None, []
    return make_table("complications", "Table 4. Complications, reoperations, and treatment failure", cols, rows, [
        "Values are n/N (%) of patients with the event. One patient may contribute to more than one row; rows are not mutually exclusive.",
        "These are patient-level binary indicators, not counts of separate complications. Risk difference = B − A. Odds ratios use a 0.5 correction when a cell is zero.",
        "p values are from the Fisher exact test (two-sided) and are not adjusted for multiple comparisons.",
    ]), results


def correlation_analysis(df: pd.DataFrame, cfg: dict) -> tuple[dict | None, dict | None]:
    from scipy import stats
    outcomes = cfg.get("outcomes", [])
    vars_ = cfg.get("correlationVars") or list(dict.fromkeys([v for o in outcomes for v in (o.get("pre"), o.get("post")) if v in df.columns] + [c for c in ("age", "bmi") if c in df.columns]))
    vars_ = [v for v in vars_ if v in df.columns][:8]
    num = pd.DataFrame({v: to_numeric(df[v]) for v in vars_}).dropna()
    if len(num) < 3 or len(vars_) < 2:
        return None, None
    cols = [("var", "Variable")] + [(v, v) for v in vars_]
    rows: list[dict] = []
    matrix = []
    for i, vi in enumerate(vars_):
        cells = [vi]
        for j, vj in enumerate(vars_):
            if j > i:
                cells.append("")
            elif j == i:
                cells.append("1.00")
            else:
                r, p = stats.pearsonr(num[vi], num[vj])
                stars = "***" if p < 0.001 else "**" if p < 0.01 else "*" if p < 0.05 else ""
                cells.append(f"{r:.2f}{stars}")
        rows.append(row_for(len(cols), cells))
    for vi in vars_:
        matrix.append([float(stats.pearsonr(num[vi], num[vj])[0]) for vj in vars_])
    table = make_table("correlation", "Table 5. Correlation matrix for clinical and demographic variables", cols, rows, [
        "Values are Pearson correlation coefficients (r). *p<0.05; **p<0.01; ***p<0.001 (two-sided, unadjusted).",
        f"Complete-case analysis included n={len(num)} patients. Correlation does not establish causation.",
    ])
    corr_extra = {"vars": vars_, "matrix": matrix, "n": int(len(num))}
    return table, corr_extra


def regression_analysis(df: pd.DataFrame, group_col: str, groups: list[str], cfg: dict) -> tuple[dict | None, dict | None]:
    import statsmodels.formula.api as smf
    from statsmodels.stats.outliers_influence import variance_inflation_factor
    from statsmodels.stats.diagnostic import het_breuschpagan
    from scipy import stats
    outcomes = cfg.get("outcomes", [])
    if not outcomes or len(groups) < 2:
        return None, None
    primary = outcomes[0]
    ycol, pre = primary.get("post"), primary.get("pre")
    if ycol not in df.columns or pre not in df.columns:
        return None, None
    confs = cfg.get("confounders")
    if confs is None:
        confs = [c for c in ("age", "sex", "gender", "bmi") if c in df.columns and c != group_col]
    confs = [c for c in confs if c in df.columns and c not in (group_col, ycol, pre)][:6]
    tmp = pd.DataFrame({"__y": to_numeric(df[ycol]), "__pre": to_numeric(df[pre]), "__grp": df[group_col].astype(str)})
    tmp = tmp[tmp["__grp"].isin(groups)]
    if tmp["__grp"].nunique() < 2:
        return None, None
    tmp["__grp"] = pd.Categorical(tmp["__grp"], categories=groups)
    conf_map = {}
    formula_parts = ["C(__grp)", "__pre"]
    for i, c in enumerate(confs):
        vn = f"v{i}"
        raw = df[c]
        if is_numeric_like(raw) and to_numeric(raw).nunique() > 2:
            tmp[vn] = to_numeric(raw)
            formula_parts.append(vn)
        else:
            vals = raw.astype(str).where(raw.notna())
            cats = sorted([v for v in vals.dropna().unique().tolist()])
            if len(cats) < 2:
                continue
            tmp[vn] = pd.Categorical(vals, categories=cats)
            formula_parts.append(f"C({vn})")
            conf_map[vn] = (c, cats)
            # register for mapping
            conf_map[f"__dummy_{vn}"] = True
        if vn in tmp:
            conf_map.setdefault(vn, (c, None))
    tmp = tmp.dropna(subset=["__y", "__pre", "__grp"] + [k for k in conf_map if k in tmp.columns and not k.startswith("__dummy_")])
    if len(tmp) < len(formula_parts) + 4:
        return None, {"warning": "Too few complete observations for the planned regression model."}
    formula = "__y ~ " + " + ".join(formula_parts)
    try:
        fit = smf.ols(formula, data=tmp).fit()
    except Exception as exc:
        if os.environ.get("ORTHO_DEBUG"):
            import traceback
            traceback.print_exc()
        return None, {"warning": f"Regression model could not be estimated: {exc}"}
    cols = [("term", "Variable"), ("beta", "β (95% CI)"), ("p", "p value"), ("vif", "VIF")]
    rows: list[dict] = []
    ncol = len(cols)
    terms_meta = []
    for name in fit.params.index:
        if name == "Intercept":
            continue
        if name.startswith("C(__grp)"):
            level = name.split("[T.")[1].rstrip("]") if "[T." in name else name
            label = f"{group_col.replace('_', ' ').title()}: {level} vs {groups[0]}"
        elif name == "__pre":
            label = pre.replace("_", " ")
        elif name.startswith("C(v"):
            vn = name.split("C(")[1].split(")")[0].split("[")[0]
            level = name.split("[T.")[1].rstrip("]") if "[T." in name else ""
            label = f"{conf_map.get(vn, (vn,))[0]}: {level} vs reference"
        else:
            label = conf_map.get(name, (name,))[0].replace("_", " ") if isinstance(conf_map.get(name), tuple) else name
        lo, hi = fit.conf_int().loc[name]
        terms_meta.append((name, label))
        rows.append(row_for(ncol, [label, f"{fit.params[name]:.2f} ({lo:.2f} to {hi:.2f})", fmt_p(float(fit.pvalues[name]), True), ""]))
    # VIF
    vif_map: dict[str, float] = {}
    diagnostics: dict[str, Any] = {}
    try:
        design = np.asarray(fit.model.exog, dtype=float)
        names = list(fit.model.exog_names)
        for idx, nm in enumerate(names):
            if nm == "Intercept":
                continue
            try:
                vif_map[nm] = float(variance_inflation_factor(design, idx))
            except Exception:
                pass
        # second pass now VIF known
        for r, (nm, _) in zip(rows, terms_meta):
            r["cells"][3] = f"{vif_map.get(nm, float('nan')):.2f}" if nm in vif_map and not math.isnan(vif_map[nm]) else "—"
        max_vif = max([v for v in vif_map.values() if not math.isnan(v)], default=None)
        resid = fit.resid
        sw = float(stats.shapiro(resid).pvalue) if 3 <= len(resid) <= 5000 else None
        try:
            bp = float(het_breuschpagan(resid, fit.model.exog)[1])
        except Exception:
            bp = None
        diagnostics = {"maxVif": max_vif, "shapiroP": sw, "breuschPaganP": bp, "n": int(fit.nobs), "r2": float(fit.rsquared),
                       "adjR2": float(fit.rsquared_adj), "fP": float(fit.f_pvalue) if fit.f_pvalue is not None else None,
                       "params": len(fit.params)}
    except Exception:
        pass
    table = make_table("regression", f"Table 6. Multivariable linear regression for {primary.get('label', ycol)} at follow-up", cols, rows, [
        f"Model: {ycol} ~ group + {pre}" + (f" + {', '.join(confs)}" if confs else "") + f". Complete-case n={int(fit.nobs)}.",
        f"R²={fit.rsquared:.3f}; adjusted R²={fit.rsquared_adj:.3f}. Coefficients are mean differences in the outcome score with 95% CIs.",
        "VIF, variance inflation factor. Categorical confounders use the first alphabetical level as reference.",
    ])
    warns = []
    if diagnostics.get("maxVif") and diagnostics["maxVif"] > 5:
        warns.append("Maximum VIF exceeded 5, suggesting multicollinearity.")
    if fit.nobs < 10 * len(fit.params):
        warns.append("The model has fewer than 10 observations per estimated parameter; estimates may be unstable.")
    return table, {"diagnostics": diagnostics, "warnings": warns, "primary": primary, "n": int(fit.nobs), "r2": float(fit.rsquared), "adjR2": float(fit.rsquared_adj),
                   "fP": diagnostics.get("fP"), "maxVif": diagnostics.get("maxVif")}


def survival_analysis(df: pd.DataFrame, group_col: str, groups: list[str], cfg: dict) -> tuple[dict | None, dict | None, Any]:
    from lifelines import KaplanMeierFitter, CoxPHFitter
    from lifelines.statistics import logrank_test
    time_col, event_col = cfg.get("timeVar"), cfg.get("eventVar")
    if not time_col or not event_col or time_col not in df.columns or event_col not in df.columns or len(groups) < 2:
        return None, None, None
    tmp = pd.DataFrame({"__time": to_numeric(df[time_col]), "__event": to_numeric(df[event_col]), "__grp": df[group_col].astype(str)})
    tmp = tmp[tmp["__grp"].isin(groups)].dropna()
    tmp = tmp[tmp["__time"] > 0]
    if len(tmp) < 6 or tmp["__event"].nunique() < 2:
        return None, None, None
    d1 = tmp[tmp["__grp"] == groups[0]]["__time"]; d2 = tmp[tmp["__grp"] == groups[1]]["__time"]
    e1 = tmp[tmp["__grp"] == groups[0]]["__event"]; e2 = tmp[tmp["__grp"] == groups[1]]["__event"]
    if len(d1) < 2 or len(d2) < 2:
        return None, None, None
    lr = logrank_test(d1, d2, event_observed_A=e1, event_observed_B=e2)
    p_logrank = float(lr.p_value)
    max_t = float(tmp["__time"].max())
    landmark = cfg.get("landmark")
    try:
        landmark = float(landmark) if landmark not in (None, "") else 12.0
    except Exception:
        landmark = 12.0
    if landmark > max_t:
        landmark = round(max_t * 0.75, 1) if max_t > 1 else round(max_t * 0.5, 2)
    kms = {}
    surv_rows = []
    for g in groups[:2]:
        sub = tmp[tmp["__grp"] == g]
        km = KaplanMeierFitter()
        km.fit(sub["__time"], event_observed=sub["__event"], label=g)
        kms[g] = km
        s = float(km.predict(landmark))
        ci = km.confidence_interval_.loc[:landmark]
        if len(ci):
            lo, hi = float(ci.iloc[-1, 0]), float(ci.iloc[-1, 1])
        else:
            lo = hi = float("nan")
        med = km.median_survival_time_
        med = None if med is None or (isinstance(med, float) and (math.isinf(med) or math.isnan(med))) else float(med)
        surv_rows.append({"group": g, "n": int(len(sub)), "events": int(sub["__event"].sum()), "landmark": landmark,
                          "survival": s, "survLow": lo, "survHigh": hi, "median": med, "km": km})
    cols = [("group", "Group"), ("n", "n"), ("events", "Events"), ("surv", f"Survival at {landmark:g} (95% CI)"), ("median", "Median time, if reached")]
    rows = [row_for(len(cols), [r["group"], str(r["n"]), str(r["events"]), f"{100 * r['survival']:.1f}% ({100 * r['survLow']:.1f} to {100 * r['survHigh']:.1f})", f"{r['median']:.1f}" if r["median"] is not None else "Not reached"]) for r in surv_rows]
    hr = hrlo = hrhi = padj = None
    cox_used = []
    try:
        cox = pd.DataFrame({"__time": tmp["__time"], "__event": tmp["__event"], "grp_b": (tmp["__grp"] == groups[1]).astype(float)})
        cox_used = ["grp_b"]
        for c in ("age", "bmi"):
            if c in df.columns:
                val = to_numeric(df[c]).reindex(tmp.index)
                if val.notna().sum() >= len(tmp) * 0.9 and val.std() > 0 and len(tmp) >= 20:
                    cox[c] = val
                    cox_used.append(c)
        if "sex" in df.columns or "gender" in df.columns:
            sc = "sex" if "sex" in df.columns else "gender"
            raw = df[sc].reindex(tmp.index).astype(str).str.lower()
            if raw.isin(["male", "female", "m", "f"]).mean() > 0.9:
                cox["male"] = raw.isin(["male", "m"]).astype(float)
                cox_used.append("male")
        cox = cox.dropna()
        if cox["__event"].sum() >= 5 and len(cox) >= 10:
            cph = CoxPHFitter()
            cph.fit(cox, duration_col="__time", event_col="__event")
            summ = cph.summary.loc["grp_b"]
            hr = float(summ["exp(coef)"]); hrlo = float(summ["exp(coef) lower 95%"]); hrhi = float(summ["exp(coef) upper 95%"]); padj = float(summ["p"])
    except Exception as exc:
        if os.environ.get("ORTHO_DEBUG"):
            import traceback
            traceback.print_exc()
        hr = hrlo = hrhi = padj = None
    rows.append(row_for(len(cols), [f"Hazard ratio, {groups[1]} vs {groups[0]}", "", "", fmt_ci(hr, hrlo, hrhi), f"p={fmt_p(padj)}" if padj is not None else "—"]))
    rows.append(row_for(len(cols), ["Log-rank test", "", "", f"p={fmt_p(p_logrank)}", ""]))
    table = make_table("survival", "Table 7. Time-to-event analysis", cols, rows, [
        f"Kaplan-Meier estimates at {landmark:g} units of follow-up. Log-rank test compares {groups[0]} with {groups[1]} (two-sided).",
        ("Hazard ratio from a Cox proportional hazards model adjusted for " + ", ".join(cox_used[1:]) + ". Proportional hazards were not formally confirmed; interpret the hazard ratio with caution.") if hr is not None and len(cox_used) > 1 else
        ("Hazard ratio from an unadjusted Cox proportional hazards model. Proportional hazards were not formally tested because of limited events; interpret the hazard ratio with caution." if hr is not None else "Cox model was not estimable."),
    ])
    meta = {"groups": [r["group"] for r in surv_rows], "landmark": landmark, "pLogrank": p_logrank, "hr": hr, "hrLow": hrlo, "hrHigh": hrhi,
            "pCox": padj, "coxCovariates": cox_used, "n": int(len(tmp)), "events": int(tmp["__event"].sum()),
            "survival": [{"group": r["group"], "n": r["n"], "events": r["events"], "estimate": r["survival"], "low": r["survLow"], "high": r["survHigh"], "median": r["median"]} for r in surv_rows],
            "timeUnit": cfg.get("timeUnit") or ("" if time_col.lower().find("month") >= 0 else "")}
    return table, meta, kms


def mcid_table(paired_results: list[dict], groups: list[str], cfg: dict) -> dict | None:
    from scipy import stats
    from statsmodels.stats.contingency_tables import Table2x2
    if not paired_results:
        return None
    outcomes = cfg.get("outcomes", [])
    if not any(o.get("mcid") not in (None, "") for o in outcomes):
        return None
    cols = [("outcome", "Outcome"), ("ga", f"{groups[0]}"), ("gb", f"{groups[1]}"), ("diff", "Risk difference, B − A (95% CI)"), ("or", "Odds ratio (95% CI)"), ("p", "p value")]
    rows: list[dict] = []
    ncol = len(cols)
    for o in outcomes:
        if o.get("mcid") in (None, ""):
            continue
        label = o.get("label") or f"{o.get('pre')} to {o.get('post')}"
        ra = next((r for r in paired_results if r["outcome"] == label and r["group"] == groups[0]), None)
        rb = next((r for r in paired_results if r["outcome"] == label and r["group"] == groups[1]), None)
        if not ra or not rb or not ra["n"] or not rb["n"]:
            continue
        ea, eb = ra["mcidAchieved"] or 0, rb["mcidAchieved"] or 0
        table = np.array([[ea, ra["n"] - ea], [eb, rb["n"] - eb]])
        try:
            p = float(stats.fisher_exact(table).pvalue)
            rd = eb / rb["n"] - ea / ra["n"]
            se = math.sqrt((ea / ra["n"]) * (1 - ea / ra["n"]) / ra["n"] + (eb / rb["n"]) * (1 - eb / rb["n"]) / rb["n"])
            t2 = Table2x2(table, shift_zeros=True)
            orv, orlo, orhi = float(t2.oddsratio), *[float(x) for x in t2.oddsratio_confint()]
        except Exception:
            p = rd = se = orv = orlo = orhi = None
        cells = [f"{label} (MCID ≥ {float(o['mcid']):g})",
                 f"{ea}/{ra['n']} ({100 * ea / ra['n']:.1f}%)", f"{eb}/{rb['n']} ({100 * eb / rb['n']:.1f}%)",
                 f"{100 * rd:.1f}% ({100 * (rd - 1.96 * se):.1f} to {100 * (rd + 1.96 * se):.1f})" if rd is not None else "—",
                 fmt_ci(orv, orlo, orhi) if orv is not None else "—", fmt_p(p, True)]
        rows.append(row_for(ncol, cells))
    if not rows:
        return None
    return make_table("mcid", "Table 8. Achievement of the minimal clinically important difference", cols, rows, [
        "MCID thresholds were entered by the researcher in the analysis plan. They are not universal and require verification for the population, procedure, and follow-up interval.",
        "p values are from the Fisher exact test and are not adjusted for multiple comparisons.",
    ])


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------
def _plt():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    return plt


def _style(cfg: dict) -> dict:
    s = dict(cfg.get("style") or {})
    pal = PALETTES.get(s.get("palette", "navy_teal"), PALETTES["navy_teal"])
    return {
        "palette": pal, "dpi": int(s.get("dpi", 300) or 300), "width": float(s.get("width", 6.5) or 6.5),
        "height": float(s.get("height", 4.2) or 4.2), "font": float(s.get("fontSize", 9) or 9),
        "showPoints": bool(s.get("showPoints", True)),
    }


def _save_fig(fig, out_dir: str, name: str, style: dict, project_id: str) -> dict:
    os.makedirs(out_dir, exist_ok=True)
    files = {}
    for ext in ("png", "svg", "pdf"):
        fn = f"{name}.{ext}"
        path = os.path.join(out_dir, fn)
        kw = {"bbox_inches": "tight"}
        if ext == "png":
            kw["dpi"] = style["dpi"]
        fig.savefig(path, **kw)
        files[ext] = f"/api/files/{project_id}/figures/{fn}"
    return files


def _apply_axes(ax, style):
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color("#9aa5b1")
    ax.spines["bottom"].set_color("#9aa5b1")
    ax.tick_params(colors="#25364a", labelsize=style["font"] - 1)
    ax.grid(axis="y", color="#e3e8ee", linewidth=0.7, zorder=0)
    ax.set_axisbelow(True)


def make_figures(df: pd.DataFrame, group_col: str, groups: list[str], gdfs: dict[str, pd.DataFrame], cfg: dict, out_dir: str, project_id: str, extras: dict) -> list[dict]:
    plt = _plt()
    import matplotlib.patches as mpatches
    style = _style(cfg)
    pal = style["palette"]
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": style["font"], "svg.fonttype": "none", "pdf.fonttype": 42})
    figs: list[dict] = []
    outcomes = cfg.get("outcomes", [])
    if not outcomes:
        return figs
    primary = outcomes[0]
    pre, post = primary.get("pre"), primary.get("post")
    ylabel = primary.get("label") or "Primary outcome"
    if pre in df.columns and post in df.columns and len(groups) >= 2:
        gl = groups[:2]
        # 1) Paired individual-change plot, one panel per group
        try:
            fig, axes = plt.subplots(1, len(gl), figsize=(style["width"], style["height"]), sharey=True)
            if len(gl) == 1:
                axes = [axes]
            for i, g in enumerate(gl):
                ax = axes[i]
                x = to_numeric(gdfs[g][pre]); y = to_numeric(gdfs[g][post])
                ok = x.notna() & y.notna(); x, y = x[ok], y[ok]
                _apply_axes(ax, style)
                if style["showPoints"]:
                    for xv, yv in zip(x, y):
                        ax.plot([0, 1], [xv, yv], color="#a9b4bf", alpha=0.45, linewidth=0.7, zorder=1)
                    ax.scatter(np.zeros(len(x)), x, s=12, color=pal[1], alpha=0.55, zorder=2, edgecolors="none")
                    ax.scatter(np.ones(len(y)), y, s=12, color=pal[0], alpha=0.55, zorder=2, edgecolors="none")
                ax.plot([0, 1], [x.mean(), y.mean()], color=pal[0], marker="o", markersize=7, linewidth=2.2, zorder=3)
                ax.errorbar([0], [x.mean()], yerr=[[x.mean() - (x.mean() - 1.96 * x.std(ddof=1) / math.sqrt(len(x))) if len(x) > 1 else 0]],
                            fmt="none", ecolor=pal[0], capsize=3, zorder=4)
                ax.set_xticks([0, 1]); ax.set_xticklabels(["Preoperative", "Follow-up"])
                ax.set_xlim(-0.35, 1.35)
                ax.set_title(f"{g}\nn={len(x)}", fontsize=style["font"], color="#17324d", loc="left")
                if i == 0:
                    ax.set_ylabel(ylabel)
            fig.suptitle(f"Individual changes in {ylabel} from preoperative to follow-up", fontsize=style["font"] + 2, color="#17324d", x=0.02, ha="left", y=1.02)
            fig.tight_layout()
            files = _save_fig(fig, out_dir, "fig_paired_primary", style, project_id); plt.close(fig)
            figs.append({"id": "paired_primary", "title": f"Individual changes in {ylabel}", "files": files,
                         "caption": f"Paired preoperative and follow-up {ylabel} values for individual patients in each group. Grey lines connect values from the same patient; the bold line joins group means. Patients with missing preoperative or follow-up values are not shown."})
        except Exception:
            if os.environ.get("ORTHO_DEBUG"):
                import traceback
                traceback.print_exc()
            plt.close("all")

        # 2) Box + jitter plot at both time points
        try:
            fig, ax = plt.subplots(figsize=(style["width"], style["height"]))
            _apply_axes(ax, style)
            positions, data, colors = [], [], []
            for j, g in enumerate(gl):
                for k, col in enumerate((pre, post)):
                    vals = to_numeric(gdfs[g][col]).dropna()
                    data.append(vals); positions.append(j * 2.4 + k * 0.9); colors.append(pal[1] if k == 0 else pal[0])
            bp = ax.boxplot(data, positions=positions, widths=0.55, patch_artist=True, showfliers=False,
                            medianprops={"color": "white", "linewidth": 1.6}, whiskerprops={"color": "#6b7785"}, capprops={"color": "#6b7785"})
            for patch, c in zip(bp["boxes"], colors):
                patch.set_facecolor(c); patch.set_alpha(0.82); patch.set_edgecolor(c)
            if style["showPoints"]:
                rng = np.random.default_rng(7)
                for vals, pos, c in zip(data, positions, colors):
                    jit = rng.uniform(-0.16, 0.16, len(vals))
                    ax.scatter(np.full(len(vals), pos) + jit, vals, s=11, color="#1b2a3a", alpha=0.38, zorder=3, edgecolors="none")
            ax.set_xticks([0.45 + j * 2.4 for j in range(len(gl))])
            tick_labels = []
            for g in gl:
                gx = to_numeric(gdfs[g][pre]); gy = to_numeric(gdfs[g][post])
                tick_labels.append(f"{g}\n(n={int((gx.notna() & gy.notna()).sum())})")
            ax.set_xticklabels(tick_labels)
            ax.set_ylabel(ylabel)
            ax.set_title(f"{ylabel} by group and time point", loc="left", color="#17324d", fontsize=style["font"] + 2)
            handles = [mpatches.Patch(color=pal[1], label="Preoperative"), mpatches.Patch(color=pal[0], label="Follow-up")]
            ax.legend(handles=handles, frameon=False, loc="upper left", fontsize=style["font"] - 1, ncol=2)
            fig.tight_layout()
            files = _save_fig(fig, out_dir, "fig_box_primary", style, project_id); plt.close(fig)
            figs.append({"id": "box_primary", "title": f"{ylabel} by group and time point", "files": files,
                         "caption": f"Boxplots show the median and interquartile range for {ylabel}; whiskers extend to 1.5 times the interquartile range. Points show individual patients with small horizontal jitter. Group n values require both a preoperative and a follow-up value."})
        except Exception:
            if os.environ.get("ORTHO_DEBUG"):
                import traceback
                traceback.print_exc()
            plt.close("all")

    # 3) Kaplan-Meier curve
    surv = extras.get("survival")
    kms = extras.get("kms")
    if surv and kms:
        try:
            fig, ax = plt.subplots(figsize=(style["width"], style["height"] * 1.08))
            _apply_axes(ax, style)
            ax.grid(axis="x", color="#e9edf2", linewidth=0.6)
            for i, g in enumerate(surv["groups"][:2]):
                km = kms[g]
                km.plot_survival_function(ax=ax, ci_show=True, color=pal[i], linewidth=2, show_censors=True,
                                          ci_alpha=0.12, censor_styles={"ms": 5, "marker": "|", "mew": 1.2})
            ax.set_ylim(0, 1.03); ax.set_xlim(left=0)
            ax.set_ylabel("Event-free survival probability")
            ax.set_xlabel("Follow-up time")
            ax.set_title("Kaplan-Meier event-free survival by group", loc="left", color="#17324d", fontsize=style["font"] + 2)
            ax.legend(frameon=False, loc="lower left", fontsize=style["font"] - 1)
            ax.text(0.99, 0.02, f"Log-rank p={fmt_p(surv['pLogrank'])}", transform=ax.transAxes, ha="right", fontsize=style["font"] - 1, color="#25364a")
            fig.tight_layout()
            files = _save_fig(fig, out_dir, "fig_km", style, project_id); plt.close(fig)
            figs.append({"id": "km", "title": "Kaplan-Meier event-free survival", "files": files,
                         "caption": f"Kaplan-Meier estimates of event-free survival for {surv['groups'][0]} and {surv['groups'][1]}. Shaded bands show 95% confidence intervals; vertical ticks mark censored observations. The two-sided log-rank p value is {fmt_p(surv['pLogrank'])}. A hazard ratio was estimated with adjustment for {', '.join(surv['coxCovariates'][1:]) if len(surv['coxCovariates']) > 1 else 'no additional covariates'}."})
        except Exception:
            if os.environ.get("ORTHO_DEBUG"):
                import traceback
                traceback.print_exc()
            plt.close("all")

    # 4) Correlation heatmap
    corr = extras.get("corr")
    if corr and len(corr["vars"]) >= 2:
        try:
            labels = [v.replace("_", " ") for v in corr["vars"]]
            fig, ax = plt.subplots(figsize=(max(4.6, 0.72 * len(labels) + 1.8), max(4.0, 0.65 * len(labels) + 1.4)))
            mat = np.array(corr["matrix"], dtype=float)
            im = ax.imshow(mat, cmap="RdBu_r", vmin=-1, vmax=1)
            ax.set_xticks(range(len(labels))); ax.set_xticklabels(labels, rotation=35, ha="right", fontsize=style["font"] - 2)
            ax.set_yticks(range(len(labels))); ax.set_yticklabels(labels, fontsize=style["font"] - 2)
            for i in range(len(labels)):
                for j in range(len(labels)):
                    ax.text(j, i, f"{mat[i, j]:.2f}", ha="center", va="center", fontsize=style["font"] - 2,
                            color="white" if abs(mat[i, j]) > 0.55 else "#17324d")
            for spine in ax.spines.values():
                spine.set_visible(False)
            cb = fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04); cb.set_label("Pearson r", fontsize=style["font"] - 1)
            ax.set_title(f"Correlation matrix (n={corr['n']})", loc="left", color="#17324d", fontsize=style["font"] + 2)
            fig.tight_layout()
            files = _save_fig(fig, out_dir, "fig_correlation_heatmap", style, project_id); plt.close(fig)
            figs.append({"id": "correlation_heatmap", "title": "Correlation heatmap", "files": files,
                         "caption": f"Pearson correlation coefficients among {', '.join(labels)} (complete-case n={corr['n']}). Blue indicates positive correlation and red indicates negative correlation. These unadjusted correlations describe association, not causation."})
        except Exception:
            if os.environ.get("ORTHO_DEBUG"):
                import traceback
                traceback.print_exc()
            plt.close("all")
    return figs


# ---------------------------------------------------------------------------
# Narrative
# ---------------------------------------------------------------------------
def build_narrative(df: pd.DataFrame, groups: list[str], cfg: dict, tables: dict, extras: dict) -> dict:
    outcomes = cfg.get("outcomes", [])
    paragraphs: list[str] = []
    group_n = {g: int(len(df[df[cfg["groupVar"]].astype(str) == g])) if cfg.get("groupVar") in df.columns else 0 for g in groups}
    total_n = int(len(df)) if not groups else int(sum(group_n.values()))
    pp = []
    if groups:
        pp.append(f"A total of {total_n} patients were included in the analysis: {', '.join(f'{g}, n={group_n[g]}' for g in groups)}.")
    else:
        pp.append(f"The dataset contained {len(df)} records.")
    pp.append(" Baseline demographic and clinical characteristics are summarized in Table 1.")

    # Baseline significance sentence
    try:
        baseline = tables.get("baseline")
        # infer from rows: rows with p column values significant; skip descriptive categorical rows
        sig = []
        for r in baseline["rows"] if baseline else []:
            cells = r["cells"]
            if len(cells) >= 8 and cells[0] and not cells[0].startswith("  ") and cells[0] not in ("No baseline variables were selected.",):
                pv = cells[-2] if len(cells) >= 8 else ""
                try:
                    if pv == "<0.001" or (pv not in ("", "—") and float(pv) < 0.05):
                        # categorical header rows have empty p; only take rows with numeric p
                        sig.append(cells[0])
                except Exception:
                    pass
        if sig:
            pp.append(" Statistically significant baseline differences were observed for " + ", ".join(sig[:5]) + "; these variables were considered when interpreting between-group comparisons.")
        else:
            pp.append(" No statistically significant between-group differences were observed for the baseline variables examined; this does not establish equivalence.")
    except Exception:
        pass
    paragraphs.append("".join(pp))

    paired = extras.get("paired", [])
    between = extras.get("between", [])
    if paired:
        for oi, o in enumerate(outcomes):
            label = o.get("label") or f"{o.get('pre')} to {o.get('post')}"
            allr = next((r for r in paired if r["outcome"] == label and r["group"] == "All patients"), None)
            if not allr:
                continue
            sent = (f"For {label}, the mean score changed from {allr['preMean']:.1f} (SD {allr['preSd']:.1f}) preoperatively to "
                    f"{allr['postMean']:.1f} (SD {allr['postSd']:.1f}) at follow-up (mean change {allr['change']:.1f}, "
                    f"95% CI {allr['ciLow']:.1f} to {allr['ciHigh']:.1f}; {p_phrase(allr['pPaired'])}; dz={allr['dz']:.2f})." if allr['dz'] is not None else
                    f"For {label}, the mean score changed from {allr['preMean']:.1f} to {allr['postMean']:.1f} (mean change {allr['change']:.1f}; {p_phrase(allr['pPaired'])}).")
            gtexts = []
            for g in groups[:2]:
                gr = next((r for r in paired if r["outcome"] == label and r["group"] == g), None)
                if gr:
                    gtexts.append(f"{g}: {gr['preMean']:.1f} to {gr['postMean']:.1f} (change {gr['change']:.1f}, 95% CI {gr['ciLow']:.1f} to {gr['ciHigh']:.1f}; {p_phrase(gr['pPaired'])})")
            if gtexts:
                sent += " By group, " + "; ".join(gtexts) + "."
            br = next((r for r in between if r["outcome"] == label), None)
            if br and "diff" in br:
                sent += (f" The unadjusted difference in change between {groups[1]} and {groups[0]} was {br['diff']:.1f} points "
                         f"(95% CI {br['diffLow']:.1f} to {br['diffHigh']:.1f}; {p_phrase(br['p'])}).")
                if br.get("adjDiff") is not None:
                    sent += (f" After adjustment for the preoperative score, the adjusted difference was {br['adjDiff']:.1f} points "
                             f"(95% CI {br['adjLow']:.1f} to {br['adjHigh']:.1f}; {p_phrase(br['pAdj'])}).")
            if allr.get("mcid") not in (None, "") and allr.get("mcidAchieved") is not None:
                sent += f" The MCID threshold of {float(allr['mcid']):g} points was achieved by {allr['mcidAchieved']} of {allr['n']} patients overall."
            paragraphs.append(sent)
        paragraphs.append("Preoperative and postoperative scores, effect sizes, and both parametric and nonparametric paired tests are shown in Table 2" + (" and Table 3" if between else "") + ".")

    comp = extras.get("complications", [])
    if comp:
        bits = []
        for c in comp:
            bits.append(f"{c['variable'].replace('_', ' ')} occurred in {c['eventsA']}/{c['nA']} ({100 * c['riskA']:.1f}%) in {groups[0]} and {c['eventsB']}/{c['nB']} ({100 * c['riskB']:.1f}%) in {groups[1]} "
                        + (f"(OR {fmt_ci(c['or'], c['orLow'], c['orHigh'])}; {p_phrase(c['p'])})" if c.get("or") is not None else f"({p_phrase(c['p'])})"))
        paragraphs.append("Complication outcomes were recorded as patient-level binary indicators. " + "; ".join(bits) + ". These estimates are unadjusted and the events are not mutually exclusive (Table 4).")

    mc = extras.get("mcidTable")
    corr = extras.get("corr")
    if corr and corr.get("vars") and len(corr["vars"]) >= 2:
        a, b = corr["vars"][0], corr["vars"][-1]
        try:
            from scipy import stats
            sub = pd.DataFrame({a: to_numeric(df[a]), b: to_numeric(df[b])}).dropna()
            r, p = stats.pearsonr(sub[a], sub[b]); lo, hi = ci_fisher_z(float(r), len(sub))
            paragraphs.append(f"In unadjusted correlation analysis, {a.replace('_', ' ')} was associated with {b.replace('_', ' ')} (Pearson r={r:.2f}, 95% CI {lo:.2f} to {hi:.2f}; {p_phrase(float(p))}; n={len(sub)}; Table 5). This association does not establish a causal or independent relation.")
        except Exception:
            pass

    reg = extras.get("regression")
    if reg and reg.get("model"):
        m = reg["model"]; d = m.get("diagnostics", {})
        group_row = None
        for r in tables.get("regression", {}).get("rows", []):
            if groups[1] in r["cells"][0] if len(r["cells"]) > 0 else False:
                group_row = r; break
        sent = f"In the prespecified multivariable linear regression model for {m['primary'].get('label', m['primary'].get('post', 'the primary outcome'))} (n={m['n']}), the model explained {100 * m['r2']:.1f}% of the variance (R²={m['r2']:.3f}; adjusted R²={m['adjR2']:.3f}; {p_phrase(m.get('fP'))})."
        if group_row:
            sent += f" The adjusted between-group difference ({groups[1]} vs {groups[0]}) was {group_row['cells'][1]} ({p_phrase(float(group_row['cells'][2])) if group_row['cells'][2] not in ('—', '') else 'p not estimable'})."
        if m.get("maxVif") is not None:
            sent += f" The maximum variance inflation factor was {m['maxVif']:.2f}."
        paragraphs.append(sent)
        if m.get("warnings"):
            paragraphs.append("Model diagnostics: " + " ".join(m["warnings"]))

    surv = extras.get("survival")
    if surv:
        s0, s1 = surv["survival"][0], surv["survival"][1]
        sent = (f"Time-to-event analysis included {surv['n']} patients and {surv['events']} events. At {surv['landmark']:g} units of follow-up, the Kaplan-Meier event-free survival estimate was "
                f"{100 * s0['estimate']:.1f}% (95% CI {100 * s0['low']:.1f} to {100 * s0['high']:.1f}) in {s0['group']} and "
                f"{100 * s1['estimate']:.1f}% (95% CI {100 * s1['low']:.1f} to {100 * s1['high']:.1f}) in {s1['group']} ({p_phrase(surv['pLogrank'])}).")
        if surv.get("hr") is not None:
            sent += f" The Cox hazard ratio for {s1['group']} versus {s0['group']} was {fmt_ci(surv['hr'], surv['hrLow'], surv['hrHigh'])} ({p_phrase(surv['pCox'])})."
        sent += " Survival curves are shown in Figure 4."  # figure reference fixed later
        paragraphs.append(sent)

    if mc and not any("MCID" in p for p in paragraphs):
        paragraphs.append("Achievement of the minimal clinically important difference is summarized in Table 8. These thresholds require verification for the population and procedure studied.")

    # Figure callouts
    fig_ids = [f["id"] for f in extras.get("figures", [])]
    calls = []
    for fid, label in (("paired_primary", "Individual paired changes are shown in Figure 1"), ("box_primary", "Distributions by group and time point are shown in Figure 2"),
                       ("km", "Kaplan-Meier curves are shown in Figure 3"), ("correlation_heatmap", "The correlation matrix is displayed in Figure 4")):
        if fid in fig_ids:
            calls.append(label)
    if calls:
        paragraphs.append(". ".join(calls) + ".")

    # Replace fixed survival figure wording using actual index
    if surv and "km" in fig_ids:
        idx = fig_ids.index("km") + 1
        paragraphs = [p.replace("Survival curves are shown in Figure 4.", f"Survival curves are shown in Figure {idx}.") for p in paragraphs]

    return {"paragraphs": paragraphs, "wordCount": len(" ".join(paragraphs).split())}


# ---------------------------------------------------------------------------
# Action: full analysis
# ---------------------------------------------------------------------------
def action_full(payload: dict) -> dict:
    dataset_path = payload["datasetPath"]
    cfg = payload.get("config") or {}
    project_id = str(payload.get("projectId") or "project")
    outputs_dir = payload.get("outputsDir") or os.path.join(os.getcwd(), "data", "outputs", project_id)
    df = load_dataset(dataset_path)
    group_col = cfg.get("groupVar")
    if not group_col or group_col not in df.columns:
        raise ValueError("Select a valid group variable before running the analysis.")
    pre = [o.get("pre") for o in cfg.get("outcomes", [])]
    post = [o.get("post") for o in cfg.get("outcomes", [])]
    if not cfg.get("outcomes"):
        raise ValueError("Define at least one preoperative and postoperative outcome pair.")
    for o in cfg["outcomes"]:
        if o.get("pre") not in df.columns or o.get("post") not in df.columns:
            raise ValueError(f"Outcome columns not found: {o.get('pre')} / {o.get('post')}.")
    groups, gdfs = group_summary(df, group_col)
    if len(groups) < 1:
        raise ValueError("The group variable has no non-missing values.")
    # exclude patients without a valid group from all analysis
    df = df[df[group_col].notna()].copy()
    groups, gdfs = group_summary(df, group_col)

    quality = inspect_dataframe(df)
    tables: dict[str, Any] = {}
    t1 = baseline_table(df, group_col, groups, gdfs, cfg); tables["baseline"] = t1
    t2, paired = paired_table(df, group_col, groups, gdfs, cfg)
    if t2: tables["paired"] = t2
    t3, between = between_table(df, group_col, groups, gdfs, cfg)
    if t3: tables["between"] = t3
    t4, comp = complications_table(df, group_col, groups, cfg)
    if t4: tables["complications"] = t4
    t5, corr = correlation_analysis(df, cfg)
    if t5: tables["correlation"] = t5
    t6, reg = regression_analysis(df, group_col, groups, cfg)
    if t6: tables["regression"] = t6
    t7, surv, kms = survival_analysis(df, group_col, groups, cfg)
    if t7: tables["survival"] = t7
    t8 = mcid_table(paired, groups, cfg)
    if t8: tables["mcid"] = t8

    extras = {"paired": paired, "between": between, "complications": comp, "corr": corr, "regression": reg, "survival": surv, "mcidTable": t8, "kms": kms}
    figs = make_figures(df, group_col, groups, gdfs, cfg, outputs_dir, project_id, extras)
    extras["figures"] = figs
    narrative = build_narrative(df, groups, cfg, tables, extras)

    return {
        "generatedAt": pd.Timestamp.now().isoformat(),
        "software": "Python " + sys.version.split()[0] + "; SciPy, statsmodels, lifelines, pandas, matplotlib",
        "engineVersion": "1.0",
        "config": cfg,
        "groups": groups,
        "n": int(len(df)),
        "quality": {"issues": quality["issues"], "missingCells": quality["missingCells"]},
        "tables": tables,
        "tableOrder": list(tables.keys()),
        "figures": figs,
        "narrative": narrative,
        "paired": paired,
        "between": between,
        "complications": comp,
        "regression": reg,
        "survival": surv,
        "correlation": corr,
        "audit": [
            "Dataset loaded from the normalized copy; original upload was not modified.",
            "Patients with missing group assignment were excluded from all analyses.",
            "Each outcome was analyzed using available pairs or complete cases as specified in table footnotes.",
            "No numerical result was generated by a language model.",
        ],
    }


# ---------------------------------------------------------------------------
# Action: sample size / precision
# ---------------------------------------------------------------------------
def action_sample_size(payload: dict) -> dict:
    from scipy import stats
    cfg = payload.get("config") or {}
    method = cfg.get("method", "independent_means")
    alpha = float(cfg.get("alpha", 0.05) or 0.05)
    power = float(cfg.get("power", 80) or 80) / 100.0
    dropout = float(cfg.get("dropout", 0) or 0) / 100.0
    ratio = float(cfg.get("ratio", 1) or 1)
    outcome = cfg.get("outcomeName") or "the primary outcome"
    retrospective = bool(cfg.get("retrospective"))
    n_available = cfg.get("availableN")
    z_a = stats.norm.ppf(1 - alpha / 2)
    z_b = stats.norm.ppf(power)
    result: dict[str, Any] = {"method": method, "alpha": alpha, "power": power * 100, "dropout": dropout * 100, "retrospective": retrospective}

    if retrospective:
        n = int(float(n_available or 0))
        if n < 4:
            raise ValueError("Enter the number of patients available for a precision analysis.")
        sd = float(cfg.get("sd") or 0)
        if sd <= 0:
            raise ValueError("Enter a standard deviation greater than zero for the precision analysis.")
        # two-sample detectable standardized effect with n per group ~ n/2
        n1 = math.ceil(n / (1 + ratio)); n2 = max(2, n - n1)
        try:
            from statsmodels.stats.power import TTestIndPower
            d = float(TTestIndPower().solve_power(nobs1=n1, ratio=n2 / n1, alpha=alpha, power=power, alternative="two-sided"))
        except Exception:
            d = (z_a + z_b) * math.sqrt(1 / n1 + 1 / n2)
        mdes = d * sd
        result.update({"availableN": n, "mdes": mdes, "standardizedEffect": d, "nPerGroup": [n1, n2], "sd": sd})
        result["statement"] = (f"This retrospective study was not based on an a priori sample size calculation. With {n} patients available for analysis, "
                               f"a two-sided test at alpha {alpha:g} had {power * 100:g}% power to detect a standardized mean difference of {d:.2f}, "
                               f"corresponding to a difference of {mdes:.1f} points on {outcome} (SD, {sd:.1f}). This precision analysis describes the detectable effect "
                               f"and should not be presented as a prospective sample size justification.")
        result["interpretation"] = "Detectable-effect analysis for a retrospective cohort; not an a priori calculation."
        return result

    def inflate(n: float) -> int:
        return int(math.ceil(n / max(0.05, 1 - dropout)))

    if method == "paired_means":
        diff = abs(float(cfg.get("meanDiff") or 0)); sd = float(cfg.get("sd") or 0)
        if diff <= 0 or sd <= 0:
            raise ValueError("Enter a non-zero mean difference and a standard deviation for the paired calculation.")
        d = diff / sd
        from statsmodels.stats.power import TTestPower
        n_raw = float(TTestPower().solve_power(effect_size=d, alpha=alpha, power=power, alternative="two-sided"))
        n_adj = inflate(n_raw); result.update({"nPerGroup": n_adj, "nTotal": n_adj, "nRaw": math.ceil(n_raw), "effectSize": d})
        result["statement"] = (f"A paired comparison of {outcome} was planned. Assuming a mean within-patient change of {diff:g} points "
                               f"(SD, {sd:g}; standardized effect size, {d:.2f}), a two-sided alpha of {alpha:g}, and {power * 100:g}% power, "
                               f"{math.ceil(n_raw)} patients with paired data were required. Allowing for {dropout * 100:g}% loss to follow-up, "
                               f"{n_adj} patients were required.")
    elif method == "independent_means":
        diff = abs(float(cfg.get("meanDiff") or 0)); sd = float(cfg.get("sd") or 0)
        if diff <= 0 or sd <= 0:
            raise ValueError("Enter a non-zero mean difference and a standard deviation for the independent-groups calculation.")
        d = diff / sd
        from statsmodels.stats.power import TTestIndPower
        n1_raw = float(TTestIndPower().solve_power(effect_size=d, alpha=alpha, power=power, ratio=ratio, alternative="two-sided"))
        n1 = inflate(n1_raw); n2 = int(math.ceil(n1 * ratio))
        result.update({"nPerGroup": [n1, n2], "nTotal": n1 + n2, "nRawPerGroup": [math.ceil(n1_raw), math.ceil(n1_raw * ratio)], "effectSize": d})
        result["statement"] = (f"An independent-groups comparison of {outcome} was planned. Assuming a mean difference of {diff:g} points "
                               f"(SD, {sd:g}; standardized effect size, {d:.2f}), a two-sided alpha of {alpha:g}, {power * 100:g}% power, and an allocation ratio of {ratio:g}:1, "
                               f"{math.ceil(n1_raw)} and {math.ceil(n1_raw * ratio)} patients were required in the two groups ({math.ceil(n1_raw * (1 + ratio))} total). "
                               f"Allowing for {dropout * 100:g}% loss to follow-up, {n1} and {n2} patients per group ({n1 + n2} total) were required.")
    elif method in ("proportions", "noninferiority_proportions"):
        p1 = float(cfg.get("p1") or 0); p2 = float(cfg.get("p2") or 0)
        if not (0 < p1 < 1) or not (0 < p2 < 1):
            raise ValueError("Enter event proportions between 0 and 1 for both groups (for example, 0.20 and 0.10).")
        if method == "proportions":
            if abs(p1 - p2) < 1e-9:
                raise ValueError("The two event proportions must differ.")
            pbar = (p1 + ratio * p2) / (1 + ratio)
            n1_raw = ((z_a * math.sqrt((1 + 1 / ratio) * pbar * (1 - pbar)) + z_b * math.sqrt(p1 * (1 - p1) + p2 * (1 - p2) / ratio)) / abs(p1 - p2)) ** 2
            n1 = inflate(n1_raw); n2 = int(math.ceil(n1 * ratio))
            result.update({"nPerGroup": [n1, n2], "nTotal": n1 + n2, "nRawPerGroup": [math.ceil(n1_raw), math.ceil(n1_raw * ratio)], "p1": p1, "p2": p2})
            result["statement"] = (f"A comparison of proportions was planned for {outcome}, with expected event risks of {100 * p1:g}% and {100 * p2:g}% "
                                   f"in the two groups. With a two-sided alpha of {alpha:g}, {power * 100:g}% power, and an allocation ratio of {ratio:g}:1, "
                                   f"{math.ceil(n1_raw)} and {math.ceil(n1_raw * ratio)} patients were required ({math.ceil(n1_raw * (1 + ratio))} total). "
                                   f"Allowing for {dropout * 100:g}% loss to follow-up, {n1} and {n2} patients per group ({n1 + n2} total) were required.")
        else:
            margin = float(cfg.get("margin") or 0)
            if margin <= 0 or abs(p1 - p2) >= margin:
                raise ValueError("For a noninferiority proportion, the noninferiority margin must be positive and larger than the absolute risk difference.")
            delta = margin - abs(p1 - p2)
            pbar = (p1 + p2) / 2
            n1_raw = 2 * (stats.norm.ppf(1 - alpha) + z_b) ** 2 * pbar * (1 - pbar) / delta ** 2
            n1 = inflate(n1_raw); n2 = n1
            result.update({"nPerGroup": [n1, n2], "nTotal": n1 + n2, "nRawPerGroup": [math.ceil(n1_raw), math.ceil(n1_raw)], "margin": margin})
            result["statement"] = (f"A noninferiority comparison of proportions was planned for {outcome}, with expected event risks of {100 * p1:g}% and {100 * p2:g}% "
                                   f"and a noninferiority margin of {100 * margin:g} percentage points. With a one-sided alpha of {alpha:g} and {power * 100:g}% power, "
                                   f"{math.ceil(n1_raw)} patients per group were required. Allowing for {dropout * 100:g}% loss to follow-up, {n1} patients per group ({n1 + n2} total) were required.")
    elif method == "correlation":
        r = float(cfg.get("correlation") or 0)
        if not (0 < abs(r) < 1):
            raise ValueError("Enter a non-zero correlation coefficient with absolute value below 1.")
        n_raw = ((z_a + z_b) / math.atanh(abs(r))) ** 2 + 3
        n_adj = inflate(n_raw)
        result.update({"nPerGroup": n_adj, "nTotal": n_adj, "nRaw": math.ceil(n_raw), "correlation": abs(r)})
        result["statement"] = (f"For a correlation analysis of {outcome}, assuming a correlation coefficient of {abs(r):g}, a two-sided alpha of {alpha:g}, "
                               f"and {power * 100:g}% power (Fisher z transformation), {math.ceil(n_raw)} patients were required. "
                               f"Allowing for {dropout * 100:g}% loss to follow-up, {n_adj} patients were required.")
    elif method in ("noninferiority_means", "equivalence_means"):
        margin = float(cfg.get("margin") or 0); sd = float(cfg.get("sd") or 0); diff = abs(float(cfg.get("meanDiff") or 0))
        if margin <= 0 or sd <= 0:
            raise ValueError("Enter a positive noninferiority/equivalence margin and standard deviation.")
        if method == "noninferiority_means":
            if diff >= margin:
                raise ValueError("The assumed mean difference must be smaller than the noninferiority margin.")
            n1_raw = 2 * (stats.norm.ppf(1 - alpha) + z_b) ** 2 * sd ** 2 / (margin - diff) ** 2
            label = "noninferiority"
            alpha_txt = f"one-sided alpha of {alpha:g}"
        else:
            n1_raw = 2 * (stats.norm.ppf(1 - alpha) + z_b) ** 2 * sd ** 2 / margin ** 2
            label = "equivalence"
            alpha_txt = f"two-sided alpha of {alpha:g} (two one-sided tests)"
        n1 = inflate(n1_raw); n2 = n1
        result.update({"nPerGroup": [n1, n2], "nTotal": n1 + n2, "nRawPerGroup": [math.ceil(n1_raw), math.ceil(n1_raw)], "margin": margin, "sd": sd})
        result["statement"] = (f"A {label} trial of {outcome} was planned with a margin of {margin:g} points and a common standard deviation of {sd:g} points"
                               + (f" (assumed mean difference, {diff:g} points)" if method == "noninferiority_means" else "") +
                               f". Using a {alpha_txt} and {power * 100:g}% power, {math.ceil(n1_raw)} patients per group were required. "
                               f"Allowing for {dropout * 100:g}% loss to follow-up, {n1} patients per group ({n1 + n2} total) were required.")
    elif method == "survival":
        hr = float(cfg.get("hazardRatio") or 0); prob_event = float(cfg.get("eventRate") or 0)
        if hr <= 0 or hr == 1 or not (0 < prob_event <= 1):
            raise ValueError("Enter a hazard ratio not equal to 1 and an expected event probability between 0 and 1.")
        events = (z_a + z_b) ** 2 / (0.25 * math.log(hr) ** 2)
        n_raw = events / prob_event
        n_adj = inflate(n_raw); n1 = int(math.ceil(n_adj / 2)); n2 = n_adj - n1
        result.update({"nPerGroup": [n1, n2], "nTotal": n1 + n2, "events": math.ceil(events), "hazardRatio": hr, "eventRate": prob_event})
        result["statement"] = (f"For a time-to-event comparison of {outcome}, assuming a hazard ratio of {hr:g}, a two-sided alpha of {alpha:g}, "
                               f"{power * 100:g}% power, and an overall event probability of {100 * prob_event:g}%, {math.ceil(events)} events were required "
                               f"(Schoenfeld formula). This corresponds to {math.ceil(n_raw)} patients before and {n_adj} patients after allowing for {dropout * 100:g}% loss to follow-up.")
    elif method == "multiple_means":
        f_effect = float(cfg.get("effectSize") or 0)
        k = int(float(cfg.get("groups") or 2))
        if f_effect <= 0 or k < 2:
            raise ValueError("Enter a positive effect size (Cohen f) and at least two groups.")
        from statsmodels.stats.power import FTestAnovaPower
        n_total_raw = float(FTestAnovaPower().solve_power(effect_size=f_effect, alpha=alpha, power=power, k_groups=k))
        n_raw = n_total_raw / k; n_adj = inflate(n_raw)
        result.update({"nPerGroup": n_adj, "nTotal": n_adj * k, "nRawPerGroup": math.ceil(n_raw), "groups": k, "effectSize": f_effect})
        result["statement"] = (f"A comparison across {k} groups was planned for {outcome}. Assuming a Cohen f of {f_effect:g}, a two-sided alpha of {alpha:g}, "
                               f"and {power * 100:g}% power (one-way ANOVA), {math.ceil(n_raw)} patients per group were required. "
                               f"Allowing for {dropout * 100:g}% loss to follow-up, {n_adj} patients per group ({n_adj * k} total) were required.")
    elif method == "regression":
        f2 = float(cfg.get("effectSize") or 0); predictors = int(float(cfg.get("predictors") or 1))
        if f2 <= 0 or predictors < 1:
            raise ValueError("Enter a positive Cohen f² and at least one predictor.")
        # noncentral F power approximation
        df1 = predictors; df2 = 10
        n = 20
        def power_at(nn: int) -> float:
            df2_ = max(1, nn - predictors - 1)
            fcrit = stats.f.ppf(1 - alpha, df1, df2_)
            nc = f2 * nn
            return float(1 - stats.ncf.cdf(fcrit, df1, df2_, nc))
        lo, hi = predictors + 3, 200000
        while lo < hi:
            mid = (lo + hi) // 2
            if power_at(mid) >= power: hi = mid
            else: lo = mid + 1
        n_raw = lo; n_adj = inflate(n_raw)
        result.update({"nPerGroup": n_adj, "nTotal": n_adj, "nRaw": n_raw, "effectSize": f2, "predictors": predictors})
        result["statement"] = (f"A multivariable linear regression model with {predictors} predictor(s) was planned for {outcome}. Assuming a Cohen f² of {f2:g}, "
                               f"a two-sided alpha of {alpha:g}, and {power * 100:g}% power, {n_raw} patients were required. "
                               f"Allowing for {dropout * 100:g}% loss to follow-up, {n_adj} patients were required.")
    else:
        raise ValueError("Unsupported sample size method. Choose one of the listed methods.")

    if ratio != 1 and isinstance(result.get("nPerGroup"), list):
        result["allocationRatio"] = ratio
    result["totalLabel"] = f"{result.get('nTotal', '')}"
    return result


# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------
def main() -> None:
    try:
        payload = json.load(sys.stdin)
        action = payload.get("action")
        if action == "inspect_dataset":
            result = action_inspect(payload)
        elif action == "full_analysis":
            result = action_full(payload)
        elif action == "sample_size":
            result = action_sample_size(payload)
        else:
            raise ValueError(f"Unknown action: {action}")
        print(json.dumps(json_safe(result), allow_nan=False))
    except Exception as exc:
        print(json.dumps({"error": str(exc), "type": type(exc).__name__}))
        sys.exit(1)


if __name__ == "__main__":
    main()
