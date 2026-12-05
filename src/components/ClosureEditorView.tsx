import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Save,
  Send,
  Table2,
} from 'lucide-react';
import type {
  ClosureDraft,
  ClosureRecord,
  ClosureValidationStatus,
  ConnectionType,
  CoreConnectionRecord,
  FOColor,
  LocationPhotoAttachment,
} from '../types/closure';
import {
  describeTxDirection,
  getConnectionIndicators,
  indicatorsToConnectionType,
} from '../utils/foColors';
import {
  generateSafeId,
  LIMITS,
  syncCoreRows,
  validateClosureForm,
  type ClosureValidationErrors,
} from '../utils/closureValidation';
import {
  classifyServiceKind,
  SERVICE_PRESETS,
  validateTxPowerLogic,
} from '../utils/txPowerValidation';
import {
  buildTimSerpoDirectory,
  deriveSidesFromArea,
  getAreaOptionsForTimSerpo,
  normalizeAreaName,
  normalizeTimSerpoName,
  resolveCanonicalName,
} from '../utils/areaCatalog';
import { FoColorSelector } from './FoColorSelector';
import { LocationPhotoField } from './LocationPhotoField';
import { SpliceSpreadsheetPreview } from './SpliceSpreadsheetPreview';
import { TelegramShareModal } from './TelegramShareModal';
import { TextReportViewer } from './TextReportViewer';
import { ValidationNotificationPanel } from './ValidationNotificationPanel';
import { ValidationStatusBadge } from './ValidationStatusBadge';

interface ClosureEditorViewProps {
  ownerId: string;
  existingClosures?: readonly Pick<ClosureRecord, 'timSerpo' | 'area'>[];
  initialClosure?: ClosureRecord | null;
  initialCores?: CoreConnectionRecord[];
  initialLocationPhoto?: LocationPhotoAttachment | null;
  onSave: (
    closure: {
      id: string;
      timSerpo?: string;
      area: string;
      location: string;
      coordinate: string;
      sideA: string;
      sideB: string;
      activeCoreCount: number;
      validationStatus: ClosureValidationStatus;
    },
    cores: CoreConnectionRecord[],
    isUpdate: boolean,
    locationPhoto: LocationPhotoAttachment | null,
  ) => Promise<void>;
  onCancel?: () => void;
  defaultTelegramChatId: string;
  isAutostartMode: boolean;
  onSaveDefaultTelegramChatId: (chatId: string) => Promise<void>;
}

