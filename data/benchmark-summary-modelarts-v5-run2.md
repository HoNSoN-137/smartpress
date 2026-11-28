# SmartPress benchmark summary

- Generated: 2026-11-27T16:00:35.685Z
- Corpus: development (development)
- Manifest: data/benchmark/real-manifest.json
- Unseen relative to development: no
- Environment: local-unverified; darwin arm64; 8 logical cores; ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
- Repetitions: 1; timing statistic: median

| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 26 | 326.1 KB | 50.85% | 0.988026 | 95.175887 | 92.3% | 0.0% |
| Fixed 700 kbps ABR | 26 | 405.7 KB | 23.76% | 0.992233 | 96.144049 | 69.2% | 0.0% |
| SmartPress v4 | 26 | 371.9 KB | 41.31% | 0.989961 | 95.934874 | 100.0% | 7.7% |

| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |
|---|---:|---:|---:|---:|
| SmartPress vs preset | +43.9 KB | +0.001262 | +0.691291 | 1/25/0 |
| SmartPress vs fixed ABR | -3.5 KB | -0.000089 | -0.053882 | 14/12/0 |

Exploratory two-sided exact sign tests on output size (ties excluded): SmartPress vs preset p=0.0000; SmartPress vs fixed ABR p=0.8450. Not adjusted for multiple comparisons; assumes source-clip independence.

> Development corpus; includes synthetic stress tests and user-provided media. Not unseen-test evidence.

> ModelArts execution: Huawei ModelArts real-time inference. The same corpus informed v4 development. ModelArts training and evaluation must also respect source-clip-level splits; do not present these numbers as final generalization.

| 素材 | 內容畫像 | 預設 CRF 23 | 固定 700 kbps | v4 AI 推薦 | v4＋ModelArts | ModelArts-only | AI 分析 ms |
|---|---|---|---|---|---|---|---|
| 人物訪談／課程 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 97.3／593.7／496.5 |
| 文字／銳利邊緣投影片（合成） | 暗部＋高細節 | CRF 23/medium | 700 kbps/medium | CRF 18/medium | CRF 18/medium | CRF 22/fast | 78.6／438.9／360.3 |
| 高動態運動／預告（合成） | 頻繁切換／高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 20/fast | CRF 22/medium | 68.3／421.3／353.0 |
| 暗光夜景顆粒（合成） | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 22→20/medium | CRF 22→20/fast | 239.0／1039.8／800.8 |
| 高細節自然風景 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 133.2／709.8／576.6 |
| nature_detail_waterfall_2213 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 116.5／633.4／516.9 |
| nature_detail_flowers_1186 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 20/medium | 81.5／428.7／347.2 |
| nature_detail_coffee_beans_4982 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 22/fast | CRF 20/medium | 94.6／490.1／395.5 |
| city_traffic_las_vegas_4251 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 21/fast | 126.8／734.9／608.1 |
| city_traffic_sunset_cars_1599 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/fast | 78.5／433.5／354.9 |
| city_traffic_times_square_day_4442 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 18/fast | CRF 21/fast | 130.9／736.7／605.9 |
| people_podcast_listener_52195 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 86.2／580.8／494.6 |
| people_podcast_woman_52184 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 87.5／586.2／498.6 |
| people_interviewer_listening_52190 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 87.4／620.6／533.2 |
| sports_soccer_one_on_one_43483 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 21/fast | CRF 21/fast | 104.2／611.9／507.7 |
| sports_basketball_training_44448 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 21/fast | 102.7／674.2／571.5 |
| sports_runner_track_609 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 21/medium | CRF 21/fast | 131.1／697.2／566.1 |
| night_full_moon_haze_4433 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 77.6／508.2／430.6 |
| night_tokyo_street_4451 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 22/fast | 121.0／688.0／567.1 |
| night_times_square_rain_4332 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 20/medium | 115.1／613.4／498.3 |
| water_crowds_rocky_coast_51502 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 79.9／550.1／470.2 |
| water_crowds_street_junction_4401 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 19/fast | CRF 22/fast | 141.4／760.5／619.1 |
| water_crowds_concert_4185 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 21/fast | CRF 20/fast | CRF 21/fast | 124.3／644.4／520.0 |
| text_screens_signing_contract_241 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 89.5／586.7／497.2 |
| text_screens_laptop_spreadsheet_308 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 91.0／592.9／501.9 |
| text_screens_smartphone_4915 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 83.6／529.7／446.1 |

