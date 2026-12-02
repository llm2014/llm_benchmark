# Logo sources

Except for `amazon.svg` and `dots.svg`, the SVG assets in this directory were
imported from
[Lobe Icons 1.94.0](https://github.com/lobehub/lobe-icons/tree/v1.94.0),
licensed under the MIT License in `LOBE_ICONS_LICENSE`.

The local filenames map to these upstream icon slugs:

| Local file | Lobe Icons slug |
| --- | --- |
| `anthropic.svg` | `anthropic` |
| `baichuan.svg` | `baichuan-color` |
| `baidu.svg` | `baidu-color` |
| `bytedance.svg` | `bytedance-color` |
| `deepseek.svg` | `deepseek-color` |
| `glm.svg` | `zai` |
| `gemma.svg` | `gemma-color` |
| `google.svg` | `gemini-color` |
| `huawei.svg` | `huawei-color` |
| `hy.svg` | `hunyuan-color` |
| `kimi.svg` | `kimi` |
| `kwaikat.svg` | `kwaikat` |
| `longcat.svg` | `longcat-color` |
| `meta.svg` | `meta-color` |
| `mimo.svg` | `xiaomimimo` |
| `minimax.svg` | `minimax-color` |
| `mistral.svg` | `mistral-color` |
| `openai.svg` | `openai` |
| `qwen.svg` | `qwen-color` |
| `sensetime.svg` | `sensenova-color` |
| `stepfun.svg` | `stepfun-color` |
| `tiangong.svg` | `tiangong-color` |
| `xai.svg` | `xai` |
| `xunfei.svg` | `spark-color` |
| `zeroone.svg` | `zeroone-color` |

## Other sources

`amazon.svg` is imported from
[Bootstrap Icons 1.13.2](https://github.com/twbs/icons/tree/main/icons)
(`icons/amazon.svg`), licensed under the MIT License in
`BOOTSTRAP_ICONS_LICENSE`. It depicts Amazon's lowercase "a" with the smile
arrow, not the AWS wordmark. Lobe Icons 1.94.0 has no `amazon` slug and only
offers `aws`, `bedrock` and `nova`, all AWS sub-brands. It is a `currentColor`
mark, so it is listed in the dark-theme invert selectors in
`assets/styles.css` along with the other monochrome vendor marks.

Other Amazon marks considered (none used):

| Source | License | Shape / why not used |
| --- | --- | --- |
| Simple Icons v14 `amazon` | CC0 1.0 | Same "a" + smile with the closest official curve; removed upstream in v15+, so not a maintained source |
| Material Design Icons `amazon` | Apache 2.0 | Similar single-colour "a" + smile; Apache notice obligations |
| Font Awesome Brands `amazon` | CC BY 4.0 | 448x512 non-square viewBox, requires attribution |
| Wikimedia Commons `Amazon_logo.svg` | Public domain (trademarked) | Official 603x182 wordmark with orange smile; too wide for the 20px square logo slot |

`bailing.png` remains in use because Lobe Icons 1.94.0 does not contain an
equivalent Ling/InclusionAI mark. The original raster assets are retained as
local fallbacks.

`dots.svg` is a hand-drawn vector recreation of the left-hand Dots Studio
symbol in the user-provided reference image
`104101l031urltrcvia06cuh758t000000000009qeugce.png`. It includes only the
symbol, with a transparent background, and is not sourced from Lobe Icons.
