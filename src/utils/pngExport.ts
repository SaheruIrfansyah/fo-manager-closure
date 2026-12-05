import type { ClosureRecord, CoreConnectionRecord } from '../types/closure';
import { getConnectionIndicators, getFoColorSpec } from './foColors';
import { sanitizeFilename } from './closureValidation';

interface ColumnDef {
  width: number;
}

const COLUMNS: ColumnDef[] = [
  { width: 54 },  // NO
  { width: 52 },  // TX A
  { width: 132 }, // BUFFER A
  { width: 140 }, // SPLICE CORE A
  { width: 140 }, // SPLICE CORE B
  { width: 132 }, // BUFFER B
  { width: 52 },  // TX B
  { width: 238 }, // KETERANGAN
];

export function renderClosureSpreadsheetToCanvas(
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
  scale = 2,
): HTMLCanvasElement {
  const sortedCores = [...cores].sort((a, b) => a.coreNumber - b.coreNumber);
  const totalWidth = COLUMNS.reduce((sum, col) => sum + col.width, 0);
  const padding = 20;
  const timSerpoClean = (closure.timSerpo || '').trim();

  const rowHeights = {
    timSerpo: timSerpoClean ? 32 : 0,
    area: 42,
    location: 34,
    tikor: 30,
    superHeader: 34,
    subHeader: 32,
    coreRow: 34,
  };

  const tableHeight =
    rowHeights.timSerpo +
    rowHeights.area +
    rowHeights.location +
    rowHeights.tikor +
    rowHeights.superHeader +
    rowHeights.subHeader +
    sortedCores.length * rowHeights.coreRow;

  const canvasWidth = totalWidth + padding * 2;
  const canvasHeight = tableHeight + padding * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth * scale;
  canvas.height = canvasHeight * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const startX = padding;
  let y = padding;

  const drawBox = (
    x: number,
    boxY: number,
    w: number,
    h: number,
    bg: string,
    text: string,
    textColor: string,
    font: string,
  ) => {
    ctx.fillStyle = bg;
    ctx.fillRect(x, boxY, w, h);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(x, boxY, w, h);

    if (text) {
      ctx.fillStyle = textColor;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2, boxY + h / 2, w - 12);
    }
  };

  if (timSerpoClean) {
    drawBox(
      startX,
      y,
      totalWidth,
      rowHeights.timSerpo,
      '#0F172A',
      `TIM SERPO : ${timSerpoClean.toUpperCase()}`,
      '#FFFFFF',
      'bold 12px "Plus Jakarta Sans", Arial, sans-serif',
    );
    y += rowHeights.timSerpo;
  }

  // Row 1: AREA
  drawBox(
    startX,
    y,
    totalWidth,
    rowHeights.area,
    '#1E3A8A',
    `AREA : ${closure.area.trim().toUpperCase()}`,
    '#FFFFFF',
    'bold 16px "Plus Jakarta Sans", Arial, sans-serif',
  );
  y += rowHeights.area;

  // Row 2: LOCATION
  drawBox(
    startX,
    y,
    totalWidth,
    rowHeights.location,
    '#DBEAFE',
    `LOKASI : ${closure.location.trim()}`,
    '#0F172A',
    'bold 13px "DM Sans", Arial, sans-serif',
  );
  y += rowHeights.location;

  // Row 3: COORDINATE
  const coordText = closure.coordinate.trim() || 'Not entered';
  drawBox(
    startX,
    y,
    totalWidth,
    rowHeights.tikor,
    '#F8FAFC',
    `TIKOR : ${coordText}`,
    '#334155',
    '600 12px "JetBrains Mono", Arial, sans-serif',
  );
  y += rowHeights.tikor;

  // Row 4 & 5: Super headers + sub headers
  const xOffsets: number[] = [];
  let acc = startX;
  for (const col of COLUMNS) {
    xOffsets.push(acc);
    acc += col.width;
  }

  const headerHeightCombined = rowHeights.superHeader + rowHeights.subHeader;
  // NO merged vertically
  drawBox(
    xOffsets[0],
    y,
    COLUMNS[0].width,
    headerHeightCombined,
    '#1D4ED8',
    'NO',
    '#FFFFFF',
    'bold 12px "Plus Jakarta Sans", Arial, sans-serif',
  );

  // SIDE A super header (cols 1..3)
  const sideAWidth = COLUMNS[1].width + COLUMNS[2].width + COLUMNS[3].width;
  drawBox(
    xOffsets[1],
    y,
    sideAWidth,
    rowHeights.superHeader,
    '#1D4ED8',
    `SIDE A : ${closure.sideA.trim().toUpperCase()}`,
    '#FFFFFF',
    'bold 13px "Plus Jakarta Sans", Arial, sans-serif',
  );

  // SIDE B super header (cols 4..6)
  const sideBWidth = COLUMNS[4].width + COLUMNS[5].width + COLUMNS[6].width;
  drawBox(
    xOffsets[4],
    y,
    sideBWidth,
    rowHeights.superHeader,
    '#1D4ED8',
    `SIDE B : ${closure.sideB.trim().toUpperCase()}`,
    '#FFFFFF',
    'bold 13px "Plus Jakarta Sans", Arial, sans-serif',
  );

  // KETERANGAN merged vertically
  drawBox(
    xOffsets[7],
    y,
    COLUMNS[7].width,
    headerHeightCombined,
    '#1D4ED8',
    'KETERANGAN',
    '#FFFFFF',
    'bold 12px "Plus Jakarta Sans", Arial, sans-serif',
  );

  // Sub headers (Row 5)
  const subY = y + rowHeights.superHeader;
  const subLabels = ['', 'TX', 'TUBE A', 'SPLICE CORE A', 'SPLICE CORE B', 'TUBE B', 'TX', ''];
  for (let i = 1; i <= 6; i++) {
    drawBox(
      xOffsets[i],
      subY,
      COLUMNS[i].width,
      rowHeights.subHeader,
      '#2563EB',
      subLabels[i],
      '#FFFFFF',
      'bold 11px "Plus Jakarta Sans", Arial, sans-serif',
    );
  }
  y += headerHeightCombined;

  // Core rows
  for (const core of sortedCores) {
    const indicators = getConnectionIndicators(core.connectionType);
    const tubeASpec = getFoColorSpec(core.tubeA);
    const coreASpec = getFoColorSpec(core.coreA);
    const coreBSpec = getFoColorSpec(core.coreB);
    const tubeBSpec = getFoColorSpec(core.tubeB);

    // NO
    drawBox(
      xOffsets[0],
      y,
      COLUMNS[0].width,
      rowHeights.coreRow,
      '#FFFFFF',
      String(core.coreNumber),
      '#0F172A',
      'bold 12px "JetBrains Mono", Arial, sans-serif',
    );

    // TX A
    drawBox(xOffsets[1], y, COLUMNS[1].width, rowHeights.coreRow, '#FFFFFF', '', '#0F172A', '12px Arial');
    if (indicators.sideA) {
      ctx.beginPath();
      ctx.arc(xOffsets[1] + COLUMNS[1].width / 2, y + rowHeights.coreRow / 2, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#16A34A';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#14532D';
      ctx.stroke();
    }

    // BUFFER A
    drawBox(
      xOffsets[2],
      y,
      COLUMNS[2].width,
      rowHeights.coreRow,
      tubeASpec.hex,
      core.tubeA.toUpperCase(),
      tubeASpec.textHex,
      'bold 11px "DM Sans", Arial, sans-serif',
    );

    // SPLICE CORE A
    drawBox(
      xOffsets[3],
      y,
      COLUMNS[3].width,
      rowHeights.coreRow,
      coreASpec.hex,
      core.coreA.toUpperCase(),
      coreASpec.textHex,
      'bold 11px "DM Sans", Arial, sans-serif',
    );

    // SPLICE CORE B
    drawBox(
      xOffsets[4],
      y,
      COLUMNS[4].width,
      rowHeights.coreRow,
      coreBSpec.hex,
      core.coreB.toUpperCase(),
      coreBSpec.textHex,
      'bold 11px "DM Sans", Arial, sans-serif',
    );

    // BUFFER B
    drawBox(
      xOffsets[5],
      y,
      COLUMNS[5].width,
      rowHeights.coreRow,
      tubeBSpec.hex,
      core.tubeB.toUpperCase(),
      tubeBSpec.textHex,
      'bold 11px "DM Sans", Arial, sans-serif',
    );

    // TX B
    drawBox(xOffsets[6], y, COLUMNS[6].width, rowHeights.coreRow, '#FFFFFF', '', '#0F172A', '12px Arial');
    if (indicators.sideB) {
      ctx.beginPath();
      ctx.arc(xOffsets[6] + COLUMNS[6].width / 2, y + rowHeights.coreRow / 2, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#16A34A';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#14532D';
      ctx.stroke();
    }

    // KETERANGAN
    drawBox(
      xOffsets[7],
      y,
      COLUMNS[7].width,
      rowHeights.coreRow,
      '#FFFFFF',
      core.serviceDescription.trim(),
      '#0F172A',
      '500 12px "DM Sans", Arial, sans-serif',
    );

    y += rowHeights.coreRow;
  }

  return canvas;
}

export async function downloadClosurePng(
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
): Promise<void> {
  const canvas = renderClosureSpreadsheetToCanvas(closure, cores, 3);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) {
    throw new Error('Gagal menghasilkan gambar PNG.');
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${sanitizeFilename(closure.area)}_splice.png`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
