# SmartPress benchmark summary

- Generated: 2026-11-27T06:03:28.843Z
- Corpus: holdout (holdout)
- Manifest: data/benchmark/holdout-manifest.json
- Unseen relative to development: yes
- Environment: local-unverified; darwin arm64; 8 logical cores; ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers
- Repetitions: 1; timing statistic: median

| Strategy | Clips | Median bytes | Median size reduction | Median SSIM | Median VMAF | Quality pass rate | Refinement rate |
|---|---:|---:|---:|---:|---:|---:|---:|
| Preset CRF 23 | 21 | 1.70 MB | 58.26% | 0.984127 | 94.695421 | 100.0% | 0.0% |
| Fixed 700 kbps ABR | 21 | 782.1 KB | 82.91% | 0.962214 | 83.787411 | 23.8% | 0.0% |
| SmartPress v4 | 21 | 2.29 MB | 44.40% | 0.990587 | 96.288942 | 100.0% | 0.0% |

| Paired comparison | Median byte delta | Median SSIM delta | Median VMAF delta | Smaller/larger/equal |
|---|---:|---:|---:|---:|
| SmartPress vs preset | +615.2 KB | +0.003754 | +1.300527 | 0/21/0 |
| SmartPress vs fixed ABR | +1.64 MB | +0.028682 | +12.054995 | 2/19/0 |

Exploratory two-sided exact sign tests on output size (ties excluded): SmartPress vs preset p=0.0000; SmartPress vs fixed ABR p=0.0002. Not adjusted for multiple comparisons; assumes source-clip independence.

> Dedicated holdout corpus only. No development, synthetic, or mock clips are mixed into these results. Media transformations and source licences are recorded per clip.

> No ModelArts arm was run in this report.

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

| 素材 | 內容畫像 | 預設 CRF 23 | 固定 700 kbps | v4 AI 推薦 | AI 分析 ms |
|---|---|---|---|---|---|
| Cascade de Syratu | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | 212.4 |
| Waterfall in Huascaran National Park - Peru | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | 177.6 |
| Front view video of Kawaida Waterfall | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | 159.2 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | 406.9 |
| Fast-flowing Grande Ronde rapids in Washington | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | 335.2 |
| Jijiga traffic | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 21/fast | 241.6 |
| Roundabout 14 61 | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 20/medium | 237.8 |
| Traffic chaos | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | 272.2 |
| Miami International Airport June 2024 VID (0) | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | 217.6 |
| Jogging near Arakawa river, Tokyo | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 230.2 |
| SPAR Budapest Marathon Festival 2026 (2) | 高細節／銳利邊緣 | CRF 23/medium | 700 kbps/medium | CRF 19/medium | 254.5 |
| Spectators during a football match | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | 204.0 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 19/fast | 249.3 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 21/medium | 249.0 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 高細節＋高動態 | CRF 23/medium | 700 kbps/medium | CRF 20/fast | 240.8 |
| Hunt and peck typing - Monkeytype benchmark | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 192.7 |
| Speed typing with dvorak | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 177.0 |
| Home studio | 一般內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 117.8 |
| Traffic on bridge at night | 暗部內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 134.8 |
| Beachfront B-Roll - Night Traffic Time Lapse | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/medium | 163.7 |
| View of Jinan at night from outside the high-speed railway | 高動態內容 | CRF 23/medium | 700 kbps/medium | CRF 22/fast | 141.3 |

