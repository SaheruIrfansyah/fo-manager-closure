import { auth } from '../lib/firebase';
import type {
  ClosureRecord,
  CoreConnectionRecord,
  LocationPhotoAttachment,
} from '../types/closure';
import { sanitizeFilename } from '../utils/closureValidation';
import { renderClosureSpreadsheetToCanvas } from '../utils/pngExport';
import { generateTechnicalTextReport } from '../utils/reportGenerator';
import {
  buildTelegramPhotoCaption,
  isValidTelegramBotToken,
  mapTelegramApiError,
  redactTelegramToken,
  splitTelegramMessage,
} from '../utils/telegramFormat';

export interface TelegramBotStatus {
  configured: boolean;
  source?: 'personal' | 'server' | 'none';
  botUsername?: string;
  botName?: string;
  message?: string;
  error?: string;
}

export interface TelegramDiscoveredChat {
  id: string;
  title: string;
  type: string;
  username: string;
}

export interface ShareClosureToTelegramResult {
  ok: boolean;
  sentMessages: number;
  sentLocationPhoto: boolean;
}

const TOKEN_STORAGE_PREFIX = 'fo_closure_personal_tg_token_v1_';

function storageKeyForOwner(ownerId?: string): string {
  const clean = (ownerId || auth.currentUser?.uid || 'local').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${TOKEN_STORAGE_PREFIX}${clean}`;
}

export function getPersonalTelegramBotToken(ownerId?: string): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(storageKeyForOwner(ownerId)) || '';
    const trimmed = raw.trim();
    return isValidTelegramBotToken(trimmed) ? trimmed : '';
  } catch {
    return '';
  }
}

export function savePersonalTelegramBotToken(token: string, ownerId?: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = token.trim();
  const key = storageKeyForOwner(ownerId);
  if (!trimmed) {
    window.localStorage.removeItem(key);
    return;
  }
  if (!isValidTelegramBotToken(trimmed)) {
    throw new Error(
      'Format Token Bot Telegram tidak valid. Salin token lengkap dari @BotFather (contoh: 123456789:AA...).',
    );
  }
  window.localStorage.setItem(key, trimmed);
}

export function clearPersonalTelegramBotToken(ownerId?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(storageKeyForOwner(ownerId));
}

async function getBearerHeader(): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Silakan masuk dengan akun Google untuk menggunakan bot server.');
  }
  const token = await currentUser.getIdToken();
  return `Bearer ${token}`;
}

function resolveActiveToken(ownerId?: string): string {
  return getPersonalTelegramBotToken(ownerId);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = /^data:([^;]+);base64$/.exec(header || '');
  const mimeType = mimeMatch?.[1] || 'image/png';
  const binary = atob(b64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Gagal membuat gambar PNG spreadsheet.'));
      }
    }, 'image/png');
  });
}

async function callDirectTelegramGet(token: string, method: string): Promise<{
  ok: boolean;
  result?: unknown;
  description?: string;
}> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/${method}`);
    return (await res.json()) as { ok: boolean; result?: unknown; description?: string };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Gagal terhubung ke Telegram API.';
    throw new Error(redactTelegramToken(raw, token));
  }
}

async function callDirectTelegramForm(
  token: string,
  method: string,
  params: Record<string, string>,
): Promise<{ ok: boolean; result?: unknown; description?: string }> {
  try {
    const body = new URLSearchParams(params);
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/${method}`, {
      method: 'POST',
      body,
    });
    return (await res.json()) as { ok: boolean; result?: unknown; description?: string };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Gagal mengirim permintaan ke Telegram API.';
    throw new Error(redactTelegramToken(raw, token));
  }
}

async function callDirectTelegramPhoto(
  token: string,
  chatId: string,
  blob: Blob,
  fileName: string,
  caption: string,
): Promise<{ ok: boolean; description?: string }> {
  try {
    const form = new FormData();
    form.append('chat_id', chatId);
    if (caption) {
      form.append('caption', caption.slice(0, 1024));
    }
    form.append('photo', blob, fileName);

    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendPhoto`, {
      method: 'POST',
      body: form,
    });
    return (await res.json()) as { ok: boolean; description?: string };
  } catch (err) {
    const raw = err instanceof Error ? err.message : 'Gagal mengirim foto ke Telegram API.';
    throw new Error(redactTelegramToken(raw, token));
  }
}

