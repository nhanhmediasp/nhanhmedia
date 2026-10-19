import crypto from 'crypto';

export const MIN_SEED_PASSWORD_LENGTH = 12;

/**
 * Mật khẩu admin cho seed. Không còn mật khẩu mặc định cố định.
 * - Có SEED_ADMIN_PASSWORD: dùng (tối thiểu 12 ký tự, không nằm trong danh sách yếu).
 * - Production mà thiếu: từ chối.
 * - Dev mà thiếu: sinh ngẫu nhiên để in ra một lần.
 */
const WEAK = new Set(['123456', '12345678', 'password', 'admin', 'admin123']);

export function resolveSeedAdminPassword(env: Record<string, string | undefined>): {
  password: string;
  generated: boolean;
} {
  const provided = env.SEED_ADMIN_PASSWORD;
  if (provided) {
    if (provided.length < MIN_SEED_PASSWORD_LENGTH || WEAK.has(provided.toLowerCase())) {
      throw new Error(`SEED_ADMIN_PASSWORD phải có ít nhất ${MIN_SEED_PASSWORD_LENGTH} ký tự và không phải mật khẩu yếu.`);
    }
    return { password: provided, generated: false };
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('Production bắt buộc đặt SEED_ADMIN_PASSWORD; seed không dùng mật khẩu mặc định.');
  }
  return { password: crypto.randomBytes(12).toString('base64url'), generated: true };
}
