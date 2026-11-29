/* ---------------------------------------------------------------------------
 * 主表格导出图片 —— 纯 Canvas 手绘，零第三方依赖
 *
 * 约定：
 * - 输出 PNG 固定 1200px 宽，高度随行数变化（列宽按内容自适应后铺满 1200）。
 * - 绘制先在 2x 超采样画布上完成，再降采样到 1200px，文字边缘更平滑。
 * - 所有视觉参数集中在 EXPORT_STYLE，换配色 / 字号 / 行高只改这里。
 * - 本模块不认识业务：列标签、单元格文本与语义色调由 app.js 组装后传入。
 *
 * 单元格描述：{ text, sub?, tone?, bold?, align?, logo?, badge? }
 *   text  主文本
 *   sub   第二行小字（Agentic 的价格），有它时主文本上移
 *   tone  语义色调键，对应 EXPORT_STYLE.tones（档位色块 / 状态色）
 *   logo  已加载的 HTMLImageElement（模型 logo），只应出现在模型列
 *   badge 模型名后的小标签文本（推理）
 * 列描述：{ label, align, role }，role 为 "model" 时列宽上下限单独控制。
 * ------------------------------------------------------------------------- */

export const EXPORT_IMAGE_WIDTH = 1200;

const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif';
const SERIF_STACK = '"Noto Serif SC", "Songti SC", STSong, Georgia, serif';
const MONO_STACK = '"SF Mono", Menlo, Consolas, monospace';

const EXPORT_STYLE = {
  width: EXPORT_IMAGE_WIDTH,
  superSample: 2,
  // 内容超宽时字号的缩小下限：调高可让文字保持更大，改由列宽吸收溢出。
  minFontScale: 0.85,
  // 图片四周不留白：卡片直接铺满 1200px，无圆角、无外框。
  background: "#ffffff",
  pagePaddingX: 0,
  pagePaddingY: 0,
  card: {
    background: "#ffffff",
    border: "#e3e1d9",
    lineWidth: 0,
    radius: 0,
  },
  header: {
    height: 112,
    paddingX: 28,
    accent: "#1f4e79",
    accentBarWidth: 4,
    accentBarHeight: 32,
    titleSize: 27,
    titleWeight: 600,
    titleColor: "#212428",
    subtitleSize: 13,
    subtitleColor: "#6f6c65",
    metaSize: 13,
    metaColor: "#6f6c65",
  },
  table: {
    headHeight: 50,
    rowHeight: 48,
    headSize: 18,
    bodySize: 21,
    // 模型名单列字号：两个榜单共用，且不随整体 fontScale 缩小，保证两张图一致。
    modelSize: 24,
    subSize: 12.5,
    badgeSize: 13,
    headWeight: 600,
    // 表头与内容共用同一套对齐规则：数值列居中，模型列左对齐。
    valueAlign: "center",
    modelAlign: "left",
    paddingX: 14,
    minColumnWidth: 88,
    minModelWidth: 260,
    maxModelWidth: 490,
    // 是否让所有数值/成绩列等宽（Agentic 覆盖为 true）。
    equalValueColumnWidth: false,
    logoSize: 20,
    logoGap: 8,
    badgePaddingX: 7,
    badgeRadius: 9,
    headBackground: "#ffffff",
    headText: "#212428",
    headRule: "#2a2d33",
    headRuleWidth: 1.5,
    evenRowBackground: "#faf9f6",
    rowBorder: "#eceae3",
    text: "#212428",
    muted: "#6f6c65",
    accent: "#1f4e79",
    cellInset: 4,
    cellRadius: 4,
  },
  // Agentic 榜列数多，1200px 内用更紧凑的字号与内边距。
  // 模型列相关的 modelSize / logoSize / badgeSize / min-maxModelWidth 一律沿用 table，
  // 这样两张图的模型名完全一致，不会被列数挤小。
  codeV3: {
    headHeight: 50,
    rowHeight: 54,
    headSize: 13.5,
    bodySize: 17.5,
    subSize: 11.5,
    paddingX: 8,
    minColumnWidth: 76,
    equalValueColumnWidth: true,
  },
  tones: {
    "grade-a": { text: "#0d2819", background: "rgba(12, 122, 64, 0.14)" },
    "grade-b": { text: "#96740b", background: "rgba(240, 200, 0, 0.17)" },
    "grade-c": { text: "#c25a1d", background: "rgba(235, 130, 30, 0.15)" },
    "grade-d": { text: "#b83a24", background: "rgba(200, 48, 42, 0.13)" },
    // 与页面 --color-grade-bg-perfect 一致的 110deg 六色渐变，而不是纯粉底色块。
    "grade-perfect": {
      text: "#212428",
      gradient: [
        "rgba(243, 91, 112, 0.4)",
        "rgba(250, 164, 72, 0.4)",
        "rgba(246, 217, 77, 0.4)",
        "rgba(74, 190, 144, 0.4)",
        "rgba(83, 159, 224, 0.4)",
        "rgba(173, 116, 217, 0.4)",
      ],
    },
    pass: { text: "#1b8e4c", background: "rgba(27, 142, 76, 0.15)" },
    failed: { text: "#c62828", background: "rgba(230, 105, 95, 0.20)" },
    pending: { text: "#6f6c65", background: "rgba(111, 108, 101, 0.13)" },
    skip: { text: "#a09c90", background: null },
    muted: { text: "#6f6c65", background: null },
  },
  footer: {
    height: 46,
    paddingX: 28,
    size: 12,
    color: "#6f6c65",
    border: "#e3e1d9",
  },
};

