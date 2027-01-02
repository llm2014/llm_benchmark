/**
 * Benchmark domain rules and data helpers.
 *
 * This module intentionally has no DOM or Chart.js dependency so it can be
 * imported directly by lightweight validation scripts and browser modules.
 */

export const CATEGORY_ORDER = ["logic", "code_v3", "vision"];

export const DEFAULT_INFERENCE_FILTER = "all";
const VALID_INFERENCE_FILTERS = new Set(["all", "think", "non-think"]);

export const DEFAULT_COUNTRY_FILTER = "all";
const VALID_COUNTRY_FILTERS = new Set(["all", "china", "usa", "other"]);

export const MOBILE_BREAKPOINT_PX = 768;
export const MODEL_HEADER_CANDIDATES = ["模型", "Model"];

const CHINA_MODEL_PATTERNS = [
  /[\u4e00-\u9fff]/,
  /^k2(?:\b|[.\s-])/i,
  /\b(?:baichuan|chatglm|coze|deepseek|doubao|ernie|erine|glm|hunyuan|kat|kimi|ling|longcat|minimax|mimo|openpangu|pangu|qwen|qwn|qvq|qwq|ring|seed|sensechat|sensenova|spark|step|tencent|tiangong|yi|hy|dots)(?=$|[^a-z0-9]|[0-9])/i,
];

const US_MODEL_PATTERNS = [
  /\b(?:amazon|anthropic|chatgpt|claude|fable|gemini|gemm3|gemma|gpt|grok|haiku|llama|muse|o1|o3|o4|openai|opus|sonnet)(?=$|[^a-z0-9]|[0-9])/i,
];

export const CODE_V3_AUXILIARY_HEADERS = new Set([
  "unprompted",
  "ide/cli",
  "scaffold",
  "think",
  "总扣分",
]);

// Agentic grade ladder — a rank of letter tiers, NOT a test score. Reused by
// the sort key and by the Agentic duration/grade chart. `minus` (deduction)
// never enters this mapping: it ranks cells within a tier, not across tiers.
export const CODE_V3_GRADE_LADDER = new Map([
  ["Perfect", 10],
  ["A+", 8],
  ["A", 7],
  ["B+", 6],
  ["B", 5],
  ["C+", 4],
  ["C", 3],
  ["D+", 2],
  ["D", 1],
  ["Failed", 0],
]);

// Historical data remains in the manifest but is not exposed in navigation.
export const HIDDEN_CATEGORIES = new Set(["code"]);

export const CATEGORY_CHART_CONFIG = {
  logic: {
    score: "中位分数",
    fallbackScore: "极限分数",
    cost: "测试成本(元)",
    time: "平均耗时(秒)",
    token: "Token",
    swapAxes: true,
  },
  vision: {
    score: "中位分数",
    fallbackScore: "极限分数",
    cost: "成本",
    time: "平均耗时/s",
    swapAxes: true,
  },
};

export const TRENDS_SUPPORTED = new Set(
  Object.keys(CATEGORY_CHART_CONFIG).filter((category) => !HIDDEN_CATEGORIES.has(category))
);

export const TRENDS_DEFAULT_SELECTED = 6;
export const CNY_PER_USD = 6.7;

/**
 * 价格单元格的货币规则：
 * - 优先读取数据里的货币符号（¥ / ￥ / $）；
 * - 没有符号时按人民币（CNY）兜底；
 * - 展示时按界面语言统一成同一种货币（zh-CN -> CNY，en-US -> USD）。
 */
export const CURRENCY_HEADERS = new Set([
  "测试成本(元)",
  "价格(元/百万)",
  "成本",
  "成本(元)",
]);

const LOCALE_CURRENCY = {
  "zh-CN": "CNY",
  "en-US": "USD",
};

