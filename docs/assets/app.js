import {
  FALLBACK_LOCALE,
  SUPPORTED_LOCALES,
  getCurrentLocale,
  getLocaleLabel,
  onLocaleChange,
  setLocale,
  t,
} from "./i18n.js?v=20261226-leaderboard-fixes";
import {
  CATEGORY_CHART_CONFIG,
  CATEGORY_ORDER,
  CURRENCY_HEADERS,
  DEFAULT_COUNTRY_FILTER,
  DEFAULT_INFERENCE_FILTER,
  HIDDEN_CATEGORIES,
  MOBILE_BREAKPOINT_PX,
  MODEL_HEADER_CANDIDATES,
  TRENDS_DEFAULT_SELECTED,
  TRENDS_SUPPORTED,
  buildDatasetKey,
  classifyModelCountry,
  extractCodeV3TaskId,
  formatPriceForLocale,
  getCodeV3StatusTone,
  getDatasetDirectoryFromPath,
  getModelFamily,
  isCodeV3AuxiliaryHeader,
  isThinkRow,
  normalizeCountryFilter,
  normalizeInferenceFilter,
  parseCodeV3MinusGrade as parseCodeV3MinusGradeValue,
  parseCodeV3StatusPrice as parseCodeV3StatusPriceValue,
  parseCurrencyNumber,
  parseSortableNumber,
  resolveCodeV3Insight,
  sortRows as sortBenchmarkRows,
} from "./benchmark-domain.js?v=20261226-leaderboard-fixes";
import { fetchDataset, fetchCsvTable } from "./dataset-loader.js?v=20261226-leaderboard-fixes";
import { createCharts } from "./charts.js?v=20261226-leaderboard-fixes";
import { exportTableImage } from "./table-export.js?v=20261221-share-tab-3";
import { exportCoverImage } from "./cover-export.js?v=20261221-share-tab-3";
import { createShareBoardCard } from "./share-board-card.js?v=20261221-share-tab-3";

// code_v3 datasets are JSON (typed cells + inline insights); the rest are CSV.
const datasetPath = (entry) => entry.file ?? entry.csv;

const DATASET_TITLE_KEYS = {
  月榜: "dataset.title.monthly",
};

const DEFAULT_DATASET_TITLE_KEY = "dataset.title.default";

const HEADER_TRANSLATIONS = {
  模型: "table.header.model",
  极限分数: "table.header.maxScore",
  中位分数: "table.header.medianScore",
  中位差距: "table.header.medianGap",
  "平均耗时(秒)": "table.header.avgTimeSeconds",
  发布时间: "table.header.releaseDate",
  变更: "table.header.change",
  平均Token: "table.header.avgTokens",
  "平均耗时/s": "table.header.avgTimePerSecond",
  成本: "table.header.cost",
  "价格(元/百万)": "table.header.pricePerMillion",
  "测试成本(元)": "table.header.testCostCny",
};

const THEME_STORAGE_KEY = "llm-dashboard-theme";
const THEME_MODES = ["system", "light", "dark"];
const prefersDarkQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

const MODEL_LOGO_MAP_PATH = "data/model-logo-map.json";
const MODEL_SERIES_PATH = "data/series.json";
const VALID_VIEWS = new Set(["board", "trends"]);
const SIMPLE_HIDDEN_HEADERS_BY_CATEGORY = {
  logic: new Set(["变更", "价格(元/百万)", "发布时间"]),
  code_v3: new Set(["unprompted", "scaffold"]),
};
const SIMPLE_MODE = new URLSearchParams(window.location.search).has("simple");
// Agentic 榜单中带任务编号的列（如 Simple Model(H)）才是任务列，
// Unprompted / Scaffold 属于辅助信息列，不参与任务列定宽。
const CODEV3_TASK_HEADER_PATTERN = /\([A-Z]\)$/;

// 价格本地化：优先读取数据里的 ¥ / $，无符号按人民币兜底，
// 再按当前界面语言统一换算成同一种货币。
// 纯数字计数字段展示时加千分位（原始数据不变，排序/搜索不受影响）
const THOUSANDS_SEPARATOR_HEADERS = new Set(["Token", "平均Token"]);

function formatCellForDisplay(header, value) {
  const isCurrencyHeader = CURRENCY_HEADERS.has(String(header ?? "").trim());
  const formatted = formatPriceForLocale(value, state.locale, { allowBare: isCurrencyHeader }) ?? value;
  if (header && THOUSANDS_SEPARATOR_HEADERS.has(header) && /^\d+$/.test(formatted)) {
    return Number(formatted).toLocaleString("en-US");
  }
  return formatted;
}

/* 推理胶囊文案与模型名：强度写在模型名的括号里（如 "GPT-6 Astra (xhigh)"、
   "Opus 5.5 (xhigh ~Estimated)"），取括号内容开头的强度词
   （max / xhigh / high / medium / low / minimal）。胶囊已经显示强度时，模型名
   去掉该强度词；括号里还有补充说明（~Estimated、w/ refuse）则保留为
   "(~Estimated)" / "(w/ refuse)"。"(Think)" 只是推理标记而非强度，胶囊回落通用的
   「推理 / Reasoning」文案、模型名同样去掉这个标记。除此之外（没有括号或
   其他括号内容）胶囊为「推理 / Reasoning」，模型名保持原样。 */
const REASONING_EFFORT_PATTERN =
  /([(（])\s*(max|xhigh|high|medium|low|minimal)\b\s*([^)）]*)([)）])/i;
const THINK_MARKER_PATTERN = /[(（]\s*think\s*[)）]/i;

function stripModelMarker(name, pattern, replacement) {
  return name.replace(pattern, () => replacement).replace(/\s{2,}/g, " ").trim();
}

function getReasoningDisplay(modelName, isThink) {
  const name = String(modelName ?? "");
  if (!isThink) return { badge: null, name };
  const match = REASONING_EFFORT_PATTERN.exec(name);
  if (match) {
    const qualifier = match[3].trim();
    const replacement = qualifier ? `${match[1]}${qualifier}${match[4]}` : "";
    return {
      badge: match[2].toLowerCase(),
      name: stripModelMarker(name, REASONING_EFFORT_PATTERN, replacement),
    };
  }
  if (THINK_MARKER_PATTERN.test(name)) {
    return {
      badge: t("table.reasoningBadge"),
      name: stripModelMarker(name, THINK_MARKER_PATTERN, ""),
    };
  }
  return { badge: t("table.reasoningBadge"), name };
}

const MOBILE_CARD_LAYOUTS = {
  logic: {
    className: "mobile-card--logic",
    suppressDetails: true,
    rows: [
      {
        className: "mobile-card-row--hero",
        columns: 3,
        fields: [
          "极限分数",
          "中位分数",
          { candidates: ["中位差距"], tone: "muted" },
        ],
      },
      {
        className: "mobile-card-row--secondary",
        columns: 3,
        fields: ["测试成本(元)", "Token", "价格(元/百万)"],
      },
      {
        className: "mobile-card-row--tertiary",
        columns: 2,
        fields: ["平均耗时(秒)", "发布时间"],
      },
    ],
  },
  vision: {
    className: "mobile-card--vision",
    suppressDetails: true,
    rows: [
      {
        className: "mobile-card-row--hero",
        columns: 3,
        fields: [
          "极限分数",
          "中位分数",
          { candidates: ["中位差距"], tone: "muted" },
        ],
      },
      {
        className: "mobile-card-row--secondary",
        columns: 3,
        fields: ["成本", "平均Token", "价格(元/百万)"],
      },
      {
        className: "mobile-card-row--tertiary",
        columns: 2,
        fields: ["平均耗时/s", "发布时间"],
      },
    ],
  },
  code_v3: {
    className: "mobile-card--codev3",
    suppressDetails: true,
    rows: [
      {
        className: "mobile-card-row--codev3-secondary",
        columns: 2,
        fields: [["Unprompted"], ["总扣分"]],
      },
    ],
    footerNoteField: ["IDE/CLI", "Scaffold"],
  },
  default: {
    className: "mobile-card--default",
    fieldGroups: [],
  },
};

const state = {
  locale: getCurrentLocale(),
  collator: createCollator(getCurrentLocale()),
  manifest: [],
  categoryOptions: [],
  currentCategory: null,
  currentDatasetKey: null,
  currentDatasetDirectory: null,
  headers: [],
  rows: [],
  filteredRows: [],
  // Typed per-cell metrics (duration in minutes), aligned with state.rows.
  cellMetrics: [],
  hasDuration: false,
  metricView: "cost",
  searchQuery: "",
  simpleMode: SIMPLE_MODE,
  deletedRowKeys: new Set(),
  // 与 deletedRowKeys 一样按数据集隔离：key 为 `${datasetKey}:${lowercaseHeader}`。
  deletedColumnKeys: new Set(),
  inferenceFilter: DEFAULT_INFERENCE_FILTER,
  hasThinkColumn: false,
  countryFilter: DEFAULT_COUNTRY_FILTER,
  hasModelColumn: false,
  sort: { columnIndex: null, direction: null },
  themeMode: readStoredThemeMode(),
  view: "board",
  modelLogos: {
    matchers: [],
    images: new Map(),
  },
  modelSeries: {},
  insights: createEmptyCodeV3InsightIndex(),
  trends: {
    category: null,
    mode: "rank",
    months: [],
    series: [],
    selected: new Set(),
    loadedCategory: null,
    loading: false,
  },
};

const datasetCache = new Map();
let datasetRequestId = 0;

function collectChartFigure(metric) {
  const suffix = metric.charAt(0).toUpperCase() + metric.slice(1);
  const figure = document.getElementById(`chartFigure${suffix}`);
  return {
    figure,
    tag: document.getElementById(`chartTag${suffix}`),
    title: document.getElementById(`chartTitle${suffix}`),
    axes: document.getElementById(`chartAxes${suffix}`),
    sample: document.getElementById(`chartSample${suffix}`),
    readout: document.getElementById(`chartReadout${suffix}`),
    canvas: document.getElementById(`benchmarkChart${suffix}`),
    pickerLabel: document.getElementById("radarPickerLabel"),
    pickerCount: document.getElementById("radarPickerCount"),
    pickerList: document.getElementById("radarPickerList"),
  };
}

const elements = {
  categoryNav: document.getElementById("viewTabsCategories"),
  datasetSelect: document.getElementById("datasetSelect"),
  inferenceFilter: document.getElementById("inferenceFilter"),
  countryFilter: document.getElementById("countryFilter"),
  searchInput: document.getElementById("searchInput"),
  metricControl: document.getElementById("metricControl"),
  metricLabel: document.getElementById("metricLabel"),
  metricToggle: document.getElementById("metricToggle"),
  metricCost: document.getElementById("metricCost"),
  metricDuration: document.getElementById("metricDuration"),
  tableStickyScope: document.getElementById("tableStickyScope"),
  tableContainer: document.getElementById("tableContainer"),
  tableNote: document.getElementById("tableNote"),
  datasetMeta: document.getElementById("datasetMeta"),
  datasetLabel: document.getElementById("datasetLabel"),
  inferenceLabel: document.getElementById("inferenceLabel"),
  countryLabel: document.getElementById("countryLabel"),
  searchLabel: document.getElementById("searchLabel"),
  pageTitle: document.getElementById("pageTitle"),
  pageSubtitle: document.getElementById("pageSubtitle"),
  themeToggle: document.getElementById("themeToggle"),
  languageToggle: document.getElementById("languageToggle"),
  exportImageButton: document.getElementById("exportImageButton"),
  exportImageLabel: document.getElementById("exportImageLabel"),
  exportCoverButton: document.getElementById("exportCoverButton"),
  exportCoverLabel: document.getElementById("exportCoverLabel"),
  exportShareCardButton: document.getElementById("exportShareCardButton"),
  exportShareCardLabel: document.getElementById("exportShareCardLabel"),
  coverDialog: document.getElementById("coverDialog"),
  coverDialogTitle: document.getElementById("coverDialogTitle"),
  coverDialogHint: document.getElementById("coverDialogHint"),
  coverDialogList: document.getElementById("coverDialogList"),
  coverDialogCancel: document.getElementById("coverDialogCancel"),
  coverDialogConfirm: document.getElementById("coverDialogConfirm"),
  footerNote: document.getElementById("footerNote"),
  chartSection: document.getElementById("chartSection"),
  chartSectionHeading: document.getElementById("chartSectionHeading"),
  chartSectionNote: document.getElementById("chartSectionNote"),
  chartFigures: {
    cost: collectChartFigure("cost"),
    time: collectChartFigure("time"),
    token: collectChartFigure("token"),
    radar: collectChartFigure("radar"),
  },
  agenticChart: {
    section: document.getElementById("agenticChartSection"),
    heading: document.getElementById("agenticChartSectionHeading"),
    note: document.getElementById("agenticChartSectionNote"),
    figure: document.getElementById("agenticChartFigure"),
    tag: document.getElementById("agenticChartTag"),
    title: document.getElementById("agenticChartTitle"),
    axes: document.getElementById("agenticChartAxes"),
    sample: document.getElementById("agenticChartSample"),
    readout: document.getElementById("agenticChartReadout"),
    canvas: document.getElementById("agenticBenchmarkChart"),
  },
  viewTabs: document.getElementById("viewTabs"),
  viewTabBoard: document.getElementById("viewTabBoard"),
  viewTabTrends: document.getElementById("viewTabTrends"),
  boardView: document.getElementById("boardView"),
  trendsSection: document.getElementById("trendsSection"),
  trendsCategorySelect: document.getElementById("trendsCategorySelect"),
  trendsCategoryLabel: document.getElementById("trendsCategoryLabel"),
  trendsModeSelect: document.getElementById("trendsModeSelect"),
  trendsModeLabel: document.getElementById("trendsModeLabel"),
  modelPicker: document.getElementById("modelPicker"),
  trendsCanvas: document.getElementById("trendsChart"),
  trendsCaption: document.getElementById("trendsCaption"),
  trendsNote: document.getElementById("trendsNote"),
};

const charts = createCharts({
  state,
  elements,
  prefersDarkQuery,
  findModelColumnIndex,
  getModelLogoImage,
});

// 榜单分享卡：读当前（已筛选、已排序）的表格行，纯 Canvas 出图
const shareBoardCard = createShareBoardCard({
  t,
  state,
  buildDatasetKey,
  getHeaderLabel,
  formatCellForDisplay,
  getModelLogoImage,
  translateDatasetTitle,
});

let insightPopover = null;
let insightBackdrop = null;
let activeInsightCell = null;

initializeExportButtonsVisibility();
initializeLocaleUi();
initializeThemeUi();

init().catch((error) => {
  console.error(error);
  showPlaceholder(t("placeholders.loadingError"));
});

// 「保存图片」「导出封面」是 ?simple 模式的配图工具；「分享卡」面向常规访客，仅非 simple 模式出现。
// 按钮在 HTML 中默认 hidden，避免脚本执行前短暂闪现；由本函数按当前模式解除。
function initializeExportButtonsVisibility() {
  for (const button of [elements.exportImageButton, elements.exportCoverButton]) {
    if (button) button.hidden = !SIMPLE_MODE;
  }
  if (elements.exportShareCardButton) {
    elements.exportShareCardButton.hidden = SIMPLE_MODE;
  }
}

function createCollator(locale) {
  try {
    return new Intl.Collator(locale);
  } catch (error) {
    console.warn("Collator initialization failed, falling back to default locale.", error);
    return new Intl.Collator(FALLBACK_LOCALE);
  }
}

function createEmptyCodeV3InsightIndex() {
  return {
    schemaVersion: 1,
    datasetKey: "",
    defaultLocale: FALLBACK_LOCALE,
    byRowKey: new Map(),
  };
}

function initializeLocaleUi() {
  updateStaticCopy();
  updateLanguageToggle();

  if (elements.languageToggle) {
    elements.languageToggle.addEventListener("click", () => {
      const nextLocale = getNextLocale();
      setLocale(nextLocale);
    });
  }

  onLocaleChange((locale) => {
    state.locale = locale;
    state.collator = createCollator(locale);
    updateStaticCopy();
    renderCategoryNav({ preserveSelection: true });
    if (state.currentCategory) {
      refreshDatasetOptions();
    }
    applyFiltersAndRender();
    updateLanguageToggle();
    updateMeta();
    if (state.view === "trends") {
      charts.renderTrends();
    }
  });
}

function initializeThemeUi() {
  applyThemeMode(state.themeMode, { persist: false });
  updateThemeToggle();

  if (elements.themeToggle) {
    elements.themeToggle.addEventListener("click", () => {
      const nextMode = getNextThemeMode(state.themeMode);
      applyThemeMode(nextMode);
      updateThemeToggle();
      charts.renderChart();
      charts.renderTrendsChart();
    });
  }

  const handleSystemThemeChange = () => {
    if (state.themeMode !== "system") return;
    charts.renderChart();
    charts.renderTrendsChart();
  };

  if (prefersDarkQuery && typeof prefersDarkQuery.addEventListener === "function") {
    prefersDarkQuery.addEventListener("change", handleSystemThemeChange);
  } else if (prefersDarkQuery && typeof prefersDarkQuery.addListener === "function") {
    prefersDarkQuery.addListener(handleSystemThemeChange);
  }
}