function font(size, weight = 400, family = FONT_STACK) {
  return `${weight} ${Number(size.toFixed(2))}px ${family}`;
}

function textWidth(ctx, text, size, weight = 400, family = FONT_STACK) {
  ctx.font = font(size, weight, family);
  return ctx.measureText(String(text ?? "")).width;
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

function columnAlign(column, ts) {
  return column.align || (column.role === "model" ? ts.modelAlign : ts.valueAlign);
}

function drawText(ctx, value, x, y, maxWidth, { size, weight = 400, color, align = "left", family = FONT_STACK }) {
  ctx.font = font(size, weight, family);
  const fitted = fitText(ctx, value, maxWidth);
  if (!fitted) return;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  const drawX = align === "center" ? x + maxWidth / 2 : align === "right" ? x + maxWidth : x;
  ctx.fillText(fitted, drawX, y);
}

function drawContainImage(ctx, image, x, y, box) {
  const naturalWidth = image.naturalWidth || image.width || box;
  const naturalHeight = image.naturalHeight || image.height || box;
  const scale = Math.min(box / naturalWidth, box / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  ctx.drawImage(image, x + (box - width) / 2, y + (box - height) / 2, width, height);
}

function resolveTableStyle(options) {
  const base = { ...EXPORT_STYLE.table, ...(options.styleOverrides?.table || {}) };
  if (options.category === "code_v3") {
    return { ...base, ...EXPORT_STYLE.codeV3, ...(options.styleOverrides?.codeV3 || {}) };
  }
  return base;
}

function measureColumnWidths(measure, columns, rows, sort, ts, fontScale) {
  const fs = fontScale;
  return columns.map((column, columnIndex) => {
    const arrowWidth = sort?.columnIndex === columnIndex ? ts.headSize * fs * 0.85 : 0;
    let width =
      textWidth(measure, column.label, ts.headSize * fs, ts.headWeight) +
      arrowWidth +
      ts.paddingX * 2;

    const isModel = column.role === "model";
    rows.forEach((row) => {
      const cell = row.cells?.[columnIndex] || {};
      const cellSize = isModel ? ts.modelSize : ts.bodySize * fs;
      const badgeSize = isModel ? ts.badgeSize : ts.badgeSize * fs;
      let contentWidth = textWidth(measure, cell.text, cellSize, cell.bold ? 700 : 400);
      if (cell.sub) {
        contentWidth = Math.max(contentWidth, textWidth(measure, cell.sub, ts.subSize * fs));
      }
      if (cell.logo) contentWidth += ts.logoSize + ts.logoGap;
      if (cell.badge) {
        contentWidth +=
          textWidth(measure, cell.badge, badgeSize) + ts.badgePaddingX * 2 + ts.logoGap;
      }
      width = Math.max(width, contentWidth + ts.paddingX * 2);
    });

    const minWidth = column.role === "model" ? ts.minModelWidth : ts.minColumnWidth;
    const maxWidth = column.role === "model" ? ts.maxModelWidth : Infinity;
    return Math.min(maxWidth, Math.max(minWidth, width));
  });
}

function computeLayout(options, ts, measure) {
  const { columns, rows, sort } = options;
  const available = EXPORT_STYLE.width - 2 * EXPORT_STYLE.pagePaddingX - 2 * EXPORT_STYLE.card.lineWidth;
  let fontScale = 1;
  let natural = measureColumnWidths(measure, columns, rows, sort, ts, fontScale);
  let total = natural.reduce((sum, width) => sum + width, 0);

  // 内容比 1200px 宽：字号最多缩到 minFontScale，其余靠列宽吸收，避免文字被压得太小。
  if (total > available) {
    fontScale = Math.max(EXPORT_STYLE.minFontScale, fontScale * (available / total));
    natural = measureColumnWidths(measure, columns, rows, sort, ts, fontScale);
    total = natural.reduce((sum, width) => sum + width, 0);
  }

  const modelIndex = columns.findIndex((column) => column.role === "model");
  const widths = natural.slice();
  if (total < available) {
    let extra = available - total;
    if (modelIndex >= 0) {
      const give = Math.min(extra, Math.max(0, ts.maxModelWidth - widths[modelIndex]));
      widths[modelIndex] += give;
      extra -= give;
    }
    if (extra > 0) {
      const currentTotal = widths.reduce((sum, width) => sum + width, 0);
      widths.forEach((width, index) => {
        widths[index] = width + (extra * width) / currentTotal;
      });
    }
  } else if (total > available) {
    // 模型列用固定字号，压缩它会把名字截断；先保住它的自然宽度，
    // 剩余空间由其它列按比例吸收。
    const modelWidth =
      modelIndex >= 0 ? Math.min(natural[modelIndex], ts.maxModelWidth) : 0;
    const restAvailable = available - modelWidth;
    const restTotal = total - modelWidth;
    widths.forEach((width, index) => {
      widths[index] =
        index === modelIndex ? modelWidth : (width * restAvailable) / restTotal;
    });
  }

  // 成绩列等宽：模型列保持自己的宽度，其余列平分剩余空间。
  if (ts.equalValueColumnWidth) {
    const valueIndices = columns.reduce((indices, column, index) => {
      if (column.role !== "model") indices.push(index);
      return indices;
    }, []);
    if (valueIndices.length) {
      const modelWidth = modelIndex >= 0 ? widths[modelIndex] : 0;
      const equalWidth = (available - modelWidth) / valueIndices.length;
      valueIndices.forEach((index) => {
        widths[index] = equalWidth;
      });
    }
  }

  // 消除浮点误差：只微调最后一个非模型列，避免再缩放模型列。
  const finalTotal = widths.reduce((sum, width) => sum + width, 0);
  let adjustIndex = widths.length - 1;
  if (adjustIndex === modelIndex && adjustIndex > 0) adjustIndex -= 1;
  widths[adjustIndex] += available - finalTotal;
  const normalized = widths.slice();

  const headerHeight = EXPORT_STYLE.header.height;
  const footerHeight = EXPORT_STYLE.footer.height;
  const tableHeight = ts.headHeight + rows.length * ts.rowHeight;
  const cardHeight = headerHeight + tableHeight + footerHeight + 2 * EXPORT_STYLE.card.lineWidth;
  const height = Math.ceil(cardHeight + 2 * EXPORT_STYLE.pagePaddingY);

  return { widths: normalized, available, fontScale, height, headerHeight, footerHeight };
}

function drawHeader(ctx, options, card, ts, layout) {
  const header = EXPORT_STYLE.header;
  const innerX = card.x + EXPORT_STYLE.card.lineWidth;
  const innerWidth = card.w - 2 * EXPORT_STYLE.card.lineWidth;
  const top = card.y + EXPORT_STYLE.card.lineWidth;
  const left = innerX + header.paddingX;
  const right = innerX + innerWidth - header.paddingX;

  ctx.fillStyle = header.accent;
  ctx.fillRect(left, top + 26, header.accentBarWidth, header.accentBarHeight);

  const titleX = left + header.accentBarWidth + 14;
  const rightWidth = innerWidth / 2 - header.paddingX;
  drawText(ctx, options.header?.title || "", titleX, top + 38, rightWidth, {
    size: header.titleSize,
    weight: header.titleWeight,
    color: header.titleColor,
    family: SERIF_STACK,
  });
  drawText(ctx, options.header?.subtitle || "", titleX, top + 68, rightWidth, {
    size: header.subtitleSize,
    color: header.subtitleColor,
  });
  drawText(ctx, options.header?.metaLeft || "", titleX, top + 94, innerWidth - 2 * header.paddingX, {
    size: header.metaSize,
    color: header.metaColor,
  });
  drawText(ctx, options.header?.date || "", right - rightWidth, top + 38, rightWidth, {
    size: header.metaSize,
    color: header.metaColor,
    align: "right",
    family: MONO_STACK,
  });
  drawText(ctx, options.header?.metaRight || "", right - rightWidth, top + 68, rightWidth, {
    size: header.metaSize,
    color: header.metaColor,
    align: "right",
  });

  ctx.strokeStyle = EXPORT_STYLE.footer.border;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(innerX, top + header.height - 0.5);
  ctx.lineTo(innerX + innerWidth, top + header.height - 0.5);
  ctx.stroke();
  void ts;
}

// 列变窄时的表头处理：英文表头按空格 / 任务编号括号拆两行，
// 中文等无断点的表头则缩小字号保持单行，避免硬拆字或省略号。
function splitHeaderLabel(ctx, label, size, weight, maxWidth) {
  const text = String(label ?? "");
  const measure = (value, fontSize) => {
    ctx.font = font(fontSize, weight);
    return ctx.measureText(value).width;
  };
  if (!text || measure(text, size) <= maxWidth) return { lines: [text], size };

  const candidates = [];
  const words = text.trim().split(/\s+/);
  if (words.length > 1) {
    let splitAt = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i += 1) {
      const left = measure(words.slice(0, i).join(" "), size);
      const right = measure(words.slice(i).join(" "), size);
      if (Math.abs(left - right) < bestDiff) {
        bestDiff = Math.abs(left - right);
        splitAt = i;
      }
    }
    candidates.push([words.slice(0, splitAt).join(" "), words.slice(splitAt).join(" ")]);
  } else {
    const paren = text.indexOf("(");
    if (paren > 0) {
      candidates.push([text.slice(0, paren).trim(), text.slice(paren).trim()]);
    }
  }
  const usable = candidates.find((lines) => lines.every((line) => measure(line, size) <= maxWidth));
  if (usable) return { lines: usable, size };

  let fittedSize = size;
  const minSize = size * 0.72;
  while (fittedSize > minSize && measure(text, fittedSize) > maxWidth) fittedSize -= 0.25;
  if (measure(text, fittedSize) <= maxWidth) return { lines: [text], size: fittedSize };
  return { lines: [fitText(ctx, text, maxWidth)], size: fittedSize };
}

function drawTableHead(ctx, options, ts, layout, innerX, top) {
  const { widths, fontScale: fs, available } = layout;
  const sort = options.sort;
  ctx.fillStyle = ts.headBackground;
  ctx.fillRect(innerX, top, available, ts.headHeight);

  let x = innerX;
  options.columns.forEach((column, index) => {
    const width = widths[index];
    const baseSize = ts.headSize * fs;
    const arrow = sort?.columnIndex === index ? (sort.direction === "asc" ? "↑" : "↓") : "";
    const arrowWidth = arrow ? textWidth(ctx, arrow, baseSize, 400) + 4 : 0;
    const align = columnAlign(column, ts);
    const maxLabelWidth = Math.max(12, width - 2 * ts.paddingX - arrowWidth);
    const { lines, size: labelSize } = splitHeaderLabel(
      ctx,
      column.label,
      baseSize,
      ts.headWeight,
      maxLabelWidth
    );
    const centerY = top + ts.headHeight / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, top, width, ts.headHeight);
    ctx.clip();
    if (lines.length === 1) {
      const labelWidth = textWidth(ctx, lines[0], labelSize, ts.headWeight);
      const groupWidth = labelWidth + arrowWidth;
      const startX =
        align === "center"
          ? x + (width - groupWidth) / 2
          : align === "right"
            ? x + width - ts.paddingX - groupWidth
            : x + ts.paddingX;
      drawText(ctx, lines[0], startX, centerY, labelWidth + 1, {
        size: labelSize,
        weight: ts.headWeight,
        color: ts.headText,
      });
      if (arrow) {
        drawText(ctx, arrow, startX + labelWidth + 4, centerY, arrowWidth, {
          size: labelSize,
          color: ts.accent,
        });
      }
    } else {
      const lineHeight = labelSize * 1.15;
      lines.forEach((line, lineIndex) => {
        const y = centerY - ((lines.length - 1) * lineHeight) / 2 + lineIndex * lineHeight;
        const text = lineIndex === lines.length - 1 && arrow ? `${line} ${arrow}` : line;
        drawText(ctx, text, x + ts.paddingX, y, Math.max(0, width - 2 * ts.paddingX), {
          size: labelSize,
          weight: ts.headWeight,
          color: ts.headText,
          align,
        });
      });
    }
    ctx.restore();
    x += width;
  });

  ctx.strokeStyle = ts.headRule;
  ctx.lineWidth = ts.headRuleWidth;
  ctx.beginPath();
  ctx.moveTo(innerX, top + ts.headHeight - ts.headRuleWidth / 2);
  ctx.lineTo(innerX + available, top + ts.headHeight - ts.headRuleWidth / 2);
  ctx.stroke();
}