function extractChatSummaryFromUpdate(rawUpdate: unknown): TelegramDiscoveredChat | null {
  if (!rawUpdate || typeof rawUpdate !== 'object') return null;
  const u = rawUpdate as {
    message?: { chat?: Record<string, unknown> };
    channel_post?: { chat?: Record<string, unknown> };
    my_chat_member?: { chat?: Record<string, unknown> };
  };
  const chat = u.message?.chat || u.channel_post?.chat || u.my_chat_member?.chat;
  if (!chat || chat.id === undefined || chat.id === null) return null;
  const idStr = String(chat.id);
  const firstName = typeof chat.first_name === 'string' ? chat.first_name : '';
  const lastName = typeof chat.last_name === 'string' ? chat.last_name : '';
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  const title =
    (typeof chat.title === 'string' && chat.title.trim()) ||
    fullName ||
    (typeof chat.username === 'string' && `@${chat.username}`) ||
    idStr;
  return {
    id: idStr,
    title,
    type: typeof chat.type === 'string' ? chat.type : 'private',
    username: typeof chat.username === 'string' ? chat.username : '',
  };
}

export async function fetchTelegramBotStatus(ownerId?: string): Promise<TelegramBotStatus> {
  const personalToken = resolveActiveToken(ownerId);
  if (personalToken) {
    const data = await callDirectTelegramGet(personalToken, 'getMe');
    if (!data.ok || !data.result || typeof data.result !== 'object') {
      return {
        configured: false,
        source: 'personal',
        error: mapTelegramApiError(data.description || 'Unauthorized'),
      };
    }
    const bot = data.result as { username?: string; first_name?: string };
    return {
      configured: true,
      source: 'personal',
      botUsername: bot.username || '',
      botName: bot.first_name || 'Bot Pribadi',
    };
  }

  if (!auth.currentUser) {
    return {
      configured: false,
      source: 'none',
      message:
        'Masukkan Token Bot Telegram pribadi Anda pada menu Pengaturan, atau masuk dengan akun Google jika server menyediakan bot bersama.',
    };
  }

  try {
    const bearer = await getBearerHeader();
    const res = await fetch('/api/telegram/status', {
      headers: { Authorization: bearer },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        configured: false,
        source: 'none',
        message:
          'Aplikasi berjalan tanpa server Telegram (mode GitHub Pages / PWA). Masukkan Token Bot Telegram pribadi Anda di menu Pengaturan agar fitur kirim Telegram aktif.',
      };
    }
    const data = (await res.json()) as TelegramBotStatus;
    if (!res.ok && !data.error) {
      throw new Error('Gagal memeriksa status bot Telegram.');
    }
    return {
      ...data,
      source: data.configured ? 'server' : 'none',
    };
  } catch {
    return {
      configured: false,
      source: 'none',
      message:
        'Server bot bersama tidak tersedia di hosting statis ini. Masukkan Token Bot Telegram pribadi Anda pada menu Pengaturan.',
    };
  }
}

