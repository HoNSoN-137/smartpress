# ModelArts semantic rescue summary

- Execution: Huawei ModelArts real-time inference
- Corpus: development corpus only; not final unseen-test evidence
- Clips analysed: 26
- Semantic interventions: 13 (50.0%)
- v4 quality pass: 26/26
- Hybrid quality pass: 26/26
- Semantic rescues: 0
- Semantic regressions: 0
- Quality gain without size increase: 0
- Interventions with a measured output effect: 13
- Quality-metric improvements: 9
- Smaller outputs: 5
- Pareto improvements: 0
- Measured tradeoffs while both arms pass: 13
- Aligned semantic interventions: 11
- Conflicting semantic interventions: 2
- Conflicting interventions with quality-metric improvement: 2
- Semantic classification: accuracy 95.2%, macro-F1 0.951020 (21 labelled clips)

> The same corpus informed v4 development. ModelArts training and evaluation must also respect source-clip-level splits; do not present these numbers as final generalization.

| Clip | Semantic label | Confidence | Frame agreement | Alignment | v4 CRF initial→final | Hybrid CRF initial→final | v4 SSIM/VMAF | Hybrid SSIM/VMAF | Hybrid−v4 bytes | Result |
|---|---|---:|---:|---|---:|---:|---|---|---:|---|
| 人物訪談／課程 | low_light | 80.7% | 100.0% | conflict | 22→22 | 22→22 | 0.996208/98.800661 | 0.996208/98.800661 | 0 B | unchanged |
| 文字／銳利邊緣投影片 | low_light | 62.3% | 100.0% | aligned | 18→18 | 17→17 | 0.999865/96.888565 | 0.999981/96.810571 | -439 B | tradeoff (both pass) |
| 高動態運動／預告 | nature_detail | 68.1% | 100.0% | conflict | 20→20 | 20→20 | 0.999955/99.979342 | 0.999955/99.979342 | 0 B | unchanged |
| 暗光夜景顆粒 | low_light | 75.1% | 100.0% | aligned | 22→20 | 21→19 | 0.990227/94.847126 | 0.993438/98.822724 | +34,496 B | tradeoff (both pass) |
| 高細節自然風景 | nature_detail | 98.9% | 100.0% | conflict | 22→22 | 22→22 | 0.987955/92.140460 | 0.987955/92.140460 | 0 B | unchanged |
| nature_detail_waterfall_2213 | crowd_motion | 99.2% | 100.0% | conflict | 22→22 | 22→22 | 0.978581/92.584456 | 0.978581/92.584456 | 0 B | unchanged |
| nature_detail_flowers_1186 | nature_detail | 100.0% | 100.0% | conflict | 22→22 | 22→22 | 0.997411/94.304866 | 0.997411/94.304866 | 0 B | unchanged |
| nature_detail_coffee_beans_4982 | nature_detail | 100.0% | 100.0% | conflict | 22→22 | 22→22 | 0.989837/96.465266 | 0.989837/96.465266 | 0 B | unchanged |
| city_traffic_las_vegas_4251 | city_motion | 99.9% | 100.0% | conflict | 19→19 | 19→19 | 0.991637/99.805908 | 0.991637/99.805908 | 0 B | unchanged |
| city_traffic_sunset_cars_1599 | city_motion | 100.0% | 100.0% | conflict | 22→22 | 22→22 | 0.995161/95.326423 | 0.995161/95.326423 | 0 B | unchanged |
| city_traffic_times_square_day_4442 | city_motion | 83.0% | 100.0% | aligned | 19→19 | 18→18 | 0.990866/95.765794 | 0.992511/96.111996 | +110,447 B | tradeoff (both pass) |
| people_podcast_listener_52195 | portrait | 99.9% | 100.0% | aligned | 22→22 | 23→23 | 0.989345/94.407925 | 0.987958/93.790738 | -25,519 B | tradeoff (both pass) |
| people_podcast_woman_52184 | portrait | 99.3% | 100.0% | aligned | 22→22 | 23→23 | 0.990793/94.525996 | 0.989741/93.993344 | -24,060 B | tradeoff (both pass) |
| people_interviewer_listening_52190 | portrait | 99.9% | 100.0% | aligned | 22→22 | 23→23 | 0.989356/95.886001 | 0.988265/95.209773 | -22,820 B | tradeoff (both pass) |
| sports_soccer_one_on_one_43483 | high_motion | 99.3% | 100.0% | aligned | 22→22 | 21→21 | 0.984098/99.500988 | 0.986245/99.697031 | +89,935 B | tradeoff (both pass) |
| sports_basketball_training_44448 | high_motion | 100.0% | 100.0% | aligned | 22→22 | 21→21 | 0.984010/97.350522 | 0.986272/98.023589 | +60,963 B | tradeoff (both pass) |
| sports_runner_track_609 | high_motion | 100.0% | 100.0% | aligned | 22→20 | 21→21 | 0.977054/96.325923 | 0.972319/95.566916 | -196,571 B | tradeoff (both pass) |
| night_full_moon_haze_4433 | low_light | 100.0% | 100.0% | aligned | 22→22 | 21→21 | 0.994473/92.165184 | 0.994687/92.610238 | +22,611 B | tradeoff (both pass) |
| night_tokyo_street_4451 | low_light | 75.9% | 100.0% | conflict | 19→19 | 19→19 | 0.991418/98.457149 | 0.991418/98.457149 | 0 B | unchanged |
| night_times_square_rain_4332 | low_light | 100.0% | 100.0% | conflict | 19→19 | 19→19 | 0.990084/99.001861 | 0.990084/99.001861 | 0 B | unchanged |
| water_crowds_rocky_coast_51502 | crowd_motion | 100.0% | 100.0% | conflict | 22→22 | 22→22 | 0.994176/93.971685 | 0.994176/93.971685 | 0 B | unchanged |
| water_crowds_street_junction_4401 | crowd_motion | 48.4% | 66.7% | aligned | 19→19 | 19→19 | 0.987205/99.641800 | 0.987205/99.641800 | 0 B | unchanged |
| water_crowds_concert_4185 | crowd_motion | 100.0% | 100.0% | aligned | 21→21 | 20→20 | 0.981587/99.934078 | 0.984436/99.944436 | +198,191 B | tradeoff (both pass) |
| text_screens_signing_contract_241 | text_screen | 100.0% | 100.0% | conflict | 22→22 | 21→21 | 0.989413/95.983747 | 0.990587/96.561611 | +30,595 B | tradeoff (both pass) |
| text_screens_laptop_spreadsheet_308 | text_screen | 100.0% | 100.0% | conflict | 22→22 | 21→21 | 0.989322/95.658092 | 0.990489/96.084693 | +26,113 B | tradeoff (both pass) |
| text_screens_smartphone_4915 | text_screen | 79.5% | 100.0% | conflict | 22→22 | 22→22 | 0.989623/93.836134 | 0.989623/93.836134 | 0 B | unchanged |

A rescue is evidence of downstream value only when the report uses real ModelArts inference. Local mocks validate plumbing, not semantic accuracy or causal benefit.

No strict failure-to-pass rescue was observed. Report semantic interventions and their size/quality tradeoffs honestly; do not claim that ModelArts universally improves compression.
