const I18N = {
  'zh-CN': {
    'brand.home': 'SmartPress 首页',
    'header.engineReady': 'CPU 压缩引擎就绪',
    'header.language': '界面语言',
    'tabs.label': '功能页面',
    'tabs.compress': '压缩工作台',
    'tabs.codec': '编码试播',
    'hero.title': '让参数有依据，<br><span>让画质有验证。</span>',
    'hero.copy': '上传图片或视频，SmartPress 会分析内容、推荐可解释参数，并通过 FFmpeg 压缩及 SSIM／VMAF 验证实际结果。',
    'hero.flowLabel': '处理流程',
    'hero.analyze': '内容分析',
    'hero.recommend': '参数推荐',
    'hero.verify': '压缩验证',
    'composer.title': '选择素材与目标',
    'composer.localDemo': '交互演示',
    'composer.submit': '开始智能压缩',
    'composer.note': '上传后直接开始即可。原始文件不会被覆盖。',
    'composer.uploading': '正在上传…',
    'upload.title': '拖放文件，或点击选择',
    'upload.meta': 'JPG / PNG / WebP / MP4 / MOV / MKV / WebM · 最大 250 MB',
    'file.ready': '{size} · 已准备好',
    'file.tooLarge': '文件超过 250 MB',
    'file.tooLargeHint': '请选择较小的素材后重试。',
    'goal.legend': '希望如何压缩？',
    'goal.smallest': '文件最小',
    'goal.smallestHint': '适合分享，节省流量',
    'goal.balanced': '平衡',
    'goal.balancedHint': '兼顾体积与画质',
    'goal.quality': '画质优先',
    'goal.qualityHint': '保留更多原始细节',
    'goal.target': '指定大小',
    'goal.targetHint': '设定上限，自动闭环调整',
    'goal.turbo': '极限压缩',
    'goal.turboHint': '只压一次不验画质，文件最小',
    'target.label': '最大文件大小',
    'target.defaultNote': '仅适用于视频；内部预留 5% 安全空间。',
    'target.imageOnly': '指定大小模式仅支持视频；图片请改用其他压缩目标。',
    'target.range': '目标大小必须介于 1 至 250 MB。',
    'target.mustSmaller': '目标大小必须小于原片；原片已经符合指定上限。',
    'codecPick.legend': '用什么编码？',
    'codecPick.recommended': '推荐',
    'codecPick.h265Hint': '同画质下比 H.264 小 30–50%，适合存档与投稿。',
    'codecPick.h264Hint': '兼容性最高，任何设备都能播放；文件相对大。',
    'codecPick.av1Hint': '压缩率最高，但编码慢、旧设备可能播不了。',
    'codecPick.tryPlay': '即时试播',
    'codecPick.stop': '停止',
    'codecPick.retry': '再试一次',
    'codecPick.notTested': '未试播',
    'codecPick.loading': '载入中…',
    'codecPick.playing': '播放中…',
    'codecPick.ok': '这台设备可以播放',
    'codecPick.failed': '这台设备播不了，建议换一个',
    'codecPick.blocked': '浏览器拦住了自动播放，请再点一次',
    'codecPick.unknown': '无法判定，请手动确认',
    'codecPick.noteH265': '已选 H.265。先点「即时试播」确认这台设备能播放，再开始压缩。',
    'codecPick.noteH264': '已选 H.264。兼容性最好，代价是文件偏大；建议先用「即时试播」确认。',
    'codecPick.noteAV1': '已选 AV1。压缩率最高但编码较慢；务必先「即时试播」，旧设备常常播不了。',
    'codecPick.playedOk': '试播通过，这台设备可以播放所选编码。',
    'codecPick.playedFail': '试播失败：这台设备播不了所选编码，请改用 H.264。',
    'codecPick.imageNote': '图片不使用视频编码；将按 WebP／JPEG 规则处理。',
    'codecPick.unavailable': '这台服务器没有 {codec} 编码器，请改选其他编码。',
    'codecPick.checking': '正在检查可用编码器…',
    'advanced.title': '高级设置',
    'advanced.subtitle': '普通用户可略过',
    'advanced.help': '如需指定编码、降低分辨率或切换 AI 分析方式，可在此展开；其余设置保持默认即可。',
    'resolution.label': '输出分辨率（默认原始）',
    'resolution.original': '保持原始分辨率',
    'resolution.1080': '最高 1080p',
    'resolution.720': '最高 720p',
    'resolution.480': '最高 480p',
    'qualityMode.label': '画质验证速度',
    'qualityMode.fast': '快速（推荐）',
    'qualityMode.full': '完整（比赛证据）',
    'qualityMode.hint': '快速模式采用较短均匀片段，VMAF 每 2 帧计算；完整模式保留 6 × 30 秒精细验证。',
    'strategy.label': 'AI 分析与决策方式（默认内容特征）',
    'strategyPick.recommended': '推荐',
    'strategyPick.aggressive': '激进',
    'strategyPick.featuresDesc': '量 6 项客观特征，按固定规则选参数。同一素材的结果每次都一样。',
    'strategyPick.v4ModelartsDesc': '在 v4 基础上加内容分类（录屏／夜景／人像），仅在与实测一致时微调。',
    'strategyPick.modelartsOnlyDesc': '只用内容分类决定参数，刻意不使用实测特征，用于对照实验。',
    'strategyPick.modelartsEduDesc': '分类信心不足时再调用 VLM 深析，按需付费；画质最保守。',
    'strategyPick.eduOnlyDesc': '只让 VLM 判断内容类型，参数仍由规则表决定。',
    'strategyPick.aiLedDesc': '由 VLM 直接给出 CRF 与 preset，体积最小，但画质余量最窄。',
    'strategyPick.fast': '约 10 秒',
    'strategyPick.slow': '约 18–19 秒',
    'strategyPick.slowest': '约 21 秒',
    'strategyPick.noCloud': '无需云端',
    'strategyPick.needsModelArts': '需 ModelArts',
    'strategyPick.needsVlm': '需 VLM',
    'strategyPick.needsBoth': '需 ModelArts＋VLM',
    'strategyPick.reproducible': '完全可复现',
    'strategyPick.tightest': '画质余量最低',
    'strategy.features': 'v4 内容特征策略',
    'strategy.eduOnly': '{provider} 语义策略（按需）',
    'strategy.aiLed': '{provider} AI 主导决策',
    'strategy.v4Modelarts': 'v4＋ModelArts 混合策略',
    'strategy.modelartsOnly': 'ModelArts-only 语义策略',
    'strategy.modelartsEdu': 'ModelArts＋{provider} 深度分析',
    'strategy.checking': '正在检查 ModelArts 服务状态…',
    'strategy.both': '已配置 · {model}＋{provider} 按需分析',
    'strategy.modelarts': '已配置 · {model}；{provider} 未配置',
    'strategy.edu': '{provider} 已配置；ModelArts 未配置，可使用 VLM 语义、AI 主导决策或 v4 策略。',
    'strategy.neither': '未配置 ModelArts／VLM；请先使用 v4 策略。',
    'strategy.unavailable': '无法确认 ModelArts／VLM 状态；请先使用 v4 策略。',
    'deep.label': '强制 AI 深度分析',
    'deep.hint': '仅适用于 VLM 深度分析策略；低置信度时会自动触发，勾选后每次都会调用。',
    'job.newTask': '新建任务',
    'job.cancel': '取消任务',
    'job.selectionLabel': '本次任务参数',
    'job.progress': '任务进度',
    'job.confirmNew': '当前任务仍在处理。新建任务将取消当前任务，是否继续？',
    'summary.file': '素材',
    'summary.goal': '目标',
    'summary.codec': '编码',
    'summary.resolution': '分辨率',
    'summary.strategy': '分析方式',
    'summary.quality': '验证',
    'status.queued': '排队中',
    'status.analyzing': '分析中',
    'status.inferencing': '推理中',
    'status.recommending': '推荐中',
    'status.encoding': '压缩中',
    'status.verifying': '验证中',
    'status.refining': '重编中',
    'status.completed': '已完成',
    'status.failed': '失败',
    'status.cancelled': '已取消',
    'progress.queued': '任务已排队，正在等待处理…',
    'progress.analyzing': '正在读取媒体并分析内容特征…',
    'progress.inferencing': '正在调用 AI 服务识别画面语义…',
    'progress.recommending': '正在根据内容与目标生成参数…',
    'progress.encoding': 'FFmpeg 正在使用 CPU 执行压缩…',
    'progress.verifying': '正在核对文件大小、SSIM 与 VMAF…',
    'progress.refining': '正在根据验证结果进行闭环重编…',
    'progress.completed': '压缩与验证已完成，可以下载结果。',
    'progress.failed': '任务未能完成，请查看错误信息。',
    'progress.cancelled': '任务已取消。',
    'stage.analyzing': '媒体分析',
    'stage.inferencing': 'AI 语义推理',
    'stage.recommending': '参数推荐',
    'stage.encoding': 'CPU 压缩',
    'stage.verifying': '画质验证',
    'stage.refining': '闭环重编',
    'result.kicker': '压缩完成',
    'result.reductionLabel': '文件体积减少',
    'result.sizeChangeLabel': '文件大小变化',
    'result.before': '原始大小',
    'result.after': '压缩后大小',
    'result.saved': '节省空间',
    'result.download': '下载压缩文件',
    'analysis.title': '内容指纹',
    'semantic.title': '语义识别',
    'edu.title': 'AI 深度分析',
    'recommendation.title': '参数详情',
    'explanation.title': 'AI 解释与验证依据',
    'explanation.subtitle': '规则式解释 · 非 LLM 自由生成',
    'evidence.parameter': '参数证据',
    'evidence.semantic': '语义风险',
    'evidence.features': '实测特征',
    'evidence.verification': '画质验证',
    'comparison.title': '原始与压缩结果对照',
    'comparison.subtitle': '可直接预览',
    'comparison.original': '原始',
    'comparison.compressed': 'AI 压缩',
    'principle.content': '内容感知',
    'principle.contentHint': '不同片段，采用不同压缩策略。',
    'principle.reason': '理由透明',
    'principle.reasonHint': '每个参数都能说明依据。',
    'principle.verify': '结果可验证',
    'principle.verifyHint': '用 SSIM／VMAF 检查，未达标自动重编。',
    'feature.motion': '运动幅度',
    'feature.complexity': '纹理复杂度',
    'feature.textRisk': '文字／边缘风险',
    'feature.darkRatio': '暗部比例',
    'feature.noise': '颗粒噪声',
    'feature.sceneCutRatio': '场景切换比例',
    'attribute.textDetail': '文字密度',
    'attribute.fineTexture': '细致纹理',
    'attribute.motion': '运动强度',
    'attribute.cameraShake': '镜头晃动',
    'attribute.sceneCuts': '场景切换',
    'attribute.flicker': '闪烁风险',
    'attribute.darkGradients': '暗部渐变',
    'attribute.noiseGrain': '噪点／颗粒',
    'attribute.faces': '人物数量',
    'attribute.crowd': '人群密度',
    'attribute.foliage': '植被细节',
    'attribute.water': '水面细节',
    'attribute.screenContent': '屏幕内容类型',
    'attribute.bandingRisk': '色带风险',
    'attribute.blockingRisk': '方块风险',
    'value.unknown': '未知',
    'value.none': '无',
    'value.low': '低',
    'value.moderate': '中',
    'value.high': '高',
    'value.few': '少量',
    'value.many': '多',
    'value.slides': '演示文稿',
    'value.code': '代码',
    'value.ui': '操作界面',
    'value.document': '文档',
    'value.video': '视频内容',
    'value.yes': '是',
    'value.no': '否',
    'model.scenario': '语义类别',
    'model.confidence': '模型置信度',
    'model.agreement': '抽样帧一致度',
    'model.frameCount': '推理帧数',
    'model.extraction': '帧抽取时间',
    'model.inference': '{provider} 推理时间',
    'model.id': 'Model ID',
    'model.serviceId': 'Service ID',
    'model.notSpecified': '未标注',
    'provider.modelarts': 'Huawei ModelArts',
    'provider.localMock': '本地模拟 · 非华为云实验',
    'provider.external': '外部多模态 AI · 实验性',
    'provider.fullSampling': '全片抽样',
    'provenance.prior': '七类先验推导（非独立观测）',
    'provenance.provider': 'Provider 结构化观测',
    'provenance.legacy': '旧版七类语义结果；未包含结构化属性。',
    'provenance.rules': '数值参数由规则引擎决定',
    'provenance.aiDecision': 'AI 提出数值决策 · 白名单与范围校验',
    'edu.completed': '已完成',
    'edu.skipped': '未触发',
    'edu.unavailable': '未配置',
    'edu.fallback': '已回退',
    'edu.cancelled': '已取消',
    'edu.defaultSummary': 'VLM 已完成额外语义分析。',
    'edu.noResult': '没有额外 VLM 结果。',
    'edu.provenance': '{provider} · {model}{frames}{confidence} · 仅提供语义属性，压缩参数仍由规则引擎决定',
    'edu.provenanceAiLed': '{provider} · {model}{frames}{confidence} · AI 主导数值决策，已通过安全校验',
    'edu.provenanceAiLedFallback': '{provider} · {model}{frames}{confidence} · AI 决策未通过安全校验，已回退：{reason}',
    'edu.skippedNote': '为控制 API 成本，本次未调用 VLM；沿用 ModelArts 语义结果。',
    'edu.fallbackNote': 'VLM 没有可用结果；本次沿用 ModelArts 语义结果，压缩流程不会中断。',
    'recommend.codec': '视频编码器',
    'recommend.target': '最大目标大小',
    'recommend.rateControl': '码率控制模式',
    'recommend.bitrate': '视频平均码率',
    'recommend.maxrate': '视频峰值码率',
    'recommend.crf': '画质／体积平衡',
    'recommend.preset': '编码速度预设',
    'recommend.resolution': '输出分辨率',
    'recommend.audio': '音频码率',
    'recommend.noAudio': '无音轨',
    'recommend.pixelFormat': '像素格式',
    'recommend.format': '图片格式',
    'recommend.quality': '品质参数',
    'recommend.method': '编码努力程度',
    'recommend.original': '原始',
    'recommend.twoPass': 'Two-pass ABR',
    'recommend.singlePassVbv': '单次 ABR＋VBV',
    'recommend.singlePass': '单次 ABR（核对实际大小）',
    'basis.codecPolicy': '编码策略',
    'basis.sizeBudget': '大小预算',
    'basis.ruleEngine': '规则引擎',
    'basis.aiDecision': 'AI 决策（已校验）',
    'basis.sizeLoop': '大小闭环',
    'basis.qualityLoop': '画质闭环',
    'basis.userMetadata': '用户设置与元数据',
    'evidence.noRisks': '没有额外语义风险。',
    'evidence.noFeatures': '没有可用实测特征。',
    'evidence.noFeaturesEdu': '{provider}-only 刻意不使用 v4 实测特征。',
    'evidence.noFeaturesAiLed': 'AI 主导决策策略不使用 v4 实测特征，以保持决策路径独立。',
    'evidence.noFeaturesHybrid': 'ModelArts＋{provider} 策略刻意不使用 v4 实测特征。',
    'evidence.noFeaturesModelarts': 'ModelArts-only 刻意不使用 v4 实测特征。',
    'evidence.noVerification': '没有可用画质验证结果。',
    'evidence.pass': '通过',
    'evidence.fail': '未通过',
    'evidence.vmafDisabled': 'VMAF 未启用',
    'evidence.vmafNotMeasured': 'VMAF 未测量',
    'evidence.refinedYes': '是（{attempts} 次编码）',
    'evidence.refinedNo': '否',
    'evidence.samplingLong': '长片{mode}验证：{segments} 段均匀抽样，覆盖 {coverage}%，按段长加权{subsample}。',
    'evidence.samplingFull': '{mode}画质验证：全片测量{subsample}。',
    'evidence.subsample': '；VMAF 每 {frames} 帧取样',
    'summary.generated': '以“{goal}”为目标，实际执行 {parameters}；依据 {semantics}。{verification}',
    'summary.verificationPassed': '压缩结果已通过可用画质指标。',
    'summary.verificationFailed': '压缩结果仍未完全达到画质目标。',
    'summary.verificationMissing': '没有可用画质验证结果。',
    'summary.sizePassed': '文件大小已达到 {size} MB 目标。',
    'summary.sizeFailed': '文件大小未达到 {size} MB 目标。',
    'summary.semanticPrior': '语义“{label}”提供类别先验风险',
    'summary.semanticObserved': '语义“{label}”提供结构化内容观测',
    'summary.features': 'v4 实测内容特征',
    'limitation.prior': '当前七类 ModelArts 分类器只返回顶层语义；多标签风险由类别先验推导，不能视为独立影像测量。',
    'limitation.edu': 'AI 深度语义分析由 VLM 提供；CRF、码率及编码参数仍由规则引擎决定。',
    'limitation.aiLed': 'AI 主导决策由 VLM 提供；数值经过白名单与范围校验，CPU／FFmpeg 只负责执行，画质闭环仍可自动重编一次。',
    'limitation.aiLedFallback': 'AI 决策未通过安全校验，已回退到语义规则策略：{reason}',
    'limitation.eduFallback': 'VLM 深度分析未完成，已沿用 ModelArts 结果：{reason}',
    'limitation.semanticOnly': '此语义策略刻意不使用 v4 纹理、运动或暗部特征，以维持语义推荐路径的独立性。',
    'limitation.av1': 'AV1 CPU 编码时间通常较长，旧设备或播放器未必支持；下载前请确认目标播放环境。',
    'limitation.analysisSampling': '长片内容分析使用 {count} 个均匀时间点抽帧，降低只分析片头的偏差。',
    'limitation.qualitySampling': '长片{mode}画质以 {segments} 段均匀抽样、按段长加权验证，目前覆盖 {coverage}%，并非全片逐帧测量{subsample}。',
    'limitation.fastVmaf': '快速验证的 VMAF 每 {frames} 帧取样，以缩短处理时间；SSIM 仍测量全片。',
    'limitation.size': '两次编码后仍未达到指定文件大小；可提高目标或降低分辨率。',
    'limitation.quality': '画质仍未达标；现有闭环最多重编一次。',
    'limitation.vmaf': 'VMAF 未达标；现有闭环最多重编一次。',
    'limitation.rules': '解释由规则引擎根据实际参数与证据生成，未使用外部 LLM 改写数值。',
    'metric.original': '原始大小',
    'metric.compressed': '压缩后大小',
    'metric.reduction': '文件缩减',
    'metric.targetIs': '门槛 {v}',
    'metric.pass': '已达标',
    'metric.fail': '未达标',
    'ssim.tierExcellent': '优秀，肉眼无法分辨',
    'ssim.tierGood': '良好，仔细对比才看得出',
    'ssim.tierFair': '尚可，放大能看出差异',
    'ssim.tierPoor': '一般，正常观看能察觉',
    'ssim.tierBad': '较差，明显失真',
    'vmaf.tierExcellent': '优秀，肉眼无差异',
    'vmaf.tierGood': '良好，一般人看不出',
    'vmaf.tierFair': '尚可，能看到轻微压缩痕迹',
    'vmaf.tierPoor': '一般，暗部色带或边缘发虚',
    'vmaf.tierBad': '较差，明显糊或块状',
    'metric.ssim': 'SSIM',
    'metric.vmaf': 'VMAF',
    'metric.coverage': '画质抽样覆盖 · {segments} 段',
    'metric.encodingTime': '编码时间',
    'metric.totalTime': '总耗时 {time}',
    'metric.targetPassed': '已达标',
    'metric.targetFailed': '未达标',
    'loop.qualityTitle': '闭环画质调整',
    'loop.sizeTitle': '闭环大小调整',
    'loop.attempts': '{count} 次编码',
    'loop.sizeAttempts': '{count} 次编码 · {status}',
    'loop.met': '已达标',
    'loop.notMet': '未达标',
    'loop.crf': 'CRF 自动调整',
    'loop.ssim': 'SSIM 前 → 后',
    'loop.vmaf': 'VMAF 前 → 后',
    'loop.size': '文件大小前 → 后',
    'loop.encodingTime': '编码合计',
    'loop.status': '闭环状态',
    'loop.refined': '已重编',
    'loop.passed': '通过',
    'loop.bitrate': '视频码率前 → 后',
    'loop.target': '目标大小',
    'loop.qualityPassed': '大小／画质通过',
    'loop.sizeOnly': '大小通过 · 画质未达',
    'loop.sizeFailed': '大小未达',
    'common.seconds': '{value} 秒',
    'common.minutes': '{minutes} 分 {seconds} 秒',
    'common.frames': '{count} 帧',
    'common.confidence': '置信度 {value}%',
    'common.na': 'N/A',
    'codec.title': '先试播，再确认设备支持。',
    'codec.intro': 'SmartPress 会读取浏览器的编码支持情况，再让你亲手试播。浏览器回报仅供参考，实际能否解码和播放才是最终依据。',
    'codec.labTitle': '浏览器编码试播实验室',
    'codec.samples': '3 段实测样本',
    'codec.h264Video': 'H.264 兼容性测试片段',
    'codec.h265Video': 'H.265 兼容性测试片段',
    'codec.av1Video': 'AV1 兼容性测试片段',
    'codec.h264Hint': '最常用、兼容性最高，适合一般分享。',
    'codec.h265Hint': '通常更节省空间，但旧电脑或播放器未必支持。',
    'codec.av1Hint': '新一代压缩，支持情况取决于浏览器、系统和硬件。',
    'codec.test': '试播 1 秒',
    'codec.stop': '停止',
    'codec.testing': '测试中…',
    'codec.retry': '再试一次',
    'codec.notTested': '未试播',
    'codec.checking': '检查中',
    'codec.likely': '预计支持',
    'codec.maybe': '可能支持',
    'codec.no': '标记不支持',
    'codec.loading': '正在载入片段…',
    'codec.playing': '实际播放成功',
    'codec.decodeError': '无法解码或播放',
    'codec.blocked': '浏览器阻止自动播放，请点击视频播放键',
    'codec.unknown': '未能确认，请点击视频播放键重试',
    'codec.note': '结果仅反映当前浏览器、操作系统和设备，不代表所有播放器的表现。',
    'codecGuide.browser': '浏览器支持',
    'codecGuide.browserHint': '先看系统给出的支持标记。',
    'codecGuide.play': '实际试播',
    'codecGuide.playHint': '点击按钮，验证样本能否解码播放。',
    'codecGuide.choose': '选择编码',
    'codecGuide.chooseHint': '回到压缩工作台设置编码取向。'
,
    'terms.badge': '使用前须知',
    'terms.title': '使用条款与免责声明',
    'terms.updated': '版本 1.0 · 2026-12-01',
    'terms.s1.h': '一、本服务的性质',
    'terms.s1.p': 'SmartPress 为华为 ICT 大赛参赛作品，处于演示与评审阶段，不是商业服务。开发者不承诺可用性、连续性或数据持久性，可能随时调整、暂停或关闭服务，恕不另行通知。',
    'terms.s2.h': '二、上传内容的责任',
    'terms.s2.p': '你须确保对所上传的图片与视频拥有合法权利。请勿上传他人隐私、商业机密、违法或侵权内容。由上传内容引起的任何纠纷与法律责任，由上传者自行承担。',
    'terms.s3.h': '三、文件如何处理',
    'terms.s3.p': '上传的文件仅用于执行压缩与画质量测，不会用于训练模型或对外发布。任务记录默认保留 7 天后自动清理。处理过程会经由华为云服务（ModelArts、MaaS、OBS）完成。',
    'terms.s4.h': '四、无账号体系',
    'terms.s4.p': '本服务不设注册与登录。任务按浏览器会话隔离，仅供本机查看。清除浏览器数据、更换设备或使用隐私模式后，此前提交的任务将无法再访问。',
    'terms.s5.h': '五、结果不构成质量担保',
    'terms.s5.p': '压缩体积与 SSIM／VMAF 分数均为实际编码后的实测值，但实测结果不等于对成片质量的担保。正式交付前请自行核验。',
    'terms.s6.h': '六、免责',
    'terms.s6.p': '在法律允许的最大范围内，开发者不对因使用或无法使用本服务而产生的任何直接或间接损失承担责任，包括但不限于文件损坏、数据丢失、业务中断。',
    'terms.s7.h': '七、条款变更',
    'terms.s7.p': '条款可能随功能调整而更新。更新后你需要重新阅读并同意。',
    'terms.hint': '继续使用即表示你已阅读并同意上述条款。',
    'terms.decline': '不同意',
    'terms.accept': '我已阅读并同意',
    'terms.blockedTitle': '未同意条款，无法使用',
    'terms.blockedBody': '你选择了不同意。本服务在获得同意前不会处理任何文件。',
    'terms.review': '重新阅读条款'
  },
    'zh-TW': {
    'brand.home': 'SmartPress 首頁',
    'header.engineReady': 'CPU 壓縮引擎就緒',
    'header.language': '介面語言',
    'tabs.label': '功能頁面',
    'tabs.compress': '壓縮工作台',
    'tabs.codec': '編碼試播',
    'hero.title': '讓參數有依據，<br><span>讓畫質有驗證。</span>',
    'hero.copy': '上傳圖片或影片，SmartPress 會分析內容、推薦可解釋參數，並透過 FFmpeg 壓縮及 SSIM／VMAF 驗證實際結果。',
    'hero.flowLabel': '處理流程',
    'hero.analyze': '內容分析',
    'hero.recommend': '參數推薦',
    'hero.verify': '壓縮驗證',
    'composer.title': '選擇素材與目標',
    'composer.localDemo': '互動演示',
    'composer.submit': '開始智能壓縮',
    'composer.note': '上傳後直接開始即可。原始檔案不會被覆蓋。',
    'composer.uploading': '正在上傳…',
    'upload.title': '拖放檔案，或點擊選擇',
    'upload.meta': 'JPG / PNG / WebP / MP4 / MOV / MKV / WebM · 最大 250 MB',
    'file.ready': '{size} · 已準備好',
    'file.tooLarge': '檔案超過 250 MB',
    'file.tooLargeHint': '請選擇較小的素材後重試。',
    'goal.legend': '希望如何壓縮？',
    'goal.smallest': '檔案最小',
    'goal.smallestHint': '適合分享，節省流量',
    'goal.balanced': '平衡',
    'goal.balancedHint': '兼顧體積與畫質',
    'goal.quality': '畫質優先',
    'goal.qualityHint': '保留更多原始細節',
    'goal.target': '指定大小',
    'goal.targetHint': '設定上限，自動閉環調整',
    'goal.turbo': '極限壓縮',
    'goal.turboHint': '只壓一次不驗畫質，檔案最小',
    'target.label': '最大檔案大小',
    'target.defaultNote': '僅適用於影片；內部預留 5% 安全空間。',
    'target.imageOnly': '指定大小模式僅支援影片；圖片請改用其他壓縮目標。',
    'target.range': '目標大小必須介於 1 至 250 MB。',
    'target.mustSmaller': '目標大小必須小於原片；原片已經符合指定上限。',
    'codecPick.legend': '用什麼編碼？',
    'codecPick.recommended': '推薦',
    'codecPick.h265Hint': '平衡，兼顧體積與相容',
    'codecPick.h264Hint': '相容性最好，但體積較大',
    'codecPick.av1Hint': '相容性可能較差，但壓縮率最高',
    'codecPick.tryPlay': '即時試播',
    'codecPick.stop': '停止',
    'codecPick.retry': '再試一次',
    'codecPick.notTested': '未試播',
    'codecPick.loading': '載入中…',
    'codecPick.playing': '播放中…',
    'codecPick.ok': '這部裝置可以播放',
    'codecPick.failed': '這部裝置播不到，建議換一個',
    'codecPick.blocked': '瀏覽器攔住了自動播放，請再點一次',
    'codecPick.unknown': '無法判定，請手動確認',
    'codecPick.noteH265': '已選 H.265。先點「即時試播」確認這部裝置能播放，再開始壓縮。',
    'codecPick.noteH264': '已選 H.264。相容性最好，代價是檔案偏大；建議先用「即時試播」確認。',
    'codecPick.noteAV1': '已選 AV1。壓縮率最高但編碼較慢；務必先「即時試播」，舊裝置常常播不到。',
    'codecPick.playedOk': '試播通過，這部裝置可以播放所選編碼。',
    'codecPick.playedFail': '試播失敗：這部裝置播不到所選編碼，請改用 H.264。',
    'codecPick.imageNote': '圖片不使用影片編碼；將按 WebP／JPEG 規則處理。',
    'codecPick.unavailable': '這台伺服器沒有 {codec} 編碼器，請改選其他編碼。',
    'codecPick.checking': '正在檢查可用編碼器…',
    'advanced.title': '進階設定',
    'advanced.subtitle': '一般用戶可略過',
    'advanced.help': '如需指定編碼、降低解像度或切換 AI 分析方式，可在此展開；其餘設定保持預設即可。',
    'resolution.label': '輸出解像度（預設原始）',
    'resolution.original': '保持原始解像度',
    'resolution.1080': '最高 1080p',
    'resolution.720': '最高 720p',
    'resolution.480': '最高 480p',
    'qualityMode.label': '畫質驗證速度',
    'qualityMode.fast': '快速（推薦）',
    'qualityMode.full': '完整（比賽證據）',
    'qualityMode.hint': '快速模式採用較短均勻片段，VMAF 每 2 幀計算；完整模式保留 6 × 30 秒精細驗證。',
    'strategy.label': 'AI 分析與決策方式（預設內容特徵）',
    'strategyPick.recommended': '推薦',
    'strategyPick.aggressive': '激進',
    'strategyPick.featuresDesc': '量 6 項客觀特徵，按固定規則選參數。同一素材的結果每次都一樣。',
    'strategyPick.v4ModelartsDesc': '在 v4 基礎上加內容分類（錄屏／夜景／人像），僅在與實測一致時微調。',
    'strategyPick.modelartsOnlyDesc': '只用內容分類決定參數，刻意不使用實測特徵，用於對照實驗。',
    'strategyPick.modelartsEduDesc': '分類信心不足時再調用 VLM 深析，按需付費；畫質最保守。',
    'strategyPick.eduOnlyDesc': '只讓 VLM 判斷內容類型，參數仍由規則表決定。',
    'strategyPick.aiLedDesc': '由 VLM 直接給出 CRF 與 preset，體積最小，但畫質餘量最窄。',
    'strategyPick.fast': '約 10 秒',
    'strategyPick.slow': '約 18–19 秒',
    'strategyPick.slowest': '約 21 秒',
    'strategyPick.noCloud': '無需雲端',
    'strategyPick.needsModelArts': '需 ModelArts',
    'strategyPick.needsVlm': '需 VLM',
    'strategyPick.needsBoth': '需 ModelArts＋VLM',
    'strategyPick.reproducible': '完全可重現',
    'strategyPick.tightest': '畫質餘量最低',
    'strategy.features': 'v4 內容特徵策略',
    'strategy.eduOnly': '{provider} 語義策略（按需）',
    'strategy.aiLed': '{provider} AI 主導決策',
    'strategy.v4Modelarts': 'v4＋ModelArts 混合策略',
    'strategy.modelartsOnly': 'ModelArts-only 語義策略',
    'strategy.modelartsEdu': 'ModelArts＋{provider} 深度分析',
    'strategy.checking': '正在檢查 ModelArts 服務狀態…',
    'strategy.both': '已配置 · {model}＋{provider} 按需分析',
    'strategy.modelarts': '已配置 · {model}；{provider} 未配置',
    'strategy.edu': '{provider} 已配置；ModelArts 未配置，可使用 VLM 語義、AI 主導決策或 v4 策略。',
    'strategy.neither': '未配置 ModelArts／VLM；請先使用 v4 策略。',
    'strategy.unavailable': '無法確認 ModelArts／VLM 狀態；請先使用 v4 策略。',
    'deep.label': '強制 AI 深度分析',
    'deep.hint': '僅適用於 VLM 深度分析策略；低置信度時會自動觸發，勾選後每次都會調用。',
    'job.newTask': '新建任務',
    'job.cancel': '取消任務',
    'job.selectionLabel': '本次任務參數',
    'job.progress': '任務進度',
    'job.confirmNew': '目前任務仍在處理。新建任務將取消目前任務，是否繼續？',
    'summary.file': '素材',
    'summary.goal': '目標',
    'summary.codec': '編碼',
    'summary.resolution': '解像度',
    'summary.strategy': '分析方式',
    'summary.quality': '驗證',
    'status.queued': '排隊中',
    'status.analyzing': '分析中',
    'status.inferencing': '推理中',
    'status.recommending': '推薦中',
    'status.encoding': '壓縮中',
    'status.verifying': '驗證中',
    'status.refining': '重編中',
    'status.completed': '已完成',
    'status.failed': '失敗',
    'status.cancelled': '已取消',
    'progress.queued': '任務已排隊，正在等待處理…',
    'progress.analyzing': '正在讀取媒體並分析內容特徵…',
    'progress.inferencing': '正在調用 AI 服務識別畫面語義…',
    'progress.recommending': '正在根據內容與目標生成參數…',
    'progress.encoding': 'FFmpeg 正在使用 CPU 執行壓縮…',
    'progress.verifying': '正在核對檔案大小、SSIM 與 VMAF…',
    'progress.refining': '正在根據驗證結果進行閉環重編…',
    'progress.completed': '壓縮與驗證已完成，可以下載結果。',
    'progress.failed': '任務未能完成，請查看錯誤資訊。',
    'progress.cancelled': '任務已取消。',
    'stage.analyzing': '媒體分析',
    'stage.inferencing': 'AI 語義推理',
    'stage.recommending': '參數推薦',
    'stage.encoding': 'CPU 壓縮',
    'stage.verifying': '畫質驗證',
    'stage.refining': '閉環重編',
    'result.kicker': '壓縮完成',
    'result.reductionLabel': '檔案體積減少',
    'result.sizeChangeLabel': '檔案大小變化',
    'result.before': '原始大小',
    'result.after': '壓縮後大小',
    'result.saved': '節省空間',
    'result.download': '下載壓縮檔案',
    'analysis.title': '內容指紋',
    'semantic.title': '語義識別',
    'edu.title': 'AI 深度分析',
    'recommendation.title': '參數詳情',
    'explanation.title': 'AI 解釋與驗證依據',
    'explanation.subtitle': '規則式解釋 · 非 LLM 自由生成',
    'evidence.parameter': '參數證據',
    'evidence.semantic': '語義風險',
    'evidence.features': '實測特徵',
    'evidence.verification': '畫質驗證',
    'comparison.title': '原始與壓縮結果對照',
    'comparison.subtitle': '可直接預覽',
    'comparison.original': '原始',
    'comparison.compressed': 'AI 壓縮',
    'principle.content': '內容感知',
    'principle.contentHint': '不同片段，採用不同壓縮策略。',
    'principle.reason': '理由透明',
    'principle.reasonHint': '每個參數都能說明依據。',
    'principle.verify': '結果可驗證',
    'principle.verifyHint': '用 SSIM／VMAF 檢查，未達標自動重編。',
    'feature.motion': '運動幅度',
    'feature.complexity': '紋理複雜度',
    'feature.textRisk': '文字／邊緣風險',
    'feature.darkRatio': '暗部比例',
    'feature.noise': '顆粒噪聲',
    'feature.sceneCutRatio': '場景切換比例',
    'attribute.textDetail': '文字密度',
    'attribute.fineTexture': '細緻紋理',
    'attribute.motion': '運動強度',
    'attribute.cameraShake': '鏡頭晃動',
    'attribute.sceneCuts': '場景切換',
    'attribute.flicker': '閃爍風險',
    'attribute.darkGradients': '暗部漸變',
    'attribute.noiseGrain': '噪點／顆粒',
    'attribute.faces': '人物數量',
    'attribute.crowd': '人群密度',
    'attribute.foliage': '植被細節',
    'attribute.water': '水面細節',
    'attribute.screenContent': '螢幕內容類型',
    'attribute.bandingRisk': '色帶風險',
    'attribute.blockingRisk': '方塊風險',
    'value.unknown': '未知',
    'value.none': '無',
    'value.low': '低',
    'value.moderate': '中',
    'value.high': '高',
    'value.few': '少量',
    'value.many': '多',
    'value.slides': '簡報',
    'value.code': '程式碼',
    'value.ui': '操作介面',
    'value.document': '文件',
    'value.video': '影片內容',
    'value.yes': '是',
    'value.no': '否',
    'model.scenario': '語義類別',
    'model.confidence': '模型置信度',
    'model.agreement': '抽樣幀一致度',
    'model.frameCount': '推理幀數',
    'model.extraction': '幀抽取時間',
    'model.inference': '{provider} 推理時間',
    'model.id': 'Model ID',
    'model.serviceId': 'Service ID',
    'model.notSpecified': '未標註',
    'provider.modelarts': 'Huawei ModelArts',
    'provider.localMock': '本地模擬 · 非華為雲實驗',
    'provider.external': '外部多模態 AI · 實驗性',
    'provider.fullSampling': '全片抽樣',
    'provenance.prior': '七類先驗推導（非獨立觀測）',
    'provenance.provider': 'Provider 結構化觀測',
    'provenance.legacy': '舊版七類語義結果；未包含結構化屬性。',
    'provenance.rules': '數值參數由規則引擎決定',
    'provenance.aiDecision': 'AI 提出數值決策 · 白名單與範圍校驗',
    'edu.completed': '已完成',
    'edu.skipped': '未觸發',
    'edu.unavailable': '未配置',
    'edu.fallback': '已回退',
    'edu.cancelled': '已取消',
    'edu.defaultSummary': 'VLM 已完成額外語義分析。',
    'edu.noResult': '沒有額外 VLM 結果。',
    'edu.provenance': '{provider} · {model}{frames}{confidence} · 僅提供語義屬性，壓縮參數仍由規則引擎決定',
    'edu.provenanceAiLed': '{provider} · {model}{frames}{confidence} · AI 主導數值決策，已通過安全校驗',
    'edu.provenanceAiLedFallback': '{provider} · {model}{frames}{confidence} · AI 決策未通過安全校驗，已回退：{reason}',
    'edu.skippedNote': '為控制 API 成本，本次未調用 VLM；沿用 ModelArts 語義結果。',
    'edu.fallbackNote': 'VLM 沒有可用結果；本次沿用 ModelArts 語義結果，壓縮流程不會中斷。',
    'recommend.codec': '影片編碼器',
    'recommend.target': '最大目標大小',
    'recommend.rateControl': '碼率控制模式',
    'recommend.bitrate': '影片平均碼率',
    'recommend.maxrate': '影片峰值碼率',
    'recommend.crf': '畫質／體積平衡',
    'recommend.preset': '編碼速度預設',
    'recommend.resolution': '輸出解像度',
    'recommend.audio': '音訊碼率',
    'recommend.noAudio': '無音軌',
    'recommend.pixelFormat': '像素格式',
    'recommend.format': '圖片格式',
    'recommend.quality': '品質參數',
    'recommend.method': '編碼努力程度',
    'recommend.original': '原始',
    'recommend.twoPass': 'Two-pass ABR',
    'recommend.singlePassVbv': '單次 ABR＋VBV',
    'recommend.singlePass': '單次 ABR（核對實際大小）',
    'basis.codecPolicy': '編碼策略',
    'basis.sizeBudget': '大小預算',
    'basis.ruleEngine': '規則引擎',
    'basis.aiDecision': 'AI 決策（已校驗）',
    'basis.sizeLoop': '大小閉環',
    'basis.qualityLoop': '畫質閉環',
    'basis.userMetadata': '用戶設定與元數據',
    'evidence.noRisks': '沒有額外語義風險。',
    'evidence.noFeatures': '沒有可用實測特徵。',
    'evidence.noFeaturesEdu': '{provider}-only 刻意不使用 v4 實測特徵。',
    'evidence.noFeaturesAiLed': 'AI 主導決策策略不使用 v4 實測特徵，以保持決策路徑獨立。',
    'evidence.noFeaturesHybrid': 'ModelArts＋{provider} 策略刻意不使用 v4 實測特徵。',
    'evidence.noFeaturesModelarts': 'ModelArts-only 刻意不使用 v4 實測特徵。',
    'evidence.noVerification': '沒有可用畫質驗證結果。',
    'evidence.pass': '通過',
    'evidence.fail': '未通過',
    'evidence.vmafDisabled': 'VMAF 未啟用',
    'evidence.vmafNotMeasured': 'VMAF 未測量',
    'evidence.refinedYes': '是（{attempts} 次編碼）',
    'evidence.refinedNo': '否',
    'evidence.samplingLong': '長片{mode}驗證：{segments} 段均勻抽樣，覆蓋 {coverage}%，按段長加權{subsample}。',
    'evidence.samplingFull': '{mode}畫質驗證：全片測量{subsample}。',
    'evidence.subsample': '；VMAF 每 {frames} 幀取樣',
    'summary.generated': '以「{goal}」為目標，實際執行 {parameters}；依據 {semantics}。{verification}',
    'summary.verificationPassed': '壓縮結果已通過可用畫質指標。',
    'summary.verificationFailed': '壓縮結果仍未完全達到畫質目標。',
    'summary.verificationMissing': '沒有可用畫質驗證結果。',
    'summary.sizePassed': '檔案大小已達到 {size} MB 目標。',
    'summary.sizeFailed': '檔案大小未達到 {size} MB 目標。',
    'summary.semanticPrior': '語義「{label}」提供類別先驗風險',
    'summary.semanticObserved': '語義「{label}」提供結構化內容觀測',
    'summary.features': 'v4 實測內容特徵',
    'limitation.prior': '目前七類 ModelArts 分類器只返回頂層語義；多標籤風險由類別先驗推導，不能視為獨立影像測量。',
    'limitation.edu': 'AI 深度語義分析由 VLM 提供；CRF、碼率及編碼參數仍由規則引擎決定。',
    'limitation.aiLed': 'AI 主導決策由 VLM 提供；數值經過白名單與範圍校驗，CPU／FFmpeg 只負責執行，畫質閉環仍可自動重編一次。',
    'limitation.aiLedFallback': 'AI 決策未通過安全校驗，已回退到語義規則策略：{reason}',
    'limitation.eduFallback': 'VLM 深度分析未完成，已沿用 ModelArts 結果：{reason}',
    'limitation.semanticOnly': '此語義策略刻意不使用 v4 紋理、運動或暗部特徵，以維持語義推薦路徑的獨立性。',
    'limitation.av1': 'AV1 CPU 編碼時間通常較長，舊裝置或播放器未必支援；下載前請確認目標播放環境。',
    'limitation.analysisSampling': '長片內容分析使用 {count} 個均勻時間點抽幀，降低只分析片頭的偏差。',
    'limitation.qualitySampling': '長片{mode}畫質以 {segments} 段均勻抽樣、按段長加權驗證，目前覆蓋 {coverage}%，並非全片逐幀測量{subsample}。',
    'limitation.fastVmaf': '快速驗證的 VMAF 每 {frames} 幀取樣，以縮短處理時間；SSIM 仍測量全片。',
    'limitation.size': '兩次編碼後仍未達到指定檔案大小；可提高目標或降低解像度。',
    'limitation.quality': '畫質仍未達標；現有閉環最多重編一次。',
    'limitation.vmaf': 'VMAF 未達標；現有閉環最多重編一次。',
    'limitation.rules': '解釋由規則引擎根據實際參數與證據生成，未使用外部 LLM 改寫數值。',
    'metric.original': '原始大小',
    'metric.compressed': '壓縮後大小',
    'metric.reduction': '檔案縮減',
    'metric.targetIs': '門檻 {v}',
    'metric.pass': '已達標',
    'metric.fail': '未達標',
    'ssim.tierExcellent': '優秀，肉眼無法分辨',
    'ssim.tierGood': '良好，仔細對比才看得出',
    'ssim.tierFair': '尚可，放大能看出差異',
    'ssim.tierPoor': '一般，正常觀看能察覺',
    'ssim.tierBad': '較差，明顯失真',
    'vmaf.tierExcellent': '優秀，肉眼無差異',
    'vmaf.tierGood': '良好，一般人看不出',
    'vmaf.tierFair': '尚可，能看到輕微壓縮痕跡',
    'vmaf.tierPoor': '一般，暗部色帶或邊緣發虛',
    'vmaf.tierBad': '較差，明顯糊或塊狀',
    'metric.ssim': 'SSIM',
    'metric.vmaf': 'VMAF',
    'metric.coverage': '畫質抽樣覆蓋 · {segments} 段',
    'metric.encodingTime': '編碼時間',
    'metric.totalTime': '總耗時 {time}',
    'metric.targetPassed': '已達標',
    'metric.targetFailed': '未達標',
    'loop.qualityTitle': '閉環畫質調整',
    'loop.sizeTitle': '閉環大小調整',
    'loop.attempts': '{count} 次編碼',
    'loop.sizeAttempts': '{count} 次編碼 · {status}',
    'loop.met': '已達標',
    'loop.notMet': '未達標',
    'loop.crf': 'CRF 自動調整',
    'loop.ssim': 'SSIM 前 → 後',
    'loop.vmaf': 'VMAF 前 → 後',
    'loop.size': '檔案大小前 → 後',
    'loop.encodingTime': '編碼合計',
    'loop.status': '閉環狀態',
    'loop.refined': '已重編',
    'loop.passed': '通過',
    'loop.bitrate': '影片碼率前 → 後',
    'loop.target': '目標大小',
    'loop.qualityPassed': '大小／畫質通過',
    'loop.sizeOnly': '大小通過 · 畫質未達',
    'loop.sizeFailed': '大小未達',
    'common.seconds': '{value} 秒',
    'common.minutes': '{minutes} 分 {seconds} 秒',
    'common.frames': '{count} 幀',
    'common.confidence': '置信度 {value}%',
    'common.na': 'N/A',
    'codec.title': '先試播，再確認裝置支援。',
    'codec.intro': 'SmartPress 會讀取瀏覽器的編碼支援情況，再讓你親手試播。瀏覽器回報僅供參考，實際能否解碼和播放才是最終依據。',
    'codec.labTitle': '瀏覽器編碼試播實驗室',
    'codec.samples': '3 段實測樣本',
    'codec.h264Video': 'H.264 相容性測試片段',
    'codec.h265Video': 'H.265 相容性測試片段',
    'codec.av1Video': 'AV1 相容性測試片段',
    'codec.h264Hint': '最常用、相容性最高，適合一般分享。',
    'codec.h265Hint': '通常更節省空間，但舊電腦或播放器未必支援。',
    'codec.av1Hint': '新一代壓縮，支援情況取決於瀏覽器、系統和硬體。',
    'codec.test': '試播 1 秒',
    'codec.stop': '停止',
    'codec.testing': '測試中…',
    'codec.retry': '再試一次',
    'codec.notTested': '未試播',
    'codec.checking': '檢查中',
    'codec.likely': '預計支援',
    'codec.maybe': '可能支援',
    'codec.no': '標記不支援',
    'codec.loading': '正在載入片段…',
    'codec.playing': '實際播放成功',
    'codec.decodeError': '無法解碼或播放',
    'codec.blocked': '瀏覽器阻止自動播放，請點擊影片播放鍵',
    'codec.unknown': '未能確認，請點擊影片播放鍵重試',
    'codec.note': '結果僅反映目前瀏覽器、作業系統和裝置，不代表所有播放器的表現。',
    'codecGuide.browser': '瀏覽器支援',
    'codecGuide.browserHint': '先看系統給出的支援標記。',
    'codecGuide.play': '實際試播',
    'codecGuide.playHint': '點擊按鈕，驗證樣本能否解碼播放。',
    'codecGuide.choose': '選擇編碼',
    'codecGuide.chooseHint': '回到壓縮工作台設定編碼取向。',
    'terms.badge': '使用前須知',
    'terms.title': '使用條款與免責聲明',
    'terms.updated': '版本 1.0 · 2026-12-01',
    'terms.s1.h': '一、本服務的性質',
    'terms.s1.p': 'SmartPress 為華為 ICT 大賽參賽作品，處於演示與評審階段，不是商業服務。開發者不承諾可用性、連續性或資料持久性，可能隨時調整、暫停或關閉服務，恕不另行通知。',
    'terms.s2.h': '二、上傳內容的責任',
    'terms.s2.p': '你須確保對所上傳的圖片與影片擁有合法權利。請勿上傳他人隱私、商業機密、違法或侵權內容。由上传內容引起的任何糾紛與法律責任，由上传者自行承擔。',
    'terms.s3.h': '三、檔案如何處理',
    'terms.s3.p': '上傳的檔案僅用於執行壓縮與畫質量測，不會用於訓練模型或對外發布。任務記錄預設保留 7 天後自動清理。處理過程會經由華為雲服務（ModelArts、MaaS、OBS）完成。',
    'terms.s4.h': '四、無帳號體系',
    'terms.s4.p': '本服務不設註冊與登入。任務依瀏覽器工作階段隔離，僅供本機檢視。清除瀏覽器資料、更換裝置或使用隱私模式後，此前提交的任務將無法再存取。',
    'terms.s5.h': '五、結果不構成品質保證',
    'terms.s5.p': '壓縮體積與 SSIM／VMAF 分數均為實際編碼後的實測值，但實測結果不等於對成片品質的保證。正式交付前請自行核驗。',
    'terms.s6.h': '六、免責',
    'terms.s6.p': '在法律允許的最大範圍內，開發者不對因使用或無法使用本服務而產生的任何直接或間接損失承擔責任，包括但不限於檔案損毀、資料遺失、業務中斷。',
    'terms.s7.h': '七、條款變更',
    'terms.s7.p': '條款可能隨功能調整而更新。更新後你需要重新閱讀並同意。',
    'terms.hint': '繼續使用即表示你已閱讀並同意上述條款。',
    'terms.decline': '不同意',
    'terms.accept': '我已閱讀並同意',
    'terms.blockedTitle': '未同意條款，無法使用',
    'terms.blockedBody': '你選擇了不同意。本服務在獲得同意前不會處理任何檔案。',
    'terms.review': '重新閱讀條款'
  },
  en: {
    'brand.home': 'SmartPress home',
    'header.engineReady': 'CPU compression engine ready',
    'header.language': 'Interface language',
    'tabs.label': 'Workspace views',
    'tabs.compress': 'Compression workspace',
    'tabs.codec': 'Codec playback lab',
    'hero.title': 'Evidence-based settings.<br><span>Verified visual quality.</span>',
    'hero.copy': 'Upload an image or video. SmartPress analyzes the content, recommends explainable settings, then compresses with FFmpeg and verifies the result using SSIM and VMAF.',
    'hero.flowLabel': 'Processing flow',
    'hero.analyze': 'Content analysis',
    'hero.recommend': 'Recommendation',
    'hero.verify': 'Verification',
    'composer.title': 'Choose media and goal',
    'composer.localDemo': 'INTERACTIVE DEMO',
    'composer.submit': 'Start smart compression',
    'composer.note': 'Upload and start. Your original file is never overwritten.',
    'composer.uploading': 'Uploading…',
    'upload.title': 'Drop a file here, or click to choose',
    'upload.meta': 'JPG / PNG / WebP / MP4 / MOV / MKV / WebM · Up to 250 MB',
    'file.ready': '{size} · Ready',
    'file.tooLarge': 'File exceeds 250 MB',
    'file.tooLargeHint': 'Please choose a smaller file and try again.',
    'goal.legend': 'How would you like to compress?',
    'goal.smallest': 'Smallest file',
    'goal.smallestHint': 'For sharing and lower data usage',
    'goal.balanced': 'Balanced',
    'goal.balancedHint': 'A practical size-quality trade-off',
    'goal.quality': 'Quality first',
    'goal.qualityHint': 'Preserve more original detail',
    'goal.target': 'Target size',
    'goal.targetHint': 'Set a limit with closed-loop tuning',
    'goal.turbo': 'Extreme',
    'goal.turboHint': 'One pass, no quality check, smallest file',
    'target.label': 'Maximum file size',
    'target.defaultNote': 'Video only. A 5% safety margin is reserved internally.',
    'target.imageOnly': 'Target-size mode supports video only. Choose another goal for images.',
    'target.range': 'Target size must be between 1 and 250 MB.',
    'target.mustSmaller': 'The target must be smaller than the original file.',
    'codecPick.legend': 'Which codec?',
    'codecPick.recommended': 'Recommended',
    'codecPick.h265Hint': '30-50% smaller than H.264 at the same quality. Good for archiving.',
    'codecPick.h264Hint': 'Plays anywhere; larger files.',
    'codecPick.av1Hint': 'Best compression, slowest encode, older devices may fail.',
    'codecPick.tryPlay': 'Test playback',
    'codecPick.stop': 'Stop',
    'codecPick.retry': 'Try again',
    'codecPick.notTested': 'Not tested',
    'codecPick.loading': 'Loading...',
    'codecPick.playing': 'Playing...',
    'codecPick.ok': 'This device can play it',
    'codecPick.failed': 'This device cannot play it',
    'codecPick.blocked': 'Autoplay blocked - tap again',
    'codecPick.unknown': 'Could not determine; check manually',
    'codecPick.noteH265': 'H.265 selected. Tap "Test playback" to confirm this device can play it.',
    'codecPick.noteH264': 'H.264 selected. Maximum compatibility, larger files.',
    'codecPick.noteAV1': 'AV1 selected. Best compression but slow; older devices often fail.',
    'codecPick.playedOk': 'Playback works - this device supports the selected codec.',
    'codecPick.playedFail': 'Playback failed - this device cannot decode the selected codec. Use H.264.',
    'codecPick.imageNote': 'Video codecs do not apply to images; WebP / JPEG rules are used.',
    'codecPick.unavailable': 'This server has no {codec} encoder. Choose another codec.',
    'codecPick.checking': 'Checking available encoders...',
    'advanced.title': 'Advanced settings',
    'advanced.subtitle': 'Optional for most users',
    'advanced.help': 'Expand to choose a codec, lower the resolution, or change the AI strategy. Defaults work well for most users.',
    'resolution.label': 'Output resolution (original by default)',
    'resolution.original': 'Keep original resolution',
    'resolution.1080': 'Up to 1080p',
    'resolution.720': 'Up to 720p',
    'resolution.480': 'Up to 480p',
    'qualityMode.label': 'Quality verification speed',
    'qualityMode.fast': 'Fast (recommended)',
    'qualityMode.full': 'Full (competition evidence)',
    'qualityMode.hint': 'Fast uses shorter uniform samples and VMAF every second frame. Full keeps up to 6 × 30-second detailed verification.',
    'strategy.label': 'AI analysis and decision mode (content features by default)',
    'strategyPick.recommended': 'Recommended',
    'strategyPick.aggressive': 'Aggressive',
    'strategyPick.featuresDesc': 'Measures six objective features and picks parameters by fixed rules. Same input, same output, every time.',
    'strategyPick.v4ModelartsDesc': 'Adds content classification (screen, night, portrait) on top of v4, adjusting only when it agrees with measurements.',
    'strategyPick.modelartsOnlyDesc': 'Uses content classification alone, deliberately ignoring measured features. A control condition.',
    'strategyPick.modelartsEduDesc': 'Calls the VLM only when classification confidence is low. Most conservative on quality.',
    'strategyPick.eduOnlyDesc': 'The VLM names the content type; the rule table still decides the parameters.',
    'strategyPick.aiLedDesc': 'The VLM returns CRF and preset directly. Smallest files, narrowest quality margin.',
    'strategyPick.fast': '~10 s',
    'strategyPick.slow': '~18-19 s',
    'strategyPick.slowest': '~21 s',
    'strategyPick.noCloud': 'No cloud',
    'strategyPick.needsModelArts': 'Needs ModelArts',
    'strategyPick.needsVlm': 'Needs VLM',
    'strategyPick.needsBoth': 'ModelArts + VLM',
    'strategyPick.reproducible': 'Reproducible',
    'strategyPick.tightest': 'Tightest margin',
    'strategy.features': 'v4 content-feature strategy',
    'strategy.eduOnly': '{provider} semantic strategy (on demand)',
    'strategy.aiLed': '{provider} AI-led decision mode',
    'strategy.v4Modelarts': 'v4 + ModelArts hybrid strategy',
    'strategy.modelartsOnly': 'ModelArts-only semantic strategy',
    'strategy.modelartsEdu': 'ModelArts + {provider} deep analysis',
    'strategy.checking': 'Checking ModelArts service status…',
    'strategy.both': 'Configured · {model} + on-demand {provider} analysis',
    'strategy.modelarts': 'Configured · {model}; {provider} is not configured',
    'strategy.edu': '{provider} is configured; ModelArts is not. VLM semantics, AI-led decisions, or v4 can be used.',
    'strategy.neither': 'ModelArts / VLM are not configured. Please use the v4 strategy.',
    'strategy.unavailable': 'Unable to confirm ModelArts / VLM status. Please use the v4 strategy.',
    'deep.label': 'Force AI deep analysis',
    'deep.hint': 'For VLM deep-analysis strategies only. Low confidence triggers it automatically; checking this box calls it every time.',
    'job.newTask': 'New task',
    'job.cancel': 'Cancel task',
    'job.selectionLabel': 'Settings for this task',
    'job.progress': 'Task progress',
    'job.confirmNew': 'The current task is still running. Starting a new task will cancel it. Continue?',
    'summary.file': 'Media',
    'summary.goal': 'Goal',
    'summary.codec': 'Codec',
    'summary.resolution': 'Resolution',
    'summary.strategy': 'AI strategy',
    'summary.quality': 'Verification',
    'status.queued': 'Queued',
    'status.analyzing': 'Analyzing',
    'status.inferencing': 'Inferencing',
    'status.recommending': 'Recommending',
    'status.encoding': 'Encoding',
    'status.verifying': 'Verifying',
    'status.refining': 'Refining',
    'status.completed': 'Completed',
    'status.failed': 'Failed',
    'status.cancelled': 'Cancelled',
    'progress.queued': 'Queued and waiting for processing…',
    'progress.analyzing': 'Reading the media and analyzing content features…',
    'progress.inferencing': 'Calling AI services to identify visual semantics…',
    'progress.recommending': 'Generating settings from the content and goal…',
    'progress.encoding': 'FFmpeg is compressing with the CPU…',
    'progress.verifying': 'Checking file size, SSIM, and VMAF…',
    'progress.refining': 'Applying closed-loop adjustments from the verification result…',
    'progress.completed': 'Compression and verification are complete. The result is ready to download.',
    'progress.failed': 'The task could not be completed. See the error details.',
    'progress.cancelled': 'The task has been cancelled.',
    'stage.analyzing': 'Media analysis',
    'stage.inferencing': 'AI inference',
    'stage.recommending': 'Recommendation',
    'stage.encoding': 'CPU encoding',
    'stage.verifying': 'Quality check',
    'stage.refining': 'Closed-loop retry',
    'result.kicker': 'Compression complete',
    'result.reductionLabel': 'smaller file',
    'result.sizeChangeLabel': 'File size change',
    'result.before': 'Original size',
    'result.after': 'Compressed size',
    'result.saved': 'Space saved',
    'result.download': 'Download compressed file',
    'analysis.title': 'Content fingerprint',
    'semantic.title': 'Semantic recognition',
    'edu.title': 'AI deep analysis',
    'recommendation.title': 'Parameter details',
    'explanation.title': 'AI explanation and evidence',
    'explanation.subtitle': 'Rule-based explanation · Not free-form LLM output',
    'evidence.parameter': 'Parameter evidence',
    'evidence.semantic': 'Semantic risks',
    'evidence.features': 'Measured features',
    'evidence.verification': 'Quality verification',
    'comparison.title': 'Original and compressed preview',
    'comparison.subtitle': 'Interactive preview',
    'comparison.original': 'Original',
    'comparison.compressed': 'AI compressed',
    'principle.content': 'Content aware',
    'principle.contentHint': 'Different clips use different compression strategies.',
    'principle.reason': 'Explainable',
    'principle.reasonHint': 'Every setting has a stated rationale.',
    'principle.verify': 'Verifiable',
    'principle.verifyHint': 'SSIM / VMAF checks trigger automatic retries when needed.',
    'feature.motion': 'Motion intensity',
    'feature.complexity': 'Texture complexity',
    'feature.textRisk': 'Text / edge risk',
    'feature.darkRatio': 'Dark-area ratio',
    'feature.noise': 'Grain / noise',
    'feature.sceneCutRatio': 'Scene-cut ratio',
    'attribute.textDetail': 'Text density',
    'attribute.fineTexture': 'Fine texture',
    'attribute.motion': 'Motion strength',
    'attribute.cameraShake': 'Camera shake',
    'attribute.sceneCuts': 'Scene cuts',
    'attribute.flicker': 'Flicker risk',
    'attribute.darkGradients': 'Dark gradients',
    'attribute.noiseGrain': 'Noise / grain',
    'attribute.faces': 'Number of people',
    'attribute.crowd': 'Crowd density',
    'attribute.foliage': 'Foliage detail',
    'attribute.water': 'Water detail',
    'attribute.screenContent': 'Screen content type',
    'attribute.bandingRisk': 'Banding risk',
    'attribute.blockingRisk': 'Blocking risk',
    'value.unknown': 'Unknown',
    'value.none': 'None',
    'value.low': 'Low',
    'value.moderate': 'Moderate',
    'value.high': 'High',
    'value.few': 'Few',
    'value.many': 'Many',
    'value.slides': 'Slides',
    'value.code': 'Code',
    'value.ui': 'UI',
    'value.document': 'Document',
    'value.video': 'Video content',
    'value.yes': 'Yes',
    'value.no': 'No',
    'model.scenario': 'Semantic class',
    'model.confidence': 'Model confidence',
    'model.agreement': 'Frame agreement',
    'model.frameCount': 'Inferred frames',
    'model.extraction': 'Frame extraction time',
    'model.inference': '{provider} inference time',
    'model.id': 'Model ID',
    'model.serviceId': 'Service ID',
    'model.notSpecified': 'Not specified',
    'provider.modelarts': 'Huawei ModelArts',
    'provider.localMock': 'Local mock · Not a Huawei Cloud experiment',
    'provider.external': 'External multimodal AI · Experimental',
    'provider.fullSampling': 'Full-video sampling',
    'provenance.prior': 'Seven-class prior inference (not an independent observation)',
    'provenance.provider': 'Provider structured observation',
    'provenance.legacy': 'Legacy seven-class result; no structured attributes.',
    'provenance.rules': 'Numeric settings are determined by the rule engine',
    'provenance.aiDecision': 'AI-proposed numeric decision · allowlist and bounds validated',
    'edu.completed': 'Completed',
    'edu.skipped': 'Not triggered',
    'edu.unavailable': 'Not configured',
    'edu.fallback': 'Fallback used',
    'edu.cancelled': 'Cancelled',
    'edu.defaultSummary': 'VLM completed additional semantic analysis.',
    'edu.noResult': 'No additional VLM result is available.',
    'edu.provenance': '{provider} · {model}{frames}{confidence} · Semantic attributes only; compression settings remain rule-based',
    'edu.provenanceAiLed': '{provider} · {model}{frames}{confidence} · AI led the numeric decision; safety validation passed',
    'edu.provenanceAiLedFallback': '{provider} · {model}{frames}{confidence} · AI decision failed safety validation and fell back: {reason}',
    'edu.skippedNote': 'VLM was not called to control API cost. ModelArts semantics were reused.',
    'edu.fallbackNote': 'No usable VLM result was available. ModelArts semantics were reused and compression continued.',
    'recommend.codec': 'Video encoder',
    'recommend.target': 'Maximum target size',
    'recommend.rateControl': 'Rate-control mode',
    'recommend.bitrate': 'Average video bitrate',
    'recommend.maxrate': 'Peak video bitrate',
    'recommend.crf': 'Quality / size balance',
    'recommend.preset': 'Encoding speed preset',
    'recommend.resolution': 'Output resolution',
    'recommend.audio': 'Audio bitrate',
    'recommend.noAudio': 'No audio track',
    'recommend.pixelFormat': 'Pixel format',
    'recommend.format': 'Image format',
    'recommend.quality': 'Quality setting',
    'recommend.method': 'Encoding effort',
    'recommend.original': 'Original',
    'recommend.twoPass': 'Two-pass ABR',
    'recommend.singlePassVbv': 'Single-pass ABR + VBV',
    'recommend.singlePass': 'Single-pass ABR (actual size checked)',
    'basis.codecPolicy': 'Codec policy',
    'basis.sizeBudget': 'Size budget',
    'basis.ruleEngine': 'Rule engine',
    'basis.aiDecision': 'AI decision (validated)',
    'basis.sizeLoop': 'Size closed loop',
    'basis.qualityLoop': 'Quality closed loop',
    'basis.userMetadata': 'User settings and metadata',
    'evidence.noRisks': 'No additional semantic risks.',
    'evidence.noFeatures': 'No measured features are available.',
    'evidence.noFeaturesEdu': '{provider}-only deliberately does not use v4 measured features.',
    'evidence.noFeaturesAiLed': 'AI-led decision mode does not use v4 measured features, keeping the decision path independent.',
    'evidence.noFeaturesHybrid': 'ModelArts + {provider} deliberately does not use v4 measured features.',
    'evidence.noFeaturesModelarts': 'ModelArts-only deliberately does not use v4 measured features.',
    'evidence.noVerification': 'No usable quality verification is available.',
    'evidence.pass': 'Passed',
    'evidence.fail': 'Failed',
    'evidence.vmafDisabled': 'VMAF is disabled',
    'evidence.vmafNotMeasured': 'VMAF was not measured',
    'evidence.refinedYes': 'Yes ({attempts} encoding passes)',
    'evidence.refinedNo': 'No',
    'evidence.samplingLong': 'Long-video {mode} verification: {segments} uniform segments, {coverage}% coverage, duration-weighted{subsample}.',
    'evidence.samplingFull': '{mode} quality verification: full video{subsample}.',
    'evidence.subsample': '; VMAF sampled every {frames} frames',
    'summary.generated': 'Goal: {goal}. Applied settings: {parameters}. Basis: {semantics}. {verification}',
    'summary.verificationPassed': 'The result passed the available quality thresholds.',
    'summary.verificationFailed': 'The result did not fully meet the quality target.',
    'summary.verificationMissing': 'No usable quality verification is available.',
    'summary.sizePassed': 'The file meets the {size} MB target.',
    'summary.sizeFailed': 'The file does not meet the {size} MB target.',
    'summary.semanticPrior': 'Semantic class “{label}” supplies prior risk information',
    'summary.semanticObserved': 'Semantic class “{label}” supplies structured content observations',
    'summary.features': 'v4 measured content features',
    'limitation.prior': 'The seven-class ModelArts classifier returns only top-level semantics. Multi-label risks are derived from class priors and are not independent image measurements.',
    'limitation.edu': 'VLM provides deep semantic analysis. CRF, bitrate, and encoding settings remain rule-based.',
    'limitation.aiLed': 'VLM led the numeric decision. Values were allowlist- and bounds-validated; CPU/FFmpeg only executes them, and the quality loop may still re-encode once.',
    'limitation.aiLedFallback': 'The AI decision failed safety validation and fell back to the semantic rule policy: {reason}',
    'limitation.eduFallback': 'VLM deep analysis did not complete. ModelArts results were reused: {reason}',
    'limitation.semanticOnly': 'This semantic strategy deliberately omits v4 texture, motion, and dark-area features to keep the semantic recommendation path independent.',
    'limitation.av1': 'AV1 CPU encoding is usually slower and older devices may not support playback. Confirm the target playback environment before downloading.',
    'limitation.analysisSampling': 'Long-video analysis uses {count} uniform timestamps to reduce bias toward the beginning of the clip.',
    'limitation.qualitySampling': 'Long-video {mode} quality uses {segments} uniform, duration-weighted segments covering {coverage}%. It is not a full-frame measurement of the entire video{subsample}.',
    'limitation.fastVmaf': 'Fast verification samples VMAF every {frames} frames to reduce processing time. SSIM is still measured across the full video.',
    'limitation.size': 'The file still exceeds the requested target after two encoding passes. Increase the target or lower the resolution.',
    'limitation.quality': 'Quality remains below target. The current closed loop retries at most once.',
    'limitation.vmaf': 'VMAF remains below target. The current closed loop retries at most once.',
    'limitation.rules': 'The explanation is generated from actual settings and evidence by the rule engine. No external LLM rewrites numeric values.',
    'metric.original': 'Original size',
    'metric.compressed': 'Compressed size',
    'metric.reduction': 'File reduction',
    'metric.targetIs': 'gate {v}',
    'metric.pass': 'passed',
    'metric.fail': 'below gate',
    'ssim.tierExcellent': 'excellent, indistinguishable',
    'ssim.tierGood': 'good, only visible side by side',
    'ssim.tierFair': 'fair, visible when zoomed',
    'ssim.tierPoor': 'mediocre, noticeable in normal viewing',
    'ssim.tierBad': 'poor, clearly distorted',
    'vmaf.tierExcellent': 'excellent, no visible difference',
    'vmaf.tierGood': 'good, most viewers cannot tell',
    'vmaf.tierFair': 'fair, mild compression artefacts',
    'vmaf.tierPoor': 'mediocre, banding or soft edges',
    'vmaf.tierBad': 'poor, visibly blurred or blocky',
    'metric.ssim': 'SSIM',
    'metric.vmaf': 'VMAF',
    'metric.coverage': 'Quality sample coverage · {segments} segments',
    'metric.encodingTime': 'Encoding time',
    'metric.totalTime': 'Total time {time}',
    'metric.targetPassed': 'Target met',
    'metric.targetFailed': 'Target missed',
    'loop.qualityTitle': 'Closed-loop quality adjustment',
    'loop.sizeTitle': 'Closed-loop size adjustment',
    'loop.attempts': '{count} encoding passes',
    'loop.sizeAttempts': '{count} encoding passes · {status}',
    'loop.met': 'Target met',
    'loop.notMet': 'Target missed',
    'loop.crf': 'Automatic CRF adjustment',
    'loop.ssim': 'SSIM before → after',
    'loop.vmaf': 'VMAF before → after',
    'loop.size': 'File size before → after',
    'loop.encodingTime': 'Total encoding time',
    'loop.status': 'Closed-loop status',
    'loop.refined': 'Re-encoded',
    'loop.passed': 'Passed',
    'loop.bitrate': 'Video bitrate before → after',
    'loop.target': 'Target size',
    'loop.qualityPassed': 'Size / quality passed',
    'loop.sizeOnly': 'Size passed · quality missed',
    'loop.sizeFailed': 'Size missed',
    'common.seconds': '{value} s',
    'common.minutes': '{minutes} min {seconds} s',
    'common.frames': '{count} frames',
    'common.confidence': 'Confidence {value}%',
    'common.na': 'N/A',
    'codec.title': 'Test playback before choosing a codec.',
    'codec.intro': 'SmartPress reads the browser codec support report and lets you test real playback. Browser reporting is only a hint; successful decoding and playback are the final check.',
    'codec.labTitle': 'Browser codec playback lab',
    'codec.samples': '3 real test clips',
    'codec.h264Video': 'H.264 compatibility test clip',
    'codec.h265Video': 'H.265 compatibility test clip',
    'codec.av1Video': 'AV1 compatibility test clip',
    'codec.h264Hint': 'The most common and compatible option, suitable for general sharing.',
    'codec.h265Hint': 'Usually more space-efficient, but older computers and players may not support it.',
    'codec.av1Hint': 'Next-generation compression. Support depends on the browser, operating system, and hardware.',
    'codec.test': 'Play 1 second',
    'codec.stop': 'Stop',
    'codec.testing': 'Testing…',
    'codec.retry': 'Try again',
    'codec.notTested': 'Not tested',
    'codec.checking': 'Checking',
    'codec.likely': 'Likely supported',
    'codec.maybe': 'May be supported',
    'codec.no': 'Reported unsupported',
    'codec.loading': 'Loading the clip…',
    'codec.playing': 'Playback succeeded',
    'codec.decodeError': 'Cannot decode or play',
    'codec.blocked': 'Autoplay was blocked. Click the video play button.',
    'codec.unknown': 'Unable to confirm. Click the video play button and try again.',
    'codec.note': 'Results reflect only the current browser, operating system, and device. Other players may behave differently.',
    'codecGuide.browser': 'Browser support',
    'codecGuide.browserHint': 'Start with the browser support report.',
    'codecGuide.play': 'Real playback',
    'codecGuide.playHint': 'Use the button to test decoding and playback.',
    'codecGuide.choose': 'Choose a codec',
    'codecGuide.chooseHint': 'Return to the compression workspace to set a codec preference.',
    'terms.badge': 'Before you start',
    'terms.title': 'Terms of Use and Disclaimer',
    'terms.updated': 'Version 1.0 · 2026-12-01',
    'terms.s1.h': '1. What this service is',
    'terms.s1.p': 'SmartPress is a Huawei ICT Competition entry in a demonstration and review stage, not a commercial service. The authors make no commitment to availability, continuity or data persistence, and may change, suspend or shut it down without notice.',
    'terms.s2.h': '2. Responsibility for uploads',
    'terms.s2.p': 'You must hold the legal right to any image or video you upload. Do not upload personal data belonging to others, trade secrets, or unlawful or infringing material. Any dispute or liability arising from your upload is yours alone.',
    'terms.s3.h': '3. How files are handled',
    'terms.s3.p': 'Uploaded files are used only to run compression and quality measurement. They are not used to train models or published. Job records are deleted automatically after seven days by default. Processing runs on Huawei Cloud services (ModelArts, MaaS, OBS).',
    'terms.s4.h': '4. No accounts',
    'terms.s4.p': 'There is no sign-up or sign-in. Jobs are scoped to your browser session and visible only there. Clearing browser data, switching devices or using private mode means previously submitted jobs can no longer be reached.',
    'terms.s5.h': '5. Results are not a quality guarantee',
    'terms.s5.p': 'Output size and SSIM/VMAF scores are measured from real encodes, but a measurement is not a warranty of the finished file. Verify before you deliver.',
    'terms.s6.h': '6. Limitation of liability',
    'terms.s6.p': 'To the fullest extent permitted by law, the authors accept no liability for any direct or indirect loss arising from use of, or inability to use, this service, including file corruption, data loss or business interruption.',
    'terms.s7.h': '7. Changes to these terms',
    'terms.s7.p': 'These terms may change as the service develops. If they do, you will be asked to read and accept them again.',
    'terms.hint': 'Continuing to use the service means you have read and accept these terms.',
    'terms.decline': 'I do not agree',
    'terms.accept': 'I have read and agree',
    'terms.blockedTitle': 'The terms have not been accepted',
    'terms.blockedBody': 'You chose not to agree. No file will be processed until consent is given.',
    'terms.review': 'Read the terms again'
  }
};

