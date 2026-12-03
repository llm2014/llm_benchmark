/* ---------------------------------------------------------------------------
 * 公众号封面导出 —— 纯 Canvas 手绘，零第三方依赖
 *
 * - 输出固定 1880 × 800 PNG，2x 超采样后降采样。
 * - 网站 A/B 档位配色（交换版）：浅绿斜切渐变分区 + 白色 logo 徽章 + 黄褐中位分大数字，
 *   右栏纸感底三线表（最多 6 行，模型 / 中位 / 成本），焦点行淡黄高亮。
 * - 所有视觉参数集中在 COVER_STYLE，换样式只改这里。
 * ------------------------------------------------------------------------- */

const COVER_IMAGE_WIDTH = 1880;
const COVER_IMAGE_HEIGHT = 800;

const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';
const MONO_STACK = '"SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';

const COVER_STYLE = {
  width: COVER_IMAGE_WIDTH,
  height: COVER_IMAGE_HEIGHT,
  superSample: 2,
  background: "#f7f6f2",
  panelGradient: ["#dbebe2", "#b1d4b9"],
  accent: "#96740b",
  accentMid: "#d9a913",
  accentSoft: "rgba(240, 200, 0, 0.27)",
  text: "#212428",
  muted: "#6f6c65",
  border: "rgba(240, 200, 0, 0.45)",
  texture: "rgba(240, 200, 0, 0.06)",
  logoPlate: "#ffffff",
  logoPlateBorder: "rgba(240, 200, 0, 0.35)",
  panelTopEdge: 940,
  panelBottomEdge: 880,
  bandHeight: 8,
  left: {
    x: 60,
    width: 820,
    logoPlateSize: 240,
    logoPlateY: 54,
    logoPlateRadius: 28,
    logoPadding: 14,
    nameY: 348,
    nameSize: 68,
    nameMinSize: 44,
    mainY: 502,
    mainSize: 150,
    mainLabelY: 598,
    labelSize: 24,
    dividerY: 626,
    costLabelY: 660,
    costValueY: 712,
    costValueSize: 54,
  },
  right: {
    x: 980,
    width: 800,
    topLineY: 48,
    headerY: 100,
    headerRuleY: 132,
    tableTop: 150,
    tableBottom: 730,
    headerSize: 26,
    rowNameSize: 30,
    rowNameMinSize: 24,
    rowValueSize: 34,
    smallLogoSize: 42,
    smallLogoRadius: 10,
    smallLogoPadding: 6,
    ruleWidth: 3,
    headerRuleWidth: 1,
    focusMarkWidth: 7,
  },
  columns: [
    { x: 980, width: 460 },
    { x: 1440, width: 170 },
    { x: 1610, width: 170 },
  ],
};

function font(size, weight = 400, family = FONT_STACK) {
  return `${weight} ${Number(size.toFixed(2))}px ${family}`;
}

