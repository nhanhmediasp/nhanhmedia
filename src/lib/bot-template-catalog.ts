/** Shared by the editor and server. Templates are plain text, never executable code. */
export const BOT_CHANNELS = ['zalo', 'telegram'] as const;
export type BotChannel = typeof BOT_CHANNELS[number];

export const BOT_VARIABLES: Record<string, { label: string; sample: string }> = {
  company_name: { label: 'Tên website', sample: 'Nhanh Media' },
  website_url: { label: 'Địa chỉ website', sample: 'https://example.com' },
  event_time: { label: 'Thời điểm thông báo', sample: '26/10/2026 10:30' },
  order_code: { label: 'Mã đơn hàng', sample: 'NM00123' },
  customer_name: { label: 'Tên khách hàng', sample: 'Nguyễn Văn A' },
  customer_phone: { label: 'Số điện thoại', sample: '0900000000' },
  product_name: { label: 'Tên dịch vụ', sample: 'Canva Pro' },
  variant_name: { label: 'Tên gói', sample: '12 tháng' },
  price: { label: 'Giá đơn hàng', sample: '300.000đ' },
  start_date: { label: 'Ngày bắt đầu', sample: '26/10/2026' },
  end_date: { label: 'Ngày hết hạn', sample: '26/10/2027' },
  amount_received: { label: 'Số tiền vừa nhận', sample: '100.000đ' },
  amount_paid: { label: 'Tổng đã thanh toán', sample: '200.000đ' },
  order_status: { label: 'Trạng thái đơn', sample: 'Đang xử lý' },
  payment_content: { label: 'Nội dung chuyển khoản', sample: 'Thanh toan NM00123' },
  bank_name: { label: 'Ngân hàng', sample: 'Vietcombank' },
  bank_account: { label: 'Số tài khoản nhận', sample: '0000000000' },
  days_remaining: { label: 'Số ngày còn lại', sample: '3' },
  days_overdue: { label: 'Số ngày quá hạn', sample: '2' },
  project_name: { label: 'Tên dự án', sample: 'Website giới thiệu công ty' },
  progress: { label: 'Tiến độ (%)', sample: '65' },
  project_status: { label: 'Trạng thái dự án', sample: 'Đang chạy' },
};

const common = ['company_name', 'website_url', 'event_time'];
const order = ['order_code', 'customer_name', 'customer_phone', 'product_name', 'variant_name', 'price', 'start_date', 'end_date'];
const project = ['project_name', 'progress', 'start_date', 'end_date', 'project_status'];

