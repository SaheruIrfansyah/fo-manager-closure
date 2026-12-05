import type {
  ClosureRecord,
  ClosureValidationStatus,
  CoreConnectionRecord,
} from '../types/closure';
import { getConnectionIndicators } from './foColors';

export type PairedServiceKind = 'DWDM' | 'METRO' | 'XL';
export type ServiceKind = 'PAIRED' | 'MIDI' | 'OTHER' | 'EMPTY';

export interface ClassifiedService {
  kind: ServiceKind;
  pairedName?: PairedServiceKind;
  normalizedLabel: string;
}

export type ValidationIssueSeverity = 'ERROR' | 'WARNING';

export type ValidationIssueCode =
  | 'TX_DOUBLE_SITE_A'
  | 'TX_DOUBLE_SITE_B'
  | 'PAIRED_DUAL_TX_SINGLE_CORE'
  | 'TX_INCOMPLETE'
  | 'PAIR_ID_MISSING'
  | 'MIDI_MISSING_SITE_B'
  | 'MIDI_MISSING_SITE_A'
  | 'MIDI_MISSING_BOTH'
  | 'SERVICE_MISSING'
  | 'OTHER_TX_EMPTY'
  | 'ALL_UNCONFIGURED';

export interface TxValidationIssue {
  id: string;
  severity: ValidationIssueSeverity;
  code: ValidationIssueCode;
  message: string;
  area: string;
  location: string;
  tubeLabel: string;
  coreNumber: number;
  servicePairId: string;
  serviceDescription: string;
  txSiteA: boolean;
  txSiteB: boolean;
}

export interface TxValidationSummary {
  status: Extract<ClosureValidationStatus, 'VALID' | 'INCOMPLETE' | 'ERROR'>;
  headline: string;
  detail: string;
  issues: TxValidationIssue[];
  coreSeverityMap: Record<number, ValidationIssueSeverity>;
  errorCount: number;
  warningCount: number;
  validatedCoreCount: number;
}

export const SERVICE_PRESETS = ['DWDM', 'METRO', 'XL', 'MIDI'] as const;

export function classifyServiceKind(serviceDescription: string): ClassifiedService {
  const trimmed = serviceDescription.trim();
  if (!trimmed) {
    return { kind: 'EMPTY', normalizedLabel: '' };
  }
  const upper = trimmed.toUpperCase();

  if (/\bMIDI\b/.test(upper)) {
    return { kind: 'MIDI', normalizedLabel: 'MIDI' };
  }
  if (/\bDWDM\b/.test(upper)) {
    return { kind: 'PAIRED', pairedName: 'DWDM', normalizedLabel: 'DWDM' };
  }
  if (/\bMETRO\b/.test(upper)) {
    return { kind: 'PAIRED', pairedName: 'METRO', normalizedLabel: 'METRO' };
  }
  if (/\bXL\b/.test(upper)) {
    return { kind: 'PAIRED', pairedName: 'XL', normalizedLabel: 'XL' };
  }

  return { kind: 'OTHER', normalizedLabel: trimmed };
}

function formatTubeLocation(core: CoreConnectionRecord): string {
  if (core.tubeA === core.tubeB) {
    return core.tubeA;
  }
  return `${core.tubeA} → ${core.tubeB}`;
}

function buildIssue(
  closure: Pick<ClosureRecord, 'area' | 'location'>,
  core: CoreConnectionRecord,
  severity: ValidationIssueSeverity,
  code: ValidationIssueCode,
  message: string,
): TxValidationIssue {
  const indicators = getConnectionIndicators(core.connectionType);
  return {
    id: `${code}_core_${core.coreNumber}`,
    severity,
    code,
    message,
    area: closure.area.trim() || '-',
    location: closure.location.trim() || '-',
    tubeLabel: formatTubeLocation(core),
    coreNumber: core.coreNumber,
    servicePairId: (core.servicePairId || '').trim(),
    serviceDescription: core.serviceDescription.trim(),
    txSiteA: indicators.sideA,
    txSiteB: indicators.sideB,
  };
}