/* ── 使用条款：首次访问必须明确同意 ── */
// 条款正文有实质改动时提升版本号，已同意的用户会被要求重新确认。
const TERMS_VERSION = '1';
const TERMS_STORAGE_KEY = 'smartpress-terms-accepted';

function termsAccepted() {
  try {
    return localStorage.getItem(TERMS_STORAGE_KEY) === TERMS_VERSION;
  } catch {
    // 隐私模式下 localStorage 可能不可写，退化为每次提示
    return false;
  }
}

function rememberTerms() {
  try {
    localStorage.setItem(TERMS_STORAGE_KEY, TERMS_VERSION);
  } catch {
    /* 无法持久化时只保证本次会话内不再打扰 */
  }
}

function setupTermsGate() {
  const gate = document.getElementById('terms-gate');
  const blocked = document.getElementById('terms-blocked');
  if (!gate || !blocked) return;

  const acceptButton = document.getElementById('terms-accept');
  const declineButton = document.getElementById('terms-decline');
  const reviewButton = document.getElementById('terms-review');
  const body = document.getElementById('terms-body');
  let lastFocused = null;

  function openGate() {
    lastFocused = document.activeElement;
    blocked.hidden = true;
    gate.hidden = false;
    document.body.style.overflow = 'hidden';
    // 焦点先落在正文，键盘用户可先阅读
    body?.focus();
  }

  function closeGate({ accepted }) {
    gate.hidden = true;
    document.body.style.overflow = '';
    if (accepted) {
      rememberTerms();
      lastFocused?.focus?.();
    } else {
      blocked.hidden = false;
      reviewButton?.focus();
    }
  }

  acceptButton?.addEventListener('click', () => closeGate({ accepted: true }));
  declineButton?.addEventListener('click', () => closeGate({ accepted: false }));
  reviewButton?.addEventListener('click', openGate);

  // 必须是明确点击：Esc 不关闭，点击遮罩也不关闭
  gate.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      return;
    }
    // 把 Tab 限制在弹窗内
    if (event.key !== 'Tab') return;
    const focusable = gate.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])');
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  if (!termsAccepted()) openGate();
}