export async function fetchTelegramRecentChats(
  ownerId?: string,
): Promise<TelegramDiscoveredChat[]> {
  const personalToken = resolveActiveToken(ownerId);
  if (personalToken) {
    const data = await callDirectTelegramForm(personalToken, 'getUpdates', {
      limit: '30',
      allowed_updates: JSON.stringify(['message', 'channel_post', 'my_chat_member']),
    });
    if (!data.ok) {
      throw new Error(mapTelegramApiError(data.description || 'Gagal memeriksa chat Telegram.'));
    }
    const map = new Map<string, TelegramDiscoveredChat>();
    if (Array.isArray(data.result)) {
      for (const item of data.result) {
        const summary = extractChatSummaryFromUpdate(item);
        if (summary) {
          map.set(summary.id, summary);
        }
      }
    }
    return Array.from(map.values());
  }

  const bearer = await getBearerHeader();
  const res = await fetch('/api/telegram/chats', {
    headers: { Authorization: bearer },
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Hosting statis (GitHub Pages / PWA) tidak memiliki server Telegram bersama. Silakan isi Token Bot Telegram pribadi Anda pada menu Pengaturan.',
    );
  }
  const data = (await res.json()) as { chats?: TelegramDiscoveredChat[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar chat Telegram.');
  }
  return Array.isArray(data.chats) ? data.chats : [];
}

export async function shareClosureToTelegram(params: {
  ownerId?: string;
  chatId: string;
  closure: Pick<ClosureRecord, 'timSerpo' | 'area' | 'location' | 'coordinate' | 'sideA' | 'sideB'>;
  cores: readonly CoreConnectionRecord[];
  locationPhoto?: LocationPhotoAttachment | null;
  includeLocationPhoto?: boolean;
}): Promise<ShareClosureToTelegramResult> {
  const trimmedChatId = params.chatId.trim();
  const canvas = renderClosureSpreadsheetToCanvas(params.closure, params.cores, 2);
  const reportText = generateTechnicalTextReport(params.closure, params.cores);
  const fileName = `${sanitizeFilename(params.closure.area)}_splice.png`;
  const caption = buildTelegramPhotoCaption(params.closure.area, params.closure.location);

  const personalToken = resolveActiveToken(params.ownerId);
  if (personalToken) {
    const pngBlob = await canvasToPngBlob(canvas);
    const photoRes = await callDirectTelegramPhoto(
      personalToken,
      trimmedChatId,
      pngBlob,
      fileName,
      caption,
    );
    if (!photoRes.ok) {
      throw new Error(mapTelegramApiError(photoRes.description || 'Gagal mengirim gambar PNG.'));
    }

    const chunks = splitTelegramMessage(reportText);
    for (const chunk of chunks) {
      const msgRes = await callDirectTelegramForm(personalToken, 'sendMessage', {
        chat_id: trimmedChatId,
        text: chunk,
        disable_web_page_preview: 'true',
      });
      if (!msgRes.ok) {
        throw new Error(mapTelegramApiError(msgRes.description || 'Gagal mengirim laporan teks.'));
      }
    }

    let sentLocationPhoto = false;
    if (params.includeLocationPhoto && params.locationPhoto?.dataUrl) {
      const locBlob = dataUrlToBlob(params.locationPhoto.dataUrl);
      const locCaption = params.closure.area.trim()
        ? `Foto Lokasi Closure: ${params.closure.area.trim()}`
        : 'Foto Lokasi Closure';
      const locRes = await callDirectTelegramPhoto(
        personalToken,
        trimmedChatId,
        locBlob,
        params.locationPhoto.fileName || 'foto-lokasi.jpg',
        locCaption,
      );
      if (locRes.ok) {
        sentLocationPhoto = true;
      }
    }

    return {
      ok: true,
      sentMessages: chunks.length,
      sentLocationPhoto,
    };
  }

  const bearer = await getBearerHeader();
  const pngDataUrl = canvas.toDataURL('image/png');
  const res = await fetch('/api/telegram/share', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: bearer,
    },
    body: JSON.stringify({
      chatId: trimmedChatId,
      reportText,
      pngBase64: pngDataUrl,
      fileName,
      caption,
      area: params.closure.area,
      ...(params.includeLocationPhoto && params.locationPhoto
        ? {
            locationPhotoDataUrl: params.locationPhoto.dataUrl,
            locationPhotoName: params.locationPhoto.fileName,
          }
        : {}),
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Server Telegram tidak tersedia pada hosting statis ini. Masukkan Token Bot Telegram pribadi Anda pada menu Pengaturan terlebih dahulu.',
    );
  }
  const data = (await res.json()) as ShareClosureToTelegramResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal membagikan dokumentasi ke Telegram.');
  }
  return data;
}