function fitText(ctx, value, maxWidth) {
  const text = String(value ?? "");
  if (!text || maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return low > 0 ? `${text.slice(0, low)}…` : "";
}

function fitFontSize(ctx, value, maxWidth, target, min, weight = 500, family = FONT_STACK) {
  const text = String(value ?? "");
  let size = target;
  while (size > min) {
    ctx.font = font(size, weight, family);
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return min;
}

function drawText(ctx, value, x, y, maxWidth, options = {}) {
  const {
    size,
    weight = 400,
    color = COVER_STYLE.text,
    align = "left",
    family = FONT_STACK,
    letterSpacing = 0,
  } = options;
  ctx.font = font(size, weight, family);
  const previousSpacing = ctx.letterSpacing;
  if (letterSpacing && "letterSpacing" in ctx) ctx.letterSpacing = `${letterSpacing}px`;
  const fitted = fitText(ctx, value, maxWidth);
  if (fitted) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    const drawX = align === "center" ? x + maxWidth / 2 : align === "right" ? x + maxWidth : x;
    ctx.fillText(fitted, drawX, y);
  }
  if (letterSpacing && "letterSpacing" in ctx) ctx.letterSpacing = previousSpacing;
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawContainImage(ctx, image, x, y, box) {
  const naturalWidth = image.naturalWidth || image.width || box;
  const naturalHeight = image.naturalHeight || image.height || box;
  const scale = Math.min(box / naturalWidth, box / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  ctx.drawImage(image, x + (box - width) / 2, y + (box - height) / 2, width, height);
}

function drawLogoPlate(ctx, image, x, y, size, radius, padding) {
  if (!image || image.complete === false) return;
  roundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = COVER_STYLE.logoPlate;
  ctx.fill();
  ctx.strokeStyle = COVER_STYLE.logoPlateBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  try {
    drawContainImage(ctx, image, x + padding, y + padding, size - 2 * padding);
  } catch (error) {
    console.warn("Unable to draw model logo.", error);
  }
}

function drawRule(ctx, x1, y, x2, color, lineWidth) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
}

function drawBackdrop(ctx) {
  ctx.fillStyle = COVER_STYLE.background;
  ctx.fillRect(0, 0, COVER_STYLE.width, COVER_STYLE.height);

  ctx.fillStyle = COVER_STYLE.texture;
  ctx.beginPath();
  ctx.arc(COVER_STYLE.width, 30, 470, 0, Math.PI * 2);
  ctx.fill();

  const gradient = ctx.createLinearGradient(0, 0, COVER_STYLE.panelTopEdge, COVER_STYLE.height);
  gradient.addColorStop(0, COVER_STYLE.panelGradient[0]);
  gradient.addColorStop(1, COVER_STYLE.panelGradient[1]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(COVER_STYLE.panelTopEdge, 0);
  ctx.lineTo(COVER_STYLE.panelBottomEdge, COVER_STYLE.height);
  ctx.lineTo(0, COVER_STYLE.height);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.fillStyle = COVER_STYLE.accentMid;
  ctx.fillRect(0, 0, COVER_STYLE.panelTopEdge, COVER_STYLE.bandHeight);
}

function drawFocusPanel(ctx, options) {
  const s = COVER_STYLE.left;
  const cx = s.x + s.width / 2;
  const focus = options.focus;

  drawLogoPlate(
    ctx,
    focus.logo,
    cx - s.logoPlateSize / 2,
    s.logoPlateY,
    s.logoPlateSize,
    s.logoPlateRadius,
    s.logoPadding
  );

  const nameWidth = s.width - 80;
  const nameSize = fitFontSize(ctx, focus.name, nameWidth, s.nameSize, s.nameMinSize, 600);
  drawText(ctx, focus.name, s.x + 40, s.nameY, nameWidth, {
    size: nameSize,
    weight: 600,
    align: "center",
    color: COVER_STYLE.text,
  });
  drawText(ctx, focus.values.median, s.x + 40, s.mainY, nameWidth, {
    size: s.mainSize,
    weight: 600,
    align: "center",
    color: COVER_STYLE.accent,
    family: MONO_STACK,
  });
  drawText(ctx, options.labels.mainLabel, s.x + 40, s.mainLabelY, nameWidth, {
    size: s.labelSize,
    color: COVER_STYLE.muted,
    align: "center",
    letterSpacing: 3,
  });

  drawRule(ctx, s.x + 40, s.dividerY, s.x + s.width - 40, COVER_STYLE.border, 1);

  drawText(ctx, options.labels.cost, s.x + 40, s.costLabelY, nameWidth, {
    size: s.labelSize,
    color: COVER_STYLE.muted,
    align: "center",
    letterSpacing: 3,
  });
  drawText(ctx, focus.values.cost, s.x + 40, s.costValueY, nameWidth, {
    size: s.costValueSize,
    weight: 500,
    align: "center",
    color: COVER_STYLE.text,
    family: MONO_STACK,
  });
}

function drawComparisonTable(ctx, options) {
  const s = COVER_STYLE.right;
  const columns = COVER_STYLE.columns;
  const rows = options.rows;
  const rightEdge = s.x + s.width;

  drawRule(ctx, s.x, s.topLineY, rightEdge, COVER_STYLE.accent, s.ruleWidth);

  options.labels.columns.forEach((label, index) => {
    const column = columns[index];
    drawText(ctx, label, column.x + 10, s.headerY, column.width - 20, {
      size: s.headerSize,
      color: COVER_STYLE.muted,
      align: index === 0 ? "left" : "center",
      letterSpacing: 1,
    });
  });
  drawRule(ctx, s.x, s.headerRuleY, rightEdge, COVER_STYLE.border, s.headerRuleWidth);

  const rowHeight = (s.tableBottom - s.tableTop) / Math.max(rows.length, 1);
  rows.forEach((row, rowIndex) => {
    const rowTop = s.tableTop + rowIndex * rowHeight;
    const centerY = rowTop + rowHeight / 2;
    const weight = row.isFocus ? 700 : 400;
    const color = row.isFocus ? COVER_STYLE.accent : COVER_STYLE.text;

    if (row.isFocus) {
      ctx.fillStyle = COVER_STYLE.accentSoft;
      ctx.fillRect(s.x, rowTop + 3, s.width, rowHeight - 6);
      ctx.fillStyle = COVER_STYLE.accent;
      ctx.fillRect(s.x, rowTop + 3, s.focusMarkWidth, rowHeight - 6);
    }

    let nameX = columns[0].x + 18;
    drawLogoPlate(
      ctx,
      row.logo,
      nameX,
      centerY - s.smallLogoSize / 2,
      s.smallLogoSize,
      s.smallLogoRadius,
      s.smallLogoPadding
    );
    nameX += s.smallLogoSize + 14;
    const nameWidth = columns[0].x + columns[0].width - nameX - 16;
    const nameSize = fitFontSize(ctx, row.name, nameWidth, s.rowNameSize, s.rowNameMinSize, weight);
    drawText(ctx, row.name, nameX, centerY, nameWidth, {
      size: nameSize,
      weight,
      color,
    });

    const values = [row.values.median, row.values.cost];
    values.forEach((value, index) => {
      const column = columns[index + 1];
      drawText(ctx, value, column.x + 6, centerY, column.width - 12, {
        size: s.rowValueSize,
        weight,
        color,
        align: "center",
        family: MONO_STACK,
      });
    });
  });

  drawRule(ctx, s.x, s.tableBottom, rightEdge, COVER_STYLE.accent, s.ruleWidth);
}

function paint(ctx, options) {
  drawBackdrop(ctx);
  drawFocusPanel(ctx, options);
  drawComparisonTable(ctx, options);
}

async function renderCoverImage(options) {
  if (!options?.focus || !Array.isArray(options?.rows) || !options.rows.length) {
    throw new Error("No cover data to export.");
  }
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const scale = COVER_STYLE.superSample;
  const work = document.createElement("canvas");
  work.width = COVER_STYLE.width * scale;
  work.height = COVER_STYLE.height * scale;
  const workContext = work.getContext("2d");
  workContext.scale(scale, scale);
  paint(workContext, options);

  const canvas = document.createElement("canvas");
  canvas.width = COVER_STYLE.width;
  canvas.height = COVER_STYLE.height;
  const context = canvas.getContext("2d");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(work, 0, 0, canvas.width, canvas.height);
  return { canvas, width: canvas.width, height: canvas.height };
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== "function") {
      reject(new Error("canvas.toBlob is not supported."));
      return;
    }
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed."))),
      "image/png"
    );
  });
}

async function downloadCoverImage(canvas, filename) {
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "cover.png";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportCoverImage(options) {
  const { canvas, width, height } = await renderCoverImage(options);
  await downloadCoverImage(canvas, options.filename);
  return { width, height };
}
