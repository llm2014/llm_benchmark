/* ---------------------------------------------------------------------------
 * 榜单分享卡 —— 纯 Canvas 手绘，零第三方依赖
 *
 * - 把当前榜单（已筛选、已排序）的前 10 名渲染成 1200 × 675 PNG，2× 超采样导出。
 * - 版式：纸感底 + booktabs 三线表；名次 / 模型 / 得分 / 成本 / token 五列，
 *   模型名后有与得分成正比的高亮条，列内最优值加粗。
 * - 数据来自 state.headers / state.filteredRows，不做任何网络请求；
 *   需要「模型列 + 数值得分列」才可用（例如 code_v3 的等级制表格不提供该按钮）。
 * ------------------------------------------------------------------------- */

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 675;
const EXPORT_SCALE = 2;
const PADDING = 64;
const RIGHT = CARD_WIDTH - PADDING;
const ROW_LIMIT = 10;

const SANS =
  '"PingFang SC","Hiragino Sans GB","Source Han Sans SC","Microsoft YaHei","Helvetica Neue",Arial,sans-serif';
const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC",STSong,SimSun,Georgia,serif';

const COLORS = {
  paper: "#f7f6f2",
  panel: "#ffffff",
  border: "#e3e1d9",
  rule: "#2a2d33",
  text: "#212428",
  muted: "#6f6c65",
  accent: "#1f4e79",
};

const MODEL_HEADERS = ["模型", "Model", "方案", "最佳方案"];
const SCORE_HEADERS = ["中位分数", "极限分数", "积分", "总积分", "最终积分"];
// 成本列名跨类别不统一：测试成本(元) / 成本
const COST_HEADER_PATTERN = /成本/;
const TOKEN_HEADER_PATTERN = /token/i;
const MISSING_PATTERN = /^(?:[-—–]+.*|未测试|测试中|无|N\/A|n\/a|\?)$/;