setupTermsGate();

const $ = (selector) => document.querySelector(selector);
const form = $('#upload-form');
const fileInput = $('#file-input');
const dropzone = $('#dropzone');
const dropzoneTitle = $('#dropzone-title');
const fileMeta = $('#file-meta');
const submitButton = $('#submit-button');
const composer = $('#upload-form');
const jobPanel = $('#job-panel');
const pageIntro = $('#page-intro');
const cancelButton = $('#cancel-button');
const newTaskButton = $('#new-task-button');
const newTaskBottom = $('#new-task-bottom');
const strategySelect = $('#strategy');
const qualityModeSelect = $('#quality-mode');
const deepAnalysisCheckbox = $('#deep-analysis');
const targetSizeField = $('#target-size-field');
const targetSizeInput = $('#target-size');
const targetSizeNote = $('#target-size-note');
const codecPickGrid = $('#codec-pick-grid');
const codecPickNote = $('#codec-pick-note');
const formError = $('#form-error');

const STAGES = ['analyzing', 'inferencing', 'recommending', 'encoding', 'verifying', 'refining'];
const state = {
    language: ['zh-CN', 'zh-TW', 'en'].includes(localStorage.getItem('smartpress-language')) ? localStorage.getItem('smartpress-language') : 'zh-CN',
  selectedFile: null,
  currentJobId: sessionStorage.getItem('smartpress-job'),
  currentJob: null,
  pollTimer: null,
  modelArtsConfigured: false,
  modelArtsReachable: null,
  externalVlmConfigured: false,
  externalVlmReachable: null,
  providerAvailability: null,
  modelArtsProbeError: null,
  externalVlmProbeError: null,
  externalVlmLabel: '',
  codecAvailability: {},
  // 单层编码选择：默认 H.265，不再依赖「取向 + 自动」的隐式组合。
  selectedCodec: 'h265',
  health: null,
  currentView: 'compress',
  uploading: false,
  codecSupport: {},
  // 实验室页（codec-view）的试播状态
  codecPlayback: {},
  // 工作台卡片的试播状态，必须与实验室页分开：
  // 实验室页 video 用 preload="metadata"，没有该解码器的浏览器会立即报错，
  // 若共享状态会让工作台卡片在用户点之前就显示「播不了」。
  codecPickPlayback: {}
};

