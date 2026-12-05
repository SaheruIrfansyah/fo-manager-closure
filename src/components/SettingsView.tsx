import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import type { BackupClosureEntry, BackupPayload, ClosureRecord } from '../types/closure';
import {
  clearPersonalTelegramBotToken,
  fetchTelegramBotStatus,
  fetchTelegramRecentChats,
  getPersonalTelegramBotToken,
  savePersonalTelegramBotToken,
  type TelegramBotStatus,
  type TelegramDiscoveredChat,
} from '../services/telegramService';
import { FO_COLOR_SEQUENCE } from '../utils/foColors';
import { detectImportConflicts, parseBackupJson } from '../utils/closureValidation';
import { isValidTelegramBotToken, isValidTelegramChatId } from '../utils/telegramFormat';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  ownerId: string;
  userDisplayName: string;
  userEmail: string;
  isAutostartMode: boolean;
  closures: readonly ClosureRecord[];
  defaultTelegramChatId: string;
  onSaveDefaultTelegramChatId: (chatId: string) => Promise<void>;
  onExportAllBackup: () => Promise<BackupClosureEntry[]>;
  onImportEntries: (entries: BackupClosureEntry[], overwriteExisting: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  ownerId,
  userDisplayName,
  userEmail,
  isAutostartMode,
  closures,
  defaultTelegramChatId,
  onSaveDefaultTelegramChatId,
  onExportAllBackup,
  onImportEntries,
  onSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [botTokenInput, setBotTokenInput] = useState(() => getPersonalTelegramBotToken(ownerId));
  const [savedPersonalToken, setSavedPersonalToken] = useState(() =>
    getPersonalTelegramBotToken(ownerId),
  );
  const [showBotToken, setShowBotToken] = useState(false);
  const [chatIdInput, setChatIdInput] = useState(defaultTelegramChatId);
  const [savingChatId, setSavingChatId] = useState(false);
  const [checkingBot, setCheckingBot] = useState(false);
  const [botStatus, setBotStatus] = useState<TelegramBotStatus | null>(null);
  const [recentChats, setRecentChats] = useState<TelegramDiscoveredChat[]>([]);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    newEntries: BackupClosureEntry[];
    conflictingEntries: BackupClosureEntry[];
  } | null>(null);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);

  useEffect(() => {
    setChatIdInput(defaultTelegramChatId);
  }, [defaultTelegramChatId]);

  useEffect(() => {
    const stored = getPersonalTelegramBotToken(ownerId);
    setBotTokenInput(stored);
    setSavedPersonalToken(stored);
  }, [ownerId]);

  useEffect(() => {
    let cancelled = false;
    fetchTelegramBotStatus(ownerId)
      .then((status) => {
        if (!cancelled) setBotStatus(status);
      })
      .catch(() => {
        // Silent fallback; user can click Cek Status & Deteksi Chat manually
      });
    return () => {
      cancelled = true;
    };
  }, [ownerId, savedPersonalToken]);

  const handleExportJson = async () => {
    setStatusMessage(null);
    setExporting(true);
    try {
      const records = await onExportAllBackup();
      const payload: BackupPayload = {
        app: 'FO Closure Manager',
        version: 1,
        exportedAt: new Date().toISOString(),
        records,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `fo-closure-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setStatusMessage({
        type: 'success',
        text: `Berhasil mengekspor ${records.length} dokumentasi closure ke file JSON.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengekspor backup JSON.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setStatusMessage(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const parsed = parseBackupJson(text);
    if (!parsed.valid) {
      setStatusMessage({
        type: 'error',
        text: parsed.error || 'File backup JSON tidak valid.',
      });
      return;
    }

    if (parsed.entries.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'File backup JSON tidak memiliki record closure.',
      });
      return;
    }

    const summary = detectImportConflicts(closures, parsed.entries);
    if (summary.conflictingEntries.length > 0) {
      setPendingImport(summary);
      return;
    }

    setImporting(true);
    try {
      await onImportEntries(summary.newEntries, false);
      setStatusMessage({
        type: 'success',
        text: `Berhasil mengimpor ${summary.newEntries.length} dokumentasi closure baru.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimpor backup JSON.',
      });
    } finally {
      setImporting(false);
    }
  };

  const resolvePendingImport = async (overwrite: boolean) => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const entriesToSave = overwrite
        ? [...pendingImport.newEntries, ...pendingImport.conflictingEntries]
        : pendingImport.newEntries;
      await onImportEntries(entriesToSave, overwrite);
      setStatusMessage({
        type: 'success',
        text: overwrite
          ? `Impor selesai: ${pendingImport.newEntries.length} data baru dan ${pendingImport.conflictingEntries.length} data diperbarui.`
          : `Impor selesai: ${pendingImport.newEntries.length} data baru ditambahkan, ${pendingImport.conflictingEntries.length} data yang sudah ada dilewati.`,
      });
      setPendingImport(null);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses impor backup.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveTelegramChatId = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const trimmed = chatIdInput.trim();
    if (trimmed && !isValidTelegramChatId(trimmed)) {
      setStatusMessage({
        type: 'error',
        text: 'Format Chat ID Telegram tidak valid. Gunakan angka ID (contoh: 123456789 atau -100...) atau @username_channel.',
      });
      return;
    }

    setSavingChatId(true);
    try {
      await onSaveDefaultTelegramChatId(trimmed);
      setStatusMessage({
        type: 'success',
        text: trimmed
          ? `Chat ID Telegram default (${trimmed}) berhasil disimpan.`
          : 'Chat ID Telegram default berhasil dikosongkan.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan Chat ID Telegram.',
      });
    } finally {
      setSavingChatId(false);
    }
  };

  const handleSaveTelegramBotToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    const trimmed = botTokenInput.trim();
    if (trimmed && !isValidTelegramBotToken(trimmed)) {
      setStatusMessage({
        type: 'error',
        text: 'Format Token Bot Telegram tidak valid. Salin token lengkap dari @BotFather (contoh: 123456789:AA...).',
      });
      return;
    }

    try {
      savePersonalTelegramBotToken(trimmed, ownerId);
      setSavedPersonalToken(trimmed);
      if (trimmed) {
        const verified = await fetchTelegramBotStatus(ownerId);
        setBotStatus(verified);
        setStatusMessage({
          type: verified.configured ? 'success' : 'error',
          text: verified.configured
            ? `Token Bot Telegram pribadi disimpan dan terhubung (${verified.botUsername ? `@${verified.botUsername}` : verified.botName}).`
            : verified.error || 'Token disimpan, tetapi gagal memverifikasi bot.',
        });
      } else {
        setStatusMessage({
          type: 'success',
          text: 'Token Bot Telegram pribadi dikosongkan. Aplikasi akan memakai bot server jika tersedia.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan Token Bot Telegram.',
      });
    }
  };

  const handleClearTelegramBotToken = () => {
    clearPersonalTelegramBotToken(ownerId);
    setBotTokenInput('');
    setSavedPersonalToken('');
    setRecentChats([]);
    setStatusMessage({
      type: 'success',
      text: 'Token Bot Telegram pribadi telah dihapus dari perangkat ini.',
    });
  };

  const handleCheckBotAndChats = async () => {
    setStatusMessage(null);
    if (isAutostartMode && !savedPersonalToken) {
      setStatusMessage({
        type: 'error',
        text: 'Pemeriksaan bot server membutuhkan login Google, atau masukkan Token Bot Telegram pribadi Anda di atas terlebih dahulu.',
      });
      return;
    }

    setCheckingBot(true);
    try {
      const status = await fetchTelegramBotStatus(ownerId);
      setBotStatus(status);
      if (status.configured) {
        const chats = await fetchTelegramRecentChats(ownerId);
        setRecentChats(chats);
        setStatusMessage({
          type: 'success',
          text: `Bot Telegram terhubung (${status.botUsername ? `@${status.botUsername}` : status.botName}). Ditemukan ${chats.length} chat terbaru.`,
        });
      } else {
        setRecentChats([]);
        setStatusMessage({
          type: 'error',
          text:
            status.error ||
            status.message ||
            'Token Bot Telegram belum dikonfigurasi.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memeriksa koneksi Bot Telegram.',
      });
    } finally {
      setCheckingBot(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Pengaturan & Backup Data
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Kelola akun teknisi, cadangan data JSON aman, dan referensi standar 12 warna Fiber Optik.
        </p>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 px-4 py-3 text-sm font-medium rounded-lg border ${
            statusMessage.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {statusMessage.type === 'success' && <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Account Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-800">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">{userDisplayName}</h2>
            <p className="text-xs text-slate-600">
              {isAutostartMode
                ? 'Mode Uji Lokal (?autostart=1)'
                : userEmail || 'Tersinkronisasi dengan Firebase Firestore'}
            </p>
          </div>
        </div>

        {!isAutostartMode && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        )}
      </section>

      {/* Telegram Bot Integration */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Integrasi Bot Telegram (Per Pengguna)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Setiap teknisi dapat mengatur Token Bot pribadi dan Chat ID tujuan masing-masing untuk mengirim Visual PNG Spreadsheet + Laporan Teks Teknis.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCheckBotAndChats}
            disabled={checkingBot}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-white border border-blue-200 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingBot ? 'animate-spin' : ''}`} />
            {checkingBot ? 'Memeriksa Bot...' : 'Cek Status & Deteksi Chat'}
          </button>
        </div>

        {/* Personal Bot Token Form */}
        <form onSubmit={handleSaveTelegramBotToken} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label htmlFor="settings-telegram-bot-token" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Token Bot Telegram Pribadi (dari @BotFather)
            </label>
            <div className="relative">
              <input
                id="settings-telegram-bot-token"
                data-testid="settings-telegram-token-input"
                type={showBotToken ? 'text' : 'password'}
                value={botTokenInput}
                onChange={(e) => setBotTokenInput(e.target.value)}
                placeholder="123456789:AA... (kosongkan jika memakai bot server)"
                maxLength={120}
                autoComplete="off"
                className="w-full pl-3 pr-10 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowBotToken((prev) => !prev)}
                aria-label={showBotToken ? 'Sembunyikan Token Bot' : 'Tampilkan Token Bot'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1"
              >
                {showBotToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Simpan Token
            </button>
            {savedPersonalToken && (
              <button
                type="button"
                onClick={handleClearTelegramBotToken}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            )}
          </div>
        </form>

        {/* Default Chat ID Form */}
        <form onSubmit={handleSaveTelegramChatId} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end border-t border-slate-100 pt-4">
          <div className="flex-1">
            <label htmlFor="settings-telegram-chat-id" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Chat ID / ID Grup Default Telegram
            </label>
            <input
              id="settings-telegram-chat-id"
              type="text"
              value={chatIdInput}
              onChange={(e) => setChatIdInput(e.target.value)}
              placeholder="Contoh: 123456789 atau -1001234567890"
              maxLength={64}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={savingChatId}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {savingChatId ? 'Menyimpan...' : 'Simpan Chat ID'}
          </button>
        </form>

        {botStatus && (
          <p
            className={`text-xs border-t border-slate-100 pt-3 ${
              botStatus.configured ? 'text-slate-700' : 'text-amber-900'
            }`}
          >
            {botStatus.configured ? (
              <>
                {botStatus.source === 'personal' ? 'Bot Pribadi aktif: ' : 'Bot Server aktif: '}
                <strong className="font-mono text-slate-900">
                  {botStatus.botUsername ? `@${botStatus.botUsername}` : botStatus.botName}
                </strong>
              </>
            ) : (
              botStatus.error ||
              botStatus.message ||
              'Token Bot Telegram belum dikonfigurasi.'
            )}
          </p>
        )}

        {recentChats.length > 0 && (
          <div className="border-t border-slate-100 pt-3 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Klik salah satu chat terbaru untuk mengisi Chat ID:
            </p>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {recentChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => setChatIdInput(chat.id)}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between gap-3"
                >
                  <span className="font-semibold text-slate-900 truncate">{chat.title}</span>
                  <span className="font-mono text-slate-500 shrink-0">{chat.id}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-3">
          Token pribadi disimpan hanya di perangkat Anda sendiri sehingga tetap berjalan pada GitHub Pages maupun APK Android tanpa server backend. Jika dikosongkan, aplikasi otomatis memakai bot server (<code className="font-mono">TELEGRAM_BOT_TOKEN</code>) bila tersedia. Pastikan akun atau grup tujuan sudah mengirim <code className="font-mono">/start</code> ke bot.
        </p>
      </section>

      {/* PWA & APK Installation */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800 shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Instalasi Aplikasi (PWA & APK Android)</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isStandalone
                  ? 'Aplikasi sudah berjalan dalam mode aplikasi terpasang (Standalone).'
                  : 'Pasang aplikasi ke layar utama HP/desktop atau bangun menjadi file .apk otomatis melalui GitHub Actions.'}
              </p>
            </div>
          </div>
          <PWAInstallButton variant="settings" />
        </div>
        <p className="text-xs text-slate-600 border-t border-slate-100 pt-3">
          Untuk membuat file <code className="font-mono">.apk</code> di GitHub: unggah proyek ini ke repositori GitHub, aktifkan <strong>GitHub Pages</strong>, tambahkan domain <code className="font-mono">*.github.io</code> ke Firebase Authorized Domains, lalu unduh hasil <code className="font-mono">.apk</code> dari tab <strong>Actions</strong>.
        </p>
      </section>

      {/* JSON Backup & Restore */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Cadangan & Pemulihan Data (JSON)</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Ekspor seluruh closure beserta seluruh tabel core ke JSON atau pulihkan dari file cadangan. Sistem tidak akan menimpa data yang sudah ada secara diam-diam.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={exporting || closures.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Menyiapkan JSON...' : `Ekspor Semua Data JSON (${closures.length})`}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Pilih file backup JSON"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-blue-700" />
            {importing ? 'Mengimpor...' : 'Impor Backup JSON'}
          </button>
        </div>
      </section>

      {/* FO 12-Color Standard Reference */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Referensi Standar 12 Warna Fiber Optik & Aturan Koneksi
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Urutan warna baku untuk Tube dan Core yang digunakan pada seluruh tabel dan laporan.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-2.5 pt-1">
          {FO_COLOR_SEQUENCE.map((spec) => (
            <div key={spec.name} className="flex items-center gap-2.5 py-1.5 border-b border-slate-100">
              <span
                className="w-4 h-4 rounded-sm shrink-0 border"
                style={{ backgroundColor: spec.hex, borderColor: spec.borderHex }}
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-slate-900 truncate">
                <span className="font-mono text-slate-500 mr-1 tabular-nums">{spec.index}.</span>
                {spec.name}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200 border-t border-slate-200 pt-4 text-xs text-slate-700">
          <div className="py-2 md:py-0 md:pr-4">
            <p className="font-bold text-slate-900">TX Site A → RX Site B</p>
            <p className="mt-0.5">Indikator hijau hanya pada kolom Site A.</p>
          </div>
          <div className="py-2 md:py-0 md:px-4">
            <p className="font-bold text-slate-900">TX Site B → RX Site A</p>
            <p className="mt-0.5">Indikator hijau hanya pada kolom Site B.</p>
          </div>
          <div className="py-2 md:py-0 md:px-4">
            <p className="font-bold text-slate-900">MIDI (1 Core Dual Power)</p>
            <p className="mt-0.5">Site A & Site B aktif bersamaan pada core yang sama.</p>
          </div>
          <div className="py-2 md:py-0 md:pl-4">
            <p className="font-bold text-slate-900">DWDM / METRO / XL</p>
            <p className="mt-0.5">1 pasangan jalur butuh 1 core TX Site A + 1 core TX Site B dengan ID Jalur sama.</p>
          </div>
        </div>
      </section>

      {/* Import Conflict Modal */}
      {pendingImport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-conflict-title"
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-50 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 id="import-conflict-title" className="text-base font-bold text-slate-900">
                  Konfirmasi Konflik Data Backup
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Ditemukan <span className="font-semibold">{pendingImport.conflictingEntries.length}</span>{' '}
                  closure dengan ID yang sudah tersimpan dan{' '}
                  <span className="font-semibold">{pendingImport.newEntries.length}</span> closure baru.
                  Pilih apakah data yang sudah ada ingin dilewati atau ditimpa.
                </p>
              </div>
            </div>

            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
              {pendingImport.conflictingEntries.map((entry) => (
                <div key={entry.closure.id} className="px-3 py-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{entry.closure.area}</span>
                  <span className="font-mono text-slate-500">{entry.closure.id}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                disabled={importing}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => resolvePendingImport(false)}
                disabled={importing || pendingImport.newEntries.length === 0}
                className="px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors"
              >
                Lewati yang Sudah Ada ({pendingImport.newEntries.length} Baru)
              </button>
              <button
                type="button"
                onClick={() => resolvePendingImport(true)}
                disabled={importing}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
              >
                Timpa & Impor Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