const CURRENCY_SYMBOL_TO_CODE = { "¥": "CNY", "￥": "CNY", $: "USD" };
// 括号里的价格（Agentic 表格）与整格价格共用同一套 token 规则。
const CURRENCY_TOKEN = "[¥￥$]?\\s*-?\\d[\\d,]*(?:\\.\\d+)?";
const CURRENCY_VALUE_PATTERN = /^\s*([¥￥$])?\s*(-?\d[\d,]*(?:\.\d+)?)\s*$/;
// Agentic 单元格统一语法：[m/]n[(k)] —— m=扣分数，n=档位，k=成本。
// 一条正则覆盖 m/n(k)、m/n、n(k)、n；Perfect 与 A+/B/C… 同为 n，不再是特例。
const CODE_V3_CELL_PATTERN = new RegExp(
  `^(?:(.+?)\\/)?(Perfect|([ABCD])([+-]?))(?:\\(\\s*(${CURRENCY_TOKEN})\\s*\\))?$`,
  "i"
);

export function getLocaleCurrency(locale) {
  return LOCALE_CURRENCY[locale] || "CNY";
}

/** 解析一个价格文本。无符号时按 CNY 处理；非价格文本返回 null。 */
export function parseCurrencyValue(value) {
  const match = CURRENCY_VALUE_PATTERN.exec(String(value ?? "").trim());
  if (!match) return null;
  const amount = Number(match[2].replace(/,/g, ""));
  if (!Number.isFinite(amount)) return null;
  return {
    amount,
    amountText: match[2],
    currency: match[1] ? CURRENCY_SYMBOL_TO_CODE[match[1]] : "CNY",
    explicit: Boolean(match[1]),
  };
}

export function convertCurrency(amount, from, to) {
  if (from === to || !Number.isFinite(amount)) return amount;
  if (from === "CNY" && to === "USD") return amount / CNY_PER_USD;
  if (from === "USD" && to === "CNY") return amount * CNY_PER_USD;
  return amount;
}

/** 把价格文本解析成指定货币的数值，供排序 / 图表 / 成本对比使用。 */
export function parseCurrencyNumber(value, targetCurrency = "CNY") {
  const parsed = parseCurrencyValue(value);
  return parsed ? convertCurrency(parsed.amount, parsed.currency, targetCurrency) : null;
}

export function formatCurrencyAmount(amount, currency) {
  if (!Number.isFinite(amount)) return "—";
  const decimals = Math.abs(amount) >= 1 ? 2 : 3;
  if (currency === "USD") return `$${amount.toFixed(decimals)}`;
  return `¥${Number(amount.toFixed(decimals))}`;
}

/**
 * 把价格文本格式化成当前语言的统一货币。
 * allowBare 为真时，无符号的纯数字也按人民币参与换算；否则只处理带符号的价格。
 */
export function formatPriceForLocale(value, locale, { allowBare = false } = {}) {
  const parsed = parseCurrencyValue(value);
  if (!parsed || (!parsed.explicit && !allowBare)) return null;
  const target = getLocaleCurrency(locale);
  if (parsed.currency === target) {
    return `${target === "USD" ? "$" : "¥"}${parsed.amountText}`;
  }
  return formatCurrencyAmount(convertCurrency(parsed.amount, parsed.currency, target), target);
}

export function median(values) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function normalizeInferenceFilter(value) {
  return VALID_INFERENCE_FILTERS.has(value) ? value : DEFAULT_INFERENCE_FILTER;
}

export function normalizeCountryFilter(value) {
  return VALID_COUNTRY_FILTERS.has(value) ? value : DEFAULT_COUNTRY_FILTER;
}

export function buildDatasetKey(dataset) {
  return `${dataset.category}|${dataset.reportDate}|${dataset.tableIndex}`;
}

