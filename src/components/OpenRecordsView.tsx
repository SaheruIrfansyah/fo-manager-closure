import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
  Search,
  Send,
  Table2,
  Trash2,
} from 'lucide-react';
import type {
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from '../types/closure';
import { LocationPhotoField } from './LocationPhotoField';
import { SpliceSpreadsheetPreview } from './SpliceSpreadsheetPreview';
import { TelegramShareModal } from './TelegramShareModal';
import { TextReportViewer } from './TextReportViewer';
import { ValidationNotificationPanel } from './ValidationNotificationPanel';
import { ValidationStatusBadge } from './ValidationStatusBadge';
import { validateTxPowerLogic } from '../utils/txPowerValidation';
import {
  buildSavedAreaGroups,
  buildTimSerpoDirectory,
  filterClosuresBySelection,
  groupClosuresByTimSerpo,
  normalizeTimSerpoName,
} from '../utils/areaCatalog';

interface OpenRecordsViewProps {
  closures: readonly ClosureRecord[];
  loading: boolean;
  selectedClosure: ClosureRecord | null;
  selectedCores: CoreConnectionRecord[];
  selectedLocationPhoto?: LocationPhotoAttachment | null;
  loadingCores: boolean;
  onSelectClosure: (closure: ClosureRecord) => void;
  onCloseDetail: () => void;
  onEditClosure: (closure: ClosureRecord) => void;
  onDeleteClosure: (closure: ClosureRecord) => Promise<void>;
  onDownloadExcel: (closure: ClosureRecord) => Promise<void>;
  onNewClosure: () => void;
  defaultTelegramChatId: string;
  isAutostartMode: boolean;
  onSaveDefaultTelegramChatId: (chatId: string) => Promise<void>;
}

export const OpenRecordsView: React.FC<OpenRecordsViewProps> = ({
  closures,
  loading,
  selectedClosure,
  selectedCores,
  selectedLocationPhoto = null,
  loadingCores,
  onSelectClosure,
  onCloseDetail,
  onEditClosure,
  onDeleteClosure,
  onDownloadExcel,
  onNewClosure,
  defaultTelegramChatId,
  isAutostartMode,
  onSaveDefaultTelegramChatId,
}) => {
  const [selectedTimSerpo, setSelectedTimSerpo] = useState<string>('ALL');
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [searchText, setSearchText] = useState<string>('');
  const [detailTab, setDetailTab] = useState<'spreadsheet' | 'text'>('spreadsheet');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<ClosureRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const uniqueTimSerpos = useMemo(() => {
    const dir = buildTimSerpoDirectory(closures);
    const presentKeys = new Set(
      closures
        .map((c) => normalizeTimSerpoName(c.timSerpo || '').toLowerCase())
        .filter(Boolean),
    );
    return dir.timSerpoList.filter((t) => presentKeys.has(t.toLowerCase()));
  }, [closures]);

  const uniqueAreas = useMemo(() => {
    const scoped =
      selectedTimSerpo === 'ALL'
        ? closures
        : closures.filter(
            (c) =>
              normalizeTimSerpoName(c.timSerpo || '').toLowerCase() ===
              selectedTimSerpo.toLowerCase(),
          );
    const groups = buildSavedAreaGroups(scoped);
    const merged = new Map<string, { areaKey: string; areaLabel: string; closureCount: number }>();
    for (const group of groups) {
      for (const area of group.areas) {
        const existing = merged.get(area.areaKey);
        if (existing) {
          existing.closureCount += area.closureCount;
        } else {
          merged.set(area.areaKey, {
            areaKey: area.areaKey,
            areaLabel: area.areaLabel,
            closureCount: area.closureCount,
          });
        }
      }
    }
    return Array.from(merged.values()).sort((a, b) =>
      a.areaLabel.localeCompare(b.areaLabel, 'id'),
    );
  }, [closures, selectedTimSerpo]);

  const filteredClosures = useMemo(() => {
    const timKey =
      selectedTimSerpo === 'ALL' ? 'ALL' : normalizeTimSerpoName(selectedTimSerpo).toLowerCase();
    return filterClosuresBySelection(closures, timKey, selectedArea, searchText);
  }, [closures, selectedTimSerpo, selectedArea, searchText]);

  const groupedClosures = useMemo(
    () => groupClosuresByTimSerpo(filteredClosures),
    [filteredClosures],
  );

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteClosure(confirmDeleteTarget);
      setConfirmDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (selectedClosure) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCloseDetail}
              aria-label="Kembali ke daftar data"
              className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {selectedClosure.timSerpo && (
                  <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide rounded bg-slate-900 text-white">
                    TIM SERPO : {selectedClosure.timSerpo}
                  </span>
                )}
                <h1 className="text-xl font-bold text-slate-900 truncate">
                  {selectedClosure.area}
                </h1>
                <ValidationStatusBadge status={selectedClosure.validationStatus} />
              </div>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {selectedClosure.location} · {selectedClosure.sideA} / {selectedClosure.sideB} ·{' '}
                <span className="font-mono tabular-nums">{selectedClosure.activeCoreCount} Core</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              disabled={loadingCores}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Share ke Telegram
            </button>
            <button
              type="button"
              onClick={() => onEditClosure(selectedClosure)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Data
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteTarget(selectedClosure)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
          <div
            role="tablist"
            aria-label="Tampilan Dokumentasi Closure"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg no-print"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'spreadsheet'}
              onClick={() => setDetailTab('spreadsheet')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                detailTab === 'spreadsheet'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Spreadsheet Visual
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'text'}
              onClick={() => setDetailTab('text')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                detailTab === 'text'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Laporan Teks Teknis
            </button>
          </div>

          {loadingCores ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Memuat data koneksi core...
            </div>
          ) : detailTab === 'spreadsheet' ? (
            <SpliceSpreadsheetPreview closure={selectedClosure} cores={selectedCores} />
          ) : (
            <TextReportViewer closure={selectedClosure} cores={selectedCores} />
          )}
        </div>

        {!loadingCores && (
          <div className="no-print">
            <ValidationNotificationPanel
              validation={validateTxPowerLogic(selectedClosure, selectedCores)}
              savedStatus={selectedClosure.validationStatus}
              sideALabel={selectedClosure.sideA}
              sideBLabel={selectedClosure.sideB}
            />
          </div>
        )}

        {!loadingCores && selectedLocationPhoto && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 no-print">
            <LocationPhotoField
              closureId={selectedClosure.id}
              ownerId={selectedClosure.ownerId}
              areaLabel={selectedClosure.area}
              value={selectedLocationPhoto}
              readOnly
            />
          </div>
        )}

        {confirmDeleteTarget && (
          <DeleteConfirmDialog
            closure={confirmDeleteTarget}
            deleting={deleting}
            onCancel={() => setConfirmDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
          />
        )}

        <TelegramShareModal
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          ownerId={selectedClosure.ownerId}
          closure={selectedClosure}
          cores={selectedCores}
          locationPhoto={selectedLocationPhoto}
          defaultChatId={defaultTelegramChatId}
          isAutostartMode={isAutostartMode}
          onSaveDefaultChatId={onSaveDefaultTelegramChatId}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Pustaka Dokumentasi Closure
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Data tersusun rapi berdasarkan Tim Serpo, Area / Ruas, dan Lokasi KM.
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

      {/* Filters */}
      {closures.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <label htmlFor="open-records-search" className="sr-only">
                Cari Tim Serpo, Area, Lokasi, atau KM
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="open-records-search"
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filter berdasarkan Tim Serpo, Area, Lokasi, atau KM..."
                className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {uniqueTimSerpos.length > 0 && (
              <div className="md:w-52">
                <label htmlFor="tim-serpo-filter-select" className="sr-only">
                  Filter Tim Serpo
                </label>
                <select
                  id="tim-serpo-filter-select"
                  value={selectedTimSerpo}
                  onChange={(e) => {
                    setSelectedTimSerpo(e.target.value);
                    setSelectedArea('ALL');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="ALL">Semua Tim Serpo</option>
                  {uniqueTimSerpos.map((tim) => (
                    <option key={tim} value={tim}>
                      TIM SERPO : {tim}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="md:w-64">
              <label htmlFor="area-filter-select" className="sr-only">
                Filter Area
              </label>
              <select
                id="area-filter-select"
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="ALL">Semua Area ({uniqueAreas.length})</option>
                {uniqueAreas.map((area) => (
                  <option key={area.areaKey} value={area.areaKey}>
                    {area.areaLabel} ({area.closureCount})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {uniqueAreas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedArea('ALL')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  selectedArea === 'ALL'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Semua ({closures.length})
              </button>
              {uniqueAreas.map((area) => (
                <button
                  key={area.areaKey}
                  type="button"
                  onClick={() => setSelectedArea(area.areaKey)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    selectedArea === area.areaKey
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {area.areaLabel} ({area.closureCount})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Records List Grouped by TIM SERPO */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-12 bg-slate-100 rounded animate-pulse" />
          <div className="h-12 bg-slate-100 rounded animate-pulse" />
        </div>
      ) : closures.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <FolderOpen className="w-9 h-9 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Belum ada dokumentasi closure yang tersimpan.
          </p>
          <p className="text-xs text-slate-500">
            Tambahkan closure baru atau impor file backup JSON melalui menu Pengaturan.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onNewClosure}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Closure Baru
            </button>
          </div>
        </div>
      ) : filteredClosures.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Tidak ada closure yang cocok dengan filter pencarian.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedTimSerpo('ALL');
              setSelectedArea('ALL');
              setSearchText('');
            }}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedClosures.map((group) => (
            <div
              key={group.timSerpoKey}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="text-xs font-bold tracking-wide uppercase">
                  {group.hasTimSerpo ? `TIM SERPO : ${group.timSerpoLabel}` : 'TANPA TIM SERPO'}
                </div>
                <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                  {group.items.length} Lokasi Closure
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Area</th>
                      <th className="py-2.5 px-4">Lokasi / KM</th>
                      <th className="py-2.5 px-4">Koordinat</th>
                      <th className="py-2.5 px-4">Side A / B</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Core</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {group.items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">{item.area}</td>
                        <td className="py-3 px-4 text-slate-700">{item.location}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600">
                          {item.coordinate.trim() || 'Not entered'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {item.sideA} / {item.sideB}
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
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onSelectClosure(item)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
                            >
                              Buka
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditClosure(item)}
                              aria-label={`Edit ${item.area}`}
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadExcel(item)}
                              aria-label={`Unduh Excel ${item.area}`}
                              className="p-1.5 text-blue-700 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTarget(item)}
                              aria-label={`Hapus ${item.area}`}
                              className="p-1.5 text-red-600 border border-red-200 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDeleteTarget && (
        <DeleteConfirmDialog
          closure={confirmDeleteTarget}
          deleting={deleting}
          onCancel={() => setConfirmDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
};

const DeleteConfirmDialog: React.FC<{
  closure: ClosureRecord;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}> = ({ closure, deleting, onCancel, onConfirm }) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby="delete-dialog-title"
    className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
  >
    <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
      <h2 id="delete-dialog-title" className="text-lg font-bold text-slate-900">
        Hapus Dokumentasi Closure?
      </h2>
      <p className="text-sm text-slate-600">
        Anda akan menghapus permanen dokumentasi untuk{' '}
        <span className="font-semibold text-slate-900">{closure.area}</span> ({closure.location}).
        Tindakan ini tidak dapat dibatalkan.
      </p>
      <div className="flex items-center justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={deleting}
          className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={deleting}
          className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-lg transition-colors"
        >
          {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
        </button>
      </div>
    </div>
  </div>
);
