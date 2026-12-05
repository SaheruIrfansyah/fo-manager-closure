import type {
  BackupClosureEntry,
  BackupPayload,
  ClosureDraft,
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from '../types/closure';
import { getDefaultFoColorByIndex, isValidFoColorName } from './foColors';
import {
  LOCATION_PHOTO_DOC_ID,
  MAX_FILENAME_LENGTH,
  validateLocationAttachmentData,
} from './imageUpload';

export const LIMITS = {
  ID_MAX: 64,
  TIM_SERPO_MAX: 80,
  AREA_MAX: 120,
  LOCATION_MAX: 200,
  COORDINATE_MAX: 100,
  SIDE_MAX: 80,
  SERVICE_MAX: 200,
  SERVICE_PAIR_ID_MAX: 80,
  MIN_CORES: 1,
  MAX_CORES: 288,
} as const;

export interface ClosureValidationErrors {
  timSerpo?: string;
  area?: string;
  location?: string;
  coordinate?: string;
  sideA?: string;
  sideB?: string;
  activeCoreCount?: string;
}

export function generateSafeId(prefix = 'cl'): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, LIMITS.ID_MAX);
}

export function isValidEntityId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= LIMITS.ID_MAX && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function validateClosureForm(draft: ClosureDraft): ClosureValidationErrors {
  const errors: ClosureValidationErrors = {};

  const timSerpo = (draft.timSerpo || '').trim();
  if (timSerpo.length > LIMITS.TIM_SERPO_MAX) {
    errors.timSerpo = `Tim Serpo maksimal ${LIMITS.TIM_SERPO_MAX} karakter.`;
  }

  const area = draft.area.trim();
  if (!area) {
    errors.area = 'Nama area wajib diisi.';
  } else if (area.length > LIMITS.AREA_MAX) {
    errors.area = `Nama area maksimal ${LIMITS.AREA_MAX} karakter.`;
  }

  const location = draft.location.trim();
  if (!location) {
    errors.location = 'Lokasi / titik KM wajib diisi.';
  } else if (location.length > LIMITS.LOCATION_MAX) {
    errors.location = `Lokasi maksimal ${LIMITS.LOCATION_MAX} karakter.`;
  }

  if (draft.coordinate.trim().length > LIMITS.COORDINATE_MAX) {
    errors.coordinate = `Koordinat maksimal ${LIMITS.COORDINATE_MAX} karakter.`;
  }

  const sideA = draft.sideA.trim();
  if (!sideA) {
    errors.sideA = 'Nama Side A wajib diisi.';
  } else if (sideA.length > LIMITS.SIDE_MAX) {
    errors.sideA = `Side A maksimal ${LIMITS.SIDE_MAX} karakter.`;
  }

  const sideB = draft.sideB.trim();
  if (!sideB) {
    errors.sideB = 'Nama Side B wajib diisi.';
  } else if (sideB.length > LIMITS.SIDE_MAX) {
    errors.sideB = `Side B maksimal ${LIMITS.SIDE_MAX} karakter.`;
  }

  if (
    !Number.isInteger(draft.activeCoreCount) ||
    draft.activeCoreCount < LIMITS.MIN_CORES ||
    draft.activeCoreCount > LIMITS.MAX_CORES
  ) {
    errors.activeCoreCount = `Jumlah core aktif harus bilangan bulat ${LIMITS.MIN_CORES}–${LIMITS.MAX_CORES}.`;
  }

  return errors;
}

export function syncCoreRows(
  existingCores: readonly CoreConnectionRecord[],
  targetCount: number,
  closureId: string,
  ownerId: string,
): CoreConnectionRecord[] {
  const safeCount = Math.max(LIMITS.MIN_CORES, Math.min(LIMITS.MAX_CORES, Math.floor(targetCount || 1)));
  const byNumber = new Map<number, CoreConnectionRecord>();
  for (const row of existingCores) {
    byNumber.set(row.coreNumber, row);
  }

  const nowIso = new Date().toISOString();
  const result: CoreConnectionRecord[] = [];

  for (let i = 1; i <= safeCount; i++) {
    const existing = byNumber.get(i);
    if (existing) {
      result.push({
        ...existing,
        id: existing.id || `core_${i}`,
        closureId,
        ownerId,
        servicePairId: existing.servicePairId ?? '',
      });
    } else {
      const tubeColor = getDefaultFoColorByIndex(Math.floor((i - 1) / 12));
      const coreColor = getDefaultFoColorByIndex(i - 1);
      result.push({
        id: `core_${i}`,
        closureId,
        ownerId,
        coreNumber: i,
        connectionType: 'NONE',
        tubeA: tubeColor,
        coreA: coreColor,
        tubeB: tubeColor,
        coreB: coreColor,
        serviceDescription: '',
        servicePairId: '',
        updatedAt: nowIso,
      });
    }
  }

  return result;
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'fo-closure'
  );
}

export interface ParsedBackupResult {
  valid: boolean;
  error?: string;
  entries: BackupClosureEntry[];
}

