import React, { useRef, useState } from 'react';
import { Download, ImagePlus, Trash2, X, ZoomIn } from 'lucide-react';
import type { LocationPhotoAttachment } from '../types/closure';
import { compressLocationImage, formatFileSizeKb } from '../utils/imageUpload';
import { sanitizeFilename } from '../utils/closureValidation';

interface LocationPhotoFieldProps {
  closureId: string;
  ownerId: string;
  areaLabel?: string;
  value: LocationPhotoAttachment | null;
  onChange?: (photo: LocationPhotoAttachment | null) => void;
  readOnly?: boolean;
}

export const LocationPhotoField: React.FC<LocationPhotoFieldProps> = ({
  closureId,
  ownerId,
  areaLabel,
  value,
  onChange,
  readOnly = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChange) return;

    setError(null);
    setProcessing(true);
    try {
      const compressed = await compressLocationImage(file, closureId, ownerId);
      onChange(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar lokasi.');
    } finally {
      setProcessing(false);
    }
  };

  const handleDownloadPhoto = () => {
    if (!value) return;
    const anchor = document.createElement('a');
    anchor.href = value.dataUrl;
    const baseName = areaLabel ? `${sanitizeFilename(areaLabel)}_lokasi` : 'foto_lokasi_closure';
    anchor.download = `${baseName}.jpg`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  if (readOnly && !value) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-700">
            Foto Tambahan Lokasi {readOnly ? '' : '(Opsional)'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {readOnly
              ? 'Dokumentasi foto kondisi lokasi closure di lapangan.'
              : 'Unggah foto tiang, manhole, atau posisi closure sebagai pelengkap data lokasi (otomatis dikompresi).'}
          </p>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              className="hidden"
              aria-label="Unggah Foto Tambahan Lokasi"
            />
            <button
              type="button"
              disabled={processing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ImagePlus className="w-4 h-4 text-blue-700" />
              {processing
                ? 'Memproses Gambar...'
                : value
                  ? 'Ganti Foto Lokasi'
                  : 'Unggah Foto Lokasi'}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-3 py-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {value && (
        <div
          data-testid="location-photo-preview"
          className="flex flex-col sm:flex-row sm:items-center gap-4 p-3 border border-slate-200 rounded-lg bg-slate-50"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Perbesar Foto Lokasi"
            className="relative group shrink-0 w-full sm:w-44 h-28 rounded-md overflow-hidden border border-slate-300 bg-white focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <img
              src={value.dataUrl}
              alt={`Foto lokasi ${value.fileName}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/30 transition-colors flex items-center justify-center">
              <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </span>
          </button>

          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <p className="text-xs font-semibold text-slate-900 truncate">{value.fileName}</p>
              <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                {formatFileSizeKb(value.sizeBytes)} · JPEG terkompresi
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                Perbesar
              </button>
              <button
                type="button"
                onClick={handleDownloadPhoto}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Foto
              </button>
              {!readOnly && onChange && (
                <button
                  type="button"
                  onClick={() => onChange(null)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Foto
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxOpen && value && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Foto Lokasi"
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <p className="text-sm font-bold text-slate-900 truncate">
                {value.fileName}
              </p>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Tutup Pratinjau Foto"
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center max-h-[75vh] overflow-auto p-3">
              <img
                src={value.dataUrl}
                alt={`Foto lokasi ${value.fileName}`}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
