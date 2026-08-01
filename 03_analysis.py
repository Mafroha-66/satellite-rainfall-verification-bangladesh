"""
====================================================================
 SCRIPT C  —  VERIFICATION METRICS + FIGURES
====================================================================
 KI KORE:
   Script A theke asha CSV pore, protita product-er
   POD / FAR / CSI / BIAS hisheb kore, ar bar chart banay.

 KOTHAY CHALABE:
   Google Colab (shobcheye shoja) ba nijer computer-e.

 COLAB-E CHALANOR NIYOM:
   1. colab.research.google.com  ->  New notebook
   2. Bam pashe folder icon -> CSV gulo upload koro
   3. Ei code paste kore Run

 JODI CSV EKHONO NA THAKE:
   DEMO_MODE = True rakho -> nokol data diye chalabe,
   jate tumi dekhte paro output kemon hobe.
====================================================================
"""

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

# ====================================================================
# SETTINGS
# ====================================================================
DEMO_MODE = True          # <<< CSV pele False kore dao

REFERENCE = "IMERG"                                   # reference product
CANDIDATES = ["CHIRPS", "GSMaP", "PERSIANN", "ERA5"]  # jader jachai kora hobe
PERCENTILES = [95, 99]                                # extreme-er sanga

REGIONS = ["Haor_Sylhet", "Coastal_SW", "Barind_NW", "Central_Floodplain"]
CSV_PATTERN = "rainfall_{}.csv"    # Script A-r export naam


# ====================================================================
# 1. VERIFICATION METRICS
# ====================================================================
def verification_metrics(ref, cand, percentile):
    """
    Categorical verification.

    Extreme-er sanga REFERENCE theke asche, tai shob product
    ekoi mapkathi-te bicharito hoy.

      H (hit)         = duitai bole "extreme"
      M (miss)        = reference bole extreme, candidate bole na
      F (false alarm) = candidate bole extreme, reference bole na

      POD  = H/(H+M)      koto % extreme dhorte parlo   (1 = best)
      FAR  = F/(H+F)      koto % alarm bhul chilo       (0 = best)
      CSI  = H/(H+M+F)    shamogrik dokkhota            (1 = best)
      BIAS = (H+F)/(H+M)  beshi/kom bola                (1 = best)
    """
    mask = ~(np.isnan(ref) | np.isnan(cand))
    ref, cand = ref[mask], cand[mask]

    if len(ref) < 30:
        return None

    thr = np.percentile(ref, percentile)

    ref_ext = ref >= thr
    cand_ext = cand >= thr

    H = int(np.sum(ref_ext & cand_ext))
    M = int(np.sum(ref_ext & ~cand_ext))
    F = int(np.sum(~ref_ext & cand_ext))

    pod = H / (H + M) if (H + M) > 0 else np.nan
    far = F / (H + F) if (H + F) > 0 else np.nan
    csi = H / (H + M + F) if (H + M + F) > 0 else np.nan
    bias = (H + F) / (H + M) if (H + M) > 0 else np.nan

    # aro duita — journal version-er jonno kaje lagbe
    corr = np.corrcoef(ref, cand)[0, 1]
    rmse = float(np.sqrt(np.mean((cand - ref) ** 2)))

    return {
        "threshold_mm": round(float(thr), 2),
        "n_days": len(ref),
        "hits": H, "misses": M, "false_alarms": F,
        "POD": round(pod, 3), "FAR": round(far, 3),
        "CSI": round(csi, 3), "BIAS": round(bias, 3),
        "correlation": round(float(corr), 3),
        "RMSE_mm": round(rmse, 2),
    }


# ====================================================================
# 2. DATA LOADING
# ====================================================================
def make_demo_data(region, n_days=365 * 3, seed=0):
    """Nokol data — shudhu code test korar jonno."""
    rng = np.random.default_rng(seed)

    # region bhede bristi-r dhoron alada
    shape = {"Haor_Sylhet": 0.45, "Coastal_SW": 0.40,
             "Barind_NW": 0.30, "Central_Floodplain": 0.35}.get(region, 0.35)
    scale = {"Haor_Sylhet": 12, "Coastal_SW": 10,
             "Barind_NW": 7, "Central_Floodplain": 9}.get(region, 9)

    imerg = rng.gamma(shape, scale, n_days)

    # protita product-er nijer durbolota
    settings = {
        "CHIRPS":   (0.92, 3.0),
        "GSMaP":    (0.85, 4.0),
        "PERSIANN": (0.62, 5.5),   # extreme-e shobcheye kharap
        "ERA5":     (0.78, 4.5),
    }
    # haor-e shob product kharap kore (bastob pattern)
    penalty = 0.80 if region == "Haor_Sylhet" else 1.0

    data = {"date": pd.date_range("2022-01-01", periods=n_days),
            "region": region, "IMERG": imerg}

    for name, (mult, noise) in settings.items():
        vals = imerg * mult * penalty + rng.normal(0, noise, n_days)
        data[name] = np.clip(vals, 0, None)

    return pd.DataFrame(data)


