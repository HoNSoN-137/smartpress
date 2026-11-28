# ModelArts semantic rescue summary

- Execution: Huawei ModelArts real-time inference
- Corpus: dedicated unseen holdout corpus; source-clip-level separation from development
- Clips analysed: 21
- Semantic interventions: 5 (23.8%)
- v4 quality pass: 21/21
- Hybrid quality pass: 21/21
- Semantic rescues: 0
- Semantic regressions: 0
- Quality gain without size increase: 0
- Interventions with a measured output effect: 5
- Quality-metric improvements: 5
- Smaller outputs: 0
- Pareto improvements: 0
- Measured tradeoffs while both arms pass: 5
- Aligned semantic interventions: 3
- Conflicting semantic interventions: 2
- Conflicting interventions with quality-metric improvement: 2
- Semantic classification: accuracy 52.4%, macro-F1 0.533766 (21 labelled clips)

> Real ModelArts inference on the dedicated holdout corpus. Verify that no source clip was used for v4 or ModelArts development before presenting this as unseen generalization evidence.

| Clip | Semantic label | Confidence | Frame agreement | Alignment | v4 CRF initial→final | Hybrid CRF initial→final | v4 SSIM/VMAF | Hybrid SSIM/VMAF | Hybrid−v4 bytes | Result |
|---|---|---:|---:|---|---:|---:|---|---|---:|---|
| Cascade de Syratu | crowd_motion | 97.0% | 100.0% | conflict | 21→21 | 21→21 | 0.993558/93.193348 | 0.993558/93.193348 | 0 B | unchanged |
| Waterfall in Huascaran National Park - Peru | crowd_motion | 99.3% | 100.0% | conflict | 21→21 | 21→21 | 0.990817/93.586146 | 0.990817/93.586146 | 0 B | unchanged |
| Front view video of Kawaida Waterfall | city_motion | 53.7% | 66.7% | conflict | 21→21 | 21→21 | 0.992823/93.378049 | 0.992823/93.378049 | 0 B | unchanged |
| Erawan National Park Waterfall Video by Don Ramey Logan | crowd_motion | 59.8% | 100.0% | conflict | 19→19 | 19→19 | 0.989352/96.341762 | 0.989352/96.341762 | 0 B | unchanged |
| Fast-flowing Grande Ronde rapids in Washington | crowd_motion | 54.8% | 100.0% | aligned | 19→19 | 19→19 | 0.988628/99.980306 | 0.988628/99.980306 | 0 B | unchanged |
| Jijiga traffic | high_motion | 38.6% | 33.3% | low_confidence | 21→21 | 21→21 | 0.984758/99.192653 | 0.984758/99.192653 | 0 B | unchanged |
| Roundabout 14 61 | high_motion | 67.1% | 100.0% | conflict | 20→20 | 20→20 | 0.987764/95.724429 | 0.987764/95.724429 | 0 B | unchanged |
| Traffic chaos | city_motion | 73.1% | 100.0% | aligned | 20→20 | 19→19 | 0.984475/95.911032 | 0.987030/96.756364 | +569,527 B | tradeoff (both pass) |
| Miami International Airport June 2024 VID (0) | high_motion | 82.3% | 100.0% | aligned | 19→19 | 18→18 | 0.993631/99.079795 | 0.994545/99.353693 | +421,859 B | tradeoff (both pass) |
| Jogging near Arakawa river, Tokyo | high_motion | 95.5% | 100.0% | conflict | 22→22 | 22→22 | 0.980317/94.901233 | 0.980317/94.901233 | 0 B | unchanged |
| SPAR Budapest Marathon Festival 2026 (2) | high_motion | 37.6% | 66.7% | conflict | 19→19 | 19→19 | 0.991972/95.577541 | 0.991972/95.577541 | 0 B | unchanged |
| Spectators during a football match | crowd_motion | 53.9% | 66.7% | aligned | 20→20 | 20→20 | 0.990896/97.511543 | 0.990896/97.511543 | 0 B | unchanged |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | crowd_motion | 71.1% | 100.0% | aligned | 19→19 | 18→18 | 0.990587/99.519833 | 0.992063/99.660264 | +458,737 B | tradeoff (both pass) |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | crowd_motion | 65.1% | 100.0% | aligned | 21→21 | 21→21 | 0.986584/94.193285 | 0.986584/94.193285 | 0 B | unchanged |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | portrait | 37.6% | 33.3% | low_confidence | 20→20 | 20→20 | 0.989308/96.157417 | 0.989308/96.157417 | 0 B | unchanged |
| Hunt and peck typing - Monkeytype benchmark | text_screen | 100.0% | 100.0% | conflict | 22→22 | 21→21 | 0.983827/97.385361 | 0.985855/98.035368 | +202,825 B | tradeoff (both pass) |
| Speed typing with dvorak | text_screen | 88.9% | 100.0% | conflict | 22→22 | 21→21 | 0.989944/96.288942 | 0.990924/97.056054 | +152,211 B | tradeoff (both pass) |
| Home studio | text_screen | 33.7% | 33.3% | low_confidence | 22→22 | 22→22 | 0.995952/96.375333 | 0.995952/96.375333 | 0 B | unchanged |
| Traffic on bridge at night | city_motion | 71.7% | 100.0% | conflict | 22→22 | 22→22 | 0.993646/95.122504 | 0.993646/95.122504 | 0 B | unchanged |
| Beachfront B-Roll - Night Traffic Time Lapse | low_light | 94.1% | 100.0% | conflict | 22→22 | 22→22 | 0.993818/97.052949 | 0.993818/97.052949 | 0 B | unchanged |
| View of Jinan at night from outside the high-speed railway | low_light | 91.7% | 100.0% | conflict | 22→22 | 22→22 | 0.994787/96.423407 | 0.994787/96.423407 | 0 B | unchanged |

A rescue is evidence of downstream value only when the report uses real ModelArts inference. Local mocks validate plumbing, not semantic accuracy or causal benefit.

No strict failure-to-pass rescue was observed. Report semantic interventions and their size/quality tradeoffs honestly; do not claim that ModelArts universally improves compression.