function drawBadge(ctx, text, x, y, ts, size) {
  ctx.font = font(size, 400);
  const width = ctx.measureText(text).width + ts.badgePaddingX * 2;
  const height = size + 9;
  roundedRect(ctx, x, y - height / 2, width, height, ts.badgeRadius);
  ctx.strokeStyle = ts.accent;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  drawText(ctx, text, x + ts.badgePaddingX, y, width - ts.badgePaddingX * 2, {
    size,
    color: ts.accent,
    align: "center",
  });
  return width;
}

function drawDataCell(ctx, cell, x, width, top, rowHeight, ts, fs, tone, isModel = false) {
  const pad = ts.paddingX;
  const centerY = top + rowHeight / 2;
  // 模型名用独立字号，两个榜单一致且不随整体缩放变小。
  const bodySize = isModel ? ts.modelSize : ts.bodySize * fs;
  const badgeSize = isModel ? ts.badgeSize : ts.badgeSize * fs;
  const mainY = cell.sub ? centerY - bodySize * 0.42 : centerY;
  const align = cell.align || "left";
  const color = tone?.text || (cell.tone === "muted" ? ts.muted : ts.text);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, top, width, rowHeight);
  ctx.clip();

  if (cell.logo || cell.badge) {
    const logoWidth = cell.logo && cell.logo.complete !== false ? ts.logoSize + ts.logoGap : 0;
    const badgeWidth = cell.badge
      ? textWidth(ctx, cell.badge, badgeSize) + ts.badgePaddingX * 2
      : 0;
    const badgeGap = badgeWidth ? ts.logoGap : 0;
    ctx.font = font(bodySize, cell.bold ? 700 : 400);
    const fitted = fitText(
      ctx,
      cell.text,
      Math.max(0, width - 2 * pad - logoWidth - badgeGap - badgeWidth)
    );
    const textUsed = ctx.measureText(fitted).width;
    const groupWidth = logoWidth + textUsed + badgeGap + badgeWidth;
    let cursorX =
      align === "center"
        ? x + (width - groupWidth) / 2
        : align === "right"
          ? x + width - pad - groupWidth
          : x + pad;

    if (logoWidth) {
      try {
        drawContainImage(ctx, cell.logo, cursorX, centerY - ts.logoSize / 2, ts.logoSize);
      } catch (error) {
        console.warn("Unable to draw model logo in export image.", error);
      }
      cursorX += logoWidth;
    }
    drawText(
      ctx,
      fitted,
      cursorX,
      mainY,
      Math.max(0, x + width - pad - badgeGap - badgeWidth - cursorX),
      { size: bodySize, weight: cell.bold ? 700 : 400, color }
    );
    if (badgeWidth) {
      // 徽章紧跟模型名（与页面 simple 模式的行内排布一致），而不是贴在列右边缘。
      const badgeX = Math.min(cursorX + textUsed + badgeGap, x + width - pad - badgeWidth);
      drawBadge(ctx, cell.badge, badgeX, mainY, ts, badgeSize);
    }
  } else {
    drawText(ctx, cell.text, x + pad, mainY, Math.max(0, width - 2 * pad), {
      size: bodySize,
      weight: cell.bold ? 700 : 400,
      color,
      align,
    });
  }

  if (cell.sub) {
    drawText(ctx, cell.sub, x + pad, centerY + ts.bodySize * fs * 0.55, Math.max(0, width - 2 * pad), {
      size: ts.subSize * fs,
      color: ts.muted,
      align,
    });
  }
  ctx.restore();
}