function updateStaticCopy() {
  const documentTitle = t("app.documentTitle");
  const metaDescription = t("app.metaDescription");
  const socialDescription = t("app.socialDescription");

  document.title = documentTitle;
  updateMetaContent('meta[name="description"]', metaDescription);
  updateMetaContent('meta[property="og:title"]', documentTitle);
  updateMetaContent('meta[property="og:description"]', socialDescription);
  updateMetaContent('meta[property="og:locale"]', state.locale.replace("-", "_"));
  updateMetaContent('meta[name="twitter:title"]', documentTitle);
  updateMetaContent('meta[name="twitter:description"]', socialDescription);
  if (elements.pageTitle) {
    elements.pageTitle.textContent = t("app.title");
  }
  if (elements.pageSubtitle) {
    elements.pageSubtitle.innerHTML = t("header.subtitle");
  }

  if (elements.categoryNav) {
    elements.categoryNav.setAttribute("aria-label", t("controls.category.aria"));
  }
  if (elements.datasetLabel) {
    elements.datasetLabel.textContent = t("controls.dataset.label");
  }
  if (elements.inferenceLabel) {
    elements.inferenceLabel.textContent = t("controls.inference.label");
  }
  if (elements.countryLabel) {
    elements.countryLabel.textContent = t("controls.country.label");
  }
  if (elements.searchLabel) {
    elements.searchLabel.textContent = t("controls.search.label");
  }
  if (elements.datasetSelect) {
    elements.datasetSelect.setAttribute("aria-label", t("controls.dataset.aria"));
  }
  if (elements.inferenceFilter) {
    elements.inferenceFilter.setAttribute("aria-label", t("controls.inference.aria"));
    setSelectOptions(
      elements.inferenceFilter,
      [
        { value: "all", label: t("controls.inference.option.all") },
        { value: "think", label: t("controls.inference.option.think") },
        { value: "non-think", label: t("controls.inference.option.nonThink") },
      ],
      state.inferenceFilter
    );
  }
  if (elements.countryFilter) {
    elements.countryFilter.setAttribute("aria-label", t("controls.country.aria"));
    setSelectOptions(
      elements.countryFilter,
      [
        { value: "all", label: t("controls.country.option.all") },
        { value: "china", label: t("controls.country.option.china") },
        { value: "usa", label: t("controls.country.option.usa") },
        { value: "other", label: t("controls.country.option.other") },
      ],
      state.countryFilter
    );
  }
  if (elements.searchInput) {
    elements.searchInput.setAttribute("aria-label", t("controls.search.aria"));
    elements.searchInput.placeholder = t("controls.search.placeholder");
  }
  if (elements.metricLabel) {
    elements.metricLabel.textContent = t("controls.metric.label");
  }
  if (elements.metricToggle) {
    elements.metricToggle.setAttribute("aria-label", t("controls.metric.aria"));
  }
  if (elements.metricCost) {
    elements.metricCost.textContent = t("controls.metric.cost");
  }
  if (elements.metricDuration) {
    elements.metricDuration.textContent = t("controls.metric.duration");
  }
  updateMetricToggle();
  if (elements.exportImageLabel) {
    elements.exportImageLabel.textContent = t("table.export.button");
  }
  if (elements.exportImageButton) {
    const exportLabel = t("table.export.aria");
    elements.exportImageButton.setAttribute("aria-label", exportLabel);
    elements.exportImageButton.title = exportLabel;
  }
  if (elements.exportCoverLabel) {
    elements.exportCoverLabel.textContent = t("cover.export.button");
  }
  if (elements.exportCoverButton) {
    const coverLabel = t("cover.export.aria");
    elements.exportCoverButton.setAttribute("aria-label", coverLabel);
    elements.exportCoverButton.title = coverLabel;
  }
  if (elements.coverDialogTitle) {
    elements.coverDialogTitle.textContent = t("cover.dialog.title");
  }
  if (elements.coverDialogCancel) {
    elements.coverDialogCancel.textContent = t("cover.dialog.cancel");
  }
  if (elements.coverDialogConfirm) {
    elements.coverDialogConfirm.textContent = t("cover.dialog.confirm");
  }
  if (elements.coverDialogList) {
    elements.coverDialogList.setAttribute("aria-label", t("cover.dialog.title"));
  }
  if (elements.exportShareCardLabel) {
    elements.exportShareCardLabel.textContent = t("table.share.button");
  }
  if (elements.exportShareCardButton) {
    const shareCardLabel = t("table.share.aria");
    elements.exportShareCardButton.setAttribute("aria-label", shareCardLabel);
    elements.exportShareCardButton.title = shareCardLabel;
  }
  if (elements.footerNote) {
    elements.footerNote.textContent = t("footer.note");
  }
  if (elements.viewTabs) {
    elements.viewTabs.setAttribute("aria-label", t("view.tabs.aria"));
  }
  if (elements.viewTabBoard) {
    const boardLabel = t("view.board");
    elements.viewTabBoard.setAttribute("aria-label", boardLabel);
    elements.viewTabBoard.title = boardLabel;
  }
  if (elements.viewTabTrends) {
    elements.viewTabTrends.textContent = t("view.trends");
  }
  if (elements.trendsCategoryLabel) {
    elements.trendsCategoryLabel.textContent = t("trends.category.label");
  }
  if (elements.trendsCategorySelect) {
    elements.trendsCategorySelect.setAttribute("aria-label", t("trends.category.aria"));
  }
  if (elements.trendsModeLabel) {
    elements.trendsModeLabel.textContent = t("trends.mode.label");
  }
  if (elements.trendsModeSelect) {
    elements.trendsModeSelect.setAttribute("aria-label", t("trends.mode.aria"));
    setSelectOptions(
      elements.trendsModeSelect,
      [
        { value: "rank", label: t("trends.mode.rank") },
        { value: "percentile", label: t("trends.mode.percentile") },
      ],
      state.trends.mode
    );
  }
  if (elements.modelPicker) {
    elements.modelPicker.setAttribute("aria-label", t("trends.picker.aria"));
  }
  buildTrendsCategoryOptions();
  updateThemeToggle();
}

function updateLanguageToggle() {
  if (!elements.languageToggle) return;
  const nextLocale = getNextLocale();
  const label = t("language.switcher.toggle", { target: getLocaleLabel(nextLocale) });
  elements.languageToggle.textContent = label;
  elements.languageToggle.setAttribute("aria-label", t("language.switcher.aria"));
}

function getNextLocale() {
  const currentIndex = SUPPORTED_LOCALES.indexOf(state.locale);
  if (currentIndex === -1) {
    return FALLBACK_LOCALE;
  }
  const nextIndex = (currentIndex + 1) % SUPPORTED_LOCALES.length;
  return SUPPORTED_LOCALES[nextIndex];
}

function readStoredThemeMode() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return normalizeThemeMode(stored);
  } catch (error) {
    console.warn("Unable to read stored theme:", error);
    return "system";
  }
}

function updateMetaContent(selector, content) {
  const element = document.head.querySelector(selector);
  if (element) {
    element.setAttribute("content", content);
  }
}

function normalizeThemeMode(mode) {
  return THEME_MODES.includes(mode) ? mode : "system";
}

function getNextThemeMode(currentMode) {
  const normalized = normalizeThemeMode(currentMode);
  const currentIndex = THEME_MODES.indexOf(normalized);
  const nextIndex = (currentIndex + 1) % THEME_MODES.length;
  return THEME_MODES[nextIndex];
}

function applyThemeMode(mode, { persist = true } = {}) {
  const normalized = normalizeThemeMode(mode);
  state.themeMode = normalized;

  if (normalized === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", normalized);
  }

  if (!persist) return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
  } catch (error) {
    console.warn("Unable to store theme mode:", error);
  }
}

function updateThemeToggle() {
  if (!elements.themeToggle) return;
  const modeLabel = t(`theme.mode.${state.themeMode}`);
  elements.themeToggle.textContent = t("theme.switcher.toggle", { mode: modeLabel });
  elements.themeToggle.setAttribute("aria-label", t("theme.switcher.aria"));
}

function setSelectOptions(select, options, selectedValue) {
  if (!select) return;
  const previousValue = typeof selectedValue === "string" ? selectedValue : select.value;
  select.innerHTML = options
    .map(({ value, label }) => `<option value="${value}">${label}</option>`)
    .join("");
  if (previousValue && options.some((option) => option.value === previousValue)) {
    select.value = previousValue;
  }
}

function parseHashState(rawHash = window.location.hash) {
  const hash = String(rawHash || "").replace(/^#/, "");
  const params = new URLSearchParams(hash);

  return {
    hasParams: hash.length > 0,
    view: (params.get("view") || "").trim(),
    trendsCategory: (params.get("trendcat") || "").trim(),
    category: (params.get("category") || "").trim(),
    datasetKey: (params.get("dataset") || "").trim(),
    inferenceFilter: normalizeInferenceFilter((params.get("inference") || "").trim()),
    countryFilter: normalizeCountryFilter((params.get("country") || "").trim()),
    searchQuery: (params.get("search") || "").trim(),
    metricView: params.get("metric") === "duration" ? "duration" : "cost",
  };
}

function resolveCategoryFromHash(category, datasetKey) {
  if (datasetKey) {
    const dataset = state.manifest.find((entry) => buildDatasetKey(entry) === datasetKey);
    if (dataset && !HIDDEN_CATEGORIES.has(dataset.category)) return dataset.category;
  }

  if (!category || HIDDEN_CATEGORIES.has(category)) return null;
  const exists = state.manifest.some((entry) => entry.category === category);
  return exists ? category : null;
}

function isDatasetInCategory(datasetKey, category) {
  if (!datasetKey || !category) return false;
  return state.manifest.some(
    (entry) => entry.category === category && buildDatasetKey(entry) === datasetKey
  );
}

function buildHashFromState() {
  const params = new URLSearchParams();
  if (state.view === "trends") {
    params.set("view", "trends");
    if (state.trends.category) {
      params.set("trendcat", state.trends.category);
    }
    return params.toString();
  }
  if (state.currentCategory) {
    params.set("category", state.currentCategory);
  }
  if (state.currentDatasetKey) {
    params.set("dataset", state.currentDatasetKey);
  }
  if (state.inferenceFilter && state.inferenceFilter !== DEFAULT_INFERENCE_FILTER) {
    params.set("inference", state.inferenceFilter);
  }
  if (state.countryFilter && state.countryFilter !== DEFAULT_COUNTRY_FILTER) {
    params.set("country", state.countryFilter);
  }
  if (state.searchQuery) {
    params.set("search", state.searchQuery);
  }
  if (state.metricView === "duration" && state.hasDuration) {
    params.set("metric", "duration");
  }
  return params.toString();
}

function syncHashFromState() {
  const nextHash = buildHashFromState();
  const currentHash = window.location.hash.replace(/^#/, "");
  if (nextHash === currentHash) return;

  const basePath = `${window.location.pathname}${window.location.search}`;
  const nextUrl = nextHash ? `${basePath}#${nextHash}` : basePath;
  window.history.replaceState(null, "", nextUrl);
}

async function applyStateFromHash(rawHash = window.location.hash) {
  if (!state.manifest.length) return false;

  const hashState = parseHashState(rawHash);
  if (!hashState.hasParams) {
    if (state.view !== "board") {
      setView("board", { sync: false });
    }
    return false;
  }

  if (hashState.view === "trends") {
    const trendCategory = hashState.trendsCategory;
    if (
      trendCategory &&
      TRENDS_SUPPORTED.has(trendCategory) &&
      state.manifest.some((entry) => entry.category === trendCategory)
    ) {
      if (state.trends.category !== trendCategory) {
        state.trends.category = trendCategory;
        state.trends.loadedCategory = null;
      }
    }
    setView("trends", { sync: false });
    return true;
  }

  const targetCategory = resolveCategoryFromHash(hashState.category, hashState.datasetKey);
  if (!targetCategory) return false;

  const targetDatasetKey = isDatasetInCategory(hashState.datasetKey, targetCategory)
    ? hashState.datasetKey
    : null;

  if (state.currentCategory !== targetCategory || !state.currentDatasetKey) {
    setActiveCategory(targetCategory);
    const loaded = await handleCategoryChange(targetCategory, { preferredDatasetKey: targetDatasetKey });
    if (!loaded) return true;
  } else if (targetDatasetKey && targetDatasetKey !== state.currentDatasetKey) {
    elements.datasetSelect.value = targetDatasetKey;
    if (!(await loadDatasetByKey(targetDatasetKey))) return true;
  }

  state.inferenceFilter = state.hasThinkColumn
    ? normalizeInferenceFilter(hashState.inferenceFilter)
    : DEFAULT_INFERENCE_FILTER;
  elements.inferenceFilter.value = state.inferenceFilter;

  state.countryFilter = state.hasModelColumn
    ? normalizeCountryFilter(hashState.countryFilter)
    : DEFAULT_COUNTRY_FILTER;
  elements.countryFilter.value = state.countryFilter;

  state.searchQuery = hashState.searchQuery;
  elements.searchInput.value = state.searchQuery;
  state.metricView = state.hasDuration ? hashState.metricView : "cost";
  updateMetricToggle();
  applyFiltersAndRender();

  if (state.view !== "board") {
    setView("board", { sync: false });
  }
  syncHashFromState();
  return true;
}

async function init() {
  showPlaceholder(t("placeholders.loadingData"));
  const [manifest, modelSeries] = await Promise.all([
    fetchManifest(),
    loadModelSeries(),
    loadModelLogoAssets(),
  ]);
  if (!manifest.length) {
    showPlaceholder(t("placeholders.noDatasets"));
    return;
  }

  state.manifest = manifest;
  state.modelSeries = modelSeries;
  renderCategoryNav();
  buildTrendsCategoryOptions();
  bindEventHandlers();

  const appliedFromHash = await applyStateFromHash(window.location.hash);
  if (!appliedFromHash) {
    const firstCategory = state.categoryOptions[0] || null;
    if (firstCategory) {
      await handleCategoryChange(firstCategory);
    }
  }
  syncHashFromState();
}

async function fetchManifest() {
  const response = await fetch("data/datasets.json", { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(t("errors.manifestLoad", { status: response.status }, `Unable to load manifest: ${response.status}`));
  }
  const payload = await response.json();
  return Array.isArray(payload.datasets) ? payload.datasets : [];
}

async function loadModelSeries() {
  try {
    const response = await fetch(MODEL_SERIES_PATH, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`Unable to load model series: ${response.status}`);
    }

    const payload = await response.json();
    const categories = payload?.categories;
    if (!categories || typeof categories !== "object" || Array.isArray(categories)) {
      throw new Error("Model series config must contain a categories object.");
    }

    const normalized = {};
    Object.entries(categories).forEach(([category, groups]) => {
      if (!groups || typeof groups !== "object" || Array.isArray(groups)) return;
      const claimedModels = new Set();
      normalized[category] = Object.entries(groups).flatMap(([seriesName, members]) => {
        const name = String(seriesName || "").trim();
        if (!name || !Array.isArray(members)) return [];
        const uniqueMembers = members
          .map((member) => String(member || "").trim())
          .filter((member) => {
            if (!member || claimedModels.has(member)) return false;
            claimedModels.add(member);
            return true;
          });
        return uniqueMembers.length ? [{ name, members: uniqueMembers }] : [];
      });
    });
    return normalized;
  } catch (error) {
    console.warn("Unable to initialize model series; using individual model names.", error);
    return {};
  }
}

async function loadModelLogoAssets() {
  try {
    const response = await fetch(MODEL_LOGO_MAP_PATH, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`Unable to load model logo map: ${response.status}`);
    }

    const payload = await response.json();
    const prefixToLogo = payload?.prefixToLogo || {};
    const prefixAliases = payload?.prefixAliases || {};
    const matchers = [];

    Object.entries(prefixAliases).forEach(([prefix, aliases]) => {
      const logoPath = prefixToLogo[prefix];
      if (!logoPath || !Array.isArray(aliases)) return;
      aliases.forEach((alias) => {
        const normalizedAlias = String(alias || "").trim().toLowerCase();
        if (!normalizedAlias) return;
        matchers.push({ alias: normalizedAlias, logoPath });
      });
    });

    // Longer aliases win, e.g. "OpenAI o" is checked before shorter families.
    matchers.sort((a, b) => b.alias.length - a.alias.length);
    state.modelLogos.matchers = matchers;

    const logoPaths = [...new Set(matchers.map((matcher) => matcher.logoPath))];
    const loaded = await Promise.all(
      logoPaths.map(async (logoPath) => [logoPath, await loadLogoImage(logoPath)])
    );
    loaded.forEach(([logoPath, image]) => {
      if (image) {
        state.modelLogos.images.set(logoPath, image);
      }
    });
  } catch (error) {
    // Logo is progressive enhancement: the chart remains usable with circles.
    console.warn("Unable to initialize model logos; using circle markers.", error);
    state.modelLogos.matchers = [];
    state.modelLogos.images.clear();
  }
}

function loadLogoImage(path) {
  return new Promise((resolve) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => {
      console.warn(`Unable to load model logo: ${path}`);
      resolve(null);
    };
    image.src = path;
  });
}

