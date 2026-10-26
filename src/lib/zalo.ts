import { createHash, timingSafeEqual } from 'crypto';
import { prisma } from '@/lib/db';

const API_BASE = 'https://bot-api.zaloplatforms.com';
export const ZALO_SECRET_MASK = '********';

export class ZaloApiError extends Error {
  constructor(message: string, public readonly code?: number) {
    super(message);
  }
}

type ZaloMethod = 'getMe' | 'setWebhook' | 'getWebhookInfo' | 'deleteWebhook' | 'sendMessage';

/** Never expose provider descriptions/errors: they can include the token-bearing URL. */
export async function callZaloApi<T>(token: string, method: ZaloMethod, body: Record<string, unknown> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/bot${encodeURIComponent(token).replace(/%3A/gi, ':')}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    throw new ZaloApiError('Không kết nối được Zalo. Hãy kiểm tra mạng và thử lại.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.ok !== true) {
    const code = typeof payload?.error_code === 'number' ? payload.error_code : response.status;
    const message = code === 401 ? 'Bot Token không hợp lệ. Hãy kiểm tra hoặc cấp lại token.'
      : code === 429 ? 'Bot đã vượt hạn mức Zalo. Vui lòng thử lại sau.'
      : 'Zalo từ chối yêu cầu. Kiểm tra token, người nhận và cấu hình bot.';
    throw new ZaloApiError(message, code);
  }
  return payload.result as T;
}

export function hashZaloLinkCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function verifyZaloSecret(received: string | null, expected: string | null | undefined): boolean {
  if (!received || !expected) return false;
  const actualBytes = Buffer.from(received);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

/** Strip only markup before decoding user data, so escaped customer text survives. */
export function telegramHtmlToZaloText(html: string): string {
  return html.replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function splitZaloText(text: string): string[] {
  const chunks: string[] = [];
  let chunk = '';
  for (const character of text) {
    // Conservative UTF-16 limit also avoids splitting emoji surrogate pairs.
    if (chunk.length + character.length > 2000) {
      chunks.push(chunk);
      chunk = '';
    }
    chunk += character;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

export async function sendZaloText(token: string, chatId: string, text: string): Promise<void> {
  const chunks = splitZaloText(text);
  if (!chunks.length) throw new ZaloApiError('Tin nhắn không được để trống.');
  for (const chunk of chunks) {
    await callZaloApi(token, 'sendMessage', { chat_id: chatId, text: chunk });
  }
}

export async function notifyZaloAdmin(html: string): Promise<boolean> {
  try {
    const settings = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
    if (!settings?.zaloBotEnabled || !settings.zaloBotToken || !settings.zaloAdminChatId) return false;
    await sendZaloText(settings.zaloBotToken, settings.zaloAdminChatId, telegramHtmlToZaloText(html));
    return true;
  } catch (error) {
    console.error('[Zalo] Notification failed:', error instanceof ZaloApiError ? error.message : 'Không đọc được cấu hình bot.');
    return false;
  }
}