export function getDatasetDirectoryFromPath(path) {
  if (typeof path !== "string" || !path) return "default";
  const normalized = path.replace(/^\.\//, "");
  const segments = normalized.split("/");
  if (segments.length >= 2 && segments[0] === "data") {
    return segments[1];
  }
  return "default";
}

export function classifyModelCountry(modelName) {
  const normalizedName = String(modelName || "").trim();
  if (US_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedName))) {
    return "usa";
  }
  if (CHINA_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedName))) {
    return "china";
  }
  
  return "other";
}

export function parseCsv(text) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (!lines.length) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map((line) => parseCsvLine(line, headers.length));
  return { headers, rows };
}

export function parseCsvLine(line, expectedLength) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());

  if (typeof expectedLength === "number" && result.length < expectedLength) {
    while (result.length < expectedLength) {
      result.push("");
    }
  }

  return result;
}

export function parseSortableNumber(value) {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || /^-+$/.test(trimmed)) return null;
  if (/^\d{2}-\d{2}-\d{2}$/.test(trimmed) || /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.replace(/[¥￥$,%]/g, "").replace(/[^\d.-]/g, "");
  if (!normalized || normalized === "-" || normalized === ".") return null;
  const number = Number(normalized);
  return Number.isNaN(number) ? null : number;
}

export function isThinkRow(value) {
  if (value === undefined || value === null) return false;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

export function getModelFamily(name) {
  const normalized = String(name || "").trim();
  if (!normalized) return "";
  const match = normalized.match(/^[^\s-]+/);
  return match ? match[0].toLowerCase() : "";
}

// The same model can be evaluated at several reasoning-effort tiers; the tier
// is carried by a trailing parenthesised value, e.g. "GLM-5.3 (max)" vs
// "GLM-5.3 (low)". A row without parentheses is the implicit default tier.
const TRAILING_MODEL_TIER_PATTERN = /^(.*?)\s*\(([^()]*)\)\s*$/;

export function parseModelTier(modelName) {
  const name = String(modelName ?? "").trim();
  const match = TRAILING_MODEL_TIER_PATTERN.exec(name);
  if (!match) return { base: name, tier: "", tierLabel: "" };
  const base = match[1].trim();
  const tierLabel = match[2].trim();
  if (!base || !tierLabel) return { base: name, tier: "", tierLabel: "" };
  return { base, tier: tierLabel.toLowerCase(), tierLabel };
}

/**
 * Group visible rows that share a model base but differ in effort tier.
 * Indices refer back to the caller's array so the result can be joined with
 * Chart.js dataset points. Plain duplicate rows (identical names, no tier)
 * are intentionally excluded: there is no tier ladder to draw.
 *
 * @param {string[]} labels model names in dataset order
 * @returns {{ byIndex: Record<string, object>, groups: object[] }}
 */
export function buildModelTierGroups(labels) {
  const byBase = new Map();
  labels.forEach((label, index) => {
    const { base, tier, tierLabel } = parseModelTier(label);
    if (!base) return;
    const member = { index, label: String(label ?? ""), tier, tierLabel };
    const members = byBase.get(base);
    if (members) members.push(member);
    else byBase.set(base, [member]);
  });

  const byIndex = {};
  const groups = [];
  byBase.forEach((members, base) => {
    if (members.length < 2) return;
    if (!members.some((member) => member.tier)) return;
    if (new Set(members.map((member) => member.tier)).size < 2) return;
    const group = { base, members };
    groups.push(group);
    members.forEach((member) => {
      byIndex[member.index] = group;
    });
  });
  return { byIndex, groups };
}

export function normalizeHeaderKey(header) {
  return String(header ?? "").trim().toLowerCase();
}

export function isCodeV3AuxiliaryHeader(header) {
  return CODE_V3_AUXILIARY_HEADERS.has(normalizeHeaderKey(header));
}

export function isCodeV3ProjectColumn(headers, currentCategory, columnIndex) {
  if (currentCategory !== "code_v3") return false;
  const header = headers[columnIndex];
  return (
    !isCodeV3AuxiliaryHeader(header) &&
    !MODEL_HEADER_CANDIDATES.some(
      (candidate) => normalizeHeaderKey(candidate) === normalizeHeaderKey(header)
    )
  );
}

export function parseCodeV3MinusGrade(value) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return null;
  const match = CODE_V3_CELL_PATTERN.exec(normalized);
  if (!match) return null;
  const isPerfect = match[3] === undefined;
  const gradeBase = isPerfect ? "Perfect" : match[3].toUpperCase();
  return {
    // The leading "4/" in "4/A+" is the point deduction, not a ranking.
    minus: match[1] ? match[1].trim() : null,
    grade: isPerfect ? "Perfect" : `${gradeBase}${match[4] || ""}`,
    gradeBase,
    price: match[5] || null,
  };
}

