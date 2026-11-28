# SmartPress benchmark summary

- Generated: 2026-11-27T15:57:32.618Z
- Corpus: development (development)
- Manifest: data/benchmark/real-manifest.json
- Unseen relative to development: no
- Environment: local-unverified; darwin arm64; 8 logical cores; ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
- Repetitions: 1; timing statistic: median

| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 26 | 326.1 KB | 50.85% | 0.988026 | 95.175887 | 92.3% | 0.0% |
| Fixed 700 kbps ABR | 26 | 406.2 KB | 23.41% | 0.992262 | 96.088381 | 69.2% | 0.0% |
| SmartPress v4 | 26 | 371.9 KB | 41.31% | 0.989961 | 95.934874 | 100.0% | 7.7% |

| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |
|---|---:|---:|---:|---:|
| SmartPress vs preset | +43.9 KB | +0.001262 | +0.691291 | 1/25/0 |
| SmartPress vs fixed ABR | -3.5 KB | -0.000077 | -0.048691 | 14/12/0 |

Exploratory two-sided exact sign tests on output size (ties excluded): SmartPress vs preset p=0.0000; SmartPress vs fixed ABR p=0.8450. Not adjusted for multiple comparisons; assumes source-clip independence.

> Development corpus; includes synthetic stress tests and user-provided media. Not unseen-test evidence.

> ModelArts execution: Huawei ModelArts real-time inference. The same corpus informed v4 development. ModelArts training and evaluation must also respect source-clip-level splits; do not present these numbers as final generalization.

| 素材 | 內容畫像 | 預設 CRF 23 | 固定 700 kbps | v4 AI 推薦 | v4＋ModelArts | ModelArts-only | AI 分析 ms |
|---|---|---|---|---|---|---|---|
| 人物訪談／課程 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 127.3／703.3／575.9 |
| 文字／銳利邊緣投影片（合成） | 暗部＋高細節 | CRF 23/medium | 700 kbps/medium | CRF 18/medium | CRF 18/medium | CRF 22/fast | 83.4／540.1／456.7 |
| 高動態運動／預告（合成） | 頻繁切換／高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 20/fast | CRF 22/medium | 74.5／531.8／457.3 |
| 暗光夜景顆粒（合成） | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 22→20/medium | CRF 22→20/fast | 254.9／1127.6／872.8 |
| 高細節自然風景 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 144.2／838.1／693.9 |
| nature_detail_waterfall_2213 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 115.2／749.9／634.7 |
| nature_detail_flowers_1186 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 20/medium | 82.2／461.1／378.9 |
| nature_detail_coffee_beans_4982 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 22/fast | CRF 20/medium | 91.0／498.8／407.8 |
| city_traffic_las_vegas_4251 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 21/fast | 125.0／706.0／580.9 |
| city_traffic_sunset_cars_1599 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/fast | 80.0／458.4／378.4 |
| city_traffic_times_square_day_4442 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 18/fast | CRF 21/fast | 138.5／737.3／598.8 |
| people_podcast_listener_52195 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 87.3／571.4／484.1 |
| people_podcast_woman_52184 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 86.1／614.0／527.8 |
| people_interviewer_listening_52190 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 85.9／578.1／492.3 |
| sports_soccer_one_on_one_43483 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 21/fast | CRF 21/fast | 105.3／605.6／500.3 |
| sports_basketball_training_44448 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 21/fast | 119.5／603.6／484.1 |
| sports_runner_track_609 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 21/medium | CRF 21/fast | 133.5／759.2／625.7 |
| night_full_moon_haze_4433 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 77.1／531.2／454.1 |
| night_tokyo_street_4451 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 22/fast | 120.7／690.2／569.5 |
| night_times_square_rain_4332 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 20/medium | 116.8／633.9／517.1 |
| water_crowds_rocky_coast_51502 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 80.6／465.9／385.3 |
| water_crowds_street_junction_4401 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 19/fast | CRF 22/fast | 142.0／747.9／605.9 |
| water_crowds_concert_4185 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 21/fast | CRF 20/fast | CRF 21/fast | 215.4／672.3／456.9 |
| text_screens_signing_contract_241 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 87.8／613.2／525.4 |
| text_screens_laptop_spreadsheet_308 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 88.3／644.6／556.3 |
| text_screens_smartphone_4915 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 84.7／532.5／447.8 |