| 素材 | 預設：大小／SSIM／VMAF | 固定碼率：大小／SSIM／VMAF | AI：大小／SSIM／VMAF | AI vs 固定碼率 |
|---|---|---|---|---|
| Cascade de Syratu | 856.2 KB／0.991147／91.403265 | 758.7 KB／0.989742／90.211832 | 1.11 MB／0.993558／93.193348 | +375.7 KB；SSIM +0.003816；VMAF +2.981516 |
| Waterfall in Huascaran National Park - Peru | 1.75 MB／0.987344／91.280291 | 771.5 KB／0.970375／79.692470 | 2.28 MB／0.990817／93.586146 | +1.53 MB；SSIM +0.020442；VMAF +13.893676 |
| Front view video of Kawaida Waterfall | 1.29 MB／0.990238／91.409063 | 785.9 KB／0.982025／84.728373 | 1.67 MB／0.992823／93.378049 | +921.3 KB；SSIM +0.010798；VMAF +8.649676 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 6.96 MB／0.979680／93.561447 | 813.5 KB／0.903599／72.339648 | 12.51 MB／0.989352／96.341762 | +11.71 MB；SSIM +0.085753；VMAF +24.002114 |
| Fast-flowing Grande Ronde rapids in Washington | 4.35 MB／0.976826／99.954984 | 813.7 KB／0.885156／73.980079 | 7.08 MB／0.988628／99.980306 | +6.29 MB；SSIM +0.103472；VMAF +26.000227 |
| Jijiga traffic | 2.15 MB／0.981004／98.726674 | 792.8 KB／0.948173／83.246866 | 2.86 MB／0.984758／99.192653 | +2.08 MB；SSIM +0.036585；VMAF +15.945787 |
| Roundabout 14 61 | 1.33 MB／0.978628／94.415053 | 671.6 KB／0.958720／91.309131 | 2.29 MB／0.987764／95.724429 | +1.64 MB；SSIM +0.029044；VMAF +4.415298 |
| Traffic chaos | 2.77 MB／0.975093／93.075509 | 782.4 KB／0.902951／70.436881 | 4.03 MB／0.984475／95.911032 | +3.26 MB；SSIM +0.081524；VMAF +25.474151 |
| Miami International Airport June 2024 VID (0) | 1.41 MB／0.989770／97.779268 | 752.4 KB／0.979868／92.300437 | 2.49 MB／0.993631／99.079795 | +1.76 MB；SSIM +0.013763；VMAF +6.779358 |
| Jogging near Arakawa river, Tokyo | 1.59 MB／0.977447／93.731999 | 667.5 KB／0.950212／82.846238 | 1.84 MB／0.980317／94.901233 | +1.19 MB；SSIM +0.030105；VMAF +12.054995 |
| SPAR Budapest Marathon Festival 2026 (2) | 2.58 MB／0.984127／92.838727 | 815.1 KB／0.951925／81.612262 | 3.85 MB／0.991972／95.577541 | +3.05 MB；SSIM +0.040047；VMAF +13.965279 |
| Spectators during a football match | 1.92 MB／0.986329／96.147650 | 813.3 KB／0.962214／83.787411 | 2.78 MB／0.990896／97.511543 | +1.98 MB；SSIM +0.028682；VMAF +13.724132 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 1.78 MB／0.983869／98.949651 | 738.7 KB／0.955718／90.756213 | 2.98 MB／0.990587／99.519833 | +2.26 MB；SSIM +0.034869；VMAF +8.763620 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 2.18 MB／0.982283／92.489228 | 799.9 KB／0.945556／77.382568 | 2.78 MB／0.986584／94.193285 | +2.00 MB；SSIM +0.041028；VMAF +16.810717 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 2.66 MB／0.983767／94.551691 | 798.5 KB／0.942609／74.915357 | 3.82 MB／0.989308／96.157417 | +3.04 MB；SSIM +0.046699；VMAF +21.242060 |
| Hunt and peck typing - Monkeytype benchmark | 1.39 MB／0.981721／96.552603 | 772.4 KB／0.963057／87.658957 | 1.55 MB／0.983827／97.385361 | +815.9 KB；SSIM +0.020770；VMAF +9.726404 |
| Speed typing with dvorak | 1.16 MB／0.988900／95.365247 | 765.5 KB／0.982532／89.723797 | 1.29 MB／0.989944／96.288942 | +554.9 KB；SSIM +0.007412；VMAF +6.565145 |
| Home studio | 309.1 KB／0.995311／96.132291 | 488.0 KB／0.996138／96.800973 | 343.0 KB／0.995952／96.375333 | -145.0 KB；SSIM -0.000186；VMAF -0.425640 |
| Traffic on bridge at night | 597.6 KB／0.992675／94.695421 | 782.1 KB／0.994804／95.475130 | 666.0 KB／0.993646／95.122504 | -116.1 KB；SSIM -0.001158；VMAF -0.352626 |
| Beachfront B-Roll - Night Traffic Time Lapse | 1.70 MB／0.993177／96.791660 | 749.8 KB／0.980603／80.958360 | 1.87 MB／0.993818／97.052949 | +1.14 MB；SSIM +0.013215；VMAF +16.094589 |
| View of Jinan at night from outside the high-speed railway | 1.10 MB／0.994068／95.807002 | 856.5 KB／0.991469／92.399645 | 1.27 MB／0.994787／96.423407 | +442.0 KB；SSIM +0.003318；VMAF +4.023762 |

| 素材 | 預設編碼 ms | 固定碼率編碼 ms | AI 編碼 ms | AI 分析＋編碼 ms |
|---|---:|---:|---:|---:|
| Cascade de Syratu | 660.6 | 654.1 | 686.9 | 899.3 |
| Waterfall in Huascaran National Park - Peru | 851.3 | 747.2 | 886.1 | 1063.8 |
| Front view video of Kawaida Waterfall | 712.3 | 681.0 | 729.2 | 888.3 |
| Erawan National Park Waterfall Video by Don Ramey Logan | 1592.2 | 1009.2 | 1918.1 | 2325.0 |
| Fast-flowing Grande Ronde rapids in Washington | 1791.9 | 1230.1 | 1627.6 | 1962.9 |
| Jijiga traffic | 1434.3 | 1129.7 | 1339.2 | 1580.8 |
| Roundabout 14 61 | 825.9 | 761.6 | 924.3 | 1162.1 |
| Traffic chaos | 1445.3 | 1134.4 | 1345.2 | 1617.5 |
| Miami International Airport June 2024 VID (0) | 1213.8 | 1086.9 | 1160.8 | 1378.4 |
| Jogging near Arakawa river, Tokyo | 1330.8 | 1119.9 | 1402.2 | 1632.4 |
| SPAR Budapest Marathon Festival 2026 (2) | 1184.0 | 924.7 | 1307.7 | 1562.2 |
| Spectators during a football match | 1158.6 | 988.5 | 1107.4 | 1311.5 |
| Wikimania 2026 Volunteer Union Solidarity - No Captions | 1322.3 | 1140.7 | 1253.0 | 1502.3 |
| Plac Kosciuszki, Tomaszow Mazowiecki, Poland | 1247.8 | 1003.3 | 1357.8 | 1606.8 |
| New Yam Festival in Ntezi, Ebonyi state, Nigeria | 1363.0 | 1122.7 | 1314.5 | 1555.2 |
| Hunt and peck typing - Monkeytype benchmark | 1245.6 | 1078.4 | 1343.9 | 1536.6 |
| Speed typing with dvorak | 1259.5 | 1270.5 | 1343.1 | 1520.1 |
| Home studio | 500.7 | 582.3 | 514.6 | 632.4 |
| Traffic on bridge at night | 559.4 | 626.8 | 583.0 | 717.8 |
| Beachfront B-Roll - Night Traffic Time Lapse | 1518.8 | 1235.3 | 1506.6 | 1670.3 |
| View of Jinan at night from outside the high-speed railway | 1348.1 | 1303.4 | 1213.3 | 1354.6 |
