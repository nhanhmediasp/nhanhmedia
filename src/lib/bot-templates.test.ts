import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { prisma } from './db';
import { BOT_CHANNELS, BOT_EVENTS, isBotEvent, renderBotTemplate, sampleBotData, splitBotText, validateBotTemplate, type BotTemplate } from './bot-template-catalog';
import { formatBotDate, formatBotMoney, notifyBotEvent, orderBotData, projectBotData } from './bot-template-notifications';
import { createBackup, validateBackupDocument } from './backup';
import { GET, PUT, POST } from '../app/api/settings/bot-templates/route';

async function main() {
  const originals = {
    fetch: globalThis.fetch, settings: prisma.websiteSettings.findUnique,
    findMany: prisma.botMessageTemplate.findMany, findUnique: prisma.botMessageTemplate.findUnique,
    upsert: prisma.botMessageTemplate.upsert, audit: prisma.auditLog.create,
    user: prisma.user.findFirst, transaction: prisma.$transaction,
  };
  const rows: Array<BotTemplate & { id: string; updatedAt: Date }> = [];
  let config = { id: 'default', siteName: 'Tên công ty thực', zaloBotEnabled: true,
    zaloBotToken: '123:zalo-test-token', zaloAdminChatId: 'zalo-admin', telegramBotToken: '123:telegram-test-token', telegramAdminChatId: 'telegram-admin' };
  const sent: Array<{ url: string; payload: { text: string; parse_mode?: string } }> = [];
  let failZalo = false;
  const headers = { 'x-user-role': 'admin', 'x-user-id': 'test-admin', 'x-user-name': 'Test', 'Content-Type': 'application/json' };
  const request = (body: unknown, admin = true) => new Request('https://example.test/api/settings/bot-templates', {
    method: 'POST', headers: admin ? headers : {}, body: JSON.stringify(body),
  });
  try {
    prisma.websiteSettings.findUnique = (async () => config) as unknown as typeof prisma.websiteSettings.findUnique;
    prisma.botMessageTemplate.findMany = (async (args?: { where?: { event?: string } }) =>
      rows.filter((row) => !args?.where?.event || row.event === args.where.event)) as unknown as typeof prisma.botMessageTemplate.findMany;
    prisma.botMessageTemplate.findUnique = (async (args: { where: { channel_event: { channel: string; event: string } } }) =>
      rows.find((row) => row.channel === args.where.channel_event.channel && row.event === args.where.channel_event.event) ?? null) as unknown as typeof prisma.botMessageTemplate.findUnique;
    prisma.botMessageTemplate.upsert = (async (args: { create: BotTemplate; update: Pick<BotTemplate, 'body' | 'enabled'> }) => {
      let row = rows.find((item) => item.channel === args.create.channel && item.event === args.create.event);
      if (row) Object.assign(row, args.update, { updatedAt: new Date() });
      else { row = { ...args.create, id: `template-${rows.length + 1}`, updatedAt: new Date() }; rows.push(row); }
      return row;
    }) as unknown as typeof prisma.botMessageTemplate.upsert;
    prisma.auditLog.create = (async () => ({})) as unknown as typeof prisma.auditLog.create;
    prisma.user.findFirst = (async () => null) as unknown as typeof prisma.user.findFirst;
    globalThis.fetch = async (url, init) => {
      const address = String(url);
      if (failZalo && address.includes('zaloplatforms.com')) return Response.json({ ok: false, error_code: 429 }, { status: 429 });
      sent.push({ url: address, payload: JSON.parse(String(init?.body)) });
      return Response.json({ ok: true, result: { message_id: 'test-only' } });
    };

    for (const [event, definition] of Object.entries(BOT_EVENTS)) {
      assert(isBotEvent(event));
      assert.equal(validateBotTemplate(event, definition.body), null);
      assert(!renderBotTemplate(event, definition.body, sampleBotData(event)).includes('{{'));
    }
    assert.equal(isBotEvent('__proto__'), false);
    assert.equal(isBotEvent('constructor'), false);
    assert(validateBotTemplate('order_created', '{{bank_account}}'));
    assert(validateBotTemplate('order_created', '{{constructor}}'));
    assert(validateBotTemplate('order_created', '{{customer_name}'));
    assert(validateBotTemplate('order_created', '{{{{customer_name}}}}'));
    assert(validateBotTemplate('order_created', '   '));
    assert(validateBotTemplate('order_created', 'x'.repeat(4001)));
    assert.equal(renderBotTemplate('order_created', '{{ customer_name }} / {{price}}', { customer_name: '<b>A & B</b>{{company_name}}', price: 0 }), '<b>A & B</b>{{company_name}} / 0');
    assert.equal(renderBotTemplate('order_created', '{{customer_phone}}', {}), '—');
    assert.throws(() => renderBotTemplate('order_created', '{{customer_name}}', { customer_name: 'x'.repeat(16001) }), /16.000/);
    const unicode = 'x'.repeat(1999) + '🎉' + 'ắ'.repeat(4500);
    assert.equal(splitBotText(unicode, 2000).join(''), unicode);
    assert(splitBotText(unicode, 2000).every((part) => part.length <= 2000 && !/[\uD800-\uDBFF]$/.test(part)));
    assert.equal(formatBotDate('2026-10-25T18:30:00Z'), '26/10/2026');
    assert.equal(formatBotDate(null), '—');
    assert.equal(formatBotMoney(300000), '300.000đ');
    assert.equal(orderBotData({ orderCode: 'NM1', price: 300000, customPrice: 0, startDate: new Date(), endDate: new Date(), customer: null }).price, '0đ');
    assert.equal(projectBotData({ name: 'A', progress: 0, startDate: new Date(), endDate: null, status: 'running' }).end_date, '—');

    assert.equal((await GET(new Request('https://example.test'))).status, 403);
    assert.equal((await PUT(request({}, false))).status, 403);
    assert.equal((await POST(request({}, false))).status, 403);
    const initial = await (await GET(new Request('https://example.test', { headers }))).json();
    assert.equal(initial.templates.length, BOT_CHANNELS.length * Object.keys(BOT_EVENTS).length);
    assert.equal(initial.connections.zalo.ready, true);
    assert(!JSON.stringify(initial).includes(config.zaloBotToken));
    assert(!JSON.stringify(initial).includes(config.telegramBotToken));
    assert.equal((await PUT(request({ channel: 'zalo', event: '__proto__', body: 'x', enabled: true }))).status, 400);
    assert.equal((await PUT(request({ channel: 'zalo', event: 'payment_unmatched', body: '{{customer_name}}', enabled: true }))).status, 400);
    const custom: BotTemplate = { channel: 'zalo', event: 'order_created', enabled: true, body: 'Xin chào {{customer_name}} từ {{company_name}}' };
    assert.equal((await PUT(request(custom))).status, 200);
    assert.equal(rows.length, 1);
    const actualName = '<b>Khách A & B</b>{{company_name}}';
    await notifyBotEvent('order_created', { customer_name: actualName });
    assert.equal(sent.length, 2);
    assert(sent.some((item) => item.payload.text === `Xin chào ${actualName} từ Tên công ty thực`));
    assert(sent.every((item) => !item.payload.parse_mode));
    sent.length = 0;
    await PUT(request({ ...custom, enabled: false }));
    await notifyBotEvent('order_created', { customer_name: 'A' });
    assert.equal(sent.length, 1);
    assert(sent[0].url.includes('api.telegram.org'));
    // A disabled automatic template can still be tested without saving the draft.
    sent.length = 0;
    assert.equal((await POST(request({ ...custom, body: 'Bản nháp {{customer_name}}' }))).status, 200);
    assert.equal(sent.length, 1);
    assert(sent[0].payload.text.startsWith('[TIN THỬ'));
    assert(sent[0].payload.text.includes('Nguyễn Văn A'));
    assert(!sent[0].payload.text.includes(actualName));
    assert.equal(rows[0].body, custom.body);
    assert.equal(rows[0].enabled, false);
    await PUT(request({ ...custom, enabled: true }));
    sent.length = 0;
    failZalo = true;
    await notifyBotEvent('order_created', { customer_name: 'A' });
    assert.equal(sent.length, 1);
    assert(sent[0].url.includes('api.telegram.org'));
    failZalo = false;
    config.zaloBotEnabled = false;
    sent.length = 0;
    await notifyBotEvent('order_created', {});
    assert.equal(sent.length, 1);
    sent.length = 0;
    assert.equal((await POST(request(custom))).status, 200);
    assert(sent[0].url.includes('zaloplatforms.com'));
    config = { ...config, zaloAdminChatId: '' };
    const notReady = await POST(request(custom));
    assert.equal(notReady.status, 502);
    assert(!(await notReady.text()).includes(config.zaloBotToken));
    // Loading settings must fail closed rather than re-enabling disabled templates.
    prisma.botMessageTemplate.findMany = (async () => { throw new Error('Database unavailable'); }) as unknown as typeof prisma.botMessageTemplate.findMany;
    sent.length = 0;
    await notifyBotEvent('order_created', {});
    assert.equal(sent.length, 0);

    // Use a fully mocked transaction for backup compatibility; no real DB access.
    const admin = { id: 'admin', role: 'admin', status: 'active', passwordHash: 'mock-password-hash' };
    prisma.$transaction = (async (fn: (tx: unknown) => Promise<unknown>) => fn(new Proxy({}, {
      get: (_, table) => ({ findMany: async () => table === 'user' ? [admin] : table === 'botMessageTemplate' ? rows : [] }),
    }))) as unknown as typeof prisma.$transaction;
    const backup = await createBackup();
    assert.equal(backup.version, 2);
    assert.equal(validateBackupDocument(backup).tables.botMessageTemplate.length, 1);
    const legacy = structuredClone(backup) as unknown as { version: number; tables: Record<string, unknown[]>; checksum: string };
    legacy.version = 1;
    delete legacy.tables.botMessageTemplate;
    const { checksum: oldChecksum, ...legacyPayload } = legacy;
    void oldChecksum;
    legacy.checksum = createHash('sha256').update(JSON.stringify(legacyPayload)).digest('hex');
    const normalized = validateBackupDocument(legacy);
    assert.equal(normalized.version, 2);
    assert.deepEqual(normalized.tables.botMessageTemplate, []);
    assert.equal(validateBackupDocument(normalized).checksum, normalized.checksum);
    legacy.tables.user = [];
    assert.throws(() => validateBackupDocument(legacy), /Checksum/);
    console.log('Bot template tests passed: validation, rendering, channels, drafts, API permissions and legacy backups.');
  } finally {
    globalThis.fetch = originals.fetch;
    prisma.websiteSettings.findUnique = originals.settings;
    prisma.botMessageTemplate.findMany = originals.findMany;
    prisma.botMessageTemplate.findUnique = originals.findUnique;
    prisma.botMessageTemplate.upsert = originals.upsert;
    prisma.auditLog.create = originals.audit;
    prisma.user.findFirst = originals.user;
    prisma.$transaction = originals.transaction;
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