| 素材 | 預設：大小／SSIM／VMAF | 固定碼率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定碼率 |
|---|---|---|---|---|
| 人物訪談／課程 | 566.2 KB／0.995391／98.512403 | 629.7 KB／0.996342／98.905520 | 613.9 KB／0.996208／98.800661 | -15.8 KB；SSIM -0.000134；VMAF -0.104859 |
| 文字／銳利邊緣投影片 | 104.3 KB／0.999797／96.653045 | 108.4 KB／1.000000／97.414599 | 105.5 KB／0.999865／96.888565 | -2.9 KB；SSIM -0.000135；VMAF -0.526034 |
| 高動態運動／預告 | 107.2 KB／0.999905／99.982114 | 111.1 KB／0.999999／99.982248 | 107.0 KB／0.999955／99.979342 | -4.1 KB；SSIM -0.000044；VMAF -0.002906 |
| 暗光夜景顆粒 | 6.47 MB／0.882391／75.816132 | 646.6 KB／0.629579／48.903047 | 9.44 MB／0.990227／94.847126 | +8.81 MB；SSIM +0.360648；VMAF +45.944079 |
| 高細節自然風景 | 424.3 KB／0.987038／91.342712 | 407.3 KB／0.986507／90.679899 | 485.0 KB／0.987955／92.140460 | +77.7 KB；SSIM +0.001448；VMAF +1.460561 |
| nature_detail_waterfall_2213 | 514.4 KB／0.974627／91.378271 | 389.9 KB／0.966657／88.592482 | 609.0 KB／0.978581／92.584456 | +219.0 KB；SSIM +0.011924；VMAF +3.991974 |
| nature_detail_flowers_1186 | 137.4 KB／0.996997／93.929235 | 420.2 KB／0.999360／96.998864 | 155.8 KB／0.997411／94.304866 | -264.4 KB；SSIM -0.001949；VMAF -2.693998 |
| nature_detail_coffee_beans_4982 | 264.8 KB／0.988818／96.075233 | 370.1 KB／0.990987／97.668262 | 305.0 KB／0.989837／96.465266 | -65.1 KB；SSIM -0.001150；VMAF -1.202996 |
| city_traffic_las_vegas_4251 | 855.0 KB／0.980571／98.739812 | 426.6 KB／0.957872／90.765659 | 1.32 MB／0.991637／99.805908 | +920.9 KB；SSIM +0.033765；VMAF +9.040249 |
| city_traffic_sunset_cars_1599 | 86.6 KB／0.994343／94.748612 | 404.1 KB／0.999101／97.624214 | 99.5 KB／0.995161／95.326423 | -304.5 KB；SSIM -0.003940；VMAF -2.297791 |
| city_traffic_times_square_day_4442 | 685.6 KB／0.981786／93.995545 | 432.3 KB／0.968767／90.548962 | 1.06 MB／0.990866／95.765794 | +654.7 KB；SSIM +0.022099；VMAF +5.216832 |
| people_podcast_listener_52195 | 166.9 KB／0.987958／93.790738 | 391.2 KB／0.994683／96.547810 | 191.8 KB／0.989345／94.407925 | -199.4 KB；SSIM -0.005338；VMAF -2.139885 |
| people_podcast_woman_52184 | 161.9 KB／0.989741／93.993344 | 377.4 KB／0.995073／96.701366 | 185.4 KB／0.990793／94.525996 | -191.9 KB；SSIM -0.004280；VMAF -2.175370 |
| people_interviewer_listening_52190 | 171.0 KB／0.988265／95.209773 | 377.2 KB／0.993479／97.864052 | 193.3 KB／0.989356／95.886001 | -183.9 KB；SSIM -0.004123；VMAF -1.978051 |
| sports_soccer_one_on_one_43483 | 599.9 KB／0.981038／99.118606 | 408.0 KB／0.970924／94.878483 | 698.6 KB／0.984098／99.500988 | +290.7 KB；SSIM +0.013174；VMAF +4.622505 |
| sports_basketball_training_44448 | 387.3 KB／0.981552／96.559528 | 385.1 KB／0.980648／96.131906 | 438.8 KB／0.984010／97.350522 | +53.7 KB；SSIM +0.003362；VMAF +1.218616 |
| sports_runner_track_609 | 830.4 KB／0.960667／93.852437 | 426.5 KB／0.924203／88.661205 | 1.31 MB／0.977054／96.325923 | +910.9 KB；SSIM +0.052851；VMAF +7.664718 |
| night_full_moon_haze_4433 | 92.0 KB／0.994285／91.312103 | 386.1 KB／0.996269／95.267671 | 109.9 KB／0.994473／92.165184 | -276.2 KB；SSIM -0.001796；VMAF -3.102487 |
| night_tokyo_street_4451 | 490.2 KB／0.982758／96.990670 | 420.5 KB／0.978310／96.156192 | 785.5 KB／0.991418／98.457149 | +365.1 KB；SSIM +0.013108；VMAF +2.300957 |
| night_times_square_rain_4332 | 651.3 KB／0.979951／96.905998 | 431.0 KB／0.968210／93.431768 | 1.00 MB／0.990084／99.001861 | +595.0 KB；SSIM +0.021874；VMAF +5.570093 |
| water_crowds_rocky_coast_51502 | 216.4 KB／0.993125／93.428536 | 425.0 KB／0.997406／95.986898 | 250.3 KB／0.994176／93.971685 | -174.7 KB；SSIM -0.003230；VMAF -2.015213 |
| water_crowds_street_junction_4401 | 1.51 MB／0.973899／98.884826 | 452.4 KB／0.908789／80.004577 | 2.26 MB／0.987205／99.641800 | +1.82 MB；SSIM +0.078416；VMAF +19.637223 |
| water_crowds_concert_4185 | 1.45 MB／0.975115／99.910893 | 491.1 KB／0.904307／79.931497 | 1.83 MB／0.981587／99.934078 | +1.35 MB；SSIM +0.077280；VMAF +20.002581 |
| text_screens_signing_contract_241 | 182.4 KB／0.988095／95.277394 | 356.5 KB／0.993542／97.828630 | 208.7 KB／0.989413／95.983747 | -147.8 KB；SSIM -0.004129；VMAF -1.844883 |
| text_screens_laptop_spreadsheet_308 | 164.7 KB／0.988117／95.142001 | 384.3 KB／0.993997／97.154249 | 187.8 KB／0.989322／95.658092 | -196.5 KB；SSIM -0.004675；VMAF -1.496157 |
| text_screens_smartphone_4915 | 180.2 KB／0.988506／92.989745 | 393.7 KB／0.993979／96.716227 | 204.2 KB／0.989623／93.836134 | -189.5 KB；SSIM -0.004356；VMAF -2.880093 |