export function parseBackupJson(rawText: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: 'File JSON tidak valid atau rusak.', entries: [] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Format backup JSON tidak dikenali.', entries: [] };
  }

  const payload = parsed as Partial<BackupPayload>;
  if (!Array.isArray(payload.records)) {
    return { valid: false, error: 'Properti "records" tidak ditemukan dalam file backup.', entries: [] };
  }

  const sanitized: BackupClosureEntry[] = [];

  for (let idx = 0; idx < payload.records.length; idx++) {
    const item = payload.records[idx] as Partial<BackupClosureEntry> | undefined;
    if (!item || !item.closure || !Array.isArray(item.cores)) {
      return {
        valid: false,
        error: `Struktur record ke-${idx + 1} tidak lengkap.`,
        entries: [],
      };
    }

    const c = item.closure;
    if (
      typeof c.id !== 'string' ||
      !isValidEntityId(c.id) ||
      typeof c.area !== 'string' ||
      !c.area.trim() ||
      typeof c.location !== 'string' ||
      !c.location.trim() ||
      typeof c.sideA !== 'string' ||
      !c.sideA.trim() ||
      typeof c.sideB !== 'string' ||
      !c.sideB.trim()
    ) {
      return {
        valid: false,
        error: `Data closure pada record ke-${idx + 1} tidak memenuhi validasi.`,
        entries: [],
      };
    }

    const cores: CoreConnectionRecord[] = [];
    for (const core of item.cores) {
      if (
        !core ||
        typeof core.coreNumber !== 'number' ||
        !Number.isInteger(core.coreNumber) ||
        core.coreNumber < 1 ||
        core.coreNumber > LIMITS.MAX_CORES ||
        !['NONE', 'TX', 'RX', 'MIDI'].includes(core.connectionType) ||
        !isValidFoColorName(core.tubeA) ||
        !isValidFoColorName(core.coreA) ||
        !isValidFoColorName(core.tubeB) ||
        !isValidFoColorName(core.coreB)
      ) {
        return {
          valid: false,
          error: `Data core pada closure "${c.area}" mengandung warna atau tipe koneksi tidak valid.`,
          entries: [],
        };
      }

      cores.push({
        id: isValidEntityId(core.id) ? core.id : `core_${core.coreNumber}`,
        closureId: c.id,
        ownerId: c.ownerId || '',
        coreNumber: core.coreNumber,
        connectionType: core.connectionType,
        tubeA: core.tubeA,
        coreA: core.coreA,
        tubeB: core.tubeB,
        coreB: core.coreB,
        serviceDescription: String(core.serviceDescription ?? '').slice(0, LIMITS.SERVICE_MAX),
        servicePairId: String(core.servicePairId ?? '').trim().slice(0, LIMITS.SERVICE_PAIR_ID_MAX),
        updatedAt: typeof core.updatedAt === 'string' ? core.updatedAt : new Date().toISOString(),
      });
    }

    let locationPhoto: LocationPhotoAttachment | null = null;
    if (item.locationPhoto != null) {
      if (!validateLocationAttachmentData(item.locationPhoto)) {
        return {
          valid: false,
          error: `Lampiran foto lokasi pada closure "${c.area}" tidak valid atau melebihi batas ukuran.`,
          entries: [],
        };
      }
      locationPhoto = {
        id: LOCATION_PHOTO_DOC_ID,
        closureId: c.id,
        ownerId: c.ownerId || '',
        fileName: item.locationPhoto.fileName.trim().slice(0, MAX_FILENAME_LENGTH),
        mimeType: item.locationPhoto.mimeType,
        dataUrl: item.locationPhoto.dataUrl,
        sizeBytes: item.locationPhoto.sizeBytes,
        updatedAt:
          typeof item.locationPhoto.updatedAt === 'string'
            ? item.locationPhoto.updatedAt
            : new Date().toISOString(),
      };
    }

    const validStatuses = ['VALID', 'INCOMPLETE', 'ERROR', 'NEEDS REVIEW'] as const;
    const rawStatus = c.validationStatus;
    const validationStatus =
      typeof rawStatus === 'string' &&
      (validStatuses as readonly string[]).includes(rawStatus)
        ? (rawStatus as ClosureRecord['validationStatus'])
        : undefined;

    const timSerpoClean = typeof c.timSerpo === 'string' ? c.timSerpo.trim().slice(0, LIMITS.TIM_SERPO_MAX) : '';

    sanitized.push({
      closure: {
        id: c.id,
        ownerId: c.ownerId || '',
        ...(timSerpoClean ? { timSerpo: timSerpoClean } : {}),
        area: c.area.trim().slice(0, LIMITS.AREA_MAX),
        location: c.location.trim().slice(0, LIMITS.LOCATION_MAX),
        coordinate: String(c.coordinate ?? '').trim().slice(0, LIMITS.COORDINATE_MAX),
        sideA: c.sideA.trim().slice(0, LIMITS.SIDE_MAX),
        sideB: c.sideB.trim().slice(0, LIMITS.SIDE_MAX),
        activeCoreCount: cores.length > 0 ? cores.length : Math.max(1, Math.min(LIMITS.MAX_CORES, Number(c.activeCoreCount) || 1)),
        ...(validationStatus ? { validationStatus } : {}),
        createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
        updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
      },
      cores,
      locationPhoto,
    });
  }

  return { valid: true, entries: sanitized };
}

export interface ImportConflictSummary {
  newEntries: BackupClosureEntry[];
  conflictingEntries: BackupClosureEntry[];
}

export function detectImportConflicts(
  existingClosures: readonly ClosureRecord[],
  importedEntries: readonly BackupClosureEntry[],
): ImportConflictSummary {
  const existingIds = new Set(existingClosures.map((c) => c.id));
  const newEntries: BackupClosureEntry[] = [];
  const conflictingEntries: BackupClosureEntry[] = [];

  for (const entry of importedEntries) {
    if (existingIds.has(entry.closure.id)) {
      conflictingEntries.push(entry);
    } else {
      newEntries.push(entry);
    }
  }

  return { newEntries, conflictingEntries };
}
