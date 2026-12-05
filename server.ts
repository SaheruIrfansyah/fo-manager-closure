import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const TELEGRAM_CHAT_ID_REGEX = /^(-?\d{1,32}|@[a-zA-Z0-9_]{5,32})$/;
const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;
const MAX_PNG_BYTES = 5 * 1024 * 1024;
const MAX_LOCATION_PHOTO_BYTES = 500 * 1024;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
  };
}

interface TelegramChatSummary {
  id: string;
  title: string;
  type: string;
  username: string;
}

interface TelegramUpdateItem {
  update_id?: number;
  message?: {
    text?: string;
    date?: number;
    chat?: Record<string, unknown>;
  };
  channel_post?: {
    text?: string;
    date?: number;
    chat?: Record<string, unknown>;
  };
  my_chat_member?: {
    chat?: Record<string, unknown>;
  };
}

function loadFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return '';
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseApiKey();

function getTelegramToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function redactSecret(message: string, token: string): string {
  if (!token) return message;
  return message.split(token).join('[REDACTED]');
}

function isValidTelegramChatId(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return false;
  return TELEGRAM_CHAT_ID_REGEX.test(trimmed);
}

function splitTelegramMessage(text: string, maxLen: number = TELEGRAM_MAX_MESSAGE_LENGTH): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const lines = normalized.split('\n');
  const chunks: string[] = [];
  let current = '';

  for (const line of lines) {
    if (line.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < line.length; i += maxLen) {
        chunks.push(line.slice(i, i + maxLen));
      }
      continue;
    }

    const candidate = current ? `${current}\n${line}` : line;
    if (candidate.length <= maxLen) {
      current = candidate;
    } else {
      if (current) chunks.push(current);
      current = line;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

function sanitizeImageFilename(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, '_')
    .slice(0, 80);
  return cleaned || fallback;
}

function decodePngBase64(input: unknown): Buffer | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const stripped = input.trim().replace(/^data:image\/png;base64,/, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) return null;
  const buf = Buffer.from(stripped, 'base64');
  if (buf.length < 8 || buf.length > MAX_PNG_BYTES) return null;
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47
  ) {
    return null;
  }
  return buf;
}

function decodeLocationPhotoDataUrl(
  input: unknown,
): { buffer: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | null {
  if (typeof input !== 'string' || !input.trim()) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(input.trim());
  if (!match) return null;
  const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_LOCATION_PHOTO_BYTES) return null;
  return { buffer, mimeType };
}

function mapTelegramErrorToIndonesian(description: string): string {
  const lower = description.toLowerCase();
  if (lower.includes('chat not found')) {
    return 'Chat ID tidak ditemukan. Pastikan Anda sudah membuka bot dan mengirim /start (atau sudah menambahkan bot ke grup tujuan).';
  }
  if (lower.includes('bot was blocked')) {
    return 'Pengiriman ditolak karena bot diblokir oleh pengguna tujuan.';
  }
  if (lower.includes('not enough rights') || lower.includes('have no rights')) {
    return 'Bot tidak memiliki izin mengirim pesan/gambar di grup atau channel tersebut.';
  }
  if (lower.includes('unauthorized')) {
    return 'TELEGRAM_BOT_TOKEN tidak valid atau sudah dicabut.';
  }
  return `Gagal mengirim ke Telegram: ${description}`;
}

