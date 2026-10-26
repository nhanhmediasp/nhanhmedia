import { randomBytes } from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { createAuditLog } from '@/lib/audit';
import { callZaloApi, hashZaloLinkCode, sendZaloText, ZaloApiError, ZALO_SECRET_MASK } from '@/lib/zalo';

export const runtime = 'nodejs';

function forbidden(req: Request) {
  return req.headers.get('x-user-role') !== 'admin';
}

function failure(error: unknown) {
  return NextResponse.json({ error: error instanceof ZaloApiError ? error.message : 'Không thể xử lý cài đặt Zalo.' }, { status: 400 });
}

export async function GET(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền cấu hình Zalo.' }, { status: 403 });
  try {
    const settings = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
    return NextResponse.json({
      enabled: settings?.zaloBotEnabled ?? false,
      token: settings?.zaloBotToken ? ZALO_SECRET_MASK : '',
      chatId: settings?.zaloAdminChatId ?? null,
      recipientName: settings?.zaloAdminName ?? null,
      linkPending: !!settings?.zaloLinkCodeHash && !!settings.zaloLinkExpiresAt && settings.zaloLinkExpiresAt.getTime() > Date.now(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return failure(error); }
}

export async function PUT(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền cấu hình Zalo.' }, { status: 403 });
  try {
    const body = await req.json();
    if (typeof body.enabled !== 'boolean' || typeof body.token !== 'string') {
      throw new ZaloApiError('Cấu hình gửi lên không hợp lệ.');
    }
    const old = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
    const token = body.token === ZALO_SECRET_MASK ? old?.zaloBotToken ?? null : body.token.trim() || null;
    if (token && !/^[A-Za-z0-9:_-]{8,512}$/.test(token)) throw new ZaloApiError('Bot Token không đúng định dạng.');
    if (body.enabled && !token) throw new ZaloApiError('Nhập Bot Token trước khi bật thông báo.');
    const changed = token !== (old?.zaloBotToken ?? null);
    // A new bot has a separate recipient identity and webhook secret.
    const reset = changed ? {
      zaloAdminChatId: null, zaloAdminName: null, zaloLinkCodeHash: null, zaloLinkExpiresAt: null,
      zaloWebhookSecret: token ? randomBytes(32).toString('hex') : null,
    } : {};
    const values = { zaloBotEnabled: body.enabled, zaloBotToken: token, ...reset };
    await prisma.websiteSettings.upsert({
      where: { id: 'default' }, create: { id: 'default', ...values }, update: values,
    });
    await createAuditLog({ action: 'UPDATE_ZALO_SETTINGS', actionLabel: 'Cập nhật Zalo Bot', module: 'settings',
      description: 'Đã cập nhật cấu hình Zalo Bot.', newValues: { enabled: body.enabled, tokenChanged: changed }, request: req });
    return GET(req);
  } catch (error) { return failure(error); }
}

export async function POST(req: Request) {
  if (forbidden(req)) return NextResponse.json({ error: 'Chỉ Admin có quyền cấu hình Zalo.' }, { status: 403 });
  try {
    const body = await req.json();
    const settings = await prisma.websiteSettings.findUnique({ where: { id: 'default' } });
    if (!settings?.zaloBotToken) throw new ZaloApiError('Lưu Bot Token trước khi thực hiện.');
    const token = settings.zaloBotToken;
    let result: unknown;
    switch (body.action) {
      case 'check':
        result = await callZaloApi(token, 'getMe');
        break;
      case 'webhook_info':
        result = await callZaloApi(token, 'getWebhookInfo');
        break;
      case 'set_webhook': {
        if (typeof body.webhookUrl !== 'string') throw new ZaloApiError('Thiếu URL webhook.');
        const url = new URL(body.webhookUrl);
        const siteOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || req.url).origin;
        if (url.origin !== siteOrigin) throw new ZaloApiError('URL webhook phải thuộc tên miền website đã cấu hình.');
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/api/webhooks/zalo') {
          throw new ZaloApiError('Webhook phải là URL HTTPS công khai của website, đường dẫn /api/webhooks/zalo.');
        }
        const secret = settings.zaloWebhookSecret || randomBytes(32).toString('hex');
        // Save before calling setWebhook: Zalo immediately sends a verification request.
        await prisma.websiteSettings.update({ where: { id: 'default' }, data: { zaloWebhookSecret: secret } });
        result = await callZaloApi(token, 'setWebhook', { url: url.toString(), secret_token: secret });
        break;
      }
      case 'delete_webhook':
        result = await callZaloApi(token, 'deleteWebhook');
        break;
      case 'link': {
        const code = randomBytes(16).toString('hex');
        const expiresAt = new Date(Date.now() + 10 * 60_000);
        await prisma.websiteSettings.update({ where: { id: 'default' }, data: {
          zaloLinkCodeHash: hashZaloLinkCode(code), zaloLinkExpiresAt: expiresAt,
        } });
        return NextResponse.json({ command: `/connect ${code}`, expiresAt }, { headers: { 'Cache-Control': 'no-store' } });
      }
      case 'unlink':
        await prisma.websiteSettings.update({ where: { id: 'default' }, data: {
          zaloAdminChatId: null, zaloAdminName: null, zaloLinkCodeHash: null, zaloLinkExpiresAt: null,
        } });
        result = { disconnected: true };
        break;
      case 'test_message':
        if (!settings.zaloAdminChatId) throw new ZaloApiError('Liên kết tài khoản nhận thông báo trước.');
        await sendZaloText(token, settings.zaloAdminChatId, '✅ Kết nối Zalo Bot thành công! Đây là tin nhắn thử từ Nhanh Media.');
        result = { sent: true };
        break;
      default: throw new ZaloApiError('Thao tác không hợp lệ.');
    }
    if (body.action !== 'check' && body.action !== 'webhook_info') {
      await createAuditLog({ action: 'ZALO_BOT_ACTION', actionLabel: 'Thao tác Zalo Bot', module: 'settings',
        description: `Zalo Bot: ${body.action}`, request: req });
    }
    return NextResponse.json({ result }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return failure(error); }
}