function getModelLogoPath(modelName) {
  const normalizedName = String(modelName || "").trim().toLowerCase();
  if (!normalizedName) return null;
  const matcher = state.modelLogos.matchers.find(({ alias }) =>
    normalizedName.startsWith(alias)
  );
  return matcher && state.modelLogos.images.has(matcher.logoPath) ? matcher.logoPath : null;
}

function getModelLogoImage(modelName) {
  const logoPath = getModelLogoPath(modelName);
  return logoPath ? state.modelLogos.images.get(logoPath) || null : null;
}

function createModelLogoSlot(modelName) {
  const slot = document.createElement("span");
  slot.className = "model-logo-slot";
  slot.setAttribute("aria-hidden", "true");

  const logoPath = getModelLogoPath(modelName);
  if (logoPath) {
    const logo = document.createElement("img");
    logo.className = "model-logo";
    logo.src = logoPath;
    logo.alt = "";
    slot.appendChild(logo);
  }

  return slot;
}

function appendModelNameContent(target, modelName) {
  const content = document.createElement("span");
  content.className = "model-name-content";
  content.appendChild(createModelLogoSlot(modelName));

  const label = document.createElement("span");
  label.className = "model-name-label";
  label.textContent = modelName;
  content.appendChild(label);
  target.appendChild(content);
}

function renderCategoryNav({ preserveSelection = false } = {}) {
  const container = elements.categoryNav;
  if (!container) return;
  container.innerHTML = "";

  const seen = new Set();
  const categories = state.manifest
    .map((entry) => entry.category)
    .filter((category) => {
      if (HIDDEN_CATEGORIES.has(category)) {
        return false;
      }
      if (seen.has(category)) {
        return false;
      }
      seen.add(category);
      return true;
    });

  categories.sort((a, b) => {
    const indexA = CATEGORY_ORDER.indexOf(a);
    const indexB = CATEGORY_ORDER.indexOf(b);
    if (indexA === -1 && indexB === -1) {
      return state.collator.compare(getCategoryLabel(a), getCategoryLabel(b));
    }
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });

  state.categoryOptions = categories;

  categories.forEach((category) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "category-item";
    button.dataset.category = category;
    button.textContent = getCategoryLabel(category);
    button.setAttribute("aria-pressed", "false");
    container.appendChild(button);
  });

  const previous = preserveSelection ? state.currentCategory : null;
  state.currentCategory =
    previous && categories.includes(previous) ? previous : categories[0] || null;
  setActiveCategory(state.currentCategory);
}

function setActiveCategory(category) {
  const container = elements.categoryNav;
  if (!container) return;
  container.querySelectorAll(".category-item").forEach((button) => {
    const active = button.dataset.category === category;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function getCategoryLabel(category) {
  return t(`category.${category}`, undefined, category);
}

function getHeaderLabel(header) {
  const key = HEADER_TRANSLATIONS[header];
  if (!key) {
    return header;
  }
  return t(key);
}

function bindEventHandlers() {
  ensureGradeGuide();
  elements.datasetMeta.addEventListener("click", (event) => {
    const trigger = event.target.closest(".meta-guide-trigger");
    if (!trigger) return;
    toggleGradeGuide(trigger);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isGradeGuideOpen()) {
      hideGradeGuide({ restoreFocus: true });
    }
  });
  const repositionGradeGuide = (event) => {
    // 卡片自身滚动不应触发重定位，否则会出现抖动。
    if (event?.target instanceof Node && gradeGuideRoot?.contains(event.target)) return;
    if (isGradeGuideOpen()) positionGradeGuide(gradeGuideTrigger);
  };
  window.addEventListener("resize", repositionGradeGuide);
  window.addEventListener("scroll", repositionGradeGuide, { capture: true, passive: true });

  if (elements.categoryNav) {
    elements.categoryNav.addEventListener("click", async (event) => {
      const button = event.target.closest(".category-item");
      if (!button) return;
      const category = button.dataset.category;
      if (!category) return;
      // 仅当已在榜单视图且点击的是当前类别时才忽略；趋势视图下点击
      // 当前类别也应切回榜单视图
      if (state.view === "board" && category === state.currentCategory) return;
      if (state.view !== "board") {
        setView("board", { sync: false });
      }
      setActiveCategory(category);
      await handleCategoryChange(category);
      syncHashFromState();
    });
  }

  elements.datasetSelect.addEventListener("change", async (event) => {
    const key = event.target.value;
    if (!key) return;
    await loadDatasetByKey(key);
    syncHashFromState();
  });

  elements.inferenceFilter.addEventListener("change", (event) => {
    state.inferenceFilter = event.target.value;
    applyFiltersAndRender();
    syncHashFromState();
  });

  elements.countryFilter.addEventListener("change", (event) => {
    state.countryFilter = normalizeCountryFilter(event.target.value);
    applyFiltersAndRender();
    syncHashFromState();
  });

  elements.searchInput.addEventListener("input", (event) => {
    state.searchQuery = (event.target.value || "").trim();
    applyFiltersAndRender();
    syncHashFromState();
  });

  if (elements.metricToggle) {
    elements.metricToggle.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-metric]");
      if (button) setMetricView(button.dataset.metric);
    });
  }

  if (elements.exportImageButton) {
    elements.exportImageButton.addEventListener("click", handleExportImage);
  }
  if (elements.exportCoverButton) {
    elements.exportCoverButton.addEventListener("click", handleExportCoverClick);
  }
  if (elements.exportShareCardButton) {
    elements.exportShareCardButton.addEventListener("click", () => {
      if (shareBoardCard.canShare()) {
        shareBoardCard.open();
        return;
      }
      const label = elements.exportShareCardLabel;
      if (!label) return;
      label.textContent = t("table.share.empty");
      window.setTimeout(() => {
        label.textContent = t("table.share.button");
      }, 1800);
    });
  }
  if (elements.coverDialogCancel) {
    elements.coverDialogCancel.addEventListener("click", closeCoverDialog);
  }
  if (elements.coverDialogConfirm) {
    elements.coverDialogConfirm.addEventListener("click", handleCoverDialogConfirm);
  }
  if (elements.coverDialog) {
    elements.coverDialog.addEventListener("click", (event) => {
      if (event.target.hasAttribute("data-cover-dismiss")) closeCoverDialog();
    });
  }
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && elements.coverDialog && !elements.coverDialog.hidden) {
      closeCoverDialog();
    }
  });

  if (elements.viewTabBoard) {
    elements.viewTabBoard.addEventListener("click", () => {
      setView("board");
      // 点击「致知」默认跳转第一个类别
      const firstCategory = state.categoryOptions[0] || null;
      if (firstCategory && firstCategory !== state.currentCategory) {
        setActiveCategory(firstCategory);
        handleCategoryChange(firstCategory);
        syncHashFromState();
      }
    });
  }
  if (elements.viewTabTrends) {
    elements.viewTabTrends.addEventListener("click", () => setView("trends"));
  }

  if (elements.trendsCategorySelect) {
    elements.trendsCategorySelect.addEventListener("change", (event) => {
      const category = event.target.value;
      if (!TRENDS_SUPPORTED.has(category)) return;
      state.trends.category = category;
      state.trends.loadedCategory = null;
      state.trends.selected = new Set();
      ensureTrendsData().then(charts.renderTrends);
      syncHashFromState();
    });
  }

  if (elements.trendsModeSelect) {
    elements.trendsModeSelect.addEventListener("change", (event) => {
      state.trends.mode = event.target.value === "rank" ? "rank" : "percentile";
      charts.renderTrendsChart();
      charts.updateTrendsCaption();
    });
  }

  window.addEventListener("hashchange", () => {
    applyStateFromHash(window.location.hash)
      .then(async (appliedFromHash) => {
        if (appliedFromHash) return;
        const firstCategory = state.categoryOptions[0] || null;
        if (!firstCategory) return;
        await handleCategoryChange(firstCategory);
        syncHashFromState();
      })
      .catch((error) => {
        console.error(error);
      });
  });

  let wasMobileViewport = isMobileViewport();
  window.addEventListener("resize", () => {
    hideCodeV3InsightPopover();
    const isMobile = isMobileViewport();
    if (isMobile === wasMobileViewport) return;
    wasMobileViewport = isMobile;
    renderTable();
  });
  elements.tableContainer.addEventListener(
    "scroll",
    () => {
      syncStickyTableHeaderScroll();
      hideCodeV3InsightPopover();
    },
    { passive: true }
  );
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !activeInsightCell) return;
    const target = activeInsightCell;
    hideCodeV3InsightPopover();
    if (target.isConnected) target.focus();
  });
}

async function handleCategoryChange(category, options = {}) {
  const { preferredDatasetKey = null } = options;
  state.currentCategory = category;
  state.currentDatasetKey = null;
  state.currentDatasetDirectory = null;
  elements.datasetSelect.disabled = true;
  elements.searchInput.disabled = true;
  elements.searchInput.value = "";
  state.searchQuery = "";
  state.inferenceFilter = DEFAULT_INFERENCE_FILTER;
  state.hasThinkColumn = false;
  state.countryFilter = DEFAULT_COUNTRY_FILTER;
  state.hasModelColumn = false;
  elements.inferenceFilter.value = DEFAULT_INFERENCE_FILTER;
  elements.inferenceFilter.disabled = true;
  elements.countryFilter.value = DEFAULT_COUNTRY_FILTER;
  elements.countryFilter.disabled = true;
  state.sort = { columnIndex: null, direction: null };
  state.headers = [];
  state.rows = [];
  state.filteredRows = [];
  state.insights = createEmptyCodeV3InsightIndex();
  hideCodeV3InsightPopover();
  updateMeta();
  showPlaceholder(t("placeholders.loadingCategory"));

  const datasets = getDatasetsForCategory(category);
  if (!datasets.length) {
    elements.datasetSelect.innerHTML = "";
    showPlaceholder(t("placeholders.emptyCategory"));
    return;
  }

  setSelectOptions(
    elements.datasetSelect,
    datasets.map((dataset) => ({
      value: buildDatasetKey(dataset),
      label: buildDatasetLabel(dataset),
    }))
  );

  elements.datasetSelect.disabled = false;
  let targetKey = elements.datasetSelect.value;
  if (preferredDatasetKey && datasets.some((dataset) => buildDatasetKey(dataset) === preferredDatasetKey)) {
    targetKey = preferredDatasetKey;
    elements.datasetSelect.value = preferredDatasetKey;
  }

  return targetKey ? loadDatasetByKey(targetKey) : false;
}

function refreshDatasetOptions() {
  if (!elements.datasetSelect || !state.currentCategory) return;
  const datasets = getDatasetsForCategory(state.currentCategory);
  if (!datasets.length) {
    elements.datasetSelect.innerHTML = "";
    elements.datasetSelect.disabled = true;
    return;
  }

  setSelectOptions(
    elements.datasetSelect,
    datasets.map((dataset) => ({
      value: buildDatasetKey(dataset),
      label: buildDatasetLabel(dataset),
    })),
    state.currentDatasetKey
  );
  elements.datasetSelect.disabled = false;
}

function getDatasetsForCategory(category) {
  const datasets = state.manifest.filter((entry) => entry.category === category);
  datasets.sort((a, b) => {
    if (a.reportDate === b.reportDate) {
      return a.tableIndex - b.tableIndex;
    }
    return a.reportDate > b.reportDate ? -1 : 1;
  });
  return datasets;
}

function buildDatasetLabel(dataset) {
  const parts = [dataset.reportDate];
  if (dataset.title) {
    parts.push(translateDatasetTitle(dataset.title));
  }
  return parts.join(" · ");
}

function translateDatasetTitle(title) {
  if (!title) {
    return t(DEFAULT_DATASET_TITLE_KEY);
  }
  const key = DATASET_TITLE_KEYS[title];
  if (key) {
    return t(key);
  }
  return title;
}

// 只有最后一次选择成功加载后，调用方才能继续应用链接中的筛选条件。
async function loadDatasetByKey(key) {
  const requestId = ++datasetRequestId;
  const isCurrent = () => requestId === datasetRequestId && key === state.currentDatasetKey;
  state.currentDatasetKey = key;
  state.searchQuery = "";
  state.sort = { columnIndex: null, direction: null };
  elements.searchInput.value = "";

  const dataset = state.manifest.find((entry) => buildDatasetKey(entry) === key);
  if (!dataset) {
    showPlaceholder(t("placeholders.datasetNotFound"));
    return false;
  }

  state.currentDatasetDirectory = getDatasetDirectoryFromPath(datasetPath(dataset));

  // 切换月份时立即清空旧数据，避免筛选或导出时把旧榜单当作新月份。
  state.headers = [];
  state.rows = [];
  state.filteredRows = [];
  state.cellMetrics = [];
  state.hasDuration = false;
  updateMetricToggle();
  updateMeta();
  charts.updateChartVisibility();
  showPlaceholder(t("placeholders.loadingTable"));

  state.insights = createEmptyCodeV3InsightIndex();
  hideCodeV3InsightPopover();
  let result;
  try {
    result = await fetchDatasetFile(datasetPath(dataset));
  } catch (error) {
    if (!isCurrent()) return false;
    console.error(error);
    showPlaceholder(t("placeholders.loadingError"));
    return false;
  }
  if (!isCurrent()) return false;
  const { headers, rows, insights, metrics } = result;
  state.insights = insights ?? createEmptyCodeV3InsightIndex();
  const thinkIndex = headers.findIndex(
    (header) => header && header.trim().toLowerCase() === "think"
  );
  state.hasThinkColumn = thinkIndex !== -1;

  if (state.hasThinkColumn) {
    elements.inferenceFilter.disabled = false;
    elements.inferenceFilter.value = state.inferenceFilter;
  } else {
    state.inferenceFilter = DEFAULT_INFERENCE_FILTER;
    elements.inferenceFilter.value = DEFAULT_INFERENCE_FILTER;
    elements.inferenceFilter.disabled = true;
  }

  const displayHeaders =
    thinkIndex === -1 ? headers.slice() : headers.filter((_, index) => index !== thinkIndex);
  const modelColumnIndex = findModelColumnIndex(displayHeaders);
  state.hasModelColumn = modelColumnIndex !== -1;

  if (state.hasModelColumn) {
    elements.countryFilter.disabled = false;
    elements.countryFilter.value = state.countryFilter;
  } else {
    state.countryFilter = DEFAULT_COUNTRY_FILTER;
    elements.countryFilter.value = DEFAULT_COUNTRY_FILTER;
    elements.countryFilter.disabled = true;
  }

  state.headers = displayHeaders;
  // metrics mirrors the string matrix; drop the Think column in lockstep so
  // row.sourceIndex + display columnIndex stay aligned with state.cellMetrics.
  state.cellMetrics = (metrics ?? []).map((row) =>
    thinkIndex === -1 ? row.slice() : row.filter((_, index) => index !== thinkIndex)
  );
  state.hasDuration = state.cellMetrics.some((row) =>
    row.some((meta) => Number.isFinite(meta?.duration))
  );
  if (!state.hasDuration) state.metricView = "cost";
  updateMetricToggle();
  state.rows = rows.map((row, rowIndex) => {
    const cells =
      thinkIndex === -1 ? row.slice() : row.filter((_, index) => index !== thinkIndex);
    const thinkValue = thinkIndex === -1 ? null : row[thinkIndex];
    const modelName = modelColumnIndex === -1 ? "" : cells[modelColumnIndex];
    return {
      cells,
      sourceIndex: rowIndex,
      memoryKey: `${key}:${rowIndex}`,
      isThink: thinkIndex !== -1 && isThinkRow(thinkValue),
      modelCountry: classifyModelCountry(modelName),
    };
  });

  // 数据集的默认序为“中位分数”降序（无该列则不排序）
  const medianScoreIndex = displayHeaders.indexOf("中位分数");
  if (medianScoreIndex !== -1) {
    state.sort = { columnIndex: medianScoreIndex, direction: "desc" };
  }

  applyFiltersAndRender();

  elements.searchInput.disabled = false;
  updateMeta(dataset);
  return true;
}

