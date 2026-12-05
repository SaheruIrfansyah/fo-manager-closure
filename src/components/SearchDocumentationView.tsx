import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FolderOpen, MapPin, Search, X } from 'lucide-react';
import type { ClosureRecord } from '../types/closure';
import {
  buildSavedAreaGroups,
  filterClosuresBySelection,
} from '../utils/areaCatalog';
import { ValidationStatusBadge } from './ValidationStatusBadge';

interface SearchDocumentationViewProps {
  closures: readonly ClosureRecord[];
  initialQuery: string;
  onOpenClosure: (closure: ClosureRecord) => void;
  onEditClosure: (closure: ClosureRecord) => void;
  onDownloadExcel: (closure: ClosureRecord) => Promise<void>;
}

export const SearchDocumentationView: React.FC<SearchDocumentationViewProps> = ({
  closures,
  initialQuery,
  onOpenClosure,
  onEditClosure,
  onDownloadExcel,
}) => {
  const [queryText, setQueryText] = useState(initialQuery);
  const [selectedTimSerpoKey, setSelectedTimSerpoKey] = useState<string>('ALL');
  const [selectedAreaKey, setSelectedAreaKey] = useState<string>('ALL');

  const areaGroups = useMemo(() => buildSavedAreaGroups(closures), [closures]);

  const selectedAreaLabel = useMemo(() => {
    if (selectedAreaKey === 'ALL') return '';
    for (const group of areaGroups) {
      if (selectedTimSerpoKey !== 'ALL' && group.timSerpoKey !== selectedTimSerpoKey) {
        continue;
      }
      const match = group.areas.find((a) => a.areaKey === selectedAreaKey);
      if (match) return match.areaLabel;
    }
    return '';
  }, [areaGroups, selectedTimSerpoKey, selectedAreaKey]);

  const results = useMemo(
    () => filterClosuresBySelection(closures, selectedTimSerpoKey, selectedAreaKey, queryText),
    [closures, selectedTimSerpoKey, selectedAreaKey, queryText],
  );

  const handleSelectArea = (timKey: string, areaKey: string) => {
    if (selectedTimSerpoKey === timKey && selectedAreaKey === areaKey) {
      setSelectedTimSerpoKey('ALL');
      setSelectedAreaKey('ALL');
      return;
    }
    setSelectedTimSerpoKey(timKey);
    setSelectedAreaKey(areaKey);
  };

  const handleClearAreaSelection = () => {
    setSelectedTimSerpoKey('ALL');
    setSelectedAreaKey('ALL');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Dokumentasi Closure per Area
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Pilih Area yang telah memiliki data closure tersimpan untuk melihat seluruh lokasi KM di area tersebut, atau cari kata kunci.
        </p>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="relative">
          <label htmlFor="global-doc-search" className="sr-only">
            Kata kunci pencarian dokumentasi
          </label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="global-doc-search"
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Ketik Tim Serpo, Area, Lokasi KM (misal: KM 12.54), Side A, atau Side B..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        {/* Clickable Saved Areas grouped by TIM SERPO */}
        {areaGroups.length > 0 && (
          <div className="space-y-3 pt-1 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Pilih Area Tersimpan
              </p>
              {selectedAreaKey !== 'ALL' && (
                <button
                  type="button"
                  onClick={handleClearAreaSelection}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                >
                  <X className="w-3.5 h-3.5" />
                  Tampilkan Semua Area ({closures.length})
                </button>
              )}
            </div>

            <div className="space-y-3">
              {areaGroups.map((group) => (
                <div key={group.timSerpoKey} className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {group.hasTimSerpo ? `TIM SERPO : ${group.timSerpoLabel}` : 'TANPA TIM SERPO'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {group.areas.map((area) => {
                      const isActive =
                        selectedTimSerpoKey === group.timSerpoKey &&
                        selectedAreaKey === area.areaKey;
                      return (
                        <button
                          key={`${group.timSerpoKey}:${area.areaKey}`}
                          type="button"
                          onClick={() => handleSelectArea(group.timSerpoKey, area.areaKey)}
                          aria-pressed={isActive}
                          className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                            isActive
                              ? 'bg-blue-700 border-blue-700 text-white shadow-xs'
                              : 'bg-slate-50 border-slate-200 text-slate-900 hover:bg-blue-50 hover:border-blue-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{area.areaLabel}</p>
                            <p
                              className={`text-[11px] mt-0.5 font-mono tabular-nums ${
                                isActive ? 'text-blue-100' : 'text-slate-500'
                              }`}
                            >
                              {area.closureCount} Lokasi · {area.totalCores} Core
                            </p>
                          </div>
                          <FolderOpen
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-white' : 'text-blue-700'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Results Header & List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {closures.length > 0 && (
          <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {selectedAreaLabel
                  ? `Lokasi Closure di Area : ${selectedAreaLabel}`
                  : 'Semua Lokasi Closure Tersimpan'}
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {results.length} Lokasi Closure
            </span>
          </div>
        )}

        {closures.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">
            Belum ada dokumentasi closure yang tersimpan.
          </div>
        ) : results.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              Tidak ditemukan lokasi closure yang cocok dengan filter saat ini.
            </p>
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                handleClearAreaSelection();
              }}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {results.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.timSerpo && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded bg-slate-900 text-white">
                        TIM SERPO : {item.timSerpo}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-blue-800">{item.area}</span>
                    <ValidationStatusBadge status={item.validationStatus} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.location}</h3>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    Side A: {item.sideA} · Side B: {item.sideB} · {item.activeCoreCount} Core · Tikor:{' '}
                    {item.coordinate.trim() || 'Not entered'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenClosure(item)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
                  >
                    Buka Dokumentasi
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditClosure(item)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadExcel(item)}
                    aria-label={`Unduh Excel ${item.area} ${item.location}`}
                    className="p-1.5 text-blue-700 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

