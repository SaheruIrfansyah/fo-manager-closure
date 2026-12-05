import type { ConnectionType, FOColor } from '../types/closure';

export interface FOColorSpec {
  index: number;
  name: FOColor;
  hex: string;
  textHex: string;
  borderHex: string;
  excelArgb: string;
  excelTextArgb: string;
}

export const FO_COLOR_SEQUENCE: readonly FOColorSpec[] = [
  {
    index: 1,
    name: 'Biru',
    hex: '#0066CC',
    textHex: '#FFFFFF',
    borderHex: '#004C99',
    excelArgb: 'FF0066CC',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 2,
    name: 'Orange',
    hex: '#FF6B00',
    textHex: '#FFFFFF',
    borderHex: '#CC5500',
    excelArgb: 'FFFF6B00',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 3,
    name: 'Hijau',
    hex: '#16A34A',
    textHex: '#FFFFFF',
    borderHex: '#15803D',
    excelArgb: 'FF16A34A',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 4,
    name: 'Coklat',
    hex: '#7C3F1D',
    textHex: '#FFFFFF',
    borderHex: '#5C2E14',
    excelArgb: 'FF7C3F1D',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 5,
    name: 'Abu-abu',
    hex: '#6B7280',
    textHex: '#FFFFFF',
    borderHex: '#4B5563',
    excelArgb: 'FF6B7280',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 6,
    name: 'Putih',
    hex: '#FFFFFF',
    textHex: '#0F172A',
    borderHex: '#CBD5E1',
    excelArgb: 'FFFFFFFF',
    excelTextArgb: 'FF0F172A',
  },
  {
    index: 7,
    name: 'Merah',
    hex: '#DC2626',
    textHex: '#FFFFFF',
    borderHex: '#B91C1C',
    excelArgb: 'FFDC2626',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 8,
    name: 'Hitam',
    hex: '#111827',
    textHex: '#FFFFFF',
    borderHex: '#030712',
    excelArgb: 'FF111827',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 9,
    name: 'Kuning',
    hex: '#FACC15',
    textHex: '#0F172A',
    borderHex: '#CA8A04',
    excelArgb: 'FFFACC15',
    excelTextArgb: 'FF0F172A',
  },
  {
    index: 10,
    name: 'Ungu',
    hex: '#7E22CE',
    textHex: '#FFFFFF',
    borderHex: '#6B21A8',
    excelArgb: 'FF7E22CE',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 11,
    name: 'Pink',
    hex: '#EC4899',
    textHex: '#FFFFFF',
    borderHex: '#BE185D',
    excelArgb: 'FFEC4899',
    excelTextArgb: 'FFFFFFFF',
  },
  {
    index: 12,
    name: 'Toska',
    hex: '#06B6D4',
    textHex: '#0F172A',
    borderHex: '#0891B2',
    excelArgb: 'FF06B6D4',
    excelTextArgb: 'FF0F172A',
  },
] as const;

const FO_COLOR_MAP = new Map<FOColor, FOColorSpec>(
  FO_COLOR_SEQUENCE.map((spec) => [spec.name, spec]),
);

export function getFoColorSpec(color: FOColor): FOColorSpec {
  return FO_COLOR_MAP.get(color) ?? FO_COLOR_SEQUENCE[0];
}

export function isValidFoColorName(value: string): value is FOColor {
  return FO_COLOR_MAP.has(value as FOColor);
}

export function getDefaultFoColorByIndex(zeroBasedIndex: number): FOColor {
  const len = FO_COLOR_SEQUENCE.length;
  const idx = ((zeroBasedIndex % len) + len) % len;
  return FO_COLOR_SEQUENCE[idx].name;
}

export function getConnectionIndicators(connectionType: ConnectionType): {
  sideA: boolean;
  sideB: boolean;
} {
  switch (connectionType) {
    case 'TX':
      return { sideA: true, sideB: false };
    case 'RX':
      return { sideA: false, sideB: true };
    case 'MIDI':
      return { sideA: true, sideB: true };
    case 'NONE':
    default:
      return { sideA: false, sideB: false };
  }
}

export function indicatorsToConnectionType(sideA: boolean, sideB: boolean): ConnectionType {
  if (sideA && sideB) return 'MIDI';
  if (sideA) return 'TX';
  if (sideB) return 'RX';
  return 'NONE';
}

export function describeTxDirection(
  connectionType: ConnectionType,
  sideALabel = 'Site A',
  sideBLabel = 'Site B',
): string {
  switch (connectionType) {
    case 'TX':
      return `TX ${sideALabel} → RX ${sideBLabel}`;
    case 'RX':
      return `TX ${sideBLabel} → RX ${sideALabel}`;
    case 'MIDI':
      return `MIDI (Power ${sideALabel} & ${sideBLabel} Aktif)`;
    case 'NONE':
    default:
      return 'Status belum diketahui / belum diisi';
  }
}