| 素材 | 預設：大小／SSIM／VMAF | 固定碼率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定碼率 |
|---|---|---|---|---|
| 人物訪談／課程 | 566.2 KB／0.995391／98.512403 | 628.3 KB／0.996318／98.895137 | 613.9 KB／0.996208／98.800661 | -14.4 KB；SSIM -0.000110；VMAF -0.094476 |
| 文字／銳利邊緣投影片 | 104.3 KB／0.999797／96.653045 | 108.4 KB／1.000000／97.414599 | 105.5 KB／0.999865／96.888565 | -2.9 KB；SSIM -0.000135；VMAF -0.526034 |
| 高動態運動／預告 | 107.2 KB／0.999905／99.982114 | 111.1 KB／0.999999／99.982248 | 107.0 KB／0.999955／99.979342 | -4.1 KB；SSIM -0.000044；VMAF -0.002906 |
| 暗光夜景顆粒 | 6.47 MB／0.882391／75.816132 | 641.8 KB／0.628979／48.998051 | 9.44 MB／0.990227／94.847126 | +8.81 MB；SSIM +0.361248；VMAF +45.849075 |
| 高細節自然風景 | 424.3 KB／0.987038／91.342712 | 406.8 KB／0.986471／90.649299 | 485.0 KB／0.987955／92.140460 | +78.2 KB；SSIM +0.001484；VMAF +1.491161 |
| nature_detail_waterfall_2213 | 514.4 KB／0.974627／91.378271 | 391.1 KB／0.966711／88.609283 | 609.0 KB／0.978581／92.584456 | +217.8 KB；SSIM +0.011870；VMAF +3.975173 |
| nature_detail_flowers_1186 | 137.4 KB／0.996997／93.929235 | 420.4 KB／0.999359／96.992330 | 155.8 KB／0.997411／94.304866 | -264.6 KB；SSIM -0.001948；VMAF -2.687464 |
| nature_detail_coffee_beans_4982 | 264.8 KB／0.988818／96.075233 | 374.5 KB／0.991035／97.713628 | 305.0 KB／0.989837／96.465266 | -69.6 KB；SSIM -0.001198；VMAF -1.248362 |
| city_traffic_las_vegas_4251 | 855.0 KB／0.980571／98.739812 | 424.4 KB／0.957618／90.647125 | 1.32 MB／0.991637／99.805908 | +923.1 KB；SSIM +0.034019；VMAF +9.158783 |
| city_traffic_sunset_cars_1599 | 86.6 KB／0.994343／94.748612 | 405.7 KB／0.999110／97.625927 | 99.5 KB／0.995161／95.326423 | -306.2 KB；SSIM -0.003949；VMAF -2.299504 |
| city_traffic_times_square_day_4442 | 685.6 KB／0.981786／93.995545 | 430.2 KB／0.968590／90.480279 | 1.06 MB／0.990866／95.765794 | +656.8 KB；SSIM +0.022276；VMAF +5.285515 |
| people_podcast_listener_52195 | 166.9 KB／0.987958／93.790738 | 390.7 KB／0.994699／96.549941 | 191.8 KB／0.989345／94.407925 | -198.9 KB；SSIM -0.005354；VMAF -2.142016 |
| people_podcast_woman_52184 | 161.9 KB／0.989741／93.993344 | 376.9 KB／0.995078／96.721569 | 185.4 KB／0.990793／94.525996 | -191.5 KB；SSIM -0.004285；VMAF -2.195573 |
| people_interviewer_listening_52190 | 171.0 KB／0.988265／95.209773 | 378.3 KB／0.993488／97.860829 | 193.3 KB／0.989356／95.886001 | -184.9 KB；SSIM -0.004132；VMAF -1.974828 |
| sports_soccer_one_on_one_43483 | 599.9 KB／0.981038／99.118606 | 409.4 KB／0.971001／94.903555 | 698.6 KB／0.984098／99.500988 | +289.2 KB；SSIM +0.013097；VMAF +4.597433 |
| sports_basketball_training_44448 | 387.3 KB／0.981552／96.559528 | 385.5 KB／0.980595／96.044648 | 438.8 KB／0.984010／97.350522 | +53.3 KB；SSIM +0.003415；VMAF +1.305874 |
| sports_runner_track_609 | 830.4 KB／0.960667／93.852437 | 426.3 KB／0.924033／88.675992 | 1.31 MB／0.977054／96.325923 | +911.1 KB；SSIM +0.053021；VMAF +7.649931 |
| night_full_moon_haze_4433 | 92.0 KB／0.994285／91.312103 | 385.1 KB／0.996280／95.267635 | 109.9 KB／0.994473／92.165184 | -275.2 KB；SSIM -0.001807；VMAF -3.102451 |
| night_tokyo_street_4451 | 490.2 KB／0.982758／96.990670 | 422.0 KB／0.978340／96.132115 | 785.5 KB／0.991418／98.457149 | +363.5 KB；SSIM +0.013078；VMAF +2.325034 |
| night_times_square_rain_4332 | 651.3 KB／0.979951／96.905998 | 430.4 KB／0.968151／93.439395 | 1.00 MB／0.990084／99.001861 | +595.7 KB；SSIM +0.021933；VMAF +5.562466 |
| water_crowds_rocky_coast_51502 | 216.4 KB／0.993125／93.428536 | 424.0 KB／0.997392／95.954866 | 250.3 KB／0.994176／93.971685 | -173.7 KB；SSIM -0.003216；VMAF -1.983181 |
| water_crowds_street_junction_4401 | 1.51 MB／0.973899／98.884826 | 454.5 KB／0.909453／80.160842 | 2.26 MB／0.987205／99.641800 | +1.82 MB；SSIM +0.077752；VMAF +19.480958 |
| water_crowds_concert_4185 | 1.45 MB／0.975115／99.910893 | 490.1 KB／0.904411／79.862583 | 1.83 MB／0.981587／99.934078 | +1.35 MB；SSIM +0.077176；VMAF +20.071495 |
| text_screens_signing_contract_241 | 182.4 KB／0.988095／95.277394 | 357.8 KB／0.993580／97.834937 | 208.7 KB／0.989413／95.983747 | -149.1 KB；SSIM -0.004167；VMAF -1.851190 |
| text_screens_laptop_spreadsheet_308 | 164.7 KB／0.988117／95.142001 | 381.7 KB／0.993983／97.145488 | 187.8 KB／0.989322／95.658092 | -193.8 KB；SSIM -0.004661；VMAF -1.487396 |
| text_screens_smartphone_4915 | 180.2 KB／0.988506／92.989745 | 395.1 KB／0.993959／96.651658 | 204.2 KB／0.989623／93.836134 | -190.9 KB；SSIM -0.004336；VMAF -2.815524 |