export const ClosureEditorView: React.FC<ClosureEditorViewProps> = ({
  ownerId,
  existingClosures = [],
  initialClosure,
  initialCores,
  initialLocationPhoto = null,
  onSave,
  onCancel,
  defaultTelegramChatId,
  isAutostartMode,
  onSaveDefaultTelegramChatId,
}) => {
  const isEditing = Boolean(initialClosure);
  const [hasBeenPersisted, setHasBeenPersisted] = useState<boolean>(() => Boolean(initialClosure));
  const [closureId] = useState<string>(() => initialClosure?.id ?? generateSafeId('cl'));

  const directory = useMemo(() => buildTimSerpoDirectory(existingClosures), [existingClosures]);

  const [draft, setDraft] = useState<ClosureDraft>(() => ({
    id: closureId,
    timSerpo: initialClosure?.timSerpo ?? '',
    area: initialClosure?.area ?? '',
    location: initialClosure?.location ?? '',
    coordinate: initialClosure?.coordinate ?? '',
    sideA: initialClosure?.sideA ?? '',
    sideB: initialClosure?.sideB ?? '',
    activeCoreCount: initialClosure?.activeCoreCount ?? 6,
    validationStatus: initialClosure?.validationStatus,
  }));

  const [manualTimSerpoMode, setManualTimSerpoMode] = useState<boolean>(() => {
    const initialTim = (initialClosure?.timSerpo ?? '').trim();
    if (!initialTim) return false;
    return !directory.timSerpoList.some((t) => t.toLowerCase() === initialTim.toLowerCase());
  });

  const [manualAreaMode, setManualAreaMode] = useState<boolean>(() => {
    const initialArea = (initialClosure?.area ?? '').trim();
    if (!initialArea) return false;
    return !directory.allAreas.some((a) => a.toLowerCase() === initialArea.toLowerCase());
  });

  const areaOptions = useMemo(
    () => getAreaOptionsForTimSerpo(directory, draft.timSerpo || ''),
    [directory, draft.timSerpo],
  );

  const [cores, setCores] = useState<CoreConnectionRecord[]>(() =>
    initialCores && initialCores.length > 0
      ? syncCoreRows(
          initialCores,
          initialClosure?.activeCoreCount ?? initialCores.length,
          closureId,
          ownerId,
        )
      : syncCoreRows([], 6, closureId, ownerId),
  );

  const [locationPhoto, setLocationPhoto] = useState<LocationPhotoAttachment | null>(
    initialLocationPhoto ?? null,
  );
  const [errors, setErrors] = useState<ClosureValidationErrors>({});
  const [previewTab, setPreviewTab] = useState<'spreadsheet' | 'text'>('spreadsheet');
  const [saving, setSaving] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [highlightedCore, setHighlightedCore] = useState<number | null>(null);
  const [savedStatus, setSavedStatus] = useState<ClosureValidationStatus | undefined>(
    initialClosure?.validationStatus,
  );
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
    allowNeedsReviewDraft?: boolean;
  } | null>(null);

  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialClosure) {
      setHasBeenPersisted(true);
      const nextTim = initialClosure.timSerpo ?? '';
      setDraft({
        id: initialClosure.id,
        timSerpo: nextTim,
        area: initialClosure.area,
        location: initialClosure.location,
        coordinate: initialClosure.coordinate,
        sideA: initialClosure.sideA,
        sideB: initialClosure.sideB,
        activeCoreCount: initialClosure.activeCoreCount,
        validationStatus: initialClosure.validationStatus,
      });
      setManualTimSerpoMode(
        Boolean(nextTim.trim()) &&
          !directory.timSerpoList.some((t) => t.toLowerCase() === nextTim.trim().toLowerCase()),
      );
      setManualAreaMode(
        Boolean(initialClosure.area.trim()) &&
          !directory.allAreas.some(
            (a) => a.toLowerCase() === initialClosure.area.trim().toLowerCase(),
          ),
      );
      setSavedStatus(initialClosure.validationStatus);
      if (initialCores) {
        setCores(
          syncCoreRows(initialCores, initialClosure.activeCoreCount, initialClosure.id, ownerId),
        );
      }
      setLocationPhoto(initialLocationPhoto ?? null);
    }
  }, [initialClosure, initialCores, initialLocationPhoto, ownerId, directory]);

  const txValidation = useMemo(
    () =>
      validateTxPowerLogic(
        {
          area: draft.area,
          location: draft.location,
          sideA: draft.sideA,
          sideB: draft.sideB,
        },
        cores,
      ),
    [draft.area, draft.location, draft.sideA, draft.sideB, cores],
  );

  const handleCoreCountChange = (rawValue: string) => {
    const parsed = parseInt(rawValue, 10);
    const numeric = Number.isNaN(parsed) ? 0 : parsed;
    setDraft((prev) => ({ ...prev, activeCoreCount: numeric }));

    if (numeric >= LIMITS.MIN_CORES && numeric <= LIMITS.MAX_CORES) {
      setCores((prev) => syncCoreRows(prev, numeric, closureId, ownerId));
      setErrors((prev) => ({ ...prev, activeCoreCount: undefined }));
    }
  };

  const updateCoreField = <K extends keyof CoreConnectionRecord>(
    coreNumber: number,
    field: K,
    value: CoreConnectionRecord[K],
  ) => {
    setSaveMessage(null);
    setCores((prev) =>
      prev.map((row) =>
        row.coreNumber === coreNumber
          ? {
              ...row,
              [field]: value,
              updatedAt: new Date().toISOString(),
            }
          : row,
      ),
    );
  };

  const toggleCoreTxSide = (coreNumber: number, side: 'A' | 'B') => {
    setSaveMessage(null);
    setCores((prev) =>
      prev.map((row) => {
        if (row.coreNumber !== coreNumber) return row;
        const current = getConnectionIndicators(row.connectionType);
        const nextSideA = side === 'A' ? !current.sideA : current.sideA;
        const nextSideB = side === 'B' ? !current.sideB : current.sideB;
        return {
          ...row,
          connectionType: indicatorsToConnectionType(nextSideA, nextSideB),
          updatedAt: new Date().toISOString(),
        };
      }),
    );
  };

  const handleServicePresetSelect = (coreNumber: number, preset: string) => {
    if (preset === 'CUSTOM') {
      updateCoreField(coreNumber, 'serviceDescription', '');
      return;
    }
    updateCoreField(coreNumber, 'serviceDescription', preset);
  };

  const handleFocusCoreRow = (coreNumber: number) => {
    setHighlightedCore(coreNumber);
    const rowEl = document.getElementById(`core-row-${coreNumber}`);
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusTarget =
        rowEl.querySelector<HTMLElement>(`[data-testid="core-${coreNumber}-service-input"]`) ??
        rowEl.querySelector<HTMLElement>('select, input, button');
      focusTarget?.focus({ preventScroll: true });
    }
    setTimeout(() => {
      setHighlightedCore((prev) => (prev === coreNumber ? null : prev));
    }, 3000);
  };

  const persistClosure = async (targetStatus: ClosureValidationStatus) => {
    setSaving(true);
    try {
      const normalizedCores = syncCoreRows(cores, draft.activeCoreCount, closureId, ownerId);
      const isUpdateSave = hasBeenPersisted;
      const canonicalTimSerpo = resolveCanonicalName(
        normalizeTimSerpoName(draft.timSerpo || ''),
        directory.timSerpoList,
      );
      const canonicalArea = resolveCanonicalName(
        normalizeAreaName(draft.area),
        directory.allAreas,
      );

      await onSave(
        {
          id: closureId,
          ...(canonicalTimSerpo || isUpdateSave ? { timSerpo: canonicalTimSerpo } : {}),
          area: canonicalArea,
          location: draft.location.trim(),
          coordinate: draft.coordinate.trim(),
          sideA: draft.sideA.trim(),
          sideB: draft.sideB.trim(),
          activeCoreCount: draft.activeCoreCount,
          validationStatus: targetStatus,
        },
        normalizedCores,
        isUpdateSave,
        locationPhoto,
      );
      setHasBeenPersisted(true);
      setSavedStatus(targetStatus);
      setDraft((prev) => ({
        ...prev,
        timSerpo: canonicalTimSerpo,
        area: canonicalArea,
        validationStatus: targetStatus,
      }));

      if (targetStatus === 'VALID') {
        setSaveMessage({
          type: 'success',
          text: isUpdateSave
            ? 'Konfigurasi TX valid. Perubahan dokumentasi closure berhasil diperbarui.'
            : 'Konfigurasi TX valid. Dokumentasi closure baru berhasil disimpan.',
        });
      } else if (targetStatus === 'NEEDS REVIEW') {
        setSaveMessage({
          type: 'warning',
          text: 'Draft disimpan dengan status NEEDS REVIEW. Perbaiki kesalahan TX di bawah sebelum menandainya VALID.',
        });
      } else {
        setSaveMessage({
          type: 'warning',
          text: 'Data TX belum lengkap. Dokumentasi disimpan dengan status INCOMPLETE — periksa kembali arah transmisi.',
        });
      }
    } catch (err) {
      setSaveMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan dokumentasi closure.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);

    const validation = validateClosureForm(draft);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSaveMessage({
        type: 'error',
        text: 'Mohon lengkapi kolom wajib informasi closure sebelum menyimpan dokumentasi.',
      });
      return;
    }

    if (txValidation.status === 'ERROR') {
      setSaveMessage({
        type: 'error',
        text: 'TX DOUBLE / KELIRU. Coba cek ulang data. Data dengan status ERROR tidak boleh disimpan sebagai data tervalidasi — perbaiki kesalahan atau simpan sementara sebagai draft NEEDS REVIEW.',
        allowNeedsReviewDraft: true,
      });
      notificationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    await persistClosure(txValidation.status);
  };

  const handleSaveAsNeedsReviewDraft = async () => {
    setSaveMessage(null);
    const validation = validateClosureForm(draft);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSaveMessage({
        type: 'error',
        text: 'Mohon lengkapi kolom wajib informasi closure (Area, Lokasi, Side A, Side B) sebelum menyimpan draft.',
      });
      return;
    }
    await persistClosure('NEEDS REVIEW');
  };

  const handleOpenTelegramShare = () => {
    const validation = validateClosureForm(draft);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setSaveMessage({
        type: 'error',
        text: 'Mohon lengkapi kolom wajib closure sebelum membagikan ke Telegram.',
      });
      return;
    }
    setShareModalOpen(true);
  };

  const activeBadgeStatus: ClosureValidationStatus =
    savedStatus === 'NEEDS REVIEW' && txValidation.status !== 'VALID'
      ? 'NEEDS REVIEW'
      : txValidation.status;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Kembali"
              className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {isEditing ? 'Edit Dokumentasi Closure' : 'Buat Closure Baru'}
              </h1>
              <ValidationStatusBadge status={activeBadgeStatus} />
            </div>
            <p className="text-sm text-slate-600 mt-0.5">
              Input data lokasi closure, pemetaan tube/core 12 warna standar FO, dan validasi logika TX / RX / Power.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenTelegramShare}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Share ke Telegram
          </button>

          {txValidation.status === 'ERROR' && (
            <button
              type="button"
              onClick={handleSaveAsNeedsReviewDraft}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-orange-900 bg-orange-50 border border-orange-300 hover:bg-orange-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <AlertOctagon className="w-4 h-4" />
              Simpan Draft (NEEDS REVIEW)
            </button>
          )}

          <button
            type="submit"
            form="closure-editor-form"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving
              ? 'Menyimpan...'
              : hasBeenPersisted
                ? 'Perbarui Dokumentasi'
                : 'Simpan Dokumentasi'}
          </button>
        </div>
      </div>

      {saveMessage && (
        <div
          role={saveMessage.type === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm font-medium rounded-lg border ${
            saveMessage.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-900'
              : saveMessage.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {saveMessage.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
            )}
            <span>{saveMessage.text}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {saveMessage.allowNeedsReviewDraft && (
              <button
                type="button"
                onClick={handleSaveAsNeedsReviewDraft}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-orange-900 bg-white border border-orange-300 hover:bg-orange-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Simpan Draft (NEEDS REVIEW)
              </button>
            )}
            {saveMessage.type !== 'error' && (
              <button
                type="button"
                onClick={handleOpenTelegramShare}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Kirim ke Telegram Sekarang
              </button>
            )}
          </div>
        </div>
      )}

      {/* Closure Metadata Form */}
      <form
        id="closure-editor-form"
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">1. Informasi Closure & Rute</h2>
          <span className="text-xs font-mono text-slate-500 tabular-nums">ID: {closureId}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor={manualTimSerpoMode ? 'closure-tim-serpo' : 'closure-tim-serpo-select'} className="block text-xs font-semibold text-slate-700">
                TIM SERPO
              </label>
              {manualTimSerpoMode && directory.timSerpoList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setManualTimSerpoMode(false)}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Pilih dari daftar
                </button>
              )}
            </div>
            {!manualTimSerpoMode ? (
              <select
                id="closure-tim-serpo-select"
                value={
                  directory.timSerpoList.find(
                    (t) => t.toLowerCase() === (draft.timSerpo || '').trim().toLowerCase(),
                  ) || ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__NEW_TIM_SERPO__') {
                    setManualTimSerpoMode(true);
                    setDraft((prev) => ({ ...prev, timSerpo: '' }));
                    setErrors((prev) => ({ ...prev, timSerpo: undefined }));
                    return;
                  }
                  setDraft((prev) => ({ ...prev, timSerpo: val }));
                  setErrors((prev) => ({ ...prev, timSerpo: undefined }));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">-- Pilih Tim Serpo (Opsional) --</option>
                {directory.timSerpoList.map((tim) => (
                  <option key={tim} value={tim}>
                    {tim}
                  </option>
                ))}
                <option value="__NEW_TIM_SERPO__">+ Tambah Tim Serpo Baru (Manual)</option>
              </select>
            ) : (
              <input
                id="closure-tim-serpo"
                type="text"
                value={draft.timSerpo ?? ''}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, timSerpo: e.target.value }));
                  setErrors((prev) => ({ ...prev, timSerpo: undefined }));
                }}
                placeholder="Contoh: Ketapang"
                maxLength={LIMITS.TIM_SERPO_MAX}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            )}
            {errors.timSerpo && <p className="mt-1 text-xs text-red-600">{errors.timSerpo}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor={manualAreaMode ? 'closure-area' : 'closure-area-select'}
                className="block text-xs font-semibold text-slate-700"
              >
                Area / Ruas Kabel <span className="text-red-600">*</span>
              </label>
              {manualAreaMode && directory.allAreas.length > 0 && (
                <button
                  type="button"
                  onClick={() => setManualAreaMode(false)}
                  className="text-[11px] font-semibold text-blue-700 hover:underline"
                >
                  Pilih Area tersimpan
                </button>
              )}
            </div>
            {!manualAreaMode && directory.allAreas.length > 0 ? (
              <select
                id="closure-area-select"
                value={
                  directory.allAreas.find(
                    (a) => a.toLowerCase() === draft.area.trim().toLowerCase(),
                  ) || ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__NEW_AREA__') {
                    setManualAreaMode(true);
                    setDraft((prev) => ({ ...prev, area: '' }));
                    setErrors((prev) => ({ ...prev, area: undefined }));
                    return;
                  }
                  const suggested = deriveSidesFromArea(val);
                  setDraft((prev) => ({
                    ...prev,
                    area: val,
                    sideA: !prev.sideA.trim() && suggested ? suggested.sideA : prev.sideA,
                    sideB: !prev.sideB.trim() && suggested ? suggested.sideB : prev.sideB,
                  }));
                  setErrors((prev) => ({
                    ...prev,
                    area: undefined,
                    ...(suggested ? { sideA: undefined, sideB: undefined } : {}),
                  }));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">-- Pilih Area Tersimpan --</option>
                {areaOptions.primaryAreas.length > 0 && (
                  <optgroup
                    label={
                      draft.timSerpo?.trim()
                        ? `Area Tim Serpo: ${draft.timSerpo.trim()}`
                        : 'Area Tersimpan'
                    }
                  >
                    {areaOptions.primaryAreas.map((areaName) => (
                      <option key={areaName} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </optgroup>
                )}
                {areaOptions.otherAreas.length > 0 && (
                  <optgroup label="Area Lainnya">
                    {areaOptions.otherAreas.map((areaName) => (
                      <option key={areaName} value={areaName}>
                        {areaName}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__NEW_AREA__">+ Buat Area Baru (Ketik Manual)</option>
              </select>
            ) : (
              <input
                id="closure-area"
                type="text"
                value={draft.area}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, area: e.target.value }));
                  setErrors((prev) => ({ ...prev, area: undefined }));
                }}
                placeholder="Contoh: Pesaguan - Kendawangan"
                maxLength={LIMITS.AREA_MAX}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            )}
            {errors.area && <p className="mt-1 text-xs text-red-600">{errors.area}</p>}
          </div>

          <div>
            <label htmlFor="closure-location" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lokasi / Titik KM (Manual) <span className="text-red-600">*</span>
            </label>
            <input
              id="closure-location"
              type="text"
              value={draft.location}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, location: e.target.value }));
                setErrors((prev) => ({ ...prev, location: undefined }));
              }}
              placeholder="Contoh: KM 12.54 Dari Pesaguan"
              maxLength={LIMITS.LOCATION_MAX}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {errors.location && <p className="mt-1 text-xs text-red-600">{errors.location}</p>}
          </div>

          <div>
            <label htmlFor="closure-coordinate" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Koordinat / Tikor (Opsional)
            </label>
            <input
              id="closure-coordinate"
              type="text"
              value={draft.coordinate}
              onChange={(e) => setDraft((prev) => ({ ...prev, coordinate: e.target.value }))}
              placeholder="Kosongkan jika belum ada (-1.1234, 110.5678)"
              maxLength={LIMITS.COORDINATE_MAX}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {errors.coordinate && <p className="mt-1 text-xs text-red-600">{errors.coordinate}</p>}
          </div>

          <div>
            <label htmlFor="closure-side-a" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Side A <span className="text-red-600">*</span>
            </label>
            <input
              id="closure-side-a"
              type="text"
              value={draft.sideA}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, sideA: e.target.value }));
                setErrors((prev) => ({ ...prev, sideA: undefined }));
              }}
              placeholder="Contoh: SIDUK"
              maxLength={LIMITS.SIDE_MAX}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {errors.sideA && <p className="mt-1 text-xs text-red-600">{errors.sideA}</p>}
          </div>

          <div>
            <label htmlFor="closure-side-b" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Side B <span className="text-red-600">*</span>
            </label>
            <input
              id="closure-side-b"
              type="text"
              value={draft.sideB}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, sideB: e.target.value }));
                setErrors((prev) => ({ ...prev, sideB: undefined }));
              }}
              placeholder="Contoh: N SANDAI"
              maxLength={LIMITS.SIDE_MAX}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {errors.sideB && <p className="mt-1 text-xs text-red-600">{errors.sideB}</p>}
          </div>

          <div>
            <label htmlFor="closure-core-count" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jumlah Core Aktif (1–288) <span className="text-red-600">*</span>
            </label>
            <input
              id="closure-core-count"
              type="number"
              min={LIMITS.MIN_CORES}
              max={LIMITS.MAX_CORES}
              value={draft.activeCoreCount || ''}
              onChange={(e) => handleCoreCountChange(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {errors.activeCoreCount && (
              <p className="mt-1 text-xs text-red-600">{errors.activeCoreCount}</p>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <LocationPhotoField
            closureId={closureId}
            ownerId={ownerId}
            areaLabel={draft.area}
            value={locationPhoto}
            onChange={setLocationPhoto}
          />
        </div>
      </form>

      {/* Notification Engine Panel */}
      <div ref={notificationRef}>
        <ValidationNotificationPanel
          validation={txValidation}
          savedStatus={savedStatus}
          sideALabel={draft.sideA}
          sideBLabel={draft.sideB}
          onFocusCoreRow={handleFocusCoreRow}
        />
      </div>

      {/* Dynamic Core Connection Input Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. Tabel Koneksi Core Aktif ({cores.length} Core)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Klik indikator TX Site A / TX Site B atau pilih arah transmisi. Untuk DWDM, METRO, dan XL, isi ID Jalur agar pasangan 2 core tervalidasi per jalur.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full min-w-[960px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white text-left">
                <th className="py-2.5 px-2 font-semibold w-10 text-center">Core</th>
                <th className="py-2.5 px-2 font-semibold w-[108px]">Arah TX</th>
                <th className="py-2.5 px-1.5 font-semibold w-14 text-center">TX Site A</th>
                <th className="py-2.5 px-1.5 font-semibold w-[104px]">Tube A</th>
                <th className="py-2.5 px-1.5 font-semibold w-[104px]">Core A</th>
                <th className="py-2.5 px-1.5 font-semibold w-[104px]">Core B</th>
                <th className="py-2.5 px-1.5 font-semibold w-[104px]">Tube B</th>
                <th className="py-2.5 px-1.5 font-semibold w-14 text-center">TX Site B</th>
                <th className="py-2.5 px-2 font-semibold min-w-[180px]">Keterangan Layanan</th>
                <th className="py-2.5 px-2 font-semibold w-[116px]">ID Jalur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {cores.map((core) => {
                const indicators = getConnectionIndicators(core.connectionType);
                const rowSeverity = txValidation.coreSeverityMap[core.coreNumber];
                const classified = classifyServiceKind(core.serviceDescription);
                const presetValue = (SERVICE_PRESETS as readonly string[]).includes(
                  core.serviceDescription.trim().toUpperCase(),
                )
                  ? core.serviceDescription.trim().toUpperCase()
                  : core.serviceDescription.trim()
                    ? 'CUSTOM'
                    : '';

                const rowHighlight =
                  highlightedCore === core.coreNumber
                    ? 'bg-blue-50 ring-2 ring-inset ring-blue-600'
                    : rowSeverity === 'ERROR'
                      ? 'bg-red-50/50 hover:bg-red-50/80'
                      : rowSeverity === 'WARNING'
                        ? 'bg-amber-50/40 hover:bg-amber-50/70'
                        : 'hover:bg-slate-50/70';

                return (
                  <tr
                    key={core.coreNumber}
                    id={`core-row-${core.coreNumber}`}
                    className={rowHighlight}
                  >
                    <td className="py-2 px-1.5 text-center font-mono font-bold text-slate-900 tabular-nums">
                      <div className="flex flex-col items-center gap-0.5">
                        <span>{core.coreNumber}</span>
                        {rowSeverity && (
                          <span
                            className={`text-[9px] font-bold uppercase ${
                              rowSeverity === 'ERROR' ? 'text-red-700' : 'text-amber-700'
                            }`}
                          >
                            {rowSeverity === 'ERROR' ? 'ERR' : 'WARN'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-1.5">
                      <select
                        aria-label={`Tipe Koneksi Core ${core.coreNumber}`}
                        title={describeTxDirection(core.connectionType, draft.sideA || 'Site A', draft.sideB || 'Site B')}
                        value={core.connectionType}
                        onChange={(e) =>
                          updateCoreField(
                            core.coreNumber,
                            'connectionType',
                            e.target.value as ConnectionType,
                          )
                        }
                        className="w-full px-1.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="NONE">Belum Diisi</option>
                        <option value="TX">TX Site A</option>
                        <option value="RX">TX Site B</option>
                        <option value="MIDI">MIDI A&amp;B</option>
                      </select>
                    </td>
                    <td className="py-2 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => toggleCoreTxSide(core.coreNumber, 'A')}
                        aria-pressed={indicators.sideA}
                        aria-label={`Toggle TX Site A Core ${core.coreNumber}`}
                        data-testid={`core-${core.coreNumber}-tx-a-btn`}
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-md border transition-colors ${
                          indicators.sideA
                            ? 'bg-green-50 border-green-300 hover:bg-green-100'
                            : 'bg-white border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {indicators.sideA ? (
                          <span
                            title="TX Site A Aktif (TX A → RX B)"
                            data-testid={`core-${core.coreNumber}-ind-a`}
                            className="inline-block w-3.5 h-3.5 rounded-full bg-green-600 border border-green-900"
                          />
                        ) : (
                          <span className="text-slate-300 text-xs" aria-hidden="true">
                            —
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-1.5">
                      <FoColorSelector
                        value={core.tubeA}
                        onChange={(color: FOColor) =>
                          updateCoreField(core.coreNumber, 'tubeA', color)
                        }
                        ariaLabel={`Tube A Core ${core.coreNumber}`}
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <FoColorSelector
                        value={core.coreA}
                        onChange={(color: FOColor) =>
                          updateCoreField(core.coreNumber, 'coreA', color)
                        }
                        ariaLabel={`Core A Core ${core.coreNumber}`}
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <FoColorSelector
                        value={core.coreB}
                        onChange={(color: FOColor) =>
                          updateCoreField(core.coreNumber, 'coreB', color)
                        }
                        ariaLabel={`Core B Core ${core.coreNumber}`}
                      />
                    </td>
                    <td className="py-2 px-1.5">
                      <FoColorSelector
                        value={core.tubeB}
                        onChange={(color: FOColor) =>
                          updateCoreField(core.coreNumber, 'tubeB', color)
                        }
                        ariaLabel={`Tube B Core ${core.coreNumber}`}
                      />
                    </td>
                    <td className="py-2 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => toggleCoreTxSide(core.coreNumber, 'B')}
                        aria-pressed={indicators.sideB}
                        aria-label={`Toggle TX Site B Core ${core.coreNumber}`}
                        data-testid={`core-${core.coreNumber}-tx-b-btn`}
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-md border transition-colors ${
                          indicators.sideB
                            ? 'bg-green-50 border-green-300 hover:bg-green-100'
                            : 'bg-white border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {indicators.sideB ? (
                          <span
                            title="TX Site B Aktif (TX B → RX A)"
                            data-testid={`core-${core.coreNumber}-ind-b`}
                            className="inline-block w-3.5 h-3.5 rounded-full bg-green-600 border border-green-900"
                          />
                        ) : (
                          <span className="text-slate-300 text-xs" aria-hidden="true">
                            —
                          </span>
                        )}
                      </button>
                    </td>
                    <td className="py-2 px-1.5">
                      <div className="flex items-center gap-1">
                        <select
                          aria-label={`Pilih Layanan Core ${core.coreNumber}`}
                          value={presetValue}
                          onChange={(e) =>
                            handleServicePresetSelect(core.coreNumber, e.target.value)
                          }
                          className="w-[82px] shrink-0 px-1.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="">Pilih...</option>
                          <option value="DWDM">DWDM</option>
                          <option value="METRO">METRO</option>
                          <option value="XL">XL</option>
                          <option value="MIDI">MIDI</option>
                          <option value="CUSTOM">Lainnya</option>
                        </select>
                        <input
                          type="text"
                          data-testid={`core-${core.coreNumber}-service-input`}
                          aria-label={`Keterangan Layanan Core ${core.coreNumber}`}
                          value={core.serviceDescription}
                          onChange={(e) =>
                            updateCoreField(
                              core.coreNumber,
                              'serviceDescription',
                              e.target.value,
                            )
                          }
                          placeholder="DWDM/MIDI"
                          maxLength={LIMITS.SERVICE_MAX}
                          className="w-full min-w-[90px] px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </td>
                    <td className="py-2 px-1.5">
                      <input
                        type="text"
                        aria-label={`ID Jalur Layanan Core ${core.coreNumber}`}
                        data-testid={`core-${core.coreNumber}-pair-input`}
                        value={core.servicePairId ?? ''}
                        onChange={(e) =>
                          updateCoreField(
                            core.coreNumber,
                            'servicePairId',
                            e.target.value,
                          )
                        }
                        placeholder={
                          classified.kind === 'PAIRED'
                            ? `${classified.pairedName}-1`
                            : classified.kind === 'MIDI'
                              ? 'Opsional'
                              : 'JALUR-1'
                        }
                        maxLength={LIMITS.SERVICE_PAIR_ID_MAX}
                        className={`w-full px-2 py-1.5 text-xs font-mono border rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                          classified.kind === 'PAIRED' && !(core.servicePairId || '').trim()
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-slate-300'
                        }`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Output Generators */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            3. Generator Dokumentasi Otomatis
          </h2>

          <div
            role="tablist"
            aria-label="Mode Pratinjau Dokumentasi"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === 'spreadsheet'}
              onClick={() => setPreviewTab('spreadsheet')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                previewTab === 'spreadsheet'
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
              aria-selected={previewTab === 'text'}
              onClick={() => setPreviewTab('text')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                previewTab === 'text'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Laporan Teks Teknis
            </button>
          </div>
        </div>

        {previewTab === 'spreadsheet' ? (
          <SpliceSpreadsheetPreview
            closure={{
              timSerpo: (draft.timSerpo || '').trim(),
              area: draft.area,
              location: draft.location,
              coordinate: draft.coordinate,
              sideA: draft.sideA,
              sideB: draft.sideB,
            }}
            cores={cores}
          />
        ) : (
          <TextReportViewer
            closure={{
              timSerpo: (draft.timSerpo || '').trim(),
              area: draft.area,
              location: draft.location,
              coordinate: draft.coordinate,
              sideA: draft.sideA,
              sideB: draft.sideB,
            }}
            cores={cores}
          />
        )}
      </section>

      <TelegramShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        ownerId={ownerId}
        closure={{
          timSerpo: (draft.timSerpo || '').trim(),
          area: draft.area.trim(),
          location: draft.location.trim(),
          coordinate: draft.coordinate.trim(),
          sideA: draft.sideA.trim(),
          sideB: draft.sideB.trim(),
        }}
        cores={cores}
        locationPhoto={locationPhoto}
        defaultChatId={defaultTelegramChatId}
        isAutostartMode={isAutostartMode}
        onSaveDefaultChatId={onSaveDefaultTelegramChatId}
      />
    </div>
  );
};
