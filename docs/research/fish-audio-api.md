# Fish Audio TTS API 调研

- 调研日期：2026-08-09
- 范围：Fish Audio 官方网站、官方文档与官方 canonical OpenAPI schema；未引用第三方资料
- 状态：调研结论，不是最终产品决策

## 结论摘要

1. **有可选的公共音色库，但没有发现官方定义的、稳定不变的“预设角色枚举”。** Fish Audio 官方 Voice Library 展示 2,000,000+ 社区音色和若干推荐音色；API 用 `GET /model` 搜索/分页获取音色模型，再把返回的模型 `_id` 作为 TTS 的 `reference_id`。基础 TTS 模型（如 `s2.1-pro`）和音色模型（`reference_id`）是两个不同概念。[Voice Library](https://fish.audio/voice-library/)、[List Models](https://docs.fish.audio/api-reference/endpoint/model/list-models)、[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
2. **官方没有公开声明 `/v1/tts` 的最大输入字符数。** canonical OpenAPI 中 `TTSRequest.text` 只有 `type: string`，没有 `maxLength`；TTS 指南和 API 参考页也没有给出请求级字符上限。因此 `30,000` 只能作为 Demo 的产品侧上限，不能表述为 Fish Audio 官方保证单请求支持 30,000 字符。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
3. **新 Demo 应优先使用 S2.1-Pro 系列。** `s2.1-pro` 是推荐生产模型，`s2.1-pro-free` 是同模型的免费开发选项但没有 TTFA/DPA 保证；S2 系列支持多说话人和自由文本的 `[bracket]` 情绪/副语言提示。`s1` 是上一代，使用固定的 `(parenthesis)` 标签。[Capabilities](https://docs.fish.audio/overview/capabilities)、[Models Overview](https://docs.fish.audio/developer-guide/models-pricing/models-overview)
4. **设计稿中若有语速、音量、响度归一化、文本归一化、模型和延迟选项，均有 API 对应；“语气/情绪标签”不是独立请求字段，而是写进 `text`。** 音高、稳定度、相似度、style exaggeration 等没有出现在当前 TTS API contract 中，不应假设可用。[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
5. **Fish Audio 官方 Web Dashboard 有 Auto Tag，但它不是公开 TTS API 能力。** 当前官方 TTS 页面提供 `Auto Tag` / `Auto Tag All`，先通过 Web App 的未文档化 `POST /enhance/text` 把原文增强为 `enhanced_script`，再交给 TTS；canonical OpenAPI、公开文档和官方 TypeScript/Python/Go SDK 均没有该 endpoint 或 `auto_tag` 请求项。因此不能把项目中的开发者 API key 可调用它、或它的计费/限流/兼容性，视为官方承诺。[Fish Audio TTS Dashboard](https://fish.audio/app/text-to-speech/)、[Canonical OpenAPI](https://api.fish.audio/openapi.json)

## 1. 音色、角色与模型选择

### 官方已文档化

- Fish Audio 的 Voice Library 自称有 2,000,000+ 音色，包含角色、专业旁白等类别，其中很多由社区创建；页面支持按情绪、说话风格、年龄、用途等筛选，并可试听。[Voice Library](https://fish.audio/voice-library/)
- Voice Library 页面当前展示了 `ETHAN`、`SARAH`、`SELENE`、`BRIAN`、`DOLLY` 等推荐卡片，但页面没有把它们定义为稳定的 API “preset voices” 枚举，也没有在公开页面提供这些卡片对应的固定 `reference_id`。[Voice Library](https://fish.audio/voice-library/)
- `GET /model` 需要 Bearer token，可按 `title`、`tag`、`language`、`title_language`、`author_id` 过滤，按 `score`、`task_count`、`created_at` 排序；`page_size` 为 1–100。返回项包含 `_id`、标题、标签、封面、样例、语言、作者等，可用于实现音色选择器。[List Models](https://docs.fish.audio/api-reference/endpoint/model/list-models)
- TTS 请求用 `reference_id` 选择保存的公共或自建音色模型。单说话人传字符串；S2 系列的多说话人传 ID 数组，并在文本中插入 `<|speaker:0|>`、`<|speaker:1|>` 等标签。也可用 `references` 传入参考音频做 zero-shot，但直接传音频要求 MessagePack。[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
- `model` 请求头选择基础 TTS 模型。当前 canonical schema 枚举为 `s1`、`s2-pro`、`s2.1-pro`、`s2.1-pro-free`；省略或传入无法识别的值会回退到 `s2.1-pro`。[Canonical OpenAPI](https://api.fish.audio/openapi.json)

### 未文档化 / 产品侧推断

- **未发现**一个官方保证长期稳定的“预设角色清单”或专门的 presets endpoint。Voice Library 是动态、含社区内容的模型库，不能把页面上当前露出的名字当作 API contract。
- Demo 可以产品侧精选若干 `reference_id` 作为“推荐音色”，但这是产品配置，不是 Fish Audio 内置枚举。建议通过远端配置维护 ID，并保留模型失效、下架或不可访问的兜底；这是实现建议，不是官方要求。
- 正式选用任何社区音色前仍需单独确认授权/商用权和模型可用性。官方 Voice Library 只说明商用权取决于套餐，未对某个具体社区模型作统一授权承诺。[Voice Library](https://fish.audio/voice-library/)

## 2. 最大输入字符数

### 官方已文档化

- `POST /v1/tts` 的 `text` 为必填字符串。
- 截至调研日，canonical OpenAPI 的 `TTSRequest.text` 没有 `minLength` 或 `maxLength`，API 参考和 TTS 指南也没有给出整次请求的最大字符数。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Text to Speech Guide](https://docs.fish.audio/developer-guide/core-features/text-to-speech)
- `chunk_length`（canonical 默认 300、范围 100–300）是推理时的文本分段大小，**不是**请求总字符上限。
- `min_chunk_length`（默认 50、范围 0–100）是开启新分段前的最少字符数，也**不是**总字符上限。
- `max_new_tokens`（默认 1024）限制的是每个文本分段生成的音频 token 数，不等于输入字符数。
- 情绪标记不计入 token 限制，但官方没有在同页给出该 token 限制的请求级具体数值。[Emotion Control](https://docs.fish.audio/developer-guide/core-features/emotions)

### Demo 暂定策略

- 依照产品要求，编辑器可暂按 **30,000 字符**显示和校验，但 UI/文案应写成“本 Demo 上限”，不要写“Fish Audio 官方上限”。
- “字符”计数规则仍需产品定义：建议明确按 Unicode code point、UTF-16 code unit 还是 grapheme cluster 计数；Fish Audio 文档没有定义。
- 30,000 字符能否由 `/v1/tts` **单次请求**稳定接受仍是未验证项。接入真实 API key 后应做中英文边界测试（29,999 / 30,000 / 30,001），同时记录响应码、首包耗时、总耗时和音频是否完整。必要时由服务端安全分段合成；这部分属于验证建议，不是官方保证。

## 3. 情绪、语气与副语言提示

### S2.1-Pro / S2-Pro（Demo 推荐）

- 使用方括号 `[...]`，提示可以放在文本中需要生效的位置；句子级情绪通常放句首效果更好。
- S2 把方括号内容当作自然语言描述，不是专用控制 token，**不受固定标签全集限制**。因此设计中的标签面板应视为“常用快捷提示”，不应阻止用户输入未列出的自然语言提示。[Models Overview](https://docs.fish.audio/developer-guide/models-pricing/models-overview)
- 官方常用示例包括：`[whisper]`、`[laugh]`、`[emphasis]`、`[sigh]`、`[gasp]`、`[pause]`、`[angry]`、`[excited]`、`[sad]`、`[surprised]`、`[inhale]`、`[exhale]`；还明确举例 `[whispers sweetly]`、`[laughing nervously]`，说明可自由描述。[Models Overview](https://docs.fish.audio/developer-guide/models-pricing/models-overview)
- 官方 Emotion Control 页还列出一组推荐快捷项：
  - 基础情绪示例：`[happy]`、`[sad]`、`[angry]`、`[excited]`、`[calm]`、`[nervous]`、`[confident]`、`[surprised]` 等；
  - 语气：`[in a hurry tone]`、`[shouting]`、`[screaming]`、`[whispering]`、`[soft tone]`、`[emphasis]`；
  - 人声/副语言效果：`[laughing]`、`[chuckling]`、`[sobbing]`、`[crying loudly]`、`[sighing]`、`[groaning]`、`[panting]`、`[gasping]`、`[yawning]`、`[snoring]`、`[clear throat]`；
  - 特殊效果：`[audience laughing]`、`[background laughter]`、`[crowd laughing]`、`[break]`、`[long-break]`。[Emotion Control](https://docs.fish.audio/developer-guide/core-features/emotions)
- 官方建议每句最多组合 3 个情绪提示；情绪处理不会增加额外延迟，并可用于所有计费档位。这是最佳实践，不是 API schema 的硬校验。[Emotion Control](https://docs.fish.audio/developer-guide/core-features/emotions)

### S1（兼容旧模型时才需要）

- 使用圆括号 `(...)`，且是固定标签集；不能把 S2 的任意自然语言提示兼容性直接套到 S1。
- 官方页面列出了 S1 的基础情绪、进阶情绪、语气、人声效果和特殊效果全集。若 Demo 不提供 S1 模型切换，无需把这套旧语法暴露给用户；若提供切换，必须随模型切换语法和提示列表。[Emotion Control：S1 legacy syntax](https://docs.fish.audio/developer-guide/core-features/emotions#s1-legacy-syntax)

### 标签兼容性结论

| 场景 | 官方支持 | UI 含义 |
| --- | --- | --- |
| S2.1-Pro / S2-Pro | `[...]` 自然语言提示；非固定集合 | 展示常用建议，可允许自由输入 |
| S1 | `(...)` 固定集合 | 必须使用官方列出的标签和圆括号 |
| 多说话人 | S2 系列用 `<|speaker:n|>` | 这是说话人切换标记，不是情绪词 |
| 请求字段 | 无单独 `emotion` / `style` 字段 | 提示直接写入 `text` |

### Auto Tag 自动插入能力（2026-08-09 补充核验）

#### 官方第一方产品中确有此功能

- 当前 Fish Audio 官方 TTS Dashboard 的公开页面显示 `Auto Tag` / `Auto Tag All`。官方 Web App 前端先把文本提交给独立的 `POST /enhance/text`，读取响应中的 `enhanced_script`，允许保留或撤销增强结果，然后再把处理后的文本作为普通 TTS `text` 使用。[Fish Audio TTS Dashboard](https://fish.audio/app/text-to-speech/)
- Dashboard 当前实现对普通编辑器处理全文；在多段/多说话人编辑模式下，它对每个非空段落分别增强后再还原段落结构。页面要求先登录才执行增强。这说明它是 Fish Audio 的第一方文本预处理体验，而不是 S2 在合成时自行分析并改写输入。
- 设计稿中的 `Auto tag current paragraph` / `Auto tag all` 与这项第一方体验属于同一类产品能力，但官方公开资料没有把这两个具体作用域定义成稳定的开发者 contract；当前公开页面能明确验证的是 `Auto Tag` / `Auto Tag All` 及分段增强逻辑。

#### 不是公开的 TTS 请求选项

- canonical OpenAPI 的 `TTSRequest` 只有 `text`、`reference_id`、`prosody`、采样和输出格式等字段，没有 `auto_tag`、`enhance` 或自动情绪检测字段；canonical `paths` 也不包含 `/enhance/text`。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
- 官方公开的 [TypeScript SDK](https://github.com/fishaudio/fish-audio-typescript)、[Python SDK](https://github.com/fishaudio/fish-audio-python) 和 [Go SDK](https://github.com/fishaudio/fish-audio-go) 均没有 Auto Tag / text enhancement resource 或方法。它们暴露的 TTS 能力仍是调用方把已有提示写入 `text` 后生成音频。
- `/enhance/text` 只在官方 Web App 当前构建资源中出现，没有公开 API reference、SDK 方法或稳定性说明。静态资料无法确认 `.env` 中的开发者 API key 是否可调用；Dashboard 流程要求 Fish Audio 登录态，也没有公开计费、限流、错误码、SLA 或向后兼容承诺。因此应把它定性为**官方 Web App 的未文档化内部 endpoint**，而不是第三方可依赖的 public API。

#### 与其他第一方能力的边界

- Fish Audio 的 S2 TTS 负责**执行已经写进文本的**自由文本 `[bracket]` 情绪/副语言提示；它不负责在 `/v1/tts` 请求中自动挑选并插入这些提示。[Models Overview](https://docs.fish.audio/developer-guide/models-pricing/models-overview)
- Fish Audio 的第一方 Speech-to-Text Dashboard 另有从**音频**生成带自动情绪标签转录的产品功能；这不是“输入 TTS 文本并自动加标签”。公开 `POST /v1/asr` 的 canonical 响应也只声明文本、时间段、时长和检测语言，没有情绪标签字段。[Speech to Text Dashboard guide](https://fish.audio/zh-CN/blog/podcast-transcription-tool-fish-audio/)、[Speech to Text API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/speech-to-text)

#### 本次产品决策必须尊重的事实边界

- “官方产品做得到”与“官方开发者 API 可调用”是两件事：前者已确认，后者未公开。
- 若产品需要 Auto Tag，必须另行决定是承担未文档化 endpoint 的鉴权和变更风险，还是采用项目自己的文本预处理能力，再把结果作为普通 `text` 调用 `/v1/tts`；本调研不替产品作该选择。
- 本次核验未读取或使用本地 `FISH_API_TOKEN`。

## 4. TTS 生成设置与 API 对应

以下以官方声明为 canonical 的 OpenAPI schema 为准。[API Introduction](https://docs.fish.audio/api-reference/introduction)、[Canonical OpenAPI](https://api.fish.audio/openapi.json)

| 设置 | API 字段 | 类型 | 官方默认 / 范围 | 对 Demo 的判断 |
| --- | --- | --- | --- | --- |
| 基础模型 | `model` header | 枚举字符串 | 默认 `s2.1-pro`；`s1` / `s2-pro` / `s2.1-pro` / `s2.1-pro-free` | 与设计稿的 S2.1 Pro / S2 Pro 对应；开发期还可固定免费版 `s2.1-pro-free` |
| 文本 | `text` | 字符串，必填 | 无默认值；无公开总长度上限 | 对应编辑器；30,000 只能标成产品上限 |
| 已保存音色 | `reference_id` | 字符串、字符串数组或 `null` | 默认 `null`；数组仅用于 S2 多说话人 | 对应音色选择器；多说话人时与 `<|speaker:n|>` 配合 |
| 即时克隆音色 | `references` | `ReferenceAudio[]`、二维数组或 `null` | 无已声明默认值；二进制直传要求 MessagePack | Demo 首版可不暴露，优先用 `reference_id` |
| 韵律设置容器 | `prosody` | 对象或 `null` | 默认 `null` | 包含语速、音量和响度归一化 |
| 语速 | `prosody.speed` | 数字 | 默认 `1.0`；官方 SDK 文档范围 `0.5–2.0` | 可直接对应滑杆/步进器 |
| 音量 | `prosody.volume` | 数字，单位 dB | 默认 `0.0`；官方 SDK 文档范围 `-20.0–20.0` | 可直接对应；canonical schema 本身未写 `minimum` / `maximum`，建议客户端仍按 SDK 范围约束 |
| 响度归一化 | `prosody.normalize_loudness` | 布尔值 | 默认 `true`；S2 生效，S1 接受但无效果 | 可对应开关；若支持 S1，需禁用或说明无效 |
| 文本归一化 | `normalize` | 布尔值 | 默认 `true`；官方只明确写改善英文、中文数字的稳定性 | 可对应“文本归一化”；不应扩张为所有语言保证 |
| 表现力 | `temperature` | 数字 | 默认 `0.7`；`0–1` | API 支持，但属于进阶参数 |
| 多样性 | `top_p` | 数字 | 默认 `0.7`；`0–1` | API 支持，但属于进阶参数 |
| 文本分段 | `chunk_length` | 整数 | canonical 默认 300；`100–300` | 工程参数，通常不必放普通用户设置 |
| 延迟模式 | `latency` | 枚举字符串 | canonical 默认 `normal`；`normal` / `balanced` / `low` | 设计稿的 Normal / Balanced 有直接对应，但漏了 API 的 Low；是否暴露 Low 是产品选择 |
| 输出格式 | `format` | 枚举字符串 | 默认 `mp3`；`wav` / `pcm` / `mp3` / `opus` | 若 Demo 只有播放/分享，可固定 MP3 |
| 采样率 | `sample_rate` | 整数或 `null` | 默认 `null`，使用格式默认值；WAV/PCM 支持 8/16/24/32/44.1 kHz，MP3 支持 32/44.1 kHz，Opus 为 48 kHz | 工程/导出参数，不必放普通 UI |
| MP3 码率 | `mp3_bitrate` | 枚举整数，kbps | 默认 `128`；`64` / `128` / `192` | 工程/导出参数 |
| Opus 码率 | `opus_bitrate` | 枚举整数，bps | canonical 默认 `-1000`（自动）；`-1000` / `24000` / `32000` / `48000` / `64000` | 工程/导出参数 |
| 分段音频 token 上限 | `max_new_tokens` | 整数 | 默认 `1024`；官方未声明范围 | 不应标成字符上限 |
| 重复惩罚 | `repetition_penalty` | 数字 | 默认 `1.2`；官方未声明范围 | 进阶工程参数 |
| 最小分段 | `min_chunk_length` | 整数 | 默认 `50`；`0–100` | 工程参数 |
| 跨分段上下文 | `condition_on_previous_chunks` | 布尔值 | 默认 `true` | 工程参数；用于跨分段音色一致性 |
| 提前停止 | `early_stop_threshold` | 数字 | 默认 `1.0`；`0–1` | 进阶工程参数 |
| 请求级功能开关 | `features` | 字符串数组 | 默认 `[]`；当前文档示例为 `"quality-guard"`，实际可用性由推理后端决定 | 不宜作为稳定的普通用户设置 |

语速与音量范围来自 Fish Audio 的[官方 Python SDK Types](https://docs.fish.audio/api-reference/sdk/python/types)；访问日期：2026-08-09。其余默认值与校验范围以上述 canonical OpenAPI 为准。

### 与设计稿“生成设置”的逐项结论

- **S2.1 Pro / S2 Pro：可对应。** 它们是 `model` header 的两个合法值；还应决定开发 Demo 是否改用免费的 `s2.1-pro-free`。
- **音量、语速、响度归一化、文本归一化：均可对应。** 字段分别为 `prosody.volume`、`prosody.speed`、`prosody.normalize_loudness`、`normalize`。
- **Tag 兼容：没有对应的 API 布尔字段。** 如果该开关意图是兼容 S1 的 `(...)` 旧标签，它只能由客户端做转换、校验或提示；设计稿当前两个 S2 模型都原生使用自由文本 `[...]`，因此不建议把它包装成一个会传给 API 的开关。
- **延迟 Normal / Balanced：可对应，但不是全集。** API 还支持 `low`；`normal` 质量最好，`balanced` 降低延迟，`low` 延迟最低。

### 官方文档内部的默认值冲突

- canonical OpenAPI 与当前 API 参考页：`latency="normal"`、`chunk_length=300`。
- TTS 开发指南的“Latency & chunk length”段落：`latency="balanced"` 为默认、`chunk_length=200` 为默认。
- 因 Fish Audio 的 API Introduction 明确称 OpenAPI schema 为 canonical，工程实现应先采用 **`normal` / `300`**，并在真实请求 smoke test 中确认。若 SDK 实际默认不同，应显式传值，避免客户端升级改变行为。[API Introduction](https://docs.fish.audio/api-reference/introduction)、[Text to Speech Guide](https://docs.fish.audio/developer-guide/core-features/text-to-speech)、[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)

## 5. 尚需验证的事项

这些不是已确认的官方能力：

1. 使用项目 API key 调用 `GET /model`，为 Demo 选出 3–8 个具体、可访问、可试听且授权合适的 `reference_id`；当前公开资料不足以给出稳定 ID 清单。
2. 对 30,000 字符执行真实 API 边界测试。官方未声明上限，静态文档无法证明一次请求可以稳定生成完整音频。
3. 在真实 API 上 smoke test `prosody.volume=-20/0/20` 与 `prosody.speed=0.5/1/2`。这些范围来自官方 SDK 文档，但 canonical OpenAPI 没把边界编码成 schema 校验规则。
4. 对中文分别测试 S2 自然语言提示（例如 `[轻声安慰]`）与官方英文示例的效果一致性。官方说明 S2 可自由描述，但没有为每种语言承诺等效效果。
5. 明确 Demo 是固定 `s2.1-pro-free` 还是使用 `s2.1-pro`。免费模型适合原型，但官方不提供 TTFA/DPA 保证。

## 6. Figma 画布批注与额外调研项

使用 Figma 桌面 App 检查时，右侧 **Comments** 面板没有评论线程；需求信息实际以画布上的连线式批注呈现。当前可明确辨认或由连线目标确认的内容包括：

- 空段落第一行显示可输入或粘贴内容的 placeholder。
- 在段落内容下方按回车另起一行，placeholder 提示可插入新的 speaker。
- `Auto tag` 点击后出现菜单：`Auto tag current paragraph`、`Auto tag all`。
- 长内容需要滚动，并有字数超限相关提示/生成态处理。
- 生成结果支持左右滑动、自动播放，并需要考虑翻页时的加载状态。
- 音色行有两个操作热区：左侧点击试听，右侧点击选择；选择后自动生效并关闭 Sheet。
- 默认至少展示 3 个初始音色；来源定义为“最近使用 + 我创建的 + 默认音色”。
- 画布另有 `professional voice` 批注，表明需要进一步定义专业音色分类或入口。

由这些批注新增的调研结论与未决项：

1. **Fish Audio Web Dashboard 有 Auto Tag，但公开 TTS API 没有。** 官方 Web App 使用未文档化的 `/enhance/text` 先返回 `enhanced_script`；canonical `/v1/tts` contract 仍只有调用方提供的 `text`，没有 Auto Tag 开关。项目不能假设开发者 API key 可调用该内部 endpoint；是否复用它或另做文本预处理，仍是待确认的产品/技术决策。
2. **说话人插入可映射到 S2 多说话人语法，但官方没有声明最大说话人数。** 实现需要把编辑器 speaker 顺序编译为 `<|speaker:n|>` 和 `reference_id[]`；最大 speaker 数仍需真实 API 边界测试。
3. **音色试听有数据基础，但需验证覆盖率。** `GET /model` 返回 `samples`、封面、标签、语言和作者等字段，可用于左侧试听；官方没有保证每个公共模型都有可播放 sample。若 sample 缺失，需要决定禁用试听，还是用固定短文本临时调用 TTS 生成试听音频。
4. **三个初始音色来源需要由客户端聚合。** “我创建的”可通过 `GET /model?self=true` 获取；“最近使用”没有发现专门的 Fish Audio API，需要 App 本地或项目后端记录；“默认音色”应是产品侧维护的精选 `reference_id`，而不是依赖公共库当前排序。
5. **`professional voice` 不能直接映射为稳定 API 分类。** 模型返回值没有结构化的年龄、性别或 `professional` 布尔字段。可尝试使用 `tag` 搜索或产品侧精选列表，但需用真实账号检查实际标签数据、结果质量、授权和模型下架兜底。
6. **普通 TTS 一次请求只返回一条音频，没有候选数量 `n` 参数。** 如果“左右滑动、自动播放”代表同一文本的多个生成候选，需要发起多次 TTS 请求；Voice Design 的 `n=1–4` 只用于生成音色候选，不能替代正文 TTS 候选生成。[Voice Design API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/voice-design)
7. **超限、滚动、翻页预加载属于 App 行为，不是 Fish Audio API 设置。** 仍需在 iOS 交互原型中验证键盘避让、长文滚动、音频预取和播放互斥。

## 7. Expo iOS 的凭据安全调用边界

本节只界定官方支持的可行架构和取舍，不替产品选择部署方案。无论采用哪条路线，网络边界都必须是：

`Expo iOS App → 项目自己的服务端端点 → Fish Audio`

### 不可跨越的安全约束

- Fish Audio 的 TTS 请求要求 `Authorization: Bearer <token>`；官方要求 API key 保密、不要提交到版本控制，并推荐从服务端环境变量读取。项目里的变量名可以继续是 `FISH_API_TOKEN`，服务端只需将其映射到 Bearer header，不需要改成 SDK 示例里的 `FISH_API_KEY`。[Fish Audio Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[Text to Speech API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)
- `FISH_API_TOKEN` **不能**改名为 `EXPO_PUBLIC_*`、写进 `app.json` / `extra` 后交给客户端、由 EAS Build secret 注入客户端代码，或在运行时下发给 App。Expo 明确说明 `EXPO_PUBLIC_*` 会以明文内联进 JS bundle，且任何进入客户端代码的值都应视为终端用户可读；EAS 的 Secret 可保护构建过程，但无法保护最终被嵌入 App 的值。[Expo environment variables](https://docs.expo.dev/guides/environment-variables/)、[EAS environment variables](https://docs.expo.dev/eas/environment-variables/)
- `FISH_API_TOKEN` 只允许在服务端路由/服务端进程中读取。请求、响应、错误与分析日志均不得包含环境变量、Bearer header 或完整上游请求对象。EAS Hosting 会收集 API Route 的 `console.log` / `console.info` / `console.error`，因此“不主动记录凭据”是代码约束，不是托管平台自动保证。[EAS Hosting API Routes](https://docs.expo.dev/eas/hosting/api-routes/)
- 仅隐藏 Fish token 还不够：生产端点仍需项目自己的调用者鉴权、请求校验、频率/额度限制和滥用保护，否则任何拿到公开端点的人都可能消耗项目的 Fish Audio 额度。Expo API Routes 支持 middleware、认证与自定义响应；具体用户身份方案仍是产品/架构决策。[Expo Router API Routes](https://docs.expo.dev/router/web/api-routes/)

### 两条可行架构

| 路线 | 本地 iOS Simulator | Expo Go / Development Build | 后续构建与部署 | 主要取舍 |
| --- | --- | --- | --- | --- |
| **A. 同仓 Expo Router API Route（`+api.ts`）** | `npx expo start` 同时提供开发服务端；原生客户端的相对请求会自动指向开发服务器，所以无需把 token 或本机地址编入页面代码。Expo 也正式文档化了 release simulator 通过 `origin=http://localhost:8081` 访问本地 `npx expo serve` 的测试方式。 | API Route 本身在服务器执行，不是原生模块；普通网络请求、`expo/fetch`、`expo-file-system`、`expo-audio` 都可在 Expo Go 使用，Development Build 也可使用。若以后启用需要改原生配置的音频能力，则需 Development Build。 | 设置 `web.output="server"` 后，把 server bundle 部署到 EAS Hosting，或使用兼容 Expo server runtime 的自托管服务；生产原生 App 需要配置安全的 `origin`。自动为原生 build 部署并关联版本化 server 的流程当前仍标为 alpha，也可手动部署并固定 origin。[Expo Router API Routes](https://docs.expo.dev/router/web/api-routes/) | 客户端与 BFF 同仓、相对 URL 和本地开发最顺；但原生 server 自动部署仍是 alpha。EAS Hosting 使用 Cloudflare Workers/V8，而非完整 Node.js；只有部分 Node 兼容性。EAS Hosting 的服务端变量只接受 Plain text / Sensitive，不能用 Secret visibility，但变量仍只存在服务端、不进入客户端 bundle。[EAS Hosting introduction](https://docs.expo.dev/eas/hosting/introduction/)、[Using EAS environment variables](https://docs.expo.dev/eas/environment-variables/usage/) |
| **B. 独立 HTTPS 后端 / BFF** | 在 Mac 上运行本地代理时，Simulator 指向本地服务；也可以使用可到达的开发 HTTPS URL。客户端只配置公开的 API origin，Expo 建议把本机 IP 一类的非秘密配置放在 gitignored 的 `.env.local`。 | 只是标准 HTTPS fetch，因此 Expo Go 与 Development Build 都可调用；不依赖 Expo Router server 功能。 | 后端独立部署到所选运行时/云服务，把 token 放入该平台的服务端 secret manager；App 的公开 origin 指向稳定 HTTPS 域名。 | 部署、版本、监控和鉴权与 App 分离，容易加入任务队列、对象存储和长期 History；代价是多一套基础设施与发布流程。若使用 Expo 导出的 server bundle 部署到第三方，官方称相关 provider adapters 为 unofficial / experimental；若后端本来就是普通独立服务，则不受这个 Expo adapter 限制。[Expo environment variables](https://docs.expo.dev/guides/environment-variables/)、[Expo Router API Routes：third-party hosting](https://docs.expo.dev/router/web/api-routes/#hosting-on-third-party-services) |

本地用轻量代理、生产改用独立后端是路线 B 的部署变体，能够先做真实 API 联调，但会引入“开发与生产运行时不同”的行为差异；应保持同一个 App-facing HTTP contract，并在发布前用生产运行时复测。

### 流式响应、文件与播放的实现边界

- Fish Audio 的标准 `POST /v1/tts` 返回音频，支持 MP3、WAV、PCM、Opus；官方 SDK 还提供逐块读取音频的 `tts.stream()`。带时间戳端点则返回 SSE，每个事件含 base64 音频块和 alignment；实时文本输入另有需要 Bearer 鉴权的 WebSocket API。[Text to Speech Guide](https://docs.fish.audio/features/text-to-speech)、[TTS stream with timestamps](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech-stream-with-timestamps)、[WebSocket TTS Streaming](https://docs.fish.audio/api-reference/endpoint/websocket/tts-live)
- Expo 的 `expo/fetch` 在 iOS 支持 `ReadableStream`；`expo-file-system` 可把完整响应 bytes 写入缓存文件；`expo-audio` 可播放远端 URL 或本地文件，且三者均在 Expo Go 可用。因此 HTTP 音频可采用三种 App-facing 交付方式：服务端透传字节流、客户端下载完整文件后播放、或服务端持久化后返回可访问的文件 URL。三者都是技术可行性，不是本节的产品决策。[Expo streaming fetch](https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api)、[Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/)、[Expo Audio](https://docs.expo.dev/versions/latest/sdk/audio/)
- **透传流**首包更早、客户端可显示真实下载进度，但必须确认所选托管运行时端到端保留 streaming，并处理取消、断线与不完整文件；代理不能把 Fish Bearer header 转发给客户端。
- **完整 MP3 文件**路径最简单，适合当前“生成完成后播放/保存/分享”和本地 History，但需要等完整响应并占用设备缓存；长文本下应避免先把整段音频复制成多个 JS base64 字符串。
- **服务端落盘 / 对象存储再返回 URL**更适合跨设备 History、后台生成和失败重试，但会新增存储生命周期、访问控制、删除与成本问题。
- Fish Audio 的 WebSocket 不能由 App 直连，因为建立连接所需 Bearer token 会落到客户端。若后来选择实时文本流，服务端必须终止客户端连接并代表 App 建立 Fish WebSocket；当前 Expo Router API Routes 文档主要约束 HTTP API Route，未对生产 WebSocket upgrade 给出同等承诺，因此还需按最终托管运行时单独验证。

### 需要用户选择、不能由调研替代的事项

1. 服务边界采用同仓 Expo Router API Route，还是独立 BFF。
2. 生产托管使用 EAS Hosting，还是独立后端平台；若选择 EAS Hosting，是手动部署/固定 origin，还是接受当前 alpha 的自动 server deployment。
3. 首版生成结果采用流式透传、完整 MP3 下载，还是服务端持久化 URL；这个选择会直接决定 History 是纯本地还是可跨设备恢复。
4. App-facing 端点的用户鉴权方式，以及用量/频率上限。

## 8. 真实 API 与本地 Expo 边界验证

- 验证日期：2026-08-09
- 运行方式：Expo SDK 57 的本地 `expo serve` API Routes，iOS App-facing contract 与 Fish Token 隔离
- 模型：`s2.1-pro-free`
- 凭据处理：只由本地 API Route 从 `.env` 读取；未打印、未回传、未写入测试产物

### 安全边界与校验

- Expo 的 server export 成功产出 `/api/voices` 与 `/api/tts` 两个专用 Route；对导出目录执行真实 Token 的精确值扫描，没有发现 Token 进入 bundle。
- `/api/voices` 的未知 query 参数和 `/api/tts` 的未知 JSON 字段均被严格 schema 拒绝，返回 HTTP 400 与稳定的 `INVALID_REQUEST` 错误结构。
- 使用格式合法但不存在的 `reference_id` 调用 TTS 时，上游拒绝被归一化为 HTTP 422 / `FISH_REQUEST_FAILED`；响应包含安全 request ID，不包含上游 Authorization 或原始请求对象。
- 本地服务处理验证请求时没有输出正文、Token 或请求体日志。

### 音色与样例

- `GET /model` 经 `/api/voices?pageSize=10&sortBy=score` 返回 HTTP 200；当前窗口报告 `total=1000`、`hasMore=true`，前 10 项全部含至少一个 `samples` 音频。
- 随机取其中一个 sample 下载验证，得到有效的 44.1 kHz、128 kbps、单声道 MP3；说明左侧试听所需的数据链路可用，但不证明所有模型始终有 sample。
- 当前账号 `self=true` 返回 0 个自建音色。因此本期不能仅依赖“我创建的”填满初始列表，仍需产品侧默认音色和最近使用数据兜底。
- 标题搜索能返回多条同名社区模型：`Sarah`、`E-girl` 与 `Laura` 均有带 sample 的结果，但同名结果不是稳定 preset，也尚未完成授权与产品精选确认。

### 短音频生成

| 场景 | 请求摘要 | 结果 |
| --- | --- | --- |
| 单 Speaker | 一个公开 `Sarah` 搜索结果；文本含 `[whisper]`；显式传入调研确定的默认参数 | HTTP 200；TTFB 1.783s；33,017 bytes；有效 44.1 kHz / 128 kbps MP3；时长 2.064s |
| 双 Speaker | `Sarah` + `E-girl` 搜索结果；`<|speaker:0|>` / `<|speaker:1|>`；文本含 `[calm]`、`[excited]` | HTTP 200；TTFB 1.654s；35,107 bytes；有效 44.1 kHz / 128 kbps MP3；时长 2.194s |

这些测试证明当前凭据、免费模型、公开音色 ID、多 Speaker 标记、S2 Cue、完整 MP3 下载以及本地代理链路可以协同工作；它们不证明具体社区音色适合作为产品默认值，也不评价 Cue 的主观表现质量。

### 字符上限的产品决定

依照产品补充，本期**不执行** 29,999 / 30,000 / 30,001 字符的真实合成测试。30,000 只作为 App 前端按 Unicode grapheme cluster 计算的产品侧约束：超限内容仍可编辑，但 Generate 禁用。服务端继续做 body/schema 防护，但产品不宣称 Fish Audio 官方保证 30,000 字符单请求生成。

验证生成的 MP3 与 HTTP 临时响应只保存在系统 `/tmp`，没有写入仓库。

## 9. API 客户端可用的官方音色库与“默认音色列表”核验

- 核验日期：2026-08-09
- 范围：Fish Audio 官方开发者文档、canonical OpenAPI、官方 SDK / 文档源码、官方站点与只读 `GET /model` 响应
- 凭据处理：只在本机请求的 Authorization header 中使用；未打印、未写入仓库，也未记录完整 API 响应正文

### 官方提供的是可查询的音色库，不是稳定的 preset 枚举

- Fish Audio 确实提供官方 Voice Library，官方页面称其包含 2,000,000+ 个社区上传音色，并明确说这些音色可在 App 和 API 中使用。API 客户端可通过 `GET /model` 分页查询，再把返回项的 `_id` 作为 TTS 的 `reference_id`。[Voice Library](https://fish.audio/zh-CN/voice-library/)、[List Models API](https://docs.fish.audio/api-reference/endpoint/model/list-models)、[Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)
- 官方 Quick Start 还说明：不传 `reference_id` 时会使用“default voice”。但公开 contract 没有给这个默认声音一个可查询的名称、`reference_id`、版本或元数据，因此它不能直接充当设计稿音色选择 Sheet 中的可识别条目。[Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[Canonical OpenAPI](https://api.fish.audio/openapi.json)
- 没有发现面向 API 客户端的官方 `preset voices` / `default voices` 列表端点或枚举。canonical OpenAPI 与官方 TypeScript SDK 都只提供通用模型列表、单模型读取、创建、更新、删除，以及由调用方传入任意 `reference_id`；`ModelEntity` 也没有 preset 序号。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Official TypeScript SDK: model list request](https://github.com/fishaudio/fish-audio-typescript/blob/main/src/api/resources/voices/requests/ModelListRequest.ts)、[Official TypeScript SDK: model entity](https://github.com/fishaudio/fish-audio-typescript/blob/main/src/api/resources/voices/types/ModelEntity.ts)

### 官方示例和营销展示不能等同于“固定前三”

- Voice Library 营销页当前按视觉顺序展示 `ETHAN`、`SARAH`、`SELENE`、`BRIAN`、`DOLLY` 等示例；页面没有把前三个声明为 API 默认、推荐排序 contract，也没有在这组展示内容里给出固定 ID。[Voice Library](https://fish.audio/zh-CN/voice-library/)
- Fish Audio 官方 docs 仓库的 `speaker-config.yaml` 当前为文档语音生成配置了 E-girl、Energetic Male、Sarah、Adrian、Selene、Ethan 六个“voice ID → display name”映射。这能证明 Fish Audio 自己也会维护精选示例 ID，但该文件的注释用途是生成 Mintlify 文档音频，不是公开 API 的 preset registry，也没有兼容性承诺。[Official docs speaker configuration](https://github.com/fishaudio/docs/blob/main/speaker-config.yaml)
- Quick Start 当前另列出 E-Girl 与 Energetic Male 两个“choose a voice to try”示例。它们与 Voice Library 营销页的顺序、docs 仓库的六项配置都不构成同一份固定前三清单。[Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[Official docs speaker configuration](https://github.com/fishaudio/docs/blob/main/speaker-config.yaml)

### API 没有“Fish 官方音色”或“推荐音色”的结构化标识

- `ModelEntity` 的公开字段包含 `_id`、标题、作者、标签、状态、可见性、使用次数、样例、`source`、DMCA 状态和 PVC 生命周期等；没有 `official`、`verified_author`、`recommended`、`featured`、`default_rank` 或逐音色 `license` 字段。`author` 也没有官方/认证布尔值。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[List Models API](https://docs.fish.audio/api-reference/endpoint/model/list-models)
- `source` 是可空字符串，OpenAPI 没有公开枚举或语义说明，不能可靠地把某个 `source` 值解释为“Fish 官方”。`pvc_release_state` 表示 Professional Voice Clone 的发布/退役生命周期，也不等于 Fish 官方出品。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Professional Voice Cloning](https://fish.audio/pt/blog/professional-voice-cloning/?articleLocale=en)
- 本次只读 API 窗口中，`sort_by=score` 的前 10 项均没有可用于识别 Fish 官方或产品推荐的字段；大部分 `source` 为 `null`，少数为 `web_preflight`。这是当日响应观察，不是对未来数据的保证。

### 排序只有 score、使用次数和创建时间

- `GET /model` 公开的 `sort_by` 只有 `score`、`task_count`、`created_at`，默认是 `score`；没有 `recommended`、`featured`、`official` 或 `hot` 排序。[List Models API](https://docs.fish.audio/api-reference/endpoint/model/list-models)、[Official TypeScript SDK: model list request](https://github.com/fishaudio/fish-audio-typescript/blob/main/src/api/resources/voices/requests/ModelListRequest.ts)
- `task_count` 是响应中的可见使用次数，能支持客户端自行定义“按使用量排序”；`created_at` 能支持按最新排序。`score` 的计算公式、稳定性与数值本身没有在公开 contract 中说明，响应实体也不返回 `score` 数值，因此不能复现或承诺其排名。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[Official TypeScript SDK: model entity](https://github.com/fishaudio/fish-audio-typescript/blob/main/src/api/resources/voices/types/ModelEntity.ts)
- 因此，“热门前三”若定义为 `task_count` 前三，或者“推荐前三”若定义为默认 `score` 前三，都是客户端自己的命名和取数策略；不能称为 Fish Audio 官方固定前三。本调研不替产品选择固定精选还是动态排序。

### `reference_id` 是当前资源标识，不是已承诺永久有效的资产 ID

- 官方把模型 `_id` 用作 `reference_id`，也提供按 ID 读取模型；但文档和 OpenAPI 没有不可变、永久可用、永不复用或下架 SLA 的承诺。[Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[Canonical OpenAPI](https://api.fish.audio/openapi.json)
- 同一公开 contract 允许模型被更新和删除，模型也有 `state`、`visibility`、`dmca_taken_down` 以及 PVC 退役时间字段。即使客户端保存了 ID，目标仍可能变成未训练、私有、删除、DMCA 下架或进入退役流程。[Canonical OpenAPI](https://api.fish.audio/openapi.json)、[List Models API](https://docs.fish.audio/api-reference/endpoint/model/list-models)
- 本次用项目凭据做只读核验时，Quick Start 当前写出的 E-Girl 示例 ID `8ef4a238714b45718ce04243307c57a7` 已返回 HTTP 404 `Model not found`，而同页 Energetic Male 示例 ID 仍可读。官方 docs 仓库当前配置的六个 ID 在本次核验时均可读。这一差异直接证明“官方示例里出现过”不能被当作永久可用保证。[Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)、[Official docs speaker configuration](https://github.com/fishaudio/docs/blob/main/speaker-config.yaml)、[Get Model endpoint](https://docs.fish.audio/api-reference/endpoint/model/get-model)
- 官方 docs 配置中的 `9a9cf47702da476aa4629e2506d4a857` 显示名为 `Energetic Male`，本次 `GET /model/{id}` 返回的当前模型标题则为 `Hannah`。这说明客户端自己的展示名映射也可能与当前 API 标题不同；固定 ID 与固定展示文案应被视为两项独立配置。[Official docs speaker configuration](https://github.com/fishaudio/docs/blob/main/speaker-config.yaml)、[Get Model endpoint](https://docs.fish.audio/api-reference/endpoint/model/get-model)

### 授权是套餐与权利合规问题，API 响应没有逐音色授权凭据

- Voice Library 页面称付费方案包含生成音频的完整商业使用权，免费方案/具体套餐边界应以当前价格条款为准；但这是一项套餐级说明，不是 `GET /model` 对每个社区音色返回的授权证明。[Voice Library](https://fish.audio/zh-CN/voice-library/)
- Fish Audio 服务条款同时要求用户尊重第三方版权、商标及其他权利，不得在缺少权利人同意或侵犯他人权利的情况下利用非自有内容。API 中存在 `dmca_taken_down` 字段，也表明“当前可查询”不等于不存在权利争议。[Fish Audio Terms of Service](https://fish.audio/terms/)、[Canonical OpenAPI](https://api.fish.audio/openapi.json)
- Professional Voice Clone（PVC）要求声音所有者进行实时所有权验证，因此是比普通社区上传音色更强的来源证明；但 Fish Audio 在 2026-06 的官方说明中仍称商业发布与分成系统正在建设。PVC 验证也不能被客户端擅自扩张为已经完成所有商业授权。[Professional Voice Cloning](https://fish.audio/pt/blog/professional-voice-cloning/?articleLocale=en)
- 综上，公开 API 没有足以自动判定“该具体音色已获产品商用授权”的字段。若 Demo 后续进入商业发布，仍需对每个产品精选 ID 保存独立的权利依据或采用经项目确认的自有/授权音色；本调研不替产品或法务作授权判断。

### 对后续产品选择的事实约束（不代替决策）

1. 可以选用 Fish Audio 官方文档中出现过的示例 ID，也可以选 `score` / `task_count` 动态结果，但两者都不能标成“Fish 官方固定默认前三”。
2. 若产品选择固定精选 ID，服务端应在展示或生成前按 ID 重新校验可读性、`state=trained`、可见性、DMCA/PVC 退役状态，并准备缺失时的替补规则；具体替补音色和排序需由产品确认。
3. 若产品选择动态列表，应明确“推荐/热门”的产品定义，并接受排序与前三项随公共库变化；默认 `score` 不是可解释、可复现的稳定榜单。
4. 固定展示名、封面与试听样例不能只依赖首次抓取；API 资源元数据会变化，`samples` 也不是 schema 必填保证。
5. 授权状态不能由 `reference_id`、`source`、作者昵称或“曾被官方文档引用”推断；商业发布前仍需逐音色权利确认。

## 官方来源索引

- [Capabilities](https://docs.fish.audio/overview/capabilities)（访问：2026-08-09）
- [API Introduction（声明 canonical OpenAPI）](https://docs.fish.audio/api-reference/introduction)（访问：2026-08-09）
- [Canonical OpenAPI schema](https://api.fish.audio/openapi.json)（访问：2026-08-09）
- [Text to Speech API Reference](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech)（访问：2026-08-09）
- [Text to Speech Guide](https://docs.fish.audio/developer-guide/core-features/text-to-speech)（访问：2026-08-09）
- [Models Overview](https://docs.fish.audio/developer-guide/models-pricing/models-overview)（访问：2026-08-09）
- [Emotion Control](https://docs.fish.audio/developer-guide/core-features/emotions)（访问：2026-08-09）
- [List Models API](https://docs.fish.audio/api-reference/endpoint/model/list-models)（访问：2026-08-09）
- [Python SDK Types](https://docs.fish.audio/api-reference/sdk/python/types)（访问：2026-08-09）
- [Voice Library](https://fish.audio/voice-library/)（访问：2026-08-09）
- [Voice Design API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/voice-design)（访问：2026-08-09）
- [Fish Audio Quick Start](https://docs.fish.audio/developer-guide/getting-started/quickstart)（访问：2026-08-09）
- [TTS stream with timestamps](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech-stream-with-timestamps)（访问：2026-08-09）
- [WebSocket TTS Streaming](https://docs.fish.audio/api-reference/endpoint/websocket/tts-live)（访问：2026-08-09）
- [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)（访问：2026-08-09）
- [Using EAS environment variables](https://docs.expo.dev/eas/environment-variables/usage/)（访问：2026-08-09）
- [Expo Router API Routes](https://docs.expo.dev/router/web/api-routes/)（访问：2026-08-09）
- [Fish Audio Pricing & Rate Limits](https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits)（访问：2026-08-09）
- [EAS Hosting introduction](https://docs.expo.dev/eas/hosting/introduction/)（访问：2026-08-09）
- [EAS Hosting API Routes](https://docs.expo.dev/eas/hosting/api-routes/)（访问：2026-08-09）
- [Expo streaming fetch](https://docs.expo.dev/versions/latest/sdk/expo/)（访问：2026-08-09）
- [Expo FileSystem](https://docs.expo.dev/versions/latest/sdk/filesystem/)（访问：2026-08-09）
- [Expo Audio](https://docs.expo.dev/versions/latest/sdk/audio/)（访问：2026-08-09）
- [Fish Audio TTS Dashboard](https://fish.audio/app/text-to-speech/)（访问：2026-08-09；核验 Auto Tag UI 与当前 Web App 调用流程）
- [Speech to Text API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/speech-to-text)（访问：2026-08-09）
- [Speech to Text Dashboard guide](https://fish.audio/zh-CN/blog/podcast-transcription-tool-fish-audio/)（访问：2026-08-09）
- [Official TypeScript SDK](https://github.com/fishaudio/fish-audio-typescript)（访问：2026-08-09）
- [Official Python SDK](https://github.com/fishaudio/fish-audio-python)（访问：2026-08-09）
- [Official Go SDK](https://github.com/fishaudio/fish-audio-go)（访问：2026-08-09）
- [Official docs speaker configuration](https://github.com/fishaudio/docs/blob/main/speaker-config.yaml)（访问：2026-08-09；文档音频示例配置，不是 public preset contract）
- [Professional Voice Cloning](https://fish.audio/pt/blog/professional-voice-cloning/?articleLocale=en)（发布：2026-06-15；访问：2026-08-09）
- [Fish Audio Terms of Service](https://fish.audio/terms/)（访问：2026-08-09）