export function createShareBoardCard(ctx) {
  const {
    t,
    state,
    getHeaderLabel,
    formatCellForDisplay,
    getModelLogoImage,
    translateDatasetTitle,
  } = ctx;

  let wired = false;
  let lastCanvas = null;

  // ---------------- 基础绘制 ----------------

  function setFont(context, size, { serif = false, weight = 400 } = {}) {
    context.font = `${weight} ${size}px ${serif ? SERIF : SANS}`;
  }

  function fitText(context, value, maxWidth) {
    const text = String(value ?? "");
    if (!maxWidth || context.measureText(text).width <= maxWidth) return text;
    let trimmed = text;
    while (trimmed.length > 1 && context.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed}…`;
  }

  function drawText(context, value, x, y, options = {}) {
    const {
      size = 16,
      weight = 400,
      color = COLORS.text,
      align = "left",
      serif = false,
      maxWidth = 0,
    } = options;
    setFont(context, size, { serif, weight });
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = "alphabetic";
    context.fillText(maxWidth ? fitText(context, value, maxWidth) : String(value ?? ""), x, y);
  }

  function roundRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function drawLogo(context, image, centerX, centerY, radius, name) {
    context.save();
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fillStyle = "#ffffff";
    context.fill();

    if (image && image.naturalWidth) {
      context.save();
      context.beginPath();
      context.arc(centerX, centerY, radius - 2, 0, Math.PI * 2);
      context.clip();
      const maxSize = (radius - 2) * 2;
      const scale = Math.min(maxSize / image.naturalWidth, maxSize / image.naturalHeight);
      context.drawImage(
        image,
        centerX - (image.naturalWidth * scale) / 2,
        centerY - (image.naturalHeight * scale) / 2,
        image.naturalWidth * scale,
        image.naturalHeight * scale
      );
      context.restore();
    } else {
      const initial = String(name || "?").trim().charAt(0).toUpperCase() || "?";
      setFont(context, Math.round(radius * 0.9), { serif: true, weight: 600 });
      context.fillStyle = COLORS.muted;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(initial, centerX, centerY + 1);
    }

    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.strokeStyle = "rgba(111, 108, 101, 0.35)";
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
  }

  function drawFrame(context, subtitle) {
    context.fillStyle = COLORS.paper;
    context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    roundRect(context, 24, 24, CARD_WIDTH - 48, CARD_HEIGHT - 48, 10);
    context.fillStyle = COLORS.panel;
    context.fill();
    context.strokeStyle = COLORS.border;
    context.lineWidth = 1.5;
    context.stroke();

    drawText(context, t("share.card.brand"), PADDING, 86, { size: 34, serif: true, weight: 600 });
    drawText(context, subtitle, RIGHT, 84, { size: 18, align: "right", color: COLORS.muted });

    context.fillStyle = COLORS.rule;
    context.fillRect(PADDING, 104, CARD_WIDTH - PADDING * 2, 2);
  }

  function drawRule(context, y, { color = COLORS.border, height = 1 } = {}) {
    context.fillStyle = color;
    context.fillRect(PADDING, y, CARD_WIDTH - PADDING * 2, height);
  }

  function drawFooter(context) {
    drawRule(context, CARD_HEIGHT - 78);
    drawText(
      context,
      t("share.card.footer", { brand: t("share.card.brand") }),
      PADDING,
      CARD_HEIGHT - 46,
      { size: 16, color: COLORS.muted }
    );
    drawText(
      context,
      t("share.card.generated", { date: new Date().toISOString().slice(0, 10) }),
      RIGHT,
      CARD_HEIGHT - 46,
      { size: 16, align: "right", color: COLORS.muted }
    );
  }

  // ---------------- 数据 ----------------

  function isMissing(value) {
    if (value === undefined || value === null) return true;
    const trimmed = String(value).trim();
    return !trimmed || MISSING_PATTERN.test(trimmed);
  }

  function currentDataset() {
    // buildDatasetKey 由 app.js 注入，避免本模块依赖 benchmark-domain.js
    if (typeof ctx.buildDatasetKey !== "function") {
      return state.manifest.find((entry) => entry.datasetKey === state.currentDatasetKey) || null;
    }
    return (
      state.manifest.find((entry) => ctx.buildDatasetKey(entry) === state.currentDatasetKey) || null
    );
  }

  function collectColumns() {
    if (!state.headers.length) return null;
    const modelIndex = state.headers.findIndex((header) => MODEL_HEADERS.includes(header));
    if (modelIndex < 0) return null;
    // 优先「中位分数」，其次「极限分数」（按候选顺序取第一个存在的列）
    const scoreIndex = SCORE_HEADERS.reduce(
      (found, name) => (found >= 0 ? found : state.headers.indexOf(name)),
      -1
    );
    if (scoreIndex < 0) return null;

    const costIndex = state.headers.findIndex((header) => COST_HEADER_PATTERN.test(header));
    const tokenIndex = state.headers.findIndex((header) => TOKEN_HEADER_PATTERN.test(header));

    const columns = [
      { index: scoreIndex, label: getHeaderLabel(state.headers[scoreIndex]), markBest: true },
    ];
    if (costIndex >= 0) {
      columns.push({
        index: costIndex,
        label: getHeaderLabel(state.headers[costIndex]),
        markBest: false,
      });
    }
    if (tokenIndex >= 0) {
      columns.push({
        index: tokenIndex,
        label: getHeaderLabel(state.headers[tokenIndex]),
        markBest: false,
      });
    }
    return { modelIndex, columns };
  }

  // 当前榜单能否出卡：需要模型列 + 数值得分列（等级制表格如 code_v3 不提供）
  function canShare() {
    if (!currentDataset() || !state.filteredRows.length) return false;
    return Boolean(collectColumns());
  }

  function collectRows() {
    const layout = collectColumns();
    if (!layout) return null;
    const { modelIndex, columns } = layout;

    const rows = state.filteredRows.slice(0, ROW_LIMIT).map((row) => {
      const cells = Array.isArray(row.cells) ? row.cells : [];
      const model = String(cells[modelIndex] ?? "").trim();
      return {
        model,
        values: columns.map((column) => {
          const raw = String(cells[column.index] ?? "").trim();
          const numeric = parseFloat(raw);
          return {
            text: isMissing(raw) ? "—" : formatCellForDisplay(state.headers[column.index], raw),
            numeric: Number.isFinite(numeric) ? numeric : null,
            ratio: null,
          };
        }),
      };
    });

    const visible = rows.filter((row) => row.model);

    // 没有满分口径，用列内最高分归一，保证高亮条仍可比
    const scores = visible
      .map((row) => row.values[0]?.numeric)
      .filter((value) => Number.isFinite(value));
    const max = scores.length ? Math.max(...scores) : 0;
    if (max > 0) {
      visible.forEach((row) => {
        const value = row.values[0]?.numeric;
        if (Number.isFinite(value)) row.values[0].ratio = value / max;
      });
    }

    return { rows: visible, columns };
  }

  // ---------------- 卡片 ----------------

  function render() {
    const dataset = currentDataset();
    const collected = collectRows();
    if (!dataset || !collected || !collected.rows.length) return null;
    const { rows, columns } = collected;

    const canvas = document.createElement("canvas");
    canvas.width = CARD_WIDTH * EXPORT_SCALE;
    canvas.height = CARD_HEIGHT * EXPORT_SCALE;
    const context = canvas.getContext("2d");
    context.scale(EXPORT_SCALE, EXPORT_SCALE);

    const datasetTitle = dataset.title
      ? translateDatasetTitle(dataset.title)
      : t("share.card.defaultTitle");
    const subtitle = [dataset.reportDate, datasetTitle].filter(Boolean).join(" · ");
    drawFrame(context, subtitle);

    drawText(context, datasetTitle, PADDING, 152, {
      size: 30,
      serif: true,
      weight: 600,
      maxWidth: 720,
    });

    const metaParts = [];
    const categoryLabel = dataset.category ? t(`category.${dataset.category}`, undefined, "") : "";
    if (categoryLabel) metaParts.push(categoryLabel);
    if (dataset.reportDate) metaParts.push(dataset.reportDate);
    metaParts.push(t("share.card.total", { count: state.filteredRows.length }));
    metaParts.push(t("share.card.ranked", { count: rows.length }));
    drawText(context, metaParts.join(" · "), PADDING, 178, { size: 13.5, color: COLORS.muted });

    drawRule(context, 196);

    const metricCount = columns.length;
    const metricWidth = Math.max(
      128,
      Math.min(206, (RIGHT - PADDING - 430) / Math.max(metricCount, 1))
    );
    const metricLeft = RIGHT - metricWidth * metricCount;
    const modelRight = metricLeft - 26;

    drawText(context, t("share.card.rank"), PADDING + 34, 216, {
      size: 12,
      weight: 600,
      align: "right",
      color: COLORS.muted,
    });
    drawText(context, t("share.card.model"), PADDING + 78, 216, {
      size: 12,
      weight: 600,
      color: COLORS.muted,
    });
    columns.forEach((column, index) => {
      drawText(context, column.label, RIGHT - metricWidth * (metricCount - 1 - index), 216, {
        size: 12,
        weight: 600,
        align: "right",
        color: COLORS.muted,
        maxWidth: metricWidth - 6,
      });
    });
    drawRule(context, 226);

    const areaTop = 238;
    const areaBottom = CARD_HEIGHT - 78 - 14;
    const rowHeight = Math.min(
      58,
      Math.max(24, Math.floor((areaBottom - areaTop) / Math.max(rows.length, 1)))
    );

    const bestByColumn = columns.map((column, index) => {
      if (!column.markBest) return null;
      const values = rows.map((row) => row.values[index]?.numeric).filter(Number.isFinite);
      return values.length ? Math.max(...values) : null;
    });

    rows.forEach((row, rowIndex) => {
      const y = areaTop + rowIndex * rowHeight;
      const centerY = y + rowHeight / 2;
      const baseline = centerY + 6;
      const isTop = rowIndex < 3;

      drawText(context, String(rowIndex + 1), PADDING + 40, baseline, {
        size: isTop ? 19 : 17,
        serif: true,
        weight: isTop ? 700 : 500,
        align: "right",
        color: isTop ? COLORS.accent : COLORS.muted,
      });

      const score = row.values[0]?.ratio;
      if (Number.isFinite(score) && score > 0) {
        roundRect(
          context,
          PADDING + 56,
          centerY - 11,
          (modelRight - PADDING - 56) * Math.min(1, score),
          22,
          3
        );
        context.fillStyle = isTop ? "rgba(31, 78, 121, 0.10)" : "rgba(31, 78, 121, 0.05)";
        context.fill();
      }

      drawLogo(context, getModelLogoImage(row.model), PADDING + 68, centerY, 13, row.model);
      drawText(context, row.model, PADDING + 90, baseline, {
        size: 16.5,
        weight: isTop ? 600 : 500,
        maxWidth: modelRight - PADDING - 96,
      });

      columns.forEach((column, index) => {
        const value = row.values[index];
        const isBest =
          column.markBest &&
          Number.isFinite(bestByColumn[index]) &&
          value?.numeric === bestByColumn[index];
        drawText(
          context,
          value?.text ?? "—",
          RIGHT - metricWidth * (metricCount - 1 - index),
          baseline,
          {
            size: 16,
            weight: isBest ? 700 : 500,
            align: "right",
            color: isBest ? COLORS.text : COLORS.muted,
            maxWidth: metricWidth - 6,
          }
        );
      });

      if (rowIndex < rows.length - 1) {
        context.fillStyle = "rgba(227, 225, 217, 0.75)";
        context.fillRect(
          PADDING + 56,
          y + rowHeight - 0.5,
          CARD_WIDTH - PADDING * 2 - 56,
          1
        );
      }
    });

    drawFooter(context);
    return canvas;
  }

  // ---------------- 预览对话框 ----------------

  function getElements() {
    return {
      dialog: document.getElementById("shareCardDialog"),
      title: document.getElementById("shareCardDialogTitle"),
      hint: document.getElementById("shareCardDialogHint"),
      preview: document.getElementById("shareCardPreview"),
      download: document.getElementById("shareCardDownload"),
      copyImage: document.getElementById("shareCardCopyImage"),
      copyLink: document.getElementById("shareCardCopyLink"),
      close: document.getElementById("shareCardClose"),
      button: document.getElementById("exportShareCardButton"),
      buttonLabel: document.getElementById("exportShareCardLabel"),
    };
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  async function copyImage(canvas) {
    if (!navigator.clipboard || typeof window.ClipboardItem === "undefined") return false;
    const blob = await canvasToBlob(canvas);
    if (!blob) return false;
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
      return true;
    } catch (error) {
      console.warn("Unable to copy image:", error);
      return false;
    }
  }

  async function copyText(text) {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") return false;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.warn("Unable to copy text:", error);
      return false;
    }
  }

  function flashHint(message) {
    const hint = getElements().hint;
    if (!hint) return;
    const original = t("table.share.hint");
    hint.textContent = message;
    window.setTimeout(() => {
      if (hint.isConnected) hint.textContent = original;
    }, 1800);
  }

  function wire() {
    if (wired) return;
    const nodes = getElements();
    if (!nodes.dialog) return;

    nodes.download?.addEventListener("click", async () => {
      if (!lastCanvas) return;
      const blob = await canvasToBlob(lastCanvas);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const dataset = currentDataset();
      // 文件名只用 ASCII（类别 + 月份），避免中文标题在不同系统上乱码
      const name = [dataset?.category, dataset?.reportDate].filter(Boolean).join("-");
      link.href = url;
      link.download = `zhizhi-ranking-${(name || "board").replace(/[^\w.-]+/g, "-")}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    nodes.copyImage?.addEventListener("click", async () => {
      if (!lastCanvas) return;
      const ok = await copyImage(lastCanvas);
      flashHint(ok ? t("table.share.copiedImage") : t("table.share.copyUnsupported"));
    });

    nodes.copyLink?.addEventListener("click", async () => {
      const ok = await copyText(window.location.href);
      flashHint(ok ? t("table.share.copiedLink") : t("table.share.linkUnsupported"));
    });

    nodes.close?.addEventListener("click", close);
    nodes.dialog.addEventListener("click", (event) => {
      if (event.target.hasAttribute("data-share-card-dismiss")) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !nodes.dialog.hidden) close();
    });

    wired = true;
  }

  function close() {
    const dialog = getElements().dialog;
    if (dialog) dialog.hidden = true;
    const button = getElements().button;
    if (button) button.focus();
  }

  function open() {
    const canvas = render();
    if (!canvas) {
      const label = getElements().buttonLabel;
      if (label) {
        label.textContent = t("table.share.empty");
        window.setTimeout(() => {
          label.textContent = t("table.share.button");
        }, 1800);
      }
      return;
    }
    wire();
    const nodes = getElements();
    lastCanvas = canvas;

    nodes.title.textContent = t("table.share.title");
    nodes.hint.textContent = t("table.share.hint");
    nodes.download.textContent = t("table.share.download");
    nodes.copyImage.textContent = t("table.share.copyImage");
    nodes.copyLink.textContent = t("table.share.copyLink");
    nodes.close.textContent = t("table.share.close");
    nodes.preview.src = canvas.toDataURL("image/png");
    nodes.preview.alt = t("table.share.title");
    nodes.dialog.hidden = false;
    nodes.download.focus();
  }

  return { canShare, open, close };
}