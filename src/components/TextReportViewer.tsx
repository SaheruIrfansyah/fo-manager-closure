import React, { useMemo, useState } from 'react';
import { Check, Copy, FileText, Printer } from 'lucide-react';
import type { ClosureRecord, CoreConnectionRecord } from '../types/closure';
import { generateTechnicalTextReport } from '../utils/reportGenerator';
import { sanitizeFilename } from '../utils/closureValidation';

interface TextReportViewerProps {
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>;
  cores: readonly CoreConnectionRecord[];
}

export const TextReportViewer: React.FC<TextReportViewerProps> = ({ closure, cores }) => {
  const [copied, setCopied] = useState(false);

  const reportText = useMemo(
    () => generateTechnicalTextReport(closure, cores),
    [closure, cores],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = reportText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${sanitizeFilename(closure.area)}_laporan.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Laporan Dokumentasi Teks Teknis
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Dikelompokkan otomatis berdasarkan Tube dengan nomor core dan indikator sisi yang akurat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Tersalin' : 'Salin Laporan'}
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-blue-700" />
            Unduh .TXT
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4 text-slate-700" />
            Cetak Laporan
          </button>
        </div>
      </div>

      <pre
        data-testid="technical-text-report"
        className="print-only-area bg-slate-50 border border-slate-200 rounded-lg p-5 font-mono text-sm leading-relaxed text-slate-900 whitespace-pre-wrap break-words"
      >
        {reportText}
      </pre>
    </div>
  );
};