function drawRows(ctx, options, ts, layout, innerX, top) {
  const { widths, fontScale: fs, available } = layout;
  const tones = EXPORT_STYLE.tones;
  options.rows.forEach((row, rowIndex) => {
    const rowTop = top + rowIndex * ts.rowHeight;
    if (rowIndex % 2 === 1) {
      ctx.fillStyle = ts.evenRowBackground;
      ctx.fillRect(innerX, rowTop, available, ts.rowHeight);
    }

    let x = innerX;
    options.columns.forEach((column, columnIndex) => {
      const width = widths[columnIndex];
      // 表头与内容共用列的对齐规则，避免两者错位。
      const cell = {
        ...(row.cells?.[columnIndex] || {}),
        align: columnAlign(column, ts),
      };
      const tone = cell.tone ? tones[cell.tone] : null;
      if (tone?.background || tone?.gradient) {
        const inset = ts.cellInset;
        const rectX = x + inset;
        const rectY = rowTop + inset;
        const rectWidth = width - 2 * inset;
        const rectHeight = ts.rowHeight - 2 * inset;
        roundedRect(ctx, rectX, rectY, rectWidth, rectHeight, ts.cellRadius);
        if (tone?.gradient) {
          // CSS 的 110deg 近似为「左上 → 右下略偏」的线性渐变。
          const gradient = ctx.createLinearGradient(rectX, rectY, rectX + rectWidth, rectY + rectHeight * 0.35);
          tone.gradient.forEach((color, index) => {
            gradient.addColorStop(index / (tone.gradient.length - 1), color);
          });
          ctx.fillStyle = gradient;
        } else {
          ctx.fillStyle = tone.background;
        }
        ctx.fill();
      }
      drawDataCell(ctx, cell, x, width, rowTop, ts.rowHeight, ts, fs, tone, column.role === "model");
      x += width;
    });

    if (rowIndex < options.rows.length - 1) {
      ctx.strokeStyle = ts.rowBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, rowTop + ts.rowHeight - 0.5);
      ctx.lineTo(innerX + available, rowTop + ts.rowHeight - 0.5);
      ctx.stroke();
    }
  });

  const rowsBottom = top + options.rows.length * ts.rowHeight;
  ctx.strokeStyle = ts.headRule;
  ctx.lineWidth = ts.headRuleWidth;
  ctx.beginPath();
  ctx.moveTo(innerX, rowsBottom - ts.headRuleWidth / 2);
  ctx.lineTo(innerX + available, rowsBottom - ts.headRuleWidth / 2);
  ctx.stroke();
}

