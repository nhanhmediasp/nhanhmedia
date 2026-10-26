'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, showToast } from '@/components/ui';

interface Settings {
  enabled: boolean;
  token: string;
  chatId: string | null;
  recipientName: string | null;
  linkPending: boolean;
}
interface WebhookInfo {
  url?: string;
  verification?: { ok: boolean; outcome?: string };
}

export default function ZaloBotSettings({ origin }: { origin: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [token, setToken] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [botName, setBotName] = useState('');
  const [webhook, setWebhook] = useState<WebhookInfo | null>(null);
  const [link, setLink] = useState<{ command: string; expiresAt: string } | null>(null);
  const dirty = settings !== null && (token !== settings.token || enabled !== settings.enabled);

  const load = useCallback(async () => {
    const res = await fetch('/api/settings/zalo', { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Không tải được cấu hình Zalo.');
    return data as Settings;
  }, []);

  useEffect(() => {
    load().then((data) => {
      setSettings(data); setToken(data.token); setEnabled(data.enabled);
    }).catch((e: Error) => setError(e.message));
  }, [load]);

  useEffect(() => {
    if (!link) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (Date.now() >= new Date(link.expiresAt).getTime()) { setLink(null); return; }
      try {
        const data = await load();
        if (!cancelled) setSettings(data);
        if (!cancelled && data.chatId && !data.linkPending) setLink(null);
      } catch { /* Keep the last known state until the next poll. */ }
    }, 3000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [link, load]);

  async function save() {
    setBusy('save'); setError('');
    try {
      const res = await fetch('/api/settings/zalo', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không lưu được cấu hình.');
      if (token !== settings?.token) { setBotName(''); setWebhook(null); setLink(null); }
      setSettings(data); setToken(data.token); setEnabled(data.enabled);
      showToast('Đã lưu cấu hình Zalo Bot.', 'success');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được cấu hình.'); }
    finally { setBusy(''); }
  }

  async function action(name: string) {
    setBusy(name); setError('');
    try {
      const res = await fetch('/api/settings/zalo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: name, webhookUrl: `${origin}/api/webhooks/zalo` }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thực hiện được thao tác.');
      if (name === 'check') setBotName(data.result.account_name);
      if (name === 'webhook_info' || name === 'set_webhook') {
        setWebhook(data.result);
        if (data.result.verification && !data.result.verification.ok) {
          throw new Error('Zalo đã lưu URL nhưng chưa xác minh được webhook. Kiểm tra HTTPS và khả năng truy cập website rồi đăng ký lại.');
        }
      }
      if (name === 'delete_webhook') setWebhook({ url: '' });
      if (name === 'link') setLink({ command: data.command, expiresAt: data.expiresAt });
      if (name === 'unlink') { setLink(null); setSettings(await load()); }
      if (name === 'test_message') showToast('Đã gửi tin thử. Kiểm tra cuộc trò chuyện với bot trên Zalo.', 'success');
      if (name === 'set_webhook') showToast('Đã đăng ký webhook Zalo.', 'success');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được thao tác.'); }
    finally { setBusy(''); }
  }

  const unavailable = !!busy || !settings?.token || dirty;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Kết nối bot để nhận thông báo đơn hàng, thanh toán SePay và nhắc hạn. Cấu hình Zalo được lưu riêng bằng nút bên dưới.</p>
      {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</div>}
      {!settings ? (
        <Card><CardContent className="p-6"><p className="text-sm">{error ? 'Chưa tải được cấu hình.' : 'Đang tải cấu hình Zalo…'}</p>
          {error && <Button variant="outline" onClick={() => {
            setError(''); load().then((data) => { setSettings(data); setToken(data.token); setEnabled(data.enabled); }).catch((e: Error) => setError(e.message));
          }}>Thử tải lại</Button>}
        </CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Kết nối Zalo Bot</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <Input label="Bot Token" aria-label="Bot Token" type="password" autoComplete="new-password" disabled={!!busy} value={token} onChange={(e) => setToken(e.target.value)} placeholder="Nhập token từ Zalo Bot Creator" />
              <p className="text-sm text-muted-foreground">Tạo bot trên <a className="text-primary underline" href="https://bot.zaloplatforms.com/docs/create-bot/" target="_blank" rel="noreferrer">Zalo Bot Creator</a>, rồi dán token vào đây. Đổi token sẽ xóa liên kết người nhận cũ.</p>
              <label className="flex items-start gap-3 text-sm cursor-pointer">
                <input type="checkbox" disabled={!!busy} className="mt-1 h-4 w-4 accent-primary" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                <span><span className="font-semibold">Bật thông báo Zalo</span><span className="block text-muted-foreground">Tự động gửi khi đã có token và tài khoản nhận tin.</span></span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} loading={busy === 'save'} disabled={!!busy}>Lưu cấu hình Zalo</Button>
                <Button variant="outline" onClick={() => action('check')} loading={busy === 'check'} disabled={unavailable}>Kiểm tra bot</Button>
              </div>
              {dirty && <p className="text-sm text-muted-foreground">Lưu thay đổi trước khi kiểm tra kết nối hoặc thao tác webhook.</p>}
              {botName && <p role="status" className="text-sm">Bot đã kết nối: <strong>{botName}</strong></p>}
              <div className="space-y-3 border-t border-border pt-5">
                <h3 className="font-semibold text-sm">Webhook</h3>
                <p className="break-all rounded-lg bg-muted/40 p-3 text-xs font-mono">{origin}/api/webhooks/zalo</p>
                <p className="text-sm text-muted-foreground">Website cần HTTPS công khai. Nếu đang chạy local, hãy mở qua URL tunnel HTTPS trước khi đăng ký.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={unavailable} loading={busy === 'set_webhook'} onClick={() => action('set_webhook')}>Đăng ký webhook</Button>
                  <Button variant="outline" disabled={unavailable} loading={busy === 'webhook_info'} onClick={() => action('webhook_info')}>Xem trạng thái</Button>
                  <Button variant="outline" disabled={unavailable} loading={busy === 'delete_webhook'} onClick={() => action('delete_webhook')}>Gỡ webhook</Button>
                </div>
                {webhook && <p role="status" className="text-sm break-all">{webhook.url ? `URL đã đăng ký: ${webhook.url}` : 'Chưa đăng ký webhook.'}{webhook.verification?.ok && ' Đã xác minh thành công.'}</p>}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Tài khoản nhận thông báo</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div role="status" className="rounded-lg border border-border p-4 text-sm">
                {settings.chatId ? <><p className="font-semibold">{settings.recipientName || 'Admin'}</p><p className="mt-1 break-all text-muted-foreground">Chat ID: {settings.chatId}</p></> : <p>Chưa liên kết tài khoản nhận tin.</p>}
              </div>
              <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                <li>Lưu token, kiểm tra bot và đăng ký webhook.</li>
                <li>Nhấn “Tạo mã liên kết”, sao chép lệnh rồi gửi trong cuộc trò chuyện riêng với bot trên Zalo.</li>
                <li>Tài khoản được cập nhật tự động. Bật thông báo, lưu cấu hình và gửi tin thử.</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={unavailable} loading={busy === 'link'} onClick={() => action('link')}>{link ? 'Tạo mã mới' : 'Tạo mã liên kết'}</Button>
                <Button variant="outline" disabled={unavailable || !settings.chatId} loading={busy === 'test_message'} onClick={() => action('test_message')}>Gửi tin thử</Button>
                {settings.chatId && <Button variant="outline" disabled={unavailable} loading={busy === 'unlink'} onClick={() => action('unlink')}>Hủy liên kết</Button>}
              </div>
              {link && <div className="space-y-3 rounded-lg border border-border p-4">
                <p className="text-sm font-semibold">Gửi nguyên lệnh này cho bot</p>
                <p className="select-all break-all font-mono text-sm">{link.command}</p>
                <Button variant="outline" onClick={async () => {
                  try { await navigator.clipboard.writeText(link.command); showToast('Đã sao chép lệnh liên kết.', 'success'); }
                  catch { setError('Không sao chép được. Hãy chọn và sao chép lệnh thủ công.'); }
                }}>Sao chép lệnh</Button>
                <p className="text-xs text-muted-foreground">Mã dùng một lần, hết hạn lúc {new Date(link.expiresAt).toLocaleTimeString('vi-VN')}. Chỉ gửi mã cho bot của bạn.</p>
              </div>}
              <p className="text-sm text-muted-foreground">Thông báo được gửi tới một tài khoản cá nhân. Phần này chưa hỗ trợ nhóm chat hoặc chat tạo đơn.</p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
