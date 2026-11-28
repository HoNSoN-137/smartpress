# SmartPress benchmark summary

- Generated: 2026-11-27T16:03:45.501Z
- Corpus: development (development)
- Manifest: data/benchmark/real-manifest.json
- Unseen relative to development: no
- Environment: local-unverified; darwin arm64; 8 logical cores; ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
- Repetitions: 1; timing statistic: median

| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 26 | 326.1 KB | 50.85% | 0.988026 | 95.175887 | 92.3% | 0.0% |
| Fixed 700 kbps ABR | 26 | 406.7 KB | 23.49% | 0.992260 | 96.095875 | 69.2% | 0.0% |
| SmartPress v4 | 26 | 371.9 KB | 41.31% | 0.989961 | 95.934874 | 100.0% | 7.7% |

| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |
|---|---:|---:|---:|---:|
| SmartPress vs preset | +43.9 KB | +0.001262 | +0.691291 | 1/25/0 |
| SmartPress vs fixed ABR | -3.5 KB | -0.000082 | -0.038955 | 14/12/0 |

Exploratory two-sided exact sign tests on output size (ties excluded): SmartPress vs preset p=0.0000; SmartPress vs fixed ABR p=0.8450. Not adjusted for multiple comparisons; assumes source-clip independence.

> Development corpus; includes synthetic stress tests and user-provided media. Not unseen-test evidence.

> ModelArts execution: Huawei ModelArts real-time inference. The same corpus informed v4 development. ModelArts training and evaluation must also respect source-clip-level splits; do not present these numbers as final generalization.

| 素材 | 內容畫像 | 預設 CRF 23 | 固定 700 kbps | v4 AI 推薦 | v4＋ModelArts | ModelArts-only | AI 分析 ms |
|---|---|---|---|---|---|---|---|
| 人物訪談／課程 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 100.7／615.4／514.7 |
| 文字／銳利邊緣投影片（合成） | 暗部＋高細節 | CRF 23/medium | 700 kbps/medium | CRF 18/medium | CRF 18/medium | CRF 22/fast | 84.0／520.8／436.8 |
| 高動態運動／預告（合成） | 頻繁切換／高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 20/fast | CRF 22/medium | 71.3／492.4／421.1 |
| 暗光夜景顆粒（合成） | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 22→20/medium | CRF 22→20/fast | 244.8／1095.4／850.6 |
| 高細節自然風景 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 141.3／671.1／529.8 |
| nature_detail_waterfall_2213 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 115.8／650.4／534.6 |
| nature_detail_flowers_1186 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 20/medium | 79.3／534.1／454.8 |
| nature_detail_coffee_beans_4982 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 22/fast | CRF 20/medium | 94.9／547.8／452.9 |
| city_traffic_las_vegas_4251 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 21/fast | 126.4／735.5／609.1 |
| city_traffic_sunset_cars_1599 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/fast | 73.6／529.6／456.0 |
| city_traffic_times_square_day_4442 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 18/fast | CRF 21/fast | 135.4／805.6／670.1 |
| people_podcast_listener_52195 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 91.4／587.7／496.3 |
| people_podcast_woman_52184 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 89.9／594.7／504.8 |
| people_interviewer_listening_52190 | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 23/medium | CRF 23/medium | 88.4／631.7／543.3 |
| sports_soccer_one_on_one_43483 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 21/fast | CRF 21/fast | 105.5／546.7／441.3 |
| sports_basketball_training_44448 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 21/fast | 102.6／637.4／534.8 |
| sports_runner_track_609 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22→20/medium | CRF 21/medium | CRF 21/fast | 138.6／714.8／576.1 |
| night_full_moon_haze_4433 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 20/medium | 79.7／519.6／440.0 |
| night_tokyo_street_4451 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 22/fast | 123.6／680.0／556.4 |
| night_times_square_rain_4332 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 20/medium | 119.5／666.9／547.4 |
| water_crowds_rocky_coast_51502 | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 82.8／620.6／537.8 |
| water_crowds_street_junction_4401 | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 19/fast | CRF 22/fast | 142.9／801.5／658.7 |
| water_crowds_concert_4185 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 21/fast | CRF 20/fast | CRF 21/fast | 124.8／595.7／470.9 |
| text_screens_signing_contract_241 | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 92.1／626.8／534.7 |
| text_screens_laptop_spreadsheet_308 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 90.8／684.9／594.0 |
| text_screens_smartphone_4915 | 低動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 84.5／551.7／467.2 |