async function fetchDatasetFile(path) {
  if (!datasetCache.has(path)) {
    const options = {
      formatError: (file) => t("errors.datasetLoad", { path: file }, `Unable to load dataset: ${file}`),
    };
    const loader = path.endsWith(".json") ? fetchDataset : fetchCsvTable;
    const request = loader(path, options).catch((error) => {
      datasetCache.delete(path);
      throw error;
    });
    datasetCache.set(path, request);
  }
  return datasetCache.get(path);
}

function applyFiltersAndRender() {
  let rows = state.rows.slice();
  const query = state.searchQuery.toLocaleLowerCase(state.locale);

  if (isSimpleTableMode() && state.deletedRowKeys.size) {
    rows = rows.filter((row) => !state.deletedRowKeys.has(row.memoryKey));
  }

  if (state.hasThinkColumn) {
    if (state.inferenceFilter === "think") {
      rows = rows.filter((row) => row.isThink);
    } else if (state.inferenceFilter === "non-think") {
      rows = rows.filter((row) => !row.isThink);
    }
  }

  if (state.hasModelColumn && state.countryFilter !== DEFAULT_COUNTRY_FILTER) {
    rows = rows.filter((row) => row.modelCountry === state.countryFilter);
  }

  if (query) {
    rows = rows.filter((row) =>
      row.cells.some((cell) =>
        String(cell ?? "")
          .toLocaleLowerCase(state.locale)
          .includes(query)
      )
    );
  }

  if (state.sort.columnIndex !== null && state.sort.direction) {
    rows = sortRows(rows, state.sort.columnIndex, state.sort.direction);
  }

  state.filteredRows = rows;
  renderTable();
  updateMeta();
  charts.updateChartVisibility();
  charts.renderChart();
}

function sortRows(rows, columnIndex, direction) {
  return sortBenchmarkRows(rows, columnIndex, direction, {
    currentCategory: state.currentCategory,
    headers: state.headers,
    collator: state.collator,
  });
}

