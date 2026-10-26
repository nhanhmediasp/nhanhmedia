import assert from 'node:assert/strict';
import { prisma } from './db';
import { callZaloApi, hashZaloLinkCode, notifyZaloAdmin, sendZaloText, splitZaloText, telegramHtmlToZaloText, verifyZaloSecret } from './zalo';
import { notifyAdminBots } from './bot-notifications';
import { GET, PUT, POST as settingsPost } from '../app/api/settings/zalo/route';
import { POST as webhookPost } from '../app/api/webhooks/zalo/route';
import { GET as websiteGet } from '../app/api/settings/website/route';

async function main() {
  type Row = Awaited<ReturnType<typeof prisma.websiteSettings.findUnique>>;
  let row = {
    id: 'default', zaloBotEnabled: true, zaloBotToken: '12345678:example_secret',
    zaloWebhookSecret: 'webhook_secret_1234', zaloAdminChatId: null, zaloAdminName: null,
    zaloLinkCodeHash: null, zaloLinkExpiresAt: null, telegramBotToken: '123:telegram', telegramAdminChatId: 'telegram-admin',
  } as NonNullable<Row>;
  const originals = {
    fetch: globalThis.fetch,
    findUnique: prisma.websiteSettings.findUnique,
    upsert: prisma.websiteSettings.upsert,
    update: prisma.websiteSettings.update,
    updateMany: prisma.websiteSettings.updateMany,
    audit: prisma.auditLog.create,
    user: prisma.user.findFirst,
  };
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  let failZalo = false;
  const admin = { 'x-user-role': 'admin', 'x-user-id': 'test-admin', 'x-user-name': 'Test Admin', 'Content-Type': 'application/json' };
  const req = (body: unknown, headers: Record<string, string> = admin) => new Request('https://example.test/api/settings/zalo', {
    method: 'POST', headers, body: JSON.stringify(body),
  });
  const event = (code: string, chatId = 'zalo-admin', chatType = 'PRIVATE') => ({
    event_name: 'message.text.received', message: { chat: { id: chatId, chat_type: chatType },
      from: { is_bot: false, display_name: 'Nguyễn Admin' }, text: `/connect ${code}` },
  });
  const webhook = (body: unknown, secret = row.zaloWebhookSecret!) => webhookPost(req(body, { 'x-bot-api-secret-token': secret }));
  try {
    // All persistence and external APIs are replaced before handlers are exercised.
    prisma.websiteSettings.findUnique = (async () => row) as unknown as typeof prisma.websiteSettings.findUnique;
    prisma.websiteSettings.upsert = (async (args: { update: Partial<NonNullable<Row>> }) => {
      row = { ...row, ...args.update }; return row;
    }) as unknown as typeof prisma.websiteSettings.upsert;
    prisma.websiteSettings.update = (async (args: { data: Partial<NonNullable<Row>> }) => {
      row = { ...row, ...args.data }; return row;
    }) as unknown as typeof prisma.websiteSettings.update;
    prisma.websiteSettings.updateMany = (async (args: { where: Omit<Partial<NonNullable<Row>>, 'zaloLinkExpiresAt'> & { zaloLinkExpiresAt: { gt: Date } }; data: Partial<NonNullable<Row>> }) => {
      if (args.where.zaloBotToken !== row.zaloBotToken || args.where.zaloLinkCodeHash !== row.zaloLinkCodeHash ||
        !row.zaloLinkExpiresAt || row.zaloLinkExpiresAt <= args.where.zaloLinkExpiresAt.gt) return { count: 0 };
      row = { ...row, ...args.data }; return { count: 1 };
    }) as unknown as typeof prisma.websiteSettings.updateMany;
    prisma.auditLog.create = (async () => ({})) as unknown as typeof prisma.auditLog.create;
    prisma.user.findFirst = (async () => null) as unknown as typeof prisma.user.findFirst;
    globalThis.fetch = async (url, init) => {
      const address = String(url);
      calls.push({ url: address, body: JSON.parse(String(init?.body || '{}')) });
      if (failZalo && address.includes('zaloplatforms.com')) throw new Error(`Network error containing sensitive URL ${address}`);
      return Response.json({ ok: true, result: { account_name: 'bot.test', message_id: 'message-1' } });
    };

    assert.equal(verifyZaloSecret('abc', 'abc'), true);
    assert.equal(verifyZaloSecret('abcd', 'abc'), false);
    assert.equal(verifyZaloSecret(null, null), false);
    assert.equal(telegramHtmlToZaloText('<b>Khách:</b> A &amp; B &lt;test&gt;'), 'Khách: A & B <test>');
    const longText = 'x'.repeat(1999) + '🎉' + 'ắ'.repeat(2100);
    const chunks = splitZaloText(longText);
    assert.equal(chunks.join(''), longText);
    assert(chunks.every((chunk) => chunk.length <= 2000 && !/[\uD800-\uDBFF]$/.test(chunk)));
    assert.deepEqual(splitZaloText(''), []);
    await assert.rejects(() => sendZaloText(row.zaloBotToken!, 'chat', ''), /không được để trống/);
    await sendZaloText(row.zaloBotToken!, 'chat', longText);
    assert.equal(calls.length, chunks.length);
    assert(calls.every((call) => !call.body.parse_mode && call.body.chat_id === 'chat'));
    const mockedFetch = globalThis.fetch;
    globalThis.fetch = async () => Response.json({ ok: false, error_code: 429, description: row.zaloBotToken });
    await assert.rejects(() => callZaloApi(row.zaloBotToken!, 'getMe'), /vượt hạn mức/);
    globalThis.fetch = async () => Response.json({ ok: false, error_code: 401 });
    await assert.rejects(() => callZaloApi(row.zaloBotToken!, 'getMe'), /không hợp lệ/);
    globalThis.fetch = async () => new Response('Not JSON');
    await assert.rejects(() => callZaloApi(row.zaloBotToken!, 'getMe'), /từ chối/);
    globalThis.fetch = mockedFetch;

    assert.equal((await GET(new Request('https://example.test'))).status, 403);
    assert.equal((await settingsPost(req({ action: 'link' }, {}))).status, 403);
    assert.equal((await PUT(req({ enabled: true, token: '' }, {}))).status, 403);
    const publicConfig = await (await GET(new Request('https://example.test', { headers: admin }))).json();
    assert.equal(publicConfig.token, '********');
    assert(!JSON.stringify(publicConfig).includes(row.zaloBotToken!));
    const websiteConfig = await (await websiteGet(new Request('https://example.test', { headers: admin }))).json();
    assert.equal(websiteConfig.settings.zaloBotToken, '********');
    assert.equal(websiteConfig.settings.zaloWebhookSecret, '********');
    assert(!('zaloLinkCodeHash' in websiteConfig.settings));
    assert.equal((await webhook(event('a'.repeat(32)), 'wrong')).status, 403);
    assert.equal((await webhook({ event_name: 'webhook.verify' })).status, 200);
    assert.equal((await settingsPost(req({ action: 'set_webhook', webhookUrl: 'http://example.test/api/webhooks/zalo' }))).status, 400);
    assert.equal((await settingsPost(req({ action: 'set_webhook', webhookUrl: 'https://attacker.test/api/webhooks/zalo' }))).status, 400);

    const first = await (await settingsPost(req({ action: 'link' }))).json();
    const firstCode = first.command.split(' ')[1];
    assert.equal(row.zaloLinkCodeHash, hashZaloLinkCode(firstCode));
    assert(!JSON.stringify(row).includes(firstCode));
    assert.equal((await webhook(event(firstCode, 'group', 'GROUP'))).status, 200);
    assert.equal(row.zaloAdminChatId, null);
    await webhook(event('0'.repeat(32)));
    assert.equal(row.zaloAdminChatId, null);
    await Promise.all([webhook(event(firstCode)), webhook(event(firstCode, 'replay-attacker'))]);
    assert.equal(row.zaloAdminChatId, 'zalo-admin');
    assert.equal(row.zaloLinkCodeHash, null);
    await webhook(event(firstCode, 'replay-attacker'));
    assert.equal(row.zaloAdminChatId, 'zalo-admin');

    const next = await (await settingsPost(req({ action: 'link' }))).json();
    row.zaloLinkExpiresAt = new Date(Date.now() - 1);
    await webhook(event(next.command.split(' ')[1], 'expired-attacker'));
    assert.equal(row.zaloAdminChatId, 'zalo-admin');
    const pending = await (await settingsPost(req({ action: 'link' }))).json();
    const newer = await (await settingsPost(req({ action: 'link' }))).json();
    await webhook(event(pending.command.split(' ')[1], 'old-code-attacker'));
    assert.equal(row.zaloAdminChatId, 'zalo-admin');
    const pendingSettings = await (await GET(new Request('https://example.test', { headers: admin }))).json();
    assert.equal(pendingSettings.linkPending, true);
    await webhook(event(newer.command.split(' ')[1], 'replacement-admin'));
    assert.equal(row.zaloAdminChatId, 'replacement-admin');

    row.zaloBotEnabled = false;
    const beforeDisabled = calls.length;
    assert.equal(await notifyZaloAdmin('Thông báo'), false);
    assert.equal(calls.length, beforeDisabled);
    assert.equal((await settingsPost(req({ action: 'test_message' }))).status, 200);
    row.zaloBotEnabled = true;
    assert.equal(await notifyZaloAdmin('<b>Đơn mới</b>'), true);
    failZalo = true;
    await assert.rejects(() => callZaloApi(row.zaloBotToken!, 'getMe'), (error: unknown) =>
      error instanceof Error && !error.message.includes(row.zaloBotToken!));
    const beforeBoth = calls.length;
    await notifyAdminBots('Thông báo hai kênh');
    assert(calls.slice(beforeBoth).some((call) => call.url.includes('api.telegram.org')));
    assert(calls.slice(beforeBoth).some((call) => call.url.includes('bot-api.zaloplatforms.com')));
    failZalo = false;
    const oldSecret = row.zaloWebhookSecret;
    assert.equal((await PUT(req({ enabled: true, token: '87654321:new_token' }))).status, 200);
    assert.equal(row.zaloAdminChatId, null);
    assert.equal(row.zaloLinkCodeHash, null);
    assert.notEqual(row.zaloWebhookSecret, oldSecret);
    assert.equal((await PUT(req({ enabled: true, token: '********' }))).status, 200);
    assert.equal(row.zaloBotToken, '87654321:new_token');
    console.log('Zalo tests passed: API, secrets, linking/replay/expiry, notifications and Unicode chunking.');
  } finally {
    globalThis.fetch = originals.fetch;
    prisma.websiteSettings.findUnique = originals.findUnique;
    prisma.websiteSettings.upsert = originals.upsert;
    prisma.websiteSettings.update = originals.update;
    prisma.websiteSettings.updateMany = originals.updateMany;
    prisma.auditLog.create = originals.audit;
    prisma.user.findFirst = originals.user;
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