function extractChatSummary(chat: Record<string, unknown> | undefined): TelegramChatSummary | null {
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

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Autentikasi diperlukan. Silakan masuk dengan akun Google terlebih dahulu.',
    });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'Token autentikasi tidak valid.' });
    return;
  }

  if (!FIREBASE_WEB_API_KEY) {
    res.status(500).json({ error: 'Konfigurasi Firebase server belum tersedia.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!verifyRes.ok) {
      res.status(401).json({
        error: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
      });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const account = payload.users?.[0];
    if (!account?.localId || account.disabled || account.emailVerified !== true) {
      res.status(403).json({
        error: 'Akun Google belum terverifikasi atau tidak aktif.',
      });
      return;
    }

    req.authUser = {
      uid: account.localId,
      email: account.email || '',
    };
    next();
  } catch {
    res.status(401).json({
      error: 'Gagal memverifikasi sesi login Firebase.',
    });
  }
}

async function callTelegramJson(
  token: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<{ ok: boolean; result?: unknown; description?: string; error_code?: number }> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return (await response.json()) as {
    ok: boolean;
    result?: unknown;
    description?: string;
    error_code?: number;
  };
}

async function sendTelegramPhoto(
  token: string,
  chatId: string,
  imageBuffer: Buffer,
  mimeType: string,
  fileName: string,
  caption: string,
): Promise<{ ok: boolean; description?: string }> {
  const form = new FormData();
  form.append('chat_id', chatId);
  if (caption) {
    form.append('caption', caption.slice(0, 1024));
  }
  form.append('photo', new Blob([new Uint8Array(imageBuffer)], { type: mimeType }), fileName);

  const response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  return (await response.json()) as { ok: boolean; description?: string };
}

const discoveredTelegramChats = new Map<string, TelegramChatSummary>();
let lastProcessedUpdateId = 0;
let pollingConflictPausedUntil = 0;
let pollInFlight = false;

async function processTelegramUpdates(token: string, replyToCommands: boolean): Promise<void> {
  const params: Record<string, unknown> = {
    limit: 30,
    allowed_updates: ['message', 'channel_post', 'my_chat_member'],
  };
  if (lastProcessedUpdateId > 0) {
    params.offset = lastProcessedUpdateId + 1;
  }

  const data = await callTelegramJson(token, 'getUpdates', params);
  if (!data.ok || !Array.isArray(data.result)) {
    if (data.error_code === 409) {
      pollingConflictPausedUntil = Date.now() + 60_000;
    }
    return;
  }

  // Track latest /start or /id command per chat in this batch so we don't spam replies
  const commandChatToReply = new Map<string, TelegramChatSummary>();

  for (const rawUpdate of data.result) {
    if (!rawUpdate || typeof rawUpdate !== 'object') continue;
    const update = rawUpdate as TelegramUpdateItem;
    if (typeof update.update_id === 'number' && update.update_id > lastProcessedUpdateId) {
      lastProcessedUpdateId = update.update_id;
    }

    const chatObj =
      update.message?.chat || update.channel_post?.chat || update.my_chat_member?.chat;
    const summary = extractChatSummary(chatObj);
    if (summary) {
      discoveredTelegramChats.set(summary.id, summary);
    }

    if (!replyToCommands || !summary) continue;
    const msgText = (update.message?.text || update.channel_post?.text || '').trim().toLowerCase();
    const msgDateSec = update.message?.date || update.channel_post?.date || 0;
    const isRecent = msgDateSec === 0 || Date.now() / 1000 - msgDateSec <= 86400;
    if (
      isRecent &&
      (msgText.startsWith('/start') || msgText.startsWith('/id') || msgText.startsWith('/chatid'))
    ) {
      commandChatToReply.set(summary.id, summary);
    }
  }

  for (const [chatId] of commandChatToReply) {
    const replyText = [
      'FO Closure Manager Bot aktif!',
      '',
      `Chat ID Anda: ${chatId}`,
      '',
      'Salin Chat ID di atas ke menu Pengaturan -> Integrasi Bot Telegram pada aplikasi FO Closure Manager, atau klik "Deteksi Chat Terbaru" di aplikasi.',
    ].join('\n');

    await callTelegramJson(token, 'sendMessage', {
      chat_id: chatId,
      text: replyText,
      disable_web_page_preview: true,
    });
  }
}

function startTelegramCommandPoller(): void {
  const runTick = async () => {
    const token = getTelegramToken();
    if (!token || pollInFlight || Date.now() < pollingConflictPausedUntil) {
      return;
    }
    pollInFlight = true;
    try {
      await processTelegramUpdates(token, true);
    } catch {
      // Transient Telegram polling errors are ignored silently to avoid crashing or leaking token
    } finally {
      pollInFlight = false;
    }
  };

  void runTick();
  setInterval(() => {
    void runTick();
  }, 4000);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'FO Closure Manager',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/telegram/status', requireFirebaseAuth, async (_req, res) => {
    const token = getTelegramToken();
    if (!token) {
      res.json({
        configured: false,
        message: 'TELEGRAM_BOT_TOKEN belum terbaca di server. Pastikan Secret bernama TELEGRAM_BOT_TOKEN sudah disimpan di Settings -> Secrets.',
      });
      return;
    }

    try {
      const data = await callTelegramJson(token, 'getMe');
      if (!data.ok || !data.result || typeof data.result !== 'object') {
        res.status(502).json({
          configured: false,
          error: mapTelegramErrorToIndonesian(data.description || 'Unauthorized'),
        });
        return;
      }
      const bot = data.result as { username?: string; first_name?: string };
      res.json({
        configured: true,
        botUsername: bot.username || '',
        botName: bot.first_name || 'Bot Telegram',
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Kesalahan jaringan ke Telegram.';
      res.status(502).json({
        configured: false,
        error: redactSecret(raw, token),
      });
    }
  });

  app.get('/api/telegram/chats', requireFirebaseAuth, async (_req, res) => {
    const token = getTelegramToken();
    if (!token) {
      res.status(503).json({
        error: 'TELEGRAM_BOT_TOKEN belum terbaca di server. Pastikan Secret bernama TELEGRAM_BOT_TOKEN sudah disimpan di Settings -> Secrets.',
      });
      return;
    }

    try {
      await processTelegramUpdates(token, true);
      res.json({ chats: Array.from(discoveredTelegramChats.values()) });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gagal menghubungi API Telegram.';
      res.status(502).json({ error: redactSecret(raw, token) });
    }
  });

  app.post('/api/telegram/share', requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
    const token = getTelegramToken();
    if (!token) {
      res.status(503).json({
        error:
          'TELEGRAM_BOT_TOKEN belum terbaca di server. Tambahkan secret TELEGRAM_BOT_TOKEN di AI Studio Settings -> Secrets terlebih dahulu.',
      });
      return;
    }

    const body = req.body as {
      chatId?: unknown;
      reportText?: unknown;
      pngBase64?: unknown;
      fileName?: unknown;
      caption?: unknown;
      locationPhotoDataUrl?: unknown;
      locationPhotoName?: unknown;
      area?: unknown;
    };

    if (!isValidTelegramChatId(body?.chatId)) {
      res.status(400).json({
        error: 'Chat ID Telegram tidak valid. Gunakan angka ID (contoh: 123456789 atau -100...) atau @username_channel.',
      });
      return;
    }
    const chatId = body.chatId.trim();

    if (
      typeof body?.reportText !== 'string' ||
      !body.reportText.trim() ||
      body.reportText.length > 30000
    ) {
      res.status(400).json({
        error: 'Laporan teks teknis kosong atau melebihi batas panjang yang diizinkan.',
      });
      return;
    }

    const pngBuffer = decodePngBase64(body?.pngBase64);
    if (!pngBuffer) {
      res.status(400).json({
        error: 'Gambar visual spreadsheet PNG tidak valid atau melebihi batas 5 MB.',
      });
      return;
    }

    const safeFileName = sanitizeImageFilename(body?.fileName, 'splice-closure.png');
    const caption =
      typeof body?.caption === 'string' ? body.caption.trim().slice(0, 1024) : '';
    const areaLabel = typeof body?.area === 'string' ? body.area.trim().slice(0, 120) : '';

    let locationPhoto: { buffer: Buffer; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | null =
      null;
    if (body?.locationPhotoDataUrl !== undefined && body.locationPhotoDataUrl !== null && body.locationPhotoDataUrl !== '') {
      locationPhoto = decodeLocationPhotoDataUrl(body.locationPhotoDataUrl);
      if (!locationPhoto) {
        res.status(400).json({
          error: 'Format foto lokasi tidak valid atau melebihi batas 500 KB.',
        });
        return;
      }
    }

    try {
      const photoRes = await sendTelegramPhoto(
        token,
        chatId,
        pngBuffer,
        'image/png',
        safeFileName,
        caption,
      );
      if (!photoRes.ok) {
        res.status(400).json({
          error: mapTelegramErrorToIndonesian(photoRes.description || 'Gagal mengirim gambar PNG.'),
        });
        return;
      }

      const chunks = splitTelegramMessage(body.reportText);
      for (const chunk of chunks) {
        const msgRes = await callTelegramJson(token, 'sendMessage', {
          chat_id: chatId,
          text: chunk,
          disable_web_page_preview: true,
        });
        if (!msgRes.ok) {
          res.status(400).json({
            error: mapTelegramErrorToIndonesian(msgRes.description || 'Gagal mengirim laporan teks.'),
          });
          return;
        }
      }

      let sentLocationPhoto = false;
      if (locationPhoto) {
        const ext =
          locationPhoto.mimeType === 'image/png'
            ? 'png'
            : locationPhoto.mimeType === 'image/webp'
              ? 'webp'
              : 'jpg';
        const locName = sanitizeImageFilename(body?.locationPhotoName, `foto-lokasi.${ext}`);
        const locCaption = areaLabel ? `Foto Lokasi Closure: ${areaLabel}` : 'Foto Lokasi Closure';
        const locRes = await sendTelegramPhoto(
          token,
          chatId,
          locationPhoto.buffer,
          locationPhoto.mimeType,
          locName,
          locCaption,
        );
        if (locRes.ok) {
          sentLocationPhoto = true;
        }
      }

      res.json({
        ok: true,
        sentMessages: chunks.length,
        sentLocationPhoto,
      });
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Gagal menghubungi server Telegram.';
      res.status(502).json({
        error: redactSecret(raw, token),
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const isHostedPreview = Boolean(
      process.env.APPLET_ID ||
        process.env.K_SERVICE ||
        process.env.CLOUD_RUN_TIMEOUT_SECONDS ||
        process.env.CONTROL_PLANE_PORT,
    );
    const disableHmr = process.env.DISABLE_HMR === 'true' || isHostedPreview;
    if (disableHmr) {
      process.env.DISABLE_HMR = 'true';
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : {},
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const safeClientCode = transformed.code
            .replace('const socket = options.createConnection();', 'return;')
            .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));');
          res.type('application/javascript').send(safeClientCode);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*splat', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FO Closure Manager server listening on http://0.0.0.0:${PORT}`);
    startTelegramCommandPoller();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