| 素材 | 預設：大小／SSIM／VMAF | 固定碼率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定碼率 |
|---|---|---|---|---|
| 人物訪談／課程 | 566.2 KB／0.995391／98.512403 | 627.5 KB／0.996327／98.875664 | 613.9 KB／0.996208／98.800661 | -13.6 KB；SSIM -0.000119；VMAF -0.075003 |
| 文字／銳利邊緣投影片 | 104.3 KB／0.999797／96.653045 | 108.4 KB／1.000000／97.414599 | 105.5 KB／0.999865／96.888565 | -2.9 KB；SSIM -0.000135；VMAF -0.526034 |
| 高動態運動／預告 | 107.2 KB／0.999905／99.982114 | 111.1 KB／0.999999／99.982248 | 107.0 KB／0.999955／99.979342 | -4.1 KB；SSIM -0.000044；VMAF -0.002906 |
| 暗光夜景顆粒 | 6.47 MB／0.882391／75.816132 | 634.8 KB／0.628939／48.664018 | 9.44 MB／0.990227／94.847126 | +8.82 MB；SSIM +0.361288；VMAF +46.183108 |
| 高細節自然風景 | 424.3 KB／0.987038／91.342712 | 408.5 KB／0.986493／90.721865 | 485.0 KB／0.987955／92.140460 | +76.5 KB；SSIM +0.001462；VMAF +1.418595 |
| nature_detail_waterfall_2213 | 514.4 KB／0.974627／91.378271 | 390.5 KB／0.966677／88.585469 | 609.0 KB／0.978581／92.584456 | +218.5 KB；SSIM +0.011904；VMAF +3.998987 |
| nature_detail_flowers_1186 | 137.4 KB／0.996997／93.929235 | 418.8 KB／0.999357／97.003717 | 155.8 KB／0.997411／94.304866 | -263.0 KB；SSIM -0.001946；VMAF -2.698851 |
| nature_detail_coffee_beans_4982 | 264.8 KB／0.988818／96.075233 | 374.3 KB／0.991046／97.658795 | 305.0 KB／0.989837／96.465266 | -69.3 KB；SSIM -0.001209；VMAF -1.193529 |
| city_traffic_las_vegas_4251 | 855.0 KB／0.980571／98.739812 | 425.8 KB／0.957741／90.671759 | 1.32 MB／0.991637／99.805908 | +921.7 KB；SSIM +0.033896；VMAF +9.134149 |
| city_traffic_sunset_cars_1599 | 86.6 KB／0.994343／94.748612 | 405.0 KB／0.999104／97.618936 | 99.5 KB／0.995161／95.326423 | -305.5 KB；SSIM -0.003943；VMAF -2.292513 |
| city_traffic_times_square_day_4442 | 685.6 KB／0.981786／93.995545 | 431.3 KB／0.968610／90.513886 | 1.06 MB／0.990866／95.765794 | +655.7 KB；SSIM +0.022256；VMAF +5.251908 |
| people_podcast_listener_52195 | 166.9 KB／0.987958／93.790738 | 389.1 KB／0.994659／96.570812 | 191.8 KB／0.989345／94.407925 | -197.3 KB；SSIM -0.005314；VMAF -2.162887 |
| people_podcast_woman_52184 | 161.9 KB／0.989741／93.993344 | 376.3 KB／0.995072／96.727314 | 185.4 KB／0.990793／94.525996 | -190.9 KB；SSIM -0.004279；VMAF -2.201318 |
| people_interviewer_listening_52190 | 171.0 KB／0.988265／95.209773 | 377.1 KB／0.993474／97.853218 | 193.3 KB／0.989356／95.886001 | -183.8 KB；SSIM -0.004118；VMAF -1.967217 |
| sports_soccer_one_on_one_43483 | 599.9 KB／0.981038／99.118606 | 410.4 KB／0.970984／94.976697 | 698.6 KB／0.984098／99.500988 | +288.2 KB；SSIM +0.013114；VMAF +4.524291 |
| sports_basketball_training_44448 | 387.3 KB／0.981552／96.559528 | 387.1 KB／0.980712／96.103251 | 438.8 KB／0.984010／97.350522 | +51.7 KB；SSIM +0.003298；VMAF +1.247271 |
| sports_runner_track_609 | 830.4 KB／0.960667／93.852437 | 425.6 KB／0.924292／88.709729 | 1.31 MB／0.977054／96.325923 | +911.7 KB；SSIM +0.052762；VMAF +7.616194 |
| night_full_moon_haze_4433 | 92.0 KB／0.994285／91.312103 | 387.3 KB／0.996280／95.217231 | 109.9 KB／0.994473／92.165184 | -277.4 KB；SSIM -0.001807；VMAF -3.052047 |
| night_tokyo_street_4451 | 490.2 KB／0.982758／96.990670 | 420.9 KB／0.978296／96.088499 | 785.5 KB／0.991418／98.457149 | +364.6 KB；SSIM +0.013122；VMAF +2.368650 |
| night_times_square_rain_4332 | 651.3 KB／0.979951／96.905998 | 431.0 KB／0.968203／93.363527 | 1.00 MB／0.990084／99.001861 | +595.0 KB；SSIM +0.021881；VMAF +5.638334 |
| water_crowds_rocky_coast_51502 | 216.4 KB／0.993125／93.428536 | 423.9 KB／0.997396／95.922531 | 250.3 KB／0.994176／93.971685 | -173.6 KB；SSIM -0.003220；VMAF -1.950846 |
| water_crowds_street_junction_4401 | 1.51 MB／0.973899／98.884826 | 457.4 KB／0.909595／80.409318 | 2.26 MB／0.987205／99.641800 | +1.82 MB；SSIM +0.077610；VMAF +19.232482 |
| water_crowds_concert_4185 | 1.45 MB／0.975115／99.910893 | 489.3 KB／0.903847／79.760047 | 1.83 MB／0.981587／99.934078 | +1.35 MB；SSIM +0.077740；VMAF +20.174031 |
| text_screens_signing_contract_241 | 182.4 KB／0.988095／95.277394 | 357.1 KB／0.993589／97.791105 | 208.7 KB／0.989413／95.983747 | -148.3 KB；SSIM -0.004176；VMAF -1.807358 |
| text_screens_laptop_spreadsheet_308 | 164.7 KB／0.988117／95.142001 | 384.2 KB／0.994017／97.166103 | 187.8 KB／0.989322／95.658092 | -196.4 KB；SSIM -0.004695；VMAF -1.508011 |
| text_screens_smartphone_4915 | 180.2 KB／0.988506／92.989745 | 394.1 KB／0.993960／96.681757 | 204.2 KB／0.989623／93.836134 | -189.9 KB；SSIM -0.004337；VMAF -2.845623 |

