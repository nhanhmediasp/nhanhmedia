/**
 * Serialise một ô CSV an toàn cho Excel/Sheets/LibreOffice.
 * Ô bắt đầu bằng = + - @ TAB CR có thể bị hiểu là công thức, nên thêm dấu ' phía trước.
 */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}
