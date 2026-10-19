import { prisma } from './db';
import { isSessionAllowed, type SessionUserRecord } from './session-policy';

// Cache ngắn để không truy vấn DB cho mọi request. TTL cũng là độ trễ tối đa
// khi thu hồi phiên trên instance khác (serverless).
const CACHE_TTL_MS = 10_000;
const cache = new Map<string, { at: number; user: SessionUserRecord | null }>();

async function loadUser(userId: string): Promise<SessionUserRecord | null> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.user;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true, sessionsValidAfter: true },
  });
  if (cache.size > 500) cache.clear();
  cache.set(userId, { at: Date.now(), user });
  return user;
}

/** Fail-closed: lỗi DB coi như phiên không hợp lệ. */
export async function isSessionActive(userId: string, iat: number | undefined): Promise<boolean> {
  try {
    return isSessionAllowed(await loadUser(userId), iat);
  } catch (error) {
    console.error('isSessionActive error:', error);
    return false;
  }
}

/** Thu hồi mọi token đã phát hành cho user (khoá, hạ quyền, đổi mật khẩu, đăng xuất). */
export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { sessionsValidAfter: new Date() },
  });
  cache.delete(userId);
}

export function forgetCachedSession(userId: string): void {
  cache.delete(userId);
}