| 素材 | 預設編碼 ms | 固定碼率編碼 ms | AI 編碼 ms | AI 分析＋編碼 ms |
|---|---:|---:|---:|---:|
| 人物訪談／課程 | 278.7 | 279.2 | 270.0 | 397.3 |
| 文字／銳利邊緣投影片 | 110.8 | 111.6 | 116.5 | 199.9 |
| 高動態運動／預告 | 260.1 | 312.3 | 251.9 | 326.4 |
| 暗光夜景顆粒 | 1507.1 | 826.1 | 3144.9 | 3399.8 |
| 高細節自然風景 | 749.4 | 812.0 | 803.1 | 947.3 |
| nature_detail_waterfall_2213 | 394.1 | 377.9 | 414.0 | 529.2 |
| nature_detail_flowers_1186 | 138.3 | 166.6 | 139.7 | 221.9 |
| nature_detail_coffee_beans_4982 | 303.5 | 353.9 | 279.2 | 370.3 |
| city_traffic_las_vegas_4251 | 376.0 | 358.8 | 417.5 | 542.6 |
| city_traffic_sunset_cars_1599 | 142.2 | 182.3 | 143.2 | 223.2 |
| city_traffic_times_square_day_4442 | 325.3 | 300.2 | 306.7 | 445.2 |
| people_podcast_listener_52195 | 234.1 | 302.2 | 249.4 | 336.7 |
| people_podcast_woman_52184 | 239.8 | 341.1 | 250.4 | 336.5 |
| people_interviewer_listening_52190 | 256.2 | 332.2 | 263.7 | 349.6 |
| sports_soccer_one_on_one_43483 | 482.9 | 425.0 | 456.2 | 561.6 |
| sports_basketball_training_44448 | 364.5 | 398.7 | 427.6 | 547.1 |
| sports_runner_track_609 | 446.0 | 411.1 | 1414.7 | 1548.2 |
| night_full_moon_haze_4433 | 233.2 | 361.8 | 235.9 | 313.0 |
| night_tokyo_street_4451 | 278.3 | 291.4 | 462.9 | 583.6 |
| night_times_square_rain_4332 | 331.8 | 304.9 | 379.8 | 496.7 |
| water_crowds_rocky_coast_51502 | 157.2 | 174.0 | 159.5 | 240.1 |
| water_crowds_street_junction_4401 | 600.4 | 498.9 | 776.4 | 918.4 |
| water_crowds_concert_4185 | 775.2 | 534.0 | 518.0 | 733.4 |
| text_screens_signing_contract_241 | 289.3 | 330.6 | 287.5 | 375.3 |
| text_screens_laptop_spreadsheet_308 | 250.4 | 317.4 | 267.0 | 355.3 |
| text_screens_smartphone_4915 | 255.0 | 322.6 | 263.1 | 347.8 |

