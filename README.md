# Satellite Rainfall Verification & Flood-Exposure Analysis over Bangladesh

Evaluating how consistently satellite and reanalysis rainfall products observe
flood-driving extreme rainfall across Bangladesh — and what their disagreement
means for the population a flood warning would reach.

All processing runs in **Google Earth Engine**. The analysis underlies two
research abstracts (under review) at international conferences.

---

## Motivation

Flood early warning in Bangladesh depends heavily on satellite rainfall
estimates, because the ground rain-gauge network is sparse. Several global
products (IMERG, CHIRPS, GSMaP, PERSIANN-CDR, ERA5-Land) are freely available
and often treated as interchangeable. But if a product fails to detect the
intense rainfall that triggers a flood, the warning issued from it will not
reach the people who need it.

This project asks two linked questions:

1. **Detection skill** — how reliably does each product detect extreme
   rainfall, and how does that vary by region? *(categorical verification)*
2. **Population exposure** — how much does the choice of product change the
   number of people identified as exposed during real floods? *(exposure mapping)*

---

## Data

| Product | Type | Resolution | Role |
|---|---|---|---|
| IMERG Final Run (GPM V07) | Satellite | 0.1°, half-hourly | Reference |
| CHIRPS | Satellite + station | 0.05°, daily | Candidate |
| GSMaP | Satellite (MW+IR) | 0.1°, hourly | Candidate |
| PERSIANN-CDR | Satellite (IR) | 0.25°, daily | Candidate |
| ERA5-Land | Reanalysis | 0.1°, hourly | Candidate |
| WorldPop | Gridded population | 100 m | Exposure |

Study regions: **Sylhet haor basin, southwest coast, Barind Tract, central
floodplain.** Study period: **2010–2024** (verification), plus event windows
for the 2022 Sylhet, 2024 Feni and 2020 northwest floods.

---

## Methods

**Categorical verification** at the 95th and 99th percentiles of the reference:

- **POD** (Probability of Detection) = H / (H + M)
- **FAR** (False Alarm Ratio) = F / (H + F)
- **CSI** (Critical Success Index) = H / (H + M + F)
- **Frequency bias** = (H + F) / (H + M)

**Population exposure** — event-total rainfall exceeding operational thresholds
is intersected with WorldPop to estimate exposed population per product, and
maps of *disagreement* (where the reference sees heavy rain but a product does
not) are produced.

---

## Key findings

- Detection skill **collapses for the most extreme rainfall**: POD falls from
  the 95th to the 99th percentile for almost every product and region.
- **PERSIANN-CDR** detects only 4–9% of 99th-percentile events, and none on the
  southwest coast.
- **GSMaP** is the most stable detector but over-detects (frequency bias > 1).
- No single product is best everywhere — **skill is both product- and
  region-dependent.**
- In flood events, product choice changes estimated exposed population
  substantially, and the direction of disagreement is **not stable between
  events** — so no fixed bias correction resolves it.
  ![POD by region](pod_by_region.png)

![POD heatmap at 99th percentile](pod_heatmap.png)

---

## Repository structure

```
01_verification_all_regions.js   # POD/FAR/CSI, 4 regions, GEE
02_flood_exposure.js             # event exposure + disagreement maps
03_analysis.py                   # metrics + figures (Python)
04_presentation_visuals.js       # POD heatmap + spatial POD map
```

---

## How to run

The GEE JavaScript files (`.js`) run in the
[Earth Engine Code Editor](https://code.earthengine.google.com):
paste a script, press **Run**, and read the console tables / map layers.
Start with a short period to test, then extend to the full record.

The Python file (`03_analysis.py`) runs in Google Colab or locally
(`pandas`, `numpy`, `matplotlib`); set `DEMO_MODE = False` after exporting the
CSVs from the GEE scripts.

---

## Related work

Two abstracts drawing on this pipeline are under review:

- *Detection Skill of Satellite Precipitation Products for Extreme Rainfall over
  Bangladesh: A Multi-Region Verification* — RMetS Meteorological Observing
  Systems Mini Conference 2026.
- *Sensitivity of Flood Warning Population Exposure to Satellite Precipitation
  Product Selection in Bangladesh* — 1st JURS International Conference
  (JICIRSIGC 2026).

---

## Author

**Mafroha Somiya** — Geography & Environment, University of Dhaka
GIS & Remote Sensing · Geospatial Data Analysis
[LinkedIn](https://www.linkedin.com/in/mafroha-somiya) · mafrohasomiya@gmail.com

---

## Notes

IMERG Final Run is used as a **benchmark reference**, not ground truth;
distinguishing which product is *correct* would require gauge validation.
This is an active, early-stage research project; findings are preliminary and
the analysis is being extended to more events and to the socioeconomic profile
of the populations each product omits.