function drawFooter(ctx, options, card, layout, top) {
  const footer = EXPORT_STYLE.footer;
  const innerX = card.x + EXPORT_STYLE.card.lineWidth;
  const innerWidth = card.w - 2 * EXPORT_STYLE.card.lineWidth;
  const left = innerX + footer.paddingX;
  const right = innerX + innerWidth - footer.paddingX;
  const half = innerWidth / 2 - footer.paddingX;

  ctx.strokeStyle = footer.border;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(innerX, top + 0.5);
  ctx.lineTo(innerX + innerWidth, top + 0.5);
  ctx.stroke();

  const y = top + footer.height / 2;
  drawText(ctx, options.footer?.left || "", left, y, half, { size: footer.size, color: footer.color });
  drawText(ctx, options.footer?.right || "", right - half, y, half, {
    size: footer.size,
    color: footer.color,
    align: "right",
  });
  void layout;
}

function paint(ctx, options, layout) {
  const { width } = EXPORT_STYLE;
  const { height } = layout;
  const card = {
    x: EXPORT_STYLE.pagePaddingX,
    y: EXPORT_STYLE.pagePaddingY,
    w: width - 2 * EXPORT_STYLE.pagePaddingX,
    h: height - 2 * EXPORT_STYLE.pagePaddingY,
  };
  const ts = layout.tableStyle;

  ctx.fillStyle = EXPORT_STYLE.background;
  ctx.fillRect(0, 0, width, height);

  roundedRect(ctx, card.x, card.y, card.w, card.h, EXPORT_STYLE.card.radius);
  ctx.fillStyle = EXPORT_STYLE.card.background;
  ctx.fill();

  ctx.save();
  roundedRect(ctx, card.x, card.y, card.w, card.h, EXPORT_STYLE.card.radius);
  ctx.clip();

  const innerX = card.x + EXPORT_STYLE.card.lineWidth;
  const headerTop = card.y + EXPORT_STYLE.card.lineWidth;
  const headTop = headerTop + layout.headerHeight;
  const rowsTop = headTop + ts.headHeight;
  const rowsBottom = rowsTop + options.rows.length * ts.rowHeight;

  drawHeader(ctx, options, card, ts, layout);
  drawTableHead(ctx, options, ts, layout, innerX, headTop);
  drawRows(ctx, options, ts, layout, innerX, rowsTop);
  drawFooter(ctx, options, card, layout, rowsBottom);

  ctx.restore();

  if (EXPORT_STYLE.card.lineWidth > 0) {
    roundedRect(ctx, card.x, card.y, card.w, card.h, EXPORT_STYLE.card.radius);
    ctx.strokeStyle = EXPORT_STYLE.card.border;
    ctx.lineWidth = EXPORT_STYLE.card.lineWidth;
    ctx.stroke();
  }
}

