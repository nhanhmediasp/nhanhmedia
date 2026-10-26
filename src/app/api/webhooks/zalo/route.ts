import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashZaloLinkCode, sendZaloText, verifyZaloSecret } from '@/lib/zalo';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    const settings = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
    if (!settings?.zaloBotToken || !verifyZaloSecret(req.headers.get('x-bot-api-secret-token'), settings.zaloWebhookSecret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
    if (Number(req.headers.get('content-length') || 0) > 16_384) return new NextResponse(null, { status: 413 });
    const raw = await req.text();
    if (raw.length > 16_384) return new NextResponse(null, { status: 413 });
    let body;
    try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
    const message = body?.message;
    // Ignore verification events, bot messages, groups and unsupported content.
    if (body?.event_name !== 'message.text.received' || message?.chat?.chat_type !== 'PRIVATE' || message?.from?.is_bot !== false) {
      return NextResponse.json({ ok: true });
    }
    const match = typeof message.text === 'string' ? /^\/connect ([a-f0-9]{32})$/.exec(message.text.trim()) : null;
    if (!match || typeof message.chat.id !== 'string' || message.chat.id.length > 256) return NextResponse.json({ ok: true });
    // Atomic consumption prevents concurrent delivery/replay from linking another account.
    const linked = await prisma.websiteSettings.updateMany({
      where: { id: 'default', zaloBotToken: settings.zaloBotToken, zaloLinkCodeHash: hashZaloLinkCode(match[1]), zaloLinkExpiresAt: { gt: new Date() } },
      data: { zaloAdminChatId: message.chat.id,
        zaloAdminName: typeof message.from.display_name === 'string' ? message.from.display_name.slice(0, 200) : 'Admin',
        zaloLinkCodeHash: null, zaloLinkExpiresAt: null },
    });
    if (linked.count > 0) {
      await sendZaloText(settings.zaloBotToken, message.chat.id, '✅ Đã liên kết tài khoản nhận thông báo. Quay lại website để bật thông báo Zalo.').catch(() => {});
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Không xử lý được webhook.' }, { status: 500 });
  }
}
