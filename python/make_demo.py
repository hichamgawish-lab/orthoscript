#!/usr/bin/env python3
"""Create a deterministic, clearly labelled demo dataset for OrthoScript."""
import os
import numpy as np
import pandas as pd

rng = np.random.default_rng(20261216)
n = 60
group = np.array(["Remnant-preserving ACLR"] * 30 + ["Standard ACLR"] * 30)
age = np.clip(np.round(rng.normal(28, 7, n)), 16, 50).astype(int)
sex = np.where(rng.random(n) < 0.38, "Female", "Male")
bmi = np.round(np.clip(rng.normal(24.5, 3.2, n), 18.5, 34.0), 1)
ikdc_pre = np.round(np.clip(rng.normal(50, 10, n), 25, 72), 1)
koos_pre = np.round(np.clip(rng.normal(52, 11, n), 24, 75), 1)
lysholm_pre = np.round(np.clip(rng.normal(56, 10, n), 30, 78), 1)

# Remnant-preserving group: slightly larger improvement on average; overlap is substantial.
delta_ikdc = rng.normal(32, 9, n)
delta_ikdc[30:] = rng.normal(27, 9, 30)
delta_koos = rng.normal(29, 10, n)
delta_koos[30:] = rng.normal(24, 10, 30)
delta_lysholm = rng.normal(29, 9, n)
delta_lysholm[30:] = rng.normal(25, 9, 30)

ikdc_6m = np.round(np.clip(ikdc_pre + 0.62 * delta_ikdc + rng.normal(0, 3, n), 40, 100), 1)
ikdc_12m = np.round(np.clip(ikdc_pre + delta_ikdc, 45, 100), 1)
koos_12m = np.round(np.clip(koos_pre + delta_koos, 45, 100), 1)
lysholm_12m = np.round(np.clip(lysholm_pre + delta_lysholm, 45, 100), 1)
acl_rsi_12m = np.round(np.clip(rng.normal(72, 15, n) + np.where(group == "Remnant-preserving ACLR", 6, 0), 20, 100), 1)

# Patient-level binary outcomes (not counts of separate complications)
comp_p = np.where(group == "Remnant-preserving ACLR", 0.10, 0.17)
complication = (rng.random(n) < comp_p).astype(int)
reoperation = ((rng.random(n) < np.where(complication == 1, 0.65, 0.015))).astype(int)
failure = ((rng.random(n) < np.where(group == "Remnant-preserving ACLR", 0.07, 0.20))).astype(int)

followup = np.round(rng.choice([12, 12, 12, 18, 24, 24, 24], n, p=[0.3, 0.2, 0.15, 0.1, 0.1, 0.08, 0.07]), 0)
# Guarantee at least one later follow-up for failures; keep all follow-up >= 12 months.
followup = np.maximum(followup, 12)
failure_time = np.where(failure == 1, np.round(rng.uniform(3.0, 22.0, n), 1), followup)
failure_time = np.minimum(failure_time, followup)

ikdc_12m = np.where(failure == 1, np.minimum(ikdc_12m, np.round(rng.uniform(52, 76, n), 1)), ikdc_12m)

df = pd.DataFrame({
    "patient_id": [f"ACL-{i:03d}" for i in range(1, n + 1)],
    "group": group,
    "age": age,
    "sex": sex,
    "bmi": bmi,
    "ikdc_pre": ikdc_pre,
    "koos_pre": koos_pre,
    "lysholm_pre": lysholm_pre,
    "ikdc_6m": ikdc_6m,
    "ikdc_12m": ikdc_12m,
    "koos_12m": koos_12m,
    "lysholm_12m": lysholm_12m,
    "acl_rsi_12m": acl_rsi_12m,
    "complication": complication,
    "reoperation": reoperation,
    "failure": failure,
    "followup_months": followup.astype(int),
    "failure_time_months": failure_time,
})
# Introduce a small amount of realistic missingness for the quality report (never hidden).
df.loc[[7, 23], "koos_12m"] = np.nan
df.loc[[41], "ikdc_6m"] = np.nan
os.makedirs("public", exist_ok=True)
df.to_csv("public/demo_acl.csv", index=False)
print(df.shape)
print(df.groupby("group")[["ikdc_pre", "ikdc_12m", "koos_pre", "koos_12m", "failure", "complication"]].mean().round(1))