/**
 * 生成导出用的 canvas（不触发下载），便于预览与测试。
 * @returns {Promise<{canvas: HTMLCanvasElement, width: number, height: number}>}
 */
export async function renderTableImage(options) {
  const columns = Array.isArray(options?.columns) ? options.columns : [];
  const rows = Array.isArray(options?.rows) ? options.rows : [];
  if (!columns.length || !rows.length) {
    throw new Error("No table data to export.");
  }
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const tableStyle = resolveTableStyle(options);
  const measure = document.createElement("canvas").getContext("2d");
  const layout = computeLayout({ ...options, columns, rows }, tableStyle, measure);
  layout.tableStyle = tableStyle;

  const scale = EXPORT_STYLE.superSample;
  const work = document.createElement("canvas");
  work.width = Math.ceil(EXPORT_STYLE.width * scale);
  work.height = Math.ceil(layout.height * scale);
  const workContext = work.getContext("2d");
  workContext.scale(scale, scale);
  paint(workContext, { ...options, columns, rows }, layout);

  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_STYLE.width;
  canvas.height = layout.height;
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

export async function downloadTableImage(canvas, filename) {
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "table.png";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 生成并下载 PNG；返回图片尺寸，便于调用方做提示。 */
export async function exportTableImage(options) {
  const { canvas, width, height } = await renderTableImage(options);
  await downloadTableImage(canvas, options.filename);
  return { width, height };
}
