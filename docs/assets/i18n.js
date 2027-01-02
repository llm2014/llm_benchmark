const SUPPORTED_LOCALES = ["zh-CN", "en-US"];
const FALLBACK_LOCALE = "zh-CN";
const STORAGE_KEY = "llm-dashboard-locale";

const LOCALE_LABELS = {
  "zh-CN": "中文",
  "en-US": "English",
};

/** @type {Record<string, Record<string, string>>} */
const TRANSLATIONS = {
  "app.title": {
    "zh-CN": "致知",
    "en-US": "LLM Benchmark Dashboard",
  },
  "app.documentTitle": {
    "zh-CN": "致知｜大模型智力长期追踪榜单",
    "en-US": "LLM Benchmark Dashboard | Long-Term Model Rankings",
  },
  "app.metaDescription": {
    "zh-CN": "致知持续追踪主流大语言模型在逻辑、编程与视觉等私有基准上的表现，提供月度榜单、模型筛选、成本与趋势对比。",
    "en-US": "Track leading large language models across private logic, coding, and vision benchmarks with monthly rankings, model filters, cost analysis, and performance trends.",
  },
  "app.socialDescription": {
    "zh-CN": "持续追踪主流大语言模型在逻辑、编程与视觉等私有基准上的表现，对比月度排名、成本与长期趋势。",
    "en-US": "Compare leading language models on private logic, coding, and vision benchmarks through monthly rankings, costs, and long-term trends.",
  },
  "header.subtitle": {
    "zh-CN": "大模型智力长期追踪榜单",
    "en-US": "Long-term evaluation of large language models on private benchmarks",
  },
  "controls.category.label": {
    "zh-CN": "数据类别",
    "en-US": "Category",
  },
  "controls.category.aria": {
    "zh-CN": "选择数据类别",
    "en-US": "Select data category",
  },
  "controls.dataset.label": {
    "zh-CN": "数据集",
    "en-US": "Dataset",
  },
  "controls.dataset.aria": {
    "zh-CN": "选择数据集",
    "en-US": "Choose a dataset",
  },
  "controls.inference.label": {
    "zh-CN": "模型模式",
    "en-US": "Model mode",
  },
  "controls.inference.aria": {
    "zh-CN": "筛选模型模式",
    "en-US": "Filter model mode",
  },
  "controls.inference.option.all": {
    "zh-CN": "全部模型",
    "en-US": "All models",
  },
  "controls.inference.option.think": {
    "zh-CN": "仅推理模型",
    "en-US": "Reasoning models only",
  },
  "controls.inference.option.nonThink": {
    "zh-CN": "仅非推理模型",
    "en-US": "Non-reasoning models only",
  },
  "controls.country.label": {
    "zh-CN": "模型国家",
    "en-US": "Model country",
  },
  "controls.country.aria": {
    "zh-CN": "筛选模型国家",
    "en-US": "Filter model country",
  },
  "controls.country.option.all": {
    "zh-CN": "全部模型",
    "en-US": "All models",
  },
  "controls.country.option.china": {
    "zh-CN": "中国模型",
    "en-US": "Chinese models",
  },
  "controls.country.option.usa": {
    "zh-CN": "美国模型",
    "en-US": "US models",
  },
  "controls.country.option.other": {
    "zh-CN": "其他模型",
    "en-US": "Other models",
  },
  "controls.search.label": {
    "zh-CN": "搜索",
    "en-US": "Search",
  },
  "controls.search.aria": {
    "zh-CN": "按模型或字段筛选",
    "en-US": "Filter by model or column",
  },
  "controls.search.placeholder": {
    "zh-CN": "按模型或字段关键字过滤",
    "en-US": "Filter by model or column keywords",
  },
  "controls.metric.label": {
    "zh-CN": "小字显示",
    "en-US": "Sub-label",
  },
  "controls.metric.aria": {
    "zh-CN": "切换任务单元格小字显示的成本或耗时",
    "en-US": "Switch task cell sub-labels between cost and duration",
  },
  "controls.metric.cost": {
    "zh-CN": "成本",
    "en-US": "Cost",
  },
  "controls.metric.duration": {
    "zh-CN": "耗时",
    "en-US": "Duration",
  },
  "placeholders.loadingError": {
    "zh-CN": "加载数据失败，请稍后重试。",
    "en-US": "Failed to load data. Please try again soon.",
  },
  "placeholders.loadingData": {
    "zh-CN": "正在加载数据资源...",
    "en-US": "Loading data resources...",
  },
  "placeholders.noDatasets": {
    "zh-CN": "未找到任何数据集",
    "en-US": "No datasets found.",
  },
  "placeholders.loadingCategory": {
    "zh-CN": "正在加载数据集列表...",
    "en-US": "Loading dataset list...",
  },
  "placeholders.emptyCategory": {
    "zh-CN": "该类别暂无可用数据。",
    "en-US": "No datasets available for this category.",
  },
  "placeholders.datasetNotFound": {
    "zh-CN": "无法找到所选数据集。",
    "en-US": "The selected dataset could not be found.",
  },
  "placeholders.loadingTable": {
    "zh-CN": "正在加载表格...",
    "en-US": "Loading table...",
  },
  "placeholders.selectDataset": {
    "zh-CN": "请选择数据集开始浏览。",
    "en-US": "Select a dataset to start exploring.",
  },
  "placeholders.noMatches": {
    "zh-CN": "当前筛选条件下没有匹配的记录。",
    "en-US": "No records match the current filters.",
  },
  "errors.manifestLoad": {
    "zh-CN": "无法加载清单：{{status}}",
    "en-US": "Unable to load dataset manifest: {{status}}",
  },
  "errors.datasetLoad": {
    "zh-CN": "无法加载数据集：{{path}}",
    "en-US": "Unable to load dataset: {{path}}",
  },
  "category.code_v3": {
    "zh-CN": "Agentic",
    "en-US": "Agentic",
  },
  "category.logic": {
    "zh-CN": "推理",
    "en-US": "Logic",
  },
  "category.vision": {
    "zh-CN": "视觉",
    "en-US": "Vision",
  },
  "dataset.title.default": {
    "zh-CN": "主要数据",
    "en-US": "Primary data",
  },
  "dataset.title.monthly": {
    "zh-CN": "月榜",
    "en-US": "Monthly ranking",
  },
  "table.header.model": {
    "zh-CN": "模型",
    "en-US": "Model",
  },
  "table.header.maxScore": {
    "zh-CN": "极限分数",
    "en-US": "Max",
  },
  "table.header.medianScore": {
    "zh-CN": "中位分数",
    "en-US": "Median",
  },
  "table.header.medianGap": {
    "zh-CN": "中位差距",
    "en-US": "Gap",
  },
  "table.header.avgTimeSeconds": {
    "zh-CN": "平均耗时(秒)",
    "en-US": "Avg Time (s)",
  },
  "table.header.releaseDate": {
    "zh-CN": "发布时间",
    "en-US": "Release Date",
  },
  "table.header.change": {
    "zh-CN": "变更",
    "en-US": "Changed",
  },
  "table.header.avgTokens": {
    "zh-CN": "平均Token",
    "en-US": "Avg Tokens",
  },
  "table.header.avgTimePerSecond": {
    "zh-CN": "平均耗时/s",
    "en-US": "Avg Time (sec.)",
  },
  "table.header.cost": {
    "zh-CN": "成本",
    "en-US": "Cost",
  },
  "table.header.pricePerMillion": {
    "zh-CN": "价格(元/百万)",
    "en-US": "Price ($ / 1M)",
  },
  "table.header.testCostCny": {
    "zh-CN": "测试成本(元)",
    "en-US": "Test Cost ($)",
  },
  "table.reasoningBadge": {
    "zh-CN": "推理",
    "en-US": "Reasoning",
  },
  "table.header.actions": {
    "zh-CN": "操作",
    "en-US": "Actions",
  },
  "table.action.delete": {
    "zh-CN": "删除",
    "en-US": "Delete",
  },
  "table.action.deleteRow": {
    "zh-CN": "删除 {{model}}",
    "en-US": "Delete {{model}}",
  },
  "table.action.deleteColumn": {
    "zh-CN": "删除列 {{column}}",
    "en-US": "Delete column {{column}}",
  },
  "table.export.button": {
    "zh-CN": "保存图片",
    "en-US": "Save image",
  },
  "table.export.aria": {
    "zh-CN": "按精简排版导出当前榜单为 PNG 图片",
    "en-US": "Export the current ranking as a PNG image in simplified layout",
  },
  "table.export.busy": {
    "zh-CN": "生成中…",
    "en-US": "Generating…",
  },
  "table.export.failed": {
    "zh-CN": "保存失败",
    "en-US": "Save failed",
  },
  "table.export.empty": {
    "zh-CN": "暂无可导出数据",
    "en-US": "No rows to export",
  },
  "table.export.source": {
    "zh-CN": "数据来源：llm2014.github.io/llm_benchmark/",
    "en-US": "Source: llm2014.github.io/llm_benchmark/",
  },
  "table.export.generatedAt": {
    "zh-CN": "生成于 {{date}}",
    "en-US": "Generated {{date}}",
  },
  "cover.export.button": {
    "zh-CN": "导出封面",
    "en-US": "Export cover",
  },
  "cover.export.aria": {
    "zh-CN": "导出 1880×800 公众号封面",
    "en-US": "Export a 1880×800 WeChat cover image",
  },
  "cover.export.busy": {
    "zh-CN": "生成中…",
    "en-US": "Generating…",
  },
  "cover.export.failed": {
    "zh-CN": "导出失败",
    "en-US": "Export failed",
  },
  "cover.export.empty": {
    "zh-CN": "暂无可导出数据",
    "en-US": "No rows to export",
  },
  "cover.export.unsupported": {
    "zh-CN": "该榜单不支持封面",
    "en-US": "Cover unavailable here",
  },
  "cover.dialog.title": {
    "zh-CN": "选择焦点模型",
    "en-US": "Choose focus model",
  },
  "cover.dialog.hint": {
    "zh-CN": "仅显示当前保留的模型，最多 6 个参与对照",
    "en-US": "Only remaining rows; up to 6 shown in comparison",
  },
  "cover.dialog.count": {
    "zh-CN": "当前保留 {{count}} 个模型，按当前排序取前 {{shown}} 个",
    "en-US": "{{count}} models remaining; top {{shown}} by current sort",
  },
  "cover.dialog.cancel": {
    "zh-CN": "取消",
    "en-US": "Cancel",
  },
  "cover.dialog.confirm": {
    "zh-CN": "导出",
    "en-US": "Export",
  },
  "table.share.button": {
    "zh-CN": "分享卡",
    "en-US": "Share card",
  },
  "table.share.aria": {
    "zh-CN": "把当前榜单导出为分享卡",
    "en-US": "Export the current ranking as a share card",
  },
  "table.share.empty": {
    "zh-CN": "当前榜单暂不支持分享卡",
    "en-US": "This ranking has no shareable card",
  },
  "table.share.title": {
    "zh-CN": "榜单分享卡",
    "en-US": "Ranking share card",
  },
  "table.share.download": {
    "zh-CN": "下载 PNG",
    "en-US": "Download PNG",
  },
  "table.share.copyImage": {
    "zh-CN": "复制图片",
    "en-US": "Copy image",
  },
  "table.share.copyLink": {
    "zh-CN": "复制链接",
    "en-US": "Copy link",
  },
  "table.share.close": {
    "zh-CN": "关闭",
    "en-US": "Close",
  },
  "table.share.copiedImage": {
    "zh-CN": "图片已复制到剪贴板",
    "en-US": "Image copied to clipboard",
  },
  "table.share.copiedLink": {
    "zh-CN": "链接已复制",
    "en-US": "Link copied",
  },
  "table.share.copyUnsupported": {
    "zh-CN": "当前环境不支持复制图片，请改用下载",
    "en-US": "Copying images is not supported here; use download instead",
  },
  "table.share.linkUnsupported": {
    "zh-CN": "当前环境不支持复制链接",
    "en-US": "Copying links is not supported here",
  },
  "share.card.brand": {
    "zh-CN": "致知",
    "en-US": "LLM Benchmark",
  },
  "share.card.defaultTitle": {
    "zh-CN": "当前榜单",
    "en-US": "Current ranking",
  },
  "share.card.total": {
    "zh-CN": "共 {{count}} 个模型",
    "en-US": "{{count}} models",
  },
  "share.card.ranked": {
    "zh-CN": "展示前 {{count}} 名",
    "en-US": "top {{count}} shown",
  },
  "share.card.rank": {
    "zh-CN": "名次",
    "en-US": "Rank",
  },
  "share.card.model": {
    "zh-CN": "模型",
    "en-US": "Model",
  },
  "share.card.footer": {
    "zh-CN": "数据来源：{{brand}} · llm2014.github.io/llm_benchmark",
    "en-US": "Source: {{brand}} · llm2014.github.io/llm_benchmark",
  },
  "share.card.generated": {
    "zh-CN": "生成于 {{date}}",
    "en-US": "Generated {{date}}",
  },
  "cover.metric.mainLabel": {
    "zh-CN": "中位分 / MEDIAN SCORE",
    "en-US": "MEDIAN SCORE",
  },
  "cover.metric.cost": {
    "zh-CN": "成本",
    "en-US": "Cost",
  },
  "cover.column.model": {
    "zh-CN": "模型",
    "en-US": "Model",
  },
  "cover.column.median": {
    "zh-CN": "中位",
    "en-US": "Median",
  },
  "cover.column.cost": {
    "zh-CN": "成本",
    "en-US": "Cost",
  },
  "table.durationValue": {
    "zh-CN": "{{value}} 分钟",
    "en-US": "{{value}} min",
  },
  "table.mobile.moreFields": {
    "zh-CN": "更多字段",
    "en-US": "More fields",
  },
  "table.mobile.unnamedField": {
    "zh-CN": "未命名字段",
    "en-US": "Unnamed field",
  },
  "table.mobile.unknownModel": {
    "zh-CN": "未命名模型",
    "en-US": "Unnamed model",
  },
  "meta.category": {
    "zh-CN": "<strong>类别：</strong>{{label}}",
    "en-US": "<strong>Category:</strong>{{label}}",
  },
  "meta.dataset": {
    "zh-CN": "<strong>数据集：</strong>{{label}}",
    "en-US": "<strong>Dataset:</strong>{{label}}",
  },
  "meta.records.single": {
    "zh-CN": "<strong>记录数：</strong>{{count}}",
    "en-US": "<strong>Rows:</strong>{{count}}",
  },
  "meta.records.withTotal": {
    "zh-CN": "<strong>记录数：</strong>{{count}} / {{total}}",
    "en-US": "<strong>Rows:</strong>{{count}} / {{total}}",
  },
  "meta.datasetCount": {
    "zh-CN": "<strong>该类别数据集：</strong>{{count}} 个",
    "en-US": "<strong>Datasets in category:</strong>{{count}}",
  },
  "language.switcher.aria": {
    "zh-CN": "切换站点语言",
    "en-US": "Switch site language",
  },
  "language.switcher.toggle": {
    "zh-CN": "切换为 {{target}}",
    "en-US": "Switch to {{target}}",
  },
  "theme.switcher.aria": {
    "zh-CN": "切换站点主题",
    "en-US": "Switch site theme",
  },
  "theme.switcher.toggle": {
    "zh-CN": "主题：{{mode}}",
    "en-US": "Theme: {{mode}}",
  },
  "theme.mode.system": {
    "zh-CN": "跟随系统",
    "en-US": "System",
  },
  "theme.mode.light": {
    "zh-CN": "浅色",
    "en-US": "Light",
  },
  "theme.mode.dark": {
    "zh-CN": "深色",
    "en-US": "Dark",
  },
  "chart.section.title": {
    "zh-CN": "图表",
    "en-US": "Figures",
  },
  "chart.unavailable": {
    "zh-CN": "图表加载失败，请刷新页面重试。",
    "en-US": "Charts failed to load. Refresh the page to retry.",
  },
  "chart.section.count": {
    "zh-CN": "共 {{n}} 幅",
    "en-US": "{{n}} figures",
  },
  "chart.figure.number": {
    "zh-CN": "图 {{n}}",
    "en-US": "FIG. {{n}}",
  },
  "agenticChart.section.title": {
    "zh-CN": "档位与耗时",
    "en-US": "Grade & Duration",
  },
  "agenticChart.section.note": {
    "zh-CN": "共 1 幅",
    "en-US": "1 figure",
  },
  "agenticChart.figure.title": {
    "zh-CN": "平均档位 × 平均耗时分布 (预览版)",
    "en-US": "Average Grade × Average Duration (Preview)",
  },
  "agenticChart.axis.duration": {
    "zh-CN": "平均耗时（分钟）",
    "en-US": "Average duration (min)",
  },
  "agenticChart.axis.grade": {
    "zh-CN": "平均档位",
    "en-US": "Average grade",
  },
  "agenticChart.tooltip.duration": {
    "zh-CN": "平均耗时",
    "en-US": "Avg. duration",
  },
  "agenticChart.tooltip.grade": {
    "zh-CN": "平均档位",
    "en-US": "Avg. grade",
  },
  "agenticChart.quad.tl": {
    "zh-CN": "快而强",
    "en-US": "Fast & strong",
  },
  "agenticChart.quad.tr": {
    "zh-CN": "慢而强",
    "en-US": "Slow & strong",
  },
  "agenticChart.quad.bl": {
    "zh-CN": "快而弱",
    "en-US": "Fast & weak",
  },
  "agenticChart.quad.br": {
    "zh-CN": "慢而弱",
    "en-US": "Slow & weak",
  },
  "chart.figure.title.cost": {
    "zh-CN": "性能 × 成本象限分布",
    "en-US": "Performance × Cost Quadrants",
  },
  "chart.figure.title.time": {
    "zh-CN": "性能 × 耗时象限分布",
    "en-US": "Performance × Latency Quadrants",
  },
  "chart.figure.title.token": {
    "zh-CN": "Token 效率象限分布",
    "en-US": "Token-Efficiency Quadrants",
  },
  "chart.figure.axes": {
    "zh-CN": "横轴 {{x}} ／ 纵轴 {{y}}",
    "en-US": "X: {{x}} · Y: {{y}}",
  },
  "chart.figure.sample": {
    "zh-CN": "N = {{n}}",
    "en-US": "N = {{n}}",
  },
  "chart.figure.title.radar": {
    "zh-CN": "模型五维表现雷达图",
    "en-US": "Five-Dimension Model Profile",
  },
  "chart.radar.axes": {
    "zh-CN": "极限分 · 中位分 · 平均耗时 · Token · 成本",
    "en-US": "Peak · Median · Time · Tokens · Cost",
  },
  "chart.radar.dim.peak": {
    "zh-CN": "极限分",
    "en-US": "Peak Score",
  },
  "chart.radar.dim.median": {
    "zh-CN": "中位分",
    "en-US": "Median Score",
  },
  "chart.radar.dim.time": {
    "zh-CN": "平均耗时",
    "en-US": "Avg. Time",
  },
  "chart.radar.dim.token": {
    "zh-CN": "Token",
    "en-US": "Tokens",
  },
  "chart.radar.dim.cost": {
    "zh-CN": "成本",
    "en-US": "Cost",
  },
  "chart.radar.picker.label": {
    "zh-CN": "对比模型",
    "en-US": "Models",
  },
  "chart.radar.picker.count": {
    "zh-CN": "已选 {{n}} / {{max}}",
    "en-US": "{{n}} / {{max}} selected",
  },
  "chart.radar.picker.aria": {
    "zh-CN": "选择要对比的模型",
    "en-US": "Select models to compare",
  },
  "chart.axis.medianScore": {
    "zh-CN": "中位分数",
    "en-US": "Median Score",
  },
  "chart.axis.avgTime": {
    "zh-CN": "平均耗时(秒)",
    "en-US": "Average Time (seconds)",
  },
  "chart.axis.avgTokens": {
    "zh-CN": "平均 Token",
    "en-US": "Average Tokens",
  },
  "chart.tooltip.model": {
    "zh-CN": "模型",
    "en-US": "Model",
  },
  "chart.dataset.performance": {
    "zh-CN": "模型性能",
    "en-US": "Model Performance",
  },
  "chart.axis.cost": {
    "zh-CN": "成本(元)",
    "en-US": "Cost (USD)",
  },
  "chart.quad.cost.tr": {
    "zh-CN": "高价旗舰",
    "en-US": "Premium",
  },
  "chart.quad.cost.br": {
    "zh-CN": "性价比区",
    "en-US": "Best value",
  },
  "chart.quad.cost.tl": {
    "zh-CN": "性价失衡",
    "en-US": "Poor value",
  },
  "chart.quad.cost.bl": {
    "zh-CN": "经济入门",
    "en-US": "Budget",
  },
  "chart.quad.time.tr": {
    "zh-CN": "高性能 · 高耗时",
    "en-US": "Strong, slow",
  },
  "chart.quad.time.br": {
    "zh-CN": "高性能 · 低耗时",
    "en-US": "Strong, fast",
  },
  "chart.quad.time.tl": {
    "zh-CN": "低性能 · 高耗时",
    "en-US": "Weak, slow",
  },
  "chart.quad.time.bl": {
    "zh-CN": "低性能 · 低耗时",
    "en-US": "Light, fast",
  },
  "chart.quad.token.tr": {
    "zh-CN": "高性能 · 高 Token",
    "en-US": "Strong, token-heavy",
  },
  "chart.quad.token.br": {
    "zh-CN": "Token 高效区",
    "en-US": "Token efficient",
  },
  "chart.quad.token.tl": {
    "zh-CN": "Token 低效区",
    "en-US": "Token inefficient",
  },
  "chart.quad.token.bl": {
    "zh-CN": "轻量入门",
    "en-US": "Lightweight",
  },
  "view.board": {
    "zh-CN": "致知",
    "en-US": "Leaderboard",
  },
  "view.trends": {
    "zh-CN": "趋势",
    "en-US": "Trends",
  },
  "view.tabs.aria": {
    "zh-CN": "切换视图",
    "en-US": "Switch view",
  },
  "trends.category.label": {
    "zh-CN": "数据类别",
    "en-US": "Category",
  },
  "trends.category.aria": {
    "zh-CN": "选择趋势视图的数据类别",
    "en-US": "Select category for trends",
  },
  "trends.mode.label": {
    "zh-CN": "排名方式",
    "en-US": "Ranking",
  },
  "trends.mode.aria": {
    "zh-CN": "选择排名方式",
    "en-US": "Select ranking mode",
  },
  "trends.mode.percentile": {
    "zh-CN": "当月百分位",
    "en-US": "Monthly percentile",
  },
  "trends.mode.rank": {
    "zh-CN": "当月名次",
    "en-US": "Monthly rank",
  },
  "trends.loading": {
    "zh-CN": "正在汇总历史数据…",
    "en-US": "Aggregating historical data…",
  },
  "trends.unsupported": {
    "zh-CN": "该类别为等级制结果，暂不支持跨月排名趋势。",
    "en-US": "This category reports letter grades; ranking trends are not available.",
  },
  "trends.empty": {
    "zh-CN": "暂无可用的历史数据。",
    "en-US": "No historical data available.",
  },
  "trends.note": {
    "zh-CN":
      "说明：趋势仅收录 Think=1 的模型。评测题目逐月更换，绝对分数不可跨月直接比较；本图展示各模型系列在当月 thinking 模型集合中的相对位置。早期中位分数缺失时，整月使用极限分数排名。曲线节点标注该版本第一次被采用的月份，点击上方标签可增删系列。",
    "en-US":
      "Note: trends include only models with Think=1. Benchmark questions rotate monthly, so raw scores are not comparable across months. This chart shows each model series' relative position within that month's thinking-model cohort. When early median scores are missing, the whole month is ranked by maximum score. Labeled points mark the first month a version is used; toggle series via the tags above.",
  },
  "trends.caption.percentile": {
    "zh-CN": "图 2. 模型系列当月百分位走势（100 = 当月最佳）",
    "en-US": "Fig. 2. Model-series monthly percentile trend (100 = best of the month)",
  },
  "trends.caption.rank": {
    "zh-CN": "图 2. 模型系列当月名次走势（1 = 当月最佳）",
    "en-US": "Fig. 2. Model-series monthly rank trend (1 = best of the month)",
  },
  "trends.picker.aria": {
    "zh-CN": "选择要对比的模型系列",
    "en-US": "Select model series to compare",
  },
  "trends.tooltip.score.median": {
    "zh-CN": "当月中位分数",
    "en-US": "Monthly median score",
  },
  "trends.tooltip.score.max": {
    "zh-CN": "当月极限分数",
    "en-US": "Monthly maximum score",
  },
  "trends.tooltip.version": {
    "zh-CN": "版本",
    "en-US": "Version",
  },
  "codev3Note.title": {
    "zh-CN": "档位说明",
    "en-US": "Grade Guide",
  },
  "codev3Note.sectionTitle": {
    "zh-CN": "评测说明",
    "en-US": "Evaluation Notes",
  },
  "codev3Note.ladderLabel": {
    "zh-CN": "能力由强到弱",
    "en-US": "Strongest to weakest",
  },
  "codev3Note.statusLabel": {
    "zh-CN": "状态标记",
    "en-US": "Status Marks",
  },
  "codev3Note.footnoteTag": {
    "zh-CN": "注",
    "en-US": "Note",
  },
  "codev3Note.perfect": {
    "zh-CN": "完整实现所有要求。",
    "en-US": "Fully implements all requirements.",
  },
  "codev3Note.gradeA": {
    "zh-CN": "几乎不犯错，只犯微小的 UI、交互类错误。",
    "en-US": "Almost never makes mistakes — only minor UI or interaction errors.",
  },
  "codev3Note.gradeB": {
    "zh-CN": "大概率会错，但只要描述错误现象，都可以1轮修复。",
    "en-US": "Likely to make mistakes, but any described issue can be fixed in 1 round.",
  },
  "codev3Note.gradeC": {
    "zh-CN": "大概率错，但需要交互更多轮，模型能自主推进修复，无需人工提供辅助。",
    "en-US":
      "Likely to make mistakes and needs more interaction rounds, but the model drives fixes autonomously without human assistance.",
  },
  "codev3Note.gradeD": {
    "zh-CN": "必须有人工提供大量 log、视觉描述，协助操作等才能修复问题。",
    "en-US":
      "Requires the human to provide extensive logs, visual descriptions, and hands-on assistance to fix issues.",
  },
  "codev3Note.failed": {
    "zh-CN": "知识或方法论不够，即便有人帮助，也无法完成任务。",
    "en-US": "Lacks the knowledge or methodology to complete the task even with help.",
  },
  "codev3Note.pass": {
    "zh-CN": "前代模型已经拿到 A，不再测试。",
    "en-US": "A previous model version already earned an A, so it is no longer tested.",
  },
  "codev3Note.skip": {
    "zh-CN": "各方面原因，不进行测试。",
    "en-US": "Not tested for various reasons.",
  },
  "codev3Note.pending": {
    "zh-CN": "正在测试中。",
    "en-US": "Testing in progress.",
  },
  "codev3Note.halfGrade": {
    "zh-CN": "同档位中，只有少数轮次出现问题，大部分情况表现良好时，会升半档，用 B+、C+ 来表示。",
    "en-US":
      "Within the same grade, when only a few rounds have issues and the model performs well most of the time, it is upgraded by a half grade, denoted as B+ or C+.",
  },
  "codev3Note.projectsTitle": {
    "zh-CN": "项目说明",
    "en-US": "Project Guide",
  },
  "codev3Note.projectC": {
    "zh-CN": "MacOS App + OpenGL",
    "en-US": "MacOS App + OpenGL",
  },
  "codev3Note.projectE": {
    "zh-CN": "Web + WASM",
    "en-US": "Web + WASM",
  },
  "codev3Note.projectF": {
    "zh-CN": "Godot + 物理算法",
    "en-US": "Godot + Physics",
  },
  "codev3Note.projectH": {
    "zh-CN": "Web + 3D 建模",
    "en-US": "Web + 3D Modeling",
  },
  "codev3Note.projectI": {
    "zh-CN": "iOS App + Rust Server",
    "en-US": "iOS App + Rust Server",
  },
  "codev3Note.projectJ": {
    "zh-CN": "Web + 2D 动画",
    "en-US": "Web + 2D Animation",
  },
  "codev3Note.projectK": {
    "zh-CN": "鸿蒙 App + C++ 本地插件",
    "en-US": "Harmony OS App + C++ Native",
  },
  "codev3Note.projectL": {
    "zh-CN": "Metal + 图形算法优化",
    "en-US": "Metal + Graphics algorithm optimization",
  },
  "codev3Note.projectM": {
    "zh-CN": "科学细节的教学可视化展示",
    "en-US": "Visual presentation of scientific details for teaching",
  },
  "codev3Note.projectN":{
    "zh-CN": "Rust 桌面 App",
    "en-US": "Rust Desktop App"
  },
  "codev3Note.projectO":{
    "zh-CN": "无提示修复破损工程",
    "en-US": "Fix broken codebase without hint"
  },
  "codev3Note.projectP":{
    "zh-CN": "平面排版，世界知识，美学，常识",
    "en-US": "Graphic layout, general world knowledge, aesthetics, and common sense"
  },
  "codev3Note.projectQ":{
    "zh-CN": "物理仿真算法加速",
    "en-US": "Physics Simulation Algorithms Acceleration"
  },
  "codev3Note.projectR":{
    "zh-CN": "基于照片的空间关系推演",
    "en-US": "Deducing Spatial Relationships Based on Photographs"
  },
  "insight.task": {
    "zh-CN": "任务 {{id}}",
    "en-US": "Task {{id}}",
  },
  "insight.meta.cost": {
    "zh-CN": "成本 {{value}}",
    "en-US": "Cost {{value}}",
  },
  "insight.meta.duration": {
    "zh-CN": "耗时 {{value}}",
    "en-US": "Duration {{value}}",
  },
  "insight.close": {
    "zh-CN": "关闭详情卡片",
    "en-US": "Close detail card",
  },
  "insight.type.positive": {
    "zh-CN": "优势",
    "en-US": "Strength",
  },
  "insight.type.negative": {
    "zh-CN": "问题",
    "en-US": "Issue",
  },
  "insight.type.finding": {
    "zh-CN": "发现",
    "en-US": "Finding",
  },
  "meta.gradeGuideTrigger": {
    "zh-CN": "如何解读？",
    "en-US": "How to read?",
  },
  "gradeGuide.kicker": {
    "zh-CN": "单元格示例 · 1/A",
    "en-US": "Example cell · 1/A",
  },
  "gradeGuide.title": {
    "zh-CN": "如何解读？",
    "en-US": "How to read?",
  },
  "gradeGuide.lede": {
    "zh-CN": "分数是扣分点，代表犯错的数量。档位代表人工参与的深度，参与越多档位越低。",
    "en-US":
      "The score counts deduction points — the number of mistakes made. The grade reflects how deeply a human must get involved: the more involvement, the lower the grade.",
  },
  "gradeGuide.featurePoints": {
    "zh-CN": "4 个功能点",
    "en-US": "4 feature points",
  },
  "gradeGuide.featurePointLabel": {
    "zh-CN": "功能点 {{n}}：{{state}}",
    "en-US": "Feature {{n}}: {{state}}",
  },
  "gradeGuide.point.ok": {
    "zh-CN": "通过",
    "en-US": "Pass",
  },
  "gradeGuide.point.fail": {
    "zh-CN": "未通过",
    "en-US": "Failed",
  },
  "gradeGuide.point.question": {
    "zh-CN": "存疑",
    "en-US": "Questionable",
  },
  "gradeGuide.minorIssue": {
    "zh-CN": "小问题",
    "en-US": "Minor issue",
  },
  "gradeGuide.noRounds": {
    "zh-CN": "无需人工反馈",
    "en-US": "No human feedback needed",
  },
  "gradeGuide.round1": {
    "zh-CN": "人工反馈第一轮",
    "en-US": "Human feedback · round 1",
  },
  "gradeGuide.autonomous": {
    "zh-CN": "模型自主推进",
    "en-US": "Model drives the next rounds",
  },
  "gradeGuide.humanLogs": {
    "zh-CN": "人工提供 log / 视觉描述",
    "en-US": "Human supplies logs / visuals",
  },
  "gradeGuide.roundStuck": {
    "zh-CN": "协助操作 · 仍有 1 个 bug",
    "en-US": "Hands-on help · 1 bug remains",
  },
  "gradeGuide.a.title": {
    "zh-CN": "几乎不犯错",
    "en-US": "Almost flawless",
  },
  "gradeGuide.a.tag": {
    "zh-CN": "无需反馈",
    "en-US": "No feedback",
  },
  "gradeGuide.a.alt": {
    "zh-CN": "4 个功能点中 3 个通过，1 个只有小问题，无需人工反馈。",
    "en-US": "Of 4 feature points, 3 pass and 1 has only a minor issue; no human feedback needed.",
  },
  "gradeGuide.b.title": {
    "zh-CN": "描述即可修",
    "en-US": "One round to fix",
  },
  "gradeGuide.b.tag": {
    "zh-CN": "1 轮反馈",
    "en-US": "1 round",
  },
  "gradeGuide.b.alt": {
    "zh-CN": "4 个功能点中 1 个未通过；人工反馈第一轮后 4 个全部通过。",
    "en-US": "1 of 4 feature points fails; after human feedback round 1, all 4 pass.",
  },
  "gradeGuide.c.title": {
    "zh-CN": "多轮自主推进",
    "en-US": "Multi-round, self-driven",
  },
  "gradeGuide.c.tag": {
    "zh-CN": "多轮 · 无需辅助",
    "en-US": "Multi-round, no hand-holding",
  },
  "gradeGuide.c.alt": {
    "zh-CN": "4 个功能点中 2 个未通过；人工反馈第一轮修好 1 个，之后模型自主推进，4 个全部通过。",
    "en-US":
      "2 of 4 feature points fail; human feedback round 1 fixes one, then the model drives the remaining rounds until all 4 pass.",
  },
  "gradeGuide.d.title": {
    "zh-CN": "需大量人工辅助",
    "en-US": "Heavy human assistance",
  },
  "gradeGuide.d.tag": {
    "zh-CN": "全程人工介入",
    "en-US": "Human-assisted throughout",
  },
  "gradeGuide.d.alt": {
    "zh-CN": "4 个功能点中 3 个未通过；人工持续提供 log、视觉描述并协助操作后，仍留下 1 个改不完的 bug。",
    "en-US":
      "3 of 4 feature points fail; even after the human keeps supplying logs, visual descriptions and hands-on help, one bug remains unresolved.",
  },
  "gradeGuide.footnoteHint": {
    "zh-CN": "★ / F 档与状态标记见表格下方「评测说明」。",
    "en-US": "See Evaluation Notes below the table for ★ / F and status marks.",
  },
  "gradeGuide.close": {
    "zh-CN": "关闭解读卡片",
    "en-US": "Close guide",
  },
};