function t(key, values = {}) {
  const template = I18N[state.language][key] ?? I18N['zh-CN'][key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? `{${name}}`);
}

function externalVlmName() {
  return state.externalVlmLabel || (state.language === 'en' ? 'Multimodal VLM' : '多模态 VLM');
}

function localizedValue(key, fallback) {
  return I18N[state.language][key] ? t(key) : fallback;
}

function formatBytes(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function formatSeconds(seconds = 0) {
  if (!Number.isFinite(Number(seconds))) return t('common.na');
  const value = Number(seconds);
  if (value < 60) return t('common.seconds', { value: value.toFixed(1) });
  return t('common.minutes', { minutes: Math.floor(value / 60), seconds: Math.round(value % 60) });
}

function selectedGoal() {
  return form.querySelector('input[name="goal"]:checked')?.value || 'balanced';
}

function isVideoFile(file) {
  return Boolean(file && (file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(file.name)));
}

function applyTranslations() {
  document.documentElement.lang = state.language;
  document.title = state.language === 'en' ? 'SmartPress — AI adaptive compression' : 'SmartPress — AI 自适应压缩';
  document.querySelector('meta[name="description"]').content = state.language === 'en'
    ? 'SmartPress AI adaptive media compression workspace'
    : 'SmartPress AI 自适应媒体压缩工作台';

  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = node.dataset.i18n === 'strategy.eduOnly'
      ? strategyLabel('edu-only')
      : node.dataset.i18n === 'strategy.aiLed'
        ? strategyLabel('ai-led')
        : node.dataset.i18n === 'strategy.modelartsEdu'
          ? strategyLabel('modelarts-edu')
          : t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-html]')) {
    node.innerHTML = t(node.dataset.i18nHtml);
  }
  for (const node of document.querySelectorAll('[data-i18n-aria-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  }
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === state.language));
  }

  updateFilePresentation();
  refreshTargetSizeState();
  refreshCodecState();
  renderStrategyStatus();
  renderCodecCompatibility();
  for (const codec of Object.keys(CODEC_COMPATIBILITY_TYPES)) renderCodecPlayback(codec);
  if (state.currentJob) renderJob(state.currentJob);
}

