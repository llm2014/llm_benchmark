/**
 * Unified dataset loader (schemaVersion 2).
 *
 * Data files under data/* are JSON documents with explicit columns, typed task
 * cells and inline insights. The rest of the dashboard still works on the
 * legacy { headers, rows } string matrix plus a code_v3 insight index, so this
 * module is the single compatibility boundary: it materialises typed cells
 * back into the display strings consumed by rendering, sorting and export.
 *
 * Only the code_v3 (Agentic) datasets use this format. logic / vision / code
 * stay CSV because they are pasted straight out of a spreadsheet; see
 * fetchCsvTable below for that path.
 *
 * Once a renderer consumes typed cells directly, serializeCell and the
 * legacy matrix can be retired without touching the data files.
 *
 * Typed metrics that must not enter the display string (currently `duration`,
 * task wall time in minutes) travel in a parallel `metrics` matrix aligned
 * cell-for-cell with `rows`. A null entry means "no metrics for this cell".
 */
import {
  buildCodeV3InsightIndex,
  parseCsv,
} from "./benchmark-domain.js?v=20261226-leaderboard-fixes";


/** Structured task cell -> the exact legacy cell string; others are strings.
 *  `grade` may be a ladder (A+) or a status word (Timeout); `cost` is always
 *  the parenthesised currency token. duration is intentionally omitted: the
 *  legacy cell grammar only accepts a currency token in parentheses (see
 *  parseCodeV3MinusGrade / parseCodeV3StatusPrice). */
export function serializeCell(cell) {
  if (cell === null || cell === undefined) return "";
  if (typeof cell !== "object") return String(cell);
  // `minus` is the point deduction printed before the grade, not a rank.
  const minus = "minus" in cell ? `${cell.minus}/` : "";
  const cost = cell.cost ? `(${cell.cost})` : "";
  return `${minus}${cell.grade}${cost}`;
}

/** Typed per-cell metrics, in the same shape as the string matrix.
 *  A cell with a `duration` key always yields an entry, even when its value is
 *  still null: the renderer needs to know the metric slot exists so it can keep
 *  the second line reserved and avoid row-height jumps on toggle. */
function materializeMetrics(payload, keys) {
  return (payload?.rows || []).map((row) =>
    keys.map((key) => {
      const cell = row.cells?.[key];
      if (!cell || typeof cell !== "object" || !("duration" in cell)) return null;
      return { duration: cell.duration };
    })
  );
}

/** Rebuild the sidecar-shaped payload the existing insight index expects. */
function buildInsightIndex(payload) {
  const rows = [];
  // The row key is the position in the JSON `rows` array. Model names are not
  // unique within a dataset, so they cannot identify which row owns an insight.
  (payload.rows || []).forEach((row, index) => {
    const tasks = Object.entries(row.insights || {}).map(([taskId, lines]) => ({ taskId, lines }));
    if (tasks.length) rows.push({ rowKey: String(index), tasks });
  });
  return buildCodeV3InsightIndex({
    schemaVersion: payload.schemaVersion,
    defaultLocale: payload.defaultLocale || "zh-CN",
    rows,
  });
}

export function materializeDataset(payload) {
  // columns is an ordered key -> label map; key order defines column order.
  const columns = payload?.columns || {};
  const keys = Object.keys(columns);
  const headers = keys.map((key) => columns[key]);
  const rows = (payload?.rows || []).map((row) =>
    keys.map((key) => serializeCell(row.cells?.[key]))
  );
  return {
    headers,
    rows,
    insights: buildInsightIndex(payload),
    metrics: materializeMetrics(payload, keys),
  };
}

export async function fetchDataset(path, { formatError } = {}) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) {
    const message = `Unable to load dataset: ${path} (${response.status})`;
    throw new Error(formatError ? formatError(path) : message);
  }
  return materializeDataset(await response.json());
}

/** Plain CSV datasets (spreadsheet copy/paste) — no insights, no typed metrics. */
export async function fetchCsvTable(path, { formatError } = {}) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) {
    const message = `Unable to load dataset: ${path} (${response.status})`;
    throw new Error(formatError ? formatError(path) : message);
  }
  return parseCsv(await response.text());
}
