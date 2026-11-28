# SmartPress benchmark summary

- Generated: 2026-11-27T06:21:55.296Z
- Corpus: holdout (holdout)
- Manifest: data/benchmark/holdout-manifest.json
- Unseen relative to development: yes
- Environment: local-unverified; darwin arm64; 8 logical cores; ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
- Repetitions: 1; timing statistic: median

| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 21 | 1.70 MB | 58.26% | 0.984127 | 94.695421 | 100.0% | 0.0% |
| Fixed 700 kbps ABR | 21 | 787.7 KB | 82.92% | 0.962218 | 83.720676 | 23.8% | 0.0% |
| SmartPress v4 | 21 | 2.29 MB | 44.40% | 0.990587 | 96.288942 | 100.0% | 0.0% |

| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |
|---|---:|---:|---:|---:|
| SmartPress vs preset | +615.2 KB | +0.003754 | +1.300527 | 0/21/0 |
| SmartPress vs fixed ABR | +1.63 MB | +0.028678 | +12.098147 | 2/19/0 |

Exploratory two-sided exact sign tests on output size (ties excluded): SmartPress vs preset p=0.0000; SmartPress vs fixed ABR p=0.0002. Not adjusted for multiple comparisons; assumes source-clip independence.

> Dedicated holdout corpus only. No development, synthetic, or mock clips are mixed into these results. Media transformations and source licences are recorded per clip.

> ModelArts execution: Huawei ModelArts real-time inference. Real ModelArts inference on the dedicated holdout corpus. Verify that no source clip was used for v4 or ModelArts development before presenting this as unseen generalization evidence.

## Sources and licences

