import type { AttachmentMimeType, LocationPhotoAttachment } from '../types/closure';

export const LOCATION_PHOTO_DOC_ID = 'location_photo';
export const MAX_RAW_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MAX_STORED_DATAURL_CHARS = 340_000;
export const MAX_FILENAME_LENGTH = 160;

const ALLOWED_MIME_TYPES: readonly AttachmentMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export function isAllowedAttachmentMimeType(mime: string): mime is AttachmentMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(mime);
}

export function validateLocationAttachmentData(raw: unknown): raw is LocationPhotoAttachment {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<LocationPhotoAttachment>;
  if (
    typeof obj.fileName !== 'string' ||
    obj.fileName.trim().length < 1 ||
    obj.fileName.length > MAX_FILENAME_LENGTH
  ) {
    return false;
  }
  if (typeof obj.mimeType !== 'string' || !isAllowedAttachmentMimeType(obj.mimeType)) {
    return false;
  }
  if (
    typeof obj.dataUrl !== 'string' ||
    obj.dataUrl.length < 20 ||
    obj.dataUrl.length > 350_000 ||
    !obj.dataUrl.startsWith('data:image/')
  ) {
    return false;
  }
  if (
    typeof obj.sizeBytes !== 'number' ||
    !Number.isInteger(obj.sizeBytes) ||
    obj.sizeBytes < 1 ||
    obj.sizeBytes > 350_000
  ) {
    return false;
  }
  return true;
}

export function formatFileSizeKb(bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.max(1, Math.round((base64.length * 3) / 4));
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File gambar tidak dapat dibaca oleh browser.'));
    img.src = src;
  });
}

export async function compressLocationImage(
  file: File,
  closureId: string,
  ownerId: string,
): Promise<LocationPhotoAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('Ukuran file gambar terlalu besar (maksimal 15 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    const attempts: { maxDim: number; quality: number }[] = [
      { maxDim: 1024, quality: 0.8 },
      { maxDim: 880, quality: 0.7 },
      { maxDim: 720, quality: 0.6 },
      { maxDim: 560, quality: 0.5 },
    ];

    let finalDataUrl = '';
    for (const attempt of attempts) {
      const ratio = Math.min(1, attempt.maxDim / Math.max(img.width, img.height, 1));
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
      finalDataUrl = candidate;
      if (candidate.length <= MAX_STORED_DATAURL_CHARS) {
        break;
      }
    }

    if (!finalDataUrl || finalDataUrl.length > 350_000) {
      throw new Error('Gambar gagal dikompresi agar sesuai batas penyimpanan (350 KB).');
    }

    const cleanName = (file.name || 'lokasi-closure.jpg').trim().slice(0, MAX_FILENAME_LENGTH);
    return {
      id: LOCATION_PHOTO_DOC_ID,
      closureId,
      ownerId,
      fileName: cleanName,
      mimeType: 'image/jpeg',
      dataUrl: finalDataUrl,
      sizeBytes: estimateDataUrlBytes(finalDataUrl),
      updatedAt: new Date().toISOString(),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