def load_region(region):
    """CSV pore, na thakle demo data dey."""
    if DEMO_MODE:
        return make_demo_data(region, seed=abs(hash(region)) % 10000)

    path = CSV_PATTERN.format(region)
    df = pd.read_csv(path)
    for col in [REFERENCE] + CANDIDATES:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    return df


# ====================================================================
# 3. RUN ANALYSIS
# ====================================================================
def run_analysis():
    rows = []

    for region in REGIONS:
        try:
            df = load_region(region)
        except FileNotFoundError:
            print(f"  [skip] {region} — CSV pawa jay nai")
            continue

        if REFERENCE not in df.columns:
            print(f"  [skip] {region} — {REFERENCE} column nai")
            continue

        ref = df[REFERENCE].to_numpy(dtype=float)

        for cand_name in CANDIDATES:
            if cand_name not in df.columns:
                continue
            cand = df[cand_name].to_numpy(dtype=float)

            for pctl in PERCENTILES:
                m = verification_metrics(ref, cand, pctl)
                if m is None:
                    continue
                m.update({"region": region, "product": cand_name,
                          "percentile": f"P{pctl}"})
                rows.append(m)

    results = pd.DataFrame(rows)
    if results.empty:
        print("Kono result nai — CSV path check koro.")
        return results

    cols = ["region", "product", "percentile", "threshold_mm", "n_days",
            "hits", "misses", "false_alarms",
            "POD", "FAR", "CSI", "BIAS", "correlation", "RMSE_mm"]
    results = results[cols]
    results.to_csv("verification_results.csv", index=False)
    return results


# ====================================================================
# 4. FIGURE — TOMAR MAIN SLIDE
# ====================================================================
def make_figure(results, metric="POD"):
    """Grouped bar chart: bam-e P95, dan-e P99."""
    fig, axes = plt.subplots(1, 2, figsize=(13, 5), sharey=True)
    colors = ["#1f4e79", "#2e75b6", "#9dc3e6", "#c9c9c9"]

    for ax, pctl in zip(axes, ["P95", "P99"]):
        sub = results[results["percentile"] == pctl]
        if sub.empty:
            continue

        pivot = sub.pivot(index="product", columns="region", values=metric)
        pivot = pivot.reindex(CANDIDATES)

        x = np.arange(len(pivot.index))
        n = len(pivot.columns)
        width = 0.8 / n

        for i, region in enumerate(pivot.columns):
            ax.bar(x + i * width - 0.4 + width / 2, pivot[region],
                   width, label=region.replace("_", " "),
                   color=colors[i % len(colors)], edgecolor="white", linewidth=0.6)

        ax.set_xticks(x)
        ax.set_xticklabels(pivot.index, fontsize=10)
        ax.set_title(f"{pctl} threshold (extreme rainfall)", fontsize=12)
        ax.set_ylim(0, 1)
        ax.grid(axis="y", alpha=0.3, linestyle="--")
        ax.set_axisbelow(True)

    axes[0].set_ylabel(f"{metric}  (1 = perfect)", fontsize=11)
    axes[1].legend(title="Region", fontsize=9, title_fontsize=9,
                   loc="upper right")

    fig.suptitle(
        f"{metric} of satellite rainfall products against IMERG, Bangladesh",
        fontsize=13, fontweight="bold")
    fig.tight_layout()
    out = f"figure_{metric}.png"
    fig.savefig(out, dpi=200, bbox_inches="tight")
    plt.close(fig)
    return out


# ====================================================================
# 5. MAIN
# ====================================================================
if __name__ == "__main__":
    print("=" * 62)
    print("SATELLITE RAINFALL PRODUCT VERIFICATION")
    print("DEMO MODE" if DEMO_MODE else "REAL DATA MODE")
    print("=" * 62)

    results = run_analysis()

    if not results.empty:
        print("\n--- RESULTS TABLE ---")
        print(results.to_string(index=False))

        for metric in ["POD", "CSI"]:
            f = make_figure(results, metric)
            print(f"\nFigure saved: {f}")

        # Abstract-er jonno ready-made line
        print("\n" + "=" * 62)
        print("ABSTRACT-E BOSANOR MOTO LINE:")
        print("=" * 62)
        for prod in CANDIDATES:
            p95 = results[(results["product"] == prod) &
                          (results["percentile"] == "P95")]["POD"].mean()
            p99 = results[(results["product"] == prod) &
                          (results["percentile"] == "P99")]["POD"].mean()
            if not np.isnan(p95):
                print(f"  {prod:9s}: POD {p95:.2f} (P95)  ->  {p99:.2f} (P99)")

        worst = results[results["percentile"] == "P99"].nsmallest(1, "POD")
        if not worst.empty:
            w = worst.iloc[0]
            print(f"\n  Shobcheye kharap: {w['product']} in "
                  f"{w['region']} — POD {w['POD']:.2f} at P99")
        print("\nFile saved: verification_results.csv")