/**
 * Agentic 单元格的状态文字可带括号后缀，例如 Failed(5/12)、Timeout(132.23)。
 * 归一化成「视觉语调」而非原始状态名：Timeout 与 Failed 同属失败态，
 * 排序档位、文字颜色、单元格底色与导出配色均完全一致，因此统一返回 failed。
 * pass / skip / pending 保持各自语调；档位格（如 4/A+($53.57)）返回 null。
 */
export function getCodeV3StatusTone(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized) return null;
  if (normalized === "pass") return "pass";
  if (normalized === "skip") return "skip";
  if (/^(?:failed|timeout)\b/.test(normalized)) return "failed";
  if (/^pending\b/.test(normalized)) return "pending";
  return null;
}

/** Numeric ladder position of an Agentic cell, Perfect 10 → Failed 0.
 *  Pass sits halfway between A (7) and A+ (8); treating it as exactly A
 *  understates it, treating it as A+ overstates it. Skip / Pending are status
 *  marks, not grades, so they return null and never enter the average tier.
 *  Timeout shares the failed tone and lands at 0. */
export function gradeLadderScore(value) {
  const normalized = String(value ?? "").trim();
  if (!normalized) return null;
  const parsed = parseCodeV3MinusGrade(normalized);
  if (parsed) {
    const score = CODE_V3_GRADE_LADDER.get(parsed.grade);
    return Number.isFinite(score) ? score : null;
  }
  const tone = getCodeV3StatusTone(normalized);
  if (tone === "failed") return 0;
  if (tone === "pass") {
    return (CODE_V3_GRADE_LADDER.get("A") + CODE_V3_GRADE_LADDER.get("A+")) / 2;
  }
  return null;
}

// minus (point deduction) refines the tier from within: a `5/B` must rank
// below a `10/B` without ever dropping into the C+ tier. Its scale differs by
// tier (A+ ~1..6, D ~13..60), so a global constant would saturate weak tiers
// while barely moving strong ones. Normalize within each tier using that
// tier's own P10/P50/P90 from the loaded dataset, then scale by a quarter of
// the ladder's smallest step — derived from the ladder, not from the data.
const AGENTIC_LADDER_VALUES = [...new Set(CODE_V3_GRADE_LADDER.values())].sort((a, b) => a - b);
const AGENTIC_MIN_LADDER_STEP = Math.min(
  ...AGENTIC_LADDER_VALUES.slice(1).map((value, index) => value - AGENTIC_LADDER_VALUES[index])
);
export const AGENTIC_WITHIN_TIER_OFFSET = AGENTIC_MIN_LADDER_STEP / 4;

/** Empirical within-tier deduction profile from the currently loaded dataset. */
export function buildAgenticMinusProfile(cells) {
  const byGrade = new Map();
  for (const value of cells) {
    const parsed = parseCodeV3MinusGrade(String(value ?? "").trim());
    if (!parsed || parsed.minus === null) continue;
    const minus = Number(parsed.minus);
    if (!Number.isFinite(minus)) continue;
    if (!byGrade.has(parsed.grade)) byGrade.set(parsed.grade, []);
    byGrade.get(parsed.grade).push(minus);
  }
  const profile = new Map();
  byGrade.forEach((values, grade) => {
    const sorted = values.slice().sort((a, b) => a - b);
    const quantile = (ratio) =>
      sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))];
    profile.set(grade, { p10: quantile(0.1), p50: quantile(0.5), p90: quantile(0.9) });
  });
  return profile;
}

