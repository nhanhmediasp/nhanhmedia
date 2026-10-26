import { after } from 'next/server';
import { prisma } from '@/lib/db';
import { getAdminChatId, sendTelegramMessage } from '@/lib/telegram';
import { sendZaloText } from '@/lib/zalo';
import { BOT_CHANNELS, BOT_EVENTS, renderBotTemplate, splitBotText, type BotChannel, type BotEvent, type BotEventData } from '@/lib/bot-template-catalog';

export function formatBotDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function formatBotMoney(value: number): string {
  return `${value.toLocaleString('vi-VN')}đ`;
}

export function orderBotData(order: {
  orderCode: string; price: number; customPrice?: number | null;
  startDate: Date | string; endDate: Date | string;
  customer: { name: string; phone?: string | null } | null;
  product?: { name: string } | null; variant?: { name: string } | null;
}): BotEventData {
  return { order_code: order.orderCode, customer_name: order.customer?.name,
    customer_phone: order.customer?.phone, product_name: order.product?.name, variant_name: order.variant?.name,
    price: formatBotMoney(order.customPrice ?? order.price), start_date: formatBotDate(order.startDate), end_date: formatBotDate(order.endDate) };
}

export function projectBotData(project: {
  name: string; progress: number; startDate: Date | string; endDate: Date | string | null; status: string;
}): BotEventData {
  const statuses: Record<string, string> = { running: 'Đang chạy', completed: 'Hoàn thành', paused: 'Tạm dừng' };
  return { project_name: project.name, progress: project.progress, start_date: formatBotDate(project.startDate),
    end_date: formatBotDate(project.endDate), project_status: statuses[project.status] || project.status };
}

/** Test messages deliberately bypass the automatic-notifications switch. */
export async function sendBotTemplateText(channel: BotChannel, text: string, test = false): Promise<'sent' | 'disabled'> {
  const settings = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
  if (channel === 'zalo') {
    if (!test && !settings?.zaloBotEnabled) return 'disabled';
    if (!settings?.zaloBotToken || !settings.zaloAdminChatId) throw new Error('Kết nối bot và liên kết tài khoản Zalo nhận tin trước.');
    await sendZaloText(settings.zaloBotToken, settings.zaloAdminChatId, text);
  } else {
    const chatId = await getAdminChatId();
    if (!chatId) throw new Error('Cấu hình Telegram Bot và Admin Chat ID trước.');
    for (const part of splitBotText(text, 4096)) {
      if (!await sendTelegramMessage({ chatId, text: part, parseMode: null })) {
        throw new Error('Không gửi được tin Telegram. Kiểm tra token, người nhận và kết nối.');
      }
    }
  }
  return 'sent';
}

/** A channel failure never rejects the business operation or suppresses the other channel. */
export async function notifyBotEvent(event: BotEvent, data: BotEventData): Promise<void> {
  try {
    const [templates, settings] = await Promise.all([
      prisma.botMessageTemplate.findMany({ where: { event } }),
      prisma.websiteSettings.findUnique({ where: { id: 'default' }, select: { siteName: true } }),
    ]);
    const values: BotEventData = {
      ...data, company_name: settings?.siteName || 'Nhanh Media',
      website_url: process.env.NEXT_PUBLIC_APP_URL || '',
      event_time: new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
    };
    await Promise.allSettled(BOT_CHANNELS.map(async (channel) => {
      const template = templates.find((item) => item.channel === channel);
      if (template?.enabled === false) return;
      try {
        const text = renderBotTemplate(event, template?.body ?? BOT_EVENTS[event].body, values);
        await sendBotTemplateText(channel, text);
      } catch {
        // Do not log provider responses, tokens, message bodies or customer data.
        console.error(`[Bot notification] ${channel}/${event}: delivery failed.`);
      }
    }));
  } catch {
    console.error(`[Bot notification] ${event}: cannot load settings.`);
  }
}

export function scheduleBotEvent(event: BotEvent, data: BotEventData): void {
  after(() => notifyBotEvent(event, data));
}