function setLanguage(language) {
  if (!Object.hasOwn(I18N, language)) return;
  state.language = language;
  localStorage.setItem('smartpress-language', language);
  applyTranslations();
}

for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => setLanguage(button.dataset.language));
}

function updateFilePresentation() {
  if (!state.selectedFile) {
    dropzoneTitle.textContent = t('upload.title');
    fileMeta.textContent = t('upload.meta');
    return;
  }
  dropzoneTitle.textContent = state.selectedFile.name;
  fileMeta.textContent = t('file.ready', { size: formatBytes(state.selectedFile.size) });
}

function refreshTargetSizeState() {
  const enabled = selectedGoal() === 'target';
  targetSizeField.hidden = !enabled;
  let valid = true;
  let messageKey = 'target.defaultNote';
  const values = {};
  if (enabled && state.selectedFile && !isVideoFile(state.selectedFile)) {
    valid = false;
    messageKey = 'target.imageOnly';
  } else if (enabled && state.selectedFile) {
    const targetMb = Number(targetSizeInput.value);
    const targetBytes = targetMb * 1024 * 1024;
    if (!Number.isFinite(targetMb) || targetMb < 1 || targetMb > 250) {
      valid = false;
      messageKey = 'target.range';
    } else if (targetBytes >= state.selectedFile.size) {
      valid = false;
      messageKey = 'target.mustSmaller';
    }
  }
  targetSizeNote.textContent = t(messageKey, values);
  targetSizeNote.classList.toggle('invalid', !valid);
  return valid;
}

function selectedCodecValue() {
  const checked = document.querySelector('input[name="codec"]:checked');
  return checked ? checked.value : state.selectedCodec;
}

function refreshCodecState() {
  const codec = selectedCodecValue();
  state.selectedCodec = codec;
  const appliesToVideo = !state.selectedFile || isVideoFile(state.selectedFile);
  const labels = { h265: 'H.265', h264: 'H.264', av1: 'AV1' };
  let messageKey = 'codecPick.noteH265';
  let valid = true;
  const values = { codec: labels[codec] || codec };

  if (!appliesToVideo) {
    messageKey = 'codecPick.imageNote';
  } else if (state.codecAvailability[codec] === false) {
    valid = false;
    messageKey = 'codecPick.unavailable';
  } else if (state.codecAvailability[codec] === undefined) {
    valid = false;
    messageKey = 'codecPick.checking';
  } else {
    messageKey = networkMessageKey(codec);
  }

  // 每一张卡都标出「这台设备能不能播」，避免用户选完才发现播不了。
  for (const codec of ['h265', 'h264', 'av1']) {
    const card = document.querySelector(`[data-codec-pick="${codec}"]`);
    if (!card) continue;
    const unavailable = state.codecAvailability[codec] === false;
    card.classList.toggle('is-disabled', unavailable);
    const input = card.querySelector('input');
    if (input) input.disabled = unavailable;
  }

  if (valid && state.codecAvailability[codec] === false) valid = false;

  if (codecPickNote) {
    codecPickNote.textContent = t(messageKey, values);
    codecPickNote.classList.toggle('invalid', !valid);
  }
  return valid;
}

function networkMessageKey(codec) {
  const playback = state.codecPickPlayback[codec] || { state: 'idle' };
  if (playback.state === 'failure') return 'codecPick.playedFail';
  if (playback.state === 'success' || playback.state === 'playing') return 'codecPick.playedOk';
  return codec === 'h264' ? 'codecPick.noteH264' : codec === 'av1' ? 'codecPick.noteAV1' : 'codecPick.noteH265';
}

function setFile(file) {
  if (!file) return;
  if (file.size > 250 * 1024 * 1024) {
    state.selectedFile = null;
    dropzoneTitle.textContent = t('file.tooLarge');
    fileMeta.textContent = t('file.tooLargeHint');
    refreshSubmitState();
    return;
  }
  state.selectedFile = file;
  formError.hidden = true;
  updateFilePresentation();
  refreshSubmitState();
}

function strategyAvailable(strategy = strategySelect.value) {
  if (strategy === 'features') return true;
  const modelArts = state.modelArtsReachable ?? state.modelArtsConfigured;
  const vlm = state.externalVlmReachable ?? state.externalVlmConfigured;
  if (strategy === 'edu-only' || strategy === 'ai-led') return vlm;
  if (strategy === 'modelarts-edu') return modelArts && vlm;
  return modelArts;
}

// 把「为什么不可选」说清楚，而不是只把选项置为不可用。
function strategyUnavailableReason(strategy) {
  const modelArts = state.modelArtsReachable ?? state.modelArtsConfigured;
  const vlm = state.externalVlmReachable ?? state.externalVlmConfigured;
  const needModelArts = ['v4-modelarts', 'modelarts-only', 'modelarts-edu'].includes(strategy);
  const needVlm = ['edu-only', 'ai-led', 'modelarts-edu'].includes(strategy);
  const parts = [];
  if (needModelArts && !modelArts) {
    parts.push(state.modelArtsConfigured
      ? `ModelArts 已配置但当前不可用${state.modelArtsProbeError ? `（${state.modelArtsProbeError}）` : ''}`
      : '未配置 ModelArts');
  }
  if (needVlm && !vlm) {
    parts.push(state.externalVlmConfigured
      ? `多模态 VLM 已配置但当前不可用${state.externalVlmProbeError ? `（${state.externalVlmProbeError}）` : ''}`
      : '未配置多模态 VLM');
  }
  return parts.join('；');
}

function refreshSubmitState() {
  const targetValid = refreshTargetSizeState();
  const codecValid = refreshCodecState();
  const aiConfigured = strategyAvailable();
  deepAnalysisCheckbox.disabled = strategySelect.value !== 'modelarts-edu';
  deepAnalysisCheckbox.closest('.deep-analysis-field').hidden = strategySelect.value !== 'modelarts-edu';
  submitButton.disabled = state.uploading || !state.selectedFile || !targetValid || !codecValid || !aiConfigured;
}

fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
strategySelect.addEventListener('change', refreshSubmitState);

// 策略卡片：视觉层是卡片，数据源仍是 hidden select。
// 双向同步，避免改动既有逻辑（strategyAvailable / 提交参数 / health 禁用）。
function syncStrategyCards() {
  const grid = document.getElementById('strategy-pick-grid');
  if (!grid) return;
  const current = strategySelect.value;
  for (const card of grid.querySelectorAll('[data-strategy-pick]')) {
    const input = card.querySelector('input');
    const on = card.dataset.strategyPick === current;
    if (input && input.checked !== on) input.checked = on;
    card.classList.toggle('is-disabled', input ? input.disabled : false);
    const option = strategySelect.querySelector(`option[value="${card.dataset.strategyPick}"]`);
    // 不可用时把原因挂到卡片上，用户不用猜为什么点不动。
    card.title = option && option.disabled ? (option.title || '') : '';
  }
}

function setupStrategyCards() {
  const grid = document.getElementById('strategy-pick-grid');
  if (!grid) return;

  for (const input of grid.querySelectorAll('input[name="strategyPick"]')) {
    input.addEventListener('change', () => {
      if (input.disabled) return;
      strategySelect.value = input.value;
      strategySelect.dispatchEvent(new Event('change', { bubbles: true }));
      syncStrategyCards();
    });
  }
  // select 被程序改动（健康检查禁用、默认值变化）时，卡片跟随。
  strategySelect.addEventListener('change', syncStrategyCards);
  syncStrategyCards();
}

setupStrategyCards();
if (codecPickGrid) {
  for (const input of codecPickGrid.querySelectorAll('input[name="codec"]')) {
    input.addEventListener('change', () => {
      state.selectedCodec = input.value;
      refreshSubmitState();
    });
  }
}
for (const input of form.querySelectorAll('input[name="goal"]')) input.addEventListener('change', refreshSubmitState);
targetSizeInput.addEventListener('input', refreshSubmitState);
for (const eventName of ['dragenter', 'dragover']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add('dragging');
  });
}
for (const eventName of ['dragleave', 'drop']) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove('dragging');
  });
}
dropzone.addEventListener('drop', (event) => setFile(event.dataTransfer.files[0]));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function card(grid, value, label, accent = false, hint = null) {
  const node = element('div', `metric-card${accent ? ' accent' : ''}`);
  node.append(element('strong', '', value), element('small', '', label));
  // hint 用来解释「这个数字算好还是差」，避免只给数字不给判断。
  if (hint) node.append(element('small', 'metric-hint', hint));
  grid.append(node);
}