function isMobileViewport() {
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`).matches;
}

function isSimpleTableMode() {
  return state.simpleMode && Boolean(SIMPLE_HIDDEN_HEADERS_BY_CATEGORY[state.currentCategory]);
}

// 删列只开放给 simple 模式下的 Agentic 表：任务列多且常含 Pending 列，
// 是配图时需要临时裁掉的列；推理/视觉表列数固定，保持原有版面。
function isSimpleColumnDeleteMode() {
  return isSimpleTableMode() && state.currentCategory === "code_v3";
}

function normalizeSimpleColumnKeyPart(header) {
  return String(header ?? "").trim().toLowerCase();
}

function buildSimpleColumnKey(header) {
  return `${state.currentDatasetKey}:${normalizeSimpleColumnKeyPart(header)}`;
}

function isSimpleDeletedColumn(header) {
  return state.simpleMode && state.deletedColumnKeys.has(buildSimpleColumnKey(header));
}

function isSimpleHiddenHeader(header) {
  const hiddenHeaders = SIMPLE_HIDDEN_HEADERS_BY_CATEGORY[state.currentCategory];
  if (!state.simpleMode || !hiddenHeaders) return false;
  const key = normalizeSimpleColumnKeyPart(header);
  return hiddenHeaders.has(key) || state.deletedColumnKeys.has(`${state.currentDatasetKey}:${key}`);
}

function deleteSimpleColumn(columnIndex) {
  const header = state.headers[columnIndex];
  if (header === undefined || !isSimpleColumnDeleteMode()) return;
  state.deletedColumnKeys.add(buildSimpleColumnKey(header));
  // 排序列被删掉后导出图里已无该列，界面排序也一并复位，避免两处不一致。
  if (state.sort.columnIndex === columnIndex) {
    state.sort = { columnIndex: null, direction: null };
  }
  applyFiltersAndRender();
}

function createSimpleColumnDeleteButton(header, columnIndex) {
  const label = getHeaderLabel(header) || t("table.mobile.unnamedField");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "simple-column-delete";
  button.dataset.deleteColumn = String(columnIndex);
  const description = t("table.action.deleteColumn", { column: label });
  button.setAttribute("aria-label", description);
  button.title = description;
  button.innerHTML =
    '<svg viewBox="0 0 14 14" aria-hidden="true" focusable="false">' +
    '<circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.2"/>' +
    '<path d="M4.9 4.9 9.1 9.1 M9.1 4.9 4.9 9.1" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' +
    "</svg>";
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    deleteSimpleColumn(columnIndex);
  });
  return button;
}

function createSimpleDeleteButton(row, modelColumnIndex) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "simple-delete-button";
  button.textContent = t("table.action.delete");

  const modelName =
    modelColumnIndex >= 0
      ? normalizeCellValue(row.cells[modelColumnIndex])
      : t("table.mobile.unknownModel");
  button.setAttribute(
    "aria-label",
    t("table.action.deleteRow", { model: modelName || t("table.mobile.unknownModel") })
  );
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    state.deletedRowKeys.add(row.memoryKey);
    applyFiltersAndRender();
  });
  return button;
}

/* ---------------- 导出图片（simple 排版，定宽 1200px） ---------------- */

// 导出始终按 simple 排版：隐藏列按榜单规则剔除，操作列本就不在 state.headers 中。
function getExportColumnIndices() {
  const hidden = SIMPLE_HIDDEN_HEADERS_BY_CATEGORY[state.currentCategory];
  const indices = [];
  state.headers.forEach((header, index) => {
    if (hidden && hidden.has(normalizeSimpleColumnKeyPart(header))) return;
    if (isSimpleDeletedColumn(header)) return;
    indices.push(index);
  });
  return indices;
}

function buildExportCell(header, rawValue, columnIndex, modelColumnIndex, isThink, meta = null) {
  const cell = {
    text: rawValue ? formatCellForDisplay(header, rawValue) : "—",
    sub: null,
    tone: null,
    bold: false,
    logo: null,
    badge: null,
  };

  if (columnIndex === modelColumnIndex) {
    cell.logo = getModelLogoImage(rawValue);
    const reasoning = getReasoningDisplay(rawValue, isThink);
    if (isThink) cell.badge = reasoning.badge;
    if (reasoning.name) cell.text = formatCellForDisplay(header, reasoning.name);
    return cell;
  }

  if (state.currentCategory === "code_v3") {
    const parsed = parseCodeV3MinusGrade(rawValue);
    if (parsed) {
      cell.text = `${parsed.minus !== null ? `${parsed.minus}/` : ""}${parsed.grade}`;
      cell.sub = getCodeV3MetricLabel(parsed.price, meta);
      cell.tone = `grade-${parsed.gradeBase.toLowerCase()}`;
      cell.bold = true;
      return cell;
    }
    // 状态格的括号价格与档位格共用 sub 小字，导出图片保持同样的两行排布。
    const statusPrice = parseCodeV3StatusPriceValue(rawValue);
    if (statusPrice) {
      cell.text = statusPrice.label;
      cell.sub = getCodeV3MetricLabel(statusPrice.price, meta);
    } else if (meta !== null) {
      // Failed-style grade cells have no cost but may carry a duration.
      cell.sub = getCodeV3MetricLabel(null, meta);
    }
    const statusClass = getCodeV3StatusClass(rawValue) || "";
    const backgroundClass = getCodeV3CellBackgroundClass(rawValue) || "";
    if (backgroundClass.includes("failed") || statusClass.includes("failed")) cell.tone = "failed";
    else if (backgroundClass.includes("pending") || statusClass.includes("pending"))
      cell.tone = "pending";
    else if (backgroundClass.includes("pass")) cell.tone = "pass";
    else if (statusClass.includes("skip")) cell.tone = "skip";
    return cell;
  }

  if (String(header ?? "").trim() === "中位分数") cell.bold = true;
  return cell;
}

function formatExportDate(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function safeExportFilename(name) {
  return String(name).replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
}

function buildExportPayload() {
  const indices = getExportColumnIndices();
  const modelColumnIndex = findModelColumnIndex(state.headers);
  // 对齐规则统一由 table-export.js 的 EXPORT_STYLE.table.valueAlign / modelAlign 决定。
  const columns = indices.map((index) => ({
    label: getHeaderLabel(state.headers[index]),
    role: index === modelColumnIndex ? "model" : "value",
  }));

  const rows = state.filteredRows
    .filter((row) => !state.deletedRowKeys.has(row.memoryKey))
    .map((row) => ({
      cells: indices.map((index) =>
        buildExportCell(
          state.headers[index],
          row.cells[index],
          index,
          modelColumnIndex,
          row.isThink,
          getCellMetric(row, index)
        )
      ),
    }));

  const dataset =
    state.manifest.find((entry) => buildDatasetKey(entry) === state.currentDatasetKey) ?? null;
  const categoryLabel = getCategoryLabel(dataset?.category ?? state.currentCategory ?? "");
  const date = formatExportDate(new Date());
  const sortIndex = indices.indexOf(state.sort.columnIndex);

  return {
    category: state.currentCategory,
    columns,
    rows,
    sort:
      sortIndex !== -1 && state.sort.direction
        ? { columnIndex: sortIndex, direction: state.sort.direction }
        : null,
    footer: {
      left: t("table.export.source"),
      right: t("table.export.generatedAt", { date }),
    },
    filename: safeExportFilename(`致知-${categoryLabel}-${dataset?.reportDate || ""}-${date}.png`),
  };
}

async function handleExportImage() {
  const button = elements.exportImageButton;
  const label = elements.exportImageLabel;
  if (!button || !label) return;

  const reset = () => {
    button.disabled = false;
    label.textContent = t("table.export.button");
  };

  if (!state.headers.length || !state.filteredRows.length) {
    label.textContent = t("table.export.empty");
    window.setTimeout(reset, 1800);
    return;
  }

  button.disabled = true;
  label.textContent = t("table.export.busy");
  try {
    await exportTableImage(buildExportPayload());
  } catch (error) {
    console.error("Failed to export table image.", error);
    label.textContent = t("table.export.failed");
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
  } finally {
    reset();
  }
}

/* ---------------- 导出公众号封面（1880×800） ---------------- */

const COVER_FIELD_HEADERS = {
  logic: { median: "中位分数", cost: "测试成本(元)" },
  vision: { median: "中位分数", cost: "成本" },
};
const COVER_MAX_ROWS = 6;
let coverRowsCache = [];

function getCoverFieldHeaders() {
  return COVER_FIELD_HEADERS[state.currentCategory] || null;
}

function buildCoverRows() {
  const fields = getCoverFieldHeaders();
  if (!fields) return [];
  const modelColumnIndex = findModelColumnIndex(state.headers);
  if (modelColumnIndex < 0) return [];
  const indices = {
    median: state.headers.indexOf(fields.median),
    cost: state.headers.indexOf(fields.cost),
  };
  const displayValue = (row, key) => {
    const index = indices[key];
    return index >= 0 && row.cells[index]
      ? formatCellForDisplay(fields[key], row.cells[index])
      : "—";
  };

  return state.filteredRows
    .filter((row) => !state.deletedRowKeys.has(row.memoryKey))
    .slice(0, COVER_MAX_ROWS)
    .map((row) => {
      const name = normalizeCellValue(row.cells[modelColumnIndex]) || t("table.mobile.unknownModel");
      return {
        key: row.memoryKey,
        name,
        logo: getModelLogoImage(name),
        values: {
          median: displayValue(row, "median"),
          cost: displayValue(row, "cost"),
        },
      };
    });
}

function buildCoverLabels() {
  return {
    mainLabel: t("cover.metric.mainLabel"),
    cost: t("cover.metric.cost"),
    columns: [
      t("cover.column.model"),
      t("cover.column.median"),
      t("cover.column.cost"),
    ],
  };
}

function buildCoverPayload(focusKey) {
  const rows = coverRowsCache.map((row) => ({ ...row, isFocus: row.key === focusKey }));
  const focus = rows.find((row) => row.isFocus) || rows[0];
  const dataset =
    state.manifest.find((entry) => buildDatasetKey(entry) === state.currentDatasetKey) ?? null;
  const date = formatExportDate(new Date());
  return {
    focus,
    rows,
    labels: buildCoverLabels(),
    filename: safeExportFilename(
      `致知-封面-${state.currentCategory}-${dataset?.reportDate || ""}-${date}.png`
    ),
  };
}

function closeCoverDialog() {
  if (elements.coverDialog) elements.coverDialog.hidden = true;
}

function openCoverDialog(rows, totalCount) {
  const dialog = elements.coverDialog;
  const list = elements.coverDialogList;
  if (!dialog || !list) return;

  list.innerHTML = "";
  if (elements.coverDialogHint) {
    elements.coverDialogHint.textContent =
      totalCount > rows.length
        ? t("cover.dialog.count", { count: totalCount, shown: rows.length })
        : t("cover.dialog.hint");
  }

  rows.forEach((row, index) => {
    const option = document.createElement("label");
    option.className = "cover-option";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "coverFocus";
    input.value = row.key;
    input.checked = index === 0;
    option.appendChild(input);

    if (row.logo) {
      const image = document.createElement("img");
      image.className = "cover-option-logo";
      image.src = row.logo.src;
      image.alt = "";
      option.appendChild(image);
    }

    const name = document.createElement("span");
    name.className = "cover-option-name";
    name.textContent = row.name;
    option.appendChild(name);

    const score = document.createElement("span");
    score.className = "cover-option-score";
    score.textContent = row.values.median;
    option.appendChild(score);

    list.appendChild(option);
  });

  dialog.hidden = false;
  list.querySelector("input:checked")?.focus();
}

function getSelectedCoverFocusKey() {
  return elements.coverDialogList?.querySelector('input[name="coverFocus"]:checked')?.value ?? null;
}

function handleExportCoverClick() {
  const label = elements.exportCoverLabel;
  if (!label) return;
  const restore = () => {
    label.textContent = t("cover.export.button");
  };

  if (!getCoverFieldHeaders()) {
    label.textContent = t("cover.export.unsupported");
    window.setTimeout(restore, 1800);
    return;
  }

  const total = state.filteredRows.filter(
    (row) => !state.deletedRowKeys.has(row.memoryKey)
  ).length;
  coverRowsCache = buildCoverRows();
  if (!coverRowsCache.length) {
    label.textContent = t("cover.export.empty");
    window.setTimeout(restore, 1800);
    return;
  }
  openCoverDialog(coverRowsCache, total);
}

async function handleCoverDialogConfirm() {
  const focusKey = getSelectedCoverFocusKey();
  const button = elements.exportCoverButton;
  const label = elements.exportCoverLabel;
  if (!focusKey || !coverRowsCache.length || !button || !label) return;

  closeCoverDialog();
  button.disabled = true;
  label.textContent = t("cover.export.busy");
  try {
    await exportCoverImage(buildCoverPayload(focusKey));
  } catch (error) {
    console.error("Failed to export cover image.", error);
    label.textContent = t("cover.export.failed");
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
  } finally {
    button.disabled = false;
    label.textContent = t("cover.export.button");
  }
}

function resolveMobileCardLayout() {
  const directory = state.currentDatasetDirectory || "default";
  return MOBILE_CARD_LAYOUTS[directory] || MOBILE_CARD_LAYOUTS.default;
}

function buildHeaderIndexMap(headers) {
  const indexMap = new Map();
  headers.forEach((header, index) => {
    if (!indexMap.has(header)) {
      indexMap.set(header, index);
    }
  });
  return indexMap;
}

function normalizeCellValue(value) {
  const normalized = String(value ?? "").trim();
  return normalized.length ? normalized : null;
}

function getCodeV3PrimaryHeaderIndices(modelColumnIndex = -1) {
  if (state.currentCategory !== "code_v3") return [];

  return state.headers.reduce((indices, header, index) => {
    if (index === modelColumnIndex || isCodeV3AuxiliaryHeader(header)) {
      return indices;
    }
    indices.push(index);
    return indices;
  }, []);
}

// 状态语调由 benchmark-domain.js 统一判定：桌面表、移动端卡片、导出图片
// 与排序共享同一份名单，Timeout 归入 failed 语调。
function getCodeV3StatusClass(value) {
  if (state.currentCategory !== "code_v3") return null;
  const tone = getCodeV3StatusTone(value);
  // Pass 用单元格底色表达，不加状态文字样式。
  if (!tone || tone === "pass") return null;
  return `codev3-status codev3-status--${tone}`;
}

function getCodeV3GradeCellClass(value) {
  if (state.currentCategory !== "code_v3") return null;
  const parsed = parseCodeV3MinusGrade(value);
  if (!parsed) return null;
  return `codev3-cell--${parsed.gradeBase.toLowerCase()}`;
}

// Agentic 表格的列分类：模型列 / 任务列（带任务编号）/ 辅助信息列。
function getCodeV3ColumnClasses(header, columnIndex, modelColumnIndex) {
  if (columnIndex === modelColumnIndex) return ["codev3-model-column"];
  const classes = ["codev3-fixed-column"];
  if (CODEV3_TASK_HEADER_PATTERN.test(String(header ?? "").trim())) {
    classes.push("codev3-task-column");
  }
  return classes;
}

function getCodeV3CellBackgroundClass(value) {
  if (state.currentCategory !== "code_v3") return null;
  const tone = getCodeV3StatusTone(value);
  // Skip 只有文字颜色，没有整格底色。
  if (!tone || tone === "skip") return null;
  return `codev3-cell--${tone}`;
}

function parseCodeV3MinusGrade(value) {
  if (state.currentCategory !== "code_v3") return null;
  return parseCodeV3MinusGradeValue(value);
}

function formatCodeV3Price(price) {
  if (!price) return null;
  // 括号内容可能带 ¥ / $，也可能只有数字（默认人民币）。
  return formatPriceForLocale(price, state.locale, { allowBare: true });
}

function formatDuration(minutes) {
  if (!Number.isFinite(minutes)) return null;
  const value = Number.isInteger(minutes) ? String(minutes) : String(Math.round(minutes * 10) / 10);
  return t("table.durationValue", { value }, state.locale === "zh-CN" ? `${value} 分钟` : `${value} min`);
}

/** Typed metrics ride in a matrix aligned with state.rows; null = no metrics. */
function getCellMetric(row, columnIndex) {
  return state.cellMetrics[row?.sourceIndex]?.[columnIndex] ?? null;
}

/** The sub-label slot is toggled, never widened: task columns stay at 100px. */
function updateMetricToggle() {
  const visible = state.hasDuration && state.currentCategory === "code_v3" && state.view === "board";
  if (elements.metricControl) elements.metricControl.hidden = !visible;
  for (const [button, view] of [
    [elements.metricCost, "cost"],
    [elements.metricDuration, "duration"],
  ]) {
    if (!button) continue;
    const active = state.metricView === view;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("is-active", active);
  }
}

function setMetricView(view) {
  if (view !== "cost" && view !== "duration") return;
  if (view === "duration" && !state.hasDuration) return;
  state.metricView = view;
  updateMetricToggle();
  applyFiltersAndRender();
  syncHashFromState();
}

/** Resolve what the .codev3-price small-text line shows in the current view.
 *  Returns null when the selected metric is absent; appendCodeV3MetricLine then
 *  keeps an invisible placeholder line so toggling never changes row height. */
function getCodeV3MetricLabel(price, meta) {
  if (state.currentCategory === "code_v3" && state.metricView === "duration") {
    return formatDuration(meta?.duration);
  }
  return formatCodeV3Price(price);
}

/** The small-text line stays present whenever the cell carries either metric.
 *  Otherwise a cost-only cell loses its second line in duration view and the
 *  whole row jumps ~10px on toggle. The placeholder is invisible but takes up
 *  exactly the same line box (see .codev3-price--placeholder in styles.css). */
function appendCodeV3MetricLine(result, label, hasMetric, fallbackLabel = null) {
  if (!hasMetric) return;
  const span = document.createElement("span");
  span.className = "codev3-price";
  // Keep the other metric's real text in the placeholder (hidden via CSS) so
  // its line box is pixel-identical to the visible label, not just estimated.
  span.textContent = label ?? fallbackLabel ?? "\u00A0";
  if (state.metricView === "duration") span.classList.add("codev3-duration");
  if (!label) {
    span.classList.add("codev3-price--placeholder");
    span.setAttribute("aria-hidden", "true");
  }
  result.appendChild(span);
}

function appendCodeV3ValueContent(target, value, meta = null) {
  const parsed = parseCodeV3MinusGrade(value);
  const durationLabel = formatDuration(meta?.duration);
  const metricLabel = (price) => getCodeV3MetricLabel(price, meta);
  if (!parsed) {
    // 状态文字带括号价格时（Timeout(132.23)）复用档位格的 result 结构；
    // Failed 这类 grade 对象虽无 cost，但有 duration 槽位，同样需要两行结构。
    const statusPrice = state.currentCategory === "code_v3" ? parseCodeV3StatusPriceValue(value) : null;
    const costValue = statusPrice?.price ?? null;
    const hasDurationSlot = meta !== null;
    if (statusPrice || hasDurationSlot) {
      const result = document.createElement("span");
      result.className = "codev3-result";
      const label = document.createElement("span");
      label.className = "codev3-score";
      label.textContent = statusPrice ? statusPrice.label : value;
      result.appendChild(label);
      appendCodeV3MetricLine(
        result,
        metricLabel(costValue),
        costValue !== null || hasDurationSlot,
        durationLabel ?? formatCodeV3Price(costValue)
      );
      target.appendChild(result);
      return;
    }
    target.textContent = value;
    return;
  }

  const result = document.createElement("span");
  result.className = "codev3-result";
  const score = document.createElement("span");
  score.className = "codev3-score";

  if (parsed.minus !== null) {
    const minus = document.createElement("span");
    minus.className = "codev3-minus";
    minus.textContent = `${parsed.minus}/`;
    score.appendChild(minus);
  }

  const grade = document.createElement("span");
  grade.className = `codev3-grade codev3-grade--${parsed.gradeBase.toLowerCase()}`;
  grade.textContent = parsed.grade;
  score.appendChild(grade);
  result.appendChild(score);

  appendCodeV3MetricLine(
    result,
    metricLabel(parsed.price),
    parsed.price !== null || meta !== null,
    durationLabel ?? formatCodeV3Price(parsed.price)
  );

  target.appendChild(result);
}

function ensureCodeV3InsightPopover() {
  if (insightPopover) return insightPopover;

  insightBackdrop = document.createElement("div");
  insightBackdrop.className = "codev3-insight-backdrop";
  insightBackdrop.setAttribute("aria-hidden", "true");
  insightBackdrop.addEventListener("click", () => hideCodeV3InsightPopover());
  document.body.appendChild(insightBackdrop);

  insightPopover = document.createElement("aside");
  insightPopover.id = "codev3InsightPopover";
  insightPopover.className = "codev3-insight-popover";
  insightPopover.setAttribute("role", "tooltip");
  insightPopover.setAttribute("aria-hidden", "true");
  document.body.appendChild(insightPopover);
  return insightPopover;
}

function getInsightKindLabel(kind) {
  return t(`insight.type.${kind}`, undefined, kind);
}

function buildCodeV3InsightPopoverContent({ rowId, taskId, taskLabel, insight, metrics = [] }) {
  const fragment = document.createDocumentFragment();
  const header = document.createElement("header");
  header.className = "codev3-insight-header";

  const heading = document.createElement("div");
  const kicker = document.createElement("p");
  kicker.className = "codev3-insight-kicker";
  kicker.textContent = `${t("insight.task", { id: taskId })} · ${taskLabel}`;

  const title = document.createElement("h3");
  title.className = "codev3-insight-title";
  title.textContent = rowId;
  heading.appendChild(kicker);
  heading.appendChild(title);
  header.appendChild(heading);

  const actions = document.createElement("div");
  actions.className = "codev3-insight-actions";

  const closeButton = document.createElement("button");
  closeButton.className = "codev3-insight-close";
  closeButton.type = "button";
  closeButton.setAttribute("aria-label", t("insight.close"));
  closeButton.textContent = "×";
  closeButton.addEventListener("click", () => {
    const target = activeInsightCell;
    hideCodeV3InsightPopover();
    if (target?.isConnected) target.focus();
  });
  actions.appendChild(closeButton);
  header.appendChild(actions);
  fragment.appendChild(header);

  // The popover has room that the 100px task column does not: both metrics are
  // always shown here, regardless of which one the sub-label toggle selects.
  if (metrics.length) {
    const meta = document.createElement("p");
    meta.className = "codev3-insight-metrics";
    metrics.forEach((label) => {
      const item = document.createElement("span");
      item.className = "codev3-insight-metric";
      item.textContent = label;
      meta.appendChild(item);
    });
    fragment.appendChild(meta);
  }

  const list = document.createElement("ul");
  list.className = "codev3-insight-list";
  insight.lines.forEach((line) => {
    const item = document.createElement("li");
    item.className = `codev3-insight-line codev3-insight-line--${line.kind}`;
    item.setAttribute("aria-label", `${getInsightKindLabel(line.kind)}：${line.text}`);

    const marker = document.createElement("span");
    marker.className = "codev3-insight-marker";
    marker.textContent = line.marker;
    marker.setAttribute("aria-hidden", "true");

    const text = document.createElement("span");
    text.className = "codev3-insight-text";
    text.textContent = line.text;
    item.appendChild(marker);
    item.appendChild(text);
    list.appendChild(item);
  });
  fragment.appendChild(list);
  return fragment;
}

function positionCodeV3InsightPopover(cell, popover) {
  const cellRect = cell.getBoundingClientRect();
  const width = popover.offsetWidth;
  const height = popover.offsetHeight;
  const viewportPadding = 12;
  const gap = 10;

  const left = Math.min(
    window.innerWidth - width - viewportPadding,
    Math.max(viewportPadding, cellRect.left + cellRect.width / 2 - width / 2)
  );
  const fitsBelow = cellRect.bottom + gap + height <= window.innerHeight - viewportPadding;
  const placement = fitsBelow ? "bottom" : "top";
  const top = fitsBelow ? cellRect.bottom + gap : Math.max(viewportPadding, cellRect.top - height - gap);

  popover.dataset.placement = placement;
  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.setProperty(
    "--insight-anchor-x",
    `${Math.round(Math.min(width - 18, Math.max(18, cellRect.left + cellRect.width / 2 - left)))}px`
  );
}

function showCodeV3InsightPopover(cell, context, { mobile = false } = {}) {
  const popover = ensureCodeV3InsightPopover();
  if (activeInsightCell && activeInsightCell !== cell) {
    activeInsightCell.classList.remove("insight-active");
    if (activeInsightCell.hasAttribute("aria-expanded")) {
      activeInsightCell.setAttribute("aria-expanded", "false");
    }
  }
  activeInsightCell = cell;
  cell.classList.add("insight-active");
  if (cell.hasAttribute("aria-expanded")) {
    cell.setAttribute("aria-expanded", "true");
  }

  popover.classList.remove("is-visible");
  popover.classList.toggle("codev3-insight-popover--mobile", mobile);
  popover.replaceChildren(buildCodeV3InsightPopoverContent(context));
  popover.setAttribute("role", mobile ? "dialog" : "tooltip");
  popover.setAttribute("aria-label", `${context.rowId} · ${context.taskLabel}`);
  popover.setAttribute("aria-hidden", "false");
  if (mobile) {
    popover.dataset.placement = "mobile";
    popover.style.removeProperty("left");
    popover.style.removeProperty("top");
    popover.style.removeProperty("--insight-anchor-x");
  } else {
    positionCodeV3InsightPopover(cell, popover);
  }
  void popover.offsetWidth;
  popover.classList.add("is-visible");
  insightBackdrop?.classList.toggle("is-visible", mobile);
}

function hideCodeV3InsightPopover(cell = null) {
  if (cell && activeInsightCell !== cell) return;
  if (activeInsightCell) {
    activeInsightCell.classList.remove("insight-active");
    if (activeInsightCell.hasAttribute("aria-expanded")) {
      activeInsightCell.setAttribute("aria-expanded", "false");
    }
  }
  activeInsightCell = null;
  if (!insightPopover) return;
  insightPopover.classList.remove("is-visible");
  insightPopover.setAttribute("aria-hidden", "true");
  insightBackdrop?.classList.remove("is-visible");
}

function getCodeV3InsightContext(rowId, header, { value = "", meta = null, rowKey = "" } = {}) {
  const taskId = extractCodeV3TaskId(header);
  // rowKey is the stable lookup key (source row index); rowId is the model name,
  // used only as the popover title.
  if (!rowKey || !taskId) return null;
  const insight = resolveCodeV3Insight(state.insights, rowKey, taskId, state.locale);
  if (!insight) return null;

  const parsed = parseCodeV3MinusGrade(value);
  const statusPrice = parsed ? null : parseCodeV3StatusPriceValue(value);
  const metrics = [];
  const cost = formatCodeV3Price(parsed?.price ?? statusPrice?.price);
  const duration = formatDuration(meta?.duration);
  if (cost) metrics.push(t("insight.meta.cost", { value: cost }));
  if (duration) metrics.push(t("insight.meta.duration", { value: duration }));

  const taskLabel = String(header).replace(/\s*\([A-Z]\)\s*$/, "").trim();
  return { rowId, taskId, taskLabel, insight, metrics };
}

function attachCodeV3InsightCell(cell, { rowId, rowKey, header, value = "", meta = null }) {
  const context = getCodeV3InsightContext(rowId, header, { value, meta, rowKey });
  if (!context) return;
  const popover = ensureCodeV3InsightPopover();
  cell.classList.add("codev3-cell--has-insight");
  cell.tabIndex = 0;
  cell.setAttribute("aria-describedby", popover.id);
  cell.addEventListener("mouseenter", () => showCodeV3InsightPopover(cell, context));
  cell.addEventListener("mouseleave", () => hideCodeV3InsightPopover(cell));
  cell.addEventListener("focus", () => showCodeV3InsightPopover(cell, context));
  cell.addEventListener("blur", () => hideCodeV3InsightPopover(cell));
}

function attachMobileCodeV3InsightTarget(target, { rowId, rowKey, header, value = "", meta = null }) {
  const context = getCodeV3InsightContext(rowId, header, { value, meta, rowKey });
  if (!context) return;
  const popover = ensureCodeV3InsightPopover();
  target.classList.add("mobile-codev3-insight-trigger");
  target.tabIndex = 0;
  target.setAttribute("role", "button");
  target.setAttribute("aria-haspopup", "dialog");
  target.setAttribute("aria-controls", popover.id);
  target.setAttribute("aria-expanded", "false");

  const toggle = () => {
    const isAlreadyOpen =
      activeInsightCell === target && popover.classList.contains("is-visible");
    if (isAlreadyOpen) {
      hideCodeV3InsightPopover(target);
    } else {
      showCodeV3InsightPopover(target, context, { mobile: true });
    }
  };

  target.addEventListener("click", toggle);
  target.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggle();
  });
}

function findModelColumnIndex(headers) {
  return MODEL_HEADER_CANDIDATES.reduce((foundIndex, candidate) => {
    if (foundIndex !== -1) return foundIndex;
    return headers.indexOf(candidate);
  }, -1);
}

function resolveFieldByGroup(row, fieldGroup, headerIndexMap, usedIndices) {
  let candidates;
  let tone = "default";

  if (Array.isArray(fieldGroup)) {
    candidates = fieldGroup;
  } else if (typeof fieldGroup === "string") {
    candidates = [fieldGroup];
  } else if (fieldGroup && Array.isArray(fieldGroup.candidates)) {
    candidates = fieldGroup.candidates;
    tone = fieldGroup.tone || tone;
  } else {
    candidates = [];
  }

  for (const field of candidates) {
    if (!headerIndexMap.has(field)) continue;
    const index = headerIndexMap.get(field);
    if (usedIndices.has(index)) continue;

    const rawHeader = state.headers[index];
    if (isSimpleHiddenHeader(rawHeader)) continue;

    const value = normalizeCellValue(row.cells[index]);
    if (!value) continue;

    usedIndices.add(index);
    return {
      label: rawHeader ? getHeaderLabel(rawHeader) : t("table.mobile.unnamedField"),
      value: formatCellForDisplay(rawHeader, value),
      rawHeader,
      tone,
      meta: getCellMetric(row, index),
      statusClass: getCodeV3StatusClass(value),
    };
  }

  return null;
}

function collectRemainingFields(row, usedIndices) {
  const fields = [];

  state.headers.forEach((header, index) => {
    if (usedIndices.has(index)) return;
    if (isSimpleHiddenHeader(header)) return;
    const value = normalizeCellValue(row.cells[index]);
    if (!value) return;

    fields.push({
      label: header ? getHeaderLabel(header) : t("table.mobile.unnamedField"),
      value: formatCellForDisplay(header, value),
      meta: getCellMetric(row, index),
      statusClass: getCodeV3StatusClass(value),
    });
  });

  return fields;
}

function appendCardMetric(metricsContainer, metric, isPrimary = false) {
  const item = document.createElement("div");
  item.className = isPrimary ? "mobile-card-metric mobile-card-metric--primary" : "mobile-card-metric";
  if (metric.tone === "muted") {
    item.classList.add("mobile-card-metric--muted");
  }

  const label = document.createElement("span");
  label.className = "mobile-card-metric-label";
  label.textContent = metric.label;

  const value = document.createElement("strong");
  value.className = "mobile-card-metric-value";
  if (metric.statusClass) {
    value.classList.add(...metric.statusClass.split(" "));
  }
  appendCodeV3ValueContent(value, metric.value, metric.meta);

  item.appendChild(label);
  item.appendChild(value);
  metricsContainer.appendChild(item);
}

function appendStructuredMetric(rowElement, metric, rowId = "", rowKey = "") {
  const item = document.createElement("div");
  item.className = "mobile-card-row-metric";
  if (metric.tone === "muted") {
    item.classList.add("mobile-card-row-metric--muted");
  }
  const cellClass =
    getCodeV3GradeCellClass(metric.value) || getCodeV3CellBackgroundClass(metric.value);
  if (cellClass) {
    item.classList.add(cellClass);
  }

  const label = document.createElement("span");
  label.className = "mobile-card-row-metric-label";
  label.textContent = metric.label;

  const value = document.createElement("strong");
  value.className = "mobile-card-row-metric-value";
  if (metric.statusClass) {
    value.classList.add(...metric.statusClass.split(" "));
  }
  appendCodeV3ValueContent(value, metric.value, metric.meta);

  item.appendChild(label);
  item.appendChild(value);
  if (state.currentCategory === "code_v3") {
    attachMobileCodeV3InsightTarget(item, {
      rowId,
      rowKey,
      header: metric.rawHeader,
      value: metric.value,
      meta: metric.meta,
    });
  }
  rowElement.appendChild(item);
}

function appendStructuredPlaceholder(rowElement) {
  const item = document.createElement("div");
  item.className = "mobile-card-row-placeholder";
  item.setAttribute("aria-hidden", "true");
  rowElement.appendChild(item);
}

function buildMetricFromIndex(row, index, usedIndices) {
  const value = normalizeCellValue(row.cells[index]);
  if (!value) return null;

  usedIndices.add(index);
  const rawHeader = state.headers[index];
  return {
    label: rawHeader ? getHeaderLabel(rawHeader) : t("table.mobile.unnamedField"),
    value: formatCellForDisplay(rawHeader, value),
    rawHeader,
    meta: getCellMetric(row, index),
    statusClass: getCodeV3StatusClass(value),
  };
}

function renderCodeV3PrimaryRows(card, row, modelColumnIndex, usedIndices) {
  const primaryIndices = getCodeV3PrimaryHeaderIndices(modelColumnIndex).filter(
    (index) => !usedIndices.has(index) && normalizeCellValue(row.cells[index])
  );

  if (!primaryIndices.length) return false;

  // Keep all project results in one semantic grid. CSS can then switch the
  // grid from three to two columns on narrow phones without leaving holes
  // created by hard-coded, three-item DOM rows.
  const rowElement = document.createElement("div");
  rowElement.className = "mobile-card-row mobile-card-row--codev3-primary";
  const rowId = modelColumnIndex >= 0 ? String(row.cells[modelColumnIndex] ?? "").trim() : "";
  const rowKey = String(row.sourceIndex ?? "");

  primaryIndices.forEach((index) => {
    const metric = buildMetricFromIndex(row, index, usedIndices);
    if (metric) {
      appendStructuredMetric(rowElement, metric, rowId, rowKey);
    }
  });

  card.appendChild(rowElement);

  return true;
}

function renderStructuredCardRows(card, row, layout, headerIndexMap, usedIndices, modelColumnIndex) {
  const hasCodeV3PrimaryRows =
    state.currentCategory === "code_v3"
      ? renderCodeV3PrimaryRows(card, row, modelColumnIndex, usedIndices)
      : false;

  if (!Array.isArray(layout.rows) || !layout.rows.length) {
    return hasCodeV3PrimaryRows;
  }

  let rendered = hasCodeV3PrimaryRows;
  const rowId = modelColumnIndex >= 0 ? String(row.cells[modelColumnIndex] ?? "").trim() : "";
  const rowKey = String(row.sourceIndex ?? "");

  layout.rows.forEach((rowConfig) => {
    const fields = Array.isArray(rowConfig?.fields) ? rowConfig.fields : [];
    const rowMetrics = [];

    fields.forEach((descriptor) => {
      const resolved = resolveFieldByGroup(row, descriptor, headerIndexMap, usedIndices);
      if (resolved) {
        rowMetrics.push(resolved);
      }
    });

    if (!rowMetrics.length) return;

    rendered = true;
    const rowElement = document.createElement("div");
    rowElement.className = "mobile-card-row";
    if (rowConfig.className) {
      rowElement.classList.add(rowConfig.className);
    }

    const columns = isSimpleTableMode()
      ? rowMetrics.length
      : Number(rowConfig.columns) || rowMetrics.length || 1;
    const normalizedColumns = Math.max(1, columns);
    rowElement.style.setProperty("--mobile-card-row-columns", String(normalizedColumns));

    rowMetrics.forEach((metric) => appendStructuredMetric(rowElement, metric, rowId, rowKey));
    if (rowConfig.fillWithPlaceholders && rowMetrics.length < normalizedColumns) {
      for (let i = rowMetrics.length; i < normalizedColumns; i += 1) {
        appendStructuredPlaceholder(rowElement);
      }
    }
    card.appendChild(rowElement);
  });

  return rendered;
}

function renderCardFooterNote(card, row, layout, headerIndexMap, usedIndices) {
  if (!layout.footerNoteField) return;

  const noteMetric = resolveFieldByGroup(row, layout.footerNoteField, headerIndexMap, usedIndices);
  if (!noteMetric) return;

  const note = document.createElement("p");
  note.className = "mobile-card-note";
  note.textContent = `${noteMetric.label}: ${noteMetric.value}`;
  card.appendChild(note);
}

function createMobileCard(row, layout, headerIndexMap, modelColumnIndex) {
  const card = document.createElement("article");
  card.className = `mobile-card ${layout.className}`;

  const usedIndices = new Set();
  const modelValue = modelColumnIndex >= 0 ? normalizeCellValue(row.cells[modelColumnIndex]) : null;
  const reasoning = getReasoningDisplay(modelValue, row.isThink);
  if (modelColumnIndex >= 0) {
    usedIndices.add(modelColumnIndex);
  }

  const header = document.createElement("header");
  header.className = "mobile-card-header";

  const title = document.createElement("h3");
  title.className = "mobile-card-title";
  appendModelNameContent(title, reasoning.name || t("table.mobile.unknownModel"));
  header.appendChild(title);

  const actions = document.createElement("div");
  actions.className = "mobile-card-actions";

  if (row.isThink) {
    const badge = document.createElement("span");
    badge.className = "think-badge";
    badge.textContent = reasoning.badge;
    actions.appendChild(badge);
  }

  if (isSimpleTableMode()) {
    actions.appendChild(createSimpleDeleteButton(row, modelColumnIndex));
  }

  if (actions.childElementCount) {
    header.appendChild(actions);
  }

  card.appendChild(header);

  const hasStructuredRows = renderStructuredCardRows(
    card,
    row,
    layout,
    headerIndexMap,
    usedIndices,
    modelColumnIndex
  );

  if (!hasStructuredRows) {
    const metrics = [];
    const metricGroups = Array.isArray(layout.fieldGroups) ? layout.fieldGroups : [];

    metricGroups.forEach((group) => {
      const resolved = resolveFieldByGroup(row, group, headerIndexMap, usedIndices);
      if (resolved) {
        metrics.push(resolved);
      }
    });

    if (!metrics.length) {
      state.headers.forEach((header, index) => {
        if (metrics.length >= 4 || usedIndices.has(index)) return;
        if (isSimpleHiddenHeader(header)) return;
        const value = normalizeCellValue(row.cells[index]);
        if (!value) return;
        usedIndices.add(index);
        metrics.push({
          label: header ? getHeaderLabel(header) : t("table.mobile.unnamedField"),
          value,
        });
      });
    }

    if (metrics.length) {
      const metricsContainer = document.createElement("div");
      metricsContainer.className = "mobile-card-metrics";
      metrics.forEach((metric, index) => appendCardMetric(metricsContainer, metric, index === 0));
      card.appendChild(metricsContainer);
    }
  }

  renderCardFooterNote(card, row, layout, headerIndexMap, usedIndices);

  const detailsFields = collectRemainingFields(row, usedIndices);
  if (!layout.suppressDetails && detailsFields.length) {
    const details = document.createElement("details");
    details.className = "mobile-card-details";

    const summary = document.createElement("summary");
    summary.textContent = t("table.mobile.moreFields");
    details.appendChild(summary);

    const list = document.createElement("div");
    list.className = "mobile-card-detail-list";

    detailsFields.forEach((field) => {
      const rowNode = document.createElement("div");
      rowNode.className = "mobile-card-detail-row";

      const label = document.createElement("span");
      label.className = "mobile-card-detail-label";
      label.textContent = field.label;

      const value = document.createElement("span");
      value.className = "mobile-card-detail-value";
      value.textContent = field.value;

      rowNode.appendChild(label);
      rowNode.appendChild(value);
      list.appendChild(rowNode);
    });

    details.appendChild(list);
    card.appendChild(details);
  }

  return card;
}

function renderMobileCards(container) {
  const list = document.createElement("div");
  list.className = "mobile-card-list";

  const layout = resolveMobileCardLayout();
  const headerIndexMap = buildHeaderIndexMap(state.headers);
  const modelColumnIndex = findModelColumnIndex(state.headers);

  state.filteredRows.forEach((row) => {
    list.appendChild(createMobileCard(row, layout, headerIndexMap, modelColumnIndex));
  });

  container.appendChild(list);
}

function renderTable() {
  const container = elements.tableContainer;
  hideCodeV3InsightPopover();
  cleanupStickyTableHeader();
  cleanupRowFocusOverlay();
  container.innerHTML = "";
  container.classList.remove("mobile-cards");
  container.classList.remove("table-container--codev3");
  renderTableNote();

  if (!state.headers.length) {
    showPlaceholder(t("placeholders.selectDataset"));
    return;
  }

  if (!state.filteredRows.length) {
    showPlaceholder(t("placeholders.noMatches"));
    return;
  }

  if (isMobileViewport()) {
    container.classList.add("mobile-cards");
    renderMobileCards(container);
    return;
  }

  const headerIndexMap = buildHeaderIndexMap(state.headers);
  const modelColumnIndex = findModelColumnIndex(state.headers);
  const isCodeV3Table = state.currentCategory === "code_v3";
  // 成本列（logic 为“测试成本(元)”，vision 为“成本”）：用于 hover 局部对比
  const costHeader = CATEGORY_CHART_CONFIG[state.currentCategory]?.cost ?? null;
  const costColumnIndex = costHeader ? state.headers.indexOf(costHeader) : -1;

  const table = document.createElement("table");
  if (state.simpleMode) {
    table.classList.add("simple-mode-table");
  }
  if (isCodeV3Table) {
    table.classList.add("codev3-table");
    container.classList.add("table-container--codev3");
  }
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");

  state.headers.forEach((header, index) => {
    if (isSimpleHiddenHeader(header)) return;
    const th = document.createElement("th");
    th.textContent = getHeaderLabel(header);
    if (isCodeV3Table) {
      th.classList.add(...getCodeV3ColumnClasses(header, index, modelColumnIndex));
    }
    th.dataset.sortColumn = String(index);
    th.addEventListener("click", () => toggleSort(index));

    const isActive = state.sort.columnIndex === index;
    if (isActive && state.sort.direction) {
      th.classList.add("sorted");
      const indicator = document.createElement("span");
      indicator.className = "sort-indicator";
      indicator.textContent = state.sort.direction === "asc" ? "↑" : "↓";
      th.appendChild(indicator);
      th.setAttribute("aria-sort", state.sort.direction === "asc" ? "ascending" : "descending");
    } else {
      th.setAttribute("aria-sort", "none");
    }

    // 模型列是榜单的锚点，不提供删列；其余列的标题右上角挂一个小删除 icon。
    if (isSimpleColumnDeleteMode() && index !== modelColumnIndex) {
      th.appendChild(createSimpleColumnDeleteButton(header, index));
    }

    headerRow.appendChild(th);
  });

  if (isSimpleTableMode()) {
    const actionHeader = document.createElement("th");
    actionHeader.className = "simple-delete-header";
    actionHeader.textContent = t("table.header.actions");
    headerRow.appendChild(actionHeader);
  }

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  state.filteredRows.forEach((row) => {
    const tr = document.createElement("tr");
    const rowId = modelColumnIndex >= 0 ? String(row.cells[modelColumnIndex] ?? "").trim() : "";
    const rowKey = String(row.sourceIndex ?? "");
    const family = modelColumnIndex >= 0 ? getModelFamily(row.cells[modelColumnIndex]) : "";
    if (family) {
      tr.dataset.family = family;
    }
    row.cells.forEach((cell, columnIndex) => {
      if (isSimpleHiddenHeader(state.headers[columnIndex])) return;
      const td = document.createElement("td");
      if (isCodeV3Table) {
        td.classList.add(
          ...getCodeV3ColumnClasses(
            state.headers[columnIndex],
            columnIndex,
            modelColumnIndex
          )
        );
      }
      if (columnIndex === modelColumnIndex) {
        td.classList.add("model-cell");
      }
      if (String(state.headers[columnIndex] ?? "").trim() === "中位分数") {
        td.classList.add("median-score-cell");
      }
      if (columnIndex === costColumnIndex) {
        td.classList.add("cost-cell");
        const costNumber = parseCurrencyNumber(cell, "CNY") ?? parseSortableNumber(cell);
        if (costNumber !== null) {
          td.dataset.cost = String(costNumber);
        }
      }
      const reasoningDisplay =
        columnIndex === modelColumnIndex ? getReasoningDisplay(cell, row.isThink) : null;
      const displayValue = cell
        ? formatCellForDisplay(
            state.headers[columnIndex],
            reasoningDisplay ? reasoningDisplay.name : cell
          )
        : "—";
      const statusClass = getCodeV3StatusClass(cell);
      if (statusClass) {
        td.classList.add(...statusClass.split(" "));
      }
      const gradeCellClass = getCodeV3GradeCellClass(cell);
      if (gradeCellClass) {
        td.classList.add(gradeCellClass);
      }
      const cellBackgroundClass = getCodeV3CellBackgroundClass(cell);
      if (cellBackgroundClass) {
        td.classList.add(cellBackgroundClass);
      }
      let modelCellContent = null;
      if (columnIndex === modelColumnIndex) {
        modelCellContent = document.createElement("span");
        modelCellContent.className = "model-cell-content";
        appendModelNameContent(modelCellContent, displayValue);
        td.appendChild(modelCellContent);
      } else {
        appendCodeV3ValueContent(td, displayValue, getCellMetric(row, columnIndex));
      }

      if (isCodeV3Table && columnIndex !== modelColumnIndex) {
        attachCodeV3InsightCell(td, {
          rowId,
          rowKey,
          header: state.headers[columnIndex],
          value: displayValue,
          meta: getCellMetric(row, columnIndex),
        });
      }

      if (columnIndex === modelColumnIndex && row.isThink) {
        td.classList.add("think-model");
        const badge = document.createElement("span");
        badge.className = "think-badge";
        badge.textContent = reasoningDisplay.badge;
        modelCellContent.appendChild(badge);
      }

      if (cell && /^\d+(\.\d+)?%$/.test(cell)) {
        td.style.fontFamily = "var(--font-family-mono)";
      }
      tr.appendChild(td);
    });
    if (isSimpleTableMode()) {
      const actionCell = document.createElement("td");
      actionCell.className = "simple-delete-cell";
      actionCell.appendChild(createSimpleDeleteButton(row, modelColumnIndex));
      tr.appendChild(actionCell);
    }
    tbody.appendChild(tr);
  });

  // 家族高亮：hover 某行时，点亮榜上所有同家族模型（橙色圆点，见 CSS）
  let litFamily = null;
  const clearLitFamily = () => {
    if (litFamily === null) return;
    tbody.querySelectorAll("tr.family-lit").forEach((el) => el.classList.remove("family-lit"));
    litFamily = null;
  };
  tbody.addEventListener("mouseover", (event) => {
    const tr = event.target.closest("tr");
    const family = tr && tr.dataset.family ? tr.dataset.family : null;
    if (family === litFamily) return;
    clearLitFamily();
    if (family === null) return;
    litFamily = family;
    tbody
      .querySelectorAll(`tr[data-family="${CSS.escape(family)}"]`)
      .forEach((el) => el.classList.add("family-lit"));
  });
  tbody.addEventListener("mouseleave", clearLitFamily);

  // 成本局部对比：hover 某成本数字时，以上下 ±5 行为窗口，
  // 高于基准的标红、低于基准的标蓝，基准本身加粗；离开后整列恢复灰色
  let costBaselineRow = -1;
  const clearCostCompare = () => {
    if (costBaselineRow === -1) return;
    tbody.classList.remove("cost-compare-active");
    tbody
      .querySelectorAll(".cost-baseline, .cost-above, .cost-below")
      .forEach((el) => el.classList.remove("cost-baseline", "cost-above", "cost-below"));
    costBaselineRow = -1;
  };
  tbody.addEventListener("mouseover", (event) => {
    const cell = event.target.closest("td.cost-cell");
    if (!cell || cell.dataset.cost === undefined) {
      clearCostCompare();
      return;
    }
    const rowIndex = Array.prototype.indexOf.call(tbody.children, cell.parentElement);
    if (rowIndex === -1 || rowIndex === costBaselineRow) return;
    clearCostCompare();
    costBaselineRow = rowIndex;
    const baseline = Number(cell.dataset.cost);
    tbody.classList.add("cost-compare-active");
    cell.classList.add("cost-baseline");
    const rows = tbody.children;
    const from = Math.max(0, rowIndex - 5);
    const to = Math.min(rows.length - 1, rowIndex + 5);
    for (let i = from; i <= to; i += 1) {
      if (i === rowIndex) continue;
      const target = rows[i].querySelector("td.cost-cell");
      if (!target || target.dataset.cost === undefined) continue;
      const value = Number(target.dataset.cost);
      if (value > baseline) {
        target.classList.add("cost-above");
      } else if (value < baseline) {
        target.classList.add("cost-below");
      }
    }
  });
  tbody.addEventListener("mouseleave", clearCostCompare);

  table.appendChild(tbody);
  container.appendChild(table);
  setupRowFocusOverlay(tbody, container, isCodeV3Table);
  prepareStickyTableHeader();
}

function cleanupRowFocusOverlay() {
  const wrapper = elements.tableContainer?.closest(".table-wrapper");
  wrapper?.querySelectorAll(".row-focus-overlay").forEach((element) => {
    if (typeof element.cleanupOverlay === "function") {
      element.cleanupOverlay();
    }
    element.remove();
  });
}

// 悬停行的装饰层：行内视觉（白底、档位色块、文字）交给真实 tr/td，
// 这里只画横贯整行的底色渐变与行上下方的投影 —— 这两样在行内做不出来。
// 装饰层透明且不承载内容，所以不会盖住文本选区高亮。
function setupRowFocusOverlay(tbody, container, agentic) {
  const wrapper = container.closest(".table-wrapper");
  if (!wrapper) return;

  const overlay = document.createElement("div");
  overlay.className = `row-focus-overlay${agentic ? " row-focus-overlay--agentic" : ""}`;
  overlay.setAttribute("aria-hidden", "true");

  // 上下投影独立成层：水平两端由 mask 淡出，中段最深，形成离地感。
  ["top", "bottom"].forEach((side) => {
    const shadow = document.createElement("div");
    shadow.className = `row-focus-overlay-shadow row-focus-overlay-shadow--${side}`;
    overlay.appendChild(shadow);
  });
  wrapper.appendChild(overlay);

  let activeRow = null;

  const positionOverlay = () => {
    if (!activeRow?.isConnected) return;

    const rowRect = activeRow.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const wrapperRect = wrapper.getBoundingClientRect();

    overlay.style.top = `${rowRect.top - wrapperRect.top}px`;
    overlay.style.left = `${containerRect.left - wrapperRect.left}px`;
    overlay.style.width = `${containerRect.width}px`;
    overlay.style.height = `${rowRect.height}px`;

    // 末行下方没有内容承接投影，关闭下阴影，避免灰带越过表格底边。
    overlay
      .querySelector(".row-focus-overlay-shadow--bottom")
      ?.classList.toggle("is-hidden", activeRow === tbody.lastElementChild);
  };

  const showOverlay = (row) => {
    if (!row || row === activeRow) return;
    activeRow = row;
    positionOverlay();
    overlay.classList.add("is-visible");
  };
  const hideOverlay = () => {
    activeRow = null;
    overlay.classList.remove("is-visible");
  };

  const handleMouseOver = (event) => {
    const row = event.target.closest("tr");
    if (!row || row.parentElement !== tbody) return;
    showOverlay(row);
  };
  const handleMouseLeave = hideOverlay;
  const handleScroll = positionOverlay;

  tbody.addEventListener("mouseover", handleMouseOver);
  tbody.addEventListener("mouseleave", handleMouseLeave);
  container.addEventListener("scroll", handleScroll, { passive: true });

  const resizeObserver =
    typeof ResizeObserver === "function" ? new ResizeObserver(handleScroll) : null;
  resizeObserver?.observe(container);
  overlay.cleanupOverlay = () => {
    tbody.removeEventListener("mouseover", handleMouseOver);
    tbody.removeEventListener("mouseleave", handleMouseLeave);
    container.removeEventListener("scroll", handleScroll);
    resizeObserver?.disconnect();
  };
}

function prepareStickyTableHeader() {
  const container = elements.tableContainer;
  const scope = elements.tableStickyScope;
  const table = container.querySelector("table");
  const thead = container.querySelector("thead");
  if (!scope || !table || !thead || !container.classList.contains("table-container--codev3")) return;

  const stickyHeader = document.createElement("div");
  stickyHeader.className = "sticky-table-header";
  stickyHeader.setAttribute("aria-hidden", "true");

  const viewport = document.createElement("div");
  viewport.className = "table-container table-container--codev3 sticky-table-header-viewport";

  const clonedTable = table.cloneNode(false);
  const clonedHead = thead.cloneNode(true);
  clonedHead.querySelectorAll("th[data-sort-column]").forEach((th) => {
    const columnIndex = Number(th.dataset.sortColumn);
    th.addEventListener("click", () => toggleSort(columnIndex));
  });
  // cloneNode 不复制事件监听，克隆表头上的删列 icon 需要单独接回。
  clonedHead.querySelectorAll("button[data-delete-column]").forEach((button) => {
    const columnIndex = Number(button.dataset.deleteColumn);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      deleteSimpleColumn(columnIndex);
    });
  });
  clonedTable.appendChild(clonedHead);
  viewport.appendChild(clonedTable);
  stickyHeader.appendChild(viewport);
  scope.prepend(stickyHeader);
  syncStickyTableHeaderColumnWidths(table, clonedTable);

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => syncStickyTableHeaderColumnWidths(table, clonedTable))
      : null;
  resizeObserver?.observe(table);
  stickyHeader.cleanupStickyHeader = () => resizeObserver?.disconnect();
  syncStickyTableHeaderScroll();
}

function syncStickyTableHeaderColumnWidths(sourceTable, clonedTable) {
  const sourceHeaders = sourceTable.querySelectorAll("thead th");
  const clonedHeaders = clonedTable.querySelectorAll("thead th");
  if (!sourceHeaders.length || sourceHeaders.length !== clonedHeaders.length) return;

  const tableWidth = sourceTable.getBoundingClientRect().width;
  clonedTable.style.width = `${tableWidth}px`;
  clonedTable.style.minWidth = `${tableWidth}px`;

  sourceHeaders.forEach((sourceHeader, index) => {
    const width = sourceHeader.getBoundingClientRect().width;
    const clonedHeader = clonedHeaders[index];
    clonedHeader.style.boxSizing = "border-box";
    clonedHeader.style.width = `${width}px`;
    clonedHeader.style.minWidth = `${width}px`;
    clonedHeader.style.maxWidth = `${width}px`;
  });
}

function cleanupStickyTableHeader() {
  const stickyHeader = elements.tableStickyScope?.querySelector(".sticky-table-header");
  if (!stickyHeader) return;
  if (typeof stickyHeader.cleanupStickyHeader === "function") {
    stickyHeader.cleanupStickyHeader();
  }
  stickyHeader.remove();
}

function syncStickyTableHeaderScroll() {
  const viewport = elements.tableStickyScope?.querySelector(".sticky-table-header-viewport");
  if (viewport) viewport.scrollLeft = elements.tableContainer.scrollLeft;
}

function renderTableNote() {
  const note = elements.tableNote;
  if (!note) return;

  const isCodeV3 = state.currentCategory === "code_v3" && state.headers.length > 0;
  const hasNewMode = isCodeV3 && state.headers.some((header) => /\(H\)|\(I\)/.test(header));
  const hasGradeValues =
    isCodeV3 && state.rows.some((row) => row.cells.some((cell) => parseCodeV3MinusGrade(cell)));

  if (!hasNewMode && !hasGradeValues) {
    note.hidden = true;
    note.innerHTML = "";
    return;
  }

  note.hidden = false;
  note.classList.toggle("table-note--single", !hasNewMode);

  const gradeItems = [
    ["perfect", "★", t("codev3Note.perfect")],
    ["a", "A", t("codev3Note.gradeA")],
    ["b", "B", t("codev3Note.gradeB")],
    ["c", "C", t("codev3Note.gradeC")],
    ["d", "D", t("codev3Note.gradeD")],
    ["failed", "F", t("codev3Note.failed")],
  ];
  const gradeList = gradeItems
    .map(
      ([tier, label, text]) =>
        `<li><span class="grade-chip grade-chip--${tier}">${label}</span><span>${text}</span></li>`
    )
    .join("");

  const statusItems = [
    ["pass", "Pass", t("codev3Note.pass")],
    ["skip", "Skip", t("codev3Note.skip")],
    ["pending", "Pending", t("codev3Note.pending")],
  ];
  const statusList = statusItems
    .map(
      ([tier, label, text]) =>
        `<span class="note-status-pill"><span class="grade-chip grade-chip--${tier}">${label}</span><span>${text}</span></span>`
    )
    .join("");

  const projectItems = [
    ["C", "codev3Note.projectC", true],
    ["E", "codev3Note.projectE", true],
    ["F", "codev3Note.projectF", true],
    ["H", "codev3Note.projectH", false],
    ["I", "codev3Note.projectI", true],
    ["J", "codev3Note.projectJ", false],
    ["K", "codev3Note.projectK", false],
    ["L", "codev3Note.projectL", false],
    ["M", "codev3Note.projectM", false],
    ["N", "codev3Note.projectN", false],
    ["O", "codev3Note.projectO", false],
    ["P", "codev3Note.projectP", false],
    ["Q", "codev3Note.projectQ", false],
    ["R", "codev3Note.projectR", false],
  ];
  const projectList = projectItems
    .map(
      ([code, key, deprecated]) =>
        `<li class="project-item${deprecated ? " project-item--deprecated" : ""}">` +
        `<span class="project-key">${code}</span>` +
        `<span class="project-label">${t(key)}</span></li>`
    )
    .join("");

  const projectColumn = hasNewMode
    ? [
        `<section class="note-col note-col--projects">`,
        `<h3>${t("codev3Note.projectsTitle")}</h3>`,
        `<ul class="project-list">${projectList}</ul>`,
        `</section>`,
      ].join("")
    : "";

  note.innerHTML = [
    `<div class="note-head">`,
    `<h2 class="note-head-title">${t("codev3Note.sectionTitle")}</h2>`,
    `<span class="note-head-rule" aria-hidden="true"></span>`,
    `</div>`,
    `<div class="note-grid">`,
    `<section class="note-col note-col--grades">`,
    `<h3>${t("codev3Note.title")}</h3>`,
    `<div class="note-ladder-label"><span>${t("codev3Note.ladderLabel")}</span>`,
    `<span class="note-ladder-rule" aria-hidden="true"></span></div>`,
    `<ul class="grade-list">${gradeList}</ul>`,
    `<p class="note-footnote"><span class="note-footnote-tag">${t("codev3Note.footnoteTag")}</span>${t("codev3Note.halfGrade")}</p>`,
    `</section>`,
    projectColumn,
    `<div class="note-status-bar"><span class="note-status-label">${t("codev3Note.statusLabel")}</span>${statusList}</div>`,
    `</div>`,
  ].join("");
}

function toggleSort(columnIndex) {
  if (state.sort.columnIndex === columnIndex) {
    if (state.sort.direction === "asc") {
      state.sort.direction = "desc";
    } else if (state.sort.direction === "desc") {
      state.sort = { columnIndex: null, direction: null };
    } else {
      state.sort.direction = "asc";
    }
  } else {
    state.sort = { columnIndex, direction: "asc" };
  }

  applyFiltersAndRender();
}

function updateMeta(dataset = null) {
  const meta = elements.datasetMeta;
  if (!dataset) {
    const activeDataset =
      state.manifest.find((entry) => buildDatasetKey(entry) === state.currentDatasetKey) ?? null;
    if (!activeDataset) {
      meta.classList.remove("active");
      meta.innerHTML = "";
      return;
    }
    dataset = activeDataset;
  }

  const total = state.rows.length;
  const filtered = state.filteredRows.length;
  const categoryLabel = getCategoryLabel(dataset.category);
  const datasetsForCategory = getDatasetsForCategory(dataset.category);
  const reportCount = datasetsForCategory.length;
  const datasetTitle = dataset.title
    ? translateDatasetTitle(dataset.title)
    : t(DEFAULT_DATASET_TITLE_KEY);
  const datasetLabel = `${dataset.reportDate} · ${datasetTitle}`;

  const recordsLabel =
    filtered !== total
      ? t("meta.records.withTotal", { count: filtered, total })
      : t("meta.records.single", { count: filtered });

  const guideTriggerMarkup = `
    <button
      type="button"
      class="meta-guide-trigger"
      aria-haspopup="dialog"
      aria-controls="gradeGuideCard"
      aria-expanded="false"
    >
      <svg class="meta-guide-trigger__icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M6.2 6.1a1.9 1.9 0 1 1 2.7 1.7c-.7.4-1 .8-1 1.5" />
        <circle class="meta-guide-dot" cx="8" cy="11.6" r=".75" />
      </svg>
      <span>${t("meta.gradeGuideTrigger")}</span>
      <svg class="meta-guide-trigger__chevron" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </button>`;
  const codev3FormatNote =
    dataset.category === "code_v3" ? `<span class="meta-note">${guideTriggerMarkup}</span>` : "";

  meta.innerHTML = `
    <span>${t("meta.category", { label: categoryLabel })}</span>
    <span>${t("meta.dataset", { label: datasetLabel })}</span>
    <span>${recordsLabel}</span>
    <span>${t("meta.datasetCount", { count: reportCount })}</span>
    ${codev3FormatNote}
  `;
  meta.classList.add("active");
  // 信息条每次都会重建按钮；若浮层正开着，把锚点与文案同步到新按钮。
  syncGradeGuideAfterMetaRender();
}

/* ---------------- 「如何解读？」档位图解浮层 ----------------
 * 把原来平铺在信息条里的「1/A 代表扣分数/档位」改成可点击入口，
 * 展开一张 4 栏浮层卡片：每栏用「4 个功能点 + 反馈轮次」的小示意图
 * 解释 A/B/C/D 档，语义与表格下方「档位说明」保持一致。
 * --------------------------------------------------------- */

const GRADE_GUIDE_MARKS = {
  ok: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.4 6.3 11.5 12.8 4.6" /></svg>',
  fail: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4 12 12M12 4 4 12" /></svg>',
  question:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.4 5.9a2.7 2.7 0 1 1 4 2.4c-.9.6-1.4 1.1-1.4 2" /><circle class="gg-dot" cx="8" cy="12.6" r=".85" /></svg>',
};

// 四档按「未通过的功能点数」和「所需人工介入」逐级递进：0/1/2/3 个叉。
const GRADE_GUIDE_PANELS = [
  {
    tier: "a",
    points: ["ok", "ok", "ok", "question"],
    noteKey: "gradeGuide.minorIssue",
    titleKey: "gradeGuide.a.title",
    tagKey: "gradeGuide.a.tag",
    altKey: "gradeGuide.a.alt",
    descKey: "codev3Note.gradeA",
    rounds: [],
  },
  {
    tier: "b",
    points: ["ok", "ok", "ok", "fail"],
    titleKey: "gradeGuide.b.title",
    tagKey: "gradeGuide.b.tag",
    altKey: "gradeGuide.b.alt",
    descKey: "codev3Note.gradeB",
    rounds: [{ labelKey: "gradeGuide.round1", marks: ["ok", "ok", "ok", "ok"] }],
  },
  {
    tier: "c",
    points: ["ok", "ok", "fail", "fail"],
    titleKey: "gradeGuide.c.title",
    tagKey: "gradeGuide.c.tag",
    altKey: "gradeGuide.c.alt",
    descKey: "codev3Note.gradeC",
    rounds: [
      { labelKey: "gradeGuide.round1", marks: ["ok", "ok", "ok", "fail"] },
      { labelKey: "gradeGuide.autonomous", marks: ["ok", "ok", "ok", "ok"] },
    ],
  },
  {
    tier: "d",
    points: ["ok", "fail", "fail", "fail"],
    titleKey: "gradeGuide.d.title",
    tagKey: "gradeGuide.d.tag",
    altKey: "gradeGuide.d.alt",
    descKey: "codev3Note.gradeD",
    rounds: [
      { labelKey: "gradeGuide.humanLogs", marks: ["ok", "ok", "fail", "fail"] },
      // 末排留 1 个叉：即便全程人工介入，仍有改不完的 bug。
      { labelKey: "gradeGuide.roundStuck", marks: ["ok", "ok", "ok", "fail"] },
    ],
  },
];

let gradeGuideRoot = null;
let gradeGuideCard = null;
let gradeGuideArrow = null;
let gradeGuideTrigger = null;

const GRADE_GUIDE_SHEET_QUERY = window.matchMedia("(max-width: 900px)");

function escapeGradeGuideText(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (char) => entities[char]);
}

function buildGradeGuidePoint(mark, index, mini = false) {
  const stateKey =
    mark === "ok"
      ? "gradeGuide.point.ok"
      : mark === "fail"
        ? "gradeGuide.point.fail"
        : "gradeGuide.point.question";
  const label = mini
    ? t(stateKey)
    : t("gradeGuide.featurePointLabel", { n: index + 1, state: t(stateKey) });
  const number = mini ? "" : `<span class="gg-point__no">${index + 1}</span>`;
  return (
    `<li class="gg-point gg-point--${mark}" aria-label="${escapeGradeGuideText(label)}">` +
    `${GRADE_GUIDE_MARKS[mark]}${number}</li>`
  );
}

function buildGradeGuideFigure(panel) {
  const points = panel.points.map((mark, index) => buildGradeGuidePoint(mark, index)).join("");
  // 标注用 4 列网格对齐到第 4 个功能点正下方，避免文字长度（中/英）影响指向。
  const note = panel.noteKey
    ? `<p class="gg-figure__note"><span>${t(panel.noteKey)}</span></p>`
    : "";
  const rounds = panel.rounds.length
    ? `<ol class="gg-rounds">${panel.rounds
        .map(
          (round) =>
            `<li class="gg-round"><span class="gg-round__label">${t(round.labelKey)}</span>` +
            `<ul class="gg-mini">${round.marks
              .map((mark, index) => buildGradeGuidePoint(mark, index, true))
              .join("")}</ul></li>`
        )
        .join("")}</ol>`
    : `<p class="gg-rounds-empty">${t("gradeGuide.noRounds")}</p>`;
  return [
    `<div class="gg-figure" role="img" aria-label="${escapeGradeGuideText(t(panel.altKey))}">`,
    `<p class="gg-figure__label">${t("gradeGuide.featurePoints")}</p>`,
    `<ul class="gg-points">${points}</ul>`,
    note,
    rounds,
    `</div>`,
  ].join("");
}

function buildGradeGuideCardContent() {
  const panels = GRADE_GUIDE_PANELS.map(
    (panel) => `
      <article class="gg-card gg-card--${panel.tier}">
        <header class="gg-card__head">
          <span class="gg-chip">${panel.tier.toUpperCase()}</span>
          <div class="gg-card__heading">
            <h3>${t(panel.titleKey)}</h3>
            <span class="gg-card__tag">${t(panel.tagKey)}</span>
          </div>
        </header>
        ${buildGradeGuideFigure(panel)}
        <p class="gg-card__desc">${t(panel.descKey)}</p>
      </article>`
  ).join("");

  return [
    `<header class="grade-guide__header">`,
    `<div class="grade-guide__intro">`,
    `<p class="grade-guide__kicker">${t("gradeGuide.kicker")}</p>`,
    `<h2 id="gradeGuideTitle">${t("gradeGuide.title")}</h2>`,
    `<p class="grade-guide__lede">${t("gradeGuide.lede")}</p>`,
    `</div>`,
    `<button type="button" class="grade-guide__close" aria-label="${escapeGradeGuideText(
      t("gradeGuide.close")
    )}">×</button>`,
    `</header>`,
    `<div class="grade-guide__grid">${panels}</div>`,
    `<footer class="grade-guide__footer">`,
    `<p class="grade-guide__footnote"><span class="note-footnote-tag">${t(
      "codev3Note.footnoteTag"
    )}</span>${t("codev3Note.halfGrade")}</p>`,
    `<p class="grade-guide__hint">${t("gradeGuide.footnoteHint")}</p>`,
    `</footer>`,
  ].join("");
}

