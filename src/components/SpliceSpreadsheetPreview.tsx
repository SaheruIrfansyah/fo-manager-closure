import React, { useState } from 'react';
import { FileSpreadsheet, ImageDown } from 'lucide-react';
import type { ClosureRecord, CoreConnectionRecord } from '../types/closure';
import { getConnectionIndicators, getFoColorSpec } from '../utils/foColors';
import { downloadClosureExcel } from '../utils/excelExport';
import { downloadClosurePng } from '../utils/pngExport';

interface SpliceSpreadsheetPreviewProps {
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>;
  cores: readonly CoreConnectionRecord[];
}

export const SpliceSpreadsheetPreview: React.FC<SpliceSpreadsheetPreviewProps> = ({
  closure,
  cores,
}) => {
  const [exportingType, setExportingType] = useState<'xlsx' | 'png' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const sortedCores = [...cores].sort((a, b) => a.coreNumber - b.coreNumber);
  const coordDisplay = closure.coordinate.trim() || 'Not entered';

  const handleDownloadXlsx = async () => {
    setExportError(null);
    setExportingType('xlsx');
    try {
      await downloadClosureExcel(closure, sortedCores);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Gagal membuat file Excel.');
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPng = async () => {
    setExportError(null);
    setExportingType('png');
    try {
      await downloadClosurePng(closure, sortedCores);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Gagal membuat gambar PNG.');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Pratinjau Spreadsheet Splice FO
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Tata letak otomatis sesuai standar dokumentasi closure lapangan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadXlsx}
            disabled={exportingType !== null || sortedCores.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exportingType === 'xlsx' ? 'Menyiapkan Excel...' : 'Unduh Excel (.XLSX)'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={exportingType !== null || sortedCores.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ImageDown className="w-4 h-4 text-blue-700" />
            {exportingType === 'png' ? 'Merender PNG...' : 'Unduh Gambar (.PNG)'}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {exportError}
        </div>
      )}

      <div className="overflow-x-auto border border-slate-900 bg-white rounded-sm">
        <table
          data-testid="splice-spreadsheet-table"
          className="w-full min-w-[820px] border-collapse text-xs text-center"
        >
          <thead>
            {closure.timSerpo?.trim() && (
              <tr>
                <th
                  colSpan={8}
                  className="bg-slate-900 text-white font-bold text-xs py-1.5 px-3 border border-slate-900 tracking-wider"
                >
                  TIM SERPO : {closure.timSerpo.trim().toUpperCase()}
                </th>
              </tr>
            )}
            <tr>
              <th
                colSpan={8}
                className="bg-blue-950 text-white font-bold text-sm py-2.5 px-3 border border-slate-900 tracking-wide"
              >
                AREA : {closure.area.trim().toUpperCase() || '-'}
              </th>
            </tr>
            <tr>
              <th
                colSpan={8}
                className="bg-blue-100 text-slate-900 font-semibold text-xs py-2 px-3 border border-slate-900"
              >
                LOKASI : {closure.location.trim() || '-'}
              </th>
            </tr>
            <tr>
              <th
                colSpan={8}
                className="bg-slate-50 text-slate-700 font-mono font-medium text-xs py-1.5 px-3 border border-slate-900"
              >
                TIKOR : {coordDisplay}
              </th>
            </tr>
            <tr className="bg-blue-700 text-white font-bold">
              <th
                rowSpan={2}
                className="w-12 py-2 px-2 border border-slate-900 align-middle"
              >
                NO
              </th>
              <th
                colSpan={3}
                className="py-2 px-3 border border-slate-900"
              >
                SIDE A : {closure.sideA.trim().toUpperCase() || '-'}
              </th>
              <th
                colSpan={3}
                className="py-2 px-3 border border-slate-900"
              >
                SIDE B : {closure.sideB.trim().toUpperCase() || '-'}
              </th>
              <th
                rowSpan={2}
                className="min-w-[180px] py-2 px-3 border border-slate-900 align-middle"
              >
                KETERANGAN
              </th>
            </tr>
            <tr className="bg-blue-600 text-white font-bold text-[11px]">
              <th className="w-12 py-1.5 px-2 border border-slate-900">TX</th>
              <th className="w-28 py-1.5 px-2 border border-slate-900">TUBE A</th>
              <th className="w-32 py-1.5 px-2 border border-slate-900">SPLICE CORE A</th>
              <th className="w-32 py-1.5 px-2 border border-slate-900">SPLICE CORE B</th>
              <th className="w-28 py-1.5 px-2 border border-slate-900">TUBE B</th>
              <th className="w-12 py-1.5 px-2 border border-slate-900">TX</th>
            </tr>
          </thead>
          <tbody>
            {sortedCores.map((core) => {
              const indicators = getConnectionIndicators(core.connectionType);
              const tubeASpec = getFoColorSpec(core.tubeA);
              const coreASpec = getFoColorSpec(core.coreA);
              const coreBSpec = getFoColorSpec(core.coreB);
              const tubeBSpec = getFoColorSpec(core.tubeB);

              return (
                <tr key={core.id || core.coreNumber} className="bg-white">
                  <td className="py-2 px-2 border border-slate-900 font-mono font-bold text-slate-900 tabular-nums">
                    {core.coreNumber}
                  </td>
                  <td className="py-2 px-2 border border-slate-900">
                    {indicators.sideA && (
                      <span
                        title="TX Aktif Side A"
                        aria-label={`TX Aktif Side A Core ${core.coreNumber}`}
                        className="inline-block w-3.5 h-3.5 rounded-full bg-green-600 border border-green-900 align-middle"
                      />
                    )}
                  </td>
                  <td
                    className="py-2 px-2 border border-slate-900 font-bold uppercase tracking-wide"
                    style={{ backgroundColor: tubeASpec.hex, color: tubeASpec.textHex }}
                  >
                    {core.tubeA}
                  </td>
                  <td
                    className="py-2 px-2 border border-slate-900 font-bold uppercase tracking-wide"
                    style={{ backgroundColor: coreASpec.hex, color: coreASpec.textHex }}
                  >
                    {core.coreA}
                  </td>
                  <td
                    className="py-2 px-2 border border-slate-900 font-bold uppercase tracking-wide"
                    style={{ backgroundColor: coreBSpec.hex, color: coreBSpec.textHex }}
                  >
                    {core.coreB}
                  </td>
                  <td
                    className="py-2 px-2 border border-slate-900 font-bold uppercase tracking-wide"
                    style={{ backgroundColor: tubeBSpec.hex, color: tubeBSpec.textHex }}
                  >
                    {core.tubeB}
                  </td>
                  <td className="py-2 px-2 border border-slate-900">
                    {indicators.sideB && (
                      <span
                        title="TX Aktif Side B"
                        aria-label={`TX Aktif Side B Core ${core.coreNumber}`}
                        className="inline-block w-3.5 h-3.5 rounded-full bg-green-600 border border-green-900 align-middle"
                      />
                    )}
                  </td>
                  <td className="py-2 px-3 border border-slate-900 font-medium text-slate-900">
                    {core.serviceDescription.trim()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