| 素材 | 預設編碼 ms | 固定碼率編碼 ms | AI 編碼 ms | AI 分析＋編碼 ms |
|---|---:|---:|---:|---:|
| 人物訪談／課程 | 294.3 | 281.2 | 282.1 | 379.3 |
| 文字／銳利邊緣投影片 | 105.3 | 103.8 | 106.3 | 184.9 |
| 高動態運動／預告 | 257.0 | 307.3 | 253.1 | 321.4 |
| 暗光夜景顆粒 | 1457.8 | 759.0 | 3191.3 | 3430.2 |
| 高細節自然風景 | 764.8 | 768.3 | 743.1 | 876.3 |
| nature_detail_waterfall_2213 | 380.0 | 369.9 | 421.2 | 537.7 |
| nature_detail_flowers_1186 | 152.5 | 165.5 | 146.3 | 227.8 |
| nature_detail_coffee_beans_4982 | 341.9 | 384.8 | 282.2 | 376.8 |
| city_traffic_las_vegas_4251 | 394.1 | 337.8 | 417.5 | 544.2 |
| city_traffic_sunset_cars_1599 | 145.5 | 193.8 | 146.0 | 224.6 |
| city_traffic_times_square_day_4442 | 338.3 | 310.4 | 335.6 | 466.4 |
| people_podcast_listener_52195 | 238.0 | 309.0 | 325.0 | 411.2 |
| people_podcast_woman_52184 | 246.5 | 314.8 | 255.0 | 342.5 |
| people_interviewer_listening_52190 | 264.5 | 350.8 | 284.0 | 371.4 |
| sports_soccer_one_on_one_43483 | 500.8 | 455.6 | 401.8 | 506.0 |
| sports_basketball_training_44448 | 446.2 | 390.2 | 370.9 | 473.6 |
| sports_runner_track_609 | 445.6 | 402.5 | 1041.7 | 1172.8 |
| night_full_moon_haze_4433 | 250.0 | 402.4 | 247.1 | 324.7 |
| night_tokyo_street_4451 | 289.4 | 288.6 | 382.5 | 503.5 |
| night_times_square_rain_4332 | 335.2 | 321.1 | 374.1 | 489.2 |
| water_crowds_rocky_coast_51502 | 157.1 | 181.1 | 168.8 | 248.7 |
| water_crowds_street_junction_4401 | 488.3 | 406.7 | 444.2 | 585.6 |
| water_crowds_concert_4185 | 813.3 | 505.3 | 546.9 | 671.2 |
| text_screens_signing_contract_241 | 278.7 | 344.2 | 302.8 | 392.3 |
| text_screens_laptop_spreadsheet_308 | 370.3 | 378.8 | 367.1 | 458.1 |
| text_screens_smartphone_4915 | 267.1 | 450.5 | 304.1 | 387.6 |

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
| 人物訪談／課程 | text_screen | 39.7% | 67% | conflict | 97.3 | 593.7 | 496.5 | 282.1 | 288.5 | 277.1 |
| 文字／銳利邊緣投影片 | city_motion | 23.9% | 100% | low_confidence | 78.6 | 438.9 | 360.3 | 106.3 | 109.5 | 131.9 |
| 高動態運動／預告 | portrait | 19.4% | 100% | low_confidence | 68.3 | 421.3 | 353.0 | 253.1 | 249.2 | 263.0 |
| 暗光夜景顆粒 | high_motion | 35.4% | 100% | conflict | 239.0 | 1039.8 | 800.8 | 3191.3 | 3337.9 | 2890.7 |
| 高細節自然風景 | nature_detail | 40.4% | 100% | conflict | 133.2 | 709.8 | 576.6 | 743.1 | 726.3 | 803.0 |
| nature_detail_waterfall_2213 | nature_detail | 77.2% | 100% | aligned | 116.5 | 633.4 | 516.9 | 421.2 | 387.4 | 435.6 |
| nature_detail_flowers_1186 | nature_detail | 87.2% | 100% | conflict | 81.5 | 428.7 | 347.2 | 146.3 | 136.3 | 207.3 |
| nature_detail_coffee_beans_4982 | nature_detail | 89.4% | 100% | conflict | 94.6 | 490.1 | 395.5 | 282.2 | 272.1 | 381.3 |
| city_traffic_las_vegas_4251 | city_motion | 96.6% | 100% | conflict | 126.8 | 734.9 | 608.1 | 417.5 | 416.3 | 344.3 |
| city_traffic_sunset_cars_1599 | city_motion | 84.3% | 100% | conflict | 78.5 | 433.5 | 354.9 | 146.0 | 144.4 | 164.3 |
| city_traffic_times_square_day_4442 | city_motion | 75.1% | 100% | aligned | 130.9 | 736.7 | 605.9 | 335.6 | 330.8 | 327.1 |
| people_podcast_listener_52195 | portrait | 85.5% | 100% | aligned | 86.2 | 580.8 | 494.6 | 325.0 | 257.3 | 274.2 |
| people_podcast_woman_52184 | portrait | 85.6% | 100% | aligned | 87.5 | 586.2 | 498.6 | 255.0 | 233.5 | 276.0 |
| people_interviewer_listening_52190 | portrait | 79.0% | 100% | aligned | 87.4 | 620.6 | 533.2 | 284.0 | 265.1 | 292.4 |
| sports_soccer_one_on_one_43483 | high_motion | 76.6% | 100% | aligned | 104.2 | 611.9 | 507.7 | 401.8 | 424.6 | 434.7 |
| sports_basketball_training_44448 | high_motion | 93.7% | 100% | aligned | 102.7 | 674.2 | 571.5 | 370.9 | 356.7 | 332.5 |
| sports_runner_track_609 | high_motion | 89.1% | 100% | aligned | 131.1 | 697.2 | 566.1 | 1041.7 | 548.9 | 421.2 |
| night_full_moon_haze_4433 | low_light | 90.7% | 100% | aligned | 77.6 | 508.2 | 430.6 | 247.1 | 245.3 | 276.4 |
| night_tokyo_street_4451 | crowd_motion | 37.9% | 67% | conflict | 121.0 | 688.0 | 567.1 | 382.5 | 322.5 | 285.4 |
| night_times_square_rain_4332 | low_light | 84.5% | 100% | conflict | 115.1 | 613.4 | 498.3 | 374.1 | 365.1 | 441.6 |
| water_crowds_rocky_coast_51502 | nature_detail | 50.2% | 100% | conflict | 79.9 | 550.1 | 470.2 | 168.8 | 172.5 | 205.1 |
| water_crowds_street_junction_4401 | city_motion | 43.8% | 67% | aligned | 141.4 | 760.5 | 619.1 | 444.2 | 414.7 | 429.1 |
| water_crowds_concert_4185 | crowd_motion | 92.2% | 100% | aligned | 124.3 | 644.4 | 520.0 | 546.9 | 550.8 | 551.5 |
| text_screens_signing_contract_241 | text_screen | 86.2% | 100% | conflict | 89.5 | 586.7 | 497.2 | 302.8 | 363.4 | 344.5 |
| text_screens_laptop_spreadsheet_308 | text_screen | 94.8% | 100% | conflict | 91.0 | 592.9 | 501.9 | 367.1 | 298.3 | 315.4 |
| text_screens_smartphone_4915 | text_screen | 30.4% | 67% | low_confidence | 83.6 | 529.7 | 446.1 | 304.1 | 274.7 | 307.2 |