const listeners = new Set();

let currentLocale = detectInitialLocale();
setDocumentLocale(currentLocale);

function detectInitialLocale() {
  const stored = readStoredLocale();
  if (stored) return stored;

  const browserPreferred = detectBrowserLocale();
  if (browserPreferred) return browserPreferred;

  return FALLBACK_LOCALE;
}

function readStoredLocale() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && SUPPORTED_LOCALES.includes(stored)) {
      return stored;
    }
  } catch (error) {
    console.warn("Unable to read stored locale:", error);
  }
  return null;
}

function detectBrowserLocale() {
  const navigatorLocales = [];
  if (Array.isArray(navigator.languages)) {
    navigatorLocales.push(...navigator.languages);
  }
  if (navigator.language) {
    navigatorLocales.push(navigator.language);
  }
  for (const locale of navigatorLocales) {
    const normalized = normalizeLocale(locale);
    if (normalized) {
      return normalized;
    }
  }
  return null;
}

function normalizeLocale(locale) {
  if (!locale || typeof locale !== "string") return null;
  const trimmed = locale.trim();
  if (!trimmed) return null;
  if (SUPPORTED_LOCALES.includes(trimmed)) {
    return trimmed;
  }
  const short = trimmed.split("-")[0];
  if (short === "zh") return "zh-CN";
  if (short === "en") return "en-US";
  return null;
}

