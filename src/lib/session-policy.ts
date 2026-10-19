/**
 * Chính sách thu hồi phiên đăng nhập (thuần logic, không phụ thuộc DB/Next để test được).
 *
 * JWT là stateless nên không thể "huỷ" trực tiếp. Thay vào đó mỗi user có mốc
 * `sessionsValidAfter`: mọi token phát hành (iat) trước mốc này đều bị từ chối.
 * Mốc được đặt khi khoá/hạ quyền/đổi mật khẩu/đăng xuất; xoá user thì lookup trả null.
 */
export interface SessionUserRecord {
  role: string;
  status: string;
  sessionsValidAfter: Date | null;
}

export function isSessionAllowed(
  user: SessionUserRecord | null | undefined,
  tokenIssuedAtSeconds: number | undefined
): boolean {
  if (!user) return false;
  if (user.status !== 'active') return false;
  if (user.role !== 'admin') return false;
  if (user.sessionsValidAfter) {
    // Token không có iat (không do server này ký) thì coi như không hợp lệ.
    if (typeof tokenIssuedAtSeconds !== 'number' || !Number.isFinite(tokenIssuedAtSeconds)) return false;
    if (tokenIssuedAtSeconds * 1000 < user.sessionsValidAfter.getTime()) return false;
  }
  return true;
}