// 把 SSIM / VMAF 分数翻译成无技术背景也能懂的判断。
function ssimVerdict(score, target) {
  if (score === null || score === undefined) return null;
  const pass = target !== null && target !== undefined ? score >= target : null;
  let tier;
  if (score >= 0.99) tier = 'ssim.tierExcellent';
  else if (score >= 0.98) tier = 'ssim.tierGood';
  else if (score >= 0.96) tier = 'ssim.tierFair';
  else if (score >= 0.92) tier = 'ssim.tierPoor';
  else tier = 'ssim.tierBad';
  return { tier: t(tier), pass };
}

function vmafVerdict(score, target) {
  if (score === null || score === undefined) return null;
  const pass = target !== null && target !== undefined ? score >= target : null;
  let tier;
  if (score >= 95) tier = 'vmaf.tierExcellent';
  else if (score >= 90) tier = 'vmaf.tierGood';
  else if (score >= 80) tier = 'vmaf.tierFair';
  else if (score >= 70) tier = 'vmaf.tierPoor';
  else tier = 'vmaf.tierBad';
  return { tier: t(tier), pass };
}

// 组合成一行可读的解释，例如「0.97 起算达标 · 优秀 · 肉眼几乎无差异」
function metricHint(verdict, targetText, passText, failText) {
  if (!verdict) return null;
  const parts = [];
  if (targetText) parts.push(targetText);
  parts.push(verdict.tier);
  if (verdict.pass === true) parts.push(passText);
  else if (verdict.pass === false) parts.push(failText);
  return parts.filter(Boolean).join(' · ');
}

function attributeLabel(key) {
  return localizedValue(`attribute.${key}`, key);
}

function attributeValue(value) {
  if (value === true) return t('value.yes');
  if (value === false) return t('value.no');
  return localizedValue(`value.${value}`, String(value));
}

function renderStages(job) {
  const currentIndex = STAGES.indexOf(job.stage);
  const nodes = [...document.querySelectorAll('#stage-list > div')];
  const shown = nodes.filter((node) => job.strategy === 'features' ? node.dataset.stage !== 'inferencing' : true);
  $('#stage-list').style.gridTemplateColumns = `repeat(${shown.length}, minmax(0, 1fr))`;
  nodes.forEach((node) => {
    node.hidden = !shown.includes(node);
    const index = STAGES.indexOf(node.dataset.stage);
    node.querySelector('span').textContent = String(shown.indexOf(node) + 1);
    node.classList.toggle('done', job.status === 'completed' || index < currentIndex);
    node.classList.toggle('active', index === currentIndex && job.status !== 'completed');
  });
}

function strategyKey(strategy) {
  return {
    features: 'strategy.features',
    'edu-only': 'strategy.eduOnly',
    'ai-led': 'strategy.aiLed',
    'v4-modelarts': 'strategy.v4Modelarts',
    'modelarts-only': 'strategy.modelartsOnly',
    'modelarts-edu': 'strategy.modelartsEdu'
  }[strategy] || 'strategy.features';
}

function strategyLabel(strategy) {
  if (strategy === 'edu-only') return t('strategy.eduOnly', { provider: externalVlmName() });
  if (strategy === 'ai-led') return t('strategy.aiLed', { provider: externalVlmName() });
  if (strategy === 'modelarts-edu') return t('strategy.modelartsEdu', { provider: externalVlmName() });
  return t(strategyKey(strategy));
}

function renderJobSummary(job) {
  $('#summary-file').textContent = job.originalName;
  $('#summary-file').title = `${job.originalName} · ${formatBytes(job.size || job.metrics?.originalSize || 0)}`;
  $('#summary-goal').textContent = t(`goal.${job.goal}`);
  const codecLabel = job.kind === 'image'
    ? job.recommendation?.format?.toUpperCase() || 'IMAGE'
    : job.codecChoice === 'auto'
      ? t(`codecProfile.${job.codecProfile}`)
      : job.codecChoice.toUpperCase();
  $('#summary-codec').textContent = codecLabel;
  $('#summary-resolution').textContent = t(`resolution.${job.resolution}`);
  $('#summary-strategy').textContent = strategyLabel(job.strategy);
  $('#summary-quality').textContent = t(`qualityMode.${job.qualityMode || 'fast'}`);
}

function renderProgress(job) {
  const progress = job.status === 'completed' ? 100 : Math.max(0, Math.min(99, Number(job.progress) || 0));
  const elapsed = state.pollStartedAt ? Math.round((Date.now() - state.pollStartedAt) / 1000) : 0;
  const terminal = ['completed', 'failed', 'cancelled'].includes(job.status);
  // 阶段可能在一处停留很久（编码、抽帧验证）；显示已用时长，避免看起来像卡死。
  const elapsedSuffix = terminal || elapsed < 3
    ? ''
    : (state.language === 'en' ? ` · ${elapsed}s elapsed` : ` · 已等待 ${elapsed} 秒`);
  $('#progress-percent').textContent = `${progress}%${elapsedSuffix}`;
  $('#progress-bar').style.width = `${progress}%`;
  const track = $('.progress-track');
  track.setAttribute('aria-valuenow', String(progress));
  $('#progress-message').textContent = t(`progress.${job.stage || job.status}`) || t('progress.queued');
  const mascot = $('#progress-mascot');
  mascot.className = `mascot ${job.status === 'completed' ? 'completed' : job.status === 'failed' || job.status === 'cancelled' ? 'failed' : 'active'}`;
}

function renderAnalysis(job) {
  const grid = $('#analysis-grid');
  const features = job.analysis.features;
  grid.replaceChildren();
  $('#sample-count').textContent = job.analysis.samplingStrategy === 'uniform-adaptive'
    ? state.language === 'en'
      ? `${job.analysis.sampleCount} uniform frames · Full-video coverage · ${job.analysis.segmentCount || 1} content segments`
      : `${job.analysis.sampleCount} 个均匀样本帧 · 覆盖全片 · ${job.analysis.segmentCount || 1} 个内容片段`
    : state.language === 'en'
      ? `${job.analysis.sampleCount} sample frames · ${job.analysis.segmentCount || 1} content segments`
      : `${job.analysis.sampleCount} 个样本帧 · ${job.analysis.segmentCount || 1} 个内容片段`;
  for (const [feature, label] of [
    ['motion', 'feature.motion'], ['complexity', 'feature.complexity'], ['textRisk', 'feature.textRisk'],
    ['darkRatio', 'feature.darkRatio'], ['noise', 'feature.noise'], ['sceneCutRatio', 'feature.sceneCutRatio']
  ]) {
    card(grid, `${Math.round(features[feature] * 100)}%`, t(label));
  }
}

function renderModelArts(job) {
  const inference = job.modelArts;
  const section = $('#modelarts-section');
  section.hidden = !inference;
  if (!inference) return;
  const grid = $('#modelarts-grid');
  const samples = $('#modelarts-samples');
  const attributes = $('#semantic-attributes');
  const providerLabels = {
    'huawei-modelarts': 'provider.modelarts',
    'local-mock': 'provider.localMock',
    'external-multimodal': 'provider.external'
  };
  grid.replaceChildren();
  card(grid, inference.scenarioLabel || inference.label, t('model.scenario'), true);
  card(grid, `${(inference.confidence * 100).toFixed(1)}%`, t('model.confidence'), true);
  card(grid, `${(inference.frameAgreement * 100).toFixed(0)}%`, t('model.agreement'));
  card(grid, inference.frameCount, t('model.frameCount'));
  card(grid, `${inference.extractionMs.toFixed(0)} ms`, t('model.extraction'));
  card(grid, `${inference.inferenceMs.toFixed(0)} ms`, t('model.inference', { provider: inference.provider === 'huawei-modelarts' ? 'ModelArts' : inference.provider || 'Provider' }));
  card(grid, inference.modelId || t('model.notSpecified'), t('model.id'));
  card(grid, inference.serviceId || t('model.notSpecified'), t('model.serviceId'));
  const provider = localizedValue(providerLabels[inference.provider], `${inference.provider || 'AI provider'} · ${t('provider.fullSampling')}`);
  $('#semantic-provider-label').textContent = `${provider} · ${t('provider.fullSampling')}`;

  attributes.replaceChildren();
  const profile = inference.semanticProfile;
  for (const [key, attribute] of Object.entries(profile?.attributes || {})) {
    if (attribute.value === 'unknown') continue;
    const chip = element('span', `semantic-chip${attribute.source === 'label-prior' ? ' prior' : ''}`);
    chip.append(element('strong', '', attributeLabel(key)), element('small', '', attributeValue(attribute.value)));
    chip.title = [...(attribute.evidence || [])].join(' · ');
    attributes.append(chip);
  }
  $('#semantic-provenance').textContent = profile
    ? `Schema ${profile.schemaVersion} · ${profile.source === 'label-prior' ? t('provenance.prior') : t('provenance.provider')} · ${t('provenance.rules')}`
    : t('provenance.legacy');

  samples.replaceChildren();
  for (const sample of inference.samples || []) {
    samples.append(element('span', 'inference-sample', `${sample.timestampSeconds.toFixed(2)}s · ${sample.label} · ${(sample.confidence * 100).toFixed(1)}%`));
  }
}

function renderEduVlm(job) {
  const section = $('#edu-vlm-section');
  const result = job.eduVlm;
  section.hidden = !result;
  if (!result) return;
  const status = $('#edu-vlm-status');
  status.textContent = localizedValue(`edu.${result.status}`, result.status || t('value.unknown'));
  status.className = `status-pill ${result.status === 'completed' ? 'completed' : result.status === 'fallback' ? 'failed' : ''}`;
  $('#edu-vlm-summary').textContent = result.status === 'completed'
    ? result.summary || result.reason || t('edu.defaultSummary')
    : [result.reason, result.error].filter(Boolean).join(' ') || t('edu.noResult');

  const attributes = $('#edu-vlm-attributes');
  attributes.replaceChildren();
  for (const [key, attribute] of Object.entries(result.semanticProfile?.attributes || {})) {
    if (attribute.value === 'unknown') continue;
    const chip = element('span', 'semantic-chip');
    chip.append(element('strong', '', attributeLabel(key)), element('small', '', attributeValue(attribute.value)));
    chip.title = [...(attribute.evidence || [])].join(' · ');
    attributes.append(chip);
  }

  if (result.status === 'completed') {
    const confidence = Number.isFinite(result.confidence) ? ` · ${t('common.confidence', { value: (result.confidence * 100).toFixed(1) })}` : '';
    const frames = Number.isFinite(result.frameCount)
      ? ` · ${state.language === 'en' ? `${result.frameCount} ${result.frameCount === 1 ? 'frame' : 'frames'}` : t('common.frames', { count: result.frameCount })}`
      : '';
    const provenanceKey = job.strategy === 'ai-led'
      ? job.aiDecision?.status === 'fallback' ? 'edu.provenanceAiLedFallback' : 'edu.provenanceAiLed'
      : 'edu.provenance';
    $('#edu-vlm-provenance').textContent = t(provenanceKey, {
      provider: result.providerLabel || result.provider || externalVlmName(),
      model: result.modelId || result.responseModel || t('model.notSpecified'),
      frames,
      confidence,
      reason: job.aiDecision?.reason || t('value.unknown')
    });
  } else {
    $('#edu-vlm-provenance').textContent = result.status === 'skipped' ? t('edu.skippedNote') : t('edu.fallbackNote');
  }
}

function rateControlLabel(recommendation) {
  if (recommendation.rateControl === 'two-pass-abr') return t('recommend.twoPass');
  return recommendation.vbvSupported ? t('recommend.singlePassVbv') : t('recommend.singlePass');
}

function renderRecommendation(job) {
  const section = $('#recommendation-section');
  const grid = $('#parameter-grid');
  const recommendation = job.recommendation;
  section.hidden = false;
  grid.replaceChildren();
  const vlmLabel = job.eduVlm?.providerLabel || externalVlmName();
  $('#scenario-label').textContent = job.strategy === 'modelarts-only' || job.strategy === 'edu-only' || job.strategy === 'ai-led'
    ? `${recommendation.scenarioLabel} · ${job.strategy === 'modelarts-only' ? 'ModelArts' : vlmLabel} · ${recommendation.confidence}%`
    : job.strategy === 'modelarts-edu'
      ? `${recommendation.scenarioLabel} · ${job.eduVlm?.status === 'completed' ? vlmLabel : 'ModelArts'} · ${recommendation.confidence}%`
      : job.strategy === 'v4-modelarts'
        ? `${recommendation.scenarioLabel} + ${recommendation.semanticScenarioLabel} · ${Math.round(recommendation.semanticConfidence * 100)}%`
        : recommendation.confidence === undefined
          ? recommendation.scenarioLabel || (state.language === 'en' ? 'Image content strategy' : '图片内容策略')
          : `${recommendation.scenarioLabel} · ${recommendation.confidence}%`;

  if (job.kind === 'video') {
    card(grid, recommendation.codecLabel || recommendation.codec, t('recommend.codec'));
    if (['two-pass-abr', 'single-pass-abr'].includes(recommendation.rateControl)) {
      card(grid, formatBytes(recommendation.targetSizeBytes), t('recommend.target'), true);
      card(grid, rateControlLabel(recommendation), t('recommend.rateControl'));
      card(grid, `${recommendation.bitrateKbps} kbps`, t('recommend.bitrate'));
      if (recommendation.vbvSupported) card(grid, `${recommendation.maxrateKbps} kbps`, t('recommend.maxrate'));
    } else {
      card(grid, `CRF ${recommendation.crf}`, t('recommend.crf'));
    }
    card(grid, recommendation.presetLabel || recommendation.preset, t('recommend.preset'));
    card(grid, recommendation.scale ? recommendation.scale.replace('scale=-2:', '') : t('recommend.original'), t('recommend.resolution'));
    card(grid, recommendation.audioBitrate ? `${recommendation.audioBitrate} kbps` : t('recommend.noAudio'), t('recommend.audio'));
    card(grid, recommendation.pixelFormat, t('recommend.pixelFormat'));
  } else {
    card(grid, recommendation.format.toUpperCase(), t('recommend.format'));
    card(grid, recommendation.quality, t('recommend.quality'));
    card(grid, recommendation.format === 'jpeg' ? 'JPEG' : `Method ${recommendation.method}`, t('recommend.method'));
    card(grid, recommendation.scale ? recommendation.scale.replace('scale=-2:', '') : t('recommend.original'), t('recommend.resolution'));
  }
  $('#reason-list').replaceChildren(...recommendation.reasons.map((reason) => element('li', '', reason)));
}