| 素材 | 預設編碼 ms | 固定碼率編碼 ms | AI 編碼 ms | AI 分析＋編碼 ms |
|---|---:|---:|---:|---:|
| 人物訪談／課程 | 335.3 | 334.8 | 302.9 | 403.6 |
| 文字／銳利邊緣投影片 | 134.6 | 116.9 | 114.5 | 198.5 |
| 高動態運動／預告 | 263.0 | 320.5 | 258.9 | 330.2 |
| 暗光夜景顆粒 | 1518.3 | 835.1 | 3373.9 | 3618.7 |
| 高細節自然風景 | 748.7 | 803.4 | 792.5 | 933.8 |
| nature_detail_waterfall_2213 | 381.8 | 398.1 | 429.1 | 544.9 |
| nature_detail_flowers_1186 | 138.0 | 170.0 | 146.5 | 225.8 |
| nature_detail_coffee_beans_4982 | 332.5 | 387.4 | 296.2 | 391.1 |
| city_traffic_las_vegas_4251 | 394.9 | 359.0 | 441.7 | 568.1 |
| city_traffic_sunset_cars_1599 | 141.9 | 206.8 | 155.9 | 229.5 |
| city_traffic_times_square_day_4442 | 359.9 | 322.8 | 344.1 | 479.5 |
| people_podcast_listener_52195 | 258.4 | 357.8 | 306.5 | 397.9 |
| people_podcast_woman_52184 | 259.0 | 336.5 | 270.5 | 360.4 |
| people_interviewer_listening_52190 | 283.0 | 368.5 | 301.5 | 389.9 |
| sports_soccer_one_on_one_43483 | 505.7 | 487.5 | 450.5 | 556.0 |
| sports_basketball_training_44448 | 373.0 | 376.2 | 404.9 | 507.5 |
| sports_runner_track_609 | 484.4 | 434.5 | 1076.1 | 1214.8 |
| night_full_moon_haze_4433 | 228.4 | 466.0 | 275.5 | 355.2 |
| night_tokyo_street_4451 | 324.8 | 316.7 | 346.1 | 469.7 |
| night_times_square_rain_4332 | 357.3 | 423.9 | 415.8 | 535.3 |
| water_crowds_rocky_coast_51502 | 162.2 | 192.9 | 171.8 | 254.5 |
| water_crowds_street_junction_4401 | 492.8 | 449.2 | 431.0 | 573.9 |
| water_crowds_concert_4185 | 812.0 | 530.7 | 547.0 | 671.8 |
| text_screens_signing_contract_241 | 301.5 | 359.9 | 321.2 | 413.3 |
| text_screens_laptop_spreadsheet_308 | 275.6 | 370.9 | 306.5 | 397.4 |
| text_screens_smartphone_4915 | 284.2 | 355.4 | 291.8 | 376.3 |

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
| 人物訪談／課程 | text_screen | 39.7% | 67% | conflict | 100.7 | 615.4 | 514.7 | 302.9 | 272.1 | 292.2 |
| 文字／銳利邊緣投影片 | city_motion | 23.9% | 100% | low_confidence | 84.0 | 520.8 | 436.8 | 114.5 | 116.7 | 119.3 |
| 高動態運動／預告 | portrait | 19.4% | 100% | low_confidence | 71.3 | 492.4 | 421.1 | 258.9 | 244.1 | 263.2 |
| 暗光夜景顆粒 | high_motion | 35.4% | 100% | conflict | 244.8 | 1095.4 | 850.6 | 3373.9 | 3328.3 | 2962.6 |
| 高細節自然風景 | nature_detail | 40.4% | 100% | conflict | 141.3 | 671.1 | 529.8 | 792.5 | 783.5 | 835.9 |
| nature_detail_waterfall_2213 | nature_detail | 77.2% | 100% | aligned | 115.8 | 650.4 | 534.6 | 429.1 | 401.9 | 445.2 |
| nature_detail_flowers_1186 | nature_detail | 87.2% | 100% | conflict | 79.3 | 534.1 | 454.8 | 146.5 | 139.7 | 174.8 |
| nature_detail_coffee_beans_4982 | nature_detail | 89.4% | 100% | conflict | 94.9 | 547.8 | 452.9 | 296.2 | 302.5 | 382.9 |
| city_traffic_las_vegas_4251 | city_motion | 96.6% | 100% | conflict | 126.4 | 735.5 | 609.1 | 441.7 | 429.1 | 351.2 |
| city_traffic_sunset_cars_1599 | city_motion | 84.3% | 100% | conflict | 73.6 | 529.6 | 456.0 | 155.9 | 146.1 | 163.9 |
| city_traffic_times_square_day_4442 | city_motion | 75.1% | 100% | aligned | 135.4 | 805.6 | 670.1 | 344.1 | 348.9 | 380.8 |
| people_podcast_listener_52195 | portrait | 85.5% | 100% | aligned | 91.4 | 587.7 | 496.3 | 306.5 | 245.1 | 275.8 |
| people_podcast_woman_52184 | portrait | 85.6% | 100% | aligned | 89.9 | 594.7 | 504.8 | 270.5 | 247.8 | 282.8 |
| people_interviewer_listening_52190 | portrait | 79.0% | 100% | aligned | 88.4 | 631.7 | 543.3 | 301.5 | 268.2 | 297.4 |
| sports_soccer_one_on_one_43483 | high_motion | 76.6% | 100% | aligned | 105.5 | 546.7 | 441.3 | 450.5 | 433.2 | 437.5 |
| sports_basketball_training_44448 | high_motion | 93.7% | 100% | aligned | 102.6 | 637.4 | 534.8 | 404.9 | 391.4 | 375.6 |
| sports_runner_track_609 | high_motion | 89.1% | 100% | aligned | 138.6 | 714.8 | 576.1 | 1076.1 | 499.1 | 435.6 |
| night_full_moon_haze_4433 | low_light | 90.7% | 100% | aligned | 79.7 | 519.6 | 440.0 | 275.5 | 257.5 | 299.0 |
| night_tokyo_street_4451 | crowd_motion | 37.9% | 67% | conflict | 123.6 | 680.0 | 556.4 | 346.1 | 347.4 | 278.2 |
| night_times_square_rain_4332 | low_light | 84.5% | 100% | conflict | 119.5 | 666.9 | 547.4 | 415.8 | 465.2 | 404.0 |
| water_crowds_rocky_coast_51502 | nature_detail | 50.2% | 100% | conflict | 82.8 | 620.6 | 537.8 | 171.8 | 172.9 | 208.9 |
| water_crowds_street_junction_4401 | city_motion | 43.8% | 67% | aligned | 142.9 | 801.5 | 658.7 | 431.0 | 423.9 | 426.3 |
| water_crowds_concert_4185 | crowd_motion | 92.2% | 100% | aligned | 124.8 | 595.7 | 470.9 | 547.0 | 585.6 | 594.9 |
| text_screens_signing_contract_241 | text_screen | 86.2% | 100% | conflict | 92.1 | 626.8 | 534.7 | 321.2 | 331.4 | 346.9 |
| text_screens_laptop_spreadsheet_308 | text_screen | 94.8% | 100% | conflict | 90.8 | 684.9 | 594.0 | 306.5 | 276.2 | 310.1 |
| text_screens_smartphone_4915 | text_screen | 30.4% | 67% | low_confidence | 84.5 | 551.7 | 467.2 | 291.8 | 277.9 | 306.4 |