/** Scorer: the tier's median deduction is the reference, so typical cells sit
 *  at the nominal ladder score and only within-tier deviations move them. */
export function createAgenticGradeWeighter(profile) {
  return (value) => {
    const normalized = String(value ?? "").trim();
    const base = gradeLadderScore(normalized);
    if (base === null) return null;
    const parsed = parseCodeV3MinusGrade(normalized);
    if (!parsed || parsed.minus === null) return base;
    const minus = Number(parsed.minus);
    const band = profile?.get(parsed.grade);
    if (!Number.isFinite(minus) || !band) return base;
    const p50 = band.p50;
    const spread = minus <= p50 ? p50 - band.p10 : band.p90 - p50;
    const relative = spread > 0 ? (minus - p50) / spread : 0;
    return base - AGENTIC_WITHIN_TIER_OFFSET * Math.max(-1, Math.min(1, relative));
  };
}

// 状态文字后可跟一个括号价格（Timeout(132.23)），与档位格的 (k) 同规则。
// Failed(5/12)、FAILED(7/12) 这类分数后缀不符合价格语法，保持整串状态文字。
const CODE_V3_STATUS_PRICE_PATTERN = new RegExp(
  `^([A-Za-z][A-Za-z\\s-]*)\\(\\s*(${CURRENCY_TOKEN})\\s*\\)$`
);

/** 拆出状态文字与括号价格，供页面与导出图片按档位价格的规格渲染小字。 */
export function parseCodeV3StatusPrice(value) {
  const normalized = String(value ?? "").trim();
  if (!getCodeV3StatusTone(normalized)) return null;
  const match = CODE_V3_STATUS_PRICE_PATTERN.exec(normalized);
  if (!match) return null;
  return { label: match[1].trim(), price: match[2].trim() };
}

const CODE_V3_INSIGHT_KIND_BY_MARKER = new Map([
  ["+", "positive"],
  ["-", "negative"],
  ["#", "finding"],
]);

export function extractCodeV3TaskId(header) {
  const match = String(header ?? "").trim().match(/\(([A-Z])\)\s*$/);
  return match ? match[1] : null;
}

export function parseCodeV3InsightLine(value) {
  const line = String(value ?? "").trim();
  const marker = line.charAt(0);
  const kind = CODE_V3_INSIGHT_KIND_BY_MARKER.get(marker);
  const text = line.slice(1).trim();
  if (!kind || !text) return null;
  return { marker, kind, text };
}

/** Insights are keyed by a stable per-dataset row key, never by model name:
 *  a dataset can contain two rows with the same model, and sharing a key would
 *  make one row's insight overwrite the other's on hover. */
export function buildCodeV3InsightIndex(payload) {
  const byRowKey = new Map();
  const rows = Array.isArray(payload?.rows) ? payload.rows : [];

  rows.forEach((row) => {
    const rowKey = String(row?.rowKey ?? "").trim();
    if (!rowKey || !Array.isArray(row?.tasks)) return;

    const byTask = new Map();
    row.tasks.forEach((task) => {
      const taskId = String(task?.taskId ?? "").trim().toUpperCase();
      if (!/^[A-Z]$/.test(taskId) || !task?.lines || typeof task.lines !== "object") return;

      const linesByLocale = new Map();
      Object.entries(task.lines).forEach(([locale, lines]) => {
        if (!Array.isArray(lines)) return;
        const parsedLines = lines.map(parseCodeV3InsightLine).filter(Boolean);
        if (parsedLines.length) {
          linesByLocale.set(locale, parsedLines);
        }
      });

      if (linesByLocale.size) {
        byTask.set(taskId, { taskId, linesByLocale });
      }
    });

    if (byTask.size) {
      byRowKey.set(rowKey, byTask);
    }
  });

  return {
    schemaVersion: Number(payload?.schemaVersion) || 1,
    datasetKey: String(payload?.datasetKey ?? ""),
    defaultLocale: String(payload?.defaultLocale ?? "zh-CN"),
    byRowKey,
  };
}