| 素材 | v4：大小／SSIM／VMAF | v4＋ModelArts：大小／SSIM／VMAF | ModelArts-only：大小／SSIM／VMAF | Hybrid vs v4 | ModelArts-only vs v4 |
|---|---|---|---|---|---|
| 人物訪談／課程 | 613.9 KB／0.996208／98.800661 | 613.9 KB／0.996208／98.800661 | 664.3 KB／0.996926／99.124110 | 0 B；SSIM +0.000000；VMAF +0.000000 | +50.4 KB；SSIM +0.000718；VMAF +0.323449 |
| 文字／銳利邊緣投影片 | 105.5 KB／0.999865／96.888565 | 105.5 KB／0.999865／96.888565 | 104.1 KB／0.999755／96.569880 | 0 B；SSIM +0.000000；VMAF +0.000000 | -1.4 KB；SSIM -0.000110；VMAF -0.318685 |
| 高動態運動／預告 | 107.0 KB／0.999955／99.979342 | 107.0 KB／0.999955／99.979342 | 107.4 KB／0.999952／99.982917 | 0 B；SSIM +0.000000；VMAF +0.000000 | +451 B；SSIM -0.000003；VMAF +0.003575 |
| 暗光夜景顆粒 | 9.44 MB／0.990227／94.847126 | 9.44 MB／0.990227／94.847126 | 9.45 MB／0.990167／94.734467 | 0 B；SSIM +0.000000；VMAF +0.000000 | +4.3 KB；SSIM -0.000060；VMAF -0.112659 |
| 高細節自然風景 | 485.0 KB／0.987955／92.140460 | 485.0 KB／0.987955／92.140460 | 556.5 KB／0.988781／92.910670 | 0 B；SSIM +0.000000；VMAF +0.000000 | +71.5 KB；SSIM +0.000826；VMAF +0.770210 |
| nature_detail_waterfall_2213 | 609.0 KB／0.978581／92.584456 | 721.2 KB／0.982308／93.629723 | 844.3 KB／0.985707／94.615894 | +112.2 KB；SSIM +0.003727；VMAF +1.045267 | +235.3 KB；SSIM +0.007126；VMAF +2.031438 |
| nature_detail_flowers_1186 | 155.8 KB／0.997411／94.304866 | 155.8 KB／0.997411／94.304866 | 202.0 KB／0.998141／95.275925 | 0 B；SSIM +0.000000；VMAF +0.000000 | +46.3 KB；SSIM +0.000730；VMAF +0.971059 |
| nature_detail_coffee_beans_4982 | 305.0 KB／0.989837／96.465266 | 305.0 KB／0.989837／96.465266 | 375.1 KB／0.991526／98.013689 | 0 B；SSIM +0.000000；VMAF +0.000000 | +70.2 KB；SSIM +0.001689；VMAF +1.548423 |
| city_traffic_las_vegas_4251 | 1.32 MB／0.991637／99.805908 | 1.32 MB／0.991637／99.805908 | 1.06 MB／0.985888／99.404576 | 0 B；SSIM +0.000000；VMAF +0.000000 | -262.0 KB；SSIM -0.005749；VMAF -0.401332 |
| city_traffic_sunset_cars_1599 | 99.5 KB／0.995161／95.326423 | 99.5 KB／0.995161／95.326423 | 115.3 KB／0.995748／95.753018 | 0 B；SSIM +0.000000；VMAF +0.000000 | +15.8 KB；SSIM +0.000587；VMAF +0.426595 |
| city_traffic_times_square_day_4442 | 1.06 MB／0.990866／95.765794 | 1.17 MB／0.992511／96.111996 | 869.7 KB／0.986500／94.855181 | +107.9 KB；SSIM +0.001645；VMAF +0.346202 | -217.3 KB；SSIM -0.004366；VMAF -0.910613 |
| people_podcast_listener_52195 | 191.8 KB／0.989345／94.407925 | 166.9 KB／0.987958／93.790738 | 166.9 KB／0.987958／93.790738 | -24.9 KB；SSIM -0.001387；VMAF -0.617187 | -24.9 KB；SSIM -0.001387；VMAF -0.617187 |
| people_podcast_woman_52184 | 185.4 KB／0.990793／94.525996 | 161.9 KB／0.989741／93.993344 | 161.9 KB／0.989741／93.993344 | -23.5 KB；SSIM -0.001052；VMAF -0.532652 | -23.5 KB；SSIM -0.001052；VMAF -0.532652 |
| people_interviewer_listening_52190 | 193.3 KB／0.989356／95.886001 | 171.0 KB／0.988265／95.209773 | 171.0 KB／0.988265／95.209773 | -22.3 KB；SSIM -0.001091；VMAF -0.676228 | -22.3 KB；SSIM -0.001091；VMAF -0.676228 |
| sports_soccer_one_on_one_43483 | 698.6 KB／0.984098／99.500988 | 786.4 KB／0.986245／99.697031 | 786.4 KB／0.986245／99.697031 | +87.8 KB；SSIM +0.002147；VMAF +0.196043 | +87.8 KB；SSIM +0.002147；VMAF +0.196043 |
| sports_basketball_training_44448 | 438.8 KB／0.984010／97.350522 | 498.4 KB／0.986272／98.023589 | 509.4 KB／0.986018／97.704543 | +59.5 KB；SSIM +0.002262；VMAF +0.673067 | +70.6 KB；SSIM +0.002008；VMAF +0.354021 |
| sports_runner_track_609 | 1.31 MB／0.977054／96.325923 | 1.12 MB／0.972319／95.566916 | 1.11 MB／0.972213／95.273474 | -192.0 KB；SSIM -0.004735；VMAF -0.759007 | -205.0 KB；SSIM -0.004841；VMAF -1.052449 |
| night_full_moon_haze_4433 | 109.9 KB／0.994473／92.165184 | 131.9 KB／0.994687／92.610238 | 156.0 KB／0.994909／93.132518 | +22.1 KB；SSIM +0.000214；VMAF +0.445054 | +46.1 KB；SSIM +0.000436；VMAF +0.967334 |
| night_tokyo_street_4451 | 785.5 KB／0.991418／98.457149 | 785.5 KB／0.991418／98.457149 | 552.6 KB／0.984773／97.257145 | 0 B；SSIM +0.000000；VMAF +0.000000 | -232.9 KB；SSIM -0.006645；VMAF -1.200004 |
| night_times_square_rain_4332 | 1.00 MB／0.990084／99.001861 | 1.00 MB／0.990084／99.001861 | 923.1 KB／0.987941／98.635690 | 0 B；SSIM +0.000000；VMAF +0.000000 | -103.0 KB；SSIM -0.002143；VMAF -0.366171 |
| water_crowds_rocky_coast_51502 | 250.3 KB／0.994176／93.971685 | 250.3 KB／0.994176／93.971685 | 288.4 KB／0.995171／94.656458 | 0 B；SSIM +0.000000；VMAF +0.000000 | +38.1 KB；SSIM +0.000995；VMAF +0.684773 |
| water_crowds_street_junction_4401 | 2.26 MB／0.987205／99.641800 | 2.26 MB／0.987205／99.641800 | 1.69 MB／0.977529／99.101210 | 0 B；SSIM +0.000000；VMAF +0.000000 | -583.2 KB；SSIM -0.009676；VMAF -0.540590 |
| water_crowds_concert_4185 | 1.83 MB／0.981587／99.934078 | 2.02 MB／0.984436／99.944436 | 1.83 MB／0.981587／99.934078 | +193.5 KB；SSIM +0.002849；VMAF +0.010358 | 0 B；SSIM +0.000000；VMAF +0.000000 |
| text_screens_signing_contract_241 | 208.7 KB／0.989413／95.983747 | 238.6 KB／0.990587／96.561611 | 308.1 KB／0.992709／97.632147 | +29.9 KB；SSIM +0.001174；VMAF +0.577864 | +99.4 KB；SSIM +0.003296；VMAF +1.648400 |
| text_screens_laptop_spreadsheet_308 | 187.8 KB／0.989322／95.658092 | 213.3 KB／0.990489／96.084693 | 273.3 KB／0.992431／96.678245 | +25.5 KB；SSIM +0.001167；VMAF +0.426601 | +85.5 KB；SSIM +0.003109；VMAF +1.020153 |
| text_screens_smartphone_4915 | 204.2 KB／0.989623／93.836134 | 204.2 KB／0.989623／93.836134 | 231.1 KB／0.990645／94.595434 | 0 B；SSIM +0.000000；VMAF +0.000000 | +27.0 KB；SSIM +0.001022；VMAF +0.759300 |

