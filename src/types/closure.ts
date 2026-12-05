export type FOColor =
  | 'Biru'
  | 'Orange'
  | 'Hijau'
  | 'Coklat'
  | 'Abu-abu'
  | 'Putih'
  | 'Merah'
  | 'Hitam'
  | 'Kuning'
  | 'Ungu'
  | 'Pink'
  | 'Toska';

export type ConnectionType = 'NONE' | 'TX' | 'RX' | 'MIDI';

export type ClosureValidationStatus = 'VALID' | 'INCOMPLETE' | 'ERROR' | 'NEEDS REVIEW';

export interface CoreConnectionRecord {
  id: string;
  closureId: string;
  ownerId: string;
  coreNumber: number;
  connectionType: ConnectionType;
  tubeA: FOColor;
  coreA: FOColor;
  tubeB: FOColor;
  coreB: FOColor;
  serviceDescription: string;
  servicePairId?: string;
  updatedAt: string;
}

export type AttachmentMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface LocationPhotoAttachment {
  id: string;
  closureId: string;
  ownerId: string;
  fileName: string;
  mimeType: AttachmentMimeType;
  dataUrl: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface ClosureRecord {
  id: string;
  ownerId: string;
  timSerpo?: string;
  area: string;
  location: string;
  coordinate: string;
  sideA: string;
  sideB: string;
  activeCoreCount: number;
  validationStatus?: ClosureValidationStatus;
  createdAt: string;
  updatedAt: string;
  cores?: CoreConnectionRecord[];
}

export interface ClosureDraft {
  id?: string;
  timSerpo?: string;
  area: string;
  location: string;
  coordinate: string;
  sideA: string;
  sideB: string;
  activeCoreCount: number;
  validationStatus?: ClosureValidationStatus;
}

export interface BackupClosureEntry {
  closure: Omit<ClosureRecord, 'cores'>;
  cores: CoreConnectionRecord[];
  locationPhoto?: LocationPhotoAttachment | null;
}

export interface BackupPayload {
  app: 'FO Closure Manager';
  version: number;
  exportedAt: string;
  records: BackupClosureEntry[];
}