推論來源：Huawei ModelArts real-time inference

| 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |
|---|---:|---:|---:|---:|---:|---:|
| v4 | 26 | 371.9 KB | 100.0% | 7.7% | 95.9 | 330.3 |
| v4＋ModelArts | 26 | 395.0 KB | 100.0% | 3.8% | 602.8 | 310.4 |
| ModelArts-only | 26 | 442.3 KB | 100.0% | 3.8% | 500.3 | 321.3 |

| 配對比較 | 中位體積差 | 中位 SSIM 差 | 中位 VMAF 差 | 較細／較大／相同 | SSIM 較高／較低／相同 |
|---|---:|---:|---:|---|---:|---:|
| Hybrid vs v4 | 0 B | +0.000000 | +0.000000 | 4／8／14 | 8／4／14 |
| ModelArts-only vs v4 | +10.0 KB | +0.000218 | +0.099809 | 10／15／1 | 13／12／1 |
| Hybrid vs ModelArts-only | -2.4 KB | +0.000000 | +0.000000 | 14／8／4 | 11／11／4 |

Exploratory two-sided exact sign tests on output size (ties excluded): Hybrid vs v4 p=0.3877; ModelArts-only vs v4 p=0.4244; Hybrid vs ModelArts-only p=0.2863. Not adjusted for multiple comparisons.
