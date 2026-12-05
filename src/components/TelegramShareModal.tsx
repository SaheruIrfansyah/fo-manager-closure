import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import type {
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from '../types/closure';
import {
  fetchTelegramBotStatus,
  fetchTelegramRecentChats,
  getPersonalTelegramBotToken,
  shareClosureToTelegram,
  type TelegramBotStatus,
  type TelegramDiscoveredChat,
} from '../services/telegramService';
import { isValidTelegramChatId } from '../utils/telegramFormat';

interface TelegramShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId?: string;
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>;
  cores: readonly CoreConnectionRecord[];
  locationPhoto?: LocationPhotoAttachment | null;
  defaultChatId: string;
  isAutostartMode: boolean;
  onSaveDefaultChatId: (chatId: string) => Promise<void>;
}

export const TelegramShareModal: React.FC<TelegramShareModalProps> = ({
  isOpen,
  onClose,
  ownerId,
  closure,
  cores,
  locationPhoto = null,
  defaultChatId,
  isAutostartMode,
  onSaveDefaultChatId,
}) => {
  const [chatId, setChatId] = useState(defaultChatId);
  const [saveAsDefault, setSaveAsDefault] = useState(true);
  const [includeLocationPhoto, setIncludeLocationPhoto] = useState(Boolean(locationPhoto));
  const [botStatus, setBotStatus] = useState<TelegramBotStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [recentChats, setRecentChats] = useState<TelegramDiscoveredChat[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setChatId(defaultChatId);
    setIncludeLocationPhoto(Boolean(locationPhoto));
    setFeedback(null);
    setRecentChats([]);

    const hasPersonalToken = Boolean(getPersonalTelegramBotToken(ownerId));
    if (isAutostartMode && !hasPersonalToken) {
      setBotStatus(null);
      return;
    }

    let cancelled = false;
    setLoadingStatus(true);
    fetchTelegramBotStatus(ownerId)
      .then((status) => {
        if (!cancelled) setBotStatus(status);
      })
      .catch((err) => {
        if (!cancelled) {
          setBotStatus({
            configured: false,
            error: err instanceof Error ? err.message : 'Gagal memeriksa status bot.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, defaultChatId, locationPhoto, isAutostartMode, ownerId]);

  if (!isOpen) return null;

  const hasPersonalToken = Boolean(getPersonalTelegramBotToken(ownerId));

  const handleLoadRecentChats = async () => {
    setFeedback(null);
    if (isAutostartMode && !hasPersonalToken) {
      setFeedback({
        type: 'error',
        text: 'Deteksi chat membutuhkan login Google atau Token Bot pribadi pada menu Pengaturan.',
      });
      return;
    }
    setLoadingChats(true);
    try {
      const chats = await fetchTelegramRecentChats(ownerId);
      setRecentChats(chats);
      if (chats.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Belum ada chat masuk ke bot. Kirim pesan /start ke bot Anda terlebih dahulu lalu klik Deteksi Chat lagi.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar chat terbaru.',
      });
    } finally {
      setLoadingChats(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const trimmed = chatId.trim();
    if (!isValidTelegramChatId(trimmed)) {
      setFeedback({
        type: 'error',
        text: 'Masukkan Chat ID Telegram yang valid (contoh: 123456789, -1001234567890, atau @channel).',
      });
      return;
    }

    if (isAutostartMode && !hasPersonalToken) {
      setFeedback({
        type: 'error',
        text: 'Masukkan Token Bot Telegram pribadi Anda pada menu Pengaturan, atau masuk dengan akun Google jika memakai bot server.',
      });
      return;
    }

    setSending(true);
    try {
      if (saveAsDefault && trimmed !== defaultChatId) {
        await onSaveDefaultChatId(trimmed);
      }
      const result = await shareClosureToTelegram({
        ownerId,
        chatId: trimmed,
        closure,
        cores,
        locationPhoto,
        includeLocationPhoto: includeLocationPhoto && Boolean(locationPhoto),
      });
      const parts = ['Visual PNG Spreadsheet', `${result.sentMessages} pesan laporan teks teknis`];
      if (result.sentLocationPhoto) {
        parts.push('foto lokasi');
      }
      setFeedback({
        type: 'success',
        text: `Berhasil mengirim ${parts.join(' + ')} ke Telegram (${trimmed}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membagikan laporan ke Telegram.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-share-title"
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div>
            <h2 id="telegram-share-title" className="text-base font-bold text-slate-900">
              Share Dokumentasi ke Telegram
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 truncate">
              {closure.area} · {cores.length} Core Aktif
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog Share Telegram"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSend} noValidate className="p-5 space-y-4">
          {/* Bot Status Notice */}
          {(!isAutostartMode || hasPersonalToken) && (
            <div className="text-xs px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
              {loadingStatus ? (
                <span className="inline-flex items-center gap-2 text-slate-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Memeriksa koneksi bot Telegram...
                </span>
              ) : botStatus?.configured ? (
                <span>
                  {botStatus.source === 'personal' ? 'Bot pribadi terhubung: ' : 'Bot server terhubung: '}
                  <strong className="font-mono text-slate-900">
                    {botStatus.botUsername ? `@${botStatus.botUsername}` : botStatus.botName}
                  </strong>
                </span>
              ) : (
                <span className="text-amber-900">
                  {botStatus?.error ||
                    botStatus?.message ||
                    'Token Bot Telegram belum diisi di Pengaturan.'}
                </span>
              )}
            </div>
          )}

          {/* What will be sent */}
          <div className="text-xs text-slate-600 space-y-1 border-b border-slate-100 pb-3">
            <p className="font-semibold text-slate-800">Materi yang akan dikirim bot:</p>
            <p>• Gambar PNG Visual Splice Spreadsheet ({closure.sideA} / {closure.sideB})</p>
            <p>• Laporan Teks Teknis lengkap terkelompok per Tube</p>
            {locationPhoto && (
              <label className="flex items-center gap-2 pt-1.5 text-slate-800 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeLocationPhoto}
                  onChange={(e) => setIncludeLocationPhoto(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <ImageIcon className="w-3.5 h-3.5 text-blue-700" />
                <span>Sertakan foto lokasi ({locationPhoto.fileName})</span>
              </label>
            )}
          </div>

          {/* Target Chat ID */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="telegram-share-chat-id"
                className="block text-xs font-semibold text-slate-700"
              >
                Chat ID / ID Grup Tujuan <span className="text-red-600">*</span>
              </label>
              <button
                type="button"
                onClick={handleLoadRecentChats}
                disabled={loadingChats}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${loadingChats ? 'animate-spin' : ''}`} />
                Deteksi Chat Terbaru
              </button>
            </div>

            <input
              id="telegram-share-chat-id"
              type="text"
              value={chatId}
              onChange={(e) => {
                setChatId(e.target.value);
                setFeedback(null);
              }}
              placeholder="Contoh: 123456789, -1001234567890, atau @channel"
              maxLength={64}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-[11px] text-slate-500">
              Pastikan penerima sudah mengirim <code className="font-mono">/start</code> ke bot, atau bot sudah ditambahkan ke grup tujuan.
            </p>

            {recentChats.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-600">
                  Pilih dari chat terbaru yang menghubungi bot:
                </p>
                <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {recentChats.map((chat) => (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => setChatId(chat.id)}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-900 truncate">{chat.title}</span>
                      <span className="font-mono text-slate-500 shrink-0">{chat.id}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Simpan sebagai Chat ID default akun</span>
            </label>
          </div>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border ${
                feedback.type === 'success'
                  ? 'bg-green-50 border-green-200 text-green-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.type === 'success' && (
                <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {sending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Kirim ke Telegram
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