- [Cascade de Syratu](https://commons.wikimedia.org/wiki/File:Cascade_de_Syratu.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Cascade de Syratu" by Arie m den toom, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [Waterfall in Huascaran National Park - Peru](https://commons.wikimedia.org/wiki/File:Waterfall_in_Huascar%C3%A1n_National_Park_-_Peru.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Waterfall in Huascarán National Park - Peru" by CorraleH, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Front view video of Kawaida Waterfall](https://commons.wikimedia.org/wiki/File:Front_view_video_of_Kawaida_Waterfall,_Cianda,_Kiambu_County.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Front view video of Kawaida Waterfall, Cianda, Kiambu County" by Lebu Ayiga, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [Erawan National Park Waterfall Video by Don Ramey Logan](https://commons.wikimedia.org/wiki/File:Erawan_National_Park_Waterfall_Video_by_Don_Ramey_Logan.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Erawan National Park Waterfall Video by Don Ramey Logan"; video by Don Ramey Logan, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [Fast-flowing Grande Ronde rapids in Washington](https://commons.wikimedia.org/wiki/File:Fast-flowing_Grande_Ronde_rapids_in_Washington_(43046222442).webm) — CC BY 2.0 ([license](https://creativecommons.org/licenses/by/2.0/)); attribution: "Fast-flowing Grande Ronde rapids in Washington (43046222442)" by Bureau of Land Management Oregon and Washington; video Kevin Hoskins, via Wikimedia Commons, licensed under CC BY 2.0; cropped, resized and transcoded for the benchmark.
- [Jijiga traffic](https://commons.wikimedia.org/wiki/File:Jijiga.ogv) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Jijiga" by Brian Dell, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Roundabout 14 61](https://commons.wikimedia.org/wiki/File:Roundabout_14_61.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Roundabout 14 61" by Wikideas1, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Traffic chaos](https://commons.wikimedia.org/wiki/File:Traffic_chaos.webm) — CC BY 2.0 ([license](https://creativecommons.org/licenses/by/2.0/)); attribution: "Traffic chaos" by gails_pictures (https://www.flickr.com/photos/gails_pictures/), via Wikimedia Commons, licensed under CC BY 2.0; cropped, resized and transcoded for the benchmark.
- [Miami International Airport June 2024 VID (0)](https://commons.wikimedia.org/wiki/File:Miami_International_Airport_(MIA)_June_2024_VID_(0).webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Miami International Airport (MIA) June 2024 VID (0)" by FunctioningMemberOfSociety, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [Jogging near Arakawa river, Tokyo](https://commons.wikimedia.org/wiki/File:Jogging_-_near_arakawa_river_-_tokyo_japan_-_2022_may_3.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Jogging - near arakawa river - tokyo japan - 2022 may 3" by Nesnad, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [SPAR Budapest Marathon Festival 2026 (2)](https://commons.wikimedia.org/wiki/File:SPAR_Budapest_Marathon_Festival_2026_(2).ogg) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "SPAR Budapest Marathon Festival 2026 (2)" by Elekes Andor, via Wikimedia Commons, licensed under CC BY 4.0; excerpted, resized and transcoded for the benchmark.
- [Spectators during a football match](https://commons.wikimedia.org/wiki/File:Spectators_during_a_football_match.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Spectators during a football match" by Samson Ssemakadde, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Wikimania 2026 Volunteer Union Solidarity - No Captions](https://commons.wikimedia.org/wiki/File:Wikimania_2026_Volunteer_Union_Solidarity_No_Captions.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Wikimania 2026 Volunteer Union Solidarity — No Captions" by Katkatd, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Plac Kosciuszki, Tomaszow Mazowiecki, Poland](https://commons.wikimedia.org/wiki/File:20260718_192952_Plac_Ko%C5%9Bciuszki,_main_square_of_Tomasz%C3%B3w_Mazowiecki,_Poland.ogg) — Worldwide author public-domain release (PD-self) ([license](https://commons.wikimedia.org/wiki/Template:PD-self)); attribution: "Plac Kościuszki, Tomaszów Mazowiecki, Poland" by WrS.tm.pl, via Wikimedia Commons; worldwide public-domain release; cropped, resized and transcoded for the benchmark.
- [New Yam Festival in Ntezi, Ebonyi state, Nigeria](https://commons.wikimedia.org/wiki/File:New_Yam_Festival_in_Ntezi,_Ebonyi_state,_Nigeria.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "New Yam Festival in Ntezi, Ebonyi state, Nigeria" by Nnamdi93, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Hunt and peck typing - Monkeytype benchmark](https://commons.wikimedia.org/wiki/File:Hunt_and_peck_typing_%E2%80%94_Monkeytype_benchmark.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Hunt and peck typing — Monkeytype benchmark" by C40115, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.
- [Speed typing with dvorak](https://commons.wikimedia.org/wiki/File:Speed_typing_with_dvorak.webm) — CC0 1.0 ([license](https://creativecommons.org/publicdomain/zero/1.0/)); attribution: "Speed typing with dvorak" by Enteryourname0000, via Wikimedia Commons; CC0 1.0; cropped, resized and transcoded for the benchmark.
- [Home studio](https://commons.wikimedia.org/wiki/File:Home_studio.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "Home studio" by Ieruca, via Wikimedia Commons, licensed under CC BY 4.0; excerpted, resized and transcoded for the benchmark.
- [Traffic on bridge at night](https://commons.wikimedia.org/wiki/File:Traffic_on_bridge_at_night.webm) — CC BY 3.0 ([license](https://creativecommons.org/licenses/by/3.0/)); attribution: "Traffic on bridge at night" by YouTube user Editor (https://www.youtube.com/user/Editor), via Wikimedia Commons, licensed under CC BY 3.0; cropped, resized and transcoded for the benchmark.
- [Beachfront B-Roll - Night Traffic Time Lapse](https://commons.wikimedia.org/wiki/File:Beachfront_B-Roll-_Night_Traffic_Time_Lapse_(Free_to_Use_HD_Stock_Video_Footage).webm) — CC BY 3.0 ([license](https://creativecommons.org/licenses/by/3.0/)); attribution: "Beachfront B-Roll: Night Traffic Time Lapse (Free to Use HD Stock Video Footage)" by Beachfront B-Roll: Free Stock Footage, via Wikimedia Commons, licensed under CC BY 3.0; cropped, resized and transcoded for the benchmark.
- [View of Jinan at night from outside the high-speed railway](https://commons.wikimedia.org/wiki/File:View_of_Jinan_at_night_from_outside_the_high-speed_railway.webm) — CC BY 4.0 ([license](https://creativecommons.org/licenses/by/4.0/)); attribution: "View of Jinan at night from outside the high-speed railway" by Fumikas Sagisavas, via Wikimedia Commons, licensed under CC BY 4.0; cropped, resized and transcoded for the benchmark.

| 素材 | 內容畫像 | 預設 CRF 23 | 固定 700 kbps | v4 AI 推薦 | v4＋ModelArts | ModelArts-only | AI 分析 ms |
|---|---|---|---|---|---|---|---|
| Cascade de Syratu | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | CRF 21/medium | CRF 21/fast | 221.2／1279.2／1058.0 |
| Waterfall in Huascaran National Park - Peru | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | CRF 21/medium | CRF 21/fast | 180.3／966.3／786.1 |
| Front view video of Kawaida Waterfall | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | CRF 21/medium | CRF 21/fast | 152.5／946.0／793.5 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 21/fast | 403.3／1603.9／1200.5 |
| Fast-flowing Grande Ronde rapids in Washington | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 19/fast | CRF 21/fast | 368.6／1650.7／1282.2 |
| Jijiga traffic | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 21/fast | CRF 21/fast | CRF 22/fast | 237.2／1103.1／865.9 |
| Roundabout 14 61 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 20/medium | CRF 20/medium | CRF 21/fast | 241.8／1313.6／1071.8 |
| Traffic chaos | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 19/fast | CRF 21/fast | 276.7／1287.9／1011.2 |
| Miami International Airport June 2024 VID (0) | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 18/fast | CRF 21/fast | 225.2／1129.7／904.5 |
| Jogging near Arakawa river, Tokyo | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/fast | 225.1／1129.4／904.3 |
| SPAR Budapest Marathon Festival 2026 (2) | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | CRF 19/medium | CRF 22/fast | 268.4／1299.7／1031.3 |
| Spectators during a football match | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 20/fast | CRF 21/fast | 198.7／1646.0／1447.3 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | CRF 18/fast | CRF 21/fast | 253.3／1221.4／968.1 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | CRF 21/medium | CRF 21/fast | 249.4／1172.4／923.0 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | CRF 20/fast | CRF 22/medium | 248.6／1244.8／996.2 |
| Hunt and peck typing - Monkeytype benchmark | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 190.3／1033.7／843.4 |
| Speed typing with dvorak | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 21/medium | CRF 19/medium | 177.1／964.1／786.9 |
| Home studio | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/medium | 121.0／797.5／676.5 |
| Traffic on bridge at night | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 21/fast | 128.7／1000.2／871.5 |
| Beachfront B-Roll - Night Traffic Time Lapse | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | CRF 22/medium | CRF 20/medium | 349.8／1000.2／650.4 |
| View of Jinan at night from outside the high-speed railway | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | CRF 22/fast | CRF 20/medium | 163.4／729.8／566.4 |

| 素材 | 預設：大小／SSIM／VMAF | 固定碼率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定碼率 |
|---|---|---|---|---|
| Cascade de Syratu | 856.2 KB／0.991147／91.403265 | 765.8 KB／0.989842／90.256169 | 1.11 MB／0.993558／93.193348 | +368.7 KB；SSIM +0.003716；VMAF +2.937179 |
| Waterfall in Huascaran National Park - Peru | 1.75 MB／0.987344／91.280291 | 771.2 KB／0.970436／79.704281 | 2.28 MB／0.990817／93.586146 | +1.53 MB；SSIM +0.020381；VMAF +13.881865 |
| Front view video of Kawaida Waterfall | 1.29 MB／0.990238／91.409063 | 788.0 KB／0.982158／84.797720 | 1.67 MB／0.992823／93.378049 | +919.1 KB；SSIM +0.010665；VMAF +8.580329 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 6.96 MB／0.979680／93.561447 | 813.5 KB／0.903573／72.272394 | 12.51 MB／0.989352／96.341762 | +11.71 MB；SSIM +0.085779；VMAF +24.069368 |
| Fast-flowing Grande Ronde rapids in Washington | 4.35 MB／0.976826／99.954984 | 817.0 KB／0.885575／74.136119 | 7.08 MB／0.988628／99.980306 | +6.29 MB；SSIM +0.103053；VMAF +25.844187 |
| Jijiga traffic | 2.15 MB／0.981004／98.726674 | 794.1 KB／0.948301／83.371653 | 2.86 MB／0.984758／99.192653 | +2.08 MB；SSIM +0.036457；VMAF +15.821000 |
| Roundabout 14 61 | 1.33 MB／0.978628／94.415053 | 674.8 KB／0.958955／91.411450 | 2.29 MB／0.987764／95.724429 | +1.63 MB；SSIM +0.028809；VMAF +4.312979 |
| Traffic chaos | 2.77 MB／0.975093／93.075509 | 790.9 KB／0.903722／70.818608 | 4.03 MB／0.984475／95.911032 | +3.26 MB；SSIM +0.080753；VMAF +25.092424 |
| Miami International Airport June 2024 VID (0) | 1.41 MB／0.989770／97.779268 | 757.3 KB／0.980007／92.363589 | 2.49 MB／0.993631／99.079795 | +1.75 MB；SSIM +0.013624；VMAF +6.716206 |
| Jogging near Arakawa river, Tokyo | 1.59 MB／0.977447／93.731999 | 669.0 KB／0.950391／82.803086 | 1.84 MB／0.980317／94.901233 | +1.19 MB；SSIM +0.029926；VMAF +12.098147 |
| SPAR Budapest Marathon Festival 2026 (2) | 2.58 MB／0.984127／92.838727 | 814.4 KB／0.951958／81.579263 | 3.85 MB／0.991972／95.577541 | +3.05 MB；SSIM +0.040014；VMAF +13.998278 |
| Spectators during a football match | 1.92 MB／0.986329／96.147650 | 814.2 KB／0.962218／83.720676 | 2.78 MB／0.990896／97.511543 | +1.98 MB；SSIM +0.028678；VMAF +13.790867 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 1.78 MB／0.983869／98.949651 | 738.2 KB／0.955747／90.771144 | 2.98 MB／0.990587／99.519833 | +2.26 MB；SSIM +0.034840；VMAF +8.748689 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 2.18 MB／0.982283／92.489228 | 796.3 KB／0.945394／77.275047 | 2.78 MB／0.986584／94.193285 | +2.00 MB；SSIM +0.041190；VMAF +16.918238 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 2.66 MB／0.983767／94.551691 | 797.6 KB／0.942504／74.823800 | 3.82 MB／0.989308／96.157417 | +3.04 MB；SSIM +0.046804；VMAF +21.333617 |
| Hunt and peck typing - Monkeytype benchmark | 1.39 MB／0.981721／96.552603 | 774.5 KB／0.963067／87.768907 | 1.55 MB／0.983827／97.385361 | +813.8 KB；SSIM +0.020760；VMAF +9.616454 |
| Speed typing with dvorak | 1.16 MB／0.988900／95.365247 | 766.4 KB／0.982562／89.696236 | 1.29 MB／0.989944／96.288942 | +554.0 KB；SSIM +0.007382；VMAF +6.592706 |
| Home studio | 309.1 KB／0.995311／96.132291 | 479.8 KB／0.996036／96.761237 | 343.0 KB／0.995952／96.375333 | -136.8 KB；SSIM -0.000084；VMAF -0.385904 |
| Traffic on bridge at night | 597.6 KB／0.992675／94.695421 | 787.7 KB／0.994843／95.483440 | 666.0 KB／0.993646／95.122504 | -121.6 KB；SSIM -0.001197；VMAF -0.360936 |
| Beachfront B-Roll - Night Traffic Time Lapse | 1.70 MB／0.993177／96.791660 | 749.2 KB／0.980468／80.915902 | 1.87 MB／0.993818／97.052949 | +1.14 MB；SSIM +0.013350；VMAF +16.137047 |
| View of Jinan at night from outside the high-speed railway | 1.10 MB／0.994068／95.807002 | 855.4 KB／0.991460／92.387985 | 1.27 MB／0.994787／96.423407 | +443.1 KB；SSIM +0.003327；VMAF +4.035422 |

| 素材 | 預設編碼 ms | 固定碼率編碼 ms | AI 編碼 ms | AI 分析＋編碼 ms |
|---|---:|---:|---:|---:|
| Cascade de Syratu | 671.0 | 642.4 | 657.6 | 878.8 |
| Waterfall in Huascaran National Park - Peru | 821.1 | 725.8 | 948.5 | 1128.8 |
| Front view video of Kawaida Waterfall | 737.3 | 681.3 | 754.6 | 907.1 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 1602.0 | 1011.1 | 1863.2 | 2266.5 |
| Fast-flowing Grande Ronde rapids in Washington | 1939.5 | 1274.0 | 1731.4 | 2100.0 |
| Jijiga traffic | 1557.1 | 1390.0 | 1477.7 | 1714.9 |
| Roundabout 14 61 | 897.0 | 805.9 | 970.8 | 1212.6 |
| Traffic chaos | 1491.4 | 1173.7 | 1536.0 | 1812.6 |
| Miami International Airport June 2024 VID (0) | 1316.9 | 1282.9 | 1239.4 | 1464.6 |
| Jogging near Arakawa river, Tokyo | 1376.8 | 1233.3 | 1669.7 | 1894.8 |
| SPAR Budapest Marathon Festival 2026 (2) | 1302.0 | 1035.5 | 1490.0 | 1758.4 |
| Spectators during a football match | 1160.1 | 1019.4 | 1119.2 | 1317.9 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 1382.0 | 1150.2 | 1392.2 | 1645.4 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 1292.4 | 1046.4 | 1432.4 | 1681.8 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 1429.1 | 1120.9 | 1374.1 | 1622.7 |
| Hunt and peck typing - Monkeytype benchmark | 1211.0 | 1113.3 | 1305.8 | 1496.1 |
| Speed typing with dvorak | 1296.1 | 1187.6 | 1445.7 | 1622.9 |
| Home studio | 520.5 | 596.1 | 513.8 | 634.7 |
| Traffic on bridge at night | 551.8 | 638.4 | 573.2 | 701.8 |
| Beachfront B-Roll - Night Traffic Time Lapse | 4518.8 | 1803.1 | 2476.6 | 2826.4 |
| View of Jinan at night from outside the high-speed railway | 1465.2 | 1347.5 | 1247.8 | 1411.2 |

| 素材 | v4：大小／SSIM／VMAF | v4＋ModelArts：大小／SSIM／VMAF | ModelArts-only：大小／SSIM／VMAF | Hybrid vs v4 | ModelArts-only vs v4 |
|---|---|---|---|---|---|
| Cascade de Syratu | 1.11 MB／0.993558／93.193348 | 1.11 MB／0.993558／93.193348 | 1.09 MB／0.993287／92.507478 | 0 B；SSIM +0.000000；VMAF +0.000000 | -15.1 KB；SSIM -0.000271；VMAF -0.685870 |
| Waterfall in Huascaran National Park - Peru | 2.28 MB／0.990817／93.586146 | 2.28 MB／0.990817／93.586146 | 2.27 MB／0.990665／93.135654 | 0 B；SSIM +0.000000；VMAF +0.000000 | -8.8 KB；SSIM -0.000152；VMAF -0.450492 |
| Front view video of Kawaida Waterfall | 1.67 MB／0.992823／93.378049 | 1.67 MB／0.992823／93.378049 | 1.65 MB／0.992749／92.969646 | 0 B；SSIM +0.000000；VMAF +0.000000 | -19.7 KB；SSIM -0.000074；VMAF -0.408403 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 12.51 MB／0.989352／96.341762 | 12.51 MB／0.989352／96.341762 | 9.42 MB／0.984981／94.990861 | 0 B；SSIM +0.000000；VMAF +0.000000 | -3.09 MB；SSIM -0.004371；VMAF -1.350901 |
| Fast-flowing Grande Ronde rapids in Washington | 7.08 MB／0.988628／99.980306 | 7.08 MB／0.988628／99.980306 | 5.48 MB／0.982947／99.975651 | 0 B；SSIM +0.000000；VMAF +0.000000 | -1.61 MB；SSIM -0.005681；VMAF -0.004655 |
| Jijiga traffic | 2.86 MB／0.984758／99.192653 | 2.86 MB／0.984758／99.192653 | 2.50 MB／0.983019／98.885981 | 0 B；SSIM +0.000000；VMAF +0.000000 | -367.8 KB；SSIM -0.001739；VMAF -0.306672 |
| Roundabout 14 61 | 2.29 MB／0.987764／95.724429 | 2.29 MB／0.987764／95.724429 | 1.84 MB／0.984147／95.163608 | 0 B；SSIM +0.000000；VMAF +0.000000 | -464.0 KB；SSIM -0.003617；VMAF -0.560821 |
| Traffic chaos | 4.03 MB／0.984475／95.911032 | 4.57 MB／0.987030／96.756364 | 3.55 MB／0.981627／94.964172 | +556.2 KB；SSIM +0.002555；VMAF +0.845332 | -490.2 KB；SSIM -0.002848；VMAF -0.946860 |
| Miami International Airport June 2024 VID (0) | 2.49 MB／0.993631／99.079795 | 2.89 MB／0.994545／99.353693 | 1.85 MB／0.991639／98.335227 | +412.0 KB；SSIM +0.000914；VMAF +0.273898 | -655.2 KB；SSIM -0.001992；VMAF -0.744568 |
| Jogging near Arakawa river, Tokyo | 1.84 MB／0.980317／94.901233 | 1.84 MB／0.980317／94.901233 | 2.15 MB／0.982828／95.439401 | 0 B；SSIM +0.000000；VMAF +0.000000 | +312.6 KB；SSIM +0.002511；VMAF +0.538168 |
| SPAR Budapest Marathon Festival 2026 (2) | 3.85 MB／0.991972／95.577541 | 3.85 MB／0.991972／95.577541 | 2.85 MB／0.986112／93.486534 | 0 B；SSIM +0.000000；VMAF +0.000000 | -1023.8 KB；SSIM -0.005860；VMAF -2.091007 |
| Spectators during a football match | 2.78 MB／0.990896／97.511543 | 2.78 MB／0.990896／97.511543 | 2.46 MB／0.989454／97.104664 | 0 B；SSIM +0.000000；VMAF +0.000000 | -329.2 KB；SSIM -0.001442；VMAF -0.406879 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 2.98 MB／0.990587／99.519833 | 3.42 MB／0.992063／99.660264 | 2.26 MB／0.987262／99.144018 | +448.0 KB；SSIM +0.001476；VMAF +0.140431 | -733.9 KB；SSIM -0.003325；VMAF -0.375815 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 2.78 MB／0.986584／94.193285 | 2.78 MB／0.986584／94.193285 | 2.80 MB／0.986355／93.859197 | 0 B；SSIM +0.000000；VMAF +0.000000 | +17.4 KB；SSIM -0.000229；VMAF -0.334088 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 3.82 MB／0.989308／96.157417 | 3.82 MB／0.989308／96.157417 | 2.98 MB／0.985706／95.201536 | 0 B；SSIM +0.000000；VMAF +0.000000 | -858.4 KB；SSIM -0.003602；VMAF -0.955881 |
| Hunt and peck typing - Monkeytype benchmark | 1.55 MB／0.983827／97.385361 | 1.74 MB／0.985855／98.035368 | 2.24 MB／0.989673／98.951488 | +198.1 KB；SSIM +0.002028；VMAF +0.650007 | +708.3 KB；SSIM +0.005846；VMAF +1.566127 |
| Speed typing with dvorak | 1.29 MB／0.989944／96.288942 | 1.43 MB／0.990924／97.056054 | 1.78 MB／0.992857／98.341642 | +148.6 KB；SSIM +0.000980；VMAF +0.767112 | +507.1 KB；SSIM +0.002913；VMAF +2.052700 |
| Home studio | 343.0 KB／0.995952／96.375333 | 343.0 KB／0.995952／96.375333 | 380.1 KB／0.996504／96.603678 | 0 B；SSIM +0.000000；VMAF +0.000000 | +37.1 KB；SSIM +0.000552；VMAF +0.228345 |
| Traffic on bridge at night | 666.0 KB／0.993646／95.122504 | 666.0 KB／0.993646／95.122504 | 708.2 KB／0.994139／95.259167 | 0 B；SSIM +0.000000；VMAF +0.000000 | +42.2 KB；SSIM +0.000493；VMAF +0.136663 |
| Beachfront B-Roll - Night Traffic Time Lapse | 1.87 MB／0.993818／97.052949 | 1.87 MB／0.993818／97.052949 | 2.33 MB／0.995197／97.720869 | 0 B；SSIM +0.000000；VMAF +0.000000 | +469.1 KB；SSIM +0.001379；VMAF +0.667920 |
| View of Jinan at night from outside the high-speed railway | 1.27 MB／0.994787／96.423407 | 1.27 MB／0.994787／96.423407 | 1.47 MB／0.995827／97.240005 | 0 B；SSIM +0.000000；VMAF +0.000000 | +208.0 KB；SSIM +0.001040；VMAF +0.816598 |

| 素材 | ModelArts 語意 | 模型信心 | 幀一致度 | Hybrid 對齊 | v4 分析 ms | Hybrid 分析 ms | ModelArts-only 分析 ms | v4 編碼 ms | Hybrid 編碼 ms | ModelArts-only 編碼 ms |
|---|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| Cascade de Syratu | crowd_motion | 97.0% | 100% | conflict | 221.2 | 1279.2 | 1058.0 | 657.6 | 683.3 | 643.2 |
| Waterfall in Huascaran National Park - Peru | crowd_motion | 99.3% | 100% | conflict | 180.3 | 966.3 | 786.1 | 948.5 | 853.6 | 837.8 |
| Front view video of Kawaida Waterfall | city_motion | 53.7% | 67% | conflict | 152.5 | 946.0 | 793.5 | 754.6 | 807.8 | 705.7 |
| Erawan National Park Waterfall Video by Don Ramey Logan | crowd_motion | 59.8% | 100% | conflict | 403.3 | 1603.9 | 1200.5 | 1863.2 | 2021.6 | 1718.6 |
| Fast-flowing Grande Ronde rapids in Washington | crowd_motion | 54.8% | 100% | aligned | 368.6 | 1650.7 | 1282.2 | 1731.4 | 1897.3 | 1715.9 |
| Jijiga traffic | high_motion | 38.6% | 33% | low_confidence | 237.2 | 1103.1 | 865.9 | 1477.7 | 1680.7 | 1370.2 |
| Roundabout 14 61 | high_motion | 67.1% | 100% | conflict | 241.8 | 1313.6 | 1071.8 | 970.8 | 1014.1 | 845.0 |
| Traffic chaos | city_motion | 73.1% | 100% | aligned | 276.7 | 1287.9 | 1011.2 | 1536.0 | 1460.2 | 1457.1 |
| Miami International Airport June 2024 VID (0) | high_motion | 82.3% | 100% | aligned | 225.2 | 1129.7 | 904.5 | 1239.4 | 1197.0 | 1159.0 |
| Jogging near Arakawa river, Tokyo | high_motion | 95.5% | 100% | conflict | 225.1 | 1129.4 | 904.3 | 1669.7 | 1738.2 | 1406.0 |
| SPAR Budapest Marathon Festival 2026 (2) | high_motion | 37.6% | 67% | conflict | 268.4 | 1299.7 | 1031.3 | 1490.0 | 1354.9 | 1067.9 |
| Spectators during a football match | crowd_motion | 53.9% | 67% | aligned | 198.7 | 1646.0 | 1447.3 | 1119.2 | 1174.0 | 1091.4 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | crowd_motion | 71.1% | 100% | aligned | 253.3 | 1221.4 | 968.1 | 1392.2 | 1279.1 | 1215.4 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | crowd_motion | 65.1% | 100% | aligned | 249.4 | 1172.4 | 923.0 | 1432.4 | 1388.7 | 1158.7 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | portrait | 37.6% | 33% | low_confidence | 248.6 | 1244.8 | 996.2 | 1374.1 | 1375.2 | 1533.4 |
| Hunt and peck typing - Monkeytype benchmark | text_screen | 100.0% | 100% | conflict | 190.3 | 1033.7 | 843.4 | 1305.8 | 1339.1 | 1401.8 |
| Speed typing with dvorak | text_screen | 88.9% | 100% | conflict | 177.1 | 964.1 | 786.9 | 1445.7 | 1336.8 | 1469.1 |
| Home studio | text_screen | 33.7% | 33% | low_confidence | 121.0 | 797.5 | 676.5 | 513.8 | 497.3 | 503.3 |
| Traffic on bridge at night | city_motion | 71.7% | 100% | conflict | 128.7 | 1000.2 | 871.5 | 573.2 | 589.7 | 507.9 |
| Beachfront B-Roll - Night Traffic Time Lapse | low_light | 94.1% | 100% | conflict | 349.8 | 1000.2 | 650.4 | 2476.6 | 1481.0 | 1604.4 |
| View of Jinan at night from outside the high-speed railway | low_light | 91.7% | 100% | conflict | 163.4 | 729.8 | 566.4 | 1247.8 | 1213.8 | 1625.0 |

推論來源：Huawei ModelArts real-time inference

| 策略 | 素材數 | 壓縮後大小中位數 | 畫質達標率 | 重編率 | 分析 ms 中位數 | 編碼 ms 中位數 |
|---|---:|---:|---:|---:|---:|---:|
| v4 | 21 | 2.29 MB | 100.0% | 0.0% | 225.2 | 1374.1 |
| v4＋ModelArts | 21 | 2.29 MB | 100.0% | 0.0% | 1129.7 | 1336.8 |
| ModelArts-only | 21 | 2.26 MB | 100.0% | 0.0% | 904.5 | 1215.4 |

| 配對比較 | 中位體積差 | 中位 SSIM 差 | 中位 VMAF 差 | 較細／較大／相同 | SSIM 較高／較低／相同 |
|---|---:|---:|---:|---|---:|---:|
| Hybrid vs v4 | 0 B | +0.000000 | +0.000000 | 0／5／16 | 5／0／16 |
| ModelArts-only vs v4 | -19.7 KB | -0.000271 | -0.375815 | 13／8／0 | 7／14／0 |
| Hybrid vs ModelArts-only | +19.7 KB | +0.000271 | +0.406879 | 8／13／0 | 14／7／0 |

Exploratory two-sided exact sign tests on output size (ties excluded): Hybrid vs v4 p=0.0625; ModelArts-only vs v4 p=0.3833; Hybrid vs ModelArts-only p=0.3833. Not adjusted for multiple comparisons.
