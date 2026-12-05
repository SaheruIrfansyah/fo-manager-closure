import React, { useMemo, useState } from 'react';
import { ArrowRight, FileSpreadsheet, FolderOpen, Plus, Search } from 'lucide-react';
import type { ClosureRecord } from '../types/closure';
import { ValidationStatusBadge } from './ValidationStatusBadge';

interface DashboardViewProps {
  closures: readonly ClosureRecord[];
  loading: boolean;
  onNewClosure: () => void;
  onOpenClosure: (closure: ClosureRecord) => void;
  onEditClosure: (closure: ClosureRecord) => void;
  onDownloadExcel: (closure: ClosureRecord) => Promise<void>;
  onSearchShortcut: (query: string) => void;
  onGoToRecords: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  closures,
  loading,
  onNewClosure,
  onOpenClosure,
  onEditClosure,
  onDownloadExcel,
  onSearchShortcut,
  onGoToRecords,
}) => {
  const [quickQuery, setQuickQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const totalClosures = closures.length;
    const totalActiveCores = closures.reduce((sum, c) => sum + (c.activeCoreCount || 0), 0);
    const uniqueAreas = new Set(closures.map((c) => c.area.trim().toLowerCase()).filter(Boolean));
    return {
      totalClosures,
      totalActiveCores,
      totalAreas: uniqueAreas.size,
    };
  }, [closures]);

  const recentClosures = useMemo(() => closures.slice(0, 6), [closures]);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchShortcut(quickQuery.trim());
  };

  const handleExcelClick = async (closure: ClosureRecord) => {
    setDownloadingId(closure.id);
    try {
      await onDownloadExcel(closure);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Dashboard Dokumentasi FO
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Ringkasan seluruh closure box, kapasitas core aktif, dan akses cepat dokumentasi lapangan.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewClosure}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Buat Closure Baru
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Total Dokumentasi Closure</p>
          <p
            data-testid="stat-total-closures"
            className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
          >
            {loading ? '—' : stats.totalClosures}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tersimpan permanen di Firestore</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Total Core Aktif</p>
          <p
            data-testid="stat-total-cores"
            className="mt-2 text-3xl font-bold text-blue-800 tabular-nums"
          >
            {loading ? '—' : stats.totalActiveCores}
          </p>
          <p className="mt-1 text-xs text-slate-500">Koneksi TX / RX / MIDI terdokumentasi</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Total Area Terdokumentasi</p>
          <p
            data-testid="stat-total-areas"
            className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
          >
            {loading ? '—' : stats.totalAreas}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ruas kabel unik lintas lokasi</p>
        </div>
      </div>

      {/* Search Shortcut */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <form onSubmit={handleQuickSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="dashboard-search-shortcut" className="sr-only">
              Pintasan Pencarian Dokumentasi
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="dashboard-search-shortcut"
              type="search"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Cari Area, Lokasi, KM, atau Side..."
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Cari Dokumentasi
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Recent Closures */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Closure Terbaru</h2>
          {closures.length > 0 && (
            <button
              type="button"
              onClick={onGoToRecords}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0"
            >
              Lihat Semua Data ({closures.length})
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : recentClosures.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Belum ada dokumentasi closure yang tersimpan.
            </p>
            <p className="text-xs text-slate-500">
              Mulai dokumentasikan penyambungan kabel fiber optik pertama Anda sekarang.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onNewClosure}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat Closure Pertama
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Area</th>
                  <th className="py-3 px-4">Lokasi / KM</th>
                  <th className="py-3 px-4">Side A — Side B</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Core Aktif</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentClosures.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {item.timSerpo && (
                        <div className="text-[10px] font-bold uppercase tracking-wide text-blue-700 mb-0.5">
                          TIM SERPO : {item.timSerpo}
                        </div>
                      )}
                      <div>{item.area}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{item.location}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {item.sideA} <span aria-hidden="true">/</span> {item.sideB}
                    </td>
                    <td className="py-3 px-4">
                      {item.validationStatus ? (
                        <ValidationStatusBadge status={item.validationStatus} />
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {item.activeCoreCount}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenClosure(item)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          Buka
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditClosure(item)}
                          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => handleExcelClick(item)}
                          aria-label={`Unduh Excel ${item.area}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-blue-700" />
                          XLSX
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