推論來源：Huawei ModelArts real-time inference

| 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |
|---|---:|---:|---:|---:|---:|---:|
| v4 | 26 | 371.9 KB | 100.0% | 7.7% | 97.8 | 313.9 |
| v4＋ModelArts | 26 | 395.0 KB | 100.0% | 3.8% | 623.7 | 316.9 |
| ModelArts-only | 26 | 442.3 KB | 100.0% | 3.8% | 532.2 | 328.5 |

| 配對比較 | 中位體積差 | 中位 SSIM 差 | 中位 VMAF 差 | 較細／較大／相同 | SSIM 較高／較低／相同 |
|---|---:|---:|---:|---|---:|---:|
| Hybrid vs v4 | 0 B | +0.000000 | +0.000000 | 4／8／14 | 8／4／14 |
| ModelArts-only vs v4 | +10.0 KB | +0.000218 | +0.099809 | 10／15／1 | 13／12／1 |
| Hybrid vs ModelArts-only | -2.4 KB | +0.000000 | +0.000000 | 14／8／4 | 11／11／4 |

Exploratory two-sided exact sign tests on output size (ties excluded): Hybrid vs v4 p=0.3877; ModelArts-only vs v4 p=0.4244; Hybrid vs ModelArts-only p=0.2863. Not adjusted for multiple comparisons.