function ensureGradeGuide() {
  if (gradeGuideRoot) return gradeGuideRoot;

  const root = document.createElement("div");
  root.className = "grade-guide";
  root.id = "gradeGuide";
  root.setAttribute("aria-hidden", "true");

  const scrim = document.createElement("div");
  scrim.className = "grade-guide__scrim";
  scrim.addEventListener("click", () => hideGradeGuide({ restoreFocus: true }));
  root.appendChild(scrim);

  const card = document.createElement("section");
  card.className = "grade-guide__card";
  card.id = "gradeGuideCard";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "gradeGuideTitle");
  card.tabIndex = -1;
  card.addEventListener("click", (event) => {
    if (event.target.closest(".grade-guide__close")) hideGradeGuide({ restoreFocus: true });
  });
  root.appendChild(card);

  const arrow = document.createElement("span");
  arrow.className = "grade-guide__arrow";
  arrow.setAttribute("aria-hidden", "true");
  root.appendChild(arrow);

  document.body.appendChild(root);
  gradeGuideRoot = root;
  gradeGuideCard = card;
  gradeGuideArrow = arrow;
  return root;
}

function positionGradeGuide(trigger) {
  if (!trigger || !gradeGuideCard || !gradeGuideRoot) return;
  if (GRADE_GUIDE_SHEET_QUERY.matches) {
    gradeGuideRoot.dataset.placement = "sheet";
    gradeGuideCard.style.removeProperty("left");
    gradeGuideCard.style.removeProperty("top");
    return;
  }

  const rect = trigger.getBoundingClientRect();
  const width = gradeGuideCard.offsetWidth;
  const height = gradeGuideCard.offsetHeight;
  const padding = 16;
  const gap = 10;
  const left = Math.min(
    window.innerWidth - width - padding,
    Math.max(padding, rect.right - width)
  );
  const fitsBelow = rect.bottom + gap + height <= window.innerHeight - padding;
  const placement = fitsBelow ? "bottom" : "top";
  const top = fitsBelow
    ? rect.bottom + gap
    : Math.max(padding, rect.top - height - gap);
  const anchorX = Math.min(
    width - 24,
    Math.max(24, rect.left + rect.width / 2 - left)
  );

  gradeGuideRoot.dataset.placement = placement;
  gradeGuideCard.style.left = `${Math.round(left)}px`;
  gradeGuideCard.style.top = `${Math.round(top)}px`;
  gradeGuideCard.style.setProperty("--guide-anchor-x", `${Math.round(anchorX)}px`);
  gradeGuideArrow.style.left = `${Math.round(left + anchorX - 6)}px`;
  gradeGuideArrow.style.top = `${Math.round(
    placement === "bottom" ? top - 6 : top + height - 6
  )}px`;
}

