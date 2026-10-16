/**
 * Mặc định luôn xác thực chứng chỉ TLS của máy chủ SMTP để chống MITM đọc/lấy
 * trộm thông tin đăng nhập SMTP. Chỉ khi máy chủ SMTP dùng chứng chỉ tự ký
 * mới đặt SMTP_ALLOW_INVALID_CERT=true.
 */
export function smtpTlsOptions(): { rejectUnauthorized: boolean } {
  return { rejectUnauthorized: process.env.SMTP_ALLOW_INVALID_CERT !== 'true' };
}