export function resolveCodeV3Insight(index, rowKey, taskId, locale) {
  const task = index?.byRowKey?.get(rowKey)?.get(taskId);
  if (!task) return null;
  const lines =
    task.linesByLocale.get(locale) ?? task.linesByLocale.get(index.defaultLocale) ?? null;
  return lines?.length ? { taskId, lines } : null;
}

export function parseCodeV3SortKey(value) {
  const normalized = String(value ?? "").trim();
  const tone = getCodeV3StatusTone(normalized);
  if (tone === "pass") return { gradeOrder: 9, errorCount: 0 };
  // Failed 与 Timeout 同为最低档，排在档位格之后。
  if (tone === "failed") return { gradeOrder: 0, errorCount: 0 };
  const parsed = parseCodeV3MinusGrade(normalized);
  if (parsed) {
    const errorCount = parsed.minus === null ? 0 : Number(parsed.minus);
    if (!Number.isNaN(errorCount)) {
      return {
        gradeOrder: CODE_V3_GRADE_LADDER.get(parsed.grade),
        errorCount,
      };
    }
  }
  const match = normalized.match(/^>?\s*(\d+(?:\.\d+)?)$/);
  return match ? { gradeOrder: 0.5, errorCount: Number(match[1]) } : null;
}

export function compareCodeV3SortKeys(a, b, direction) {
  if (a.gradeOrder !== b.gradeOrder) {
    return (a.gradeOrder - b.gradeOrder) * (direction === "desc" ? -1 : 1);
  }
  if (a.errorCount !== b.errorCount) {
    return (a.errorCount - b.errorCount) * (direction === "desc" ? 1 : -1);
  }
  return 0;
}

export function sortRows(rows, columnIndex, direction, context) {
  const { currentCategory, headers, collator } = context;
  const isCodeV3Project = isCodeV3ProjectColumn(headers, currentCategory, columnIndex);
  const isCurrencyColumn = CURRENCY_HEADERS.has(String(headers?.[columnIndex] ?? "").trim());
  const multiplier = direction === "desc" ? -1 : 1;
  // 价格列先归一化成人民币再比较，避免 ¥ / $ 混写时按面值排序。
  const parseNumber = isCodeV3Project
    ? parseCodeV3SortKey
    : isCurrencyColumn
      ? (value) => parseCurrencyNumber(value, "CNY") ?? parseSortableNumber(value)
      : parseSortableNumber;
  const numbers = rows
    .map((row) => parseNumber(row.cells[columnIndex]))
    .filter((value) => value !== null);
  const isMostlyNumeric = isCodeV3Project || numbers.length >= rows.length / 2;

  return rows.slice().sort((a, b) => {
    const valueA = a.cells[columnIndex] ?? "";
    const valueB = b.cells[columnIndex] ?? "";

    if (isMostlyNumeric) {
      const numA = parseNumber(valueA);
      const numB = parseNumber(valueB);
      if (numA === null && numB === null) {
        return collator.compare(String(valueA), String(valueB));
      }
      if (numA === null) return 1;
      if (numB === null) return -1;
      if (isCodeV3Project) {
        return compareCodeV3SortKeys(numA, numB, direction);
      }
      if (numA === numB) return 0;
      return numA > numB ? multiplier : -multiplier;
    }

    return collator.compare(String(valueA), String(valueB)) * multiplier;
  });
}