export function validateTxPowerLogic(
  closure: Pick<ClosureRecord, 'area' | 'location' | 'sideA' | 'sideB'>,
  cores: readonly CoreConnectionRecord[],
): TxValidationSummary {
  const sorted = [...cores].sort((a, b) => a.coreNumber - b.coreNumber);
  const issues: TxValidationIssue[] = [];
  const pairedGroups = new Map<
    string,
    { serviceName: PairedServiceKind; pairIdDisplay: string; rows: CoreConnectionRecord[] }
  >();

  let validatedCoreCount = 0;
  let configuredCoreCount = 0;

  for (const core of sorted) {
    const classified = classifyServiceKind(core.serviceDescription);
    const indicators = getConnectionIndicators(core.connectionType);
    const hasAnyTx = indicators.sideA || indicators.sideB;

    if (classified.kind !== 'EMPTY' || hasAnyTx) {
      configuredCoreCount += 1;
    }

    if (classified.kind === 'MIDI') {
      if (indicators.sideA && indicators.sideB) {
        validatedCoreCount += 1;
      } else if (indicators.sideA && !indicators.sideB) {
        issues.push(
          buildIssue(
            closure,
            core,
            'WARNING',
            'MIDI_MISSING_SITE_B',
            'WARNING: POWER SITE B BELUM ADA.',
          ),
        );
      } else if (!indicators.sideA && indicators.sideB) {
        issues.push(
          buildIssue(
            closure,
            core,
            'WARNING',
            'MIDI_MISSING_SITE_A',
            'WARNING: POWER SITE A BELUM ADA.',
          ),
        );
      } else {
        issues.push(
          buildIssue(
            closure,
            core,
            'WARNING',
            'MIDI_MISSING_BOTH',
            'WARNING: POWER BELUM DIISI.',
          ),
        );
      }
      continue;
    }

    if (classified.kind === 'PAIRED' && classified.pairedName) {
      const pairId = (core.servicePairId || '').trim();
      if (!pairId) {
        issues.push(
          buildIssue(
            closure,
            core,
            'WARNING',
            'PAIR_ID_MISSING',
            `WARNING: DATA TX BELUM LENGKAP. Identitas jalur layanan ${classified.pairedName} belum diisi (isi ID Jalur agar pasangan TX Site A & TX Site B tidak tertukar).`,
          ),
        );
        continue;
      }

      const groupKey = `${classified.pairedName}::${pairId.toLowerCase()}`;
      let group = pairedGroups.get(groupKey);
      if (!group) {
        group = {
          serviceName: classified.pairedName,
          pairIdDisplay: pairId,
          rows: [],
        };
        pairedGroups.set(groupKey, group);
      }
      group.rows.push(core);
      continue;
    }

    if (classified.kind === 'OTHER') {
      if (!hasAnyTx) {
        issues.push(
          buildIssue(
            closure,
            core,
            'WARNING',
            'OTHER_TX_EMPTY',
            'Status TX belum diketahui atau belum diisi (tidak dianggap koneksi mati).',
          ),
        );
      } else {
        validatedCoreCount += 1;
      }
      continue;
    }

    // classified.kind === 'EMPTY'
    if (hasAnyTx) {
      issues.push(
        buildIssue(
          closure,
          core,
          'WARNING',
          'SERVICE_MISSING',
          'Indikator TX aktif, tetapi keterangan layanan belum diisi.',
        ),
      );
    }
  }

  // Validate each explicit DWDM / METRO / XL service pair separately
  for (const group of pairedGroups.values()) {
    const txAOnly: CoreConnectionRecord[] = [];
    const txBOnly: CoreConnectionRecord[] = [];
    const dualActive: CoreConnectionRecord[] = [];
    const txEmpty: CoreConnectionRecord[] = [];

    for (const row of group.rows) {
      const ind = getConnectionIndicators(row.connectionType);
      if (ind.sideA && ind.sideB) {
        dualActive.push(row);
      } else if (ind.sideA) {
        txAOnly.push(row);
      } else if (ind.sideB) {
        txBOnly.push(row);
      } else {
        txEmpty.push(row);
      }
    }

    let groupHasError = false;

    if (dualActive.length > 0) {
      groupHasError = true;
      for (const row of dualActive) {
        issues.push(
          buildIssue(
            closure,
            row,
            'ERROR',
            'PAIRED_DUAL_TX_SINGLE_CORE',
            `ERROR: TX DOUBLE / KELIRU. Layanan ${group.serviceName} (${group.pairIdDisplay}) harus menggunakan dua core terpisah (TX Site A dan TX Site B tidak boleh aktif bersamaan di satu core).`,
          ),
        );
      }
    }

    if (txAOnly.length >= 2) {
      groupHasError = true;
      for (const row of txAOnly) {
        issues.push(
          buildIssue(
            closure,
            row,
            'ERROR',
            'TX_DOUBLE_SITE_A',
            `ERROR: TX DOUBLE / KELIRU. Pasangan jalur ${group.serviceName} (${group.pairIdDisplay}) memiliki ${txAOnly.length} core yang sama-sama aktif TX Site A.`,
          ),
        );
      }
    }

    if (txBOnly.length >= 2) {
      groupHasError = true;
      for (const row of txBOnly) {
        issues.push(
          buildIssue(
            closure,
            row,
            'ERROR',
            'TX_DOUBLE_SITE_B',
            `ERROR: TX DOUBLE / KELIRU. Pasangan jalur ${group.serviceName} (${group.pairIdDisplay}) memiliki ${txBOnly.length} core yang sama-sama aktif TX Site B.`,
          ),
        );
      }
    }

    if (!groupHasError) {
      if (txAOnly.length === 1 && txBOnly.length === 1 && txEmpty.length === 0) {
        validatedCoreCount += 2;
      } else if (txAOnly.length === 1 && txBOnly.length === 1 && txEmpty.length > 0) {
        for (const row of txEmpty) {
          issues.push(
            buildIssue(
              closure,
              row,
              'WARNING',
              'TX_INCOMPLETE',
              `WARNING: DATA TX BELUM LENGKAP. Jalur ${group.serviceName} (${group.pairIdDisplay}) sudah memiliki 1 pasang TX A & TX B, tetapi core ini belum diisi arah TX.`,
            ),
          );
        }
      } else {
        for (const row of group.rows) {
          const ind = getConnectionIndicators(row.connectionType);
          const missingDesc =
            txAOnly.length === 1 && txBOnly.length === 0
              ? 'pasangan arah TX Site B belum ada.'
              : txBOnly.length === 1 && txAOnly.length === 0
                ? 'pasangan arah TX Site A belum ada.'
                : 'arah TX Site A maupun TX Site B belum diisi.';
          const rowHint =
            !ind.sideA && !ind.sideB
              ? 'Status TX core ini belum diisi.'
              : ind.sideA
                ? 'Core ini TX Site A aktif;'
                : 'Core ini TX Site B aktif;';
          issues.push(
            buildIssue(
              closure,
              row,
              'WARNING',
              'TX_INCOMPLETE',
              `WARNING: DATA TX BELUM LENGKAP. Jalur ${group.serviceName} (${group.pairIdDisplay}): ${rowHint} ${missingDesc}`,
            ),
          );
        }
      }
    }
  }

  issues.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === 'ERROR' ? -1 : 1;
    }
    return a.coreNumber - b.coreNumber;
  });

  const coreSeverityMap: Record<number, ValidationIssueSeverity> = {};
  for (const issue of issues) {
    if (issue.coreNumber > 0) {
      const existing = coreSeverityMap[issue.coreNumber];
      if (!existing || (existing === 'WARNING' && issue.severity === 'ERROR')) {
        coreSeverityMap[issue.coreNumber] = issue.severity;
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'ERROR').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;

  if (errorCount > 0) {
    return {
      status: 'ERROR',
      headline: 'TX DOUBLE / KELIRU. Coba cek ulang data.',
      detail: `Ditemukan ${errorCount} kesalahan TX ganda/keliru${warningCount > 0 ? ` dan ${warningCount} peringatan kelengkapan` : ''}. Perbaiki sebelum menandai data sebagai VALID atau simpan sementara sebagai draft NEEDS REVIEW.`,
      issues,
      coreSeverityMap,
      errorCount,
      warningCount,
      validatedCoreCount,
    };
  }

  if (warningCount > 0 || configuredCoreCount === 0) {
    return {
      status: 'INCOMPLETE',
      headline: 'Data TX belum lengkap. Periksa kembali arah transmisi.',
      detail:
        configuredCoreCount === 0
          ? 'Belum ada layanan dan arah TX yang diisi. Data kosong tidak dianggap koneksi mati, namun status dokumentasi masih INCOMPLETE.'
          : `Ditemukan ${warningCount} peringatan kelengkapan arah TX atau identitas jalur layanan.`,
      issues,
      coreSeverityMap,
      errorCount,
      warningCount,
      validatedCoreCount,
    };
  }

  return {
    status: 'VALID',
    headline: 'Konfigurasi TX valid.',
    detail: `${validatedCoreCount} core aktif tervalidasi sesuai aturan TX/RX dan Power.`,
    issues: [],
    coreSeverityMap: {},
    errorCount: 0,
    warningCount: 0,
    validatedCoreCount,
  };
}