export const BOT_EVENTS = {
  order_created: {
    label: 'Đơn hàng mới', group: 'Đơn hàng', variables: [...common, ...order],
    body: '🛍️ ĐƠN HÀNG MỚI\n\nMã đơn: {{order_code}}\nDịch vụ: {{product_name}} ({{variant_name}})\nKhách hàng: {{customer_name}}\nĐiện thoại: {{customer_phone}}\nGiá tiền: {{price}}\nThời hạn: {{start_date}} → {{end_date}}',
  },
  payment_received: {
    label: 'Thanh toán đã khớp đơn', group: 'Thanh toán', variables: [...common, ...order, 'amount_received', 'amount_paid', 'order_status', 'payment_content', 'bank_name', 'bank_account'],
    body: '🎉 NHẬN THANH TOÁN SEPAY\n\nMã đơn: {{order_code}}\nKhách hàng: {{customer_name}}\nVừa nhận: +{{amount_received}}\nTổng đã nhận: {{amount_paid}} / {{price}}\nTrạng thái: {{order_status}}\nNội dung CK: {{payment_content}}',
  },
  payment_unmatched: {
    label: 'Thanh toán chưa khớp đơn', group: 'Thanh toán', variables: [...common, 'amount_received', 'payment_content', 'bank_name', 'bank_account'],
    body: '⚠️ NHẬN TIỀN CHƯA KHỚP ĐƠN\n\nVừa nhận: +{{amount_received}}\nNội dung CK: {{payment_content}}\nNgân hàng: {{bank_name}}\nTài khoản: {{bank_account}}\n\nVui lòng kiểm tra đối soát trên website.',
  },
  order_expiring: {
    label: 'Đơn hàng sắp hết hạn', group: 'Nhắc hạn', variables: [...common, ...order, 'days_remaining'],
    body: '⏰ NHẮC HẠN DỊCH VỤ\n\nKhách hàng: {{customer_name}}\nDịch vụ: {{product_name}} ({{variant_name}})\nMã đơn: {{order_code}}\nNgày hết hạn: {{end_date}}\nCòn lại: {{days_remaining}} ngày\n\nLiên hệ {{company_name}} để gia hạn nhé.',
  },
  order_expired: {
    label: 'Đơn hàng đã hết hạn', group: 'Nhắc hạn', variables: [...common, ...order],
    body: '🔴 DỊCH VỤ ĐÃ HẾT HẠN\n\nMã đơn: {{order_code}}\nKhách hàng: {{customer_name}}\nDịch vụ: {{product_name}} ({{variant_name}})\nNgày hết hạn: {{end_date}}',
  },
  project_created: {
    label: 'Dự án mới', group: 'Dự án', variables: [...common, ...project],
    body: '📂 DỰ ÁN MỚI\n\nTên dự án: {{project_name}}\nNgày bắt đầu: {{start_date}}\nHạn hoàn thành: {{end_date}}\nTrạng thái: {{project_status}}',
  },
  project_due: {
    label: 'Dự án sắp tới hạn', group: 'Dự án', variables: [...common, ...project, 'days_remaining'],
    body: '⚠️ DỰ ÁN SẮP TỚI HẠN\n\nTên dự án: {{project_name}}\nTiến độ: {{progress}}%\nHạn hoàn thành: {{end_date}}\nCòn lại: {{days_remaining}} ngày',
  },
  project_overdue: {
    label: 'Dự án quá hạn', group: 'Dự án', variables: [...common, ...project, 'days_overdue'],
    body: '🔴 DỰ ÁN ĐÃ QUÁ HẠN\n\nTên dự án: {{project_name}}\nTiến độ: {{progress}}%\nHạn hoàn thành: {{end_date}}\nĐã quá hạn: {{days_overdue}} ngày',
  },
} as const;

export type BotEvent = keyof typeof BOT_EVENTS;
export type BotEventData = Record<string, string | number | null | undefined>;
export interface BotTemplate { channel: BotChannel; event: BotEvent; body: string; enabled: boolean }

export function isBotChannel(value: unknown): value is BotChannel {
  return value === 'zalo' || value === 'telegram';
}

export function isBotEvent(value: unknown): value is BotEvent {
  return typeof value === 'string' && Object.hasOwn(BOT_EVENTS, value);
}

export function validateBotTemplate(event: BotEvent, body: string): string | null {
  if (!body.trim()) return 'Nội dung tin nhắn không được để trống.';
  if (body.length > 4000) return 'Mẫu tin nhắn tối đa 4.000 ký tự.';
  const allowed: readonly string[] = BOT_EVENTS[event].variables;
  for (const match of body.matchAll(/{{([\s\S]*?)}}/g)) {
    const name = match[1].trim();
    if (!allowed.includes(name)) return `Biến {{${name.slice(0, 80)}}} không dùng được cho loại thông báo này.`;
  }
  if (/{{|}}/.test(body.replace(/{{[\s\S]*?}}/g, ''))) return 'Biến phải có dạng {{ten_bien}} với đủ hai dấu ngoặc ở mỗi bên.';
  return null;
}

export function renderBotTemplate(event: BotEvent, body: string, data: BotEventData): string {
  const error = validateBotTemplate(event, body);
  if (error) throw new Error(error);
  const text = body.replace(/{{([\s\S]*?)}}/g, (_, raw: string) => {
    const key = raw.trim();
    const value = Object.hasOwn(data, key) ? data[key] : null;
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }).trim();
  if (text.length > 16000) throw new Error('Tin sau khi điền dữ liệu vượt quá 16.000 ký tự. Hãy rút gọn mẫu.');
  return text;
}

export function sampleBotData(event: BotEvent): BotEventData {
  return Object.fromEntries(BOT_EVENTS[event].variables.map((name) => [name, BOT_VARIABLES[name].sample]));
}

export function splitBotText(text: string, limit: number): string[] {
  const parts: string[] = [];
  let part = '';
  for (const char of text) {
    if (part.length + char.length > limit) { parts.push(part); part = ''; }
    part += char;
  }
  if (part) parts.push(part);
  return parts;
}
