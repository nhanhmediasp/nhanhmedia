import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { createAuditLog } from '@/lib/audit';
import { BOT_CHANNELS, BOT_EVENTS, isBotChannel, isBotEvent, renderBotTemplate, sampleBotData, validateBotTemplate } from '@/lib/bot-template-catalog';
import { sendBotTemplateText } from '@/lib/bot-template-notifications';

export const runtime = 'nodejs';

class InvalidTemplate extends Error {}

function parseTemplate(value: unknown) {
  if (!value || typeof value !== 'object') throw new InvalidTemplate('Dữ liệu mẫu tin không hợp lệ.');
  const body = value as Record<string, unknown>;
  if (!isBotChannel(body.channel) || !isBotEvent(body.event) || typeof body.body !== 'string' || typeof body.enabled !== 'boolean') {
    throw new InvalidTemplate('Chọn đúng kênh, loại thông báo và nội dung mẫu.');
  }
  const problem = validateBotTemplate(body.event, body.body);
  if (problem) throw new InvalidTemplate(problem);
  // Also validate the exact sample that will be previewed or sent for testing.
  renderBotTemplate(body.event, body.body, sampleBotData(body.event));
  return { channel: body.channel, event: body.event, body: body.body.trim(), enabled: body.enabled };
}

function forbidden(req: Request) {
  return req.headers.get('x-user-role') !== 'admin';
}

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền xem mẫu tin Bot.' }, { status: 403 });
  try {
    const [saved, settings] = await Promise.all([
      prisma.botMessageTemplate.findMany(),
      prisma.websiteSettings.findUnique({ where: { id: 'default' } }),
    ]);
    const templates = BOT_CHANNELS.flatMap((channel) => Object.entries(BOT_EVENTS).map(([event, definition]) => {
      const item = saved.find((row) => row.channel === channel && row.event === event);
      return { channel, event, body: item?.body ?? definition.body, enabled: item?.enabled ?? true, updatedAt: item?.updatedAt ?? null };
    }));
    return NextResponse.json({ templates, connections: {
      zalo: { ready: !!settings?.zaloBotToken && !!settings?.zaloAdminChatId, enabled: settings?.zaloBotEnabled ?? false },
      telegram: { ready: !!(settings?.telegramBotToken?.trim() || process.env.TELEGRAM_BOT_TOKEN?.trim()) &&
        !!(settings?.telegramAdminChatId?.trim() || process.env.TELEGRAM_ADMIN_CHAT_ID?.trim()), enabled: true },
    } }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Không tải được mẫu tin Bot. Hãy kiểm tra database đã cập nhật migration.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền sửa mẫu tin Bot.' }, { status: 403 });
  try {
    const template = parseTemplate(await req.json());
    const key = { channel: template.channel, event: template.event };
    const old = await prisma.botMessageTemplate.findUnique({ where: { channel_event: key } });
    const saved = await prisma.botMessageTemplate.upsert({
      where: { channel_event: key }, create: template, update: { body: template.body, enabled: template.enabled },
    });
    await createAuditLog({ action: 'UPDATE_BOT_TEMPLATE', actionLabel: 'Sửa mẫu tin thông báo Bot', module: 'settings',
      entityType: 'BotMessageTemplate', entityId: saved.id, entityName: `${template.channel}: ${BOT_EVENTS[template.event].label}`,
      description: 'Đã cập nhật nội dung và trạng thái mẫu tin Bot.',
      oldValues: { body: old?.body ?? BOT_EVENTS[template.event].body, enabled: old?.enabled ?? true },
      newValues: { body: saved.body, enabled: saved.enabled }, request: req });
    return NextResponse.json({ template: { ...template, updatedAt: saved.updatedAt } }, { headers: noStore });
  } catch (error) {
    return NextResponse.json({ error: error instanceof InvalidTemplate ? error.message : 'Không lưu được mẫu tin Bot.' },
      { status: error instanceof InvalidTemplate || error instanceof SyntaxError ? 400 : 500 });
  }
}

export async function POST(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền gửi thử tin Bot.' }, { status: 403 });
  let template;
  try { template = parseTemplate(await req.json()); }
  catch (error) {
    return NextResponse.json({ error: error instanceof InvalidTemplate ? error.message : 'Mẫu tin không hợp lệ.' }, { status: 400 });
  }
  try {
    const text = renderBotTemplate(template.event, template.body, sampleBotData(template.event));
    await sendBotTemplateText(template.channel, `[TIN THỬ · DỮ LIỆU MINH HỌA]\n\n${text}`, true);
    await createAuditLog({ action: 'TEST_BOT_TEMPLATE', actionLabel: 'Gửi thử mẫu tin Bot', module: 'settings',
      description: `Gửi thử mẫu ${BOT_EVENTS[template.event].label} qua ${template.channel} bằng dữ liệu minh họa.`, request: req });
    return NextResponse.json({ message: 'Đã gửi tin thử bằng dữ liệu minh họa. Mẫu chưa lưu vẫn cần bấm Lưu mẫu.' }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: 'Không gửi được tin thử. Kiểm tra kết nối bot, tài khoản nhận tin và hạn mức gửi.' }, { status: 502 });
  }
}