function showGradeGuide(trigger) {
  const root = ensureGradeGuide();
  gradeGuideTrigger = trigger;
  gradeGuideCard.innerHTML = buildGradeGuideCardContent();
  gradeGuideCard.setAttribute("aria-modal", String(GRADE_GUIDE_SHEET_QUERY.matches));
  // 元素常驻 DOM 且仅 visibility:hidden，布局已可测量，先定位再显示，避免闪跳。
  positionGradeGuide(trigger);
  root.setAttribute("aria-hidden", "false");
  root.classList.add("is-visible");
  trigger.setAttribute("aria-expanded", "true");
  gradeGuideCard.focus({ preventScroll: true });
}

function hideGradeGuide({ restoreFocus = false } = {}) {
  if (!gradeGuideRoot) return;
  const trigger = gradeGuideTrigger;
  const focusWasInsideCard = gradeGuideCard?.contains(document.activeElement);
  gradeGuideRoot.classList.remove("is-visible");
  gradeGuideRoot.setAttribute("aria-hidden", "true");
  if (trigger?.isConnected) {
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus || focusWasInsideCard) trigger.focus({ preventScroll: true });
  }
  gradeGuideTrigger = null;
}

function toggleGradeGuide(trigger) {
  const root = ensureGradeGuide();
  if (root.classList.contains("is-visible") && gradeGuideTrigger === trigger) {
    hideGradeGuide({ restoreFocus: true });
  } else {
    showGradeGuide(trigger);
  }
}