function evidenceValue(value) {
  if (value === null || value === undefined) return t('recommend.original');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function evidenceItem(text) {
  return element('li', '', text);
}

function parameterLabel(parameter) {
  const labels = {
    codec: t('recommend.codec'), rateControl: t('recommend.rateControl'), videoBitrateKbps: t('recommend.bitrate'),
    maxrateKbps: t('recommend.maxrate'), bufsizeKbps: state.language === 'en' ? 'VBV buffer size' : 'VBV 缓冲区大小',
    preset: t('recommend.preset'), audioBitrate: t('recommend.audio'), scale: t('recommend.resolution'),
    crf: t('recommend.crf'), format: t('recommend.format'), quality: t('recommend.quality'), method: t('recommend.method'),
    targetSizeMb: t('target.label')
  };
  return labels[parameter] || parameter;
}

function basisLabel(basis) {
  return localizedValue(`basis.${basis}`, basis);
}

function buildSummary(job, explanation) {
  const recommendation = job.recommendation;
  const profile = job.eduVlm?.status === 'completed'
    ? job.eduVlm.semanticProfile
    : job.modelArts?.semanticProfile || recommendation.semanticProfile || null;
  const parameters = job.kind === 'video'
    ? ['two-pass-abr', 'single-pass-abr'].includes(recommendation.rateControl)
      ? `${recommendation.codecLabel || recommendation.codec}, ${rateControlLabel(recommendation)} ${recommendation.bitrateKbps} kbps, ${recommendation.presetLabel || recommendation.preset}`
      : `${recommendation.codecLabel || recommendation.codec}, CRF ${recommendation.crf}, ${recommendation.presetLabel || recommendation.preset}`
    : `${String(recommendation.format).toUpperCase()}, ${t('recommend.quality')} ${recommendation.quality}`;
  const semantics = profile
    ? profile.source === 'label-prior'
      ? t('summary.semanticPrior', { label: job.modelArts?.scenarioLabel || job.modelArts?.label || profile.label })
      : t('summary.semanticObserved', { label: job.modelArts?.scenarioLabel || job.modelArts?.label || profile.label })
    : t('summary.features');
  const verification = explanation.verification
    ? explanation.verification.passed ? t('summary.verificationPassed') : t('summary.verificationFailed')
    : t('summary.verificationMissing');
  const size = explanation.sizeVerification
    ? ` ${explanation.sizeVerification.passed
      ? t('summary.sizePassed', { size: recommendation.targetSizeMb })
      : t('summary.sizeFailed', { size: recommendation.targetSizeMb })}`
    : '';
  return t('summary.generated', { goal: t(`goal.${job.goal}`), parameters, semantics, verification: `${verification}${size}` });
}

function buildLimitations(job, explanation) {
  const profile = job.eduVlm?.status === 'completed'
    ? job.eduVlm.semanticProfile
    : job.modelArts?.semanticProfile || job.recommendation?.semanticProfile || null;
  const items = [];
  if (profile?.source === 'label-prior') items.push(t('limitation.prior'));
  if (job.strategy === 'ai-led') {
    items.push(job.aiDecision?.status === 'fallback'
      ? t('limitation.aiLedFallback', { reason: job.aiDecision.reason || t('value.unknown') })
      : t('limitation.aiLed'));
  } else if (job.eduVlm?.status === 'completed') {
    items.push(t('limitation.edu'));
  }
  if (['fallback', 'unavailable'].includes(job.eduVlm?.status)) {
    items.push(t('limitation.eduFallback', { reason: job.eduVlm.error || job.eduVlm.reason || 'provider unavailable' }));
  }
  if (['modelarts-only', 'modelarts-edu', 'edu-only', 'ai-led'].includes(job.strategy)) items.push(t('limitation.semanticOnly'));
  if (job.recommendation?.codecChoice === 'av1') items.push(t('limitation.av1'));
  if (job.analysis?.samplingStrategy === 'uniform-adaptive') {
    items.push(t('limitation.analysisSampling', { count: job.analysis.sampleCount }));
  }
  const sampling = job.metrics?.qualitySampling;
  if (sampling?.strategy === 'uniform-segmented') {
    const subsample = sampling.vmafFrameSubsample > 1
      ? t('evidence.subsample', { frames: sampling.vmafFrameSubsample })
      : '';
    items.push(t('limitation.qualitySampling', {
      mode: sampling.profile === 'fast' ? (state.language === 'en' ? 'fast' : '快速') : (state.language === 'en' ? 'full' : '完整'),
      segments: sampling.segmentCount,
      coverage: sampling.coveragePercent.toFixed(1),
      subsample
    }));
  } else if (sampling?.strategy === 'full-video' && sampling.profile === 'fast') {
    items.push(t('limitation.fastVmaf', { frames: sampling.vmafFrameSubsample }));
  }
  if (explanation.sizeVerification?.passed === false) items.push(t('limitation.size'));
  if (explanation.verification?.passed === false) items.push(t('limitation.quality'));
  if (explanation.verification?.vmafPassed === false) items.push(t('limitation.vmaf'));
  if (explanation.provenance?.externalLlmUsed === false) items.push(t('limitation.rules'));
  return items.length ? items : explanation.limitations || [];
}

function renderExplanation(job) {
  const section = $('#explanation-section');
  const explanation = job.explanation;
  section.hidden = !explanation;
  if (!explanation) return;
  $('#explanation-summary').textContent = buildSummary(job, explanation);

  $('#parameter-evidence').replaceChildren(...(explanation.parameterEvidence || []).map((item) => evidenceItem(
    `${parameterLabel(item.parameter)} = ${evidenceValue(item.value)} · ${basisLabel(item.basis)}${item.evidence?.length ? ` — ${item.evidence.join('; ')}` : ''}`
  )));

  const semanticItems = (explanation.semanticEvidence || []).map((risk) => evidenceItem(
    `${risk.label} · ${localizedValue(`value.${risk.severity}`, risk.severity)} · ${risk.source === 'label-prior' ? t('provenance.prior') : t('provenance.provider')}${risk.evidence?.length ? ` — ${risk.evidence.join('; ')}` : ''}`
  ));
  $('#semantic-evidence').replaceChildren(...(semanticItems.length ? semanticItems : [evidenceItem(t('evidence.noRisks'))]));

  const featureItems = (explanation.measuredFeatures || []).map((feature) => evidenceItem(`${t(`feature.${feature.feature}`)}: ${feature.displayValue}`));
  const noFeatureKey = job.strategy === 'ai-led'
    ? 'evidence.noFeaturesAiLed'
    : job.strategy === 'edu-only'
      ? 'evidence.noFeaturesEdu'
      : job.strategy === 'modelarts-edu'
      ? 'evidence.noFeaturesHybrid'
      : job.strategy === 'modelarts-only'
        ? 'evidence.noFeaturesModelarts'
        : 'evidence.noFeatures';
  $('#feature-evidence').replaceChildren(...(featureItems.length ? featureItems : [evidenceItem(t(noFeatureKey, { provider: job.eduVlm?.providerLabel || externalVlmName() }))]));

  const verification = explanation.verification;
  const verificationItems = verification ? [
    evidenceItem(`SSIM ${verification.measured.ssim ?? t('common.na')} / ${verification.target.ssim} · ${verification.ssimPassed ? t('evidence.pass') : t('evidence.fail')}`),
    evidenceItem(verification.target.vmaf === null
      ? t('evidence.vmafDisabled')
      : verification.vmafMeasured === false
        ? t('evidence.vmafNotMeasured')
        : `VMAF ${verification.measured.vmaf ?? t('common.na')} / ${verification.target.vmaf} · ${verification.vmafPassed ? t('evidence.pass') : t('evidence.fail')}`),
    evidenceItem(`${t('metric.reduction')} ${verification.measured.sizeReductionPercent ?? t('common.na')}%`),
    evidenceItem(`${t('loop.status')}: ${explanation.refinement.adjusted ? t('evidence.refinedYes', { attempts: explanation.refinement.attempts }) : t('evidence.refinedNo')}`)
  ] : [evidenceItem(t('evidence.noVerification'))];
  if (explanation.sizeVerification) {
    verificationItems.push(evidenceItem(
      `${t('recommend.target')} ${formatBytes(explanation.sizeVerification.targetBytes)} / ${t('result.after')} ${formatBytes(explanation.sizeVerification.actualBytes)} · ${explanation.sizeVerification.passed ? t('evidence.pass') : t('evidence.fail')}`
    ));
  }
  const qualitySampling = job.metrics?.qualitySampling;
  if (qualitySampling?.strategy === 'uniform-segmented') {
    const mode = qualitySampling.profile === 'fast' ? (state.language === 'en' ? 'fast' : '快速') : (state.language === 'en' ? 'full' : '完整');
    const subsample = qualitySampling.vmafFrameSubsample > 1 ? t('evidence.subsample', { frames: qualitySampling.vmafFrameSubsample }) : '';
    verificationItems.push(evidenceItem(t('evidence.samplingLong', {
      mode, segments: qualitySampling.segmentCount, coverage: qualitySampling.coveragePercent.toFixed(1), subsample
    })));
  } else if (qualitySampling?.profile && job.kind === 'video') {
    const mode = qualitySampling.profile === 'fast' ? (state.language === 'en' ? 'fast' : '快速') : (state.language === 'en' ? 'full' : '完整');
    const subsample = qualitySampling.vmafFrameSubsample > 1 ? t('evidence.subsample', { frames: qualitySampling.vmafFrameSubsample }) : '';
    verificationItems.push(evidenceItem(t('evidence.samplingFull', { mode, subsample })));
  }
  $('#verification-evidence').replaceChildren(...verificationItems);
  $('#explanation-limitations').textContent = buildLimitations(job, explanation).join(' ');
}

function renderMetrics(job) {
  const section = $('#result-hero');
  const grid = $('#metric-grid');
  const metrics = job.metrics;
  section.hidden = false;
  grid.hidden = false;
  grid.replaceChildren();
  const rawReduction = Number(metrics.sizeReductionPercent) || 0;
  const grew = metrics.sizeGrowth === true || rawReduction < 0;
  const reduction = Math.abs(rawReduction);
  const saved = Math.abs(Number(metrics.originalSize) - Number(metrics.compressedSize)) || 0;
  $('#reduction-value').textContent = grew ? `+${reduction.toFixed(1)}%` : `−${reduction.toFixed(1)}%`;
  $('#reduction-value').classList.toggle('is-growth', grew);
  const normalLabel = $('#reduction-label-normal');
  const growthLabel = $('#reduction-label-growth');
  if (normalLabel) normalLabel.hidden = grew;
  if (growthLabel) {
    growthLabel.hidden = !grew;
    growthLabel.textContent = state.language === 'en'
      ? 'File grew — not suitable for delivery'
      : '文件变大，不建议采用';
  }
  $('#size-before').textContent = formatBytes(metrics.originalSize);
  $('#size-after').textContent = formatBytes(metrics.compressedSize);
  $('#size-saved').textContent = grew ? `+${formatBytes(saved)}` : formatBytes(saved);
  const savedLabel = document.querySelector('.size-change .saved small');
  if (savedLabel) {
    savedLabel.textContent = grew
      ? (state.language === 'en' ? 'Size increase' : '体积增大')
      : t('result.saved');
  }

  const ssimTarget = job.qualityLoop?.target?.ssim ?? null;
  const vmafTarget = job.qualityLoop?.target?.vmaf ?? null;
  const ssimPass = ssimTarget === null ? null : (metrics.ssim !== null && metrics.ssim >= ssimTarget);
  const vmafPass = vmafTarget === null ? null : (metrics.vmaf !== null && metrics.vmaf >= vmafTarget);

  card(
    grid,
    metrics.ssim === null ? t('common.na') : metrics.ssim.toFixed(4),
    t('metric.ssim'),
    ssimPass === true,
    metricHint(
      ssimVerdict(metrics.ssim, ssimTarget),
      ssimTarget === null ? null : t('metric.targetIs', { v: ssimTarget }),
      t('metric.pass'),
      t('metric.fail')
    )
  );
  card(
    grid,
    metrics.vmaf === null ? t('common.na') : metrics.vmaf.toFixed(1),
    t('metric.vmaf'),
    vmafPass === true,
    metricHint(
      vmafVerdict(metrics.vmaf, vmafTarget),
      vmafTarget === null ? null : t('metric.targetIs', { v: vmafTarget }),
      t('metric.pass'),
      t('metric.fail')
    )
  );
  card(grid, formatSeconds(metrics.encodingSeconds), t('metric.encodingTime'));
  card(grid, formatSeconds(metrics.totalSeconds), state.language === 'en' ? 'Total time' : '总耗时');
  if (job.goal === 'target') {
    card(grid, `${formatBytes(job.targetSizeBytes)} · ${metrics.compressedSize <= job.targetSizeBytes ? t('metric.targetPassed') : t('metric.targetFailed')}`, t('recommend.target'), metrics.compressedSize <= job.targetSizeBytes);
  }
  if (metrics.qualitySampling?.strategy === 'uniform-segmented') {
    card(grid, `${metrics.qualitySampling.coveragePercent.toFixed(1)}%`, t('metric.coverage', { segments: metrics.qualitySampling.segmentCount }));
  }

  const comparison = $('#comparison');
  comparison.replaceChildren();
  for (const [label, source, caption] of [
    [t('comparison.original'), job.originalUrl, formatBytes(metrics.originalSize)],
    [t('comparison.compressed'), job.previewUrl, formatBytes(metrics.compressedSize)]
  ]) {
    const figure = element('figure');
    const figcaption = element('figcaption');
    figcaption.append(element('span', '', label), element('span', '', caption));
    let media;
    if (job.kind === 'video') {
      media = element('video');
      media.src = source;
      media.controls = true;
      media.preload = 'metadata';
      media.muted = true;
    } else {
      media = element('img');
      media.src = source;
      media.alt = label;
      media.loading = 'lazy';
    }
    figure.append(figcaption, media);
    comparison.append(figure);
  }
  $('#comparison-section').hidden = false;
  const download = $('#download-button');
  download.href = job.downloadUrl;
  download.download = '';
  // 体积没有变小的结果不作为默认交付，改成明确的次要操作。
  download.classList.toggle('is-secondary', grew);
  download.textContent = grew
    ? (state.language === 'en' ? 'Download anyway (larger than original)' : '仍要下载（比原文件更大）')
    : t('result.download');
}

function metricValue(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : t('common.na');
}

function renderQualityLoop(job) {
  const section = $('#quality-loop-section');
  if (job.sizeLoop) {
    renderSizeLoop(job);
    return;
  }
  const loop = job.qualityLoop;
  section.hidden = !loop?.adjusted || !Array.isArray(loop.history) || loop.history.length < 2;
  if (section.hidden) return;
  const first = loop.history[0];
  const last = loop.history[loop.history.length - 1];
  const grid = $('#quality-loop-grid');
  grid.replaceChildren();
  $('#quality-loop-title').textContent = t('loop.qualityTitle');
  $('#quality-loop-summary').textContent = t('loop.attempts', { count: loop.attempts });
  $('#quality-loop-note').textContent = `${loop.reason} ${state.language === 'en' ? 'Thresholds' : '门槛'}: SSIM ≥ ${loop.target.ssim}${loop.target.vmaf === null ? '' : ` / VMAF ≥ ${loop.target.vmaf}`}.`;
  card(grid, `${first.crf} → ${last.crf}`, t('loop.crf'), true);
  card(grid, `${metricValue(first.metrics.ssim)} → ${metricValue(last.metrics.ssim)}`, t('loop.ssim'), true);
  card(grid, `${metricValue(first.metrics.vmaf, 1)} → ${metricValue(last.metrics.vmaf, 1)}`, t('loop.vmaf'), true);
  card(grid, `${formatBytes(first.metrics.compressedSize)} → ${formatBytes(last.metrics.compressedSize)}`, t('loop.size'));
  card(grid, formatSeconds(last.metrics.encodingSeconds), t('loop.encodingTime'));
  card(grid, loop.adjusted ? t('loop.refined') : t('loop.passed'), t('loop.status'), true);
}

function renderSizeLoop(job) {
  const section = $('#quality-loop-section');
  const loop = job.sizeLoop;
  const grid = $('#quality-loop-grid');
  const first = loop.history[0];
  const last = loop.history[loop.history.length - 1];
  section.hidden = false;
  grid.replaceChildren();
  $('#quality-loop-title').textContent = t('loop.sizeTitle');
  $('#quality-loop-summary').textContent = t('loop.sizeAttempts', { count: loop.attempts, status: loop.met ? t('loop.met') : t('loop.notMet') });
  $('#quality-loop-note').textContent = loop.reason;
  card(grid, `${first.bitrateKbps} → ${last.bitrateKbps} kbps`, t('loop.bitrate'), true);
  card(grid, formatBytes(loop.targetBytes), t('loop.target'));
  card(grid, `${formatBytes(first.metrics.compressedSize)} → ${formatBytes(last.metrics.compressedSize)}`, t('loop.size'));
  card(grid, `${metricValue(first.metrics.ssim)} → ${metricValue(last.metrics.ssim)}`, t('loop.ssim'));
  card(grid, `${metricValue(first.metrics.vmaf, 1)} → ${metricValue(last.metrics.vmaf, 1)}`, t('loop.vmaf'));
  card(grid, loop.met && loop.qualityPassed ? t('loop.qualityPassed') : loop.met ? t('loop.sizeOnly') : t('loop.sizeFailed'), t('loop.status'), loop.met && loop.qualityPassed);
}

function showJobWorkspace(job) {
  state.currentJob = job;
  state.currentJobId = job.id;
  state.pollStartedAt = Date.now();
  state.pollFailures = 0;
  composer.hidden = true;
  pageIntro.hidden = true;
  jobPanel.hidden = false;
  document.body.classList.add('job-started');
  switchView('compress', false);
  renderJob(job);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderJob(job) {
  state.currentJob = job;
  jobPanel.hidden = false;
  $('#job-title').textContent = job.originalName;
  const status = $('#job-status');
  status.textContent = t(`status.${job.status}`);
  status.className = `status-pill ${job.status}`;
  renderJobSummary(job);
  renderProgress(job);
  renderStages(job);

  const error = $('#job-error');
  error.hidden = job.status !== 'failed';
  error.textContent = job.error || '';
  cancelButton.hidden = !['queued', 'analyzing', 'inferencing', 'recommending', 'encoding', 'refining'].includes(job.status);
  newTaskBottom.hidden = false;

  $('#analysis-section').hidden = !job.analysis || ['modelarts-only', 'edu-only', 'ai-led'].includes(job.strategy);
  $('#modelarts-section').hidden = !job.modelArts;
  $('#edu-vlm-section').hidden = !job.eduVlm;
  $('#recommendation-section').hidden = !job.recommendation;
  $('#explanation-section').hidden = !job.explanation;
  $('#result-hero').hidden = job.status !== 'completed' || !job.metrics;
  $('#metric-grid').hidden = job.status !== 'completed' || !job.metrics;
  $('#comparison-section').hidden = job.status !== 'completed' || !job.metrics;
  $('#quality-loop-section').hidden = true;
  if (job.analysis && !['modelarts-only', 'edu-only', 'ai-led'].includes(job.strategy)) renderAnalysis(job);
  renderModelArts(job);
  renderEduVlm(job);
  if (job.recommendation) renderRecommendation(job);
  renderExplanation(job);
  if (job.status === 'completed' && job.metrics) {
    renderMetrics(job);
    renderQualityLoop(job);
  }

  if (!['completed', 'failed', 'cancelled'].includes(job.status)) schedulePoll();
  else stopPoll();
}

// 轮询间隔自适应：前 20 秒每秒一次（用户盯着看），之后放慢到 2.5 秒，
// 避免长时间任务堆出几十个请求。
function schedulePoll() {
  stopPoll();
  const elapsed = Date.now() - (state.pollStartedAt || Date.now());
  const interval = elapsed < 20000 ? 1000 : 2500;
  state.pollTimer = setTimeout(pollJob, interval);
}

function stopPoll() {
  if (state.pollTimer) clearTimeout(state.pollTimer);
  state.pollTimer = null;
}

async function pollJob() {
  if (!state.currentJobId) return;
  try {
    const response = await fetch(`/api/jobs/${state.currentJobId}`);
    if (response.status === 404) {
      state.currentJobId = null;
      state.currentJob = null;
      sessionStorage.removeItem('smartpress-job');
      showComposer(false);
      return;
    }
    if (!response.ok) throw new Error(state.language === 'en' ? 'Unable to read task status.' : '无法读取任务状态。');
    // 成功一次就清零失败计数，避免偶发错误累积成永久放弃。
    state.pollFailures = 0;
    renderJob(await response.json());
  } catch (error) {
    // 单次网络抖动不该让界面永久卡住；连续失败 3 次才提示。
    state.pollFailures = (state.pollFailures || 0) + 1;
    if (state.pollFailures < 3) {
      schedulePoll();
      return;
    }
    const box = $('#job-error');
    jobPanel.hidden = false;
    box.hidden = false;
    box.textContent = state.language === 'en'
      ? `Lost contact with the server after 3 attempts. The task may still be running — refresh to check. ${error.message}`
      : `连续 3 次无法获取任务状态，任务可能仍在后台运行。请刷新页面查看。${error.message}`;
    stopPoll();
  }
}

// fetch() 无法报告上传进度；大文件传输期间界面会看起来像卡死。
// 用 XHR 才能拿到 upload.onprogress，让用户看到真实百分比。
function uploadWithProgress(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(event.loaded / event.total, event.loaded, event.total);
      }
    });
    xhr.addEventListener('load', () => {
      let payload = null;
      try { payload = JSON.parse(xhr.responseText); } catch { /* 非 JSON 响应 */ }
      if (xhr.status >= 200 && xhr.status < 300 && payload) {
        resolve(payload);
      } else {
        reject(new Error((payload && payload.error) || `上传失败（HTTP ${xhr.status}）`));
      }
    });
    xhr.addEventListener('error', () => reject(new Error('上传失败，请检查网络后重试。')));
    xhr.addEventListener('abort', () => reject(new Error('上传已取消。')));
    xhr.send(file);
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.selectedFile || state.uploading) return;
  state.uploading = true;
  formError.hidden = true;
  refreshSubmitState();
  submitButton.textContent = t('composer.uploading');
  try {
    const goal = new FormData(form).get('goal');
    const resolution = $('#resolution').value;
    const strategy = strategySelect.value;
    if (goal === 'target' && !refreshTargetSizeState()) throw new Error(targetSizeNote.textContent);
    if (!refreshCodecState()) throw new Error(codecPickNote?.textContent || '');
    const query = new URLSearchParams({
      goal,
      resolution,
      strategy,
      qualityMode: qualityModeSelect.value,
      // 兼容性取向由所选编码直接推导：H.264 → compatibility，其余 → storage。
      codecProfile: state.selectedCodec === 'h264' ? 'compatibility' : 'storage',
      codec: state.selectedCodec
    });
    if (goal === 'target') query.set('targetSizeMb', targetSizeInput.value);
    if (strategy === 'modelarts-edu' && deepAnalysisCheckbox.checked) query.set('deep', '1');
    // 上传进度：大文件传 1-3 分钟，必须让用户看到在动。
    const totalBytes = state.selectedFile.size;
    const uploadStarted = Date.now();
    const job = await uploadWithProgress(
      `/api/jobs?${query.toString()}`,
      state.selectedFile,
      (ratio, loaded) => {
        const percent = Math.round(ratio * 100);
        const speed = loaded / Math.max(0.001, (Date.now() - uploadStarted) / 1000);
        const remain = speed > 0 ? Math.max(0, Math.round((totalBytes - loaded) / speed)) : 0;
        submitButton.textContent = state.language === 'en'
          ? `Uploading ${percent}% (${formatBytes(loaded)} / ${formatBytes(totalBytes)}, ${remain}s left)`
          : `上传中 ${percent}%（${formatBytes(loaded)} / ${formatBytes(totalBytes)}，剩余约 ${remain} 秒）`;
      }
    );
    sessionStorage.setItem('smartpress-job', job.id);
    showJobWorkspace(job);
  } catch (error) {
    formError.hidden = false;
    formError.textContent = error.message;
  } finally {
    state.uploading = false;
    submitButton.textContent = t('composer.submit');
    refreshSubmitState();
  }
});

