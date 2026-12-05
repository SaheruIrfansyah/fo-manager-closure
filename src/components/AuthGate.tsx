import React, { useState } from 'react';
import { Cable, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';

interface AuthGateProps {
  onSignInWithGoogle: () => Promise<void>;
  authError: string | null;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onSignInWithGoogle, authError }) => {
  const [signingIn, setSigningIn] = useState(false);

  const handleClick = async () => {
    setSigningIn(true);
    try {
      await onSignInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-7 md:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
            <Cable className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              FO Closure Manager
            </h1>
            <p className="text-xs text-slate-600">
              Sistem Dokumentasi Splice Kabel Fiber Optik
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          Masuk menggunakan akun Google untuk menyimpan dokumentasi closure box, pemetaan 12 warna tube/core, serta mengekspor spreadsheet Excel (.XLSX), gambar PNG, dan laporan teks teknis secara aman di cloud.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-y border-slate-200 py-3 text-xs text-slate-700">
          <div className="py-2 sm:py-0 sm:pr-3 space-y-1">
            <FileSpreadsheet className="w-4 h-4 text-blue-700" />
            <p className="font-semibold text-slate-900">Excel & PNG</p>
            <p className="text-slate-600">Layout tabel splice standar lapangan.</p>
          </div>
          <div className="py-2 sm:py-0 sm:px-3 space-y-1">
            <FileText className="w-4 h-4 text-blue-700" />
            <p className="font-semibold text-slate-900">Laporan Teks</p>
            <p className="text-slate-600">Otomatis dikelompokkan per tube.</p>
          </div>
          <div className="py-2 sm:py-0 sm:pl-3 space-y-1">
            <ShieldCheck className="w-4 h-4 text-blue-700" />
            <p className="font-semibold text-slate-900">Firestore Aman</p>
            <p className="text-slate-600">Data terproteksi per akun teknisi.</p>
          </div>
        </div>

        {authError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={handleClick}
          disabled={signingIn}
          className="w-full flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
        >
          {signingIn ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
        </button>
      </div>
    </div>
  );
};