| 素材 | ModelArts 語意 | 模型信心 | 幀一致度 | Hybrid 對齊 | v4 分析 ms | Hybrid 分析 ms | ModelArts-only 分析 ms | v4 編碼 ms | Hybrid 編碼 ms | ModelArts-only 編碼 ms |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| 人物訪談／課程 | text_screen | 39.7% | 67% | conflict | 127.3 | 703.3 | 575.9 | 270.0 | 401.9 | 312.6 |
| 文字／銳利邊緣投影片 | city_motion | 23.9% | 100% | low_confidence | 83.4 | 540.1 | 456.7 | 116.5 | 124.5 | 141.4 |
| 高動態運動／預告 | portrait | 19.4% | 100% | low_confidence | 74.5 | 531.8 | 457.3 | 251.9 | 263.7 | 272.2 |
| 暗光夜景顆粒 | high_motion | 35.4% | 100% | conflict | 254.9 | 1127.6 | 872.8 | 3144.9 | 4525.9 | 3695.9 |
| 高細節自然風景 | nature_detail | 40.4% | 100% | conflict | 144.2 | 838.1 | 693.9 | 803.1 | 916.2 | 875.1 |
| nature_detail_waterfall_2213 | nature_detail | 77.2% | 100% | aligned | 115.2 | 749.9 | 634.7 | 414.0 | 423.6 | 449.9 |
| nature_detail_flowers_1186 | nature_detail | 87.2% | 100% | conflict | 82.2 | 461.1 | 378.9 | 139.7 | 140.6 | 154.2 |
| nature_detail_coffee_beans_4982 | nature_detail | 89.4% | 100% | conflict | 91.0 | 498.8 | 407.8 | 279.2 | 277.8 | 360.4 |
| city_traffic_las_vegas_4251 | city_motion | 96.6% | 100% | conflict | 125.0 | 706.0 | 580.9 | 417.5 | 416.5 | 350.3 |
| city_traffic_sunset_cars_1599 | city_motion | 84.3% | 100% | conflict | 80.0 | 458.4 | 378.4 | 143.2 | 159.3 | 134.8 |
| city_traffic_times_square_day_4442 | city_motion | 75.1% | 100% | aligned | 138.5 | 737.3 | 598.8 | 306.7 | 315.4 | 330.7 |
| people_podcast_listener_52195 | portrait | 85.5% | 100% | aligned | 87.3 | 571.4 | 484.1 | 249.4 | 236.0 | 257.2 |
| people_podcast_woman_52184 | portrait | 85.6% | 100% | aligned | 86.1 | 614.0 | 527.8 | 250.4 | 377.5 | 260.3 |
| people_interviewer_listening_52190 | portrait | 79.0% | 100% | aligned | 85.9 | 578.1 | 492.3 | 263.7 | 259.0 | 280.3 |
| sports_soccer_one_on_one_43483 | high_motion | 76.6% | 100% | aligned | 105.3 | 605.6 | 500.3 | 456.2 | 389.0 | 505.0 |
| sports_basketball_training_44448 | high_motion | 93.7% | 100% | aligned | 119.5 | 603.6 | 484.1 | 427.6 | 369.1 | 327.2 |
| sports_runner_track_609 | high_motion | 89.1% | 100% | aligned | 133.5 | 759.2 | 625.7 | 1414.7 | 467.0 | 410.2 |
| night_full_moon_haze_4433 | low_light | 90.7% | 100% | aligned | 77.1 | 531.2 | 454.1 | 235.9 | 240.8 | 289.7 |
| night_tokyo_street_4451 | crowd_motion | 37.9% | 67% | conflict | 120.7 | 690.2 | 569.5 | 462.9 | 319.5 | 392.1 |
| night_times_square_rain_4332 | low_light | 84.5% | 100% | conflict | 116.8 | 633.9 | 517.1 | 379.8 | 364.5 | 396.3 |
| water_crowds_rocky_coast_51502 | nature_detail | 50.2% | 100% | conflict | 80.6 | 465.9 | 385.3 | 159.5 | 165.1 | 233.8 |
| water_crowds_street_junction_4401 | city_motion | 43.8% | 67% | aligned | 142.0 | 747.9 | 605.9 | 776.4 | 387.3 | 413.8 |
| water_crowds_concert_4185 | crowd_motion | 92.2% | 100% | aligned | 215.4 | 672.3 | 456.9 | 518.0 | 543.0 | 553.7 |
| text_screens_signing_contract_241 | text_screen | 86.2% | 100% | conflict | 87.8 | 613.2 | 525.4 | 287.5 | 299.6 | 331.9 |
| text_screens_laptop_spreadsheet_308 | text_screen | 94.8% | 100% | conflict | 88.3 | 644.6 | 556.3 | 267.0 | 261.3 | 307.2 |
| text_screens_smartphone_4915 | text_screen | 30.4% | 67% | low_confidence | 84.7 | 532.5 | 447.8 | 263.1 | 260.7 | 297.9 |