function setDocumentLocale(locale) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
}

/**
 * Translate message by key.
 * @param {string} key
 * @param {Record<string, string|number>} [replacements]
 * @param {string} [fallbackValue]
 */
function t(key, replacements = undefined, fallbackValue = key) {
  const messages = TRANSLATIONS[key];
  let template =
    (messages && messages[currentLocale]) ||
    (messages && messages[FALLBACK_LOCALE]) ||
    fallbackValue;
  if (replacements && typeof template === "string") {
    template = Object.entries(replacements).reduce((acc, [name, value]) => {
      const pattern = new RegExp(`{{\\s*${escapeRegExp(name)}\\s*}}`, "g");
      return acc.replace(pattern, String(value));
    }, template);
  }
  return template;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Update locale and notify listeners.
 * @param {string} locale
 */
function setLocale(locale) {
  if (!SUPPORTED_LOCALES.includes(locale)) {
    throw new Error(`Unsupported locale: ${locale}`);
  }
  if (locale === currentLocale) {
    return;
  }
  currentLocale = locale;
  setDocumentLocale(locale);
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch (error) {
    console.warn("Unable to persist locale:", error);
  }
  for (const listener of listeners) {
    try {
      listener(currentLocale);
    } catch (error) {
      console.error("Locale listener error:", error);
    }
  }
}

function getCurrentLocale() {
  return currentLocale;
}

function getLocaleLabel(locale) {
  return LOCALE_LABELS[locale] || locale;
}

function onLocaleChange(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export {
  SUPPORTED_LOCALES,
  FALLBACK_LOCALE,
  getCurrentLocale,
  getLocaleLabel,
  onLocaleChange,
  setLocale,
  t,
};
