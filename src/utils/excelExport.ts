import ExcelJS from 'exceljs';
import type { ClosureRecord, CoreConnectionRecord } from '../types/closure';
import { getConnectionIndicators, getFoColorSpec } from './foColors';
import { sanitizeFilename } from './closureValidation';

const BLACK_THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

const BLACK_MEDIUM_HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF000000' } },
  left: { style: 'thin', color: { argb: 'FF000000' } },
  bottom: { style: 'thin', color: { argb: 'FF000000' } },
  right: { style: 'thin', color: { argb: 'FF000000' } },
};

export async function buildClosureWorkbook(
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FO Closure Manager';
  workbook.created = new Date();

  const timSerpoClean = (closure.timSerpo || '').trim();
  const offset = timSerpoClean ? 1 : 0;

  const sheet = workbook.addWorksheet('Splice Documentation', {
    views: [{ state: 'frozen', ySplit: 5 + offset }],
  });

  sheet.columns = [
    { key: 'no', width: 7 },
    { key: 'txA', width: 7 },
    { key: 'tubeA', width: 16 },
    { key: 'coreA', width: 16 },
    { key: 'coreB', width: 16 },
    { key: 'tubeB', width: 16 },
    { key: 'txB', width: 7 },
    { key: 'keterangan', width: 28 },
  ];

  if (timSerpoClean) {
    sheet.mergeCells('A1:H1');
    const rTim = sheet.getCell('A1');
    rTim.value = `TIM SERPO : ${timSerpoClean.toUpperCase()}`;
    rTim.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    rTim.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    rTim.alignment = { horizontal: 'center', vertical: 'middle' };
    sheet.getRow(1).height = 22;
    for (let col = 1; col <= 8; col++) {
      sheet.getRow(1).getCell(col).border = BLACK_MEDIUM_HEADER_BORDER;
    }
  }

  const areaRow = 1 + offset;
  const locationRow = 2 + offset;
  const tikorRow = 3 + offset;
  const superHeaderRow = 4 + offset;
  const subHeaderRow = 5 + offset;

  // Area row
  sheet.mergeCells(`A${areaRow}:H${areaRow}`);
  const r1 = sheet.getCell(`A${areaRow}`);
  r1.value = `AREA : ${closure.area.trim().toUpperCase()}`;
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  r1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(areaRow).height = 28;
  for (let col = 1; col <= 8; col++) {
    sheet.getRow(areaRow).getCell(col).border = timSerpoClean
      ? BLACK_THIN_BORDER
      : BLACK_MEDIUM_HEADER_BORDER;
  }

  // Location row
  sheet.mergeCells(`A${locationRow}:H${locationRow}`);
  const r2 = sheet.getCell(`A${locationRow}`);
  r2.value = `LOKASI : ${closure.location.trim()}`;
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  r2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  sheet.getRow(locationRow).height = 24;
  for (let col = 1; col <= 8; col++) {
    sheet.getRow(locationRow).getCell(col).border = BLACK_THIN_BORDER;
  }

  // Coordinate row
  sheet.mergeCells(`A${tikorRow}:H${tikorRow}`);
  const r3 = sheet.getCell(`A${tikorRow}`);
  const coordText = closure.coordinate.trim() || 'Not entered';
  r3.value = `TIKOR : ${coordText}`;
  r3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  r3.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
  r3.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(tikorRow).height = 22;
  for (let col = 1; col <= 8; col++) {
    sheet.getRow(tikorRow).getCell(col).border = BLACK_THIN_BORDER;
  }

  // Side A / Side B Super-Headers & Column Headers
  sheet.mergeCells(`A${superHeaderRow}:A${subHeaderRow}`);
  sheet.mergeCells(`B${superHeaderRow}:D${superHeaderRow}`);
  sheet.mergeCells(`E${superHeaderRow}:G${superHeaderRow}`);
  sheet.mergeCells(`H${superHeaderRow}:H${subHeaderRow}`);

  sheet.getCell(`A${superHeaderRow}`).value = 'NO';
  sheet.getCell(`B${superHeaderRow}`).value = `SIDE A : ${closure.sideA.trim().toUpperCase()}`;
  sheet.getCell(`E${superHeaderRow}`).value = `SIDE B : ${closure.sideB.trim().toUpperCase()}`;
  sheet.getCell(`H${superHeaderRow}`).value = 'KETERANGAN';

  sheet.getCell(`B${subHeaderRow}`).value = 'TX';
  sheet.getCell(`C${subHeaderRow}`).value = 'TUBE A';
  sheet.getCell(`D${subHeaderRow}`).value = 'SPLICE CORE A';
  sheet.getCell(`E${subHeaderRow}`).value = 'SPLICE CORE B';
  sheet.getCell(`F${subHeaderRow}`).value = 'TUBE B';
  sheet.getCell(`G${subHeaderRow}`).value = 'TX';

  sheet.getRow(superHeaderRow).height = 24;
  sheet.getRow(subHeaderRow).height = 22;

  for (const rowNum of [superHeaderRow, subHeaderRow]) {
    const row = sheet.getRow(rowNum);
    for (let col = 1; col <= 8; col++) {
      const cell = row.getCell(col);
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rowNum === superHeaderRow ? 'FF1D4ED8' : 'FF2563EB' },
      };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = BLACK_THIN_BORDER;
    }
  }

  // Core rows
  const sortedCores = [...cores].sort((a, b) => a.coreNumber - b.coreNumber);
  sortedCores.forEach((core, idx) => {
    const rowNum = 6 + offset + idx;
    const row = sheet.getRow(rowNum);
    row.height = 22;

    const indicators = getConnectionIndicators(core.connectionType);
    const tubeASpec = getFoColorSpec(core.tubeA);
    const coreASpec = getFoColorSpec(core.coreA);
    const coreBSpec = getFoColorSpec(core.coreB);
    const tubeBSpec = getFoColorSpec(core.tubeB);

    const noCell = row.getCell(1);
    noCell.value = core.coreNumber;
    noCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    noCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

    const txACell = row.getCell(2);
    txACell.value = indicators.sideA ? '●' : '';
    txACell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF16A34A' } };
    txACell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

    const bufferACell = row.getCell(3);
    bufferACell.value = core.tubeA.toUpperCase();
    bufferACell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tubeASpec.excelArgb } };
    bufferACell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: tubeASpec.excelTextArgb } };

    const coreACell = row.getCell(4);
    coreACell.value = core.coreA.toUpperCase();
    coreACell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: coreASpec.excelArgb } };
    coreACell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: coreASpec.excelTextArgb } };

    const coreBCell = row.getCell(5);
    coreBCell.value = core.coreB.toUpperCase();
    coreBCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: coreBSpec.excelArgb } };
    coreBCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: coreBSpec.excelTextArgb } };

    const bufferBCell = row.getCell(6);
    bufferBCell.value = core.tubeB.toUpperCase();
    bufferBCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tubeBSpec.excelArgb } };
    bufferBCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: tubeBSpec.excelTextArgb } };

    const txBCell = row.getCell(7);
    txBCell.value = indicators.sideB ? '●' : '';
    txBCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF16A34A' } };
    txBCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

    const ketCell = row.getCell(8);
    ketCell.value = core.serviceDescription.trim();
    ketCell.font = { name: 'Calibri', size: 10, bold: false, color: { argb: 'FF0F172A' } };
    ketCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };

    for (let col = 1; col <= 8; col++) {
      const cell = row.getCell(col);
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = BLACK_THIN_BORDER;
    }
  });

  return workbook;
}

export async function downloadClosureExcel(
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
): Promise<void> {
  const workbook = await buildClosureWorkbook(closure, cores);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${sanitizeFilename(closure.area)}_splice.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