function isGradeGuideOpen() {
  return Boolean(gradeGuideRoot?.classList.contains("is-visible"));
}

function syncGradeGuideAfterMetaRender() {
  if (!isGradeGuideOpen()) return;
  const nextTrigger = elements.datasetMeta.querySelector(".meta-guide-trigger");
  if (!nextTrigger) {
    hideGradeGuide();
    return;
  }
  gradeGuideTrigger = nextTrigger;
  nextTrigger.setAttribute("aria-expanded", "true");
  gradeGuideCard.innerHTML = buildGradeGuideCardContent(); // 语言切换后刷新文案
  gradeGuideCard.setAttribute("aria-modal", String(GRADE_GUIDE_SHEET_QUERY.matches));
  positionGradeGuide(nextTrigger);
}

function showPlaceholder(message) {
  const container = elements.tableContainer;
  cleanupStickyTableHeader();
  cleanupRowFocusOverlay();
  container.classList.remove("mobile-cards");
  container.classList.remove("table-container--codev3");
  container.innerHTML = `<div class="placeholder" role="status">${message}</div>`;
}

/* ---------------- 视图切换 ---------------- */

function setView(view, { sync = true } = {}) {
  const nextView = VALID_VIEWS.has(view) ? view : "board";
  state.view = nextView;
  updateMetricToggle();
  if (nextView !== "board") hideGradeGuide(); // 触发按钮随榜单视图一起隐藏

  // 榜单作为容器视图不显示选中态（选中体现在类别标签上）
  if (elements.viewTabTrends) {
    elements.viewTabTrends.classList.toggle("active", nextView === "trends");
  }
  if (elements.boardView) {
    elements.boardView.hidden = nextView !== "board";
  }
  if (elements.trendsSection) {
    elements.trendsSection.hidden = nextView !== "trends";
  }
  // 趋势视图下类别不显示选中态（回到榜单时恢复当前类别的选中态）
  if (elements.categoryNav) {
    setActiveCategory(nextView === "board" ? state.currentCategory : null);
  }

  if (nextView === "trends") {
    state.trends.category = resolveInitialTrendsCategory();
    if (elements.trendsCategorySelect) {
      elements.trendsCategorySelect.value = state.trends.category || "";
    }
    ensureTrendsData().then(charts.renderTrends);
  } else {
    if (!state.currentDatasetKey && state.currentCategory) {
      handleCategoryChange(state.currentCategory);
    } else {
      charts.updateChartVisibility();
      charts.renderChart();
    }
  }

  if (sync) {
    syncHashFromState();
  }
}

function resolveInitialTrendsCategory() {
  if (state.trends.category && TRENDS_SUPPORTED.has(state.trends.category)) {
    return state.trends.category;
  }
  if (TRENDS_SUPPORTED.has(state.currentCategory)) {
    return state.currentCategory;
  }
  // 按固定的类别顺序取第一个有数据的，而不是依赖 manifest 排列顺序
  const available = new Set(state.manifest.map((entry) => entry.category));
  const preferred = CATEGORY_ORDER.find(
    (category) => TRENDS_SUPPORTED.has(category) && available.has(category)
  );
  return preferred || "logic";
}

function buildTrendsCategoryOptions() {
  if (!elements.trendsCategorySelect || !state.manifest.length) return;
  const seen = new Set();
  const categories = state.manifest
    .map((entry) => entry.category)
    .filter((category) => {
      if (!TRENDS_SUPPORTED.has(category) || seen.has(category)) return false;
      seen.add(category);
      return true;
    });
  categories.sort((a, b) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b));
  setSelectOptions(
    elements.trendsCategorySelect,
    categories.map((category) => ({ value: category, label: getCategoryLabel(category) })),
    state.trends.category || resolveInitialTrendsCategory()
  );
}

/* ---------------- 趋势视图 ---------------- */

async function ensureTrendsData() {
  if (!charts.available) return;
  const category = state.trends.category;
  if (!category || !TRENDS_SUPPORTED.has(category)) {
    state.trends.months = [];
    state.trends.series = [];
    return;
  }
  if (state.trends.loadedCategory === category && state.trends.months.length) {
    return;
  }

  state.trends.loading = true;
  charts.renderTrendsStatus();

  const config = CATEGORY_CHART_CONFIG[category];
  const entries = state.manifest
    .filter((entry) => entry.category === category && (entry.title === "月榜" || !entry.title))
    .sort((a, b) => (a.reportDate < b.reportDate ? -1 : a.reportDate > b.reportDate ? 1 : 0));

  const months = await Promise.all(
    entries.map(async (entry) => {
      try {
        const { headers, rows } = await fetchDatasetFile(datasetPath(entry));
        const modelIndex = findModelColumnIndex(headers);
        const thinkIndex = headers.findIndex(
          (header) => String(header || "").trim().toLowerCase() === "think"
        );
        if (modelIndex === -1 || thinkIndex === -1) return null;
        const thinkingRows = rows.filter((cells) => isThinkRow(cells[thinkIndex]));
        if (!thinkingRows.length) return null;

        const scoreCandidates = [config.score, config.fallbackScore]
          .filter(Boolean)
          .filter((header, index, all) => all.indexOf(header) === index)
          .map((header, priority) => {
            const scoreIndex = headers.indexOf(header);
            if (scoreIndex === -1) return null;
            const scoresByModel = new Map();
            thinkingRows.forEach((cells) => {
              const name = String(cells[modelIndex] || "").trim();
              const score = parseSortableNumber(cells[scoreIndex]);
              if (!name || score === null || scoresByModel.has(name)) return;
              scoresByModel.set(name, score);
            });
            return {
              header,
              priority,
              scored: [...scoresByModel].map(([name, score]) => ({ name, score })),
            };
          })
          .filter(Boolean)
          .sort((a, b) => b.scored.length - a.scored.length || a.priority - b.priority);
        const selectedScores = scoreCandidates[0];
        const scored = selectedScores?.scored || [];
        if (!scored.length) return null;

        scored.sort((a, b) => b.score - a.score);
        const n = scored.length;
        const ranks = new Map();
        scored.forEach((item, index) => {
          if (ranks.has(item.name)) return;
          ranks.set(item.name, {
            rank: index + 1,
            percentile: n > 1 ? ((n - index - 1) / (n - 1)) * 100 : 100,
            score: item.score,
            scoreMetric: selectedScores.header,
            cohortSize: n,
          });
        });
        return {
          key: entry.reportDate,
          label: entry.reportDate,
          scoreMetric: selectedScores.header,
          ranks,
        };
      } catch (error) {
        console.warn("Trends: skipping", datasetPath(entry), error);
        return null;
      }
    })
  );

  state.trends.months = months.filter(Boolean);
  state.trends.loadedCategory = category;
  state.trends.loading = false;
  buildTrendsSeriesList();
}

function buildTrendsSeriesList() {
  const months = state.trends.months;
  const configuredSeries = state.modelSeries[state.trends.category] || [];
  const seriesDefinitions = configuredSeries.length
    ? configuredSeries
    : buildIndividualModelSeries(months);

  const series = seriesDefinitions
    .map(({ name, members }) => {
      const seenVersions = new Set();
      const records = months.map((month) => {
        let modelName = null;
        let rankRecord = null;
        for (let index = members.length - 1; index >= 0; index -= 1) {
          const candidate = members[index];
          const candidateRecord = month.ranks.get(candidate);
          if (!candidateRecord) continue;
          modelName = candidate;
          rankRecord = candidateRecord;
          break;
        }
        if (!rankRecord) return null;
        const isVersionStart = !seenVersions.has(modelName);
        seenVersions.add(modelName);
        return { ...rankRecord, modelName, isVersionStart };
      });

      let latestMonthIndex = records.length - 1;
      while (latestMonthIndex >= 0 && !records[latestMonthIndex]) latestMonthIndex -= 1;
      if (latestMonthIndex < 0) return null;
      return {
        name,
        members,
        records,
        latestMonthIndex,
        percentile: records[latestMonthIndex].percentile,
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.latestMonthIndex - a.latestMonthIndex ||
        b.percentile - a.percentile ||
        state.collator.compare(a.name, b.name)
    );

  state.trends.series = series;
  const validNames = new Set(series.map((item) => item.name));
  state.trends.selected = new Set([...state.trends.selected].filter((name) => validNames.has(name)));
  if (!state.trends.selected.size) {
    series
      .slice(0, TRENDS_DEFAULT_SELECTED)
      .forEach((item) => state.trends.selected.add(item.name));
  }
}

function buildIndividualModelSeries(months) {
  const names = new Set();
  months.forEach((month) => month.ranks.forEach((value, name) => names.add(name)));
  return [...names].map((name) => ({ name, members: [name] }));
}