async function cancelCurrentJob() {
  if (!state.currentJobId) return;
  cancelButton.disabled = true;
  try {
    await fetch(`/api/jobs/${state.currentJobId}/cancel`, { method: 'POST' });
    await pollJob();
  } finally {
    cancelButton.disabled = false;
  }
}

cancelButton.addEventListener('click', cancelCurrentJob);

async function newTask() {
  const status = state.currentJob?.status;
  if (status && !['completed', 'failed', 'cancelled'].includes(status)) {
    if (!window.confirm(t('job.confirmNew'))) return;
    await cancelCurrentJob();
  }
  showComposer();
}

newTaskButton.addEventListener('click', newTask);
newTaskBottom.addEventListener('click', newTask);

function showComposer(scroll = true) {
  stopPoll();
  state.currentJobId = null;
  state.currentJob = null;
  state.selectedFile = null;
  sessionStorage.removeItem('smartpress-job');
  jobPanel.hidden = true;
  composer.hidden = false;
  pageIntro.hidden = false;
  document.body.classList.remove('job-started');
  form.reset();
  fileInput.value = '';
  formError.hidden = true;
  $('#advanced-settings').open = false;
  for (const details of document.querySelectorAll('#job-panel details')) details.open = false;
  updateFilePresentation();
  refreshSubmitState();
  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchView(view, updateHash = true) {
  state.currentView = view;
  // 「编码试播」独立分页已并入工作台的编码卡片，但旧引用仍可能残留。
  // 缺失的元素直接跳过，绝不能让一次 null 访问中断后续初始化。
  for (const name of ['compress', 'codec']) {
    const viewNode = $(`#${name}-view`);
    const tabNode = $(`#${name}-tab`);
    if (!viewNode && !tabNode) continue;
    const active = name === view;
    if (viewNode) viewNode.hidden = !active;
    if (tabNode) {
      tabNode.setAttribute('aria-selected', String(active));
      tabNode.tabIndex = active ? 0 : -1;
    }
  }
  if (view === 'codec') {
    for (const video of document.querySelectorAll('#compress-view video')) video.pause();
  }
  if (updateHash) history.replaceState(null, '', `#${view}`);
}

for (const tab of document.querySelectorAll('[data-view-tab]')) {
  tab.addEventListener('click', () => switchView(tab.dataset.viewTab));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'compress' : event.key === 'End' ? 'codec' : state.currentView === 'compress' ? 'codec' : 'compress';
    switchView(next);
    $(`#${next}-tab`).focus();
  });
}

function renderStrategyStatus() {
  const status = $('#strategy-status');
  if (!state.health) {
    status.textContent = t('strategy.checking');
    return;
  }
  const model = state.health.modelArts?.modelId || state.health.modelArts?.serviceId || 'ModelArts';
  const provider = externalVlmName();
  const modelArts = state.modelArtsReachable ?? state.modelArtsConfigured;
  const vlm = state.externalVlmReachable ?? state.externalVlmConfigured;
  if (modelArts && vlm) status.textContent = t('strategy.both', { model, provider });
  else if (modelArts) status.textContent = t('strategy.modelarts', { model, provider });
  else if (vlm) status.textContent = t('strategy.edu', { provider });
  else status.textContent = t('strategy.neither');
  // 探测失败时把原因写出来，别让用户以为是自己操作错了。
  const failures = [];
  if (state.modelArtsConfigured && !modelArts && state.modelArtsProbeError) failures.push(`ModelArts：${state.modelArtsProbeError}`);
  if (state.externalVlmConfigured && !vlm && state.externalVlmProbeError) failures.push(`${externalVlmName()}：${state.externalVlmProbeError}`);
  if (failures.length) status.textContent = `${status.textContent}（${failures.join('；')}）`;
  status.classList.toggle('invalid', failures.length > 0);
}

async function loadHealth() {
  const options = strategySelect.querySelectorAll('option[value="modelarts-only"], option[value="v4-modelarts"], option[value="modelarts-edu"], option[value="edu-only"], option[value="ai-led"]');
  try {
    // 首次加载做一次真实探测，后续由缓存兜住，不会每次都打上游。
    const response = await fetch('/api/health?probe=1');
    const health = await response.json();
    if (!response.ok) throw new Error();
    state.health = health;
    state.modelArtsConfigured = Boolean(health.modelArts?.configured);
    const externalVlm = health.externalVlm || health.eduVlm || null;
    state.externalVlmConfigured = Boolean(externalVlm?.configured);
    // configured 只说明环境变量在；availability 才说明上游此刻能不能跑。
    // 有探测结果时以探测为准，避免「选得到、一提交就 failed」。
    const availability = health.availability || null;
    state.providerAvailability = availability;
    state.modelArtsReachable = availability?.modelArts
      ? Boolean(availability.modelArts.reachable)
      : state.modelArtsConfigured;
    state.externalVlmReachable = availability?.externalVlm
      ? Boolean(availability.externalVlm.reachable)
      : state.externalVlmConfigured;
    state.modelArtsProbeError = availability?.modelArts?.error || null;
    state.externalVlmProbeError = availability?.externalVlm?.error || null;
    state.externalVlmLabel = externalVlm?.providerLabel || '';
    applyTranslations();
    options.forEach((option) => {
      const available = strategyAvailable(option.value);
      option.disabled = !available;
      option.title = available ? '' : strategyUnavailableReason(option.value);
      // 卡片上的 radio 也要一起禁用，否则视觉上仍可点。
      const cardInput = document.querySelector(`input[name="strategyPick"][value="${option.value}"]`);
      if (cardInput) {
        cardInput.disabled = !available;
        cardInput.closest('[data-strategy-pick]')?.classList.toggle('is-disabled', !available);
      }
    });
    syncStrategyCards();
    if (health.quality?.defaultMode === 'fast' || health.quality?.defaultMode === 'full') {
      qualityModeSelect.value = health.quality.defaultMode;
    }
    state.codecAvailability = health.codec?.available || {};
    // 默认 H.265；若该编码器缺失才退回 H.264。
    if (state.codecAvailability[state.selectedCodec] === false) {
      state.selectedCodec = 'h264';
    }
    const preferredInput = document.querySelector(`input[name="codec"][value="${state.selectedCodec}"]`);
    if (preferredInput) preferredInput.checked = true;
  } catch {
    state.health = { failed: true };
    state.modelArtsConfigured = false;
    state.modelArtsReachable = false;
    state.externalVlmConfigured = false;
    state.externalVlmReachable = false;
    state.externalVlmLabel = '';
    state.providerAvailability = null;
    state.modelArtsProbeError = null;
    state.externalVlmProbeError = null;
    options.forEach((option) => { option.disabled = true; });
    for (const cardInput of document.querySelectorAll('input[name="strategyPick"]')) {
      if (cardInput.value !== 'features') {
        cardInput.disabled = true;
        cardInput.closest('[data-strategy-pick]')?.classList.add('is-disabled');
      }
    }
    syncStrategyCards();
    state.codecAvailability = {};
  }
  renderStrategyStatus();
  refreshSubmitState();
}

const CODEC_COMPATIBILITY_TYPES = {
  h264: 'video/mp4; codecs="avc1.64001f"',
  h265: 'video/mp4; codecs="hvc1.1.6.L93.B0"',
  av1: 'video/mp4; codecs="av01.0.05M.08"'
};

function renderCodecCompatibility() {
  const probe = document.createElement('video');
  for (const [codec, mimeType] of Object.entries(CODEC_COMPATIBILITY_TYPES)) {
    const result = probe.canPlayType(mimeType);
    const level = result === 'probably' ? 'yes' : result === 'maybe' ? 'maybe' : 'no';
    const key = result === 'probably' ? 'codec.likely' : result === 'maybe' ? 'codec.maybe' : 'codec.no';
    state.codecSupport[codec] = { level, labelKey: key, result };
    // 同一个编码在两处界面都有标记（实验室页 + 工作台卡片），必须一起更新。
    for (const support of document.querySelectorAll(`[data-codec-support="${codec}"]`)) {
      support.textContent = t(key);
      support.className = `support-pill ${level}`;
      support.title = state.language === 'en' ? `Browser report: ${result || 'unsupported'}` : `浏览器回报：${result || '不支持'}`;
    }
  }
}

function renderCodecPlayback(codec) {
  const cardNode = document.querySelector(`[data-codec-card="${codec}"]`);
  if (!cardNode) return;
  const video = cardNode.querySelector('video');
  const button = cardNode.querySelector('[data-codec-test]');
  const status = cardNode.querySelector('[data-playback-status]');
  if (!video || !button || !status) return;
  const playback = state.codecPlayback[codec] || { state: 'idle' };
  const labels = {
    idle: 'codec.notTested', testing: 'codec.testing', loading: 'codec.loading', playing: 'codec.playing',
    success: 'codec.playing', failure: 'codec.decodeError', blocked: 'codec.blocked', unknown: 'codec.unknown'
  };
  status.textContent = t(labels[playback.state] || 'codec.notTested');
  status.className = playback.state === 'success' || playback.state === 'playing' ? 'success' : playback.state === 'failure' ? 'failure' : '';
  button.disabled = playback.state === 'testing';
  if (!video.paused) button.textContent = t('codec.stop');
  else if (playback.state === 'success' || playback.state === 'failure' || playback.state === 'blocked' || playback.state === 'unknown') button.textContent = t('codec.retry');
  else button.textContent = t('codec.test');
}

// 压缩工作台的编码卡片：同一个状态机同时驱动「实验室」页与「工作台」页。
function renderCodecPickPlayback(codec) {
  const card = document.querySelector(`[data-codec-pick="${codec}"]`);
  if (!card) return;
  const button = card.querySelector(`[data-codec-play="${codec}"]`);
  const label = card.querySelector(`[data-codec-play-label="${codec}"]`);
  const status = card.querySelector(`[data-playback-status="${codec}"]`);
  const video = card.querySelector(`[data-codec-video="${codec}"]`);
  const playback = state.codecPickPlayback[codec] || { state: 'idle' };
  if (status) {
    const labels = {
      idle: 'codecPick.notTested', loading: 'codecPick.loading', playing: 'codecPick.playing',
      success: 'codecPick.ok', failure: 'codecPick.failed', blocked: 'codecPick.blocked', unknown: 'codecPick.unknown'
    };
    status.textContent = t(labels[playback.state] || 'codecPick.notTested');
    status.className = `codec-play-status${playback.state === 'success' || playback.state === 'playing' ? ' success' : playback.state === 'failure' ? ' failure' : ''}`;
  }
  if (button) {
    const playing = video && !video.paused;
    button.classList.toggle('is-playing', Boolean(playing));
    const icon = button.querySelector('.play-icon');
    if (icon) icon.textContent = playing ? '❚❚' : playback.state === 'success' ? '↻' : '▶';
  }
  if (label) {
    label.textContent = video && !video.paused
      ? t('codecPick.stop')
      : playback.state === 'success' || playback.state === 'failure' || playback.state === 'blocked'
        ? t('codecPick.retry')
        : t('codecPick.tryPlay');
  }
}

function setupCodecCompatibilityCheck() {
  renderCodecCompatibility();
  for (const codec of Object.keys(CODEC_COMPATIBILITY_TYPES)) state.codecPlayback[codec] = { state: 'idle' };

  for (const cardNode of document.querySelectorAll('[data-codec-card]')) {
    const codec = cardNode.dataset.codecCard;
    const video = cardNode.querySelector('video');
    const button = cardNode.querySelector('[data-codec-test]');
    if (!video || !button) continue;
    let stopTimer = null;

    const setPlayback = (playbackState) => {
      state.codecPlayback[codec] = { state: playbackState };
      renderCodecPlayback(codec);
    };
    const stop = () => {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      video.pause();
    };
    const waitUntilPlayable = () => new Promise((resolve, reject) => {
      if (video.readyState >= 3) {
        resolve();
        return;
      }
      const cleanup = () => {
        clearTimeout(timeout);
        video.removeEventListener('canplay', ready);
        video.removeEventListener('error', failed);
      };
      const finish = (error = null) => {
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const ready = () => finish();
      const failed = () => finish(new Error(video.error?.code === 3 || video.error?.code === 4 ? 'decode-error' : 'load-error'));
      const timeout = setTimeout(() => finish(new Error('timeout')), 6000);
      video.addEventListener('canplay', ready);
      video.addEventListener('error', failed);
      video.load();
    });

    video.addEventListener('playing', () => {
      setPlayback('playing');
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        video.pause();
        setPlayback('success');
      }, 1200);
    });
    video.addEventListener('pause', () => {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      renderCodecPlayback(codec);
    });
    video.addEventListener('ended', () => setPlayback('success'));
    video.addEventListener('error', () => setPlayback('failure'));

    button.addEventListener('click', async () => {
      if (!video.paused) {
        stop();
        return;
      }
      if (stopTimer) clearTimeout(stopTimer);
      button.disabled = true;
      setPlayback('loading');
      try {
        video.muted = true;
        await waitUntilPlayable();
        if (video.ended || video.currentTime > 0) video.currentTime = 0;
        await video.play();
      } catch (error) {
        if (error.name === 'NotAllowedError') setPlayback('blocked');
        else if (error.message === 'decode-error') setPlayback('failure');
        else setPlayback('unknown');
      } finally {
        renderCodecPlayback(codec);
      }
    });
  }
}

// 工作台编码卡片：点一下就地试播，不等跳到实验室页。
function setupCodecPickPreview() {
  for (const codec of Object.keys(CODEC_COMPATIBILITY_TYPES)) state.codecPickPlayback[codec] = { state: 'idle' };
  for (const card of document.querySelectorAll('[data-codec-pick]')) {
    const codec = card.dataset.codecPick;
    const video = card.querySelector(`[data-codec-video="${codec}"]`);
    const button = card.querySelector(`[data-codec-play="${codec}"]`);
    if (!video || !button) continue;
    let stopTimer = null;

    const setPlayback = (playbackState) => {
      state.codecPickPlayback[codec] = { state: playbackState };
      renderCodecPickPlayback(codec);
      // 试播结果直接影响提示文案与可用性判断。
      refreshCodecState();
    };
    const stop = () => {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      video.pause();
      renderCodecPickPlayback(codec);
    };

    video.addEventListener('playing', () => {
      setPlayback('playing');
      if (stopTimer) clearTimeout(stopTimer);
      // 静音循环短片：播 1.5 秒即可判定能否解码，不打断用户操作。
      stopTimer = setTimeout(() => {
        video.pause();
        setPlayback('success');
      }, 1500);
    });
    video.addEventListener('pause', () => {
      if (stopTimer) clearTimeout(stopTimer);
      stopTimer = null;
      renderCodecPickPlayback(codec);
    });
    video.addEventListener('error', () => setPlayback('failure'));

    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!video.paused) {
        stop();
        return;
      }
      if (stopTimer) clearTimeout(stopTimer);
      button.disabled = true;
      setPlayback('loading');
      try {
        video.muted = true;
        video.currentTime = 0;
        await video.play();
      } catch (error) {
        if (error.name === 'NotAllowedError') setPlayback('blocked');
        else setPlayback('failure');
      } finally {
        button.disabled = false;
        renderCodecPickPlayback(codec);
      }
    });
  }
}

setupCodecPickPreview();
setupCodecCompatibilityCheck();
void loadHealth();
const initialView = location.hash === '#codec' ? 'codec' : 'compress';
switchView(initialView, false);
applyTranslations();
refreshSubmitState();
if (state.currentJobId) {
  composer.hidden = true;
  pageIntro.hidden = true;
  jobPanel.hidden = false;
  document.body.classList.add('job-started');
  void pollJob();
}
