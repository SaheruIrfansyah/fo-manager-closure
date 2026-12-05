export const TELEGRAM_CHAT_ID_REGEX = /^(-?\d{1,32}|@[a-zA-Z0-9_]{5,32})$/;
export const TELEGRAM_BOT_TOKEN_REGEX = /^\d{5,16}:[A-Za-z0-9_-]{20,80}$/;
export const TELEGRAM_MAX_MESSAGE_LENGTH = 4096;

export function normalizeTelegramChatId(raw: string): string {
  return raw.trim();
}

export function isValidTelegramChatId(raw: string): boolean {
  const trimmed = normalizeTelegramChatId(raw);
  if (!trimmed || trimmed.length > 64) return false;
  return TELEGRAM_CHAT_ID_REGEX.test(trimmed);
}

export function isValidTelegramBotToken(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return false;
  return TELEGRAM_BOT_TOKEN_REGEX.test(trimmed);
}

export function redactTelegramToken(message: string, token: string): string {
  if (!token) return message;
  return message.split(token).join('[REDACTED]');
}

export function mapTelegramApiError(description: string): string {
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
    return 'Token Bot Telegram tidak valid atau sudah dicabut.';
  }
  return `Gagal mengirim ke Telegram: ${description}`;
}

/**
 * Splits a technical text report into Telegram-safe message chunks (<= 4096 chars)
 * preferring line boundaries so Tube/Core lines are never torn in half.
 */
export function splitTelegramMessage(
  text: string,
  maxLen: number = TELEGRAM_MAX_MESSAGE_LENGTH,
): string[] {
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

export function buildTelegramPhotoCaption(area: string, location: string): string {
  const safeArea = area.trim() || 'FO Closure';
  const safeLocation = location.trim();
  const base = safeLocation
    ? `Visual Splice Spreadsheet: ${safeArea}\nLokasi: ${safeLocation}`
    : `Visual Splice Spreadsheet: ${safeArea}`;
  return base.slice(0, 1024);
}