推論來源：Huawei ModelArts real-time inference

| 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |
|---|---:|---:|---:|---:|---:|---:|
| v4 | 26 | 371.9 KB | 100.0% | 7.7% | 98.2 | 283.4 |
| v4＋ModelArts | 26 | 395.0 KB | 100.0% | 3.8% | 613.6 | 317.4 |
| ModelArts-only | 26 | 442.3 KB | 100.0% | 3.8% | 508.7 | 328.9 |

| 配對比較 | 中位體積差 | 中位 SSIM 差 | 中位 VMAF 差 | 較細／較大／相同 | SSIM 較高／較低／相同 |
|---|---:|---:|---:|---|---:|---:|
| Hybrid vs v4 | 0 B | +0.000000 | +0.000000 | 4／8／14 | 8／4／14 |
| ModelArts-only vs v4 | +10.0 KB | +0.000218 | +0.099809 | 10／15／1 | 13／12／1 |
| Hybrid vs ModelArts-only | -2.4 KB | +0.000000 | +0.000000 | 14／8／4 | 11／11／4 |

Exploratory two-sided exact sign tests on output size (ties excluded): Hybrid vs v4 p=0.3877; ModelArts-only vs v4 p=0.4244; Hybrid vs ModelArts-only p=0.2863. Not adjusted for multiple comparisons.
